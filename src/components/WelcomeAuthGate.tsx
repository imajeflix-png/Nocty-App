import React, { useState } from 'react';
import {
  ArrowLeft,
  AudioWaveform,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { EMERGENCY_FALLBACK_TRACKS } from '../data/moods';
import { Glass } from '../lib/liquid-glass';
import { triggerHaptic } from '../utils/haptics';
import { PROFILE_VELVET_OPTICS } from './NoctyGlass';

const ORBIT_COVERS = EMERGENCY_FALLBACK_TRACKS.slice(0, 4).map((t) => t.coverUrl);

const GoogleMark: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

export const WelcomeAuthGate: React.FC = () => {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail } = useAuth();

  const [step, setStep] = useState<'welcome' | 'auth'>('welcome');
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [emailMode, setEmailMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isEmailLoading, setIsEmailLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleGoogleContinue = async () => {
    if (isGoogleLoading || isEmailLoading) return;
    triggerHaptic(12);
    setErrorMessage(null);
    setInfoMessage(null);
    setIsGoogleLoading(true);
    const res = await signInWithGoogle();
    if (res.error) {
      setErrorMessage(res.error);
      setIsGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isEmailLoading || isGoogleLoading) return;
    triggerHaptic(12);
    setErrorMessage(null);
    setInfoMessage(null);
    setIsEmailLoading(true);

    try {
      if (emailMode === 'signin') {
        const res = await signInWithEmail(email, password);
        if (res.error) setErrorMessage(res.error);
      } else {
        const res = await signUpWithEmail(email, password, displayName);
        if (res.error) {
          setErrorMessage(res.error);
        } else if (res.needsEmailConfirmation) {
          setInfoMessage(
            'Tautan verifikasi telah dikirim ke emailmu. Cek kotak masuk lalu masuk kembali.'
          );
        }
      }
    } finally {
      setIsEmailLoading(false);
    }
  };

  return (
    <div className="on-artwork fixed inset-0 z-[100] bg-[#060609] text-white overflow-y-auto overflow-x-hidden flex flex-col justify-between pt-[calc(20px+env(safe-area-inset-top))] pb-[calc(24px+env(safe-area-inset-bottom))] px-5">
      {/* Subtle Monochrome Atmospheric Radial Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 24%, rgba(255,255,255,0.12) 0%, rgba(148,163,184,0.06) 35%, rgba(6,6,9,0.98) 72%)',
        }}
      />

      {/* Screen 2 Dimmed Album Collage Backdrop */}
      {step === 'auth' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 grid grid-cols-2 gap-3 p-4 opacity-25 blur-xl scale-105"
        >
          {ORBIT_COVERS.map((url, idx) => (
            <div key={idx} className="rounded-3xl overflow-hidden bg-white/10">
              {url && (
                <img
                  src={url}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
            </div>
          ))}
        </div>
      )}

      {step === 'welcome' ? (
        <div className="relative z-10 w-full max-w-md mx-auto flex-1 flex flex-col justify-between py-2 sm:py-6">
          {/* Top Brand Pill */}
          <div className="flex items-center justify-center">
            <span className="nocty-tier2-glass px-3.5 py-1.5 rounded-full inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-white/90">
              <AudioWaveform className="w-3.5 h-3.5 text-white" strokeWidth={2.2} />
              <span>NOCTY</span>
            </span>
          </div>

          {/* Orbital Visual Ring Hero */}
          <div className="relative mx-auto my-6 w-[280px] h-[280px] sm:w-[310px] sm:h-[310px] flex items-center justify-center">
            {/* Concentric Rings */}
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full border border-white/15 shadow-[0_0_50px_rgba(255,255,255,0.08)]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-8 rounded-full border border-white/20"
            />
            <div
              aria-hidden="true"
              className="absolute inset-16 rounded-full border border-white/10 bg-white/[0.03]"
            />

            {/* Outer Orbit Ring: Squircle Album Covers */}
            <div className="animate-orbit-slow absolute inset-0 pointer-events-none">
              <div className="absolute -top-4 left-1/2 -translate-x-1/2 w-12 h-12 rounded-2xl overflow-hidden border border-white/30 shadow-xl bg-zinc-900">
                {ORBIT_COVERS[0] && (
                  <img
                    src={ORBIT_COVERS[0]}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
              <div className="absolute -bottom-4 left-1/2 -translate-x-1/2 w-12 h-12 rounded-2xl overflow-hidden border border-white/30 shadow-xl bg-zinc-900">
                {ORBIT_COVERS[1] && (
                  <img
                    src={ORBIT_COVERS[1]}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
              <div className="absolute top-1/2 -left-4 -translate-y-1/2 w-11 h-11 rounded-2xl overflow-hidden border border-white/25 shadow-xl bg-zinc-900">
                {ORBIT_COVERS[2] && (
                  <img
                    src={ORBIT_COVERS[2]}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
              <div className="absolute top-1/2 -right-4 -translate-y-1/2 w-11 h-11 rounded-2xl overflow-hidden border border-white/25 shadow-xl bg-zinc-900">
                {ORBIT_COVERS[3] && (
                  <img
                    src={ORBIT_COVERS[3]}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            </div>

            {/* Inner Reverse Orbit Ring: Listener Avatars */}
            <div className="animate-orbit-reverse absolute inset-8 pointer-events-none">
              <div className="absolute -top-3 right-8 w-8 h-8 rounded-full bg-gradient-to-br from-sky-400 to-indigo-600 border-2 border-white/60 flex items-center justify-center text-[10px] font-bold text-white shadow-lg">
                AR
              </div>
              <div className="absolute -bottom-3 left-8 w-8 h-8 rounded-full bg-gradient-to-br from-rose-400 to-fuchsia-600 border-2 border-white/60 flex items-center justify-center text-[10px] font-bold text-white shadow-lg">
                ND
              </div>
            </div>

            {/* Center Nocty Wave Emblem */}
            <div className="relative z-10 w-20 h-20 rounded-[26px] nocty-tier2-glass flex items-center justify-center shadow-[0_14px_38px_rgba(0,0,0,0.6)]">
              <AudioWaveform className="w-9 h-9 text-white" strokeWidth={2} />
            </div>
          </div>

          {/* Headline, Subtitle & Full-Width Glass Pill CTA */}
          <div className="space-y-6 text-center">
            <div className="space-y-2.5">
              <h1 className="font-display text-[28px] sm:text-[32px] font-bold tracking-tight leading-[1.15] text-white">
                Alunan Malammu Dimulai di Sini
              </h1>
              <p className="text-sm text-white/70 leading-relaxed max-w-sm mx-auto">
                Masuk untuk terhubung dengan teman di Nocty Twin, kustomisasi kartu profil kaca, dan sinkronkan Recap musikmu.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(14);
                setStep('auth');
              }}
              className="w-full min-h-[52px] rounded-full nocty-tier2-glass bg-white/14 hover:bg-white/22 border border-white/30 text-[15px] font-semibold text-white inline-flex items-center justify-center gap-2 shadow-[0_14px_36px_rgba(0,0,0,0.48)] active:scale-[0.98] transition-all cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-white/90" />
              <span>Mulai Sekarang</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="relative z-10 w-full max-w-md mx-auto flex-1 flex flex-col justify-between py-2 sm:py-6">
          {/* Top Back Action */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setStep('welcome');
                setErrorMessage(null);
                setInfoMessage(null);
              }}
              aria-label="Kembali"
              className="nocty-tier2-glass w-11 h-11 rounded-full flex items-center justify-center text-white active:scale-95 transition-transform cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <span className="nocty-tier2-glass px-3.5 py-1.5 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold text-white/90">
              <AudioWaveform className="w-3.5 h-3.5" />
              <span>Akun Nocty</span>
            </span>
            <div className="w-11" aria-hidden="true" />
          </div>

          {/* Screen 2: Frosted Liquid Glass Bottom Auth Sheet */}
          <div className="mt-auto pt-8">
            <Glass
              optics={PROFILE_VELVET_OPTICS}
              radius={32}
              style={{
                display: 'block',
                width: '100%',
                backgroundColor: 'rgba(255, 255, 255, 0.08)',
              }}
              className="rounded-[32px] p-5 sm:p-6 shadow-[0_24px_64px_rgba(0,0,0,0.65)] space-y-5"
            >
              <div className="space-y-1.5 text-center">
                <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                  Masuk ke Nocty
                </h2>
                <p className="text-xs sm:text-[13px] text-white/70 leading-relaxed">
                  Satu akun untuk ruang dengar Nocty Twin, profil kaca dinamis, dan riwayat lagu.
                </p>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-2xl bg-rose-500/20 border border-rose-400/40 px-3.5 py-2.5 text-xs text-rose-100 leading-relaxed"
                >
                  {errorMessage}
                </div>
              )}

              {infoMessage && (
                <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400/40 px-3.5 py-2.5 text-xs text-emerald-100 leading-relaxed flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-300" />
                  <span>{infoMessage}</span>
                </div>
              )}

              <div className="space-y-3">
                {/* Primary Google CTA */}
                <button
                  type="button"
                  disabled={isGoogleLoading || isEmailLoading}
                  onClick={handleGoogleContinue}
                  className="w-full min-h-[50px] px-5 rounded-full bg-white text-[#0B0B0D] hover:bg-white/92 text-sm font-semibold inline-flex items-center justify-center gap-2.5 shadow-[0_10px_28px_rgba(255,255,255,0.2)] disabled:opacity-60 active:scale-[0.98] transition-all cursor-pointer"
                >
                  {isGoogleLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#0B0B0D]" />
                  ) : (
                    <GoogleMark />
                  )}
                  <span>Lanjutkan dengan Google</span>
                </button>

                {/* Secondary Email Toggle Pill */}
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setShowEmailForm((prev) => !prev);
                    setErrorMessage(null);
                  }}
                  className="w-full min-h-[48px] px-5 rounded-full nocty-tier2-glass hover:bg-white/[0.15] text-sm font-semibold text-white inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Mail className="w-4 h-4 text-white/85" />
                  <span>Masuk atau Daftar dengan Email</span>
                </button>
              </div>

              {/* Expandable Email + Password Form (NO OTP) */}
              {showEmailForm && (
                <form
                  onSubmit={handleEmailSubmit}
                  className="pt-3 border-t border-white/15 space-y-3.5"
                >
                  {/* Mode Switcher */}
                  <div
                    role="tablist"
                    aria-label="Mode autentikasi email"
                    className="grid grid-cols-2 p-1 rounded-full bg-black/35 border border-white/15"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={emailMode === 'signin'}
                      onClick={() => {
                        setEmailMode('signin');
                        setErrorMessage(null);
                      }}
                      className={`min-h-[36px] rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                        emailMode === 'signin'
                          ? 'bg-white text-[#0B0B0D]'
                          : 'text-white/70 hover:text-white'
                      }`}
                    >
                      Masuk
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={emailMode === 'signup'}
                      onClick={() => {
                        setEmailMode('signup');
                        setErrorMessage(null);
                      }}
                      className={`min-h-[36px] rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                        emailMode === 'signup'
                          ? 'bg-white text-[#0B0B0D]'
                          : 'text-white/70 hover:text-white'
                      }`}
                    >
                      Daftar Baru
                    </button>
                  </div>

                  {emailMode === 'signup' && (
                    <div className="space-y-1">
                      <label htmlFor="auth-display-name" className="text-[11px] font-semibold text-white/70 block">
                        Nama Tampilan
                      </label>
                      <input
                        id="auth-display-name"
                        type="text"
                        maxLength={32}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Nama panggilanmu"
                        className="w-full h-11 px-3.5 rounded-2xl bg-black/35 border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-white/45"
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <label htmlFor="auth-email-input" className="text-[11px] font-semibold text-white/70 block">
                      Email
                    </label>
                    <input
                      id="auth-email-input"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="kamu@email.com"
                      className="w-full h-11 px-3.5 rounded-2xl bg-black/35 border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-white/45"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="auth-password-input" className="text-[11px] font-semibold text-white/70 block">
                      Kata Sandi
                    </label>
                    <div className="relative">
                      <input
                        id="auth-password-input"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete={emailMode === 'signup' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        className="w-full h-11 pl-3.5 pr-11 rounded-2xl bg-black/35 border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-white/45"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-white/60 hover:text-white cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isEmailLoading}
                    className="w-full min-h-[46px] rounded-full bg-white text-[#0B0B0D] hover:bg-white/92 text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    {isEmailLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{emailMode === 'signin' ? 'Masuk Sekarang' : 'Buat Akun Nocty'}</span>
                  </button>
                </form>
              )}
            </Glass>
          </div>
        </div>
      )}
    </div>
  );
};
