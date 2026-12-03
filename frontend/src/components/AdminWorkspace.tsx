import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  Edit3,
  FolderPlus,
  KeyRound,
  LogOut,
  MapPin,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Store,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  createKategori,
  createKecamatan,
  createStoreAdmin,
  createUmkm,
  deleteKategori,
  deleteKecamatan,
  deleteStoreAdmin,
  deleteUmkm,
  fetchChatRooms,
  fetchDatabaseSql,
  fetchStoreAdmins,
  loginAdmin,
  resetStoreAdminPassword,
  updateKategori,
  updateKecamatan,
  updateUmkm,
} from '../api';
import {
  getChatWsUrl,
  type AdminUser,
  type ChatMessageItem,
  type ChatRoomSummary,
  type KategoriItem,
  type KecamatanItem,
  type StoreAdminAssignment,
  type UmkmFormPayload,
  type UmkmItem,
} from '../types';
import { ChatRoomPanel } from './ChatRoomPanel';
import { CoordinatePickerMap } from './CoordinatePickerMap';
import { computeEffectiveOpenStatus, parseStoreHours } from '../utils/storeHours';

interface AdminWorkspaceProps {
  token: string;
  admin: AdminUser;
  stores: UmkmItem[];
  categories: KategoriItem[];
  kecamatans: KecamatanItem[];
  onRefresh: () => Promise<void>;
  onSwitchAccount: (token: string, admin: AdminUser) => void;
  onLogout: () => void;
}

type AdminTab =
  | 'umkm'
  | 'chat_portal'
  | 'store_admins'
  | 'chat'
  | 'my_store'
  | 'kategori'
  | 'kecamatan'
  | 'sql';

function formatRoomTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function parseGoogleCoordinates(raw: string): { lat: number; lng: number } | null {
  const text = raw.trim();
  if (!text) return null;

  // Format link Google Maps !3dLAT!4dLNG
  const embedMatch = text.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (embedMatch) {
    const lat = Number(embedMatch[1]);
    const lng = Number(embedMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
    }
  }

  // Format link Google Maps /@LAT,LNG atau ?q=LAT,LNG atau teks "-2.069861, 106.077528"
  const pairMatch = text.match(/(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)/);
  if (pairMatch) {
    const lat = Number(pairMatch[1]);
    const lng = Number(pairMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
    }
  }

  return null;
}

export function AdminWorkspace({
  token,
  admin,
  stores,
  categories,
  kecamatans,
  onRefresh,
  onSwitchAccount,
  onLogout,
}: AdminWorkspaceProps) {
  const isStoreAdmin = admin.role === 'store_admin' && typeof admin.id_umkm === 'number';
  const [activeTab, setActiveTab] = useState<AdminTab>(isStoreAdmin ? 'chat' : 'umkm');
  const [searchTerm, setSearchTerm] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setActiveTab(isStoreAdmin ? 'chat' : 'umkm');
  }, [isStoreAdmin]);

  // Store modal state (Default area: Balunijuk, Kec. Merawang)
  const [editingStore, setEditingStore] = useState<UmkmItem | null>(null);
  const [isStoreModalOpen, setIsStoreModalOpen] = useState(false);

  useEffect(() => {
    if (!isStoreModalOpen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [isStoreModalOpen]);
  const [formState, setFormState] = useState<UmkmFormPayload>({
    nama_umkm: '',
    id_kategori: categories[0]?.id_kategori ?? 1,
    id_kecamatan: kecamatans[0]?.id_kecamatan ?? 1,
    pemilik: '',
    no_wa: '628',
    jam_operasional: '06:00 - 21:00 WIB',
    alamat: '',
    deskripsi: '',
    status_buka: true,
    latitude: -2.069861,
    longitude: 106.077528,
  });
  const [googlePasteText, setGooglePasteText] = useState('');
  const [googlePasteStatus, setGooglePasteStatus] = useState<string | null>(null);
  const [latText, setLatText] = useState('-2.069861');
  const [lngText, setLngText] = useState('106.077528');
  const [savingStore, setSavingStore] = useState(false);

  // Kategori & Kecamatan inputs
  const [newKategori, setNewKategori] = useState('');
  const [editingKatId, setEditingKatId] = useState<number | null>(null);
  const [editingKatName, setEditingKatName] = useState('');

  const [newKecamatan, setNewKecamatan] = useState('');
  const [editingKecId, setEditingKecId] = useState<number | null>(null);
  const [editingKecName, setEditingKecName] = useState('');

  // SQL viewer
  const [sqlText, setSqlText] = useState<string | null>(null);
  const [loadingSql, setLoadingSql] = useState(false);

  // Super Admin: 1 Toko = 1 Admin management state
  const [storeAdmins, setStoreAdmins] = useState<StoreAdminAssignment[]>([]);
  const [loadingStoreAdmins, setLoadingStoreAdmins] = useState(false);
  const [assignStoreId, setAssignStoreId] = useState<number | ''>('');
  const [assignNamaLengkap, setAssignNamaLengkap] = useState('');
  const [assignUsername, setAssignUsername] = useState('');
  const [assignPassword, setAssignPassword] = useState('');
  const [savingAssignment, setSavingAssignment] = useState(false);
  const [lastCreatedAdmin, setLastCreatedAdmin] = useState<StoreAdminAssignment | null>(null);
  const [copiedUsername, setCopiedUsername] = useState(false);
  const [resetTargetId, setResetTargetId] = useState<number | null>(null);
  const [resetNewPassword, setResetNewPassword] = useState('');

  // Super Admin -> Store Admin Chat Portal state
  const [portalStoreId, setPortalStoreId] = useState<number | null>(null);
  const [portalSearch, setPortalSearch] = useState('');
  const [portalLoginPassword, setPortalLoginPassword] = useState('');
  const [portalNewName, setPortalNewName] = useState('');
  const [portalNewUsername, setPortalNewUsername] = useState('');
  const [portalNewPassword, setPortalNewPassword] = useState('');
  const [portalBusy, setPortalBusy] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);

  const loadStoreAdmins = useCallback(async () => {
    if (isStoreAdmin) return;
    setLoadingStoreAdmins(true);
    try {
      const list = await fetchStoreAdmins(token);
      setStoreAdmins(list);
    } catch {
      // Keep existing state on transient error
    } finally {
      setLoadingStoreAdmins(false);
    }
  }, [isStoreAdmin, token]);

  useEffect(() => {
    if (!isStoreAdmin) {
      void loadStoreAdmins();
    }
  }, [isStoreAdmin, loadStoreAdmins]);

  const adminByStoreId = new Map(storeAdmins.map((a) => [a.id_umkm, a]));
  const unassignedStores = stores.filter((s) => !adminByStoreId.has(s.id_umkm));
  const myStore = isStoreAdmin ? stores.find((s) => s.id_umkm === admin.id_umkm) ?? null : null;

  useEffect(() => {
    if (assignStoreId === '' && unassignedStores.length > 0) {
      setAssignStoreId(unassignedStores[0].id_umkm);
      setAssignNamaLengkap(unassignedStores[0].pemilik);
      const suggested = `admin_${unassignedStores[0].nama_umkm
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 20)}`;
      setAssignUsername(suggested);
    }
  }, [assignStoreId, unassignedStores]);

  // Store-Admin live chat inbox (strictly scoped to admin.id_umkm)
  const [chatRooms, setChatRooms] = useState<ChatRoomSummary[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const storesRef = useRef(stores);
  storesRef.current = stores;
  const seenInboxMsgIdsRef = useRef<Set<number>>(new Set());

  const applyRoomMessageUpdate = useCallback(
    (roomId: string, msg: ChatMessageItem) => {
      if (seenInboxMsgIdsRef.current.has(msg.id_pesan)) return;
      seenInboxMsgIdsRef.current.add(msg.id_pesan);
      setChatRooms((prev) => {
        const existingIdx = prev.findIndex((r) => r.room_id === roomId);
        if (existingIdx !== -1) {
          const target = prev[existingIdx];
          const updated: ChatRoomSummary = {
            ...target,
            buyer_name:
              msg.sender_role === 'pembeli' && msg.sender_name
                ? msg.sender_name
                : target.buyer_name,
            last_message: msg.pesan,
            last_sender_role: msg.sender_role,
            last_at: msg.created_at,
            total_messages: target.total_messages + 1,
          };
          const rest = prev.filter((r) => r.room_id !== roomId);
          return [updated, ...rest];
        }
        const matchedStore = storesRef.current.find((s) => s.id_umkm === msg.id_umkm);
        const created: ChatRoomSummary = {
          room_id: roomId,
          id_umkm: msg.id_umkm,
          nama_umkm: matchedStore?.nama_umkm ?? admin.nama_umkm ?? `Toko #${msg.id_umkm}`,
          pemilik: matchedStore?.pemilik ?? admin.nama_lengkap,
          buyer_name: msg.sender_role === 'pembeli' ? msg.sender_name : 'Pembeli',
          last_message: msg.pesan,
          last_sender_role: msg.sender_role,
          last_at: msg.created_at,
          total_messages: 1,
        };
        return [created, ...prev];
      });
      setSelectedRoomId((prev) => prev ?? roomId);
    },
    [admin.nama_lengkap, admin.nama_umkm],
  );

  const loadChatRooms = useCallback(async () => {
    if (!isStoreAdmin) return;
    setLoadingRooms(true);
    try {
      const rooms = await fetchChatRooms(token);
      setChatRooms(rooms);
      setSelectedRoomId((prev) => {
        if (prev && rooms.some((r) => r.room_id === prev)) return prev;
        return rooms[0]?.room_id ?? null;
      });
    } catch {
      // Keep current list on transient error
    } finally {
      setLoadingRooms(false);
    }
  }, [isStoreAdmin, token]);

  useEffect(() => {
    if (!isStoreAdmin) {
      setChatRooms([]);
      setSelectedRoomId(null);
      seenInboxMsgIdsRef.current.clear();
      return;
    }

    void loadChatRooms();

    let unmounted = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    const connectWatcher = () => {
      if (unmounted) return;
      ws = new WebSocket(getChatWsUrl());
      ws.onopen = () => {
        if (unmounted) return;
        ws?.send(JSON.stringify({ type: 'admin:watch', token }));
      };
      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(String(event.data)) as Record<string, unknown>;
          if (payload.type === 'inbox:update' && typeof payload.roomId === 'string' && payload.message) {
            const roomId = payload.roomId;
            const msg = payload.message as ChatMessageItem;
            if (msg.id_umkm !== admin.id_umkm) return;
            applyRoomMessageUpdate(roomId, msg);
          }
        } catch {
          // Ignore malformed WS frame
        }
      };
      ws.onclose = () => {
        if (unmounted) return;
        reconnectTimer = window.setTimeout(connectWatcher, 2500);
      };
      ws.onerror = () => {
        ws?.close();
      };
    };

    connectWatcher();
    const fallbackPoll = window.setInterval(() => {
      void loadChatRooms();
    }, 6000);

    return () => {
      unmounted = true;
      window.clearInterval(fallbackPoll);
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      ws?.close();
    };
  }, [isStoreAdmin, admin.id_umkm, token, loadChatRooms, applyRoomMessageUpdate]);

  useEffect(() => {
    if (!isStoreAdmin && portalStoreId === null && stores.length > 0) {
      const first = stores[0];
      setPortalStoreId(first.id_umkm);
      setPortalNewName(first.pemilik);
      setPortalNewUsername(
        `admin_${first.nama_umkm
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 20)}`,
      );
    }
  }, [isStoreAdmin, portalStoreId, stores]);

  const selectedRoom = chatRooms.find((r) => r.room_id === selectedRoomId) ?? null;
  const unrepliedCount = chatRooms.filter((r) => r.last_sender_role === 'pembeli').length;

  const filteredStores = stores.filter((s) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      s.nama_umkm.toLowerCase().includes(q) ||
      s.pemilik.toLowerCase().includes(q) ||
      s.nama_kecamatan.toLowerCase().includes(q) ||
      s.nama_kategori.toLowerCase().includes(q)
    );
  });

  function applyCoordinates(lat: number, lng: number) {
    setFormState((prev) => ({ ...prev, latitude: lat, longitude: lng }));
    setLatText(String(lat));
    setLngText(String(lng));
  }

  function handleGooglePasteChange(raw: string) {
    setGooglePasteText(raw);
    if (!raw.trim()) {
      setGooglePasteStatus(null);
      return;
    }
    const parsed = parseGoogleCoordinates(raw);
    if (parsed) {
      applyCoordinates(parsed.lat, parsed.lng);
      setGooglePasteStatus(`Koordinat terbaca: ${parsed.lat}, ${parsed.lng}`);
    } else {
      setGooglePasteStatus('Format belum dikenali. Tempel angka seperti -2.069861, 106.077528 atau link Google Maps.');
    }
  }

  function handleLatInputChange(raw: string) {
    const parsedPair = parseGoogleCoordinates(raw);
    if (parsedPair) {
      applyCoordinates(parsedPair.lat, parsedPair.lng);
      setGooglePasteStatus(`Koordinat Google otomatis dipisah: ${parsedPair.lat}, ${parsedPair.lng}`);
      return;
    }
    setLatText(raw);
    const num = Number(raw.replace(',', '.'));
    if (Number.isFinite(num) && raw.trim() !== '' && raw.trim() !== '-') {
      setFormState((prev) => ({ ...prev, latitude: num }));
    }
  }

  function handleLngInputChange(raw: string) {
    const parsedPair = parseGoogleCoordinates(raw);
    if (parsedPair) {
      applyCoordinates(parsedPair.lat, parsedPair.lng);
      setGooglePasteStatus(`Koordinat Google otomatis dipisah: ${parsedPair.lat}, ${parsedPair.lng}`);
      return;
    }
    setLngText(raw);
    const num = Number(raw.replace(',', '.'));
    if (Number.isFinite(num) && raw.trim() !== '' && raw.trim() !== '-') {
      setFormState((prev) => ({ ...prev, longitude: num }));
    }
  }

  function openNewStoreModal() {
    setEditingStore(null);
    setGooglePasteText('');
    setGooglePasteStatus(null);
    setLatText('-2.069861');
    setLngText('106.077528');
    setFormState({
      nama_umkm: '',
      id_kategori: categories[0]?.id_kategori ?? 1,
      id_kecamatan: kecamatans[0]?.id_kecamatan ?? 1,
      pemilik: '',
      no_wa: '628',
      jam_operasional: '06:00 - 21:00 WIB',
      alamat: '',
      deskripsi: '',
      status_buka: true,
      latitude: -2.069861,
      longitude: 106.077528,
    });
    setIsStoreModalOpen(true);
  }

  function openEditStoreModal(store: UmkmItem) {
    setEditingStore(store);
    setGooglePasteText('');
    setGooglePasteStatus(null);
    setLatText(String(store.latitude));
    setLngText(String(store.longitude));
    setFormState({
      nama_umkm: store.nama_umkm,
      id_kategori: store.id_kategori,
      id_kecamatan: store.id_kecamatan,
      pemilik: store.pemilik,
      no_wa: store.no_wa,
      jam_operasional: store.jam_operasional,
      alamat: store.alamat,
      deskripsi: store.deskripsi,
      status_buka: store.aktif_beroperasi ?? true,
      latitude: store.latitude,
      longitude: store.longitude,
    });
    setIsStoreModalOpen(true);
  }

  async function handleSaveStore(e: FormEvent) {
    e.preventDefault();
    setSavingStore(true);
    setFeedback(null);
    try {
      if (editingStore) {
        await updateUmkm(editingStore.id_umkm, formState, token);
        setFeedback({ type: 'ok', text: `Data "${formState.nama_umkm}" berhasil diperbarui.` });
      } else {
        await createUmkm(formState, token);
        setFeedback({ type: 'ok', text: `Toko baru "${formState.nama_umkm}" berhasil ditambahkan.` });
      }
      setIsStoreModalOpen(false);
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setSavingStore(false);
    }
  }

  async function handleToggleStatus(store: UmkmItem) {
    setFeedback(null);
    const nextAktif = !(store.aktif_beroperasi ?? true);
    try {
      await updateUmkm(
        store.id_umkm,
        {
          nama_umkm: store.nama_umkm,
          id_kategori: store.id_kategori,
          id_kecamatan: store.id_kecamatan,
          pemilik: store.pemilik,
          no_wa: store.no_wa,
          jam_operasional: store.jam_operasional,
          alamat: store.alamat,
          deskripsi: store.deskripsi,
          status_buka: nextAktif,
          latitude: store.latitude,
          longitude: store.longitude,
        },
        token,
      );
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  }

  async function handleDeleteStore(store: UmkmItem) {
    setFeedback(null);
    try {
      await deleteUmkm(store.id_umkm, token);
      setFeedback({ type: 'ok', text: `Data "${store.nama_umkm}" berhasil dihapus.` });
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  }

  async function handleAddKategori(e: FormEvent) {
    e.preventDefault();
    if (!newKategori.trim()) return;
    setFeedback(null);
    try {
      await createKategori(newKategori.trim(), token);
      setNewKategori('');
      setFeedback({ type: 'ok', text: 'Kategori baru berhasil ditambahkan.' });
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  }

  async function handleSaveKategori(id: number) {
    if (!editingKatName.trim()) return;
    setFeedback(null);
    try {
      await updateKategori(id, editingKatName.trim(), token);
      setEditingKatId(null);
      setFeedback({ type: 'ok', text: 'Nama kategori berhasil diperbarui.' });
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  }

  async function handleRemoveKategori(id: number) {
    setFeedback(null);
    try {
      await deleteKategori(id, token);
      setFeedback({ type: 'ok', text: 'Kategori berhasil dihapus.' });
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  }

  async function handleAddKecamatan(e: FormEvent) {
    e.preventDefault();
    if (!newKecamatan.trim()) return;
    setFeedback(null);
    try {
      await createKecamatan(newKecamatan.trim(), token);
      setNewKecamatan('');
      setFeedback({ type: 'ok', text: 'Kecamatan baru berhasil ditambahkan.' });
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  }

  async function handleSaveKecamatan(id: number) {
    if (!editingKecName.trim()) return;
    setFeedback(null);
    try {
      await updateKecamatan(id, editingKecName.trim(), token);
      setEditingKecId(null);
      setFeedback({ type: 'ok', text: 'Nama kecamatan berhasil diperbarui.' });
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  }

  async function handleRemoveKecamatan(id: number) {
    setFeedback(null);
    try {
      await deleteKecamatan(id, token);
      setFeedback({ type: 'ok', text: 'Kecamatan berhasil dihapus.' });
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  }

  async function handleLoadSql() {
    setActiveTab('sql');
    if (sqlText) return;
    setLoadingSql(true);
    try {
      const content = await fetchDatabaseSql(token);
      setSqlText(content);
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setLoadingSql(false);
    }
  }

  async function handleAssignStoreAdmin(e: FormEvent) {
    e.preventDefault();
    if (!assignStoreId) return;
    setSavingAssignment(true);
    setFeedback(null);
    try {
      const created = await createStoreAdmin(
        {
          id_umkm: Number(assignStoreId),
          username: assignUsername.trim().toLowerCase(),
          nama_lengkap: assignNamaLengkap.trim(),
          password: assignPassword,
        },
        token,
      );
      setAssignPassword('');
      setAssignStoreId('');
      setAssignUsername('');
      setAssignNamaLengkap('');
      setLastCreatedAdmin(created);
      setCopiedUsername(false);
      setFeedback({
        type: 'ok',
        text: `Akun admin "${created.username}" resmi ditetapkan sebagai satu-satunya admin untuk ${created.nama_umkm}.`,
      });
      await Promise.all([loadStoreAdmins(), onRefresh()]);
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    } finally {
      setSavingAssignment(false);
    }
  }

  async function handleResetStoreAdminPassword(idAdmin: number) {
    if (resetNewPassword.length < 6) {
      setFeedback({ type: 'err', text: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    setFeedback(null);
    try {
      await resetStoreAdminPassword(idAdmin, resetNewPassword, token);
      setResetTargetId(null);
      setResetNewPassword('');
      setFeedback({ type: 'ok', text: 'Kata sandi admin toko berhasil diperbarui.' });
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  }

  async function handleRemoveStoreAdmin(assignment: StoreAdminAssignment) {
    setFeedback(null);
    try {
      await deleteStoreAdmin(assignment.id_admin, token);
      setFeedback({
        type: 'ok',
        text: `Akses admin "${assignment.username}" untuk ${assignment.nama_umkm} telah dicabut.`,
      });
      await Promise.all([loadStoreAdmins(), onRefresh()]);
    } catch (err) {
      setFeedback({ type: 'err', text: (err as Error).message });
    }
  }

  function selectPortalStore(store: UmkmItem) {
    setPortalStoreId(store.id_umkm);
    setPortalError(null);
    setPortalLoginPassword('');
    setPortalNewName(store.pemilik);
    setPortalNewUsername(
      `admin_${store.nama_umkm
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 20)}`,
    );
    setPortalNewPassword('');
  }

  async function handlePortalLoginExisting(e: FormEvent, username: string) {
    e.preventDefault();
    setPortalError(null);
    setPortalBusy(true);
    try {
      const authRes = await loginAdmin({ username, password: portalLoginPassword });
      setPortalLoginPassword('');
      onSwitchAccount(authRes.token, authRes.admin);
    } catch (err) {
      setPortalError((err as Error).message || 'Kata sandi admin toko belum sesuai.');
    } finally {
      setPortalBusy(false);
    }
  }

  async function handlePortalCreateAndEnterChat(e: FormEvent, store: UmkmItem) {
    e.preventDefault();
    setPortalError(null);
    setPortalBusy(true);
    const cleanUsername = portalNewUsername.trim().toLowerCase();
    const cleanName = portalNewName.trim() || store.pemilik;
    try {
      await createStoreAdmin(
        {
          id_umkm: store.id_umkm,
          username: cleanUsername,
          nama_lengkap: cleanName,
          password: portalNewPassword,
        },
        token,
      );
      const authRes = await loginAdmin({ username: cleanUsername, password: portalNewPassword });
      setPortalNewPassword('');
      await Promise.all([loadStoreAdmins(), onRefresh()]);
      onSwitchAccount(authRes.token, authRes.admin);
    } catch (err) {
      setPortalError((err as Error).message || 'Gagal mengaktifkan admin toko.');
    } finally {
      setPortalBusy(false);
    }
  }

  function handleDownloadSql() {
    if (!sqlText) return;
    const blob = new Blob([sqlText], { type: 'application/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'db_umkm_toko.sql';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="mx-auto max-w-[1380px] px-5 py-10 sm:px-8">
      {/* Admin Header */}
      <div className="flex flex-col justify-between gap-6 border-b border-[#D6E8D6] pb-8 md:flex-row md:items-center">
        <div>
          <p className="text-base font-semibold text-[#236B1A]">
            {isStoreAdmin
              ? `Panel Khusus Admin Toko · ${admin.nama_umkm ?? myStore?.nama_umkm ?? 'Toko Anda'}`
              : 'Panel Super Admin Pengelola Data'}
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold text-[#112A1B] sm:text-4xl">
            {isStoreAdmin
              ? 'Chat Pembeli & Profil Toko'
              : 'Manajemen UMKM & Aturan 1 Toko 1 Admin'}
          </h1>
          <p className="mt-2 text-lg text-[#42604D]">
            Masuk sebagai {admin.nama_lengkap} ({admin.username})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!isStoreAdmin && (
            <button
              type="button"
              onClick={openNewStoreModal}
              className="inline-flex min-h-[48px] items-center gap-2.5 rounded-2xl bg-[#9AE66E] px-6 py-3 text-base font-bold text-[#112A1B] hover:bg-[#88DB58] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="h-5 w-5" />
              Tambah Toko UMKM
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-[#BDD9BC] bg-white px-5 py-3 text-base font-semibold text-[#112A1B] hover:bg-[#ECF6EB] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="h-5 w-5 text-[#42604D]" />
            Keluar
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="mt-8 flex flex-wrap items-center gap-2 rounded-2xl border border-[#D6E8D6] bg-[#EFF8EE] p-1.5">
        {isStoreAdmin ? (
          <>
            <button
              type="button"
              onClick={() => {
                setActiveTab('chat');
                void loadChatRooms();
              }}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2 text-base font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'chat'
                  ? 'bg-white text-[#112A1B] shadow-xs'
                  : 'text-[#355340] hover:text-[#112A1B]'
              }`}
            >
              <MessageCircle className="h-4 w-4 text-[#236B1A]" aria-hidden="true" />
              Chat Pembeli Toko ({chatRooms.length})
              {unrepliedCount > 0 && (
                <span className="font-bold text-[#9E3524]">
                  · {unrepliedCount} belum dibalas
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('my_store')}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2 text-base font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'my_store'
                  ? 'bg-white text-[#112A1B] shadow-xs'
                  : 'text-[#355340] hover:text-[#112A1B]'
              }`}
            >
              <Store className="h-4 w-4 text-[#236B1A]" aria-hidden="true" />
              Profil Toko Saya
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setActiveTab('umkm')}
              className={`min-h-[44px] rounded-xl px-5 py-2 text-base font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'umkm'
                  ? 'bg-white text-[#112A1B] shadow-xs'
                  : 'text-[#355340] hover:text-[#112A1B]'
              }`}
            >
              Data Toko UMKM ({stores.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('chat_portal');
                void loadStoreAdmins();
              }}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2 text-base font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'chat_portal'
                  ? 'bg-white text-[#112A1B] shadow-xs'
                  : 'text-[#355340] hover:text-[#112A1B]'
              }`}
            >
              <MessageCircle className="h-4 w-4 text-[#236B1A]" aria-hidden="true" />
              Chat Pelanggan (Admin Toko)
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('store_admins');
                void loadStoreAdmins();
              }}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2 text-base font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'store_admins'
                  ? 'bg-white text-[#112A1B] shadow-xs'
                  : 'text-[#355340] hover:text-[#112A1B]'
              }`}
            >
              <ShieldCheck className="h-4 w-4 text-[#236B1A]" aria-hidden="true" />
              Admin per Toko ({storeAdmins.length}/{stores.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('kategori')}
              className={`min-h-[44px] rounded-xl px-5 py-2 text-base font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'kategori'
                  ? 'bg-white text-[#112A1B] shadow-xs'
                  : 'text-[#355340] hover:text-[#112A1B]'
              }`}
            >
              Kategori ({categories.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('kecamatan')}
              className={`min-h-[44px] rounded-xl px-5 py-2 text-base font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'kecamatan'
                  ? 'bg-white text-[#112A1B] shadow-xs'
                  : 'text-[#355340] hover:text-[#112A1B]'
              }`}
            >
              Kecamatan ({kecamatans.length})
            </button>
            <button
              type="button"
              onClick={handleLoadSql}
              className={`min-h-[44px] rounded-xl px-5 py-2 text-base font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'sql'
                  ? 'bg-white text-[#112A1B] shadow-xs'
                  : 'text-[#355340] hover:text-[#112A1B]'
              }`}
            >
              Skema SQL (db_umkm_toko)
            </button>
          </>
        )}
      </div>

      {feedback && (
        <div
          className={`mt-6 flex items-center justify-between rounded-2xl border px-5 py-4 text-base font-medium ${
            feedback.type === 'ok'
              ? 'border-[#9AE66E] bg-[#EFF8EE] text-[#1D5416]'
              : 'border-[#E5B8B0] bg-[#FDF1EF] text-[#8C2D1E]'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Tutup pemberitahuan"
            className="ml-4 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* TAB 1: UMKM DATA (SUPER ADMIN ONLY) */}
      {!isStoreAdmin && activeTab === 'umkm' && (
        <section className="mt-8">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-[#42604D]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari nama toko, pemilik, atau kecamatan..."
                className="min-h-[48px] w-full rounded-2xl border border-[#BDD9BC] bg-white pr-4 pl-12 text-base text-[#112A1B] focus:border-[#236B1A] focus:outline-none"
              />
            </div>
            <p className="text-base text-[#42604D] tabular-nums">
              Menampilkan {filteredStores.length} dari {stores.length} toko
            </p>
          </div>

          <div className="overflow-x-auto rounded-3xl border border-[#D6E8D6] bg-white">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#D6E8D6] bg-[#EFF8EE] text-base font-bold text-[#112A1B]">
                  <th className="px-5 py-4">Nama Toko &amp; Alamat</th>
                  <th className="px-5 py-4">Kategori &amp; Wilayah</th>
                  <th className="px-5 py-4">Admin Chat Toko</th>
                  <th className="px-5 py-4">Koordinat POINT</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EFE4] text-base">
                {filteredStores.map((store) => {
                  const assignedAdmin = adminByStoreId.get(store.id_umkm);
                  return (
                    <tr key={store.id_umkm} className="hover:bg-[#F7FAF7] transition-colors">
                      <td className="px-5 py-4 align-top">
                        <p className="font-display text-lg font-bold text-[#112A1B]">{store.nama_umkm}</p>
                        <p className="mt-1 text-sm text-[#42604D]">{store.alamat}</p>
                      </td>
                      <td className="px-5 py-4 align-top">
                        <p className="font-semibold text-[#112A1B]">{store.nama_kategori}</p>
                        <p className="mt-1 text-sm text-[#42604D]">Kec. {store.nama_kecamatan}</p>
                      </td>
                      <td className="px-5 py-4 align-top">
                        {assignedAdmin ? (
                          <div className="space-y-1.5">
                            <div>
                              <p className="font-semibold text-[#236B1A]">{assignedAdmin.nama_lengkap}</p>
                              <p className="font-mono text-sm text-[#42604D]">@{assignedAdmin.username}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                selectPortalStore(store);
                                setActiveTab('chat_portal');
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-[#236B1A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1B5514] cursor-pointer whitespace-nowrap"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              Balas Chat Toko
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              selectPortalStore(store);
                              setActiveTab('chat_portal');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#BDD9BC] bg-[#EFF8EE] px-3 py-1.5 text-sm font-semibold text-[#112A1B] hover:bg-[#9AE66E] cursor-pointer whitespace-nowrap"
                          >
                            <UserPlus className="h-4 w-4 text-[#236B1A]" />
                            Aktifkan &amp; Balas Chat
                          </button>
                        )}
                      </td>
                      <td className="px-5 py-4 align-top font-mono text-sm text-[#355340] tabular-nums">
                        {store.latitude.toFixed(5)}, {store.longitude.toFixed(5)}
                      </td>
                      <td className="px-5 py-4 align-top">
                        <div className="flex flex-col items-start gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-xl border px-3 py-1 text-sm font-bold whitespace-nowrap ${
                              store.status_buka
                                ? 'border-[#9AE66E] bg-[#EFF8EE] text-[#236B1A]'
                                : 'border-[#E5B8B0] bg-[#FDF1EF] text-[#9E3524]'
                            }`}
                          >
                            {store.status_buka ? 'Buka' : 'Tutup'}
                          </span>
                          <span className="text-xs font-medium text-[#42604D]">
                            {store.jam_operasional}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(store)}
                            className="text-xs font-semibold text-[#236B1A] underline hover:text-[#112A1B] cursor-pointer whitespace-nowrap"
                          >
                            {(store.aktif_beroperasi ?? true)
                              ? 'Tutup Sementara'
                              : 'Aktifkan Ikuti Jam'}
                          </button>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-right align-top">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditStoreModal(store)}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#BDD9BC] bg-white px-3.5 py-2 text-sm font-semibold text-[#112A1B] hover:bg-[#ECF6EB] cursor-pointer"
                          >
                            <Edit3 className="h-4 w-4" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteStore(store)}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#E5B8B0] bg-white px-3.5 py-2 text-sm font-semibold text-[#9E3524] hover:bg-[#FDF1EF] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredStores.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-lg text-[#42604D]">
                      Tidak ada toko UMKM yang cocok dengan pencarian Anda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 1B-PORTAL: PORTAL BALAS CHAT PELANGGAN PER TOKO (1 TOKO 1 ADMIN) */}
      {!isStoreAdmin && activeTab === 'chat_portal' && (() => {
        const portalFilteredStores = stores.filter((s) => {
          if (!portalSearch.trim()) return true;
          const q = portalSearch.toLowerCase();
          return s.nama_umkm.toLowerCase().includes(q) || s.pemilik.toLowerCase().includes(q);
        });
        const selectedPortalStore =
          stores.find((s) => s.id_umkm === portalStoreId) ?? portalFilteredStores[0] ?? null;
        const selectedPortalAdmin = selectedPortalStore
          ? adminByStoreId.get(selectedPortalStore.id_umkm)
          : undefined;

        return (
          <section className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="flex flex-col overflow-hidden rounded-3xl border border-[#D6E8D6] bg-white lg:col-span-5">
              <div className="border-b border-[#D6E8D6] bg-[#EFF8EE] p-5">
                <h2 className="font-display text-xl font-bold text-[#112A1B]">
                  Pilih Toko untuk Membalas Chat
                </h2>
                <p className="mt-1 text-sm text-[#42604D]">
                  Aturan 1 toko 1 admin: masuk sebagai admin toko pilihan untuk membuka &amp; membalas chat pelanggan toko tersebut.
                </p>
                <div className="relative mt-3">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#42604D]" />
                  <input
                    type="text"
                    value={portalSearch}
                    onChange={(e) => setPortalSearch(e.target.value)}
                    placeholder="Cari nama toko Balunijuk..."
                    className="min-h-[44px] w-full rounded-xl border border-[#BDD9BC] bg-white pr-3 pl-10 text-sm text-[#112A1B] focus:border-[#236B1A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="max-h-[540px] divide-y divide-[#E4EFE4] overflow-y-auto">
                {portalFilteredStores.map((store) => {
                  const assigned = adminByStoreId.get(store.id_umkm);
                  const isSelected = selectedPortalStore?.id_umkm === store.id_umkm;
                  return (
                    <button
                      key={store.id_umkm}
                      type="button"
                      onClick={() => selectPortalStore(store)}
                      className={`flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-[#EFF8EE]' : 'bg-white hover:bg-[#F7FAF7]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-display text-base font-bold text-[#112A1B]">
                          {store.nama_umkm}
                        </p>
                        <p className="mt-0.5 truncate text-sm text-[#42604D]">
                          Pemilik: {store.pemilik}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-bold ${
                          assigned ? 'text-[#236B1A]' : 'text-[#9E3524]'
                        }`}
                      >
                        {assigned ? `@${assigned.username}` : 'Belum ada admin'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-3xl border border-[#D6E8D6] bg-white p-6 sm:p-8 lg:col-span-7">
              {selectedPortalStore ? (
                selectedPortalAdmin ? (
                  <div>
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#9AE66E] text-[#112A1B]">
                        <MessageCircle className="h-6 w-6" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-[#236B1A]">
                          Masuk ke Inbox Chat Pelanggan
                        </p>
                        <h3 className="font-display text-2xl font-extrabold text-[#112A1B]">
                          {selectedPortalStore.nama_umkm}
                        </h3>
                      </div>
                    </div>

                    <p className="mt-4 text-base leading-relaxed text-[#42604D]">
                      Masukkan kata sandi akun Admin Toko <strong>@{selectedPortalAdmin.username}</strong> ({selectedPortalAdmin.nama_lengkap}) untuk langsung membuka dan membalas chat pelanggan toko ini.
                    </p>

                    <form
                      onSubmit={(e) => handlePortalLoginExisting(e, selectedPortalAdmin.username)}
                      className="mt-6 space-y-4 rounded-2xl border border-[#CBE2CB] bg-[#F7FAF7] p-5"
                    >
                      <div>
                        <label className="block text-sm font-semibold text-[#355340]">
                          Username Admin Toko
                        </label>
                        <input
                          type="text"
                          readOnly
                          value={selectedPortalAdmin.username}
                          className="mt-1.5 min-h-[46px] w-full rounded-xl border border-[#D6E8D6] bg-[#EFF8EE] px-4 font-mono text-base font-bold text-[#112A1B]"
                        />
                      </div>

                      <div>
                        <label className="block text-base font-semibold text-[#112A1B]">
                          Kata Sandi Admin Toko
                        </label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={portalLoginPassword}
                          onChange={(e) => setPortalLoginPassword(e.target.value)}
                          placeholder="Masukkan kata sandi admin toko"
                          className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-white px-4 text-base text-[#112A1B] focus:border-[#236B1A] focus:outline-none"
                        />
                      </div>

                      {portalError && (
                        <div className="rounded-xl border border-[#E5B8B0] bg-[#FDF1EF] px-4 py-3 text-sm font-medium text-[#8C2D1E]">
                          {portalError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={portalBusy}
                        className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#236B1A] px-6 py-3 text-base font-bold text-white hover:bg-[#1B5514] disabled:opacity-60 cursor-pointer"
                      >
                        <MessageCircle className="h-5 w-5" />
                        {portalBusy ? 'Membuka Inbox Toko...' : `Buka & Balas Chat ${selectedPortalStore.nama_umkm}`}
                      </button>
                    </form>
                  </div>
                ) : (
                  <div>
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#9AE66E] text-[#112A1B]">
                        <UserPlus className="h-6 w-6" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-[#236B1A]">
                          Aktifkan 1 Admin Toko &amp; Langsung Balas Chat
                        </p>
                        <h3 className="font-display text-2xl font-extrabold text-[#112A1B]">
                          {selectedPortalStore.nama_umkm}
                        </h3>
                      </div>
                    </div>

                    <p className="mt-4 text-base leading-relaxed text-[#42604D]">
                      Toko ini belum memiliki akun Admin Toko. Buat akun 1 Admin Khusus di bawah ini untuk langsung membuka kotak masuk dan membalas pesan pelanggan {selectedPortalStore.nama_umkm}.
                    </p>

                    <form
                      onSubmit={(e) => handlePortalCreateAndEnterChat(e, selectedPortalStore)}
                      className="mt-6 space-y-4 rounded-2xl border border-[#CBE2CB] bg-[#F7FAF7] p-5"
                    >
                      <div>
                        <label className="block text-base font-semibold text-[#112A1B]">
                          Nama Pengelola / Penjual
                        </label>
                        <input
                          type="text"
                          required
                          value={portalNewName}
                          onChange={(e) => setPortalNewName(e.target.value)}
                          placeholder={selectedPortalStore.pemilik}
                          className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-white px-4 text-base text-[#112A1B]"
                        />
                      </div>

                      <div>
                        <label className="block text-base font-semibold text-[#112A1B]">
                          Username Login Toko
                        </label>
                        <input
                          type="text"
                          required
                          value={portalNewUsername}
                          onChange={(e) => setPortalNewUsername(e.target.value)}
                          placeholder="admin_toko_..."
                          className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-white px-4 font-mono text-base text-[#112A1B]"
                        />
                      </div>

                      <div>
                        <label className="block text-base font-semibold text-[#112A1B]">
                          Buat Kata Sandi Admin Toko (min. 6 karakter)
                        </label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={portalNewPassword}
                          onChange={(e) => setPortalNewPassword(e.target.value)}
                          placeholder="Minimal 6 karakter"
                          className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-white px-4 text-base text-[#112A1B]"
                        />
                      </div>

                      {portalError && (
                        <div className="rounded-xl border border-[#E5B8B0] bg-[#FDF1EF] px-4 py-3 text-sm font-medium text-[#8C2D1E]">
                          {portalError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={portalBusy}
                        className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#236B1A] px-6 py-3 text-base font-bold text-white hover:bg-[#1B5514] disabled:opacity-60 cursor-pointer"
                      >
                        <MessageCircle className="h-5 w-5" />
                        {portalBusy
                          ? 'Mengaktifkan & Membuka Chat...'
                          : `Aktifkan Admin & Balas Chat ${selectedPortalStore.nama_umkm}`}
                      </button>
                    </form>
                  </div>
                )
              ) : (
                <p className="text-base text-[#42604D]">Belum ada toko terdaftar.</p>
              )}
            </div>
          </section>
        );
      })()}

      {/* TAB 1A: ADMIN PER TOKO (STRICT 1 TOKO = 1 ADMIN) */}
      {!isStoreAdmin && activeTab === 'store_admins' && (
        <section className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="rounded-3xl border border-[#D6E8D6] bg-white p-6 lg:col-span-5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#9AE66E] text-[#112A1B]">
                <UserPlus className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold text-[#112A1B]">
                  Tetapkan Admin Toko
                </h2>
                <p className="text-sm font-medium text-[#236B1A]">Aturan ketat: 1 Toko maksimal 1 Admin</p>
              </div>
            </div>
            <p className="mt-3 text-base text-[#42604D]">
              Setiap toko sembako hanya dapat memiliki tepat 1 akun admin khusus. Hanya admin toko tersebut yang bisa membuka dan membalas chat pembeli tokonya.
            </p>

            <div className="mt-4 rounded-2xl border border-[#CBE2CB] bg-[#EFF8EE] p-4 text-sm text-[#25402F]">
              <p className="font-bold text-[#1D5416]">Cara Admin Toko Membalas Chat Pembeli:</p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4">
                <li>Buat akun 1 Admin Toko untuk toko tujuan di formulir ini.</li>
                <li>Berikan username &amp; kata sandi kepada pemilik/admin toko tersebut.</li>
                <li>Admin Toko keluar lalu login melalui <strong>Masuk Admin / Toko</strong> (tab Admin Toko), lalu balas chat di tab <strong>Chat Pembeli Toko</strong>.</li>
              </ol>
            </div>

            {lastCreatedAdmin && (
              <div className="mt-4 rounded-2xl border border-[#9AE66E] bg-[#F4FBF2] p-4">
                <p className="text-sm font-bold text-[#1D5416]">
                  Akun Admin Toko Siap Dipakai ({lastCreatedAdmin.nama_umkm})
                </p>
                <p className="mt-1 text-sm text-[#355340]">
                  Username Login:{' '}
                  <span className="font-mono font-bold text-[#112A1B]">{lastCreatedAdmin.username}</span>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (navigator.clipboard) {
                      void navigator.clipboard.writeText(lastCreatedAdmin.username);
                      setCopiedUsername(true);
                    }
                  }}
                  className="mt-2.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#BDD9BC] bg-white px-3 py-1 text-xs font-bold text-[#112A1B] hover:bg-[#ECF6EB] cursor-pointer"
                >
                  {copiedUsername ? <Check className="h-3.5 w-3.5 text-[#236B1A]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedUsername ? 'Username Tersalin' : 'Salin Username Toko'}
                </button>
              </div>
            )}

            {unassignedStores.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-[#9AE66E] bg-[#EFF8EE] p-5">
                <p className="font-display text-lg font-bold text-[#1D5416]">
                  Seluruh Toko Sudah Memiliki 1 Admin
                </p>
                <p className="mt-1 text-base text-[#355340]">
                  Semua {stores.length} toko di Balunijuk sudah memiliki akun admin khusus masing-masing. Untuk mengganti admin suatu toko, cabut akses admin lama di tabel sebelah kanan terlebih dahulu.
                </p>
              </div>
            ) : (
              <form onSubmit={handleAssignStoreAdmin} className="mt-5 space-y-4">
                <div>
                  <label className="block text-base font-semibold text-[#112A1B]">
                    Pilih Toko UMKM (Belum Beradmin)
                  </label>
                  <select
                    required
                    value={assignStoreId}
                    onChange={(e) => {
                      const nextId = e.target.value ? Number(e.target.value) : '';
                      setAssignStoreId(nextId);
                      const target = stores.find((s) => s.id_umkm === nextId);
                      if (target) {
                        setAssignNamaLengkap(target.pemilik);
                        setAssignUsername(
                          `admin_${target.nama_umkm
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, '_')
                            .replace(/^_+|_+$/g, '')
                            .slice(0, 20)}`,
                        );
                      }
                    }}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-[#F7FAF7] px-4 text-base text-[#112A1B]"
                  >
                    {unassignedStores.map((s) => (
                      <option key={s.id_umkm} value={s.id_umkm}>
                        {s.nama_umkm} ({s.pemilik})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-base font-semibold text-[#112A1B]">
                    Nama Pengelola / Penjual
                  </label>
                  <input
                    type="text"
                    required
                    value={assignNamaLengkap}
                    onChange={(e) => setAssignNamaLengkap(e.target.value)}
                    placeholder="Contoh: Bapak Dani"
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-[#F7FAF7] px-4 text-base text-[#112A1B]"
                  />
                </div>

                <div>
                  <label className="block text-base font-semibold text-[#112A1B]">
                    Username Login Toko
                  </label>
                  <input
                    type="text"
                    required
                    value={assignUsername}
                    onChange={(e) => setAssignUsername(e.target.value)}
                    placeholder="admin_toko_dani"
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-[#F7FAF7] px-4 font-mono text-base text-[#112A1B]"
                  />
                </div>

                <div>
                  <label className="block text-base font-semibold text-[#112A1B]">
                    Kata Sandi Awal (min. 6 karakter)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={assignPassword}
                    onChange={(e) => setAssignPassword(e.target.value)}
                    placeholder="Masukkan kata sandi admin toko"
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-[#F7FAF7] px-4 text-base text-[#112A1B]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingAssignment}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#236B1A] px-6 py-3 text-base font-bold text-white hover:bg-[#1B5514] disabled:opacity-60 cursor-pointer"
                >
                  <ShieldCheck className="h-5 w-5" />
                  {savingAssignment ? 'Menyimpan...' : 'Simpan 1 Admin untuk Toko Ini'}
                </button>
              </form>
            )}
          </div>

          <div className="rounded-3xl border border-[#D6E8D6] bg-white p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#112A1B]">
                  Daftar Pengelola Chat per Toko
                </h2>
                <p className="text-sm text-[#42604D]">
                  Super Admin mengelola penugasan akun, namun tidak dapat membaca isi chat antar pembeli &amp; penjual.
                </p>
              </div>
              {loadingStoreAdmins && (
                <span className="text-sm font-medium text-[#42604D]">Memuat...</span>
              )}
            </div>

            <div className="mt-5 divide-y divide-[#E4EFE4]">
              {stores.map((store) => {
                const assigned = adminByStoreId.get(store.id_umkm);
                const isResetting = assigned && resetTargetId === assigned.id_admin;
                return (
                  <div key={store.id_umkm} className="py-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display text-lg font-bold text-[#112A1B]">
                          {store.nama_umkm}
                        </p>
                        {assigned ? (
                          <p className="mt-0.5 text-sm text-[#355340]">
                            Admin Khusus:{' '}
                            <span className="font-semibold text-[#236B1A]">
                              {assigned.nama_lengkap}
                            </span>{' '}
                            (<span className="font-mono">@{assigned.username}</span>)
                          </p>
                        ) : (
                          <p className="mt-0.5 text-sm font-medium text-[#9E3524]">
                            Belum memiliki admin chat khusus
                          </p>
                        )}
                      </div>

                      {assigned ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setResetTargetId(isResetting ? null : assigned.id_admin);
                              setResetNewPassword('');
                            }}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#BDD9BC] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#112A1B] hover:bg-[#ECF6EB] cursor-pointer"
                          >
                            <KeyRound className="h-4 w-4 text-[#236B1A]" />
                            Reset Sandi
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveStoreAdmin(assigned)}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E5B8B0] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#9E3524] hover:bg-[#FDF1EF] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                            Cabut Akses
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setAssignStoreId(store.id_umkm);
                            setAssignNamaLengkap(store.pemilik);
                            setAssignUsername(
                              `admin_${store.nama_umkm
                                .toLowerCase()
                                .replace(/[^a-z0-9]+/g, '_')
                                .replace(/^_+|_+$/g, '')
                                .slice(0, 20)}`,
                            );
                          }}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#9AE66E] px-4 py-1.5 text-sm font-bold text-[#112A1B] hover:bg-[#88DB58] cursor-pointer"
                        >
                          <UserPlus className="h-4 w-4" />
                          Pilih Toko Ini
                        </button>
                      )}
                    </div>

                    {isResetting && assigned && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-[#CBE2CB] bg-[#EFF8EE] p-3">
                        <input
                          type="password"
                          minLength={6}
                          value={resetNewPassword}
                          onChange={(e) => setResetNewPassword(e.target.value)}
                          placeholder="Kata sandi baru (min. 6 karakter)"
                          className="min-h-[42px] flex-1 rounded-xl border border-[#BDD9BC] bg-white px-3 text-sm text-[#112A1B]"
                        />
                        <button
                          type="button"
                          onClick={() => handleResetStoreAdminPassword(assigned.id_admin)}
                          className="min-h-[42px] rounded-xl bg-[#236B1A] px-4 text-sm font-bold text-white cursor-pointer"
                        >
                          Simpan Sandi
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTargetId(null);
                            setResetNewPassword('');
                          }}
                          className="min-h-[42px] rounded-xl border border-[#BDD9BC] bg-white px-3.5 text-sm font-semibold text-[#112A1B] cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* TAB 1B: LIVE INBOX CHAT PEMBELI & PENJUAL (STORE ADMIN ONLY — 1 TOKO 1 ADMIN) */}
      {isStoreAdmin && activeTab === 'chat' && (
        <section className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col overflow-hidden rounded-3xl border border-[#D6E8D6] bg-white lg:col-span-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#D6E8D6] bg-[#EFF8EE] px-5 py-4">
              <div className="min-w-0">
                <h2 className="truncate font-display text-xl font-bold text-[#112A1B]">
                  Chat Pembeli: {admin.nama_umkm ?? myStore?.nama_umkm}
                </h2>
                <p className="text-sm text-[#42604D]">
                  {unrepliedCount > 0
                    ? `${unrepliedCount} percakapan menunggu balasan Anda`
                    : 'Akses privat 1 toko 1 admin · semua pesan terbalas'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadChatRooms()}
                disabled={loadingRooms}
                title="Segarkan daftar chat pembeli"
                aria-label="Segarkan daftar chat pembeli"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#BDD9BC] bg-white text-[#236B1A] hover:bg-[#E1F3DE] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${loadingRooms ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="max-h-[580px] flex-1 divide-y divide-[#E4EFE4] overflow-y-auto">
              {loadingRooms && chatRooms.length === 0 ? (
                <div className="space-y-3 p-5">
                  <div className="h-16 animate-pulse rounded-2xl bg-[#EFF8EE]" />
                  <div className="h-16 animate-pulse rounded-2xl bg-[#EFF8EE]" />
                </div>
              ) : chatRooms.length === 0 ? (
                <div className="p-8 text-center">
                  <MessageCircle className="mx-auto h-10 w-10 text-[#236B1A]" aria-hidden="true" />
                  <p className="mt-3 font-display text-lg font-bold text-[#112A1B]">
                    Belum Ada Pesan Masuk
                  </p>
                  <p className="mt-1 text-base text-[#42604D]">
                    Saat pembeli menekan <strong>Chat Penjual</strong> pada {admin.nama_umkm ?? myStore?.nama_umkm ?? 'toko Anda'}, percakapan langsung muncul di sini untuk Anda balas.
                  </p>
                </div>
              ) : (
                chatRooms.map((room) => {
                  const isActive = room.room_id === selectedRoom?.room_id;
                  const needsReply = room.last_sender_role === 'pembeli';
                  return (
                    <button
                      key={room.room_id}
                      type="button"
                      onClick={() => setSelectedRoomId(room.room_id)}
                      className={`w-full px-5 py-4 text-left transition-colors cursor-pointer ${
                        isActive ? 'bg-[#EFF8EE]' : 'bg-white hover:bg-[#F7FAF7]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate font-display text-base font-bold text-[#112A1B]">
                          {room.buyer_name}
                        </p>
                        <span className="shrink-0 font-mono text-xs text-[#42604D] tabular-nums">
                          {formatRoomTime(room.last_at)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-bold">
                        <span className={needsReply ? 'text-[#9E3524]' : 'text-[#236B1A]'}>
                          {needsReply ? 'Menunggu balasan Anda' : 'Sudah dibalas'}
                        </span>
                        <span className="text-[#42604D] font-medium">
                          {' '}· {room.total_messages} pesan
                        </span>
                      </p>
                      <p className="mt-1 line-clamp-2 text-sm text-[#42604D]">
                        {room.last_sender_role === 'penjual' ? 'Anda: ' : ''}
                        {room.last_message}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="h-[640px] overflow-hidden rounded-3xl border border-[#D6E8D6] bg-white lg:col-span-8">
            {selectedRoom ? (
              <ChatRoomPanel
                key={selectedRoom.room_id}
                roomId={selectedRoom.room_id}
                idUmkm={selectedRoom.id_umkm}
                storeName={selectedRoom.nama_umkm}
                ownerName={selectedRoom.pemilik}
                role="penjual"
                defaultSenderName={admin.nama_lengkap || selectedRoom.pemilik}
                token={token}
                onMessageSent={(saved) => applyRoomMessageUpdate(selectedRoom.room_id, saved)}
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                <MessageCircle className="h-12 w-12 text-[#236B1A]" aria-hidden="true" />
                <p className="mt-4 font-display text-2xl font-bold text-[#112A1B]">
                  {chatRooms.length === 0 ? 'Menunggu Chat Pembeli' : 'Pilih Percakapan Pembeli'}
                </p>
                <p className="mt-2 max-w-md text-base text-[#42604D]">
                  {chatRooms.length === 0
                    ? 'Pembeli dapat mengklik tombol Chat Penjual di peta atau daftar toko. Pesan akan muncul di kolom kiri dan dapat langsung Anda balas di sini.'
                    : 'Klik salah satu percakapan pembeli di sebelah kiri, ketik balasan Anda di kotak bawah, lalu tekan Kirim Balasan.'}
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 1C: PROFIL TOKO SAYA (STORE ADMIN ONLY) */}
      {isStoreAdmin && activeTab === 'my_store' && myStore && (
        <section className="mt-8 rounded-3xl border border-[#D6E8D6] bg-white p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4EFE4] pb-6">
            <div>
              <p className="text-sm font-semibold text-[#236B1A]">
                {myStore.nama_kategori} · Kec. {myStore.nama_kecamatan}
              </p>
              <h2 className="mt-1 font-display text-3xl font-extrabold text-[#112A1B]">
                {myStore.nama_umkm}
              </h2>
              <p className="mt-2 text-base text-[#42604D]">
                Pemilik: <span className="font-semibold text-[#112A1B]">{myStore.pemilik}</span> · WA +{myStore.no_wa}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleToggleStatus(myStore)}
                className="min-h-[46px] rounded-2xl border border-[#BDD9BC] bg-white px-5 py-2.5 text-base font-semibold text-[#112A1B] hover:bg-[#ECF6EB] cursor-pointer"
              >
                {(myStore.aktif_beroperasi ?? true) ? 'Tutup Sementara' : 'Aktifkan Ikuti Jam'}
              </button>
              <button
                type="button"
                onClick={() => openEditStoreModal(myStore)}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-2xl bg-[#9AE66E] px-5 py-2.5 text-base font-bold text-[#112A1B] hover:bg-[#88DB58] cursor-pointer"
              >
                <Edit3 className="h-5 w-5" />
                Edit Profil Toko
              </button>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-[#E4EFE4] bg-[#F7FAF7] p-5">
              <p className="text-sm font-semibold text-[#42604D]">Jam Operasional &amp; Status</p>
              <p className="mt-1 text-lg font-bold text-[#112A1B]">{myStore.jam_operasional}</p>
              <p className={`mt-1 text-sm font-bold ${myStore.status_buka ? 'text-[#236B1A]' : 'text-[#9E3524]'}`}>
                Status saat ini: {myStore.status_buka ? 'Sedang Buka' : 'Tutup'}
              </p>
            </div>
            <div className="rounded-2xl border border-[#E4EFE4] bg-[#F7FAF7] p-5">
              <p className="text-sm font-semibold text-[#42604D]">Alamat &amp; Lokasi Spasial</p>
              <p className="mt-1 text-base font-semibold text-[#112A1B]">{myStore.alamat}</p>
              <p className="mt-1 font-mono text-sm text-[#42604D] tabular-nums">
                POINT({myStore.latitude.toFixed(6)}, {myStore.longitude.toFixed(6)})
              </p>
            </div>
            <div className="rounded-2xl border border-[#E4EFE4] bg-[#F7FAF7] p-5 md:col-span-2">
              <p className="text-sm font-semibold text-[#42604D]">Deskripsi &amp; Daftar Bahan Tersedia</p>
              <p className="mt-1 text-base leading-relaxed text-[#112A1B]">{myStore.deskripsi}</p>
            </div>
          </div>
        </section>
      )}

      {/* TAB 2: KATEGORI (SUPER ADMIN ONLY) */}
      {!isStoreAdmin && activeTab === 'kategori' && (
        <section className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="rounded-3xl border border-[#D6E8D6] bg-white p-6 lg:col-span-5">
            <h2 className="font-display text-2xl font-bold text-[#112A1B]">Tambah Kategori Baru</h2>
            <p className="mt-2 text-base text-[#42604D]">
              Kategori mengelompokkan jenis usaha sembako di peta publik.
            </p>
            <form onSubmit={handleAddKategori} className="mt-5 space-y-4">
              <input
                type="text"
                required
                value={newKategori}
                onChange={(e) => setNewKategori(e.target.value)}
                placeholder="Contoh: Toko Pupuk & Pangan"
                className="min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-[#F7FAF7] px-4 text-base text-[#112A1B] focus:border-[#236B1A] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#236B1A] px-6 py-3 text-base font-bold text-white hover:bg-[#1B5514] cursor-pointer"
              >
                <FolderPlus className="h-5 w-5" />
                Simpan Kategori
              </button>
            </form>
          </div>

          <div className="rounded-3xl border border-[#D6E8D6] bg-white p-6 lg:col-span-7">
            <h2 className="font-display text-2xl font-bold text-[#112A1B]">Daftar Kategori UMKM</h2>
            <ul className="mt-5 divide-y divide-[#E4EFE4]">
              {categories.map((kat) => (
                <li key={kat.id_kategori} className="flex flex-wrap items-center justify-between gap-4 py-4">
                  {editingKatId === kat.id_kategori ? (
                    <div className="flex flex-1 items-center gap-3">
                      <input
                        type="text"
                        value={editingKatName}
                        onChange={(e) => setEditingKatName(e.target.value)}
                        className="min-h-[44px] flex-1 rounded-xl border border-[#236B1A] bg-white px-3 text-base text-[#112A1B]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveKategori(kat.id_kategori)}
                        className="min-h-[44px] rounded-xl bg-[#236B1A] px-4 text-sm font-bold text-white cursor-pointer"
                      >
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingKatId(null)}
                        className="min-h-[44px] rounded-xl border border-[#BDD9BC] px-4 text-sm font-semibold text-[#112A1B] cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <p className="text-lg font-bold text-[#112A1B]">{kat.nama_kategori}</p>
                        <p className="text-sm text-[#42604D] tabular-nums">
                          Digunakan oleh {kat.jumlah_umkm ?? 0} toko UMKM
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingKatId(kat.id_kategori);
                            setEditingKatName(kat.nama_kategori);
                          }}
                          className="min-h-[42px] rounded-xl border border-[#BDD9BC] px-4 text-sm font-semibold text-[#112A1B] hover:bg-[#ECF6EB] cursor-pointer"
                        >
                          Ubah
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveKategori(kat.id_kategori)}
                          className="min-h-[42px] rounded-xl border border-[#E5B8B0] px-4 text-sm font-semibold text-[#9E3524] hover:bg-[#FDF1EF] cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* TAB 3: KECAMATAN (SUPER ADMIN ONLY) */}
      {!isStoreAdmin && activeTab === 'kecamatan' && (
        <section className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="rounded-3xl border border-[#D6E8D6] bg-white p-6 lg:col-span-5">
            <h2 className="font-display text-2xl font-bold text-[#112A1B]">Tambah Wilayah Kecamatan</h2>
            <p className="mt-2 text-base text-[#42604D]">
              Digunakan untuk memfilter sebaran warung sembako per wilayah administratif.
            </p>
            <form onSubmit={handleAddKecamatan} className="mt-5 space-y-4">
              <input
                type="text"
                required
                value={newKecamatan}
                onChange={(e) => setNewKecamatan(e.target.value)}
                placeholder="Contoh: Bakam"
                className="min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-[#F7FAF7] px-4 text-base text-[#112A1B] focus:border-[#236B1A] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#236B1A] px-6 py-3 text-base font-bold text-white hover:bg-[#1B5514] cursor-pointer"
              >
                <MapPin className="h-5 w-5" />
                Simpan Kecamatan
              </button>
            </form>
          </div>

          <div className="rounded-3xl border border-[#D6E8D6] bg-white p-6 lg:col-span-7">
            <h2 className="font-display text-2xl font-bold text-[#112A1B]">Daftar Kecamatan</h2>
            <ul className="mt-5 divide-y divide-[#E4EFE4]">
              {kecamatans.map((kec) => (
                <li key={kec.id_kecamatan} className="flex flex-wrap items-center justify-between gap-4 py-4">
                  {editingKecId === kec.id_kecamatan ? (
                    <div className="flex flex-1 items-center gap-3">
                      <input
                        type="text"
                        value={editingKecName}
                        onChange={(e) => setEditingKecName(e.target.value)}
                        className="min-h-[44px] flex-1 rounded-xl border border-[#236B1A] bg-white px-3 text-base text-[#112A1B]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveKecamatan(kec.id_kecamatan)}
                        className="min-h-[44px] rounded-xl bg-[#236B1A] px-4 text-sm font-bold text-white cursor-pointer"
                      >
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingKecId(null)}
                        className="min-h-[44px] rounded-xl border border-[#BDD9BC] px-4 text-sm font-semibold text-[#112A1B] cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <p className="text-lg font-bold text-[#112A1B]">Kecamatan {kec.nama_kecamatan}</p>
                        <p className="text-sm text-[#42604D] tabular-nums">
                          {kec.jumlah_umkm ?? 0} toko UMKM terdata
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingKecId(kec.id_kecamatan);
                            setEditingKecName(kec.nama_kecamatan);
                          }}
                          className="min-h-[42px] rounded-xl border border-[#BDD9BC] px-4 text-sm font-semibold text-[#112A1B] hover:bg-[#ECF6EB] cursor-pointer"
                        >
                          Ubah
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveKecamatan(kec.id_kecamatan)}
                          className="min-h-[42px] rounded-xl border border-[#E5B8B0] px-4 text-sm font-semibold text-[#9E3524] hover:bg-[#FDF1EF] cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* TAB 4: SQL SCHEMA (SUPER ADMIN ONLY) */}
      {!isStoreAdmin && activeTab === 'sql' && (
        <section className="mt-8 rounded-3xl border border-[#D6E8D6] bg-white p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Database className="h-7 w-7 text-[#236B1A]" />
              <div>
                <h2 className="font-display text-2xl font-bold text-[#112A1B]">
                  Skema Basis Data Spasial MySQL 8.4 (db_umkm_toko.sql)
                </h2>
                <p className="text-base text-[#42604D]">
                  Siap diimpor ke phpMyAdmin atau Laragon MySQL 8.4.3 dengan tipe POINT SRID 4326 dan SPATIAL INDEX.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDownloadSql}
              disabled={!sqlText}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#9AE66E] px-5 py-3 text-base font-bold text-[#112A1B] hover:bg-[#88DB58] disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-5 w-5" />
              Unduh db_umkm_toko.sql
            </button>
          </div>

          <pre className="mt-6 max-h-[480px] overflow-auto rounded-2xl border border-[#D6E8D6] bg-[#112A1B] p-5 font-mono text-sm leading-relaxed text-[#D9F9C6]">
            {loadingSql ? 'Memuat berkas SQL...' : sqlText || 'Skema SQL siap diunduh.'}
          </pre>
        </section>
      )}

      {/* MODAL TAMBAH / EDIT UMKM */}
      {isStoreModalOpen && (
        <div
          className="fixed inset-0 z-[1100] flex items-start justify-center overflow-y-auto overscroll-contain bg-[#112A1B]/50 p-4 backdrop-blur-xs sm:items-center"
          role="dialog"
          aria-modal="true"
          onClick={() => setIsStoreModalOpen(false)}
        >
          <div
            className="my-auto max-h-[calc(100dvh-2rem)] w-full max-w-3xl overflow-y-auto overscroll-contain rounded-3xl border border-[#CBE2CB] bg-[#F7FAF7] p-6 shadow-2xl sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#D6E8D6] pb-4">
              <h2 className="font-display text-2xl font-extrabold text-[#112A1B]">
                {editingStore ? `Edit: ${editingStore.nama_umkm}` : 'Tambah Toko UMKM Sembako Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setIsStoreModalOpen(false)}
                aria-label="Tutup form toko"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[#42604D] hover:bg-[#E5F2E3] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStore} className="mt-6 space-y-5">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-base font-semibold text-[#112A1B]">Nama Toko / Warung UMKM</label>
                  <input
                    type="text"
                    required
                    value={formState.nama_umkm}
                    onChange={(e) => setFormState((prev) => ({ ...prev, nama_umkm: e.target.value }))}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-white px-4 text-base text-[#112A1B]"
                    placeholder="Contoh: Warung Sembako Berkah Jaya"
                  />
                </div>

                <div>
                  <label className="block text-base font-semibold text-[#112A1B]">Kategori Usaha</label>
                  <select
                    value={formState.id_kategori}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, id_kategori: Number(e.target.value) }))
                    }
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-white px-4 text-base text-[#112A1B]"
                  >
                    {categories.map((k) => (
                      <option key={k.id_kategori} value={k.id_kategori}>
                        {k.nama_kategori}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-base font-semibold text-[#112A1B]">Kecamatan</label>
                  <select
                    value={formState.id_kecamatan}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, id_kecamatan: Number(e.target.value) }))
                    }
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-white px-4 text-base text-[#112A1B]"
                  >
                    {kecamatans.map((k) => (
                      <option key={k.id_kecamatan} value={k.id_kecamatan}>
                        {k.nama_kecamatan}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-base font-semibold text-[#112A1B]">Nama Pemilik</label>
                  <input
                    type="text"
                    required
                    value={formState.pemilik}
                    onChange={(e) => setFormState((prev) => ({ ...prev, pemilik: e.target.value }))}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-white px-4 text-base text-[#112A1B]"
                    placeholder="Contoh: Ibu Siti Aminah"
                  />
                </div>

                <div>
                  <label className="block text-base font-semibold text-[#112A1B]">Nomor WhatsApp</label>
                  <input
                    type="text"
                    required
                    value={formState.no_wa}
                    onChange={(e) => setFormState((prev) => ({ ...prev, no_wa: e.target.value }))}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-white px-4 font-mono text-base text-[#112A1B]"
                    placeholder="6281234567890"
                  />
                </div>

                <div>
                  <label className="block text-base font-semibold text-[#112A1B]">Jam Operasional</label>
                  <input
                    type="text"
                    required
                    value={formState.jam_operasional}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, jam_operasional: e.target.value }))
                    }
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-white px-4 text-base text-[#112A1B]"
                    placeholder="06:00 - 21:00 WIB atau Buka 24 Jam"
                  />
                  {(() => {
                    const preview = parseStoreHours(formState.jam_operasional);
                    const effective = computeEffectiveOpenStatus(
                      formState.jam_operasional,
                      formState.status_buka,
                    );
                    return (
                      <p className="mt-1.5 text-xs font-semibold text-[#355340]">
                        Status sekarang ({preview.currentTimeLabel} {preview.zoneLabel}):{' '}
                        <span className={effective ? 'text-[#236B1A]' : 'text-[#9E3524]'}>
                          {effective ? 'Buka' : 'Tutup'}
                        </span>
                        {!formState.status_buka ? ' (ditutup manual sementara)' : ''}
                      </p>
                    );
                  })()}
                </div>

                <div className="flex items-start sm:pt-7">
                  <label className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 rounded-xl border border-[#BDD9BC] bg-white px-4 text-sm font-semibold text-[#112A1B]">
                    <input
                      type="checkbox"
                      checked={formState.status_buka}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, status_buka: e.target.checked }))
                      }
                      className="h-5 w-5 shrink-0 accent-[#236B1A]"
                    />
                    Aktif (Buka/tutup otomatis sesuai jam)
                  </label>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-base font-semibold text-[#112A1B]">Alamat Lengkap</label>
                  <input
                    type="text"
                    required
                    value={formState.alamat}
                    onChange={(e) => setFormState((prev) => ({ ...prev, alamat: e.target.value }))}
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-white px-4 text-base text-[#112A1B]"
                    placeholder="Jl. Raya Balunijuk, Dusun I, Kec. Merawang"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-base font-semibold text-[#112A1B]">
                    Deskripsi &amp; Daftar Sembako Tersedia
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={formState.deskripsi}
                    onChange={(e) => setFormState((prev) => ({ ...prev, deskripsi: e.target.value }))}
                    className="mt-1.5 w-full rounded-xl border border-[#BDD9BC] bg-white p-4 text-base text-[#112A1B]"
                    placeholder="Jelaskan bahan pokok yang dijual (beras, minyak goreng, gas LPG, telur, gula, dll.)"
                  />
                </div>

                <div className="sm:col-span-2 rounded-2xl border border-[#CBE2CB] bg-[#EFF8EE] p-4">
                  <label htmlFor="google-coords-paste" className="block text-base font-bold text-[#112A1B]">
                    Tempel Koordinat atau Link dari Google Maps
                  </label>
                  <p className="mt-1 text-sm text-[#355340]">
                    Klik kanan titik lokasi di Google Maps lalu salin koordinatnya (contoh: -2.069861, 106.077528), atau tempel langsung URL Google Maps di sini.
                  </p>
                  <input
                    id="google-coords-paste"
                    type="text"
                    value={googlePasteText}
                    onChange={(e) => handleGooglePasteChange(e.target.value)}
                    placeholder="Tempel di sini: -2.069861, 106.077528 atau https://www.google.com/maps/..."
                    className="mt-2.5 min-h-[48px] w-full rounded-xl border border-[#94C98E] bg-white px-4 font-mono text-base text-[#112A1B] focus:border-[#236B1A] focus:outline-none"
                  />
                  {googlePasteStatus && (
                    <p className="mt-2 text-sm font-semibold text-[#236B1A]">{googlePasteStatus}</p>
                  )}
                </div>

                <div>
                  <label className="block text-base font-semibold text-[#112A1B]">
                    Latitude (bisa langsung tempel dari Google)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={latText}
                    onChange={(e) => handleLatInputChange(e.target.value)}
                    placeholder="-2.069861"
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-white px-4 font-mono text-base text-[#112A1B]"
                  />
                </div>

                <div>
                  <label className="block text-base font-semibold text-[#112A1B]">
                    Longitude (Garis Bujur)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={lngText}
                    onChange={(e) => handleLngInputChange(e.target.value)}
                    placeholder="106.077528"
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-white px-4 font-mono text-base text-[#112A1B]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <CoordinatePickerMap
                    latitude={formState.latitude}
                    longitude={formState.longitude}
                    onChange={(lat, lng) => applyCoordinates(lat, lng)}
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-3 border-t border-[#D6E8D6] pt-5">
                <button
                  type="button"
                  onClick={() => setIsStoreModalOpen(false)}
                  className="min-h-[48px] rounded-2xl border border-[#BDD9BC] bg-white px-6 py-3 text-base font-semibold text-[#112A1B] hover:bg-[#ECF6EB] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingStore}
                  className="min-h-[48px] rounded-2xl bg-[#236B1A] px-7 py-3 text-base font-bold text-white hover:bg-[#1B5514] disabled:opacity-60 cursor-pointer"
                >
                  {savingStore ? 'Menyimpan...' : editingStore ? 'Simpan Perubahan' : 'Simpan Toko UMKM'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
