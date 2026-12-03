import fs from 'node:fs';
import path from 'node:path';
import mysql from 'mysql2/promise';
import type { Pool, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import type { AdminUserRecord } from './auth.ts';
import { computeEffectiveOpenStatus } from './storeHours.ts';

export interface KategoriRecord {
  id_kategori: number;
  nama_kategori: string;
  jumlah_umkm?: number;
}

export interface KecamatanRecord {
  id_kecamatan: number;
  nama_kecamatan: string;
  jumlah_umkm?: number;
}

export interface UmkmRecord {
  id_umkm: number;
  nama_umkm: string;
  id_kategori: number;
  nama_kategori: string;
  id_kecamatan: number;
  nama_kecamatan: string;
  pemilik: string;
  no_wa: string;
  jam_operasional: string;
  alamat: string;
  deskripsi: string;
  status_buka: boolean;
  aktif_beroperasi: boolean;
  has_store_admin: boolean;
  latitude: number;
  longitude: number;
  jarak_meter: number | null;
  updated_at: string;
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

interface EmbeddedUmkmRow {
  id_umkm: number;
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
  updated_at: string;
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

interface EmbeddedStoreData {
  nextKategoriId: number;
  nextKecamatanId: number;
  nextUmkmId: number;
  nextAdminId: number;
  nextChatId?: number;
  kategori_umkm: KategoriRecord[];
  kecamatan: KecamatanRecord[];
  umkm: EmbeddedUmkmRow[];
  admin_users: AdminUserRecord[];
  chat_messages?: ChatMessageRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'umkm_store.json');

const SEED_DATA: EmbeddedStoreData = {
  nextKategoriId: 5,
  nextKecamatanId: 6,
  nextUmkmId: 15,
  nextAdminId: 1,
  kategori_umkm: [
    { id_kategori: 1, nama_kategori: 'Warung Sembako' },
    { id_kategori: 2, nama_kategori: 'Agen Beras & Gas' },
    { id_kategori: 3, nama_kategori: 'Toko Kelontong 24 Jam' },
    { id_kategori: 4, nama_kategori: 'Pasar Segar & Sayur' },
  ],
  kecamatan: [
    { id_kecamatan: 1, nama_kecamatan: 'Merawang (Desa Balunijuk)' },
    { id_kecamatan: 2, nama_kecamatan: 'Mendo Barat' },
    { id_kecamatan: 3, nama_kecamatan: 'Pemali' },
    { id_kecamatan: 4, nama_kecamatan: 'Sungailiat' },
    { id_kecamatan: 5, nama_kecamatan: 'Puding Besar' },
  ],
  umkm: [
    {
      id_umkm: 1,
      nama_umkm: 'Toko Dani Balunijuk',
      id_kategori: 1,
      id_kecamatan: 1,
      pemilik: 'Bapak Dani',
      no_wa: '6281271001122',
      jam_operasional: '06:00 - 21:30 WIB',
      alamat: 'Jl. Raya Balunijuk RT 04, Dusun III, Desa Balunijuk, Kec. Merawang',
      deskripsi:
        'Menyediakan beras pulen, minyak goreng kemasan & curah, telur ayam, gula pasir, mie instan, serta bumbu dapur lengkap untuk warga Dusun III Balunijuk.',
      status_buka: true,
      latitude: -2.0638,
      longitude: 106.0821,
      updated_at: '2026-12-03T08:00:00.000Z',
    },
    {
      id_umkm: 2,
      nama_umkm: 'Toko Sembako Septi',
      id_kategori: 1,
      id_kecamatan: 1,
      pemilik: 'Ibu Septi',
      no_wa: '6281373445566',
      jam_operasional: '06:30 - 21:00 WIB',
      alamat: 'Dusun I, RT/RW 002, Desa Balunijuk, Kec. Merawang',
      deskripsi:
        'Sembako harian keluarga dan anak kos sekitar Balunijuk: beras 5kg/10kg, minyak goreng, tepung terigu, kecap, kopi, dan air galon isi ulang.',
      status_buka: true,
      latitude: -2.0681,
      longitude: 106.0794,
      updated_at: '2026-12-03T08:00:00.000Z',
    },
    {
      id_umkm: 3,
      nama_umkm: 'Kedai Ucu Gerbang UBB',
      id_kategori: 3,
      id_kecamatan: 1,
      pemilik: 'Bang Ucu',
      no_wa: '6285268112233',
      jam_operasional: 'Buka 24 Jam',
      alamat: 'Dusun I, Area Gerbang Masuk Kampus Terpadu UBB, Desa Balunijuk, Kec. Merawang',
      deskripsi:
        'Toko kelontong andalan mahasiswa UBB & warga sekitar kampus: mie instan, telur, beras kemasan 1kg, galon air mineral, token listrik, dan kebutuhan harian.',
      status_buka: true,
      latitude: -2.0695,
      longitude: 106.0779,
      updated_at: '2026-12-03T08:00:00.000Z',
    },
    {
      id_umkm: 4,
      nama_umkm: 'Toko Rosidah',
      id_kategori: 1,
      id_kecamatan: 1,
      pemilik: 'Ibu Rosidah',
      no_wa: '6281929003344',
      jam_operasional: '06:00 - 20:30 WIB',
      alamat: 'RT 005 Dusun II, Desa Balunijuk, Kec. Merawang',
      deskripsi:
        'Warung sembako warga Dusun II Balunijuk menyediakan bahan pokok harian, gula merah, garam, minyak goreng, teh, serta jajanan pasar pagi.',
      status_buka: true,
      latitude: -2.0615,
      longitude: 106.0848,
      updated_at: '2026-12-03T08:00:00.000Z',
    },
    {
      id_umkm: 5,
      nama_umkm: 'Sembako Eko Balunijuk',
      id_kategori: 2,
      id_kecamatan: 1,
      pemilik: 'Bapak Eko Sugiarto',
      no_wa: '6281278904455',
      jam_operasional: '07:00 - 20:00 WIB',
      alamat: 'Dusun II, RT/RW 004, Jl. Raya Balunijuk, Desa Balunijuk, Kec. Merawang',
      deskripsi:
        'Agen eceran dan grosir beras karungan, tukar tabung gas LPG 3kg dan 12kg, minyak goreng jerigen, serta galon air mineral siap antar area Balunijuk.',
      status_buka: true,
      latitude: -2.0602,
      longitude: 106.0865,
      updated_at: '2026-12-03T08:00:00.000Z',
    },
    {
      id_umkm: 6,
      nama_umkm: 'Toko Kelontong Apsah',
      id_kategori: 1,
      id_kecamatan: 1,
      pemilik: 'Ibu Apsah',
      no_wa: '6285377889900',
      jam_operasional: '06:00 - 21:00 WIB',
      alamat: 'Jl. Dusun III, Desa Balunijuk, Kec. Merawang',
      deskripsi:
        'Toko kelontong kebutuhan pokok harian warga Dusun III Balunijuk: beras, minyak goreng, gula pasir, sabun, deterjen, dan perlengkapan rumah tangga.',
      status_buka: true,
      latitude: -2.0589,
      longitude: 106.0879,
      updated_at: '2026-12-03T08:00:00.000Z',
    },
    {
      id_umkm: 7,
      nama_umkm: 'Toko Ilham Balunijuk',
      id_kategori: 1,
      id_kecamatan: 1,
      pemilik: 'Bapak Ilham',
      no_wa: '6281288112299',
      jam_operasional: '06:30 - 21:00 WIB',
      alamat: 'Dusun I, RT 002, Desa Balunijuk, Kec. Merawang',
      deskripsi:
        'Menyediakan sembako lengkap untuk kebutuhan dapur sehari-hari, telur ayam, tepung terigu, kecap, serta gas LPG 3kg.',
      status_buka: true,
      latitude: -2.0672,
      longitude: 106.0803,
      updated_at: '2026-12-03T08:00:00.000Z',
    },
    {
      id_umkm: 8,
      nama_umkm: 'Toko Rejab',
      id_kategori: 1,
      id_kecamatan: 1,
      pemilik: 'Bapak Rejab',
      no_wa: '6285788990011',
      jam_operasional: '06:00 - 21:30 WIB',
      alamat: 'Dusun I, Sekitar Gang Mahoni, Desa Balunijuk, Kec. Merawang',
      deskripsi:
        'Warung kelontong keluarga dan mahasiswa di sekitar Gang Mahoni menyediakan beras eceran, minyak goreng, mie instan, dan air mineral galon.',
      status_buka: true,
      latitude: -2.0664,
      longitude: 106.0785,
      updated_at: '2026-12-03T08:00:00.000Z',
    },
    {
      id_umkm: 9,
      nama_umkm: 'Perdagangan Elizah',
      id_kategori: 3,
      id_kecamatan: 1,
      pemilik: 'Ibu Elizah',
      no_wa: '6281366778801',
      jam_operasional: 'Buka 24 Jam',
      alamat: 'Dusun I, Simpang 3 Kampus UBB, Desa Balunijuk, Kec. Merawang',
      deskripsi:
        'Kios kebutuhan harian di Simpang 3 Kampus UBB: air minum, kopi, roti, telur, minyak goreng kemasan, serta sembako praktis untuk anak kos.',
      status_buka: true,
      latitude: -2.0704,
      longitude: 106.0764,
      updated_at: '2026-12-03T08:00:00.000Z',
    },
    {
      id_umkm: 10,
      nama_umkm: 'Agen Sayur & Sembako Witri',
      id_kategori: 4,
      id_kecamatan: 1,
      pemilik: 'Ibu Witri',
      no_wa: '6285267114422',
      jam_operasional: '05:30 - 17:00 WIB',
      alamat: 'Dusun III, Desa Balunijuk, Kec. Merawang',
      deskripsi:
        'Sayuran segar pagi hari, cabai, bawang merah/putih, tempe tahu, ikan segar, santan kelapa, dan bumbu dapur untuk warga Balunijuk.',
      status_buka: true,
      latitude: -2.0574,
      longitude: 106.0894,
      updated_at: '2026-12-03T08:00:00.000Z',
    },
    {
      id_umkm: 11,
      nama_umkm: 'Toko Husni Balunijuk',
      id_kategori: 2,
      id_kecamatan: 1,
      pemilik: 'Bapak Husni',
      no_wa: '6281990112255',
      jam_operasional: '07:00 - 20:30 WIB',
      alamat: 'Jl. Raya Balunijuk, Dusun I, Desa Balunijuk, Kec. Merawang',
      deskripsi:
        'Menyediakan beras karungan berbagai ukuran, minyak goreng, gula pasir, terigu, serta tukar tabung gas LPG 3kg dan galon isi ulang.',
      status_buka: true,
      latitude: -2.0653,
      longitude: 106.0811,
      updated_at: '2026-12-03T08:00:00.000Z',
    },
    {
      id_umkm: 12,
      nama_umkm: 'Toko Yuni',
      id_kategori: 3,
      id_kecamatan: 1,
      pemilik: 'Ibu Yuni',
      no_wa: '6285678901122',
      jam_operasional: '06:00 - 23:00 WIB',
      alamat: 'Dusun I, Kawasan Kos Mahasiswa UBB, Desa Balunijuk, Kec. Merawang',
      deskripsi:
        'Warung kelontong ramah mahasiswa menyediakan beras kemasan 1kg-5kg, telur, minyak goreng mini, mie instan, alat mandi, dan token listrik.',
      status_buka: true,
      latitude: -2.0712,
      longitude: 106.0788,
      updated_at: '2026-12-03T08:00:00.000Z',
    },
    {
      id_umkm: 13,
      nama_umkm: 'Toko Siti Balunijuk',
      id_kategori: 1,
      id_kecamatan: 1,
      pemilik: 'Ibu Siti',
      no_wa: '6281271223344',
      jam_operasional: '06:30 - 20:30 WIB',
      alamat: 'Jl. Desa Balunijuk, Dusun II, Desa Balunijuk, Kec. Merawang',
      deskripsi:
        'Toko sembako harian menyediakan bahan pokok rumah tangga: beras, gula merah, garam, minyak goreng, kecap, sarden, dan kebutuhan dapur.',
      status_buka: true,
      latitude: -2.0626,
      longitude: 106.0837,
      updated_at: '2026-12-03T08:00:00.000Z',
    },
    {
      id_umkm: 14,
      nama_umkm: 'Kedai Pasundan Balunijuk',
      id_kategori: 1,
      id_kecamatan: 1,
      pemilik: 'Kang Asep',
      no_wa: '6285388997766',
      jam_operasional: '07:00 - 21:00 WIB',
      alamat: 'Dusun I, Jl. Raya Balunijuk, Desa Balunijuk, Kec. Merawang',
      deskripsi:
        'Menyediakan sembako harian, bumbu masakan Nusantara, telur, beras, minyak goreng, serta makanan ringan khas Sunda untuk warga dan mahasiswa.',
      status_buka: true,
      latitude: -2.0688,
      longitude: 106.0769,
      updated_at: '2026-12-03T08:00:00.000Z',
    },
  ],
  admin_users: [],
};

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

class EmbeddedStore {
  private load(): EmbeddedStoreData {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_PATH)) {
      fs.writeFileSync(STORE_PATH, JSON.stringify(SEED_DATA, null, 2), 'utf8');
      return structuredClone(SEED_DATA);
    }
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      return JSON.parse(raw) as EmbeddedStoreData;
    } catch {
      fs.writeFileSync(STORE_PATH, JSON.stringify(SEED_DATA, null, 2), 'utf8');
      return structuredClone(SEED_DATA);
    }
  }

  private save(data: EmbeddedStoreData): void {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
  }

  listUmkm(filter: UmkmFilterQuery): UmkmRecord[] {
    const data = this.load();
    const katMap = new Map(data.kategori_umkm.map((k) => [k.id_kategori, k.nama_kategori]));
    const kecMap = new Map(data.kecamatan.map((k) => [k.id_kecamatan, k.nama_kecamatan]));
    const storeAdminSet = new Set(
      data.admin_users
        .filter((a) => a.role === 'store_admin' && typeof a.id_umkm === 'number' && a.id_umkm > 0)
        .map((a) => a.id_umkm as number),
    );

    let items: UmkmRecord[] = data.umkm.map((row) => {
      const aktif = Boolean(row.status_buka);
      return {
        ...row,
        aktif_beroperasi: aktif,
        has_store_admin: storeAdminSet.has(row.id_umkm),
        status_buka: computeEffectiveOpenStatus(row.jam_operasional, aktif),
        nama_kategori: katMap.get(row.id_kategori) ?? 'Lainnya',
        nama_kecamatan: kecMap.get(row.id_kecamatan) ?? 'Lainnya',
        jarak_meter:
          typeof filter.lat === 'number' && typeof filter.lng === 'number'
            ? haversineMeters(filter.lat, filter.lng, row.latitude, row.longitude)
            : null,
      };
    });

    if (filter.q) {
      const q = filter.q.toLowerCase();
      items = items.filter(
        (u) =>
          u.nama_umkm.toLowerCase().includes(q) ||
          u.deskripsi.toLowerCase().includes(q) ||
          u.alamat.toLowerCase().includes(q) ||
          u.pemilik.toLowerCase().includes(q) ||
          u.nama_kecamatan.toLowerCase().includes(q),
      );
    }
    if (filter.id_kategori) {
      items = items.filter((u) => u.id_kategori === filter.id_kategori);
    }
    if (filter.id_kecamatan) {
      items = items.filter((u) => u.id_kecamatan === filter.id_kecamatan);
    }
    if (filter.only_open) {
      items = items.filter((u) => u.status_buka);
    }
    if (typeof filter.radius === 'number' && filter.radius > 0 && typeof filter.lat === 'number' && typeof filter.lng === 'number') {
      items = items.filter((u) => u.jarak_meter !== null && u.jarak_meter <= filter.radius!);
    }

    if (typeof filter.lat === 'number' && typeof filter.lng === 'number') {
      items.sort((a, b) => (a.jarak_meter ?? 0) - (b.jarak_meter ?? 0));
    } else {
      items.sort((a, b) => a.id_umkm - b.id_umkm);
    }
    return items;
  }

  getUmkmById(id: number): UmkmRecord | null {
    const data = this.load();
    const row = data.umkm.find((u) => u.id_umkm === id);
    if (!row) return null;
    const kat = data.kategori_umkm.find((k) => k.id_kategori === row.id_kategori);
    const kec = data.kecamatan.find((k) => k.id_kecamatan === row.id_kecamatan);
    const hasAdmin = data.admin_users.some((a) => a.role === 'store_admin' && a.id_umkm === id);
    const aktif = Boolean(row.status_buka);
    return {
      ...row,
      aktif_beroperasi: aktif,
      has_store_admin: hasAdmin,
      status_buka: computeEffectiveOpenStatus(row.jam_operasional, aktif),
      nama_kategori: kat?.nama_kategori ?? 'Lainnya',
      nama_kecamatan: kec?.nama_kecamatan ?? 'Lainnya',
      jarak_meter: null,
    };
  }

  createUmkm(input: UmkmInput): UmkmRecord {
    const data = this.load();
    const katExists = data.kategori_umkm.some((k) => k.id_kategori === input.id_kategori);
    const kecExists = data.kecamatan.some((k) => k.id_kecamatan === input.id_kecamatan);
    if (!katExists || !kecExists) {
      throw new Error('Kategori atau Kecamatan tidak ditemukan.');
    }
    const id_umkm = data.nextUmkmId++;
    const row: EmbeddedUmkmRow = {
      id_umkm,
      ...input,
      updated_at: new Date().toISOString(),
    };
    data.umkm.push(row);
    this.save(data);
    return this.getUmkmById(id_umkm)!;
  }

  updateUmkm(id: number, input: UmkmInput): UmkmRecord | null {
    const data = this.load();
    const index = data.umkm.findIndex((u) => u.id_umkm === id);
    if (index === -1) return null;
    const katExists = data.kategori_umkm.some((k) => k.id_kategori === input.id_kategori);
    const kecExists = data.kecamatan.some((k) => k.id_kecamatan === input.id_kecamatan);
    if (!katExists || !kecExists) {
      throw new Error('Kategori atau Kecamatan tidak ditemukan.');
    }
    data.umkm[index] = {
      id_umkm: id,
      ...input,
      updated_at: new Date().toISOString(),
    };
    this.save(data);
    return this.getUmkmById(id)!;
  }

  deleteUmkm(id: number): boolean {
    const data = this.load();
    const before = data.umkm.length;
    data.umkm = data.umkm.filter((u) => u.id_umkm !== id);
    if (data.umkm.length === before) return false;
    data.admin_users = data.admin_users.filter((a) => !(a.role === 'store_admin' && a.id_umkm === id));
    if (data.chat_messages) {
      data.chat_messages = data.chat_messages.filter((m) => m.id_umkm !== id);
    }
    this.save(data);
    return true;
  }

  listKategori(): KategoriRecord[] {
    const data = this.load();
    return data.kategori_umkm.map((k) => ({
      ...k,
      jumlah_umkm: data.umkm.filter((u) => u.id_kategori === k.id_kategori).length,
    }));
  }

  createKategori(nama_kategori: string): KategoriRecord {
    const data = this.load();
    const dup = data.kategori_umkm.some(
      (k) => k.nama_kategori.toLowerCase() === nama_kategori.toLowerCase(),
    );
    if (dup) throw new Error('Nama kategori sudah ada.');
    const created: KategoriRecord = {
      id_kategori: data.nextKategoriId++,
      nama_kategori,
    };
    data.kategori_umkm.push(created);
    this.save(data);
    return { ...created, jumlah_umkm: 0 };
  }

  updateKategori(id: number, nama_kategori: string): KategoriRecord | null {
    const data = this.load();
    const idx = data.kategori_umkm.findIndex((k) => k.id_kategori === id);
    if (idx === -1) return null;
    const dup = data.kategori_umkm.some(
      (k) => k.id_kategori !== id && k.nama_kategori.toLowerCase() === nama_kategori.toLowerCase(),
    );
    if (dup) throw new Error('Nama kategori sudah ada.');
    data.kategori_umkm[idx].nama_kategori = nama_kategori;
    this.save(data);
    return {
      ...data.kategori_umkm[idx],
      jumlah_umkm: data.umkm.filter((u) => u.id_kategori === id).length,
    };
  }

  deleteKategori(id: number): { deleted: boolean; reason?: string } {
    const data = this.load();
    const inUse = data.umkm.some((u) => u.id_kategori === id);
    if (inUse) {
      return { deleted: false, reason: 'Kategori masih digunakan oleh data UMKM.' };
    }
    const before = data.kategori_umkm.length;
    data.kategori_umkm = data.kategori_umkm.filter((k) => k.id_kategori !== id);
    if (data.kategori_umkm.length === before) return { deleted: false };
    this.save(data);
    return { deleted: true };
  }

  listKecamatan(): KecamatanRecord[] {
    const data = this.load();
    return data.kecamatan.map((k) => ({
      ...k,
      jumlah_umkm: data.umkm.filter((u) => u.id_kecamatan === k.id_kecamatan).length,
    }));
  }

  createKecamatan(nama_kecamatan: string): KecamatanRecord {
    const data = this.load();
    const dup = data.kecamatan.some(
      (k) => k.nama_kecamatan.toLowerCase() === nama_kecamatan.toLowerCase(),
    );
    if (dup) throw new Error('Nama kecamatan sudah ada.');
    const created: KecamatanRecord = {
      id_kecamatan: data.nextKecamatanId++,
      nama_kecamatan,
    };
    data.kecamatan.push(created);
    this.save(data);
    return { ...created, jumlah_umkm: 0 };
  }

  updateKecamatan(id: number, nama_kecamatan: string): KecamatanRecord | null {
    const data = this.load();
    const idx = data.kecamatan.findIndex((k) => k.id_kecamatan === id);
    if (idx === -1) return null;
    const dup = data.kecamatan.some(
      (k) => k.id_kecamatan !== id && k.nama_kecamatan.toLowerCase() === nama_kecamatan.toLowerCase(),
    );
    if (dup) throw new Error('Nama kecamatan sudah ada.');
    data.kecamatan[idx].nama_kecamatan = nama_kecamatan;
    this.save(data);
    return {
      ...data.kecamatan[idx],
      jumlah_umkm: data.umkm.filter((u) => u.id_kecamatan === id).length,
    };
  }

  deleteKecamatan(id: number): { deleted: boolean; reason?: string } {
    const data = this.load();
    const inUse = data.umkm.some((u) => u.id_kecamatan === id);
    if (inUse) {
      return { deleted: false, reason: 'Kecamatan masih digunakan oleh data UMKM.' };
    }
    const before = data.kecamatan.length;
    data.kecamatan = data.kecamatan.filter((k) => k.id_kecamatan !== id);
    if (data.kecamatan.length === before) return { deleted: false };
    this.save(data);
    return { deleted: true };
  }

  private normalizeAdminRecord(raw: AdminUserRecord): AdminUserRecord {
    const role = raw.role === 'store_admin' ? 'store_admin' : 'super_admin';
    return {
      ...raw,
      role,
      id_umkm: role === 'store_admin' && typeof raw.id_umkm === 'number' ? raw.id_umkm : null,
    };
  }

  getSuperAdminCount(): number {
    return this.load().admin_users.filter((a) => a.role !== 'store_admin').length;
  }

  findAdminByUsername(username: string): AdminUserRecord | null {
    const data = this.load();
    const found = data.admin_users.find((a) => a.username === username);
    return found ? this.normalizeAdminRecord(found) : null;
  }

  createFirstAdmin(username: string, nama_lengkap: string, password_hash: string): AdminUserRecord {
    const data = this.load();
    const superCount = data.admin_users.filter((a) => a.role !== 'store_admin').length;
    if (superCount > 0) {
      throw new ConflictError('Akun Super Admin sudah diaktivasi.');
    }
    if (data.admin_users.some((a) => a.username === username)) {
      throw new ConflictError('Username sudah digunakan.');
    }
    const admin: AdminUserRecord = {
      id_admin: data.nextAdminId++,
      username,
      nama_lengkap,
      role: 'super_admin',
      id_umkm: null,
      password_hash,
      created_at: new Date().toISOString(),
    };
    data.admin_users.push(admin);
    this.save(data);
    return admin;
  }

  listStoreAdmins(): StoreAdminRecord[] {
    const data = this.load();
    const storeMap = new Map(data.umkm.map((u) => [u.id_umkm, u]));
    return data.admin_users
      .filter((a) => a.role === 'store_admin' && typeof a.id_umkm === 'number')
      .map((a) => {
        const store = storeMap.get(a.id_umkm as number);
        return {
          id_admin: a.id_admin,
          id_umkm: a.id_umkm as number,
          nama_umkm: store?.nama_umkm ?? `Toko #${a.id_umkm}`,
          pemilik: store?.pemilik ?? '-',
          username: a.username,
          nama_lengkap: a.nama_lengkap,
          created_at: a.created_at,
        };
      })
      .sort((a, b) => a.id_umkm - b.id_umkm);
  }

  createStoreAdmin(input: {
    id_umkm: number;
    username: string;
    nama_lengkap: string;
    password_hash: string;
  }): StoreAdminRecord {
    const data = this.load();
    const store = data.umkm.find((u) => u.id_umkm === input.id_umkm);
    if (!store) {
      throw new Error('Toko UMKM tidak ditemukan.');
    }
    if (data.admin_users.some((a) => a.role === 'store_admin' && a.id_umkm === input.id_umkm)) {
      throw new ConflictError(
        `Toko "${store.nama_umkm}" sudah memiliki 1 admin khusus. Hapus atau reset admin yang ada terlebih dahulu (aturan 1 toko 1 admin).`,
      );
    }
    if (data.admin_users.some((a) => a.username === input.username)) {
      throw new ConflictError(`Username "${input.username}" sudah dipakai akun lain.`);
    }
    const record: AdminUserRecord = {
      id_admin: data.nextAdminId++,
      username: input.username,
      nama_lengkap: input.nama_lengkap,
      role: 'store_admin',
      id_umkm: input.id_umkm,
      password_hash: input.password_hash,
      created_at: new Date().toISOString(),
    };
    data.admin_users.push(record);
    this.save(data);
    return {
      id_admin: record.id_admin,
      id_umkm: input.id_umkm,
      nama_umkm: store.nama_umkm,
      pemilik: store.pemilik,
      username: record.username,
      nama_lengkap: record.nama_lengkap,
      created_at: record.created_at,
    };
  }

  updateStoreAdminPassword(id_admin: number, password_hash: string): boolean {
    const data = this.load();
    const idx = data.admin_users.findIndex((a) => a.id_admin === id_admin && a.role === 'store_admin');
    if (idx === -1) return false;
    data.admin_users[idx].password_hash = password_hash;
    this.save(data);
    return true;
  }

  deleteStoreAdmin(id_admin: number): boolean {
    const data = this.load();
    const before = data.admin_users.length;
    data.admin_users = data.admin_users.filter((a) => !(a.id_admin === id_admin && a.role === 'store_admin'));
    if (data.admin_users.length === before) return false;
    this.save(data);
    return true;
  }

  listChatMessages(roomId: string): ChatMessageRecord[] {
    const data = this.load();
    const list = data.chat_messages ?? [];
    return list
      .filter((m) => m.room_id === roomId)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  }

  saveChatMessage(input: {
    id_umkm: number;
    room_id: string;
    client_msg_id?: string | null;
    sender_role: 'pembeli' | 'penjual';
    sender_name: string;
    pesan: string;
  }): { message: ChatMessageRecord; deduplicated: boolean } {
    const data = this.load();
    data.chat_messages = data.chat_messages ?? [];
    data.nextChatId = data.nextChatId ?? 1;

    if (input.client_msg_id) {
      const existing = data.chat_messages.find(
        (m) => m.room_id === input.room_id && m.client_msg_id === input.client_msg_id,
      );
      if (existing) {
        return { message: existing, deduplicated: true };
      }
    }

    const msg: ChatMessageRecord = {
      id_pesan: data.nextChatId++,
      id_umkm: input.id_umkm,
      room_id: input.room_id,
      client_msg_id: input.client_msg_id ?? null,
      sender_role: input.sender_role,
      sender_name: input.sender_name,
      pesan: input.pesan,
      created_at: new Date().toISOString(),
    };
    data.chat_messages.push(msg);
    this.save(data);
    return { message: msg, deduplicated: false };
  }

  listChatRooms(filterIdUmkm?: number): ChatRoomSummary[] {
    const data = this.load();
    const messages = data.chat_messages ?? [];
    const storeMap = new Map(data.umkm.map((u) => [u.id_umkm, u]));
    const roomGroups = new Map<string, ChatMessageRecord[]>();

    for (const msg of messages) {
      if (typeof filterIdUmkm === 'number' && msg.id_umkm !== filterIdUmkm) {
        continue;
      }
      const group = roomGroups.get(msg.room_id);
      if (group) {
        group.push(msg);
      } else {
        roomGroups.set(msg.room_id, [msg]);
      }
    }

    const summaries: ChatRoomSummary[] = [];
    for (const [room_id, msgs] of roomGroups.entries()) {
      msgs.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
      const last = msgs[msgs.length - 1];
      const store = storeMap.get(last.id_umkm);
      const latestBuyerMsg = [...msgs].reverse().find((m) => m.sender_role === 'pembeli');
      summaries.push({
        room_id,
        id_umkm: last.id_umkm,
        nama_umkm: store?.nama_umkm ?? `Toko #${last.id_umkm}`,
        pemilik: store?.pemilik ?? 'Penjual',
        buyer_name: latestBuyerMsg?.sender_name ?? 'Pembeli',
        last_message: last.pesan,
        last_sender_role: last.sender_role,
        last_at: last.created_at,
        total_messages: msgs.length,
      });
    }

    summaries.sort((a, b) => new Date(b.last_at).getTime() - new Date(a.last_at).getTime());
    return summaries;
  }
}

class DatabaseService {
  private pool: Pool | null = null;
  private mode: 'mysql' | 'embedded' = 'embedded';
  private embedded = new EmbeddedStore();

  async init(): Promise<void> {
    const host = process.env.DB_HOST?.trim();
    const user = process.env.DB_USER?.trim();
    const database = process.env.DB_NAME?.trim();

    if (host && user && database) {
      try {
        const pool = mysql.createPool({
          host,
          port: Number(process.env.DB_PORT || 3306),
          user,
          password: process.env.DB_PASSWORD || '',
          database,
          waitForConnections: true,
          connectionLimit: 10,
        });
        await pool.query('SELECT 1');
        await this.ensureAdminRoleSchema(pool, database);
        this.pool = pool;
        this.mode = 'mysql';
        console.log('[DB] Terhubung ke MySQL Spatial (db_umkm_toko)');
        return;
      } catch (err) {
        console.warn('[DB] MySQL tidak terjangkau, menggunakan penyimpanan lokal tertanam:', (err as Error).message);
      }
    }
    this.mode = 'embedded';
  }

  private async ensureAdminRoleSchema(pool: Pool, database: string): Promise<void> {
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
  }

  getMode(): 'mysql' | 'embedded' {
    return this.mode;
  }

  async listUmkm(filter: UmkmFilterQuery): Promise<UmkmRecord[]> {
    if (!this.pool) {
      return this.embedded.listUmkm(filter);
    }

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

    const [rows] = await this.pool.query<RowDataPacket[]>(sql, params);
    let items: UmkmRecord[] = rows.map((r) => {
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

  async getUmkmById(id: number): Promise<UmkmRecord | null> {
    if (!this.pool) {
      return this.embedded.getUmkmById(id);
    }
    const [rows] = await this.pool.query<RowDataPacket[]>(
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

  async createUmkm(input: UmkmInput): Promise<UmkmRecord> {
    if (!this.pool) {
      return this.embedded.createUmkm(input);
    }
    const pointWkt = `POINT(${input.latitude} ${input.longitude})`;
    const [result] = await this.pool.query<ResultSetHeader>(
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
    return (await this.getUmkmById(result.insertId))!;
  }

  async updateUmkm(id: number, input: UmkmInput): Promise<UmkmRecord | null> {
    if (!this.pool) {
      return this.embedded.updateUmkm(id, input);
    }
    const pointWkt = `POINT(${input.latitude} ${input.longitude})`;
    const [result] = await this.pool.query<ResultSetHeader>(
      `
      UPDATE umkm SET
        nama_umkm = ?,
        id_kategori = ?,
        id_kecamatan = ?,
        pemilik = ?,
        no_wa = ?,
        jam_operasional = ?,
        alamat = ?,
        deskripsi = ?,
        status_buka = ?,
        lokasi = ST_GeomFromText(?, 4326)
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
    return this.getUmkmById(id);
  }

  async deleteUmkm(id: number): Promise<boolean> {
    if (!this.pool) {
      return this.embedded.deleteUmkm(id);
    }
    const [result] = await this.pool.query<ResultSetHeader>('DELETE FROM umkm WHERE id_umkm = ?', [id]);
    return result.affectedRows > 0;
  }

  async listKategori(): Promise<KategoriRecord[]> {
    if (!this.pool) {
      return this.embedded.listKategori();
    }
    const [rows] = await this.pool.query<RowDataPacket[]>(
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

  async createKategori(nama_kategori: string): Promise<KategoriRecord> {
    if (!this.pool) {
      return this.embedded.createKategori(nama_kategori);
    }
    const [result] = await this.pool.query<ResultSetHeader>(
      'INSERT INTO kategori_umkm (nama_kategori) VALUES (?)',
      [nama_kategori],
    );
    return { id_kategori: result.insertId, nama_kategori, jumlah_umkm: 0 };
  }

  async updateKategori(id: number, nama_kategori: string): Promise<KategoriRecord | null> {
    if (!this.pool) {
      return this.embedded.updateKategori(id, nama_kategori);
    }
    const [result] = await this.pool.query<ResultSetHeader>(
      'UPDATE kategori_umkm SET nama_kategori = ? WHERE id_kategori = ?',
      [nama_kategori, id],
    );
    if (result.affectedRows === 0) return null;
    const all = await this.listKategori();
    return all.find((k) => k.id_kategori === id) ?? null;
  }

  async deleteKategori(id: number): Promise<{ deleted: boolean; reason?: string }> {
    if (!this.pool) {
      return this.embedded.deleteKategori(id);
    }
    try {
      const [result] = await this.pool.query<ResultSetHeader>(
        'DELETE FROM kategori_umkm WHERE id_kategori = ?',
        [id],
      );
      return { deleted: result.affectedRows > 0 };
    } catch {
      return { deleted: false, reason: 'Kategori masih digunakan oleh data UMKM.' };
    }
  }

  async listKecamatan(): Promise<KecamatanRecord[]> {
    if (!this.pool) {
      return this.embedded.listKecamatan();
    }
    const [rows] = await this.pool.query<RowDataPacket[]>(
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

  async createKecamatan(nama_kecamatan: string): Promise<KecamatanRecord> {
    if (!this.pool) {
      return this.embedded.createKecamatan(nama_kecamatan);
    }
    const [result] = await this.pool.query<ResultSetHeader>(
      'INSERT INTO kecamatan (nama_kecamatan) VALUES (?)',
      [nama_kecamatan],
    );
    return { id_kecamatan: result.insertId, nama_kecamatan, jumlah_umkm: 0 };
  }

  async updateKecamatan(id: number, nama_kecamatan: string): Promise<KecamatanRecord | null> {
    if (!this.pool) {
      return this.embedded.updateKecamatan(id, nama_kecamatan);
    }
    const [result] = await this.pool.query<ResultSetHeader>(
      'UPDATE kecamatan SET nama_kecamatan = ? WHERE id_kecamatan = ?',
      [nama_kecamatan, id],
    );
    if (result.affectedRows === 0) return null;
    const all = await this.listKecamatan();
    return all.find((k) => k.id_kecamatan === id) ?? null;
  }

  async deleteKecamatan(id: number): Promise<{ deleted: boolean; reason?: string }> {
    if (!this.pool) {
      return this.embedded.deleteKecamatan(id);
    }
    try {
      const [result] = await this.pool.query<ResultSetHeader>(
        'DELETE FROM kecamatan WHERE id_kecamatan = ?',
        [id],
      );
      return { deleted: result.affectedRows > 0 };
    } catch {
      return { deleted: false, reason: 'Kecamatan masih digunakan oleh data UMKM.' };
    }
  }

  async getSuperAdminCount(): Promise<number> {
    if (!this.pool) {
      return this.embedded.getSuperAdminCount();
    }
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM admin_users WHERE role = 'super_admin'`,
    );
    return Number(rows[0]?.total ?? 0);
  }

  async findAdminByUsername(username: string): Promise<AdminUserRecord | null> {
    if (!this.pool) {
      return this.embedded.findAdminByUsername(username);
    }
    const [rows] = await this.pool.query<RowDataPacket[]>(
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

  async createFirstAdmin(username: string, nama_lengkap: string, password_hash: string): Promise<AdminUserRecord> {
    if (!this.pool) {
      return this.embedded.createFirstAdmin(username, nama_lengkap, password_hash);
    }
    const count = await this.getSuperAdminCount();
    if (count > 0) {
      throw new ConflictError('Akun Super Admin sudah diaktivasi.');
    }
    try {
      const [result] = await this.pool.query<ResultSetHeader>(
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

  async listStoreAdmins(): Promise<StoreAdminRecord[]> {
    if (!this.pool) {
      return this.embedded.listStoreAdmins();
    }
    const [rows] = await this.pool.query<RowDataPacket[]>(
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

  async createStoreAdmin(input: {
    id_umkm: number;
    username: string;
    nama_lengkap: string;
    password_hash: string;
  }): Promise<StoreAdminRecord> {
    if (!this.pool) {
      return this.embedded.createStoreAdmin(input);
    }
    const store = await this.getUmkmById(input.id_umkm);
    if (!store) {
      throw new Error('Toko UMKM tidak ditemukan.');
    }
    const [existingStoreAdmin] = await this.pool.query<RowDataPacket[]>(
      `SELECT id_admin FROM admin_users WHERE id_umkm = ? AND role = 'store_admin' LIMIT 1`,
      [input.id_umkm],
    );
    if (existingStoreAdmin.length > 0) {
      throw new ConflictError(
        `Toko "${store.nama_umkm}" sudah memiliki 1 admin khusus. Hapus atau reset admin yang ada terlebih dahulu (aturan 1 toko 1 admin).`,
      );
    }
    try {
      const [result] = await this.pool.query<ResultSetHeader>(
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

  async updateStoreAdminPassword(id_admin: number, password_hash: string): Promise<boolean> {
    if (!this.pool) {
      return this.embedded.updateStoreAdminPassword(id_admin, password_hash);
    }
    const [result] = await this.pool.query<ResultSetHeader>(
      `UPDATE admin_users SET password_hash = ? WHERE id_admin = ? AND role = 'store_admin'`,
      [password_hash, id_admin],
    );
    return result.affectedRows > 0;
  }

  async deleteStoreAdmin(id_admin: number): Promise<boolean> {
    if (!this.pool) {
      return this.embedded.deleteStoreAdmin(id_admin);
    }
    const [result] = await this.pool.query<ResultSetHeader>(
      `DELETE FROM admin_users WHERE id_admin = ? AND role = 'store_admin'`,
      [id_admin],
    );
    return result.affectedRows > 0;
  }

  async listChatMessages(roomId: string): Promise<ChatMessageRecord[]> {
    if (!this.pool) {
      return this.embedded.listChatMessages(roomId);
    }
    const [rows] = await this.pool.query<RowDataPacket[]>(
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

  async saveChatMessage(input: {
    id_umkm: number;
    room_id: string;
    client_msg_id?: string | null;
    sender_role: 'pembeli' | 'penjual';
    sender_name: string;
    pesan: string;
  }): Promise<{ message: ChatMessageRecord; deduplicated: boolean }> {
    if (!this.pool) {
      return this.embedded.saveChatMessage(input);
    }
    if (input.client_msg_id) {
      const [existing] = await this.pool.query<RowDataPacket[]>(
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

    const [result] = await this.pool.query<ResultSetHeader>(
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
    const [rows] = await this.pool.query<RowDataPacket[]>(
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

  async listChatRooms(filterIdUmkm?: number): Promise<ChatRoomSummary[]> {
    if (!this.pool) {
      return this.embedded.listChatRooms(filterIdUmkm);
    }
    const hasFilter = typeof filterIdUmkm === 'number' && filterIdUmkm > 0;
    const whereClause = hasFilter ? 'WHERE c.id_umkm = ?' : '';
    const params = hasFilter ? [filterIdUmkm] : [];
    const [rows] = await this.pool.query<RowDataPacket[]>(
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
}

export const db = new DatabaseService();
