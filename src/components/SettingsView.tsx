import React, { useEffect, useState } from 'react';
import {
  AudioLines,
  AudioWaveform,
  Bell,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Film,
  HeartHandshake,
  Image as ImageIcon,
  Info,
  ListMusic,
  Monitor,
  Moon,
  Palette,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Vibrate,
  Wifi,
  X,
} from 'lucide-react';
import { useNetworkMode } from '../context/NetworkModeContext';
import { usePlayer } from '../context/PlayerContext';
import { BrowserPermissionState, useSettings } from '../context/SettingsContext';
import { IosLiquidGlassSwitch } from './IosLiquidGlassSwitch';

type SquircleTone = 'blue' | 'purple' | 'green' | 'orange' | 'rose' | 'teal' | 'slate';

const SQUIRCLE_TONE_CLASSES: Record<SquircleTone, string> = {
  blue: 'bg-white/[0.06] border-white/[0.10] text-white/85',
  purple: 'bg-white/[0.06] border-white/[0.10] text-white/85',
  green: 'bg-white/[0.06] border-white/[0.10] text-white/85',
  orange: 'bg-white/[0.06] border-white/[0.10] text-white/85',
  rose: 'bg-white/[0.06] border-white/[0.10] text-white/85',
  teal: 'bg-white/[0.06] border-white/[0.10] text-white/85',
  slate: 'bg-white/[0.06] border-white/[0.10] text-white/85',
};

const IosSquircleIcon: React.FC<{ tone: SquircleTone; children: React.ReactNode }> = ({
  tone,
  children,
}) => (
  <span
    className={`w-8 h-8 rounded-[10px] border flex items-center justify-center shrink-0 backdrop-blur-md ${SQUIRCLE_TONE_CLASSES[tone]}`}
  >
    {children}
  </span>
);

const PermissionGlassBadge: React.FC<{ state: BrowserPermissionState | 'active' }> = ({ state }) => {
  const isGranted = state === 'granted' || state === 'active';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border backdrop-blur-md whitespace-nowrap ${
        isGranted
          ? 'bg-emerald-500/15 dark:bg-emerald-400/20 border-emerald-500/35 dark:border-emerald-300/40 text-emerald-700 dark:text-emerald-200'
          : 'bg-amber-500/15 dark:bg-amber-400/20 border-amber-500/35 dark:border-amber-300/40 text-amber-700 dark:text-amber-200'
      }`}
    >
      {isGranted ? 'Diizinkan' : 'Perlu Izin Sistem'}
    </span>
  );
};

export const SettingsView: React.FC = () => {
  const {
    settings,
    permissions,
    formattedCacheSize,
    cacheSizeBytes,
    isClearingCache,
    syncBrowserPermissions,
    refreshCacheEstimate,
    toggleMediaNotifications,
    toggleBackgroundPlayback,
    toggleGalleryStorage,
    toggleCameraScanner,
    toggleHapticFeedback,
    toggleAdaptiveNetwork,
    toggleDynamicIsland,
    toggleTwinNotifications,
    toggleSlipAutoVibe,
    openSystemSettings,
    openOverlayPermissionSettings,
    clearAppCache,
  } = useSettings();

  const { mode: networkMode, acceptNormalMode } = useNetworkMode();
  const {
    setActiveView,
    isAutoplayEnabled,
    toggleAutoplay,
    isAmbientVideoEnabled,
    toggleAmbientVideo,
    isInstallable,
    promptInstallApp,
    themeMode,
    setThemeMode,
    isDynamicThemeSync,
    toggleDynamicThemeSync,
    pushToast,
  } = usePlayer();

  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);

  // Sync browser permissions & cache footprint automatically every time Settings is opened
  useEffect(() => {
    syncBrowserPermissions();
    refreshCacheEstimate();
  }, [syncBrowserPermissions, refreshCacheEstimate]);

  const handleOpenSystemSettings = async () => {
    const result = await openSystemSettings();
    if (result === 'web-fallback') {
      pushToast(
        'Ketuk ikon gembok/setelan di bilah alamat browser untuk mengizinkan akses.',
        'info'
      );
    }
  };

  const handleOpenOverlaySettings = async () => {
    const result = await openOverlayPermissionSettings();
    if (result === 'web-fallback') {
      pushToast('Izin Overlay mengambang tersedia di aplikasi Android Nocty.', 'info');
    }
  };

  const handleToggleNotif = async () => {
    const res = await toggleMediaNotifications();
    if (res.permission === 'granted') {
      pushToast('Notifikasi & Kontrol Layar Kunci diaktifkan', 'success');
    } else if (res.permission === 'denied') {
      if (!permissions.isNativeAndroid) {
        pushToast('Izin notifikasi ditolak — ketuk "Buka Pengaturan Sistem" di kartu ini.', 'info');
      } else {
        pushToast('Arahkan ke Pengaturan Aplikasi Android untuk mengaktifkan notifikasi.', 'info');
      }
    } else if (res.permission === 'unsupported' && !permissions.isNativeAndroid) {
      pushToast('Notifikasi web tidak didukung di peramban ini.', 'info');
    }
  };

  const handleToggleBackground = async () => {
    const next = !settings.backgroundPlaybackEnabled;
    await toggleBackgroundPlayback();
    pushToast(
      next
        ? 'Pemutaran Latar Belakang & Audio Bebas Batas Baterai aktif'
        : 'Pemutaran latar belakang dinonaktifkan',
      next ? 'success' : 'info'
    );
  };

  const handleToggleGallery = async () => {
    const next = !settings.galleryStorageEnabled;
    await toggleGalleryStorage();
    if (next) {
      pushToast('Izin Galeri & Penyimpanan diperbarui', 'success');
    }
  };

  const handleToggleCamera = async () => {
    const res = await toggleCameraScanner();
    if (res.permission === 'granted') {
      pushToast('Izin Kamera & Pemindai diaktifkan', 'success');
    } else if (res.permission === 'denied') {
      pushToast(
        permissions.isNativeAndroid
          ? 'Arahkan ke Pengaturan Aplikasi Android untuk mengizinkan kamera.'
          : 'Izin kamera ditolak — ketuk "Buka Pengaturan Sistem" untuk mengaktifkan.',
        'info'
      );
    } else if (res.permission === 'unsupported' && !permissions.isNativeAndroid) {
      pushToast('Akses kamera tidak tersedia pada perangkat/peramban ini.', 'info');
    }
  };

  const handleToggleAdaptive = () => {
    const next = !settings.adaptiveNetworkEnabled;
    toggleAdaptiveNetwork();
    if (!next && networkMode === 'lite') {
      acceptNormalMode();
    }
    pushToast(
      next
        ? 'Adaptive Smart Network Mode aktif'
        : 'Adaptive Smart Network Mode dimatikan (Mode Normal)',
      'info'
    );
  };

  const handleClearCache = async () => {
    const clearedBytes = await clearAppCache();
    pushToast(
      clearedBytes > 0
        ? `Cache dibersihkan (${formattedCacheSize} dibebaskan)`
        : 'Cache sementara sudah bersih',
      'success'
    );
  };

  const handleInstallPwa = async () => {
    if (isInstallable) {
      await promptInstallApp();
      return;
    }
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandalone) {
      pushToast('Nocty sudah terpasang di layar utama perangkatmu', 'success');
    } else {
      pushToast('Buka menu Bagikan (Safari) atau Menu ⋮ (Chrome) lalu pilih "Tambah ke Layar Utama"', 'info');
    }
  };

  const handleSelectTheme = (mode: 'dark' | 'light' | 'system') => {
    setThemeMode(mode);
  };

  return (
    <div className="relative max-w-3xl mx-auto pb-44 lg:pb-12 space-y-7">
      {/* iOS Settings Header */}
      <div className="relative z-10 flex items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setActiveView('home')}
            aria-label="Kembali ke Beranda"
            className="min-w-[40px] min-h-[40px] rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] flex items-center justify-center text-white/85 hover:text-white transition-colors shrink-0"
          >
            <ChevronLeft className="w-5 h-5" strokeWidth={2} />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Pengaturan
            </h1>
            <p className="text-xs sm:text-sm text-white/55 truncate">
              Izin sistem, pemutar cerdas, dan preferensi Nocty
            </p>
          </div>
        </div>
      </div>

      {/* A. IZIN SISTEM & AKSESIBILITAS */}
      <section className="relative z-10">
        <h2 className="px-2 mb-2.5 text-xs font-semibold uppercase tracking-wider text-white/50">
          Izin Sistem &amp; Aksesibilitas
        </h2>
        <div className="space-y-2.5">
          {/* 1. Notifikasi & Kontrol Media */}
          <div className="ios-liquid-glass rounded-2xl px-4 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <IosSquircleIcon tone="blue">
                  <Bell className="w-4 h-4" strokeWidth={2} />
                </IosSquircleIcon>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-white">
                      Notifikasi &amp; Kontrol Layar Kunci
                    </p>
                    <PermissionGlassBadge state={permissions.notifications} />
                  </div>
                  <p className="text-xs text-white/55 mt-0.5 leading-relaxed">
                    Tampilkan kontrol lagu, sampul album &amp; judul di panel notifikasi serta layar kunci HP.
                  </p>
                </div>
              </div>
              <IosLiquidGlassSwitch
                checked={settings.mediaNotificationsEnabled && permissions.notifications === 'granted'}
                onToggle={handleToggleNotif}
                label="Notifikasi & Kontrol Layar Kunci"
              />
            </div>

            {permissions.notifications === 'denied' && (
              <div className="pl-[46px] flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenSystemSettings}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.10] hover:bg-white/[0.16] border border-white/[0.15] text-[11px] font-medium text-white transition-colors"
                >
                  <ExternalLink className="w-3 h-3" strokeWidth={2} />
                  <span>Buka Pengaturan Sistem</span>
                </button>
              </div>
            )}
          </div>

          {/* 2. Pemutaran Latar Belakang & Layar Kunci */}
          <div className="ios-liquid-glass rounded-2xl px-4 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <IosSquircleIcon tone="purple">
                  <Smartphone className="w-4 h-4" strokeWidth={2} />
                </IosSquircleIcon>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-white">
                      Pemutaran Latar Belakang &amp; Layar Kunci
                    </p>
                    <PermissionGlassBadge
                      state={
                        permissions.isNativeAndroid
                          ? permissions.batteryOptimization === 'granted'
                            ? 'granted'
                            : settings.backgroundPlaybackEnabled
                              ? 'active'
                              : 'prompt'
                          : settings.backgroundPlaybackEnabled
                            ? 'active'
                            : 'prompt'
                      }
                    />
                  </div>
                  <p className="text-xs text-white/55 mt-0.5 leading-relaxed">
                    {permissions.isNativeAndroid
                      ? 'Jaga audio latar belakang tetap aktif saat layar mati & abaikan optimasi baterai Android.'
                      : 'Jaga audio tetap berjalan saat layar mati via WakeLock & MediaSession API.'}
                  </p>
                </div>
              </div>
              <IosLiquidGlassSwitch
                checked={settings.backgroundPlaybackEnabled}
                onToggle={handleToggleBackground}
                label="Pemutaran Latar Belakang & Layar Kunci"
              />
            </div>

            {permissions.isNativeAndroid &&
              settings.backgroundPlaybackEnabled &&
              permissions.batteryOptimization !== 'granted' && (
                <div className="pl-[46px] flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleBackground}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.10] hover:bg-white/[0.16] border border-white/[0.15] text-[11px] font-medium text-white transition-colors"
                  >
                    <ExternalLink className="w-3 h-3" strokeWidth={2} />
                    <span>Abaikan Optimasi Baterai</span>
                  </button>
                </div>
              )}
          </div>

          {/* 3. Izin Galeri & Penyimpanan */}
          <div className="ios-liquid-glass rounded-2xl px-4 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <IosSquircleIcon tone="green">
                  <ImageIcon className="w-4 h-4" strokeWidth={2} />
                </IosSquircleIcon>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-white">
                      Izin Galeri &amp; Penyimpanan
                    </p>
                    <PermissionGlassBadge
                      state={
                        permissions.isNativeAndroid
                          ? permissions.storage === 'denied'
                            ? 'denied'
                            : settings.galleryStorageEnabled || permissions.storage === 'granted'
                              ? 'granted'
                              : 'prompt'
                          : settings.galleryStorageEnabled || permissions.storagePersisted
                            ? 'granted'
                            : 'prompt'
                      }
                    />
                  </div>
                  <p className="text-xs text-white/55 mt-0.5 leading-relaxed">
                    Akses musik lokal, simpan hasil cetak 9:16 (Slip Nocty &amp; Weekly Aura), dan pilih sampul kustom.
                  </p>
                </div>
              </div>
              <IosLiquidGlassSwitch
                checked={
                  permissions.isNativeAndroid
                    ? settings.galleryStorageEnabled && permissions.storage !== 'denied'
                    : settings.galleryStorageEnabled
                }
                onToggle={handleToggleGallery}
                label="Izin Galeri & Penyimpanan"
              />
            </div>

            {permissions.isNativeAndroid && permissions.storage === 'denied' && (
              <div className="pl-[46px] flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenSystemSettings}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.10] hover:bg-white/[0.16] border border-white/[0.15] text-[11px] font-medium text-white transition-colors"
                >
                  <ExternalLink className="w-3 h-3" strokeWidth={2} />
                  <span>Buka Pengaturan Sistem</span>
                </button>
              </div>
            )}
          </div>

          {/* 4. Izin Kamera & Pemindai */}
          <div className="ios-liquid-glass rounded-2xl px-4 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <IosSquircleIcon tone="orange">
                  <Camera className="w-4 h-4" strokeWidth={2} />
                </IosSquircleIcon>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-white">
                      Izin Kamera &amp; Pemindai
                    </p>
                    <PermissionGlassBadge state={permissions.camera} />
                  </div>
                  <p className="text-xs text-white/55 mt-0.5 leading-relaxed">
                    Untuk memindai barcode batang Slip Nocty teman secara langsung.
                  </p>
                </div>
              </div>
              <IosLiquidGlassSwitch
                checked={settings.cameraScannerEnabled && permissions.camera === 'granted'}
                onToggle={handleToggleCamera}
                label="Izin Kamera & Pemindai"
              />
            </div>

            {permissions.camera === 'denied' && (
              <div className="pl-[46px] flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenSystemSettings}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.10] hover:bg-white/[0.16] border border-white/[0.15] text-[11px] font-medium text-white transition-colors"
                >
                  <ExternalLink className="w-3 h-3" strokeWidth={2} />
                  <span>Buka Pengaturan Sistem</span>
                </button>
              </div>
            )}
          </div>

          {/* 5. Haptic Feedback */}
          <div className="ios-liquid-glass flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <IosSquircleIcon tone="teal">
                <Vibrate className="w-4 h-4" strokeWidth={2} />
              </IosSquircleIcon>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">
                  Haptic Feedback
                </p>
                <p className="text-xs text-white/55 mt-0.5 leading-relaxed">
                  Aktifkan getaran mikro saat interaksi UI
                </p>
              </div>
            </div>
            <IosLiquidGlassSwitch
              checked={settings.hapticFeedbackEnabled}
              onToggle={toggleHapticFeedback}
              disableAutoHaptic={true}
              label="Haptic Feedback"
            />
          </div>
        </div>
      </section>

      {/* B. PEMUTAR & JARINGAN PINTAR */}
      <section className="relative z-10">
        <h2 className="px-2 mb-2.5 text-xs font-semibold uppercase tracking-wider text-white/50">
          Pemutar &amp; Jaringan Pintar
        </h2>
        <div className="space-y-2.5">
          {/* Adaptive Smart Network Mode */}
          <div className="ios-liquid-glass flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <IosSquircleIcon tone="teal">
                <Wifi className="w-4 h-4" strokeWidth={2} />
              </IosSquircleIcon>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">
                  Adaptive Smart Network Mode
                </p>
                <p className="text-xs text-white/55 mt-0.5 leading-relaxed">
                  Deteksi sinyal lemah &amp; tawarkan Mode Ringan hemat kuota tanpa sembunyikan Dynamic Island.
                </p>
              </div>
            </div>
            <IosLiquidGlassSwitch
              checked={settings.adaptiveNetworkEnabled}
              onToggle={handleToggleAdaptive}
              label="Adaptive Smart Network Mode"
            />
          </div>

          {/* Auto-Play Lagu Berikutnya */}
          <div className="ios-liquid-glass flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <IosSquircleIcon tone="green">
                <ListMusic className="w-4 h-4" strokeWidth={2} />
              </IosSquircleIcon>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">
                  Auto-Play Lagu Berikutnya
                </p>
                <p className="text-xs text-white/55 mt-0.5 leading-relaxed">
                  Lanjut memutar rekomendasi atau antrean otomatis ketika lagu berakhir.
                </p>
              </div>
            </div>
            <IosLiquidGlassSwitch
              checked={isAutoplayEnabled}
              onToggle={toggleAutoplay}
              label="Auto-Play Lagu Berikutnya"
            />
          </div>

          {/* Mode Video / MV Background */}
          <div className="ios-liquid-glass flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <IosSquircleIcon tone="purple">
                <Film className="w-4 h-4" strokeWidth={2} />
              </IosSquircleIcon>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">
                  Mode Video / MV Background
                </p>
                <p className="text-xs text-white/55 mt-0.5 leading-relaxed">
                  Putar Official Music Video secara diam-diam di latar belakang pemutar (nonaktif saat hemat kuota).
                </p>
              </div>
            </div>
            <IosLiquidGlassSwitch
              checked={isAmbientVideoEnabled}
              onToggle={toggleAmbientVideo}
              label="Mode Video / MV Background"
            />
          </div>

          {/* Dynamic Island Pill & Overlay */}
          <div className="ios-liquid-glass rounded-2xl px-4 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <IosSquircleIcon tone="purple">
                  <AudioLines className="w-4 h-4" strokeWidth={2} />
                </IosSquircleIcon>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-white">Dynamic Island Pill</p>
                    {permissions.isNativeAndroid && (
                      <PermissionGlassBadge state={permissions.overlay} />
                    )}
                  </div>
                  <p className="text-xs text-white/55 mt-0.5 leading-relaxed">
                    Tampilkan kapsul interaktif Dynamic Island di bagian atas layar &amp; overlay Android.
                  </p>
                </div>
              </div>
              <IosLiquidGlassSwitch
                checked={settings.dynamicIslandEnabled}
                onToggle={toggleDynamicIsland}
                label="Dynamic Island Pill"
              />
            </div>

            {permissions.isNativeAndroid && permissions.overlay !== 'granted' && settings.dynamicIslandEnabled && (
              <div className="pl-[46px] flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenOverlaySettings}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.10] hover:bg-white/[0.16] border border-white/[0.15] text-[11px] font-medium text-white transition-colors"
                >
                  <ExternalLink className="w-3 h-3" strokeWidth={2} />
                  <span>Buka Pengaturan Overlay Sistem</span>
                </button>
              </div>
            )}
          </div>

          {/* Tema Tampilan: Gelap Kaca / Terang Kaca / Otomatis */}
          <div className="ios-liquid-glass rounded-2xl px-4 py-3.5 space-y-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <IosSquircleIcon tone="blue">
                {themeMode === 'system' ? (
                  <Monitor className="w-4 h-4" strokeWidth={2} />
                ) : themeMode === 'light' ? (
                  <Sun className="w-4 h-4" strokeWidth={2} />
                ) : (
                  <Moon className="w-4 h-4" strokeWidth={2} />
                )}
              </IosSquircleIcon>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">Tema Tampilan</p>
                <p className="text-xs text-white/55 mt-0.5 leading-relaxed">
                  Pilih tampilan Gelap Kaca nocturnal atau Terang Kaca bertekstur untuk siang hari.
                </p>
              </div>
            </div>

            <div
              role="radiogroup"
              aria-label="Pilihan tema tampilan"
              className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-black/25 dark:bg-black/30 border border-white/[0.08]"
            >
              {(
                [
                  { id: 'dark', label: 'Gelap Kaca', icon: Moon },
                  { id: 'light', label: 'Terang Kaca', icon: Sun },
                  { id: 'system', label: 'Otomatis', icon: Monitor },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => handleSelectTheme(opt.id)}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold ios-spring-transform active:scale-[0.97] whitespace-nowrap ${
                      active
                        ? 'bg-white text-[#0B0B0D] shadow-sm'
                        : 'text-white/70 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sinkron Warna Album */}
          <div className="ios-liquid-glass flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <IosSquircleIcon tone="rose">
                <Palette className="w-4 h-4" strokeWidth={2} />
              </IosSquircleIcon>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">Sinkron Warna Album</p>
                <p className="text-xs text-white/55 mt-0.5">
                  Sesuaikan pendaran ambient &amp; aksen dengan sampul lagu aktif.
                </p>
              </div>
            </div>
            <IosLiquidGlassSwitch
              checked={isDynamicThemeSync}
              onToggle={toggleDynamicThemeSync}
              label="Sinkron Warna Album"
            />
          </div>
        </div>
      </section>

      {/* C. SOSIAL & STUDIO */}
      <section className="relative z-10">
        <h2 className="px-2 mb-2.5 text-xs font-semibold uppercase tracking-wider text-white/50">
          Sosial &amp; Studio
        </h2>
        <div className="space-y-2.5">
          {/* Notifikasi Nocty Twin & Tap Heart */}
          <div className="ios-liquid-glass flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <IosSquircleIcon tone="rose">
                <HeartHandshake className="w-4 h-4" strokeWidth={2} />
              </IosSquircleIcon>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">
                  Notifikasi Nocty Twin &amp; Tap Heart
                </p>
                <p className="text-xs text-white/55 mt-0.5 leading-relaxed">
                  Terima getaran &amp; notifikasi saat teman mengajak dengar bareng atau kirim detak jantung.
                </p>
              </div>
            </div>
            <IosLiquidGlassSwitch
              checked={settings.twinNotificationsEnabled}
              onToggle={toggleTwinNotifications}
              label="Notifikasi Nocty Twin & Tap Heart"
            />
          </div>

          {/* Auto-Vibe Slip Nocty */}
          <div className="ios-liquid-glass flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <IosSquircleIcon tone="purple">
                <Sparkles className="w-4 h-4" strokeWidth={2} />
              </IosSquircleIcon>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">Auto-Vibe Slip Nocty</p>
                <p className="text-xs text-white/55 mt-0.5 leading-relaxed">
                  Otomatis pilihkan template Slip Nocty sesuai genre dan mood lagu yang diputar.
                </p>
              </div>
            </div>
            <IosLiquidGlassSwitch
              checked={settings.slipAutoVibeEnabled}
              onToggle={toggleSlipAutoVibe}
              label="Auto-Vibe Slip Nocty"
            />
          </div>
        </div>
      </section>

      {/* D. PENYIMPANAN & INFO APLIKASI */}
      <section className="relative z-10">
        <h2 className="px-2 mb-2.5 text-xs font-semibold uppercase tracking-wider text-white/50">
          Penyimpanan &amp; Info Aplikasi
        </h2>
        <div className="space-y-2.5">
          {/* Bersihkan Cache Audio & Gambar */}
          <button
            type="button"
            disabled={isClearingCache}
            onClick={handleClearCache}
            className="ios-liquid-glass w-full flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left disabled:opacity-50 transition-transform active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <IosSquircleIcon tone="orange">
                <Trash2 className="w-4 h-4" strokeWidth={2} />
              </IosSquircleIcon>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">
                  Bersihkan Cache Audio &amp; Gambar
                </p>
                <p className="text-xs text-white/55 mt-0.5">
                  Hapus cache pencarian, lirik &amp; stream sementara (playlist &amp; MP3 aman).
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono-tabular px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-white/10 border border-white/[0.14] text-white/85">
                {cacheSizeBytes > 0 ? formattedCacheSize : '0 KB'}
              </span>
              <ChevronRight className="w-4 h-4 text-white/45" />
            </div>
          </button>

          {/* Instal ke Layar Utama (PWA) */}
          <button
            type="button"
            onClick={handleInstallPwa}
            className="ios-liquid-glass w-full flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left transition-transform active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <IosSquircleIcon tone="blue">
                <Download className="w-4 h-4" strokeWidth={2} />
              </IosSquircleIcon>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">
                  Instal ke Layar Utama (PWA)
                </p>
                <p className="text-xs text-white/55 mt-0.5">
                  Pintasan instalasi cepat dari Safari atau Chrome HP.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-white/70 shrink-0">
              <span>{isInstallable ? 'Pasang' : 'Panduan'}</span>
              <ChevronRight className="w-4 h-4 text-white/45" />
            </div>
          </button>

          {/* Tentang Nocty */}
          <button
            type="button"
            onClick={() => setIsAboutModalOpen(true)}
            className="ios-liquid-glass w-full flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left transition-transform active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <IosSquircleIcon tone="slate">
                <Info className="w-4 h-4" strokeWidth={2} />
              </IosSquircleIcon>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">Tentang Nocty</p>
                <p className="text-xs text-white/55 mt-0.5">
                  Informasi versi &amp; pengembang aplikasi
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono-tabular text-xs font-semibold text-white/75">
                v1.1.0
              </span>
              <ChevronRight className="w-4 h-4 text-white/45" />
            </div>
          </button>
        </div>
      </section>

      {/* Modal Tentang Nocty v1.1.0 */}
      {isAboutModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tentang Nocty v1.1.0"
          onClick={() => setIsAboutModalOpen(false)}
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="ios-liquid-glass-dark ios-drawer-enter relative w-full max-w-md rounded-[28px] p-5 sm:p-6 space-y-5 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setIsAboutModalOpen(false)}
              aria-label="Tutup informasi Tentang Nocty"
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/16 flex items-center justify-center text-white/75 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" strokeWidth={2} />
            </button>

            <div className="flex flex-col items-center text-center pt-1">
              <div className="w-16 h-16 rounded-[20px] bg-[#08080A] border border-white/15 flex items-center justify-center shadow-[0_14px_34px_rgba(0,0,0,0.65)] mb-3.5">
                <AudioWaveform className="w-8 h-8 text-white" strokeWidth={2.2} />
              </div>

              <h3 className="font-display text-xl font-bold text-white tracking-tight">
                Nocty Audio Studio
              </h3>

              <span className="mt-2 inline-flex items-center px-3 py-1 rounded-full text-[11px] font-semibold bg-white/[0.10] border border-white/[0.20] text-white/90">
                v1.1.0 • Liquid Glass Edition
              </span>
            </div>

            <p className="text-xs sm:text-[13px] text-white/70 text-center leading-relaxed">
              Platform musik editorial lintas web &amp; Android yang dirancang untuk mendengarkan
              rilisan resmi dengan lirik sinkron, nuansa album dinamis, dan pengalaman audio
              nocturnal beresolusi tinggi.
            </p>

            <div className="rounded-2xl bg-white/[0.05] border border-white/[0.10] p-3.5 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">
                Pembaruan Versi 1.1.0
              </p>
              <p className="text-xs text-white/80 leading-relaxed">
                Apple iOS 26 Liquid Glass, Slip Nocty 9:16, Turntable Vinyl, Official MV
                Auto-Fallback, &amp; Smart Vibe Radio.
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <a
                href="https://t.me/noctycomunity"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white text-[#0B0B0D] hover:bg-white/90 text-xs font-semibold transition-all shadow-md"
              >
                <ExternalLink className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Komunitas Telegram: t.me/noctycomunity</span>
              </a>

              <button
                type="button"
                onClick={() => setIsAboutModalOpen(false)}
                className="w-full py-2 rounded-full text-xs font-medium text-white/65 hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
