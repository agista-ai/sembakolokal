import type { AdminUser } from '../types';

interface NavbarProps {
  activeView: 'public' | 'admin';
  adminUser: AdminUser | null;
  onNavigateSection: (sectionId: string) => void;
  onOpenAdmin: () => void;
  onSwitchPublic: () => void;
}

export function Navbar({
  activeView,
  adminUser,
  onNavigateSection,
  onOpenAdmin,
  onSwitchPublic,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#D6E8D6] bg-[#F7FAF7]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-8 px-5 py-4 sm:px-8">
        {/* Zone 1: Single-element brand wordmark */}
        <a
          href="#peta-terdekat"
          onClick={(e) => {
            e.preventDefault();
            onSwitchPublic();
            onNavigateSection('beranda');
          }}
          className="font-display text-2xl font-extrabold tracking-tight text-[#112A1B] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#236B1A]"
        >
          SembakoLokal
        </a>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-base font-medium text-[#355340]">
          <a
            href="#peta-terdekat"
            onClick={(e) => {
              e.preventDefault();
              onSwitchPublic();
              onNavigateSection('peta-terdekat');
            }}
            className="hover:text-[#112A1B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Peta Terdekat
          </a>
          <a
            href="#daftar-toko"
            onClick={(e) => {
              e.preventDefault();
              onSwitchPublic();
              onNavigateSection('daftar-toko');
            }}
            className="hover:text-[#112A1B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Daftar Toko
          </a>
          <a
            href="#kategori-sembako"
            onClick={(e) => {
              e.preventDefault();
              onSwitchPublic();
              onNavigateSection('kategori-sembako');
            }}
            className="hover:text-[#112A1B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Kategori
          </a>
          <a
            href="#info-spasial"
            onClick={(e) => {
              e.preventDefault();
              onSwitchPublic();
              onNavigateSection('info-spasial');
            }}
            className="hover:text-[#112A1B] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Tentang Sistem
          </a>
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center shrink-0">
          {activeView === 'admin' && adminUser ? (
            <button
              type="button"
              onClick={onSwitchPublic}
              className="min-h-[44px] rounded-xl border border-[#236B1A] bg-white px-5 py-2.5 text-base font-semibold text-[#1E5D16] hover:bg-[#ECF6EB] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#236B1A]"
            >
              Lihat Peta Warga
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="min-h-[44px] rounded-xl bg-[#236B1A] px-5 py-2.5 text-base font-semibold text-white hover:bg-[#1B5514] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#236B1A]"
            >
              {adminUser
                ? adminUser.role === 'store_admin'
                  ? 'Panel Admin Toko'
                  : 'Panel Super Admin'
                : 'Masuk Admin / Toko'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
