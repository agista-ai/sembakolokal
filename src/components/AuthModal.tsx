import { useEffect, useState, type FormEvent } from 'react';
import { Lock, ShieldCheck, Store, X } from 'lucide-react';
import { loginAdmin, setupFirstAdmin } from '../api';
import type { AdminUser } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  requiresSetup: boolean;
  onClose: () => void;
  onAuthenticated: (token: string, admin: AdminUser) => void;
}

export function AuthModal({ isOpen, requiresSetup, onClose, onAuthenticated }: AuthModalProps) {
  const [loginHintRole, setLoginHintRole] = useState<'store_admin' | 'super_admin'>('store_admin');
  const [username, setUsername] = useState('');
  const [namaLengkap, setNamaLengkap] = useState('Pengelola UMKM Balunijuk');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (requiresSetup && !username) {
      setUsername('admin');
    }
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [isOpen, requiresSetup]);

  if (!isOpen) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const cleanUsername = username.trim();
      const result = requiresSetup
        ? await setupFirstAdmin({ username: cleanUsername, nama_lengkap: namaLengkap, password })
        : await loginAdmin({ username: cleanUsername, password });
      setPassword('');
      onAuthenticated(result.token, result.admin);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-start justify-center overflow-y-auto overscroll-contain bg-[#112A1B]/50 p-4 backdrop-blur-xs sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="my-auto max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-3xl border border-[#CBE2CB] bg-[#F7FAF7] p-6 shadow-2xl sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#9AE66E] text-[#112A1B]">
              {requiresSetup ? (
                <ShieldCheck className="h-6 w-6" />
              ) : loginHintRole === 'store_admin' ? (
                <Store className="h-6 w-6" />
              ) : (
                <Lock className="h-6 w-6" />
              )}
            </div>
            <div>
              <h2 id="auth-modal-title" className="font-display text-2xl font-extrabold text-[#112A1B]">
                {requiresSetup
                  ? 'Aktivasi Super Admin Pertama'
                  : loginHintRole === 'store_admin'
                    ? 'Masuk Admin Toko (Balas Chat)'
                    : 'Masuk Super Admin'}
              </h2>
              <p className="text-sm text-[#42604D]">
                {requiresSetup
                  ? 'Langkah awal sebelum membuat akun Admin untuk setiap toko sembako'
                  : loginHintRole === 'store_admin'
                    ? 'Masuk dengan akun khusus toko Anda untuk membaca & membalas chat pembeli'
                    : 'Kelola daftar toko Balunijuk serta tetapkan 1 admin untuk setiap toko'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog masuk admin"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#42604D] hover:bg-[#E5F2E3] hover:text-[#112A1B] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {requiresSetup ? (
          <div className="mt-5 rounded-2xl border border-[#CBE2CB] bg-[#EFF8EE] p-4 text-sm leading-relaxed text-[#25402F]">
            <p className="font-bold text-[#1D5416]">Alur Aktivasi Chat Admin Toko:</p>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4">
              <li>Aktifkan akun Super Admin pada formulir di bawah ini.</li>
              <li>Buka tab <strong>Admin per Toko</strong> untuk membuat akun khusus tiap toko (1 toko 1 admin).</li>
              <li>Keluar lalu masuk memakai akun Admin Toko untuk membalas chat pembeli.</li>
            </ol>
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl border border-[#D6E8D6] bg-[#EFF8EE] p-1.5">
            <button
              type="button"
              onClick={() => {
                setLoginHintRole('store_admin');
                setError(null);
                if (username === 'admin') setUsername('');
              }}
              className={`min-h-[42px] rounded-xl px-3 py-2 text-sm font-bold transition-colors cursor-pointer ${
                loginHintRole === 'store_admin'
                  ? 'bg-white text-[#112A1B] shadow-xs'
                  : 'text-[#355340] hover:text-[#112A1B]'
              }`}
            >
              Admin Toko (Penjual)
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginHintRole('super_admin');
                setError(null);
              }}
              className={`min-h-[42px] rounded-xl px-3 py-2 text-sm font-bold transition-colors cursor-pointer ${
                loginHintRole === 'super_admin'
                  ? 'bg-white text-[#112A1B] shadow-xs'
                  : 'text-[#355340] hover:text-[#112A1B]'
              }`}
            >
              Super Admin
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {requiresSetup && (
            <div>
              <label htmlFor="admin-fullname" className="block text-base font-semibold text-[#112A1B]">
                Nama Lengkap Super Admin
              </label>
              <input
                id="admin-fullname"
                type="text"
                required
                value={namaLengkap}
                onChange={(e) => setNamaLengkap(e.target.value)}
                className="mt-2 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-white px-4 text-base text-[#112A1B] focus:border-[#236B1A] focus:outline-none"
                placeholder="Nama lengkap pengelola"
              />
            </div>
          )}

          <div>
            <label htmlFor="admin-username" className="block text-base font-semibold text-[#112A1B]">
              {requiresSetup
                ? 'Username Super Admin'
                : loginHintRole === 'store_admin'
                  ? 'Username Admin Toko'
                  : 'Username Super Admin'}
            </label>
            <input
              id="admin-username"
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="mt-2 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-white px-4 text-base text-[#112A1B] focus:border-[#236B1A] focus:outline-none"
              placeholder={
                requiresSetup
                  ? 'admin'
                  : loginHintRole === 'store_admin'
                    ? 'Contoh: admin_toko_dani_balunijuk'
                    : 'Contoh: admin'
              }
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-base font-semibold text-[#112A1B]">
              {requiresSetup ? 'Buat Kata Sandi (minimal 6 karakter)' : 'Kata Sandi'}
            </label>
            <input
              id="admin-password"
              type="password"
              required
              minLength={6}
              autoComplete={requiresSetup ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-2 min-h-[48px] w-full rounded-xl border border-[#BDD9BC] bg-white px-4 text-base text-[#112A1B] focus:border-[#236B1A] focus:outline-none"
              placeholder="Masukkan kata sandi"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-[#E5B8B0] bg-[#FDF1EF] px-4 py-3 text-base font-medium text-[#8C2D1E]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[50px] w-full rounded-2xl bg-[#236B1A] px-6 py-3 text-lg font-bold text-white hover:bg-[#1B5514] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting
              ? 'Memproses...'
              : requiresSetup
                ? 'Aktifkan & Masuk Super Admin'
                : loginHintRole === 'store_admin'
                  ? 'Masuk ke Inbox Chat Toko'
                  : 'Masuk ke Panel Super Admin'}
          </button>
        </form>
      </div>
    </div>
  );
}
