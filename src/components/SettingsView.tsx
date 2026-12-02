import React, { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  AudioWaveform,
  Bell,
  Camera,
  ChevronLeft,
  ChevronRight,
  Disc3,
  Download,
  ExternalLink,
  Film,
  Gauge,
  Headphones,
  Image as ImageIcon,
  Info,
  Loader2,
  Lock,
  LogOut,
  Moon,
  RefreshCw,
  ShieldCheck,
  SkipForward,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  UserCircle2,
  Vibrate,
  Video,
  Volume2,
  Wifi,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNetworkMode } from '../context/NetworkModeContext';
import { usePerformance } from '../context/PerformanceContext';
import { usePlayer } from '../context/PlayerContext';
import { useSettings } from '../context/SettingsContext';
import { useModalTransition } from '../hooks/useModalTransition';
import type { ProfileBgType } from '../lib/supabase';
import {
  STREAMING_QUALITY_META,
  StreamingQualityId,
} from '../services/audioEqualizerService';
import {
  getCurrentAppVersion,
  getCurrentAppVersionTag,
} from '../services/updateService';
import { IosLiquidGlassSwitch } from './IosLiquidGlassSwitch';
import { IslandAndLockSettingsSection } from './IslandAndLockSettingsSection';

const PROFILE_BG_OPTIONS: Array<{
  id: ProfileBgType;
  label: string;
  desc: string;
  icon: 'cover' | 'mv' | 'photo' | 'video' | 'gradient';
}> = [
  { id: 'cover', label: 'Cover Lagu', desc: 'Sampul lagu yang sedang diputar', icon: 'cover' },
  { id: 'mv', label: 'MV Artis', desc: 'Visual musik & video klip aktif', icon: 'mv' },
  { id: 'photo', label: 'Upload Foto', desc: 'Pilih foto dari perangkatmu', icon: 'photo' },
  { id: 'video', label: 'Upload Video', desc: 'Video loop halus di profil', icon: 'video' },
  { id: 'gradient', label: 'Gradasi Bergerak', desc: 'Gradasi adaptif default', icon: 'gradient' },
];

type ParsedChangelogLine = {
  type: 'heading' | 'bullet' | 'text';
  text: string;
};

function stripInlineMarkdown(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseCleanChangelog(raw?: string | null): ParsedChangelogLine[] {
  if (!raw || !raw.trim()) return [];
  const lines = raw.split(/\r?\n/);
  const result: ParsedChangelogLine[] = [];

  for (const originalLine of lines) {
    const trimmed = originalLine.trim();
    if (!trimmed || /^[-_*]{3,}$/.test(trimmed)) continue;

    // Skip redundant top-level title already shown in modal header
    if (
      /^#{1,6}\s*(pembaruan\s+nocty|nocty\s+v?\d|rilis\s+nocty)/i.test(trimmed) ||
      /^pembaruan\s+nocty\s+v?\d/i.test(trimmed)
    ) {
      continue;
    }

    const headingMatch = trimmed.match(/^#{1,6}\s+(.+)$/);
    if (headingMatch) {
      const clean = stripInlineMarkdown(headingMatch[1]);
      if (clean) result.push({ type: 'heading', text: clean });
      continue;
    }

    const bulletMatch = trimmed.match(/^(?:[-*•]+|\d+\.)\s+(.+)$/);
    if (bulletMatch) {
      const clean = stripInlineMarkdown(bulletMatch[1]);
      if (clean) result.push({ type: 'bullet', text: clean });
      continue;
    }

    const clean = stripInlineMarkdown(trimmed);
    if (clean) result.push({ type: 'text', text: clean });
  }

  return result;
}

export const SettingsView: React.FC = () => {
  const {
    user,
    profile,
    signOut,
    updateSupabaseProfile,
    uploadMediaToNoctyBucket,
  } = useAuth();
  const {
    settings,
    permissions,
    userProfile,
    updateUserProfile,
    formattedCacheSize,
    cacheSizeBytes,
    isClearingCache,
    syncBrowserPermissions,
    refreshCacheEstimate,
    requestAllPermissions,
    toggleMediaNotifications,
    toggleBackgroundPlayback,
    toggleCameraScanner,
    toggleHapticFeedback,
    toggleAdaptiveNetwork,
    toggleDynamicIsland,
    setLockScreenMode,
    openLockScreenPreview,
    setNotifVisualMode,
    setStreamingQuality,
    toggleVolumeNormalization,
    toggleSkipSilence,
    openSystemSettings,
    openOverlayPermissionSettings,
    openBrandBatteryProtection,
    clearAppCache,
    availableUpdate,
    isCheckingUpdate,
    checkForUpdates,
  } = useSettings();

  const { mode: networkMode, acceptNormalMode } = useNetworkMode();
  const { effectiveModeLabel, effectiveEffects, toggleEffect } = usePerformance();
  const {
    setActiveView,
    goBackView,
    isInstallable,
    promptInstallApp,
    themeMode,
    setThemeMode,
    resolvedTheme,
    ambientPalette,
    currentTrack,
    crossfadeDuration,
    setCrossfadeDuration,
    pushToast,
  } = usePlayer();

  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [isRequestingAll, setIsRequestingAll] = useState(false);
  const [isUploadingBgMedia, setIsUploadingBgMedia] = useState<ProfileBgType | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const bgPhotoInputRef = useRef<HTMLInputElement>(null);
  const bgVideoInputRef = useRef<HTMLInputElement>(null);

  const updateModalTransition = useModalTransition(Boolean(isUpdateModalOpen && availableUpdate));
  const aboutModalTransition = useModalTransition(isAboutModalOpen);

  useEffect(() => {
    syncBrowserPermissions();
    refreshCacheEstimate();
  }, [syncBrowserPermissions, refreshCacheEstimate]);

  const currentVersion = getCurrentAppVersion();
  const currentVersionTag = getCurrentAppVersionTag();
  const isLightTheme = themeMode === 'light' || (themeMode === 'system' && resolvedTheme === 'light');
  const { primary, secondary } = ambientPalette;
  const activeBgType: ProfileBgType = profile?.bg_type || userProfile.bgType || 'gradient';

  const handleSelectProfileBgType = async (nextType: ProfileBgType) => {
    if (nextType === 'photo') {
      bgPhotoInputRef.current?.click();
      return;
    }
    if (nextType === 'video') {
      bgVideoInputRef.current?.click();
      return;
    }
    updateUserProfile({ bgType: nextType });
    const res = await updateSupabaseProfile({ bg_type: nextType });
    if (res.error) {
      pushToast(res.error, 'info');
    } else {
      const label = PROFILE_BG_OPTIONS.find((o) => o.id === nextType)?.label || nextType;
      pushToast(`Latar profil: ${label}`, 'success');
    }
  };

  const handleUploadProfileBgMedia = async (
    targetType: 'photo' | 'video',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;
    setIsUploadingBgMedia(targetType);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || (targetType === 'photo' ? 'jpg' : 'mp4');
      const uploaded = await uploadMediaToNoctyBucket(
        `profiles/${user.id}/bg-${targetType}-${Date.now()}.${ext}`,
        file,
        targetType === 'photo' ? 'image' : 'video'
      );
      if (uploaded.error || !uploaded.url) {
        pushToast(uploaded.error || 'Gagal mengunggah media latar belakang', 'info');
        return;
      }
      updateUserProfile({ bgType: targetType, bgMediaUrl: uploaded.url });
      const res = await updateSupabaseProfile({
        bg_type: targetType,
        bg_media_url: uploaded.url,
      });
      if (res.error) {
        pushToast(res.error, 'info');
      } else {
        pushToast(
          targetType === 'photo'
            ? 'Foto latar belakang profil diperbarui'
            : 'Video latar belakang profil diperbarui',
          'success'
        );
      }
    } finally {
      setIsUploadingBgMedia(null);
    }
  };

  const handleToggleLockScreenPlayer = () => {
    const nextMode = settings.lockMode === 'floating' ? 'system' : 'floating';
    setLockScreenMode(nextMode);
    pushToast(
      nextMode === 'floating'
        ? 'Pemutar Layar Kunci: Floating Glass Card aktif'
        : 'Pemutar Layar Kunci: Bawaan Sistem',
      'info'
    );
  };

  const handlePreviewLockScreen = async () => {
    if (settings.lockMode !== 'floating') {
      setLockScreenMode('floating');
    }
    const res = await openLockScreenPreview();
    if (res === 'web-fallback') {
      window.dispatchEvent(new CustomEvent('nocty-open-lockscreen'));
    }
  };

  const handleLogout = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      await signOut();
      pushToast('Kamu telah keluar dari akun Nocty', 'info');
    } finally {
      setIsSigningOut(false);
    }
  };

  const handleRequestAllPermissions = async () => {
    if (isRequestingAll) return;
    setIsRequestingAll(true);
    try {
      await requestAllPermissions();
      await syncBrowserPermissions();
      pushToast('Izin sistem Nocty diperbarui', 'success');
    } finally {
      setIsRequestingAll(false);
    }
  };

  const handleToggleNotif = async () => {
    const res = await toggleMediaNotifications();
    if (res.permission === 'granted') {
      pushToast('Notifikasi & Layar Kunci aktif', 'success');
    } else if (res.permission === 'denied') {
      await openSystemSettings();
      pushToast('Buka izin Notifikasi di pengaturan sistem', 'info');
    } else {
      pushToast('Kontrol media sistem siap digunakan', 'info');
    }
  };

  const handleToggleBackground = async () => {
    const next = !isBackgroundAudioActive;
    let invokedDirectBridge = false;
    if (
      typeof window !== 'undefined' &&
      typeof window.NoctyNative?.requestBatteryOptimizationExemption === 'function'
    ) {
      invokedDirectBridge = true;
      try {
        await Promise.resolve(window.NoctyNative.requestBatteryOptimizationExemption());
      } catch {
        // Ignore bridge error
      }
    }
    await toggleBackgroundPlayback({ skipNativeExemptionPrompt: invokedDirectBridge });
    pushToast(
      next ? 'Audio Latar Belakang aktif' : 'Audio Latar Belakang dimatikan',
      next ? 'success' : 'info'
    );
  };

  const handleOpenXiaomiBatterySettings = async () => {
    const res = await openBrandBatteryProtection();
    if (res === 'opened') {
      pushToast('Membuka pengaturan baterai latar belakang...', 'info');
    } else {
      pushToast('Gunakan APK Android Nocty untuk mengatur baterai perangkat', 'info');
    }
  };

  const handleToggleDynamicIsland = async () => {
    const next = !settings.dynamicIslandEnabled;
    await toggleDynamicIsland();
    if (next && permissions.isNativeAndroid && permissions.overlay !== 'granted') {
      await openOverlayPermissionSettings();
      pushToast('Izinkan tampilan di atas aplikasi lain', 'info');
      return;
    }
    pushToast(
      next ? 'Dynamic Island Mengambang aktif' : 'Dynamic Island Mengambang dimatikan',
      next ? 'success' : 'info'
    );
  };

  const handleToggleCamera = async () => {
    const res = await toggleCameraScanner();
    if (res.permission === 'granted') {
      pushToast('Kamera Pemindai aktif', 'success');
    } else if (res.permission === 'denied') {
      await openSystemSettings();
      pushToast('Buka izin Kamera di pengaturan sistem', 'info');
    }
  };

  const handleToggleHaptic = () => {
    const next = !settings.hapticFeedbackEnabled;
    toggleHapticFeedback();
    if (effectiveEffects.hapticFeedback !== next) {
      toggleEffect('hapticFeedback');
    }
  };

  const handleToggleAdaptive = () => {
    const next = !settings.adaptiveNetworkEnabled;
    toggleAdaptiveNetwork();
    if (!next && networkMode === 'lite') {
      acceptNormalMode();
    }
    pushToast(
      next ? 'Mode Hemat Kuota aktif' : 'Mode Hemat Kuota dimatikan',
      'info'
    );
  };

  const handleClearCache = async () => {
    const clearedBytes = await clearAppCache();
    pushToast(
      clearedBytes > 0
        ? `Cache dibersihkan (${formattedCacheSize})`
        : 'Cache sudah bersih',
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
      pushToast('Nocty sudah terpasang di layar utama', 'success');
    } else {
      pushToast('Gunakan menu Browser lalu pilih Tambah ke Layar Utama', 'info');
    }
  };

  const handleCheckForUpdates = async () => {
    if (isCheckingUpdate) return;
    if (availableUpdate) {
      setIsUpdateModalOpen(true);
      return;
    }
    const result = await checkForUpdates();
    if (result.hasUpdate && result.update) {
      setIsUpdateModalOpen(true);
    } else if (result.error) {
      pushToast('Gagal memeriksa pembaruan. Periksa koneksi internet.', 'info');
    } else {
      pushToast(`Versi Terbaru (${currentVersionTag})`, 'success');
    }
  };

  const isNotifActive =
    settings.mediaNotificationsEnabled && permissions.notifications === 'granted';
  const isBackgroundAudioActive =
    settings.backgroundPlaybackEnabled &&
    (!permissions.isNativeAndroid || permissions.batteryOptimization === 'granted');
  const isDynamicIslandActive =
    settings.dynamicIslandEnabled &&
    (!permissions.isNativeAndroid || permissions.overlay === 'granted');
  const isCameraActive =
    settings.cameraScannerEnabled && permissions.camera === 'granted';

  const grantedCount = [
    permissions.notifications === 'granted',
    !permissions.isNativeAndroid || permissions.batteryOptimization === 'granted',
    !permissions.isNativeAndroid || permissions.overlay === 'granted',
    permissions.camera === 'granted',
  ].filter(Boolean).length;

  const parsedChangelog = parseCleanChangelog(availableUpdate?.changelog);

  return (
    <div className="relative max-w-2xl mx-auto pt-3 sm:pt-4 lg:pt-0 pb-6 lg:pb-6 space-y-3.5 sm:space-y-5">
      {/* Compact iOS Settings Header */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={goBackView}
          aria-label="Kembali"
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/90 dark:bg-[#141417] border border-white/80 dark:border-white/[0.09] shadow-[0_8px_24px_rgba(15,23,42,0.06)] dark:shadow-none flex items-center justify-center text-[#007AFF] dark:text-white/85 hover:text-[#0066D6] dark:hover:text-white active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0"
        >
          <ChevronLeft className="w-5 h-5" strokeWidth={2} />
        </button>
        <h1 className="font-display text-[22px] sm:text-[24px] font-bold tracking-tight text-white">
          Pengaturan
        </h1>
      </div>

      {/* Kartu Header Status */}
      <section
        aria-label="Status Aplikasi Nocty"
        className="ios-liquid-glass rounded-[22px] p-3.5 sm:p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="on-artwork w-12 h-12 rounded-[15px] bg-[#08080A] border border-white/15 flex items-center justify-center shrink-0">
              <AudioWaveform className="w-6 h-6 text-white" strokeWidth={2.1} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-bold text-white truncate">Nocty</h2>
                <span className="font-mono-tabular px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#007AFF]/10 dark:bg-white/[0.08] border border-[#007AFF]/20 dark:border-white/[0.12] text-[#007AFF] dark:text-white/80">
                  {currentVersionTag}
                </span>
              </div>
              <p className="text-xs text-white/55 truncate mt-0.5">
                True Liquid Glass Edition
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#34C759] shrink-0">
            <ShieldCheck className="w-4 h-4" strokeWidth={1.9} />
            <span className="font-mono-tabular">{grantedCount}/4</span>
          </span>
        </div>

        <div className="rounded-[18px] bg-[#F4F6FA] dark:bg-[#1A1A20] border border-slate-200/80 dark:border-white/[0.09] p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">
              {permissions.isNativeAndroid ? 'Perizinan Sistem Android' : 'Izin Pemutar & Media'}
            </p>
            <p className="text-[11px] text-white/60 truncate mt-0.5">
              {grantedCount === 4
                ? 'Semua izin inti telah aktif'
                : 'Aktifkan notifikasi, audio & overlay'}
            </p>
          </div>
          <button
            type="button"
            disabled={isRequestingAll}
            onClick={handleRequestAllPermissions}
            className="px-3.5 py-2 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-[#FFFFFF] dark:bg-white dark:text-[#0B0B0D] dark:hover:bg-white/90 text-xs font-semibold active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] disabled:opacity-55 whitespace-nowrap shrink-0 shadow-[0_4px_14px_rgba(0,122,255,0.22)] dark:shadow-none"
          >
            {isRequestingAll ? 'Meminta...' : 'Aktifkan Semua Izin'}
          </button>
        </div>
      </section>

      {/* Hidden File Inputs for Profile Background Photo/Video Upload */}
      <input
        ref={bgPhotoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={(e) => void handleUploadProfileBgMedia('photo', e)}
        className="hidden"
      />
      <input
        ref={bgVideoInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime"
        onChange={(e) => void handleUploadProfileBgMedia('video', e)}
        className="hidden"
      />

      {/* Grup 1: Tampilan (Tema, Dynamic Island, Pemutar Layar Kunci, Latar Profil) */}
      <section className="space-y-1.5">
        <h2 className="px-3 text-[11px] font-semibold uppercase tracking-wider text-white/45">
          Tampilan
        </h2>
        <div className="ios-liquid-glass rounded-[22px] divide-y divide-slate-200/60 dark:divide-white/[0.07] overflow-hidden">
          {/* Tema Kaca (Gelap / Terang) */}
          <div className="h-[52px] px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {isLightTheme ? (
                <Sun className="w-[18px] h-[18px] text-[#FF6B57] dark:text-white/75 shrink-0" strokeWidth={1.85} />
              ) : (
                <Moon className="w-[18px] h-[18px] text-[#007AFF] dark:text-white/75 shrink-0" strokeWidth={1.85} />
              )}
              <span className="text-sm font-medium text-white truncate">Tema Kaca</span>
            </div>

            <div
              role="radiogroup"
              aria-label="Tema Kaca"
              className="inline-flex items-center p-0.5 rounded-full bg-[#E9EDF5] dark:bg-black/30 border border-slate-200/70 dark:border-white/[0.09] shrink-0"
            >
              {(
                [
                  { id: 'system', label: 'Sistem' },
                  { id: 'dark', label: 'Gelap' },
                  { id: 'light', label: 'Terang' },
                ] as const
              ).map((opt) => {
                const active = themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setThemeMode(opt.id)}
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap ${
                      active
                        ? 'bg-[#007AFF] text-[#FFFFFF] dark:bg-white dark:text-[#0B0B0D] shadow-[0_2px_8px_rgba(0,122,255,0.22)] dark:shadow-sm'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dynamic Island Toggle */}
          <div className="h-[52px] px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <AudioLines
                className={`w-[18px] h-[18px] shrink-0 ${
                  isDynamicIslandActive
                    ? 'text-[#007AFF] dark:text-white/85'
                    : 'text-slate-400 dark:text-white/55'
                }`}
                strokeWidth={1.85}
              />
              <span className="text-sm font-medium text-white truncate">Dynamic Island</span>
            </div>
            <IosLiquidGlassSwitch
              checked={isDynamicIslandActive}
              onToggle={handleToggleDynamicIsland}
              label="Dynamic Island"
            />
          </div>

          {/* Pemutar Layar Kunci Toggle + Quick Preview */}
          <div className="px-4 py-3 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Lock
                  className={`w-[18px] h-[18px] shrink-0 ${
                    settings.lockMode === 'floating'
                      ? 'text-[#34C759] dark:text-white/90'
                      : 'text-slate-400 dark:text-white/55'
                  }`}
                  strokeWidth={1.85}
                />
                <div className="min-w-0">
                  <span className="block text-sm font-medium text-white truncate">
                    Pemutar Layar Kunci
                  </span>
                  <span className="block text-[11px] text-white/55 truncate">
                    {settings.lockMode === 'floating'
                      ? 'Floating Clear Glass Card aktif'
                      : 'Gunakan pemutar bawaan sistem'}
                  </span>
                </div>
              </div>
              <IosLiquidGlassSwitch
                checked={settings.lockMode === 'floating'}
                onToggle={handleToggleLockScreenPlayer}
                label="Pemutar Layar Kunci"
              />
            </div>

            <div className="pl-[30px] flex items-center justify-between gap-2">
              <span className="text-[11px] text-white/55">
                Tampilkan kartu kontrol kaca mengambang di layar kunci
              </span>
              <button
                type="button"
                onClick={handlePreviewLockScreen}
                className="shrink-0 px-3 py-1 rounded-full bg-white/10 hover:bg-white/18 border border-white/[0.14] text-[11px] font-semibold text-white cursor-pointer"
              >
                Pratinjau
              </button>
            </div>
          </div>

          {/* Latar Belakang Profil (5 Pilihan + Upload Langsung) */}
          <div className="px-4 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Sparkles
                  className="w-[18px] h-[18px] text-[#007AFF] dark:text-white/85 shrink-0"
                  strokeWidth={1.85}
                />
                <div className="min-w-0">
                  <span className="block text-sm font-medium text-white truncate">
                    Latar Belakang Profil
                  </span>
                  <span className="block text-[11px] text-white/55 truncate">
                    Aktif:{' '}
                    {PROFILE_BG_OPTIONS.find((o) => o.id === activeBgType)?.label || 'Gradasi Bergerak'}
                  </span>
                </div>
              </div>
            </div>

            <div
              role="radiogroup"
              aria-label="Latar Belakang Profil"
              className="grid grid-cols-2 sm:grid-cols-3 gap-2"
            >
              {PROFILE_BG_OPTIONS.map((opt) => {
                const selected = activeBgType === opt.id;
                const uploading = isUploadingBgMedia === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={Boolean(isUploadingBgMedia)}
                    onClick={() => void handleSelectProfileBgType(opt.id)}
                    className={`p-2.5 rounded-2xl border text-left transition-all active:scale-[0.97] cursor-pointer ${
                      selected
                        ? 'bg-[#007AFF] text-[#FFFFFF] border-[#007AFF] dark:bg-white dark:text-[#0B0B0D] dark:border-white shadow-sm'
                        : 'bg-black/[0.04] dark:bg-white/[0.05] border-slate-200/60 dark:border-white/[0.09] text-white/85 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold truncate">{opt.label}</span>
                      {uploading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : opt.icon === 'cover' ? (
                        <Disc3 className="w-3.5 h-3.5 shrink-0" />
                      ) : opt.icon === 'mv' ? (
                        <Film className="w-3.5 h-3.5 shrink-0" />
                      ) : opt.icon === 'photo' ? (
                        <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                      ) : opt.icon === 'video' ? (
                        <Video className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      )}
                    </div>
                    <p
                      className={`text-[10px] mt-0.5 line-clamp-1 ${
                        selected ? 'text-white/85 dark:text-[#0B0B0D]/70' : 'text-white/55'
                      }`}
                    >
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            {(activeBgType === 'photo' || activeBgType === 'video') && (
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={Boolean(isUploadingBgMedia)}
                  onClick={() =>
                    activeBgType === 'photo'
                      ? bgPhotoInputRef.current?.click()
                      : bgVideoInputRef.current?.click()
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/12 hover:bg-white/18 border border-white/[0.15] text-[11px] font-semibold text-white cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  <span>
                    {activeBgType === 'photo' ? 'Ganti Foto Profil' : 'Ganti Video Profil'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Performa & Grafis */}
          <button
            type="button"
            onClick={() => setActiveView('performance')}
            className="w-full h-[52px] px-4 flex items-center justify-between gap-3 text-left hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.04] active:scale-[0.98] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Gauge
                className="w-[18px] h-[18px] text-[#FF9500] dark:text-[#FF9500] shrink-0"
                strokeWidth={1.85}
              />
              <span className="text-sm font-medium text-white truncate">Performa &amp; Grafis</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-medium text-white/60 whitespace-nowrap">
                {effectiveModeLabel}
              </span>
              <ChevronRight className="w-4 h-4 text-white/40" strokeWidth={1.75} />
            </div>
          </button>

          {/* Haptic Feedback */}
          <div className="h-[52px] px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Vibrate
                className={`w-[18px] h-[18px] shrink-0 ${
                  settings.hapticFeedbackEnabled
                    ? 'text-[#FF5A5F] dark:text-white/85'
                    : 'text-slate-400 dark:text-white/55'
                }`}
                strokeWidth={1.85}
              />
              <span className="text-sm font-medium text-white truncate">Haptic Feedback</span>
            </div>
            <IosLiquidGlassSwitch
              checked={settings.hapticFeedbackEnabled}
              onToggle={handleToggleHaptic}
              disableAutoHaptic={true}
              label="Haptic Feedback"
            />
          </div>

          {/* Mode Hemat Kuota */}
          <div className="h-[52px] px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Wifi
                className={`w-[18px] h-[18px] shrink-0 ${
                  settings.adaptiveNetworkEnabled
                    ? 'text-[#007AFF] dark:text-white/85'
                    : 'text-slate-400 dark:text-white/55'
                }`}
                strokeWidth={1.85}
              />
              <span className="text-sm font-medium text-white truncate">Mode Hemat Kuota</span>
            </div>
            <IosLiquidGlassSwitch
              checked={settings.adaptiveNetworkEnabled}
              onToggle={handleToggleAdaptive}
              label="Mode Hemat Kuota"
            />
          </div>
        </div>
      </section>

      {/* Grup 1B: Pemutaran & Audio Hi-Fi */}
      <section className="space-y-1.5">
        <h2 className="px-3 text-[11px] font-semibold uppercase tracking-wider text-white/45">
          Pemutaran &amp; Audio Hi-Fi
        </h2>
        <div className="ios-liquid-glass rounded-[22px] divide-y divide-slate-200/60 dark:divide-white/[0.07] overflow-hidden">
          {/* Kualitas Audio Streaming */}
          <div className="px-4 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Headphones
                  className="w-[18px] h-[18px] text-[#007AFF] dark:text-sky-300 shrink-0"
                  strokeWidth={1.85}
                />
                <div className="min-w-0">
                  <span className="block text-sm font-medium text-white truncate">
                    Kualitas Audio Streaming
                  </span>
                  <span className="block text-[11px] text-white/55 truncate">
                    {STREAMING_QUALITY_META[settings.streamingQuality].badgeText}
                  </span>
                </div>
              </div>
            </div>

            <div
              role="radiogroup"
              aria-label="Kualitas Audio Streaming"
              className="grid grid-cols-2 sm:grid-cols-4 gap-1.5"
            >
              {(
                ['aac_standard', 'high_320', 'lossless_16', 'hires_24'] as StreamingQualityId[]
              ).map((qId) => {
                const meta = STREAMING_QUALITY_META[qId];
                const active = settings.streamingQuality === qId;
                return (
                  <button
                    key={qId}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      if (settings.streamingQuality === qId) return;
                      setStreamingQuality(qId);
                      pushToast(`Kualitas diatur: ${meta.label}`, 'success');
                    }}
                    className={`px-2.5 py-2 rounded-xl text-left border active:scale-[0.97] transition-all ${
                      active
                        ? 'bg-[#007AFF] text-[#FFFFFF] border-[#007AFF] dark:bg-white dark:text-[#0B0B0D] dark:border-white shadow-sm'
                        : 'bg-black/[0.04] dark:bg-white/[0.05] border-slate-200/60 dark:border-white/[0.09] text-white/80 hover:text-white'
                    }`}
                  >
                    <span className="block text-[11px] font-semibold truncate">{meta.label}</span>
                    <span
                      className={`block font-mono-tabular text-[10px] mt-0.5 ${
                        active ? 'text-white/85 dark:text-[#0B0B0D]/70' : 'text-white/50'
                      }`}
                    >
                      {meta.bitrateLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Normalisasi Volume */}
          <div className="h-[52px] px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Volume2
                className={`w-[18px] h-[18px] shrink-0 ${
                  settings.volumeNormalization
                    ? 'text-[#34C759] dark:text-emerald-400'
                    : 'text-slate-400 dark:text-white/55'
                }`}
                strokeWidth={1.85}
              />
              <span className="text-sm font-medium text-white truncate">
                Normalisasi Volume
              </span>
            </div>
            <IosLiquidGlassSwitch
              checked={settings.volumeNormalization}
              onToggle={() => {
                const next = !settings.volumeNormalization;
                toggleVolumeNormalization();
                pushToast(
                  next
                    ? 'Normalisasi Volume aktif (Dynamics Compressor)'
                    : 'Normalisasi Volume dimatikan',
                  'info'
                );
              }}
              label="Normalisasi Volume"
            />
          </div>

          {/* Crossfade Antar Lagu (0-10 detik) */}
          <div className="px-4 py-3 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <AudioLines
                  className="w-[18px] h-[18px] text-[#007AFF] dark:text-white/80 shrink-0"
                  strokeWidth={1.85}
                />
                <span className="text-sm font-medium text-white truncate">
                  Crossfade Antar Lagu
                </span>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-[#007AFF] dark:text-white/85 shrink-0">
                {crossfadeDuration > 0 ? `${crossfadeDuration} detik` : 'Mati'}
              </span>
            </div>

            <div className="flex items-center gap-2.5 pl-[30px]">
              <span className="font-mono-tabular text-[11px] text-white/45 w-5">0s</span>
              <input
                type="range"
                min={0}
                max={10}
                step={1}
                value={crossfadeDuration}
                onChange={(e) => setCrossfadeDuration(Number(e.target.value), true)}
                aria-label="Durasi Crossfade Antar Lagu"
                className="flex-1 h-1.5 rounded-full accent-[#007AFF] dark:accent-white cursor-pointer"
              />
              <span className="font-mono-tabular text-[11px] text-white/45 w-6 text-right">10s</span>
            </div>
          </div>

          {/* Lewati Bagian Hening */}
          <div className="h-[52px] px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <SkipForward
                className={`w-[18px] h-[18px] shrink-0 ${
                  settings.skipSilence
                    ? 'text-[#FF9500] dark:text-amber-300'
                    : 'text-slate-400 dark:text-white/55'
                }`}
                strokeWidth={1.85}
              />
              <span className="text-sm font-medium text-white truncate">
                Lewati Bagian Hening
              </span>
            </div>
            <IosLiquidGlassSwitch
              checked={settings.skipSilence}
              onToggle={() => {
                const next = !settings.skipSilence;
                toggleSkipSilence();
                pushToast(
                  next
                    ? 'Lewati Bagian Hening aktif'
                    : 'Lewati Bagian Hening dimatikan',
                  'info'
                );
              }}
              label="Lewati Bagian Hening"
            />
          </div>
        </div>
      </section>

      {/* Grup 2: Perizinan Android */}
      <section className="space-y-1.5">
        <h2 className="px-3 text-[11px] font-semibold uppercase tracking-wider text-white/45">
          Perizinan Android
        </h2>
        <div className="ios-liquid-glass rounded-[22px] divide-y divide-slate-200/60 dark:divide-white/[0.07] overflow-hidden">
          {/* Notifikasi & Layar Kunci */}
          <div className="h-[52px] px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Bell
                className={`w-[18px] h-[18px] shrink-0 ${
                  isNotifActive
                    ? 'text-[#FF3B30] dark:text-white/85'
                    : 'text-slate-400 dark:text-white/55'
                }`}
                strokeWidth={1.85}
              />
              <span className="text-sm font-medium text-white truncate">
                Notifikasi &amp; Layar Kunci
              </span>
            </div>
            <IosLiquidGlassSwitch
              checked={isNotifActive}
              onToggle={handleToggleNotif}
              label="Notifikasi & Layar Kunci"
            />
          </div>

          {/* Audio Latar Belakang */}
          <div className="px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Smartphone
                  className={`w-[18px] h-[18px] shrink-0 ${
                    isBackgroundAudioActive
                      ? 'text-[#007AFF] dark:text-white/85'
                      : 'text-slate-400 dark:text-white/55'
                  }`}
                  strokeWidth={1.85}
                />
                <span className="text-sm font-medium text-white truncate">
                  Audio Latar Belakang
                </span>
              </div>
              <IosLiquidGlassSwitch
                checked={isBackgroundAudioActive}
                onToggle={handleToggleBackground}
                label="Audio Latar Belakang"
              />
            </div>

            <div className="pl-[30px] flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-white/55">
                Cegah sistem membisukan audio di latar belakang
              </span>
              <button
                type="button"
                onClick={handleOpenXiaomiBatterySettings}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-medium bg-white/[0.08] hover:bg-white/[0.14] text-white/85 border border-white/[0.12] active:scale-[0.97] transition-all cursor-pointer"
              >
                <ExternalLink className="w-3 h-3 text-white/70 shrink-0" strokeWidth={2} />
                <span>Atur Baterai Xiaomi/MIUI</span>
              </button>
            </div>
          </div>

          {/* Tampilan Notifikasi & Island (Sampul Album vs Cuplikan MV) */}
          <div className="px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Film
                  className={`w-[18px] h-[18px] shrink-0 ${
                    settings.notifVisualMode === 'mv'
                      ? 'text-[#007AFF] dark:text-white/85'
                      : 'text-slate-400 dark:text-white/55'
                  }`}
                  strokeWidth={1.85}
                />
                <div className="min-w-0">
                  <span className="block text-sm font-medium text-white truncate">
                    Tampilan Notifikasi &amp; Island
                  </span>
                  <span className="block text-[11px] text-white/55 truncate">
                    Visual pemutar di notifikasi Android &amp; Dynamic Island
                  </span>
                </div>
              </div>
            </div>

            <div
              role="radiogroup"
              aria-label="Tampilan Notifikasi & Island"
              className="grid grid-cols-2 p-0.5 rounded-full bg-[#E9EDF5] dark:bg-black/30 border border-slate-200/70 dark:border-white/[0.09]"
            >
              {(
                [
                  { id: 'cover', label: 'Sampul Album (Cover)' },
                  { id: 'mv', label: 'Cuplikan MV (Official MV)' },
                ] as const
              ).map((opt) => {
                const active = settings.notifVisualMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      if (settings.notifVisualMode === opt.id) return;
                      setNotifVisualMode(opt.id);
                      pushToast(
                        opt.id === 'mv'
                          ? 'Notifikasi & Island menampilkan Cuplikan MV'
                          : 'Notifikasi & Island menampilkan Sampul Album',
                        'info'
                      );
                    }}
                    className={`px-2.5 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] truncate ${
                      active
                        ? 'bg-[#007AFF] text-[#FFFFFF] dark:bg-white dark:text-[#0B0B0D] shadow-[0_2px_8px_rgba(0,122,255,0.22)] dark:shadow-sm'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Kamera Pemindai */}
          <div className="h-[52px] px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Camera
                className={`w-[18px] h-[18px] shrink-0 ${
                  isCameraActive
                    ? 'text-[#FF5A5F] dark:text-white/85'
                    : 'text-slate-400 dark:text-white/55'
                }`}
                strokeWidth={1.85}
              />
              <span className="text-sm font-medium text-white truncate">Kamera Pemindai</span>
            </div>
            <IosLiquidGlassSwitch
              checked={isCameraActive}
              onToggle={handleToggleCamera}
              label="Kamera Pemindai"
            />
          </div>
        </div>
      </section>

      <IslandAndLockSettingsSection />

      {/* Grup 3: Data & Info */}
      <section className="space-y-1.5">
        <h2 className="px-3 text-[11px] font-semibold uppercase tracking-wider text-white/45">
          Data &amp; Info
        </h2>
        <div className="ios-liquid-glass rounded-[22px] divide-y divide-slate-200/60 dark:divide-white/[0.07] overflow-hidden">
          {/* Bersihkan Cache */}
          <button
            type="button"
            disabled={isClearingCache}
            onClick={handleClearCache}
            className="w-full h-[52px] px-4 flex items-center justify-between gap-3 text-left disabled:opacity-50 hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.04] active:scale-[0.98] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Trash2
                className={`w-[18px] h-[18px] shrink-0 ${
                  cacheSizeBytes > 0
                    ? 'text-[#FF5A5F] dark:text-white/75'
                    : 'text-slate-400 dark:text-white/55'
                }`}
                strokeWidth={1.85}
              />
              <span className="text-sm font-medium text-white truncate">Bersihkan Cache</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-mono-tabular text-xs text-white/55">
                {cacheSizeBytes > 0 ? formattedCacheSize : '0 KB'}
              </span>
              <ChevronRight className="w-4 h-4 text-white/40" strokeWidth={1.75} />
            </div>
          </button>

          {/* Instal ke Layar Utama */}
          <button
            type="button"
            onClick={handleInstallPwa}
            className="w-full h-[52px] px-4 flex items-center justify-between gap-3 text-left hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.04] active:scale-[0.98] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Download className="w-[18px] h-[18px] text-[#007AFF] dark:text-white/75 shrink-0" strokeWidth={1.85} />
              <span className="text-sm font-medium text-white truncate">
                Instal ke Layar Utama
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs text-white/55">
                {isInstallable ? 'Pasang' : 'Siap'}
              </span>
              <ChevronRight className="w-4 h-4 text-white/40" strokeWidth={1.75} />
            </div>
          </button>

          {/* Cek Pembaruan */}
          <button
            type="button"
            disabled={isCheckingUpdate}
            onClick={handleCheckForUpdates}
            className="w-full h-[52px] px-4 flex items-center justify-between gap-3 text-left disabled:opacity-75 hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.04] active:scale-[0.98] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <RefreshCw
                className={`w-[18px] h-[18px] text-[#007AFF] dark:text-white/75 shrink-0 ${
                  isCheckingUpdate ? 'animate-spin' : ''
                }`}
                strokeWidth={1.85}
              />
              <span className="text-sm font-medium text-white truncate">Cek Pembaruan</span>
              {availableUpdate && !isCheckingUpdate && (
                <span
                  aria-label="Pembaruan tersedia"
                  className="w-2 h-2 rounded-full bg-[#34C759] shrink-0"
                />
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {isCheckingUpdate ? (
                <span className="text-xs text-white/60">Memeriksa...</span>
              ) : availableUpdate ? (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#34C759]/18 border border-[#34C759]/40 text-[#34C759] whitespace-nowrap">
                  Update v{availableUpdate.version} Tersedia
                </span>
              ) : (
                <>
                  <span className="font-mono-tabular text-xs font-medium text-white/60">
                    Versi Terbaru ({currentVersionTag})
                  </span>
                  <ChevronRight className="w-4 h-4 text-white/40" strokeWidth={1.75} />
                </>
              )}
            </div>
          </button>

          {/* Tentang Nocty */}
          <button
            type="button"
            onClick={() => setIsAboutModalOpen(true)}
            className="w-full h-[52px] px-4 flex items-center justify-between gap-3 text-left hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.04] active:scale-[0.98] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Info className="w-[18px] h-[18px] text-[#007AFF] dark:text-white/75 shrink-0" strokeWidth={1.85} />
              <span className="text-sm font-medium text-white truncate">Tentang Nocty</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-mono-tabular text-xs font-medium text-white/60">
                {currentVersionTag}
              </span>
              <ChevronRight className="w-4 h-4 text-white/40" strokeWidth={1.75} />
            </div>
          </button>
        </div>
      </section>

      {/* Grup 4: Akun & Keluar */}
      <section className="space-y-1.5">
        <h2 className="px-3 text-[11px] font-semibold uppercase tracking-wider text-white/45">
          Akun &amp; Keluar
        </h2>
        <div className="ios-liquid-glass rounded-[22px] divide-y divide-slate-200/60 dark:divide-white/[0.07] overflow-hidden">
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <UserCircle2
                className="w-6 h-6 text-[#007AFF] dark:text-white/80 shrink-0"
                strokeWidth={1.85}
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">
                  {profile?.display_name || userProfile.displayName}
                </p>
                <p className="text-[11px] text-white/55 truncate">
                  @{profile?.username || userProfile.username}
                  {user?.email ? ` · ${user.email}` : ''}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={isSigningOut}
            onClick={() => void handleLogout()}
            className="w-full h-[52px] px-4 flex items-center justify-between gap-3 text-left hover:bg-rose-500/10 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-55"
          >
            <div className="flex items-center gap-3 min-w-0">
              {isSigningOut ? (
                <Loader2 className="w-[18px] h-[18px] text-rose-400 animate-spin shrink-0" />
              ) : (
                <LogOut className="w-[18px] h-[18px] text-rose-400 shrink-0" strokeWidth={1.9} />
              )}
              <span className="text-sm font-semibold text-rose-400 truncate">Keluar</span>
            </div>
            <ChevronRight className="w-4 h-4 text-rose-400/60" strokeWidth={1.75} />
          </button>
        </div>
      </section>

      {/* Modal Pembaruan Nocty (Tahoe 26 Liquid Glass + Cover Color Bleed) */}
      {updateModalTransition.shouldRender && availableUpdate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Pembaruan Nocty ${availableUpdate.tagName}`}
          onClick={() => setIsUpdateModalOpen(false)}
          className={`fixed inset-0 z-[82] flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-md ${updateModalTransition.backdropClass}`}
        >
          <div className="relative w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            {currentTrack && (
              <div
                aria-hidden="true"
                className="ambient-aura-layer pointer-events-none absolute -inset-3 rounded-[34px] opacity-25 blur-2xl"
                style={{
                  background: `radial-gradient(circle at 25% 25%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.95), rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.8), transparent 74%)`,
                }}
              />
            )}
            <div
              className={`tahoe-modal-glass relative w-full max-h-[80dvh] flex flex-col rounded-[24px] border border-white/80 dark:border-white/30 p-4 sm:p-6 gap-3.5 overflow-hidden ${updateModalTransition.panelClass}`}
            >
              <button
                type="button"
                onClick={() => setIsUpdateModalOpen(false)}
                aria-label="Tutup modal pembaruan"
                className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-black/[0.06] dark:bg-white/10 hover:bg-black/[0.12] dark:hover:bg-white/16 flex items-center justify-center text-white/75 hover:text-white active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] z-10"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>

              <div className="flex items-center gap-3 pr-9 shrink-0">
                <div className="on-artwork w-11 h-11 sm:w-12 sm:h-12 rounded-[14px] bg-[#08080A] border border-white/15 flex items-center justify-center shrink-0">
                  <AudioWaveform className="w-5 h-5 sm:w-6 sm:h-6 text-white" strokeWidth={2.1} />
                </div>
                <div className="min-w-0">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#34C759]/18 border border-[#34C759]/40 text-[#34C759]">
                    Update v{availableUpdate.version} Tersedia
                  </span>
                  <h3 className="font-display text-[17px] sm:text-lg font-bold text-white truncate mt-1">
                    {availableUpdate.title}
                  </h3>
                  <p className="text-[11px] text-white/55">
                    Versi terpasang saat ini: {currentVersionTag}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-[#F4F6FA]/90 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/[0.12] p-3.5 space-y-2 min-h-0 flex flex-col">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-white/55 shrink-0">
                  Catatan Pembaruan
                </p>
                <div className="nocty-scroll-container max-h-[28dvh] sm:max-h-44 overflow-y-auto space-y-1.5 pr-1">
                  {parsedChangelog.length > 0 ? (
                    parsedChangelog.map((line, idx) => {
                      if (line.type === 'heading') {
                        return (
                          <p
                            key={idx}
                            className="text-[12px] font-semibold text-white pt-1 first:pt-0"
                          >
                            {line.text}
                          </p>
                        );
                      }
                      if (line.type === 'bullet') {
                        return (
                          <div
                            key={idx}
                            className="flex items-start gap-2 text-[12px] sm:text-xs text-white/85 leading-relaxed"
                          >
                            <span
                              aria-hidden="true"
                              className="w-1.5 h-1.5 rounded-full bg-[#007AFF] dark:bg-white/65 shrink-0 mt-[7px]"
                            />
                            <span className="flex-1">{line.text}</span>
                          </div>
                        );
                      }
                      return (
                        <p
                          key={idx}
                          className="text-[12px] sm:text-xs text-white/85 leading-relaxed"
                        >
                          {line.text}
                        </p>
                      );
                    })
                  ) : (
                    <p className="text-[12px] sm:text-xs text-white/85 leading-relaxed">
                      Pembaruan performa, peningkatan stabilitas pemutar audio, dan perbaikan antarmuka terbaru.
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-1.5 shrink-0">
                <a
                  href={availableUpdate.apkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setIsUpdateModalOpen(false)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-[#FFFFFF] dark:bg-white dark:text-[#0B0B0D] dark:hover:bg-white/90 text-[13.5px] sm:text-xs font-semibold active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] shadow-[0_6px_18px_rgba(0,122,255,0.24)] dark:shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" strokeWidth={2} />
                  <span>Unduh &amp; Pasang Update</span>
                </a>

                <button
                  type="button"
                  onClick={() => setIsUpdateModalOpen(false)}
                  className="w-full py-2 rounded-full text-xs font-medium text-white/65 hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.06] active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                >
                  Nanti Saja
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tentang Nocty (Tahoe 26 Liquid Glass + Cover Color Bleed) */}
      {aboutModalTransition.shouldRender && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Tentang Nocty ${currentVersionTag}`}
          onClick={() => setIsAboutModalOpen(false)}
          className={`fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-md ${aboutModalTransition.backdropClass}`}
        >
          <div className="relative w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            {currentTrack && (
              <div
                aria-hidden="true"
                className="ambient-aura-layer pointer-events-none absolute -inset-3 rounded-[34px] opacity-25 blur-2xl"
                style={{
                  background: `radial-gradient(circle at 25% 25%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.95), rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.8), transparent 74%)`,
                }}
              />
            )}
            <div
              className={`tahoe-modal-glass relative w-full max-h-[80dvh] flex flex-col rounded-[24px] border border-white/80 dark:border-white/30 p-4 sm:p-6 gap-3 sm:gap-4 overflow-hidden ${aboutModalTransition.panelClass}`}
            >
              <button
                type="button"
                onClick={() => setIsAboutModalOpen(false)}
                aria-label="Tutup informasi Tentang Nocty"
                className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-black/[0.06] dark:bg-white/10 hover:bg-black/[0.12] dark:hover:bg-white/16 flex items-center justify-center text-white/75 hover:text-white active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] z-10"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>

              <div className="nocty-scroll-container flex-1 min-h-0 overflow-y-auto space-y-3 sm:space-y-4">
                <div className="flex flex-col items-center text-center pt-0.5">
                  <div className="on-artwork w-12 h-12 sm:w-14 sm:h-14 rounded-[16px] sm:rounded-[18px] bg-[#08080A] border border-white/15 flex items-center justify-center shadow-[0_10px_26px_rgba(15,23,42,0.22)] mb-2.5">
                    <AudioWaveform className="w-6 h-6 sm:w-7 sm:h-7 text-white" strokeWidth={2.2} />
                  </div>

                  <h3 className="font-display text-lg sm:text-xl font-bold text-white tracking-tight">
                    Nocty Audio Studio
                  </h3>

                  <span className="mt-1.5 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#007AFF]/10 dark:bg-white/[0.10] border border-[#007AFF]/20 dark:border-white/[0.20] text-[#007AFF] dark:text-white/90">
                    {currentVersionTag} • True Liquid Glass Edition
                  </span>
                </div>

                <p className="text-[12.5px] sm:text-[13px] text-white/70 text-center leading-relaxed">
                  Platform musik editorial lintas web &amp; Android yang dirancang untuk mendengarkan
                  rilisan resmi dengan lirik sinkron, penyimpanan audio lokal native, dan antarmuka
                  60fps yang sangat ringan.
                </p>

                <div className="rounded-2xl bg-[#F4F6FA]/90 dark:bg-white/[0.05] border border-slate-200/70 dark:border-white/[0.10] p-3 space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">
                    Pembaruan Versi {currentVersion}
                  </p>
                  <p className="text-[12px] sm:text-xs text-white/80 leading-relaxed">
                    Tahoe 26 &amp; iOS 26 True Liquid Glass, Lensa Navigasi 3D Refraktif, Settings
                    Serene Pastel Light Mode, &amp; Cek Pembaruan GitHub Releases.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 shrink-0">
                <a
                  href="https://t.me/noctycomunity"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-[#FFFFFF] dark:bg-white dark:text-[#0B0B0D] dark:hover:bg-white/90 text-[13px] sm:text-xs font-semibold active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] shadow-[0_6px_18px_rgba(0,122,255,0.24)] dark:shadow-sm"
                >
                  <ExternalLink className="w-3.5 h-3.5" strokeWidth={2} />
                  <span>Komunitas Telegram: t.me/noctycomunity</span>
                </a>

                <button
                  type="button"
                  onClick={() => setIsAboutModalOpen(false)}
                  className="w-full py-2 rounded-full text-xs font-medium text-white/65 hover:text-white hover:bg-black/[0.06] dark:hover:bg-white/[0.06] active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
