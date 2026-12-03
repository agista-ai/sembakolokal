import { useState } from 'react';
import { Compass, MapPin, Store } from 'lucide-react';

interface TropicalHeroProps {
  totalStores: number;
  openStores: number;
  totalKecamatan: number;
  totalKategori: number;
  onExploreMap: () => void;
  onUseMyLocation: () => void;
}

export function TropicalHero({
  totalStores,
  openStores,
  totalKecamatan,
  totalKategori,
  onExploreMap,
  onUseMyLocation,
}: TropicalHeroProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <section id="beranda" className="border-b border-[#D6E8D6] bg-gradient-to-b from-[#EFF8EE] to-[#F7FAF7]">
      <div className="mx-auto max-w-[1380px] px-5 py-10 sm:px-8 lg:py-14">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
          {/* Left copy column */}
          <div className="flex flex-col justify-center lg:col-span-7">
            <p className="mb-4 text-base font-semibold tracking-normal text-[#236B1A]">
              Direktori Geospasial Desa Balunijuk · Kec. Merawang
            </p>
            <h1
              className="font-display font-extrabold tracking-tight text-[#112A1B] text-balance"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)', lineHeight: 1.12 }}
            >
              Peta Toko UMKM Sembako Terdekat di Balunijuk
            </h1>
            <p className="mt-5 max-w-[62ch] text-lg leading-relaxed text-[#355340] sm:text-xl">
              Temukan warung kelontong, agen beras, gas LPG, dan kedai kebutuhan pokok warga Desa Balunijuk—dari Dusun I, Dusun II, Dusun III, hingga sekitar Kampus UBB—lengkap dengan jarak tempuh, jam buka, dan kontak WhatsApp.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onExploreMap}
                className="inline-flex min-h-[52px] items-center gap-3 rounded-2xl bg-[#9AE66E] px-7 py-3.5 text-lg font-bold text-[#112A1B] shadow-sm hover:bg-[#88DB58] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#236B1A]"
              >
                <MapPin className="h-5 w-5" aria-hidden="true" />
                Jelajahi Peta Balunijuk
              </button>
              <button
                type="button"
                onClick={onUseMyLocation}
                className="inline-flex min-h-[52px] items-center gap-3 rounded-2xl border border-[#BDD9BC] bg-white px-6 py-3.5 text-lg font-semibold text-[#112A1B] hover:bg-[#ECF6EB] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#236B1A]"
              >
                <Compass className="h-5 w-5 text-[#236B1A]" aria-hidden="true" />
                Deteksi Lokasi Saya
              </button>
            </div>
          </div>

          {/* Right editorial image column */}
          <div className="lg:col-span-5">
            <div className="relative h-full min-h-[280px] overflow-hidden rounded-3xl border border-[#CBE2CB] bg-[#E3F2E1]">
              {!imgError ? (
                <img
                  src="/src/assets/images/hero_tropical_warung_1796304166679.jpg"
                  alt="Ilustrasi toko UMKM sembako di Desa Balunijuk dengan stok beras, minyak goreng, dan sayuran segar"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="h-full w-full object-cover lg:h-full"
                />
              ) : (
                <div className="flex h-full min-h-[280px] flex-col items-center justify-center bg-gradient-to-br from-[#D7F3CA] via-[#EAF7E4] to-[#CBE9BF] p-8 text-center">
                  <Store className="h-14 w-14 text-[#236B1A]" aria-hidden="true" />
                  <p className="mt-4 font-display text-2xl font-bold text-[#112A1B]">
                    Direktori UMKM Sembako Balunijuk
                  </p>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#112A1B]/85 via-[#112A1B]/45 to-transparent p-6 text-white">
                <p className="text-base font-medium text-[#D9F9C6]">
                  Dusun I, II, III &amp; Sekitar Kampus UBB
                </p>
                <p className="mt-1 font-display text-xl font-bold">
                  Akses cepat bahan pokok warga Balunijuk
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width 4-column summary strip below the hero split */}
        <div className="mt-10 grid grid-cols-2 gap-4 border-t border-[#D6E8D6] pt-8 sm:grid-cols-4 sm:gap-6">
          <div>
            <p className="text-base font-medium text-[#42604D]">Total Toko Terdata</p>
            <p className="mt-1 font-display text-3xl font-extrabold text-[#112A1B] tabular-nums sm:text-4xl">
              {totalStores}
            </p>
          </div>
          <div>
            <p className="text-base font-medium text-[#42604D]">Sedang Buka</p>
            <p className="mt-1 font-display text-3xl font-extrabold text-[#236B1A] tabular-nums sm:text-4xl">
              {openStores}
            </p>
          </div>
          <div>
            <p className="text-base font-medium text-[#42604D]">Wilayah Kecamatan</p>
            <p className="mt-1 font-display text-3xl font-extrabold text-[#112A1B] tabular-nums sm:text-4xl">
              {totalKecamatan}
            </p>
          </div>
          <div>
            <p className="text-base font-medium text-[#42604D]">Kategori Usaha</p>
            <p className="mt-1 font-display text-3xl font-extrabold text-[#112A1B] tabular-nums sm:text-4xl">
              {totalKategori}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
