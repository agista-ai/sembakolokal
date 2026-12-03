import type {
  AdminUser,
  AuthStatusResponse,
  ChatMessageItem,
  ChatRoomSummary,
  KategoriItem,
  KecamatanItem,
  StoreAdminAssignment,
  UmkmFormPayload,
  UmkmItem,
} from './types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    const errMsg =
      parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as { error: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : `Permintaan gagal (${res.status})`;
    throw new Error(errMsg);
  }

  return parsed as T;
}

export async function fetchHealth(): Promise<{ ok: boolean; databaseMode: 'mysql' | 'embedded' }> {
  return requestJson('/api/health');
}

export async function fetchUmkmList(params: {
  q?: string;
  id_kategori?: number | '';
  id_kecamatan?: number | '';
  lat?: number | null;
  lng?: number | null;
  only_open?: boolean;
}): Promise<UmkmItem[]> {
  const sp = new URLSearchParams();
  if (params.q) sp.set('q', params.q);
  if (params.id_kategori) sp.set('id_kategori', String(params.id_kategori));
  if (params.id_kecamatan) sp.set('id_kecamatan', String(params.id_kecamatan));
  if (typeof params.lat === 'number' && typeof params.lng === 'number') {
    sp.set('lat', String(params.lat));
    sp.set('lng', String(params.lng));
  }
  if (params.only_open) sp.set('only_open', '1');

  const query = sp.toString();
  const res = await requestJson<{ data: UmkmItem[] }>(`/api/umkm${query ? `?${query}` : ''}`);
  return res.data;
}

export async function fetchKategoriList(): Promise<KategoriItem[]> {
  const res = await requestJson<{ data: KategoriItem[] }>('/api/kategori');
  return res.data;
}

export async function fetchKecamatanList(): Promise<KecamatanItem[]> {
  const res = await requestJson<{ data: KecamatanItem[] }>('/api/kecamatan');
  return res.data;
}

export async function fetchAuthStatus(token: string | null): Promise<AuthStatusResponse> {
  return requestJson<AuthStatusResponse>('/api/auth/status', {}, token);
}

export async function setupFirstAdmin(payload: {
  username: string;
  nama_lengkap: string;
  password: string;
}): Promise<{ token: string; admin: AdminUser }> {
  return requestJson('/api/auth/setup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loginAdmin(payload: {
  username: string;
  password: string;
}): Promise<{ token: string; admin: AdminUser }> {
  return requestJson('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createUmkm(payload: UmkmFormPayload, token: string): Promise<UmkmItem> {
  const res = await requestJson<{ data: UmkmItem }>(
    '/api/umkm',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
  return res.data;
}

export async function updateUmkm(id: number, payload: UmkmFormPayload, token: string): Promise<UmkmItem> {
  const res = await requestJson<{ data: UmkmItem }>(
    `/api/umkm/${id}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    token,
  );
  return res.data;
}

export async function deleteUmkm(id: number, token: string): Promise<void> {
  await requestJson(`/api/umkm/${id}`, { method: 'DELETE' }, token);
}

export async function createKategori(nama_kategori: string, token: string): Promise<KategoriItem> {
  const res = await requestJson<{ data: KategoriItem }>(
    '/api/kategori',
    { method: 'POST', body: JSON.stringify({ nama_kategori }) },
    token,
  );
  return res.data;
}

export async function updateKategori(id: number, nama_kategori: string, token: string): Promise<KategoriItem> {
  const res = await requestJson<{ data: KategoriItem }>(
    `/api/kategori/${id}`,
    { method: 'PUT', body: JSON.stringify({ nama_kategori }) },
    token,
  );
  return res.data;
}

export async function deleteKategori(id: number, token: string): Promise<void> {
  await requestJson(`/api/kategori/${id}`, { method: 'DELETE' }, token);
}

export async function createKecamatan(nama_kecamatan: string, token: string): Promise<KecamatanItem> {
  const res = await requestJson<{ data: KecamatanItem }>(
    '/api/kecamatan',
    { method: 'POST', body: JSON.stringify({ nama_kecamatan }) },
    token,
  );
  return res.data;
}

export async function updateKecamatan(id: number, nama_kecamatan: string, token: string): Promise<KecamatanItem> {
  const res = await requestJson<{ data: KecamatanItem }>(
    `/api/kecamatan/${id}`,
    { method: 'PUT', body: JSON.stringify({ nama_kecamatan }) },
    token,
  );
  return res.data;
}

export async function deleteKecamatan(id: number, token: string): Promise<void> {
  await requestJson(`/api/kecamatan/${id}`, { method: 'DELETE' }, token);
}

export async function fetchDatabaseSql(token: string): Promise<string> {
  const res = await fetch(`${API_BASE}/api/database/sql`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Gagal mengunduh skema SQL.');
  return res.text();
}

export async function fetchStoreAdmins(token: string): Promise<StoreAdminAssignment[]> {
  const res = await requestJson<{ data: StoreAdminAssignment[] }>('/api/store-admins', {}, token);
  return res.data;
}

export async function createStoreAdmin(
  payload: { id_umkm: number; username: string; nama_lengkap: string; password: string },
  token: string,
): Promise<StoreAdminAssignment> {
  const res = await requestJson<{ data: StoreAdminAssignment }>(
    '/api/store-admins',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
  return res.data;
}

export async function resetStoreAdminPassword(
  id: number,
  password: string,
  token: string,
): Promise<void> {
  await requestJson(
    `/api/store-admins/${id}/password`,
    { method: 'PUT', body: JSON.stringify({ password }) },
    token,
  );
}

export async function deleteStoreAdmin(id: number, token: string): Promise<void> {
  await requestJson(`/api/store-admins/${id}`, { method: 'DELETE' }, token);
}

export async function fetchChatRooms(token: string): Promise<ChatRoomSummary[]> {
  const res = await requestJson<{ data: ChatRoomSummary[] }>('/api/chat/rooms', {}, token);
  return res.data;
}

export async function fetchChatMessages(
  roomId: string,
  token?: string | null,
): Promise<ChatMessageItem[]> {
  const res = await requestJson<{ data: ChatMessageItem[] }>(
    `/api/chat/rooms/${encodeURIComponent(roomId)}/messages`,
    {},
    token,
  );
  return res.data;
}

export async function sendChatMessageHttp(
  roomId: string,
  payload: {
    pesan: string;
    sender_name: string;
    sender_role: 'pembeli' | 'penjual';
    client_msg_id: string;
  },
  token?: string | null,
): Promise<ChatMessageItem> {
  const res = await requestJson<{ data: ChatMessageItem }>(
    `/api/chat/rooms/${encodeURIComponent(roomId)}/messages`,
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
  return res.data;
}
