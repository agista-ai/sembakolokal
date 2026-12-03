export interface KategoriItem {
  id_kategori: number;
  nama_kategori: string;
  jumlah_umkm?: number;
}

export interface KecamatanItem {
  id_kecamatan: number;
  nama_kecamatan: string;
  jumlah_umkm?: number;
}

export interface UmkmItem {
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
  aktif_beroperasi?: boolean;
  has_store_admin?: boolean;
  latitude: number;
  longitude: number;
  jarak_meter: number | null;
  updated_at: string;
}

export interface UmkmFormPayload {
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

export type AdminRole = 'super_admin' | 'store_admin';

export interface AdminUser {
  username: string;
  nama_lengkap: string;
  role: AdminRole;
  id_umkm: number | null;
  nama_umkm: string | null;
}

export interface StoreAdminAssignment {
  id_admin: number;
  id_umkm: number;
  nama_umkm: string;
  pemilik: string;
  username: string;
  nama_lengkap: string;
  created_at: string;
}

export interface AuthStatusResponse {
  requiresSetup: boolean;
  authenticated: boolean;
  admin: AdminUser | null;
}

export interface ChatMessageItem {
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

export interface ChatParticipants {
  pembeliOnline: number;
  penjualOnline: number;
}

export function formatJarak(meters: number | null): string {
  if (meters === null || !Number.isFinite(meters)) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function toSafeGoogleMapsUrl(lat: number, lng: number): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return '#';
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

export function getChatWsUrl(): string {
  const apiBase = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');
  if (apiBase) {
    const parsed = new URL(apiBase);
    const proto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${parsed.host}/ws/chat`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/chat`;
}
