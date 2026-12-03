import { useEffect, useState } from 'react';
import { Clock, ExternalLink, MapPin, MessageCircle, Navigation, Phone, Store, User, X } from 'lucide-react';
import type { ChatMessageItem, UmkmItem } from '../types';
import { formatJarak, toSafeGoogleMapsUrl } from '../types';
import { resolveStorePhoto } from '../utils/storePhotos';
import { ChatRoomPanel } from './ChatRoomPanel';

interface StoreDetailDrawerProps {
  store: UmkmItem | null;
  buyerSessionId: string;
  buyerName: string;
  initialMode?: 'detail' | 'chat';
  onBuyerNameChange: (name: string) => void;
  onBuyerMessageSent?: (msg: ChatMessageItem) => void;
  onClose: () => void;
}

export function StoreDetailDrawer({
  store,
  buyerSessionId,
  buyerName,
  initialMode = 'detail',
  onBuyerNameChange,
  onBuyerMessageSent,
  onClose,
}: StoreDetailDrawerProps) {
  const [imgError, setImgError] = useState(false);
  const [mode, setMode] = useState<'detail' | 'chat'>(initialMode);

  useEffect(() => {
    setMode(initialMode);
    setImgError(false);
  }, [store?.id_umkm, initialMode]);

  useEffect(() => {
    if (!store) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [store]);

  if (!store) return null;

  const photo = resolveStorePhoto(store);
  const mapsHref = toSafeGoogleMapsUrl(store.latitude, store.longitude);
  const roomId = `umkm-${store.id_umkm}-${buyerSessionId}`;

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-end overscroll-contain bg-[#112A1B]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-store-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-xl flex-col overflow-hidden overscroll-contain border-l border-[#CBE2CB] bg-[#F7FAF7] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {mode === 'chat' ? (
          <div className="relative flex h-full flex-col">
            <div className="flex items-center justify-between border-b border-[#D6E8D6] bg-white px-5 py-3">
              <span className="font-display text-base font-bold text-[#112A1B]">
                Chat Langsung Pembeli &amp; Admin Toko
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup panel chat"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[#42604D] hover:bg-[#EFF8EE] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <ChatRoomPanel
                key={roomId}
                roomId={roomId}
                idUmkm={store.id_umkm}
                storeName={store.nama_umkm}
                ownerName={store.pemilik}
                role="pembeli"
                defaultSenderName={buyerName}
                hasStoreAdmin={store.has_store_admin}
                onSenderNameChange={onBuyerNameChange}
                onMessageSent={onBuyerMessageSent}
                onBack={() => setMode('detail')}
              />
            </div>
          </div>
        ) : (
          <div className="flex h-full flex-col overflow-y-auto">
            {/* Top image header */}
            <div className="relative h-64 w-full shrink-0 overflow-hidden bg-[#E3F2E1]">
              {!imgError ? (
                <>
                  <img
                    src={photo.src}
                    alt={photo.alt}
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className={`h-full w-full object-cover ${photo.imageClass}`}
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#112A1B]/85 via-[#112A1B]/40 to-transparent px-6 pt-10 pb-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#9AE66E]">
                      Stok Bahan Tersedia
                    </p>
                    <p className="mt-0.5 text-base font-bold text-white">{photo.caption}</p>
                  </div>
                </>
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#DCEFD8]">
                  <Store className="h-14 w-14 text-[#236B1A]" aria-hidden="true" />
                </div>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup detail toko"
                className="absolute top-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-[#112A1B] shadow-md hover:bg-[#9AE66E] transition-colors cursor-pointer"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            {/* Store Body */}
            <div className="flex flex-1 flex-col p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-2 text-base font-medium text-[#42604D]">
                <span>{store.nama_kategori}</span>
                <span aria-hidden="true">·</span>
                <span>Kecamatan {store.nama_kecamatan}</span>
                <span aria-hidden="true">·</span>
                <span className={store.status_buka ? 'font-bold text-[#236B1A]' : 'font-bold text-[#9E3524]'}>
                  {store.status_buka
                    ? 'Sedang Buka'
                    : (store.aktif_beroperasi ?? true)
                      ? 'Tutup (Di Luar Jam Buka)'
                      : 'Tutup Sementara'}
                </span>
              </div>

              <h2
                id="detail-store-title"
                className="mt-2 font-display text-3xl font-extrabold leading-tight text-[#112A1B]"
              >
                {store.nama_umkm}
              </h2>

              {store.jarak_meter !== null && (
                <div className="mt-4 flex items-center gap-3 rounded-2xl border border-[#CBE2CB] bg-[#ECF6EB] px-5 py-3.5">
                  <Navigation className="h-5 w-5 text-[#236B1A]" aria-hidden="true" />
                  <p className="text-lg font-bold text-[#112A1B] tabular-nums">
                    Jarak dari titik Anda: {formatJarak(store.jarak_meter)}
                  </p>
                </div>
              )}

              <p className="mt-6 text-lg leading-relaxed text-[#25402F]">{store.deskripsi}</p>

              <div className="mt-5 rounded-2xl border border-[#D6E8D6] bg-white px-5 py-4">
                <p className="text-sm font-semibold text-[#42604D]">Bahan yang Tersedia di Toko Ini</p>
                <p className="mt-1 text-base font-bold leading-relaxed text-[#112A1B]">
                  {photo.availableItems.join(' · ')}
                </p>
              </div>

              <dl className="mt-8 space-y-5 border-t border-[#D6E8D6] pt-6 text-base">
                <div className="flex items-start gap-4">
                  <User className="mt-1 h-5 w-5 shrink-0 text-[#236B1A]" aria-hidden="true" />
                  <div>
                    <dt className="text-sm font-medium text-[#42604D]">Pemilik Usaha</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-[#112A1B]">{store.pemilik}</dd>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <Phone className="mt-1 h-5 w-5 shrink-0 text-[#236B1A]" aria-hidden="true" />
                  <div>
                    <dt className="text-sm font-medium text-[#42604D]">Kontak Telepon / Toko</dt>
                    <dd className="mt-0.5 font-mono text-lg font-semibold text-[#112A1B] tabular-nums">
                      +{store.no_wa}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <Clock className="mt-1 h-5 w-5 shrink-0 text-[#236B1A]" aria-hidden="true" />
                  <div>
                    <dt className="text-sm font-medium text-[#42604D]">Jam Operasional</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-[#112A1B]">{store.jam_operasional}</dd>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <MapPin className="mt-1 h-5 w-5 shrink-0 text-[#236B1A]" aria-hidden="true" />
                  <div>
                    <dt className="text-sm font-medium text-[#42604D]">Alamat &amp; Koordinat Spasial</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-[#112A1B]">{store.alamat}</dd>
                    <dd className="mt-1 font-mono text-sm text-[#42604D] tabular-nums">
                      POINT({store.latitude.toFixed(6)}, {store.longitude.toFixed(6)})
                    </dd>
                  </div>
                </div>
              </dl>

              <div className="mt-8 grid grid-cols-1 gap-3 border-t border-[#D6E8D6] pt-6 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setMode('chat')}
                  className="inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-2xl bg-[#236B1A] px-5 py-3 text-base font-bold text-white hover:bg-[#1B5514] transition-colors cursor-pointer"
                >
                  <MessageCircle className="h-5 w-5" aria-hidden="true" />
                  Chat Penjual
                </button>
                <a
                  href={mapsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-2xl border border-[#236B1A] bg-[#9AE66E] px-5 py-3 text-base font-bold text-[#112A1B] hover:bg-[#88DB58] transition-colors"
                >
                  <ExternalLink className="h-5 w-5" aria-hidden="true" />
                  Petunjuk Arah
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
