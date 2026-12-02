import React, { useEffect, useState } from 'react';
import { Disc3, Film, Loader2, Sparkles, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import type { ProfileBgType } from '../lib/supabase';
import { Glass } from '../lib/liquid-glass';
import { triggerHaptic } from '../utils/haptics';
import { PROFILE_VELVET_OPTICS } from './NoctyGlass';

const INITIAL_BG_OPTIONS: Array<{
  id: ProfileBgType;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'gradient', label: 'Gradasi Malam', desc: 'Mesh iridescent dinamis', icon: Sparkles },
  { id: 'cover', label: 'Cover Lagu', desc: 'Sampul lagu aktif', icon: Disc3 },
  { id: 'mv', label: 'MV Artis', desc: 'Nuansa video musik', icon: Film },
];

export const FirstTimeProfileSetupModal: React.FC = () => {
  const { profile, needsProfileSetup, dismissProfileSetup, updateSupabaseProfile } = useAuth();
  const { pushToast } = usePlayer();

  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [bgType, setBgType] = useState<ProfileBgType>(profile?.bg_type || 'gradient');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (profile && needsProfileSetup) {
      setDisplayName(profile.display_name || '');
      setUsername(profile.username || '');
      setBgType(profile.bg_type || 'gradient');
      setErrorMsg(null);
    }
  }, [needsProfileSetup, profile]);

  if (!needsProfileSetup || !profile) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    triggerHaptic(12);
    setErrorMsg(null);
    setIsSaving(true);

    try {
      const res = await updateSupabaseProfile({
        display_name: displayName,
        username,
        bg_type: bgType,
      });
      if (res.error) {
        setErrorMsg(res.error);
        return;
      }
      pushToast('Profil Nocty siap digunakan!', 'success');
      dismissProfileSetup();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lengkapi Profil Nocty"
      className="on-artwork fixed inset-0 z-[92] bg-black/70 backdrop-blur-md flex items-end sm:items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-md">
        <Glass
          optics={PROFILE_VELVET_OPTICS}
          radius={30}
          style={{
            display: 'block',
            width: '100%',
            backgroundColor: 'rgba(255, 255, 255, 0.08)',
          }}
          className="rounded-[30px] p-5 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.65)]"
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-white/60">
                  Selamat Datang di Nocty
                </p>
                <h2 className="font-display text-xl font-bold text-white mt-0.5">
                  Atur Identitas &amp; Kartu Kaca
                </h2>
              </div>
              <button
                type="button"
                onClick={dismissProfileSetup}
                aria-label="Nanti saja"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-2xl bg-rose-500/20 border border-rose-400/40 px-3.5 py-2.5 text-xs text-rose-100"
              >
                {errorMsg}
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="setup-display-name" className="text-xs font-semibold text-white/75 block">
                Nama Tampilan
              </label>
              <input
                id="setup-display-name"
                type="text"
                required
                maxLength={32}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-2xl bg-black/35 border border-white/15 text-sm text-white focus:outline-none focus:border-white/45"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="setup-username" className="text-xs font-semibold text-white/75 block">
                Username Unik (@)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-white/55 font-semibold">
                  @
                </span>
                <input
                  id="setup-username"
                  type="text"
                  required
                  maxLength={28}
                  value={username}
                  onChange={(e) =>
                    setUsername(e.target.value.replace(/^@+/, '').toLowerCase())
                  }
                  placeholder="nama_unik"
                  className="w-full h-11 pl-8 pr-3.5 rounded-2xl bg-black/35 border border-white/15 text-sm text-white focus:outline-none focus:border-white/45"
                />
              </div>
              <p className="text-[11px] text-white/55">
                Gunakan 3–28 huruf kecil, angka, titik, atau garis bawah.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-white/75">Latar Belakang Profil Awal</p>
              <div className="grid grid-cols-3 gap-2">
                {INITIAL_BG_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = bgType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBgType(opt.id)}
                      className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-white text-[#0B0B0D] border-white shadow-md'
                          : 'bg-white/[0.06] border-white/15 text-white hover:bg-white/[0.12]'
                      }`}
                    >
                      <Icon className="w-4 h-4 mb-1.5" />
                      <p className="text-[11.5px] font-semibold leading-tight">{opt.label}</p>
                      <p
                        className={`text-[10px] leading-tight mt-0.5 ${
                          active ? 'text-[#0B0B0D]/70' : 'text-white/55'
                        }`}
                      >
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={dismissProfileSetup}
                className="flex-1 min-h-[44px] rounded-full bg-white/10 hover:bg-white/18 text-xs font-semibold text-white cursor-pointer"
              >
                Nanti Saja
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="flex-1 min-h-[44px] rounded-full bg-white text-[#0B0B0D] hover:bg-white/92 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Simpan Profil</span>
              </button>
            </div>
          </form>
        </Glass>
      </div>
    </div>
  );
};
