import mysql, { type Pool, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';
import type { AdminUserRecord } from './auth.ts';
import { computeEffectiveOpenStatus } from './storeHours.ts';

export interface UmkmInput {
  nama_umkm: string;
  id_kategori: number;
  id_kecamatan: number;
  pemilik: string;
  no_wa: string;
  jam_operasional: string;
  alamat: string;
  deskripsi: string;
  status_buka: boolean;
  latitude: number;
  longitude: number;
}

export interface UmkmFilterQuery {
  q?: string;
  id_kategori?: number;
  id_kecamatan?: number;
  lat?: number;
  lng?: number;
  radius?: number;
  only_open?: boolean;
}

export interface ChatMessageRecord {
  id_pesan: number;
  id_umkm: number;
  room_id: string;
  client_msg_id: string | null;
  sender_role: 'pembeli' | 'penjual';
  sender_name: string;
  pesan: string;
  created_at: string;
}

export interface ChatRoomSummary {
  room_id: string;
  id_umkm: number;
  nama_umkm: string;
  pemilik: string;
  buyer_name: string;
  last_message: string;
  last_sender_role: 'pembeli' | 'penjual';
  last_at: string;
  total_messages: number;
}

export interface StoreAdminRecord {
  id_admin: number;
  id_umkm: number;
  nama_umkm: string;
  pemilik: string;
  username: string;
  nama_lengkap: string;
  created_at: string;
}

export class ConflictError extends Error {
  statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

let pool: Pool | null = null;

export async function initMysqlPool(): Promise<Pool> {
  if (pool) return pool;
  const database = process.env.DB_NAME || 'db_umkm_toko';
  pool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database,
    waitForConnections: true,
    connectionLimit: 10,
  });
  await pool.query('SELECT 1');
  try {
    const [cols] = await pool.query<RowDataPacket[]>(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'admin_users'`,
      [database],
    );
    const names = new Set(cols.map((c) => String(c.COLUMN_NAME)));
    if (!names.has('role')) {
      await pool.query(
        `ALTER TABLE admin_users ADD COLUMN role ENUM('super_admin', 'store_admin') NOT NULL DEFAULT 'super_admin' AFTER nama_lengkap`,
      );
    }
    if (!names.has('id_umkm')) {
      await pool.query(
        `ALTER TABLE admin_users ADD COLUMN id_umkm INT UNSIGNED DEFAULT NULL AFTER role, ADD UNIQUE KEY uq_admin_umkm (id_umkm), ADD CONSTRAINT fk_admin_umkm FOREIGN KEY (id_umkm) REFERENCES umkm (id_umkm) ON UPDATE CASCADE ON DELETE CASCADE`,
      );
    }
  } catch {
    // Non-fatal if schema already matches or lacks ALTER privilege
  }
  console.log('[MySQL] Terhubung ke database db_umkm_toko');
  return pool;
}

function getPool(): Pool {
  if (!pool) {
    throw new Error('Koneksi MySQL belum diinisialisasi.');
  }
  return pool;
}

export async function listUmkm(filter: UmkmFilterQuery) {
  const hasPoint = typeof filter.lat === 'number' && typeof filter.lng === 'number';
  const selectDist = hasPoint
    ? `ROUND(ST_Distance_Sphere(u.lokasi, ST_GeomFromText(CONCAT('POINT(', ?, ' ', ?, ')'), 4326))) AS jarak_meter`
    : `NULL AS jarak_meter`;

  const params: (string | number)[] = [];
  if (hasPoint) {
    params.push(filter.lat!, filter.lng!);
  }

  const whereClauses: string[] = [];
  if (filter.q) {
    const like = `%${filter.q}%`;
    whereClauses.push(
      '(u.nama_umkm LIKE ? OR u.deskripsi LIKE ? OR u.alamat LIKE ? OR u.pemilik LIKE ? OR kec.nama_kecamatan LIKE ?)',
    );
    params.push(like, like, like, like, like);
  }
  if (filter.id_kategori) {
    whereClauses.push('u.id_kategori = ?');
    params.push(filter.id_kategori);
  }
  if (filter.id_kecamatan) {
    whereClauses.push('u.id_kecamatan = ?');
    params.push(filter.id_kecamatan);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const havingSql =
    hasPoint && typeof filter.radius === 'number' && filter.radius > 0
      ? `HAVING jarak_meter <= ?`
      : '';
  if (havingSql) {
    params.push(filter.radius!);
  }

  const orderSql = hasPoint ? 'ORDER BY jarak_meter ASC' : 'ORDER BY u.id_umkm ASC';

  const sql = `
    SELECT
      u.id_umkm,
      u.nama_umkm,
      u.id_kategori,
      kat.nama_kategori,
      u.id_kecamatan,
      kec.nama_kecamatan,
      u.pemilik,
      u.no_wa,
      u.jam_operasional,
      u.alamat,
      u.deskripsi,
      u.status_buka,
      EXISTS(
        SELECT 1 FROM admin_users a
        WHERE a.id_umkm = u.id_umkm AND a.role = 'store_admin'
      ) AS has_store_admin,
      ST_Latitude(u.lokasi) AS latitude,
      ST_Longitude(u.lokasi) AS longitude,
      u.updated_at,
      ${selectDist}
    FROM umkm u
    INNER JOIN kategori_umkm kat ON kat.id_kategori = u.id_kategori
    INNER JOIN kecamatan kec ON kec.id_kecamatan = u.id_kecamatan
    ${whereSql}
    ${havingSql}
    ${orderSql}
  `;

  const [rows] = await getPool().query<RowDataPacket[]>(sql, params);
  let items = rows.map((r) => {
    const jam = String(r.jam_operasional);
    const aktif = Boolean(r.status_buka);
    return {
      id_umkm: Number(r.id_umkm),
      nama_umkm: String(r.nama_umkm),
      id_kategori: Number(r.id_kategori),
      nama_kategori: String(r.nama_kategori),
      id_kecamatan: Number(r.id_kecamatan),
      nama_kecamatan: String(r.nama_kecamatan),
      pemilik: String(r.pemilik),
      no_wa: String(r.no_wa),
      jam_operasional: jam,
      alamat: String(r.alamat),
      deskripsi: String(r.deskripsi),
      aktif_beroperasi: aktif,
      has_store_admin: Boolean(r.has_store_admin),
      status_buka: computeEffectiveOpenStatus(jam, aktif),
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      jarak_meter: r.jarak_meter !== null ? Number(r.jarak_meter) : null,
      updated_at: new Date(r.updated_at).toISOString(),
    };
  });
  if (filter.only_open) {
    items = items.filter((u) => u.status_buka);
  }
  return items;
}

export async function getUmkmById(id: number) {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `
    SELECT
      u.id_umkm, u.nama_umkm, u.id_kategori, kat.nama_kategori,
      u.id_kecamatan, kec.nama_kecamatan, u.pemilik, u.no_wa,
      u.jam_operasional, u.alamat, u.deskripsi, u.status_buka,
      EXISTS(
        SELECT 1 FROM admin_users a
        WHERE a.id_umkm = u.id_umkm AND a.role = 'store_admin'
      ) AS has_store_admin,
      ST_Latitude(u.lokasi) AS latitude,
      ST_Longitude(u.lokasi) AS longitude,
      u.updated_at
    FROM umkm u
    INNER JOIN kategori_umkm kat ON kat.id_kategori = u.id_kategori
    INNER JOIN kecamatan kec ON kec.id_kecamatan = u.id_kecamatan
    WHERE u.id_umkm = ?
    `,
    [id],
  );
  if (rows.length === 0) return null;
  const r = rows[0];
  const jam = String(r.jam_operasional);
  const aktif = Boolean(r.status_buka);
  return {
    id_umkm: Number(r.id_umkm),
    nama_umkm: String(r.nama_umkm),
    id_kategori: Number(r.id_kategori),
    nama_kategori: String(r.nama_kategori),
    id_kecamatan: Number(r.id_kecamatan),
    nama_kecamatan: String(r.nama_kecamatan),
    pemilik: String(r.pemilik),
    no_wa: String(r.no_wa),
    jam_operasional: jam,
    alamat: String(r.alamat),
    deskripsi: String(r.deskripsi),
    aktif_beroperasi: aktif,
    has_store_admin: Boolean(r.has_store_admin),
    status_buka: computeEffectiveOpenStatus(jam, aktif),
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    jarak_meter: null,
    updated_at: new Date(r.updated_at).toISOString(),
  };
}

export async function createUmkm(input: UmkmInput) {
  const pointWkt = `POINT(${input.latitude} ${input.longitude})`;
  const [result] = await getPool().query<ResultSetHeader>(
    `
    INSERT INTO umkm (
      nama_umkm, id_kategori, id_kecamatan, pemilik, no_wa,
      jam_operasional, alamat, deskripsi, status_buka, lokasi
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ST_GeomFromText(?, 4326))
    `,
    [
      input.nama_umkm,
      input.id_kategori,
      input.id_kecamatan,
      input.pemilik,
      input.no_wa,
      input.jam_operasional,
      input.alamat,
      input.deskripsi,
      input.status_buka ? 1 : 0,
      pointWkt,
    ],
  );
  return getUmkmById(result.insertId);
}

export async function updateUmkm(id: number, input: UmkmInput) {
  const pointWkt = `POINT(${input.latitude} ${input.longitude})`;
  const [result] = await getPool().query<ResultSetHeader>(
    `
    UPDATE umkm SET
      nama_umkm = ?, id_kategori = ?, id_kecamatan = ?, pemilik = ?,
      no_wa = ?, jam_operasional = ?, alamat = ?, deskripsi = ?,
      status_buka = ?, lokasi = ST_GeomFromText(?, 4326)
    WHERE id_umkm = ?
    `,
    [
      input.nama_umkm,
      input.id_kategori,
      input.id_kecamatan,
      input.pemilik,
      input.no_wa,
      input.jam_operasional,
      input.alamat,
      input.deskripsi,
      input.status_buka ? 1 : 0,
      pointWkt,
      id,
    ],
  );
  if (result.affectedRows === 0) return null;
  return getUmkmById(id);
}

export async function deleteUmkm(id: number): Promise<boolean> {
  const [result] = await getPool().query<ResultSetHeader>('DELETE FROM umkm WHERE id_umkm = ?', [id]);
  return result.affectedRows > 0;
}

export async function listKategori() {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `
    SELECT k.id_kategori, k.nama_kategori, COUNT(u.id_umkm) AS jumlah_umkm
    FROM kategori_umkm k
    LEFT JOIN umkm u ON u.id_kategori = k.id_kategori
    GROUP BY k.id_kategori, k.nama_kategori
    ORDER BY k.id_kategori ASC
    `,
  );
  return rows.map((r) => ({
    id_kategori: Number(r.id_kategori),
    nama_kategori: String(r.nama_kategori),
    jumlah_umkm: Number(r.jumlah_umkm),
  }));
}

export async function createKategori(nama_kategori: string) {
  const [result] = await getPool().query<ResultSetHeader>(
    'INSERT INTO kategori_umkm (nama_kategori) VALUES (?)',
    [nama_kategori],
  );
  return { id_kategori: result.insertId, nama_kategori, jumlah_umkm: 0 };
}

export async function updateKategori(id: number, nama_kategori: string) {
  const [result] = await getPool().query<ResultSetHeader>(
    'UPDATE kategori_umkm SET nama_kategori = ? WHERE id_kategori = ?',
    [nama_kategori, id],
  );
  if (result.affectedRows === 0) return null;
  const all = await listKategori();
  return all.find((k) => k.id_kategori === id) ?? null;
}

export async function deleteKategori(id: number) {
  try {
    const [result] = await getPool().query<ResultSetHeader>(
      'DELETE FROM kategori_umkm WHERE id_kategori = ?',
      [id],
    );
    return { deleted: result.affectedRows > 0 };
  } catch {
    return { deleted: false, reason: 'Kategori masih digunakan oleh data UMKM.' };
  }
}

export async function listKecamatan() {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `
    SELECT k.id_kecamatan, k.nama_kecamatan, COUNT(u.id_umkm) AS jumlah_umkm
    FROM kecamatan k
    LEFT JOIN umkm u ON u.id_kecamatan = k.id_kecamatan
    GROUP BY k.id_kecamatan, k.nama_kecamatan
    ORDER BY k.id_kecamatan ASC
    `,
  );
  return rows.map((r) => ({
    id_kecamatan: Number(r.id_kecamatan),
    nama_kecamatan: String(r.nama_kecamatan),
    jumlah_umkm: Number(r.jumlah_umkm),
  }));
}

export async function createKecamatan(nama_kecamatan: string) {
  const [result] = await getPool().query<ResultSetHeader>(
    'INSERT INTO kecamatan (nama_kecamatan) VALUES (?)',
    [nama_kecamatan],
  );
  return { id_kecamatan: result.insertId, nama_kecamatan, jumlah_umkm: 0 };
}

export async function updateKecamatan(id: number, nama_kecamatan: string) {
  const [result] = await getPool().query<ResultSetHeader>(
    'UPDATE kecamatan SET nama_kecamatan = ? WHERE id_kecamatan = ?',
    [nama_kecamatan, id],
  );
  if (result.affectedRows === 0) return null;
  const all = await listKecamatan();
  return all.find((k) => k.id_kecamatan === id) ?? null;
}

export async function deleteKecamatan(id: number) {
  try {
    const [result] = await getPool().query<ResultSetHeader>(
      'DELETE FROM kecamatan WHERE id_kecamatan = ?',
      [id],
    );
    return { deleted: result.affectedRows > 0 };
  } catch {
    return { deleted: false, reason: 'Kecamatan masih digunakan oleh data UMKM.' };
  }
}

export async function getSuperAdminCount(): Promise<number> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM admin_users WHERE role = 'super_admin'`,
  );
  return Number(rows[0]?.total ?? 0);
}

export async function findAdminByUsername(username: string): Promise<AdminUserRecord | null> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    'SELECT id_admin, username, nama_lengkap, role, id_umkm, password_hash, created_at FROM admin_users WHERE username = ? LIMIT 1',
    [username],
  );
  if (rows.length === 0) return null;
  const r = rows[0];
  const role = r.role === 'store_admin' ? 'store_admin' : 'super_admin';
  return {
    id_admin: Number(r.id_admin),
    username: String(r.username),
    nama_lengkap: String(r.nama_lengkap),
    role,
    id_umkm: role === 'store_admin' && r.id_umkm !== null ? Number(r.id_umkm) : null,
    password_hash: String(r.password_hash),
    created_at: new Date(r.created_at).toISOString(),
  };
}

export async function createFirstAdmin(
  username: string,
  nama_lengkap: string,
  password_hash: string,
): Promise<AdminUserRecord> {
  const count = await getSuperAdminCount();
  if (count > 0) {
    throw new ConflictError('Akun Super Admin sudah diaktivasi.');
  }
  try {
    const [result] = await getPool().query<ResultSetHeader>(
      `INSERT INTO admin_users (username, nama_lengkap, role, id_umkm, password_hash) VALUES (?, ?, 'super_admin', NULL, ?)`,
      [username, nama_lengkap, password_hash],
    );
    return {
      id_admin: result.insertId,
      username,
      nama_lengkap,
      role: 'super_admin',
      id_umkm: null,
      password_hash,
      created_at: new Date().toISOString(),
    };
  } catch (err) {
    if ((err as { code?: string }).code === 'ER_DUP_ENTRY') {
      throw new ConflictError('Username sudah digunakan.');
    }
    throw err;
  }
}

export async function listStoreAdmins(): Promise<StoreAdminRecord[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `
    SELECT a.id_admin, a.id_umkm, u.nama_umkm, u.pemilik, a.username, a.nama_lengkap, a.created_at
    FROM admin_users a
    INNER JOIN umkm u ON u.id_umkm = a.id_umkm
    WHERE a.role = 'store_admin' AND a.id_umkm IS NOT NULL
    ORDER BY a.id_umkm ASC
    `,
  );
  return rows.map((r) => ({
    id_admin: Number(r.id_admin),
    id_umkm: Number(r.id_umkm),
    nama_umkm: String(r.nama_umkm),
    pemilik: String(r.pemilik),
    username: String(r.username),
    nama_lengkap: String(r.nama_lengkap),
    created_at: new Date(r.created_at).toISOString(),
  }));
}

export async function createStoreAdmin(input: {
  id_umkm: number;
  username: string;
  nama_lengkap: string;
  password_hash: string;
}): Promise<StoreAdminRecord> {
  const store = await getUmkmById(input.id_umkm);
  if (!store) {
    throw new Error('Toko UMKM tidak ditemukan.');
  }
  const [existing] = await getPool().query<RowDataPacket[]>(
    `SELECT id_admin FROM admin_users WHERE id_umkm = ? AND role = 'store_admin' LIMIT 1`,
    [input.id_umkm],
  );
  if (existing.length > 0) {
    throw new ConflictError(
      `Toko "${store.nama_umkm}" sudah memiliki 1 admin khusus. Hapus atau reset admin yang ada terlebih dahulu (aturan 1 toko 1 admin).`,
    );
  }
  try {
    const [result] = await getPool().query<ResultSetHeader>(
      `INSERT INTO admin_users (username, nama_lengkap, role, id_umkm, password_hash) VALUES (?, ?, 'store_admin', ?, ?)`,
      [input.username, input.nama_lengkap, input.id_umkm, input.password_hash],
    );
    return {
      id_admin: result.insertId,
      id_umkm: input.id_umkm,
      nama_umkm: store.nama_umkm,
      pemilik: store.pemilik,
      username: input.username,
      nama_lengkap: input.nama_lengkap,
      created_at: new Date().toISOString(),
    };
  } catch (err) {
    if ((err as { code?: string }).code === 'ER_DUP_ENTRY') {
      throw new ConflictError(
        `Toko ini sudah memiliki 1 admin atau username "${input.username}" sudah dipakai.`,
      );
    }
    throw err;
  }
}

export async function updateStoreAdminPassword(id_admin: number, password_hash: string): Promise<boolean> {
  const [result] = await getPool().query<ResultSetHeader>(
    `UPDATE admin_users SET password_hash = ? WHERE id_admin = ? AND role = 'store_admin'`,
    [password_hash, id_admin],
  );
  return result.affectedRows > 0;
}

export async function deleteStoreAdmin(id_admin: number): Promise<boolean> {
  const [result] = await getPool().query<ResultSetHeader>(
    `DELETE FROM admin_users WHERE id_admin = ? AND role = 'store_admin'`,
    [id_admin],
  );
  return result.affectedRows > 0;
}

export async function listChatMessages(roomId: string): Promise<ChatMessageRecord[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `
    SELECT id_pesan, id_umkm, room_id, client_msg_id, sender_role, sender_name, pesan, created_at
    FROM chat_messages
    WHERE room_id = ?
    ORDER BY created_at ASC, id_pesan ASC
    `,
    [roomId],
  );
  return rows.map((r) => ({
    id_pesan: Number(r.id_pesan),
    id_umkm: Number(r.id_umkm),
    room_id: String(r.room_id),
    client_msg_id: r.client_msg_id ? String(r.client_msg_id) : null,
    sender_role: r.sender_role === 'penjual' ? 'penjual' : 'pembeli',
    sender_name: String(r.sender_name),
    pesan: String(r.pesan),
    created_at: new Date(r.created_at).toISOString(),
  }));
}

export async function saveChatMessage(input: {
  id_umkm: number;
  room_id: string;
  client_msg_id?: string | null;
  sender_role: 'pembeli' | 'penjual';
  sender_name: string;
  pesan: string;
}): Promise<{ message: ChatMessageRecord; deduplicated: boolean }> {
  if (input.client_msg_id) {
    const [existing] = await getPool().query<RowDataPacket[]>(
      `
      SELECT id_pesan, id_umkm, room_id, client_msg_id, sender_role, sender_name, pesan, created_at
      FROM chat_messages
      WHERE room_id = ? AND client_msg_id = ?
      LIMIT 1
      `,
      [input.room_id, input.client_msg_id],
    );
    if (existing.length > 0) {
      const r = existing[0];
      return {
        deduplicated: true,
        message: {
          id_pesan: Number(r.id_pesan),
          id_umkm: Number(r.id_umkm),
          room_id: String(r.room_id),
          client_msg_id: r.client_msg_id ? String(r.client_msg_id) : null,
          sender_role: r.sender_role === 'penjual' ? 'penjual' : 'pembeli',
          sender_name: String(r.sender_name),
          pesan: String(r.pesan),
          created_at: new Date(r.created_at).toISOString(),
        },
      };
    }
  }

  const [result] = await getPool().query<ResultSetHeader>(
    `
    INSERT INTO chat_messages (id_umkm, room_id, client_msg_id, sender_role, sender_name, pesan)
    VALUES (?, ?, ?, ?, ?, ?)
    `,
    [
      input.id_umkm,
      input.room_id,
      input.client_msg_id ?? null,
      input.sender_role,
      input.sender_name,
      input.pesan,
    ],
  );
  const [rows] = await getPool().query<RowDataPacket[]>(
    'SELECT id_pesan, id_umkm, room_id, client_msg_id, sender_role, sender_name, pesan, created_at FROM chat_messages WHERE id_pesan = ?',
    [result.insertId],
  );
  const r = rows[0];
  return {
    deduplicated: false,
    message: {
      id_pesan: Number(r.id_pesan),
      id_umkm: Number(r.id_umkm),
      room_id: String(r.room_id),
      client_msg_id: r.client_msg_id ? String(r.client_msg_id) : null,
      sender_role: r.sender_role === 'penjual' ? 'penjual' : 'pembeli',
      sender_name: String(r.sender_name),
      pesan: String(r.pesan),
      created_at: new Date(r.created_at).toISOString(),
    },
  };
}

export async function listChatRooms(filterIdUmkm?: number): Promise<ChatRoomSummary[]> {
  const hasFilter = typeof filterIdUmkm === 'number' && filterIdUmkm > 0;
  const whereClause = hasFilter ? 'WHERE c.id_umkm = ?' : '';
  const params = hasFilter ? [filterIdUmkm] : [];
  const [rows] = await getPool().query<RowDataPacket[]>(
    `
    SELECT
      c.room_id,
      c.id_umkm,
      u.nama_umkm,
      u.pemilik,
      COALESCE(
        (SELECT cm2.sender_name FROM chat_messages cm2
         WHERE cm2.room_id = c.room_id AND cm2.sender_role = 'pembeli'
         ORDER BY cm2.id_pesan DESC LIMIT 1),
        'Pembeli'
      ) AS buyer_name,
      c.pesan AS last_message,
      c.sender_role AS last_sender_role,
      c.created_at AS last_at,
      stats.total_messages
    FROM chat_messages c
    INNER JOIN (
      SELECT room_id, MAX(id_pesan) AS max_id, COUNT(*) AS total_messages
      FROM chat_messages
      GROUP BY room_id
    ) stats ON stats.max_id = c.id_pesan
    INNER JOIN umkm u ON u.id_umkm = c.id_umkm
    ${whereClause}
    ORDER BY c.created_at DESC
    `,
    params,
  );
  return rows.map((r) => ({
    room_id: String(r.room_id),
    id_umkm: Number(r.id_umkm),
    nama_umkm: String(r.nama_umkm),
    pemilik: String(r.pemilik),
    buyer_name: String(r.buyer_name),
    last_message: String(r.last_message),
    last_sender_role: r.last_sender_role === 'penjual' ? 'penjual' : 'pembeli',
    last_at: new Date(r.last_at).toISOString(),
    total_messages: Number(r.total_messages),
  }));
}
