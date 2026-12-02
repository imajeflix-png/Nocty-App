import React, { useCallback, useEffect, useState } from 'react';
import {
  Battery,
  Check,
  ChevronRight,
  Eye,
  Fingerprint,
  Layers,
  Lock,
  MessageCircle,
  Minus,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shield,
  ShieldCheck,
  Signal,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Smartphone,
  Wifi,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import {
  IslandShape,
  IslandStyle,
  LockScreenMode,
  useSettings,
} from '../context/SettingsContext';
import { useModalTransition } from '../hooks/useModalTransition';
import { NativeDeviceBrandInfo, isNativeAndroidRuntime } from '../utils/noctyNativeBridge';

const DEFAULT_BRAND_INFO: NativeDeviceBrandInfo = {
  manufacturer: 'Android',
  label: 'Perangkat Android',
  guide: "Aktifkan 'Izinkan aktivitas latar belakang' pada pengaturan baterai aplikasi.",
  batteryExempt: false,
};

function readBrandInfoFromBridge(): NativeDeviceBrandInfo {
  if (typeof window === 'undefined') return DEFAULT_BRAND_INFO;
  try {
    const raw = window.NoctyNative?.getDeviceBrandInfoJson?.();
    if (typeof raw === 'string' && raw.trim().startsWith('{')) {
      const parsed = JSON.parse(raw) as Partial<NativeDeviceBrandInfo>;
      return {
        manufacturer:
          typeof parsed.manufacturer === 'string' && parsed.manufacturer
            ? parsed.manufacturer
            : 'Android',
        label:
          typeof parsed.label === 'string' && parsed.label
            ? parsed.label
            : 'Perangkat Android',
        guide:
          typeof parsed.guide === 'string' && parsed.guide
            ? parsed.guide
            : DEFAULT_BRAND_INFO.guide,
        batteryExempt: Boolean(parsed.batteryExempt),
      };
    }
  } catch {
    // Fallback to default brand info
  }
  return DEFAULT_BRAND_INFO;
}

export const IslandAndLockSettingsSection: React.FC = () => {
  const {
    settings,
    permissions,
    setIslandShapeAndStyle,
    nudgeIslandHorizontal,
    setLockScreenMode,
    openLockScreenPreview,
    openBrandBatteryProtection,
    openAccessibilityPermissionSettings,
  } = useSettings();
  const {
    currentTrack,
    isPlaying,
    togglePlayPause,
    playNext,
    playPrev,
    ambientPalette,
    pushToast,
  } = usePlayer();

  const [isWebLockPreviewOpen, setIsWebLockPreviewOpen] = useState(false);
  const [brandInfo, setBrandInfo] = useState<NativeDeviceBrandInfo>(() => readBrandInfoFromBridge());
  const lockPreviewTransition = useModalTransition(isWebLockPreviewOpen);

  const refreshBrandInfo = useCallback(async () => {
    if (typeof window === 'undefined') return;
    try {
      const raw = await Promise.resolve(window.NoctyNative?.getDeviceBrandInfoJson?.() || '{}');
      const parsed = JSON.parse(typeof raw === 'string' ? raw : '{}') as Partial<NativeDeviceBrandInfo>;
      if (parsed && (parsed.label || parsed.manufacturer || parsed.guide)) {
        setBrandInfo({
          manufacturer:
            typeof parsed.manufacturer === 'string' && parsed.manufacturer
              ? parsed.manufacturer
              : 'Android',
          label:
            typeof parsed.label === 'string' && parsed.label
              ? parsed.label
              : 'Perangkat Android',
          guide:
            typeof parsed.guide === 'string' && parsed.guide
              ? parsed.guide
              : DEFAULT_BRAND_INFO.guide,
          batteryExempt: Boolean(parsed.batteryExempt),
        });
      }
    } catch {
      // Keep previous/default brand info
    }
  }, []);

  useEffect(() => {
    void refreshBrandInfo();
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshBrandInfo();
      }
    };
    document.addEventListener('visibilitychange', onFocusOrVisible);
    window.addEventListener('focus', onFocusOrVisible);
    return () => {
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.removeEventListener('focus', onFocusOrVisible);
    };
  }, [refreshBrandInfo]);

  const isGlassStyle = settings.islandStyle === 'glass';
  const { primary, secondary } = ambientPalette;

  const previewTitle = currentTrack?.title || 'Midnight City';
  const previewArtist = currentTrack?.artist || 'Nocty Mix';
  const previewCover = currentTrack?.coverUrl || '';

  const handleSelectShape = (shape: IslandShape) => {
    setIslandShapeAndStyle(shape, settings.islandStyle);
    pushToast(
      shape === 'pill'
        ? 'Dynamic Island: Model A (Kapsul Punch-Hole)'
        : 'Dynamic Island: Model B (Menyatu Bezel Notch)',
      'info'
    );
  };

  const handleSelectMaterial = (style: IslandStyle) => {
    setIslandShapeAndStyle(settings.islandShape, style);
    pushToast(
      style === 'glass'
        ? 'Material Kartu: Liquid Glass Blur'
        : 'Material Kartu: Hitam OLED',
      'info'
    );
  };

  const handleNudge = (delta: number) => {
    nudgeIslandHorizontal(delta);
  };

  const handleSelectLockMode = (mode: LockScreenMode) => {
    setLockScreenMode(mode);
    pushToast(
      mode === 'floating'
        ? 'Pemutar Layar Kunci: Floating Glass Card'
        : 'Pemutar Layar Kunci: Bawaan Sistem',
      'info'
    );
  };

  const handleOpenAccessibility = async () => {
    const res = await openAccessibilityPermissionSettings();
    if (res === 'opened') {
      pushToast('Aktifkan Layanan Aksesibilitas Nocty untuk Island & Kartu Kaca', 'info');
    } else {
      pushToast('Buka menu Aksesibilitas di APK Android Nocty', 'info');
    }
  };

  const handleOpenLockPreview = async () => {
    const res = await openLockScreenPreview();
    if (res === 'web-fallback') {
      setIsWebLockPreviewOpen(true);
    }
  };

  const handleOpenBrandProtection = async () => {
    const res = await openBrandBatteryProtection();
    if (res === 'opened') {
      pushToast(`Membuka perlindungan latar belakang (${brandInfo.label})...`, 'info');
    } else {
      pushToast('Gunakan APK Android Nocty untuk membuka pengaturan baterai perangkat', 'info');
    }
  };

  const islandShellSurfaceClass = isGlassStyle
    ? 'backdrop-blur-xl bg-white/12 border border-white/25 shadow-[0_10px_24px_rgba(0,0,0,0.45)]'
    : 'bg-[#000000] border border-white/20 shadow-[0_10px_26px_rgba(0,0,0,0.75)]';

  const clampedMockupOffsetPx = Math.max(-14, Math.min(14, Math.round(settings.islandOffsetX * 0.45)));
  const isAccessibilityGranted = permissions.accessibility === 'granted';
  const isBatteryProtected =
    brandInfo.batteryExempt || permissions.batteryOptimization === 'granted';
  const isNativeApk = permissions.isNativeAndroid || isNativeAndroidRuntime();

  return (
    <>
      {/* 1. Pengaturan Dynamic Island (Kartu Perbandingan Mockup HP Beranimasi) */}
      <section className="space-y-1.5">
        <h2 className="px-3 text-[11px] font-semibold uppercase tracking-wider text-white/45">
          Gaya Dynamic Island &amp; Status Bar
        </h2>

        <div className="ios-liquid-glass rounded-[22px] p-3.5 sm:p-4 space-y-3.5">
          {/* Grid 2 Kolom: Model A (Kapsul Punch-Hole) vs Model B (Menyatu Bezel Notch) */}
          <div className="grid grid-cols-2 gap-3 items-stretch">
            {/* MODEL A: KAPSUL PUNCH-HOLE */}
            <button
              type="button"
              onClick={() => handleSelectShape('pill')}
              aria-pressed={settings.islandShape === 'pill'}
              className={`group relative text-left rounded-[20px] p-2.5 flex flex-col gap-2.5 transition-all duration-200 cursor-pointer active:scale-[0.985] ${
                settings.islandShape === 'pill'
                  ? 'bg-[#007AFF]/[0.14] dark:bg-white/[0.08] border border-[#007AFF]/70 dark:border-white/45 ring-2 ring-[#007AFF]/35 dark:ring-white/25 shadow-[0_0_24px_rgba(0,122,255,0.24)] dark:shadow-[0_0_24px_rgba(255,255,255,0.12)]'
                  : 'bg-black/20 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.09] hover:border-white/25'
              }`}
            >
              <div className="on-artwork relative w-full h-[164px] rounded-[18px] overflow-hidden bg-[#09090D] border-[2px] border-white/20 shadow-inner">
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background: `radial-gradient(circle at 25% 30%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.58), transparent 62%), radial-gradient(circle at 80% 72%, rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.52), transparent 60%), linear-gradient(180deg, #101320 0%, #09090D 100%)`,
                  }}
                />

                {/* Status Bar: 09:41 + Sinyal & Baterai */}
                <div className="relative z-10 flex items-center justify-between px-2.5 pt-1.5 text-[9px] font-semibold text-white/90">
                  <span className="font-mono-tabular tracking-tight">09:41</span>
                  <div className="flex items-center gap-1 text-white/85">
                    <Signal className="w-2.5 h-2.5" strokeWidth={2.2} />
                    <Wifi className="w-2.5 h-2.5" strokeWidth={2.2} />
                    <Battery className="w-3 h-3" strokeWidth={2.1} />
                  </div>
                </div>

                {/* Animated Punch-Hole Island */}
                <div
                  className="absolute inset-x-0 top-0 flex justify-center pointer-events-none z-20"
                  style={{ transform: `translate3d(${clampedMockupOffsetPx}px, 0, 0)` }}
                >
                  <div className="relative w-[124px] h-[54px]">
                    <div
                      className={`animate-mockup-pill-box absolute inset-0 ${islandShellSurfaceClass}`}
                    />

                    {/* Compact Punch-Hole Overlay */}
                    <div className="animate-mockup-pill-compact absolute top-[5px] left-1/2 -translate-x-1/2 w-[58px] h-[18px] flex items-center justify-between px-1.5">
                      <span className="w-2.5 h-2.5 rounded-[4px] bg-gradient-to-br from-sky-400 to-indigo-500 shrink-0" />
                      <span className="w-2 h-2 rounded-full bg-[#15151A] ring-1 ring-white/20 shrink-0" />
                      <span className="flex items-end gap-[1.5px] h-2.5 shrink-0">
                        <span className="w-[1.5px] h-1.5 rounded-full bg-emerald-300" />
                        <span className="w-[1.5px] h-2.5 rounded-full bg-emerald-400" />
                        <span className="w-[1.5px] h-1 rounded-full bg-emerald-300" />
                      </span>
                    </div>

                    {/* Expanded Mini Player Overlay */}
                    <div className="animate-mockup-pill-expanded absolute top-[18px] inset-x-0 h-[54px] px-2.5 py-2 flex flex-col justify-between">
                      <div className="flex items-center gap-2">
                        {previewCover ? (
                          <img
                            src={previewCover}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-6 h-6 rounded-[6px] object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-6 h-6 rounded-[6px] bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center shrink-0">
                            <Music className="w-3 h-3 text-white" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-[9px] font-semibold text-white truncate leading-tight">
                            {previewTitle}
                          </p>
                          <p className="text-[7.5px] text-white/65 truncate leading-tight">
                            {previewArtist}
                          </p>
                        </div>
                        <Pause className="w-3 h-3 text-white shrink-0" />
                      </div>
                      <div className="h-[2.5px] w-full rounded-full bg-white/20 overflow-hidden">
                        <div className="h-full w-2/3 rounded-full bg-white" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom app icons hint */}
                <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between opacity-45">
                  <div className="w-5 h-5 rounded-lg bg-white/15" />
                  <div className="w-5 h-5 rounded-lg bg-white/15" />
                  <div className="w-5 h-5 rounded-lg bg-white/15" />
                  <div className="w-5 h-5 rounded-lg bg-white/15" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-1.5 px-0.5">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">Model A · Kapsul</p>
                  <p className="text-[10.5px] text-white/55 truncate">Punch-Hole mengambang</p>
                </div>
                {settings.islandShape === 'pill' && (
                  <span className="w-5 h-5 rounded-full bg-[#007AFF] dark:bg-white text-white dark:text-[#0B0B0D] flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" strokeWidth={2.5} />
                  </span>
                )}
              </div>
            </button>

            {/* MODEL B: MENYATU BEZEL (NOTCH) */}
            <button
              type="button"
              onClick={() => handleSelectShape('notch')}
              aria-pressed={settings.islandShape === 'notch'}
              className={`group relative text-left rounded-[20px] p-2.5 flex flex-col gap-2.5 transition-all duration-200 cursor-pointer active:scale-[0.985] ${
                settings.islandShape === 'notch'
                  ? 'bg-[#007AFF]/[0.14] dark:bg-white/[0.08] border border-[#007AFF]/70 dark:border-white/45 ring-2 ring-[#007AFF]/35 dark:ring-white/25 shadow-[0_0_24px_rgba(0,122,255,0.24)] dark:shadow-[0_0_24px_rgba(255,255,255,0.12)]'
                  : 'bg-black/20 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.09] hover:border-white/25'
              }`}
            >
              <div className="on-artwork relative w-full h-[164px] rounded-[18px] overflow-hidden bg-[#09090D] border-[2px] border-white/20 shadow-inner">
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background: `radial-gradient(circle at 75% 28%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.58), transparent 62%), radial-gradient(circle at 22% 76%, rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.52), transparent 60%), linear-gradient(180deg, #101320 0%, #09090D 100%)`,
                  }}
                />

                {/* Status Bar: 09:41 + Sinyal & Baterai */}
                <div className="relative z-10 flex items-center justify-between px-2.5 pt-1.5 text-[9px] font-semibold text-white/90">
                  <span className="font-mono-tabular tracking-tight">09:41</span>
                  <div className="flex items-center gap-1 text-white/85">
                    <Signal className="w-2.5 h-2.5" strokeWidth={2.2} />
                    <Wifi className="w-2.5 h-2.5" strokeWidth={2.2} />
                    <Battery className="w-3 h-3" strokeWidth={2.1} />
                  </div>
                </div>

                {/* Animated Bezel Notch */}
                <div
                  className="absolute inset-x-0 top-0 flex justify-center pointer-events-none z-20"
                  style={{ transform: `translate3d(${clampedMockupOffsetPx}px, 0, 0)` }}
                >
                  <div className="relative w-[126px] h-[58px]">
                    <div
                      className={`animate-mockup-notch-box absolute inset-0 rounded-t-none rounded-b-[15px] ${islandShellSurfaceClass}`}
                    />

                    <div className="animate-mockup-notch-compact absolute top-0 left-1/2 -translate-x-1/2 w-[66px] h-[17px] flex items-center justify-between px-2">
                      <span className="w-2 h-2 rounded-full bg-[#15151A] ring-1 ring-white/20 shrink-0" />
                      <span className="flex items-end gap-[1.5px] h-2.5 shrink-0">
                        <span className="w-[1.5px] h-1.5 rounded-full bg-emerald-300" />
                        <span className="w-[1.5px] h-2.5 rounded-full bg-emerald-400" />
                        <span className="w-[1.5px] h-1 rounded-full bg-emerald-300" />
                      </span>
                    </div>

                    <div className="animate-mockup-notch-content absolute top-0 inset-x-0 h-[58px] px-2.5 pt-2 pb-2 flex flex-col justify-between">
                      <div className="flex items-center gap-2">
                        {previewCover ? (
                          <img
                            src={previewCover}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-6 h-6 rounded-[6px] object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-6 h-6 rounded-[6px] bg-gradient-to-br from-rose-400 to-amber-500 flex items-center justify-center shrink-0">
                            <Music className="w-3 h-3 text-white" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-[9px] font-semibold text-white truncate leading-tight">
                            {previewTitle}
                          </p>
                          <p className="text-[7.5px] text-white/65 truncate leading-tight">
                            {previewArtist}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-white/90">
                        <div className="h-[2.5px] flex-1 rounded-full bg-white/20 overflow-hidden">
                          <div className="h-full w-1/2 rounded-full bg-white" />
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <SkipBack className="w-2.5 h-2.5" />
                          <Pause className="w-2.5 h-2.5" />
                          <SkipForward className="w-2.5 h-2.5" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom app icons hint */}
                <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between opacity-45">
                  <div className="w-5 h-5 rounded-lg bg-white/15" />
                  <div className="w-5 h-5 rounded-lg bg-white/15" />
                  <div className="w-5 h-5 rounded-lg bg-white/15" />
                  <div className="w-5 h-5 rounded-lg bg-white/15" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-1.5 px-0.5">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">Model B · Bezel</p>
                  <p className="text-[10.5px] text-white/55 truncate">Poni menyatu di atas</p>
                </div>
                {settings.islandShape === 'notch' && (
                  <span className="w-5 h-5 rounded-full bg-[#007AFF] dark:bg-white text-white dark:text-[#0B0B0D] flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" strokeWidth={2.5} />
                  </span>
                )}
              </div>
            </button>
          </div>

          {/* Pemilih Material Kartu Expanded (Live-Linked ke Preview) */}
          <div className="space-y-2 pt-0.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Layers className="w-4 h-4 text-[#007AFF] dark:text-white/75 shrink-0" strokeWidth={1.85} />
                <span className="text-xs font-semibold text-white truncate">
                  Material Kartu Expanded
                </span>
              </div>
              <span className="text-[11px] text-white/55 shrink-0">
                {isGlassStyle ? 'Liquid Glass Blur' : 'Hitam OLED'}
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="Material Kartu Expanded Dynamic Island"
              className="grid grid-cols-2 p-1 rounded-full bg-[#E9EDF5] dark:bg-black/35 border border-slate-200/70 dark:border-white/[0.09]"
            >
              {(
                [
                  { id: 'oled', label: 'Hitam OLED' },
                  { id: 'glass', label: 'Liquid Glass Blur' },
                ] as const
              ).map((opt) => {
                const active = settings.islandStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => handleSelectMaterial(opt.id)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap active:scale-[0.96] transition-all duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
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

          {/* Kalibrasi Posisi Kamera + Catatan Tahan & Geser */}
          <div className="pt-2.5 border-t border-slate-200/60 dark:border-white/[0.07] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <SlidersHorizontal
                  className="w-4 h-4 text-[#007AFF] dark:text-white/75 shrink-0"
                  strokeWidth={1.85}
                />
                <div className="min-w-0">
                  <span className="block text-xs font-semibold text-white truncate">
                    Kalibrasi Posisi Kamera
                  </span>
                  <span className="block font-mono-tabular text-[11px] text-white/55">
                    Offset horizontal:{' '}
                    {settings.islandOffsetX > 0 ? `+${settings.islandOffsetX}` : settings.islandOffsetX}
                    px
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  aria-label="Geser posisi Dynamic Island ke kiri 4px"
                  onClick={() => handleNudge(-4)}
                  className="min-h-[40px] min-w-[44px] px-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-semibold text-white flex items-center justify-center gap-0.5 active:scale-[0.96] transition-transform cursor-pointer whitespace-nowrap"
                >
                  <Minus className="w-3 h-3" strokeWidth={2.2} />
                  <span>4px</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleNudge(0)}
                  className="min-h-[40px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-semibold text-white/90 flex items-center gap-1.5 active:scale-[0.96] transition-transform cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" strokeWidth={2} />
                  <span>Reset Tengah</span>
                </button>
                <button
                  type="button"
                  aria-label="Geser posisi Dynamic Island ke kanan 4px"
                  onClick={() => handleNudge(4)}
                  className="min-h-[40px] min-w-[44px] px-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-semibold text-white flex items-center justify-center gap-0.5 active:scale-[0.96] transition-transform cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" strokeWidth={2.2} />
                  <span>4px</span>
                </button>
              </div>
            </div>

            <p className="text-[11px] text-white/55 leading-relaxed px-0.5">
              Tips: Kamu juga dapat menahan &amp; menggeser kapsul langsung di status bar untuk
              menyesuaikan posisi kamera secara bebas.
            </p>
          </div>
        </div>
      </section>

      {/* 2. Pemutar Layar Kunci (2 Pilihan: Bawaan Sistem vs Floating Glass Card) */}
      <section className="space-y-1.5">
        <h2 className="px-3 text-[11px] font-semibold uppercase tracking-wider text-white/45">
          Pemutar Layar Kunci
        </h2>

        <div className="ios-liquid-glass rounded-[22px] p-3.5 sm:p-4 space-y-3.5">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-[#007AFF] dark:text-white/80 shrink-0" strokeWidth={1.85} />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">Gaya Kontrol di Layar Kunci</p>
              <p className="text-[11px] text-white/55">
                Pilih kartu media standar OS atau Floating Glass Card tanpa menutupi jam &amp; sidik jari
              </p>
            </div>
          </div>

          {/* 2 Kartu Pilihan Mode Layar Kunci */}
          <div className="grid grid-cols-2 gap-3 items-stretch">
            {/* PILIHAN 1: BAWAAN SISTEM */}
            <button
              type="button"
              onClick={() => handleSelectLockMode('system')}
              aria-pressed={settings.lockMode === 'system'}
              className={`text-left rounded-[20px] p-2.5 flex flex-col gap-2 transition-all duration-200 cursor-pointer active:scale-[0.985] ${
                settings.lockMode === 'system'
                  ? 'bg-[#007AFF]/[0.14] dark:bg-white/[0.08] border border-[#007AFF]/70 dark:border-white/45 ring-2 ring-[#007AFF]/35 dark:ring-white/25 shadow-[0_0_24px_rgba(0,122,255,0.22)] dark:shadow-[0_0_24px_rgba(255,255,255,0.12)]'
                  : 'bg-black/20 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.09] hover:border-white/25'
              }`}
            >
              <div className="on-artwork relative w-full h-[180px] rounded-[16px] overflow-hidden bg-[#0A0A0F] border border-white/15 p-2.5 flex flex-col justify-between">
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background: `radial-gradient(circle at 25% 25%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.45), transparent 58%), #0B0C11`,
                  }}
                />

                {/* Jam OS */}
                <div className="relative z-10 text-center pt-1">
                  <p className="font-display font-mono-tabular text-[24px] font-bold leading-none text-white tracking-tight">
                    09:41
                  </p>
                  <p className="text-[8px] text-white/70 mt-0.5">Sen, 1 Des</p>
                </div>

                {/* Native OS Media Card + HD Cover */}
                <div className="relative z-10 rounded-[12px] overflow-hidden bg-[#17181E]/95 border border-white/15 p-2 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    {previewCover ? (
                      <img
                        src={previewCover}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-7 h-7 rounded-[6px] object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-7 h-7 rounded-[6px] bg-gradient-to-br from-slate-600 to-slate-800 flex items-center justify-center shrink-0">
                        <Music className="w-3.5 h-3.5 text-white" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[8.5px] font-semibold text-white truncate">{previewTitle}</p>
                      <p className="text-[7px] text-white/60 truncate">{previewArtist}</p>
                    </div>
                  </div>
                  <div className="h-[2.5px] w-full rounded-full bg-white/20 overflow-hidden">
                    <div className="h-full w-2/5 rounded-full bg-white" />
                  </div>
                  <div className="flex items-center justify-between px-1 text-white/85">
                    <SkipBack className="w-2.5 h-2.5" />
                    <Pause className="w-2.5 h-2.5" />
                    <SkipForward className="w-2.5 h-2.5" />
                  </div>
                </div>

                {/* Notifikasi OS ringkas + Sidik jari */}
                <div className="relative z-10 flex items-center justify-center pb-0.5 text-white/45">
                  <Fingerprint className="w-4 h-4" strokeWidth={1.6} />
                </div>
              </div>

              <div className="flex items-center justify-between gap-1.5 px-0.5">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">Bawaan Sistem</p>
                  <p className="text-[10.5px] text-white/55 truncate">Kartu media OS &amp; HD</p>
                </div>
                {settings.lockMode === 'system' && (
                  <span className="w-5 h-5 rounded-full bg-[#007AFF] dark:bg-white text-white dark:text-[#0B0B0D] flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" strokeWidth={2.5} />
                  </span>
                )}
              </div>
            </button>

            {/* PILIHAN 2: FLOATING GLASS CARD */}
            <button
              type="button"
              onClick={() => handleSelectLockMode('floating')}
              aria-pressed={settings.lockMode === 'floating'}
              className={`text-left rounded-[20px] p-2.5 flex flex-col gap-2 transition-all duration-200 cursor-pointer active:scale-[0.985] ${
                settings.lockMode === 'floating'
                  ? 'bg-[#007AFF]/[0.14] dark:bg-white/[0.08] border border-[#007AFF]/70 dark:border-white/45 ring-2 ring-[#007AFF]/35 dark:ring-white/25 shadow-[0_0_24px_rgba(0,122,255,0.22)] dark:shadow-[0_0_24px_rgba(255,255,255,0.12)]'
                  : 'bg-black/20 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.09] hover:border-white/25'
              }`}
            >
              <div className="on-artwork relative w-full h-[180px] rounded-[16px] overflow-hidden bg-[#0A0A0F] border border-white/15 p-2.5 flex flex-col justify-between">
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background: `radial-gradient(circle at 72% 28%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.58), transparent 60%), radial-gradient(circle at 25% 75%, rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.48), transparent 62%), #0A0A10`,
                  }}
                />

                {/* Jam Lockscreen Tetap Terlihat */}
                <div className="relative z-10 text-center pt-0.5">
                  <p className="font-display font-mono-tabular text-[22px] font-bold leading-none text-white tracking-tight">
                    09:41
                  </p>
                  <p className="text-[7.5px] text-white/75 mt-0.5">Sen, 1 Des</p>
                </div>

                {/* Floating iOS Frosted Glass Card */}
                <div className="relative z-10 rounded-[13px] backdrop-blur-xl bg-white/15 border border-white/30 p-2 space-y-1.5 shadow-[0_8px_20px_rgba(0,0,0,0.4)]">
                  <div className="flex items-center gap-1.5">
                    {previewCover ? (
                      <img
                        src={previewCover}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded-[6px] object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-6 h-6 rounded-[6px] bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center shrink-0">
                        <Music className="w-3 h-3 text-white" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[8.5px] font-semibold text-white truncate">{previewTitle}</p>
                      <p className="text-[7px] text-white/70 truncate">{previewArtist}</p>
                    </div>
                  </div>
                  <div className="h-[2.5px] w-full rounded-full bg-white/25 overflow-hidden">
                    <div className="h-full w-1/3 rounded-full bg-white" />
                  </div>
                  <div className="flex items-center justify-center gap-3.5 text-white">
                    <SkipBack className="w-2.5 h-2.5" />
                    <Pause className="w-2.5 h-2.5" />
                    <SkipForward className="w-2.5 h-2.5" />
                  </div>
                </div>

                {/* Notifikasi WA/IG + Sidik Jari Tetap Terlihat Bersih */}
                <div className="relative z-10 flex items-center justify-between px-1">
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white/12 text-[7px] text-white/85">
                    <MessageCircle className="w-2 h-2 text-emerald-300" />
                    <span>WA · IG</span>
                  </span>
                  <Fingerprint className="w-3.5 h-3.5 text-white/70" strokeWidth={1.7} />
                </div>
              </div>

              <div className="flex items-center justify-between gap-1.5 px-0.5">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">Floating Glass Card</p>
                  <p className="text-[10.5px] text-white/55 truncate">Aman jam &amp; sidik jari</p>
                </div>
                {settings.lockMode === 'floating' && (
                  <span className="w-5 h-5 rounded-full bg-[#007AFF] dark:bg-white text-white dark:text-[#0B0B0D] flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" strokeWidth={2.5} />
                  </span>
                )}
              </div>
            </button>
          </div>

          {/* Tombol Pratinjau Kartu Kaca */}
          <button
            type="button"
            onClick={handleOpenLockPreview}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-[#FFFFFF] dark:bg-white dark:text-[#0B0B0D] dark:hover:bg-white/90 text-xs font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-all cursor-pointer shadow-[0_6px_18px_rgba(0,122,255,0.22)] dark:shadow-none"
          >
            <Eye className="w-4 h-4 shrink-0" strokeWidth={2} />
            <span>Pratinjau Kartu Kaca</span>
          </button>
        </div>
      </section>

      {/* 3. Nocty Shield (Perlindungan Latar Belakang Multi-Merek HP) & Layanan Aksesibilitas */}
      <section className="space-y-1.5">
        <h2 className="px-3 text-[11px] font-semibold uppercase tracking-wider text-white/45">
          Nocty Shield &amp; Layanan Aksesibilitas
        </h2>

        <div className="ios-liquid-glass rounded-[22px] p-3.5 sm:p-4 space-y-3">
          {/* Brand Detected Card + Protection Guide */}
          <div className="rounded-[16px] bg-black/15 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.09] p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#007AFF]/15 dark:bg-white/[0.08] border border-[#007AFF]/30 dark:border-white/[0.12] flex items-center justify-center shrink-0 mt-0.5">
                  <Shield className="w-4 h-4 text-[#007AFF] dark:text-white" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-white">
                      {isNativeApk ? brandInfo.label : 'Perlindungan Multi-Merek HP'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${
                        isBatteryProtected
                          ? 'bg-[#34C759]/18 text-[#34C759]'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {isBatteryProtected ? 'Terlindungi' : 'Perlu Izin'}
                    </span>
                  </div>
                  <p className="text-[11px] text-white/60 leading-relaxed mt-1">
                    {brandInfo.guide}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleOpenBrandProtection}
              className="w-full min-h-[44px] px-4 py-2 rounded-full bg-white/[0.09] hover:bg-white/[0.15] border border-white/[0.14] text-xs font-semibold text-white inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
            >
              <Smartphone className="w-4 h-4 text-[#007AFF] dark:text-white/85 shrink-0" strokeWidth={1.9} />
              <span>Aktifkan Perlindungan Latar Belakang</span>
            </button>
          </div>

          {/* Layanan Aksesibilitas Status Button */}
          <button
            type="button"
            onClick={handleOpenAccessibility}
            className="w-full min-h-[52px] px-3.5 py-2.5 rounded-2xl bg-black/15 dark:bg-white/[0.04] hover:bg-black/20 dark:hover:bg-white/[0.07] border border-slate-200/70 dark:border-white/[0.09] flex items-center justify-between gap-3 text-left active:scale-[0.985] transition-transform cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck
                className={`w-[18px] h-[18px] shrink-0 ${
                  isAccessibilityGranted
                    ? 'text-[#34C759]'
                    : 'text-[#007AFF] dark:text-white/75'
                }`}
                strokeWidth={1.85}
              />
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-white truncate">
                  Layanan Aksesibilitas
                </span>
                <span className="block text-[11px] text-white/55 truncate">
                  {isAccessibilityGranted
                    ? 'Aktif · Dynamic Island & Floating Lock Card siap'
                    : 'Aktifkan agar Island & Kartu Kaca tampil stabil di atas layar'}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`text-[11px] font-semibold whitespace-nowrap ${
                  isAccessibilityGranted ? 'text-[#34C759]' : 'text-[#007AFF] dark:text-white/75'
                }`}
              >
                {isAccessibilityGranted ? 'Aktif' : 'Atur'}
              </span>
              <ChevronRight className="w-4 h-4 text-white/40" strokeWidth={1.8} />
            </div>
          </button>
        </div>
      </section>

      {/* Web Interactive Fallback Modal untuk Pratinjau Kartu Kaca */}
      {lockPreviewTransition.shouldRender && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau Kartu Kaca Layar Kunci"
          onClick={() => setIsWebLockPreviewOpen(false)}
          className={`fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md ${lockPreviewTransition.backdropClass}`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`on-artwork relative w-full max-w-[320px] h-[580px] max-h-[84dvh] rounded-[36px] border-2 border-white/25 overflow-hidden bg-[#0A0A0E] flex flex-col justify-between p-5 shadow-2xl ${lockPreviewTransition.panelClass}`}
          >
            {previewCover && (
              <img
                src={previewCover}
                alt=""
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-40 blur-2xl scale-110 pointer-events-none"
              />
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/30 to-black/75 pointer-events-none"
            />

            <button
              type="button"
              onClick={() => setIsWebLockPreviewOpen(false)}
              aria-label="Tutup pratinjau kartu kaca"
              className="absolute top-4 right-4 z-20 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white active:scale-[0.95] transition-transform cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={2} />
            </button>

            <div className="relative z-10 text-center pt-5">
              <p className="font-display font-mono-tabular text-5xl font-bold text-white tracking-tight">
                09:41
              </p>
              <p className="text-xs text-white/80 mt-1">Sen, 1 Des</p>
            </div>

            {/* Floating Glass Card Preview */}
            <div className="relative z-10 rounded-[26px] backdrop-blur-2xl bg-white/14 border border-white/28 p-4 space-y-3.5 my-auto shadow-[0_18px_40px_rgba(0,0,0,0.45)]">
              <div className="flex items-center gap-3">
                {previewCover ? (
                  <img
                    src={previewCover}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-13 h-13 rounded-[14px] object-cover shrink-0"
                  />
                ) : (
                  <div className="w-13 h-13 rounded-[14px] bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center shrink-0">
                    <Music className="w-6 h-6 text-white" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white truncate">{previewTitle}</p>
                  <p className="text-xs text-white/70 truncate">{previewArtist}</p>
                </div>
              </div>

              <div className="space-y-1">
                <div className="h-1 w-full rounded-full bg-white/25 overflow-hidden">
                  <div className="h-full w-1/3 rounded-full bg-white" />
                </div>
                <div className="flex items-center justify-between font-mono-tabular text-[11px] text-white/70">
                  <span>0:51</span>
                  <span>-4:45</span>
                </div>
              </div>

              <div className="flex items-center justify-center gap-8 text-white">
                <button type="button" onClick={playPrev} aria-label="Lagu sebelumnya" className="cursor-pointer">
                  <SkipBack className="w-5 h-5" />
                </button>
                <button type="button" onClick={togglePlayPause} aria-label="Putar atau jeda" className="cursor-pointer">
                  {isPlaying ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7" />}
                </button>
                <button type="button" onClick={playNext} aria-label="Lagu berikutnya" className="cursor-pointer">
                  <SkipForward className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="relative z-10 space-y-2.5">
              <div className="rounded-2xl backdrop-blur-md bg-white/10 border border-white/15 px-3 py-2 flex items-center justify-between text-[11px] text-white/85">
                <span className="inline-flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Notifikasi &amp; jam tetap aman terlihat</span>
                </span>
                <Fingerprint className="w-4 h-4 text-white/75" />
              </div>

              <button
                type="button"
                onClick={() => setIsWebLockPreviewOpen(false)}
                className="w-full text-center text-[11px] font-medium text-white/70 hover:text-white py-1.5 cursor-pointer"
              >
                Ketuk untuk tutup pratinjau
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
