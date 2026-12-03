import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import {
  hashPassword,
  requireAdminAuth,
  requireSuperAdminAuth,
  signAuthToken,
  verifyAuthToken,
  verifyPasscodeEnv,
  verifyPassword,
  type AuthenticatedRequest,
  type AuthTokenPayload,
} from './auth.ts';
import {
  attachChatWebSocket,
  broadcastNewChatMessage,
  parseRoomStoreId,
} from './chatWs.ts';
import * as db from './db.ts';

function parseOptionalInt(val: unknown): number | undefined {
  if (typeof val !== 'string' && typeof val !== 'number') return undefined;
  const parsed = Number(val);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function parseOptionalFloat(val: unknown): number | undefined {
  if (typeof val !== 'string' && typeof val !== 'number') return undefined;
  if (val === '') return undefined;
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function validateUmkmBody(body: unknown): { valid: true; data: db.UmkmInput } | { valid: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Payload tidak valid.' };
  }
  const b = body as Record<string, unknown>;
  const nama_umkm = typeof b.nama_umkm === 'string' ? b.nama_umkm.trim() : '';
  const pemilik = typeof b.pemilik === 'string' ? b.pemilik.trim() : '';
  const no_wa_raw = typeof b.no_wa === 'string' ? b.no_wa.replace(/[^0-9]/g, '') : '';
  const jam_operasional = typeof b.jam_operasional === 'string' ? b.jam_operasional.trim() : '';
  const alamat = typeof b.alamat === 'string' ? b.alamat.trim() : '';
  const deskripsi = typeof b.deskripsi === 'string' ? b.deskripsi.trim() : '';
  const id_kategori = Number(b.id_kategori);
  const id_kecamatan = Number(b.id_kecamatan);
  const latitude = Number(b.latitude);
  const longitude = Number(b.longitude);
  const status_buka = Boolean(b.status_buka);

  if (nama_umkm.length < 3 || nama_umkm.length > 150) {
    return { valid: false, error: 'Nama UMKM harus 3–150 karakter.' };
  }
  if (!Number.isInteger(id_kategori) || id_kategori <= 0) {
    return { valid: false, error: 'Kategori wajib dipilih.' };
  }
  if (!Number.isInteger(id_kecamatan) || id_kecamatan <= 0) {
    return { valid: false, error: 'Kecamatan wajib dipilih.' };
  }
  if (pemilik.length < 2 || pemilik.length > 120) {
    return { valid: false, error: 'Nama pemilik harus diisi.' };
  }
  if (no_wa_raw.length < 9 || no_wa_raw.length > 16) {
    return { valid: false, error: 'Nomor WhatsApp harus berupa 9–16 digit angka.' };
  }
  const no_wa = no_wa_raw.startsWith('0') ? `62${no_wa_raw.slice(1)}` : no_wa_raw;
  if (!jam_operasional || !alamat || !deskripsi) {
    return { valid: false, error: 'Jam operasional, alamat, dan deskripsi wajib diisi.' };
  }
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return { valid: false, error: 'Latitude tidak valid.' };
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return { valid: false, error: 'Longitude tidak valid.' };
  }

  return {
    valid: true,
    data: {
      nama_umkm,
      id_kategori,
      id_kecamatan,
      pemilik,
      no_wa,
      jam_operasional,
      alamat,
      deskripsi,
      status_buka,
      latitude,
      longitude,
    },
  };
}

async function start() {
  await db.initMysqlPool();

  const app = express();
  const allowedOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
  app.use(
    cors({
      origin: allowedOrigin,
      methods: ['GET', 'POST', 'PUT', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, databaseMode: 'mysql' });
  });

  function formatAdminProfile(payload: AuthTokenPayload) {
    return {
      username: payload.username,
      nama_lengkap: payload.nama_lengkap,
      role: payload.role,
      id_umkm: payload.id_umkm,
      nama_umkm: payload.nama_umkm,
    };
  }

  app.get('/api/auth/status', async (req, res) => {
    try {
      const envPasscode = process.env.ADMIN_PASSCODE?.trim();
      const superAdminCount = await db.getSuperAdminCount();
      const requiresSetup = !envPasscode && superAdminCount === 0;

      let admin: ReturnType<typeof formatAdminProfile> | null = null;
      const authHeader = req.headers.authorization;
      if (authHeader?.startsWith('Bearer ')) {
        const verified = verifyAuthToken(authHeader.slice(7).trim());
        if (verified) {
          admin = formatAdminProfile(verified);
        }
      }
      res.json({ requiresSetup, authenticated: Boolean(admin), admin });
    } catch {
      res.status(500).json({ error: 'Gagal memeriksa status admin.' });
    }
  });

  app.post('/api/auth/setup', async (req, res) => {
    try {
      const envPasscode = process.env.ADMIN_PASSCODE?.trim();
      if (envPasscode) {
        res.status(403).json({ error: 'Aktivasi awal dinonaktifkan karena ADMIN_PASSCODE aktif.' });
        return;
      }
      if ((await db.getSuperAdminCount()) > 0) {
        res.status(409).json({ error: 'Akun Super Admin sudah diaktivasi sebelumnya.' });
        return;
      }
      const body = req.body as Record<string, unknown>;
      const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
      const nama_lengkap = typeof body.nama_lengkap === 'string' ? body.nama_lengkap.trim() : 'Super Admin UMKM';
      const password = typeof body.password === 'string' ? body.password : '';

      if (!/^[a-z0-9_.-]{3,32}$/.test(username) || password.length < 6) {
        res.status(400).json({ error: 'Username (3–32 karakter) dan kata sandi (min 6 karakter) wajib valid.' });
        return;
      }

      const created = await db.createFirstAdmin(username, nama_lengkap || 'Super Admin UMKM', hashPassword(password));
      const token = signAuthToken({
        sub: created.id_admin,
        username: created.username,
        nama_lengkap: created.nama_lengkap,
        role: 'super_admin',
        id_umkm: null,
        nama_umkm: null,
      });
      res.status(201).json({
        token,
        admin: {
          username: created.username,
          nama_lengkap: created.nama_lengkap,
          role: 'super_admin',
          id_umkm: null,
          nama_umkm: null,
        },
      });
    } catch (err) {
      const status = err instanceof db.ConflictError ? 409 : 400;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (!username || !password) {
        res.status(400).json({ error: 'Username dan kata sandi wajib diisi.' });
        return;
      }

      const envPasscode = process.env.ADMIN_PASSCODE?.trim();
      if (envPasscode && username === 'admin' && verifyPasscodeEnv(password, envPasscode)) {
        const token = signAuthToken({
          sub: 0,
          username: 'admin',
          nama_lengkap: 'Super Admin Utama',
          role: 'super_admin',
          id_umkm: null,
          nama_umkm: null,
        });
        res.json({
          token,
          admin: {
            username: 'admin',
            nama_lengkap: 'Super Admin Utama',
            role: 'super_admin',
            id_umkm: null,
            nama_umkm: null,
          },
        });
        return;
      }

      const admin = await db.findAdminByUsername(username);
      if (!admin || !verifyPassword(password, admin.password_hash)) {
        res.status(401).json({ error: 'Username atau kata sandi salah.' });
        return;
      }

      let namaUmkm: string | null = null;
      if (admin.role === 'store_admin') {
        const store = admin.id_umkm ? await db.getUmkmById(admin.id_umkm) : null;
        if (!store) {
          res.status(403).json({ error: 'Toko untuk akun admin ini tidak ditemukan.' });
          return;
        }
        namaUmkm = store.nama_umkm;
      }

      const token = signAuthToken({
        sub: admin.id_admin,
        username: admin.username,
        nama_lengkap: admin.nama_lengkap,
        role: admin.role,
        id_umkm: admin.id_umkm,
        nama_umkm: namaUmkm,
      });
      res.json({
        token,
        admin: {
          username: admin.username,
          nama_lengkap: admin.nama_lengkap,
          role: admin.role,
          id_umkm: admin.id_umkm,
          nama_umkm: namaUmkm,
        },
      });
    } catch {
      res.status(500).json({ error: 'Gagal memproses login.' });
    }
  });

  app.get('/api/umkm', async (req, res) => {
    try {
      const data = await db.listUmkm({
        q: typeof req.query.q === 'string' ? req.query.q.trim() : undefined,
        id_kategori: parseOptionalInt(req.query.id_kategori),
        id_kecamatan: parseOptionalInt(req.query.id_kecamatan),
        lat: parseOptionalFloat(req.query.lat),
        lng: parseOptionalFloat(req.query.lng),
        radius: parseOptionalFloat(req.query.radius),
        only_open: req.query.only_open === '1' || req.query.only_open === 'true',
      });
      res.json({ data });
    } catch {
      res.status(500).json({ error: 'Gagal memuat data UMKM.' });
    }
  });

  app.get('/api/umkm/:id', async (req, res) => {
    const id = parseOptionalInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID UMKM tidak valid.' });
      return;
    }
    const item = await db.getUmkmById(id);
    if (!item) {
      res.status(404).json({ error: 'UMKM tidak ditemukan.' });
      return;
    }
    res.json({ data: item });
  });

  app.post('/api/umkm', requireSuperAdminAuth, async (req: AuthenticatedRequest, res) => {
    const validated = validateUmkmBody(req.body);
    if (!validated.valid) {
      res.status(400).json({ error: validated.error });
      return;
    }
    try {
      const created = await db.createUmkm(validated.data);
      res.status(201).json({ data: created });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.put('/api/umkm/:id', requireAdminAuth, async (req: AuthenticatedRequest, res) => {
    const id = parseOptionalInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID UMKM tidak valid.' });
      return;
    }
    if (req.admin?.role === 'store_admin' && req.admin.id_umkm !== id) {
      res.status(403).json({ error: 'Anda hanya dapat memperbarui profil toko milik Anda sendiri.' });
      return;
    }
    const validated = validateUmkmBody(req.body);
    if (!validated.valid) {
      res.status(400).json({ error: validated.error });
      return;
    }
    try {
      const updated = await db.updateUmkm(id, validated.data);
      if (!updated) {
        res.status(404).json({ error: 'UMKM tidak ditemukan.' });
        return;
      }
      res.json({ data: updated });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/umkm/:id', requireSuperAdminAuth, async (req, res) => {
    const id = parseOptionalInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID UMKM tidak valid.' });
      return;
    }
    const deleted = await db.deleteUmkm(id);
    if (!deleted) {
      res.status(404).json({ error: 'UMKM tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/kategori', async (_req, res) => {
    res.json({ data: await db.listKategori() });
  });

  app.post('/api/kategori', requireSuperAdminAuth, async (req, res) => {
    const nama = typeof req.body?.nama_kategori === 'string' ? req.body.nama_kategori.trim() : '';
    if (nama.length < 2 || nama.length > 100) {
      res.status(400).json({ error: 'Nama kategori harus 2–100 karakter.' });
      return;
    }
    res.status(201).json({ data: await db.createKategori(nama) });
  });

  app.put('/api/kategori/:id', requireSuperAdminAuth, async (req, res) => {
    const id = parseOptionalInt(req.params.id);
    const nama = typeof req.body?.nama_kategori === 'string' ? req.body.nama_kategori.trim() : '';
    if (!id || nama.length < 2 || nama.length > 100) {
      res.status(400).json({ error: 'Data kategori tidak valid.' });
      return;
    }
    const updated = await db.updateKategori(id, nama);
    if (!updated) {
      res.status(404).json({ error: 'Kategori tidak ditemukan.' });
      return;
    }
    res.json({ data: updated });
  });

  app.delete('/api/kategori/:id', requireSuperAdminAuth, async (req, res) => {
    const id = parseOptionalInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID tidak valid.' });
      return;
    }
    const result = await db.deleteKategori(id);
    if (!result.deleted) {
      res.status(result.reason ? 409 : 404).json({ error: result.reason || 'Kategori tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/kecamatan', async (_req, res) => {
    res.json({ data: await db.listKecamatan() });
  });

  app.post('/api/kecamatan', requireSuperAdminAuth, async (req, res) => {
    const nama = typeof req.body?.nama_kecamatan === 'string' ? req.body.nama_kecamatan.trim() : '';
    if (nama.length < 2 || nama.length > 100) {
      res.status(400).json({ error: 'Nama kecamatan harus 2–100 karakter.' });
      return;
    }
    res.status(201).json({ data: await db.createKecamatan(nama) });
  });

  app.put('/api/kecamatan/:id', requireSuperAdminAuth, async (req, res) => {
    const id = parseOptionalInt(req.params.id);
    const nama = typeof req.body?.nama_kecamatan === 'string' ? req.body.nama_kecamatan.trim() : '';
    if (!id || nama.length < 2 || nama.length > 100) {
      res.status(400).json({ error: 'Data kecamatan tidak valid.' });
      return;
    }
    const updated = await db.updateKecamatan(id, nama);
    if (!updated) {
      res.status(404).json({ error: 'Kecamatan tidak ditemukan.' });
      return;
    }
    res.json({ data: updated });
  });

  app.delete('/api/kecamatan/:id', requireSuperAdminAuth, async (req, res) => {
    const id = parseOptionalInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID tidak valid.' });
      return;
    }
    const result = await db.deleteKecamatan(id);
    if (!result.deleted) {
      res.status(result.reason ? 409 : 404).json({ error: result.reason || 'Kecamatan tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/store-admins', requireSuperAdminAuth, async (_req, res) => {
    try {
      const data = await db.listStoreAdmins();
      res.json({ data });
    } catch {
      res.status(500).json({ error: 'Gagal memuat daftar admin toko.' });
    }
  });

  app.post('/api/store-admins', requireSuperAdminAuth, async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const id_umkm = parseOptionalInt(body.id_umkm);
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const nama_lengkap = typeof body.nama_lengkap === 'string' ? body.nama_lengkap.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!id_umkm) {
      res.status(400).json({ error: 'Toko UMKM wajib dipilih.' });
      return;
    }
    if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
      res.status(400).json({
        error: 'Username admin toko harus 3–32 karakter (huruf kecil, angka, titik, strip, atau underscore).',
      });
      return;
    }
    if (nama_lengkap.length < 2 || nama_lengkap.length > 120) {
      res.status(400).json({ error: 'Nama pengelola toko minimal 2 karakter.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Kata sandi admin toko minimal 6 karakter.' });
      return;
    }

    try {
      const created = await db.createStoreAdmin({
        id_umkm,
        username,
        nama_lengkap,
        password_hash: hashPassword(password),
      });
      res.status(201).json({ data: created });
    } catch (err) {
      if (err instanceof db.ConflictError) {
        res.status(409).json({ error: err.message });
        return;
      }
      res.status(400).json({ error: (err as Error).message || 'Gagal menetapkan admin toko.' });
    }
  });

  app.put('/api/store-admins/:id/password', requireSuperAdminAuth, async (req, res) => {
    const id = parseOptionalInt(req.params.id);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!id || password.length < 6) {
      res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    const ok = await db.updateStoreAdminPassword(id, hashPassword(password));
    if (!ok) {
      res.status(404).json({ error: 'Admin toko tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/store-admins/:id', requireSuperAdminAuth, async (req, res) => {
    const id = parseOptionalInt(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID admin toko tidak valid.' });
      return;
    }
    const ok = await db.deleteStoreAdmin(id);
    if (!ok) {
      res.status(404).json({ error: 'Admin toko tidak ditemukan.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/chat/rooms', requireAdminAuth, async (req: AuthenticatedRequest, res) => {
    if (req.admin?.role !== 'store_admin' || !req.admin.id_umkm) {
      res.status(403).json({
        error: 'Inbox chat hanya dapat diakses oleh 1 Admin Toko yang ditugaskan khusus pada toko tersebut.',
      });
      return;
    }
    try {
      const data = await db.listChatRooms(req.admin.id_umkm);
      res.json({ data });
    } catch {
      res.status(500).json({ error: 'Gagal memuat daftar percakapan.' });
    }
  });

  app.get('/api/chat/rooms/:roomId/messages', async (req, res) => {
    const roomId = typeof req.params.roomId === 'string' ? req.params.roomId.trim() : '';
    const idUmkm = parseRoomStoreId(roomId);
    if (!idUmkm) {
      res.status(400).json({ error: 'ID ruang chat tidak valid.' });
      return;
    }

    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const verified = verifyAuthToken(authHeader.slice(7).trim());
      if (!verified) {
        res.status(401).json({ error: 'Sesi admin tidak valid atau sudah kedaluwarsa.' });
        return;
      }
      if (verified.role !== 'store_admin' || verified.id_umkm !== idUmkm) {
        res.status(403).json({
          error: 'Akses ditolak: percakapan ini hanya dapat dibuka oleh 1 admin khusus toko tersebut.',
        });
        return;
      }
    }

    try {
      const data = await db.listChatMessages(roomId);
      res.json({ data });
    } catch {
      res.status(500).json({ error: 'Gagal memuat riwayat chat.' });
    }
  });

  app.post('/api/chat/rooms/:roomId/messages', async (req, res) => {
    const roomId = typeof req.params.roomId === 'string' ? req.params.roomId.trim() : '';
    const idUmkm = parseRoomStoreId(roomId);
    if (!idUmkm) {
      res.status(400).json({ error: 'ID ruang chat tidak valid.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const pesan = typeof body?.pesan === 'string' ? body.pesan.trim() : '';
    const senderNameRaw = typeof body?.sender_name === 'string' ? body.sender_name.trim() : '';
    const clientMsgId = typeof body?.client_msg_id === 'string' ? body.client_msg_id.trim().slice(0, 80) : null;

    if (pesan.length < 1 || pesan.length > 1000) {
      res.status(400).json({ error: 'Pesan harus 1–1000 karakter.' });
      return;
    }

    let role: 'pembeli' | 'penjual' = 'pembeli';
    if (body?.sender_role === 'penjual') {
      const authHeader = req.headers.authorization;
      const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const verified = token ? verifyAuthToken(token) : null;
      if (!verified) {
        res.status(401).json({ error: 'Autentikasi admin toko diperlukan untuk membalas.' });
        return;
      }
      if (verified.role !== 'store_admin' || verified.id_umkm !== idUmkm) {
        res.status(403).json({
          error: 'Akses ditolak: hanya 1 admin khusus toko ini yang dapat membalas sebagai penjual.',
        });
        return;
      }
      role = 'penjual';
    }

    const store = await db.getUmkmById(idUmkm);
    if (!store) {
      res.status(404).json({ error: 'Toko UMKM tidak ditemukan.' });
      return;
    }

    const sender_name =
      senderNameRaw.slice(0, 80) || (role === 'penjual' ? store.pemilik : 'Pembeli Balunijuk');

    const { message, deduplicated } = await db.saveChatMessage({
      id_umkm: idUmkm,
      room_id: roomId,
      client_msg_id: clientMsgId,
      sender_role: role,
      sender_name,
      pesan,
    });

    if (!deduplicated) {
      broadcastNewChatMessage(roomId, message);
    }
    res.status(201).json({ data: message });
  });

  app.get('/api/database/sql', requireSuperAdminAuth, (_req, res) => {
    const sqlPath = path.resolve(process.cwd(), '..', 'database', 'db_umkm_toko.sql');
    if (!fs.existsSync(sqlPath)) {
      res.status(404).json({ error: 'Berkas SQL tidak ditemukan.' });
      return;
    }
    res.type('text/plain').send(fs.readFileSync(sqlPath, 'utf8'));
  });

  const port = Number(process.env.PORT || 5000);
  const server = http.createServer(app);
  attachChatWebSocket(server);
  server.listen(port, '0.0.0.0', () => {
    console.log(`[Backend] Express API & WebSocket Chat berjalan pada http://localhost:${port}`);
  });
}

start().catch((err) => {
  console.error('Gagal menjalankan server backend:', err);
  process.exit(1);
});
