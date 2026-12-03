import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Compass,
  Crosshair,
  Database,
  MapPin,
  MessageCircle,
  Navigation,
  Search,
  ShoppingBasket,
} from 'lucide-react';
import { fetchAuthStatus, fetchKategoriList, fetchKecamatanList, fetchUmkmList } from './api';
import { AdminWorkspace } from './components/AdminWorkspace';
import { AuthModal } from './components/AuthModal';
import { Navbar } from './components/Navbar';
import { StoreDetailDrawer } from './components/StoreDetailDrawer';
import { TropicalHero } from './components/TropicalHero';
import { UmkmMap } from './components/UmkmMap';
import type { AdminUser, KategoriItem, KecamatanItem, UmkmItem } from './types';
import { formatJarak } from './types';
import { computeEffectiveOpenStatus, getMinutesInIndonesiaZone } from './utils/storeHours';
import { resolveStorePhoto } from './utils/storePhotos';

const BUYER_SESSION_KEY = 'sembakolokal_buyer_session_id';
const BUYER_NAME_KEY = 'sembakolokal_buyer_name';
const CHATTED_STORES_KEY = 'sembakolokal_chatted_stores';

function loadOrCreateBuyerSessionId(): string {
  try {
    const existing = window.localStorage.getItem(BUYER_SESSION_KEY);
    if (existing && /^buyer[a-zA-Z0-9_-]{4,40}$/.test(existing)) {
      return existing;
    }
  } catch {
    // Ignore storage access errors
  }
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)
      : Math.random().toString(36).replace(/[^a-zA-Z0-9]/g, '').slice(0, 12);
  const created = `buyer${raw || 'balunijuk'}`;
  try {
    window.localStorage.setItem(BUYER_SESSION_KEY, created);
  } catch {
    // Ignore storage errors
  }
  return created;
}

function loadSavedBuyerName(): string {
  try {
    const saved = window.localStorage.getItem(BUYER_NAME_KEY);
    if (saved && saved.trim()) return saved;
  } catch {
    // Ignore storage errors
  }
  return 'Pembeli Balunijuk';
}

function loadChattedStoreIds(): number[] {
  try {
    const raw = window.localStorage.getItem(CHATTED_STORES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n) => Number.isInteger(n) && n > 0) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [stores, setStores] = useState<UmkmItem[]>([]);
  const [allStores, setAllStores] = useState<UmkmItem[]>([]);
  const [categories, setCategories] = useState<KategoriItem[]>([]);
  const [kecamatans, setKecamatans] = useState<KecamatanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters & geolocation reference point
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKategori, setSelectedKategori] = useState<number | ''>('');
  const [selectedKecamatan, setSelectedKecamatan] = useState<number | ''>('');
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [userPoint, setUserPoint] = useState<{ lat: number; lng: number } | null>({
    lat: -2.069861,
    lng: 106.077528,
  });
  const [locationLabel, setLocationLabel] = useState('Desa Balunijuk (Sekitar Kampus UBB, Kec. Merawang)');
  const [pickMode, setPickMode] = useState(false);
  const [locating, setLocating] = useState(false);

  // Selected store for focus + detail/chat drawer
  const [focusedStoreId, setFocusedStoreId] = useState<number | null>(null);
  const [drawerStore, setDrawerStore] = useState<UmkmItem | null>(null);
  const [drawerInitialMode, setDrawerInitialMode] = useState<'detail' | 'chat'>('detail');
  const [buyerSessionId] = useState<string>(loadOrCreateBuyerSessionId);
  const [buyerName, setBuyerName] = useState<string>(loadSavedBuyerName);
  const [chattedStoreIds, setChattedStoreIds] = useState<number[]>(loadChattedStoreIds);

  // Admin auth (token strictly held in React memory)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [requiresSetup, setRequiresSetup] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [activeView, setActiveView] = useState<'public' | 'admin'>('public');
  const [nowClock, setNowClock] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNowClock(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const handleBuyerNameChange = useCallback((nextName: string) => {
    setBuyerName(nextName);
    try {
      window.localStorage.setItem(BUYER_NAME_KEY, nextName);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleBuyerMessageSent = useCallback((idUmkm: number) => {
    setChattedStoreIds((prev) => {
      if (prev.includes(idUmkm)) return prev;
      const next = [...prev, idUmkm];
      try {
        window.localStorage.setItem(CHATTED_STORES_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const loadDirectoryData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const hasFilters = Boolean(
        searchQuery.trim() || selectedKategori || selectedKecamatan || onlyOpen,
      );
      const [umkmData, unfilteredData, katData, kecData] = await Promise.all([
        fetchUmkmList({
          q: searchQuery.trim() || undefined,
          id_kategori: selectedKategori,
          id_kecamatan: selectedKecamatan,
          lat: userPoint?.lat ?? null,
          lng: userPoint?.lng ?? null,
          only_open: onlyOpen,
        }),
        hasFilters ? fetchUmkmList({}) : Promise.resolve(null),
        fetchKategoriList(),
        fetchKecamatanList(),
      ]);
      setStores(umkmData);
      setAllStores(unfilteredData ?? umkmData);
      setCategories(katData);
      setKecamatans(kecData);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Gagal memuat data toko sembako.');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, selectedKategori, selectedKecamatan, userPoint, onlyOpen]);

  useEffect(() => {
    loadDirectoryData();
  }, [loadDirectoryData]);

  useEffect(() => {
    fetchAuthStatus(adminToken)
      .then((status) => {
        setRequiresSetup(status.requiresSetup);
        if (!status.authenticated) {
          setAdminUser(null);
        }
      })
      .catch(() => {
        // Ignore silent status check error
      });
  }, [adminToken]);

  function handleNavigateSection(sectionId: string) {
    setTimeout(() => {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 40);
  }

  function handleDetectGps() {
    if (!navigator.geolocation) {
      setErrorMsg('Browser Anda tidak mendukung deteksi GPS otomatis. Gunakan fitur Pilih Titik di Peta.');
      return;
    }
    setLocating(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserPoint({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setLocationLabel('Lokasi GPS Perangkat Anda');
        setPickMode(false);
        setLocating(false);
      },
      () => {
        setErrorMsg(
          'Izin lokasi GPS belum aktif. Anda tetap dapat mengklik "Pilih Titik di Peta" untuk menghitung jarak terdekat.',
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  function handlePickPoint(lat: number, lng: number) {
    setUserPoint({ lat, lng });
    setLocationLabel(`Titik Peta Pilihan (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
    setPickMode(false);
  }

  async function handleOpenAdmin() {
    if (adminToken && adminUser) {
      setActiveView('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    try {
      const status = await fetchAuthStatus(null);
      setRequiresSetup(status.requiresSetup);
    } catch {
      // keep existing state
    }
    setIsAuthModalOpen(true);
  }

  function handleAuthenticated(token: string, admin: AdminUser) {
    setAdminToken(token);
    setAdminUser(admin);
    setRequiresSetup(false);
    setIsAuthModalOpen(false);
    setActiveView('admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleLogout() {
    setAdminToken(null);
    setAdminUser(null);
    setActiveView('public');
  }

  const liveStores = useMemo(
    () =>
      stores.map((s) => ({
        ...s,
        status_buka: computeEffectiveOpenStatus(
          s.jam_operasional,
          s.aktif_beroperasi ?? true,
          nowClock,
        ),
      })),
    [stores, nowClock],
  );

  const liveAllStores = useMemo(
    () =>
      allStores.map((s) => ({
        ...s,
        status_buka: computeEffectiveOpenStatus(
          s.jam_operasional,
          s.aktif_beroperasi ?? true,
          nowClock,
        ),
      })),
    [allStores, nowClock],
  );

  const visibleStores = useMemo(
    () => (onlyOpen ? liveStores.filter((s) => s.status_buka) : liveStores),
    [liveStores, onlyOpen],
  );

  const openStoresCount = liveStores.filter((s) => s.status_buka).length;
  const wibTimeLabel = getMinutesInIndonesiaZone('Asia/Jakarta', nowClock).formatted;
  const activeDrawerStore = drawerStore
    ? liveStores.find((s) => s.id_umkm === drawerStore.id_umkm) ?? drawerStore
    : null;

  return (
    <div className="min-h-screen bg-[#F7FAF7] text-[#112A1B]">
      <Navbar
        activeView={activeView}
        adminUser={adminUser}
        onNavigateSection={handleNavigateSection}
        onOpenAdmin={handleOpenAdmin}
        onSwitchPublic={() => setActiveView('public')}
      />

      {activeView === 'admin' && adminToken && adminUser ? (
        <AdminWorkspace
          token={adminToken}
          admin={adminUser}
          stores={liveAllStores}
          categories={categories}
          kecamatans={kecamatans}
          onRefresh={loadDirectoryData}
          onSwitchAccount={handleAuthenticated}
          onLogout={handleLogout}
        />
      ) : (
        <main>
          <TropicalHero
            totalStores={liveStores.length}
            openStores={openStoresCount}
            totalKecamatan={kecamatans.length}
            totalKategori={categories.length}
            onExploreMap={() => handleNavigateSection('peta-terdekat')}
            onUseMyLocation={() => {
              handleNavigateSection('peta-terdekat');
              handleDetectGps();
            }}
          />

          {/* Interactive Geospatial Workspace */}
          <section id="peta-terdekat" className="mx-auto max-w-[1380px] px-5 py-12 sm:px-8">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div>
                <h2 className="font-display text-3xl font-extrabold text-[#112A1B] sm:text-4xl">
                  Peta &amp; Pencarian Toko Sembako Balunijuk
                </h2>
                <p className="mt-2 text-lg text-[#42604D]">
                  Titik acuan jarak: <span className="font-semibold text-[#112A1B]">{locationLabel}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleDetectGps}
                  disabled={locating}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-[#BDD9BC] bg-white px-5 py-2.5 text-base font-semibold text-[#112A1B] hover:bg-[#ECF6EB] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Compass className="h-5 w-5 text-[#236B1A]" />
                  {locating ? 'Mendeteksi...' : 'Gunakan GPS Saya'}
                </button>
                <button
                  type="button"
                  onClick={() => setPickMode((prev) => !prev)}
                  className={`inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-5 py-2.5 text-base font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    pickMode
                      ? 'bg-[#112A1B] text-[#9AE66E]'
                      : 'bg-[#9AE66E] text-[#112A1B] hover:bg-[#88DB58]'
                  }`}
                >
                  <Crosshair className="h-5 w-5" />
                  {pickMode ? 'Batalkan Pilih Titik' : 'Pilih Titik di Peta'}
                </button>
              </div>
            </div>

            {/* Filter Toolbar */}
            <div className="mt-8 space-y-4 rounded-3xl border border-[#D6E8D6] bg-white p-5 sm:p-6">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="relative lg:col-span-5">
                  <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-[#42604D]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari beras, minyak goreng, gas LPG, atau nama toko..."
                    aria-label="Cari toko UMKM sembako"
                    className="min-h-[50px] w-full rounded-2xl border border-[#BDD9BC] bg-[#F7FAF7] pr-4 pl-12 text-base text-[#112A1B] focus:border-[#236B1A] focus:outline-none"
                  />
                </div>

                <div className="lg:col-span-4">
                  <select
                    value={selectedKecamatan}
                    onChange={(e) =>
                      setSelectedKecamatan(e.target.value ? Number(e.target.value) : '')
                    }
                    aria-label="Filter wilayah kecamatan"
                    className="min-h-[50px] w-full rounded-2xl border border-[#BDD9BC] bg-[#F7FAF7] px-4 text-base font-medium text-[#112A1B] focus:border-[#236B1A] focus:outline-none"
                  >
                    <option value="">Semua Kecamatan</option>
                    {kecamatans.map((kec) => (
                      <option key={kec.id_kecamatan} value={kec.id_kecamatan}>
                        Kecamatan {kec.nama_kecamatan}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-3">
                  <label className="flex min-h-[50px] cursor-pointer items-center gap-3 rounded-2xl border border-[#BDD9BC] bg-[#F7FAF7] px-4 text-base font-semibold text-[#112A1B]">
                    <input
                      type="checkbox"
                      checked={onlyOpen}
                      onChange={(e) => setOnlyOpen(e.target.checked)}
                      className="h-5 w-5 accent-[#236B1A]"
                    />
                    Hanya yang Sedang Buka
                  </label>
                </div>
              </div>

              {/* Interactive Category Filter Buttons */}
              <div className="flex flex-wrap items-center gap-2 border-t border-[#E4EFE4] pt-4">
                <button
                  type="button"
                  onClick={() => setSelectedKategori('')}
                  className={`min-h-[42px] rounded-xl px-4 py-2 text-base font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    selectedKategori === ''
                      ? 'bg-[#236B1A] text-white'
                      : 'bg-[#EFF8EE] text-[#25402F] hover:bg-[#DCF0DA]'
                  }`}
                >
                  Semua Kategori
                </button>
                {categories.map((kat) => (
                  <button
                    key={kat.id_kategori}
                    type="button"
                    onClick={() => setSelectedKategori(kat.id_kategori)}
                    className={`min-h-[42px] rounded-xl px-4 py-2 text-base font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedKategori === kat.id_kategori
                        ? 'bg-[#236B1A] text-white'
                        : 'bg-[#EFF8EE] text-[#25402F] hover:bg-[#DCF0DA]'
                    }`}
                  >
                    {kat.nama_kategori}
                  </button>
                ))}
              </div>
            </div>

            {errorMsg && (
              <div className="mt-5 rounded-2xl border border-[#E5B8B0] bg-[#FDF1EF] px-5 py-4 text-base font-medium text-[#8C2D1E]">
                {errorMsg}
              </div>
            )}

            {/* Split Geospatial Map + Nearest Store List */}
            <div id="daftar-toko" className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <UmkmMap
                  stores={visibleStores}
                  selectedId={focusedStoreId}
                  userPoint={userPoint}
                  pickMode={pickMode}
                  onSelectStore={(store) => {
                    setFocusedStoreId(store.id_umkm);
                  }}
                  onPickPoint={handlePickPoint}
                />
              </div>

              <div className="flex flex-col lg:col-span-5">
                <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="font-display text-2xl font-bold text-[#112A1B]">
                      Urutan Toko Terdekat
                    </h3>
                    <p className="mt-0.5 text-sm text-[#42604D]">
                      Status buka/tutup otomatis sesuai jam operasional ({wibTimeLabel} WIB)
                    </p>
                  </div>
                  <span className="text-base font-semibold text-[#42604D] tabular-nums">
                    {visibleStores.length} hasil
                  </span>
                </div>

                <div className="max-h-[580px] space-y-4 overflow-y-auto pr-1">
                  {loading ? (
                    <div className="space-y-4">
                      {[1, 2, 3].map((item) => (
                        <div
                          key={item}
                          className="h-36 animate-pulse rounded-3xl border border-[#D6E8D6] bg-[#EFF8EE]"
                        />
                      ))}
                    </div>
                  ) : visibleStores.length === 0 ? (
                    <div className="rounded-3xl border border-[#D6E8D6] bg-white p-8 text-center">
                      <ShoppingBasket className="mx-auto h-12 w-12 text-[#236B1A]" />
                      <p className="mt-4 font-display text-xl font-bold text-[#112A1B]">
                        Belum Ada Toko yang Sesuai Filter
                      </p>
                      <p className="mt-2 text-base text-[#42604D]">
                        Coba hapus kata kunci pencarian atau pilih semua kecamatan.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSelectedKategori('');
                          setSelectedKecamatan('');
                          setOnlyOpen(false);
                        }}
                        className="mt-5 min-h-[44px] rounded-xl bg-[#9AE66E] px-5 py-2 text-base font-bold text-[#112A1B] cursor-pointer"
                      >
                        Reset Semua Filter
                      </button>
                    </div>
                  ) : (
                    visibleStores.map((store) => {
                      const isFocused = store.id_umkm === focusedStoreId;
                      const photo = resolveStorePhoto(store);
                      return (
                        <article
                          key={store.id_umkm}
                          className={`rounded-3xl border p-5 transition-colors ${
                            isFocused
                              ? 'border-[#236B1A] bg-[#EFF8EE]'
                              : 'border-[#D6E8D6] bg-white hover:border-[#94C98E]'
                          }`}
                        >
                          <div className="flex items-start gap-4">
                            <div
                              className={`h-[76px] w-24 shrink-0 overflow-hidden rounded-2xl border-2 bg-[#EFF8EE] sm:h-[84px] sm:w-28 ${photo.frameClass}`}
                            >
                              <img
                                src={photo.src}
                                alt={photo.alt}
                                referrerPolicy="no-referrer"
                                className={`h-full w-full object-cover ${photo.imageClass}`}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-[#42604D]">
                                    {store.nama_kategori} · Kec. {store.nama_kecamatan}
                                  </p>
                                  <h4 className="mt-1 font-display text-xl font-bold text-[#112A1B]">
                                    {store.nama_umkm}
                                  </h4>
                                </div>

                                {store.jarak_meter !== null && (
                                  <div className="shrink-0 text-right">
                                    <span className="inline-flex items-center gap-1.5 font-mono text-lg font-bold text-[#236B1A] tabular-nums">
                                      <Navigation className="h-4 w-4" aria-hidden="true" />
                                      {formatJarak(store.jarak_meter)}
                                    </span>
                                  </div>
                                )}
                              </div>

                              <p className="mt-1.5 line-clamp-1 text-sm font-semibold text-[#236B1A]">
                                Tersedia: {photo.availableItems.slice(0, 4).join(' · ')}
                              </p>
                              <p className="mt-1 line-clamp-2 text-base text-[#355340]">{store.alamat}</p>
                            </div>
                          </div>

                          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E4EFE4] pt-3.5">
                            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#355340]">
                              <Clock className="h-4 w-4 text-[#236B1A]" aria-hidden="true" />
                              <span className={store.status_buka ? 'text-[#236B1A]' : 'text-[#9E3524]'}>
                                {store.status_buka ? 'Buka' : 'Tutup'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{store.jam_operasional}</span>
                            </span>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setFocusedStoreId(store.id_umkm)}
                                className="min-h-[40px] rounded-xl border border-[#BDD9BC] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#112A1B] hover:bg-[#ECF6EB] cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Fokus Peta
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setFocusedStoreId(store.id_umkm);
                                  setDrawerInitialMode('chat');
                                  setDrawerStore(store);
                                }}
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#236B1A] px-3.5 py-1.5 text-sm font-bold text-white hover:bg-[#1B5514] cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                                {chattedStoreIds.includes(store.id_umkm) ? 'Lanjut Chat' : 'Chat Penjual'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setFocusedStoreId(store.id_umkm);
                                  setDrawerInitialMode('detail');
                                  setDrawerStore(store);
                                }}
                                className="min-h-[40px] rounded-xl bg-[#9AE66E] px-4 py-1.5 text-sm font-bold text-[#112A1B] hover:bg-[#88DB58] cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Detail Toko
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Category Showcase Section */}
          <section id="kategori-sembako" className="border-t border-[#D6E8D6] bg-white py-14">
            <div className="mx-auto max-w-[1380px] px-5 sm:px-8">
              <div className="max-w-2xl">
                <h2 className="font-display text-3xl font-extrabold text-[#112A1B] sm:text-4xl">
                  Kategori Kebutuhan Pokok Warga
                </h2>
                <p className="mt-3 text-lg text-[#42604D]">
                  Pilih kategori usaha untuk menyaring jenis toko sembako langsung pada peta interaktif di atas.
                </p>
              </div>

              <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {categories.map((kat) => (
                  <button
                    key={kat.id_kategori}
                    type="button"
                    onClick={() => {
                      setSelectedKategori(kat.id_kategori);
                      handleNavigateSection('peta-terdekat');
                    }}
                    className="flex flex-col items-start justify-between rounded-3xl border border-[#D6E8D6] bg-[#F7FAF7] p-6 text-left hover:border-[#236B1A] hover:bg-[#EFF8EE] transition-colors cursor-pointer"
                  >
                    <div>
                      <MapPin className="h-7 w-7 text-[#236B1A]" aria-hidden="true" />
                      <h3 className="mt-4 font-display text-2xl font-bold text-[#112A1B]">
                        {kat.nama_kategori}
                      </h3>
                    </div>
                    <p className="mt-4 text-base font-semibold text-[#236B1A] tabular-nums">
                      {kat.jumlah_umkm ?? 0} toko terdaftar
                    </p>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Spatial Architecture Summary Section */}
          <section id="info-spasial" className="border-t border-[#D6E8D6] bg-[#EFF8EE] py-14">
            <div className="mx-auto max-w-[1380px] px-5 sm:px-8">
              <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <div className="inline-flex items-center gap-2 text-base font-semibold text-[#236B1A]">
                    <Database className="h-5 w-5" aria-hidden="true" />
                    Arsitektur Basis Data Spasial
                  </div>
                  <h2 className="mt-3 font-display text-3xl font-extrabold text-[#112A1B] sm:text-4xl">
                    Presisi Koordinat POINT &amp; Perhitungan Jarak Terdekat
                  </h2>
                  <p className="mt-4 text-lg leading-relaxed text-[#355340]">
                    Setiap lokasi warung kelontong dan toko sembako disimpan menggunakan tipe data spasial{' '}
                    <span className="font-mono font-semibold text-[#112A1B]">POINT SRID 4326</span> di MySQL 8.4 dengan indeks spasial terstruktur. Jarak antar titik dihitung menggunakan fungsi{' '}
                    <span className="font-mono font-semibold text-[#112A1B]">ST_Distance_Sphere</span> agar hasil pencarian toko terdekat selalu akurat.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-5">
                  <div className="rounded-3xl border border-[#CBE2CB] bg-white p-6">
                    <p className="font-mono text-sm font-semibold text-[#236B1A]">kategori_umkm</p>
                    <p className="mt-2 text-lg font-bold text-[#112A1B]">Relasi Kategori</p>
                    <p className="mt-1 text-base text-[#42604D]">
                      Mengelompokkan warung sembako, agen beras &amp; gas, serta pasar sayur.
                    </p>
                  </div>
                  <div className="rounded-3xl border border-[#CBE2CB] bg-white p-6">
                    <p className="font-mono text-sm font-semibold text-[#236B1A]">kecamatan</p>
                    <p className="mt-2 text-lg font-bold text-[#112A1B]">Batas Wilayah</p>
                    <p className="mt-1 text-base text-[#42604D]">
                      Memudahkan penyaringan UMKM per kecamatan di sekitar pemukiman.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>
      )}

      <footer className="border-t border-[#D6E8D6] bg-white py-8">
        <div className="mx-auto flex max-w-[1380px] flex-col items-start justify-between gap-4 px-5 text-base text-[#42604D] sm:flex-row sm:items-center sm:px-8">
          <p className="font-display font-bold text-[#112A1B]">SembakoLokal</p>
          <p>Sistem Informasi Lokasi Toko UMKM Sembako Terdekat Berbasis Basis Data Spasial</p>
        </div>
      </footer>

      <StoreDetailDrawer
        store={activeDrawerStore}
        buyerSessionId={buyerSessionId}
        buyerName={buyerName}
        initialMode={drawerInitialMode}
        onBuyerNameChange={handleBuyerNameChange}
        onBuyerMessageSent={(msg) => handleBuyerMessageSent(msg.id_umkm)}
        onClose={() => setDrawerStore(null)}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        requiresSetup={requiresSetup}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
