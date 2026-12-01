import React, { useState } from 'react';
import {
  Battery,
  Check,
  ChevronRight,
  Eye,
  Layers,
  Lock,
  Minus,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Signal,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Wifi,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import {
  IslandShape,
  IslandStyle,
  LockScreenTheme,
  useSettings,
} from '../context/SettingsContext';
import { useModalTransition } from '../hooks/useModalTransition';
import { IosLiquidGlassSwitch } from './IosLiquidGlassSwitch';

export const IslandAndLockSettingsSection: React.FC = () => {
  const {
    settings,
    permissions,
    setIslandShapeAndStyle,
    nudgeIslandHorizontal,
    setLockScreenSettings,
    openLockScreenPreview,
    openAccessibilityPermissionSettings,
  } = useSettings();
  const {
    currentTrack,
    queueIds,
    trackRegistry,
    isPlaying,
    togglePlayPause,
    playNext,
    playPrev,
    ambientPalette,
    pushToast,
  } = usePlayer();

  const [isWebLockPreviewOpen, setIsWebLockPreviewOpen] = useState(false);
  const lockPreviewTransition = useModalTransition(isWebLockPreviewOpen);

  const isGlassStyle = settings.islandStyle === 'glass';
  const { primary, secondary } = ambientPalette;

  const previewTitle = currentTrack?.title || 'Midnight City';
  const previewArtist = currentTrack?.artist || 'Nocty Mix';
  const previewCover = currentTrack?.coverUrl || '';

  const resolvedQueueCovers = React.useMemo(() => {
    const list = queueIds
      .map((id) => trackRegistry[id])
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
    if (list.length >= 3 && currentTrack) {
      const idx = list.findIndex((t) => t.id === currentTrack.id);
      if (idx !== -1) {
        const prev = list[(idx - 1 + list.length) % list.length];
        const next = list[(idx + 1) % list.length];
        return {
          prevCover: prev?.coverUrl || previewCover,
          currCover: currentTrack.coverUrl || previewCover,
          nextCover: next?.coverUrl || previewCover,
        };
      }
    }
    return {
      prevCover: list[0]?.coverUrl || previewCover,
      currCover: previewCover,
      nextCover: list[1]?.coverUrl || previewCover,
    };
  }, [currentTrack, previewCover, queueIds, trackRegistry]);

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

  const handleToggleCustomLock = () => {
    const nextEnabled = !settings.customLockEnabled;
    setLockScreenSettings(nextEnabled, settings.lockTheme);
    pushToast(
      nextEnabled ? 'Layar Kunci Kustom Nocty aktif' : 'Layar Kunci Kustom Nocty dimatikan',
      nextEnabled ? 'success' : 'info'
    );
  };

  const handleSelectLockTheme = (theme: LockScreenTheme) => {
    setLockScreenSettings(settings.customLockEnabled, theme);
    pushToast(
      theme === 'coverflow'
        ? 'Tema Layar Kunci: 3D Cover Flow'
        : 'Tema Layar Kunci: Kartu Kaca iOS',
      'info'
    );
  };

  const handleOpenAccessibility = async () => {
    const res = await openAccessibilityPermissionSettings();
    if (res === 'opened') {
      pushToast('Aktifkan layanan aksesibilitas Nocty untuk Status Bar', 'info');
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

  const islandShellSurfaceClass = isGlassStyle
    ? 'backdrop-blur-xl bg-white/10 border border-white/25 shadow-[0_10px_24px_rgba(0,0,0,0.45)]'
    : 'bg-[#000000] border border-white/20 shadow-[0_10px_26px_rgba(0,0,0,0.75)]';

  const clampedMockupOffsetPx = Math.max(-14, Math.min(14, Math.round(settings.islandOffsetX * 0.45)));
  const isAccessibilityGranted = permissions.accessibility === 'granted';

  return (
    <>
      {/* Dynamic Island Studio: Perbandingan Model A vs Model B + Material + Kalibrasi */}
      <section className="space-y-1.5">
        <h2 className="px-3 text-[11px] font-semibold uppercase tracking-wider text-white/45">
          Gaya Dynamic Island &amp; Status Bar
        </h2>

        <div className="ios-liquid-glass rounded-[22px] p-3.5 sm:p-4 space-y-3.5">
          {/* 1. Grid 2 Kolom: Model A (Punch-Hole Pill) vs Model B (Menyatu Bezel Notch) */}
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
              {/* Mockup Layar HP Vertikal */}
              <div className="on-artwork relative w-full h-[164px] rounded-[18px] overflow-hidden bg-[#09090D] border-[2px] border-white/20 shadow-inner">
                {/* Ambient wallpaper gradient so Glass Blur is clearly visible */}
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

                {/* Animated Punch-Hole Island (Shell + Compact + Expanded) */}
                <div
                  className="absolute inset-x-0 top-0 flex justify-center pointer-events-none z-20"
                  style={{ transform: `translate3d(${clampedMockupOffsetPx}px, 0, 0)` }}
                >
                  <div className="relative w-[124px] h-[54px]">
                    {/* Animated Background Shell */}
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

                {/* Subtle phone home screen hint at bottom */}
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
              {/* Mockup Layar HP Vertikal */}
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

                {/* Animated Bezel Notch (Flush with top bezel) */}
                <div
                  className="absolute inset-x-0 top-0 flex justify-center pointer-events-none z-20"
                  style={{ transform: `translate3d(${clampedMockupOffsetPx}px, 0, 0)` }}
                >
                  <div className="relative w-[126px] h-[58px]">
                    {/* Animated Notch Shell */}
                    <div
                      className={`animate-mockup-notch-box absolute inset-0 rounded-t-none rounded-b-[15px] ${islandShellSurfaceClass}`}
                    />

                    {/* Compact Notch Overlay */}
                    <div className="animate-mockup-notch-compact absolute top-0 left-1/2 -translate-x-1/2 w-[66px] h-[17px] flex items-center justify-between px-2">
                      <span className="w-2 h-2 rounded-full bg-[#15151A] ring-1 ring-white/20 shrink-0" />
                      <span className="flex items-end gap-[1.5px] h-2.5 shrink-0">
                        <span className="w-[1.5px] h-1.5 rounded-full bg-emerald-300" />
                        <span className="w-[1.5px] h-2.5 rounded-full bg-emerald-400" />
                        <span className="w-[1.5px] h-1 rounded-full bg-emerald-300" />
                      </span>
                    </div>

                    {/* Expanded Notch Control Panel */}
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

          {/* 2. Pemilih Material Kartu Expanded (Live-Linked ke Preview) */}
          <div className="space-y-2 pt-0.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Layers className="w-4 h-4 text-[#007AFF] dark:text-white/75 shrink-0" strokeWidth={1.85} />
                <span className="text-xs font-semibold text-white truncate">
                  Material Kartu Expanded
                </span>
              </div>
              <span className="text-[11px] text-white/55 shrink-0">
                {isGlassStyle ? 'Liquid Glass' : 'Hitam OLED'}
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
                    className={`min-h-[38px] px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap active:scale-[0.96] transition-all duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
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

          {/* 3. Kalibrasi Posisi Kamera + Izin Aksesibilitas Status Bar */}
          <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.07] space-y-3">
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
                    Offset horizontal: {settings.islandOffsetX > 0 ? `+${settings.islandOffsetX}` : settings.islandOffsetX}px
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  aria-label="Geser posisi Dynamic Island ke kiri 4px"
                  onClick={() => handleNudge(-4)}
                  className="min-h-[38px] min-w-[40px] px-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-white flex items-center justify-center active:scale-[0.96] transition-transform cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" strokeWidth={2.2} />
                </button>
                <button
                  type="button"
                  onClick={() => handleNudge(0)}
                  className="min-h-[38px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-semibold text-white/85 flex items-center gap-1.5 active:scale-[0.96] transition-transform cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" strokeWidth={2} />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  aria-label="Geser posisi Dynamic Island ke kanan 4px"
                  onClick={() => handleNudge(4)}
                  className="min-h-[38px] min-w-[40px] px-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-white flex items-center justify-center active:scale-[0.96] transition-transform cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
                </button>
              </div>
            </div>

            {/* Aksesibilitas Status Bar */}
            <button
              type="button"
              onClick={handleOpenAccessibility}
              className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl bg-black/15 dark:bg-white/[0.04] hover:bg-black/20 dark:hover:bg-white/[0.07] border border-slate-200/70 dark:border-white/[0.09] flex items-center justify-between gap-3 text-left active:scale-[0.985] transition-transform cursor-pointer"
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
                    Aksesibilitas Status Bar
                  </span>
                  <span className="block text-[11px] text-white/55 truncate">
                    {isAccessibilityGranted
                      ? 'Aktif · Island tampil stabil di atas status bar'
                      : 'Izinkan overlay native menyatu di area kamera'}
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
        </div>
      </section>

      {/* 4. Layar Kunci Kustom Nocty (2 Tema + Preview Langsung) */}
      <section className="space-y-1.5">
        <h2 className="px-3 text-[11px] font-semibold uppercase tracking-wider text-white/45">
          Layar Kunci Kustom Nocty
        </h2>

        <div className="ios-liquid-glass rounded-[22px] p-3.5 sm:p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Lock
                className={`w-[18px] h-[18px] shrink-0 ${
                  settings.customLockEnabled
                    ? 'text-[#007AFF] dark:text-white/85'
                    : 'text-slate-400 dark:text-white/55'
                }`}
                strokeWidth={1.85}
              />
              <div className="min-w-0">
                <span className="block text-sm font-medium text-white truncate">
                  Layar Kunci Kustom Nocty
                </span>
                <span className="block text-[11px] text-white/55 truncate">
                  Tampilkan pemutar musik penuh saat layar mati
                </span>
              </div>
            </div>
            <IosLiquidGlassSwitch
              checked={settings.customLockEnabled}
              onToggle={handleToggleCustomLock}
              label="Layar Kunci Kustom Nocty"
            />
          </div>

          {/* 2 Kartu Pilihan Tema Layar Kunci */}
          <div
            className={`grid grid-cols-2 gap-3 transition-opacity duration-200 ${
              settings.customLockEnabled ? 'opacity-100' : 'opacity-55'
            }`}
          >
            {/* TEMA 1: KARTU KACA iOS */}
            <button
              type="button"
              onClick={() => handleSelectLockTheme('ios')}
              aria-pressed={settings.lockTheme === 'ios'}
              className={`text-left rounded-[20px] p-2.5 flex flex-col gap-2 transition-all duration-200 cursor-pointer active:scale-[0.985] ${
                settings.lockTheme === 'ios'
                  ? 'bg-[#007AFF]/[0.14] dark:bg-white/[0.08] border border-[#007AFF]/70 dark:border-white/45 ring-2 ring-[#007AFF]/35 dark:ring-white/25 shadow-[0_0_24px_rgba(0,122,255,0.22)] dark:shadow-[0_0_24px_rgba(255,255,255,0.12)]'
                  : 'bg-black/20 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.09] hover:border-white/25'
              }`}
            >
              <div className="on-artwork relative w-full h-[176px] rounded-[16px] overflow-hidden bg-[#0A0A0F] border border-white/15 p-2.5 flex flex-col justify-between">
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background: `radial-gradient(circle at 30% 25%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.55), transparent 60%), radial-gradient(circle at 75% 75%, rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.45), transparent 62%), #0A0A10`,
                  }}
                />

                {/* Jam Besar iOS */}
                <div className="relative z-10 text-center pt-1">
                  <p className="font-display font-mono-tabular text-[28px] font-bold leading-none text-white tracking-tight">
                    09:41
                  </p>
                  <p className="text-[8.5px] text-white/75 mt-0.5">Sen, 1 Des</p>
                </div>

                {/* Frosted Glass Player Card */}
                <div className="relative z-10 rounded-[14px] backdrop-blur-md bg-[#1C1C22]/75 border border-white/25 p-2 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    {previewCover ? (
                      <img
                        src={previewCover}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-7 h-7 rounded-[7px] object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-7 h-7 rounded-[7px] bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center shrink-0">
                        <Music className="w-3.5 h-3.5 text-white" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[9px] font-semibold text-white truncate">
                        {previewTitle}
                      </p>
                      <p className="text-[7.5px] text-white/65 truncate">{previewArtist}</p>
                    </div>
                    <div className="flex items-end gap-[1.5px] h-3 shrink-0">
                      <span className="w-[1.5px] h-1.5 rounded-full bg-white/85" />
                      <span className="w-[1.5px] h-3 rounded-full bg-white" />
                      <span className="w-[1.5px] h-2 rounded-full bg-white/85" />
                      <span className="w-[1.5px] h-1 rounded-full bg-white/75" />
                    </div>
                  </div>

                  {/* Seekbar 0:51 / -4:45 */}
                  <div className="space-y-0.5">
                    <div className="h-[3px] w-full rounded-full bg-white/25 overflow-hidden">
                      <div className="h-full w-1/4 rounded-full bg-white" />
                    </div>
                    <div className="flex items-center justify-between font-mono-tabular text-[7px] text-white/70">
                      <span>0:51</span>
                      <span>-4:45</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-4 text-white/95 pt-0.5">
                    <SkipBack className="w-2.5 h-2.5" />
                    <Pause className="w-3 h-3" />
                    <SkipForward className="w-2.5 h-2.5" />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-1.5 px-0.5">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">Kartu Kaca iOS</p>
                  <p className="text-[10.5px] text-white/55 truncate">Waveform &amp; seekbar</p>
                </div>
                {settings.lockTheme === 'ios' && (
                  <span className="w-5 h-5 rounded-full bg-[#007AFF] dark:bg-white text-white dark:text-[#0B0B0D] flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" strokeWidth={2.5} />
                  </span>
                )}
              </div>
            </button>

            {/* TEMA 2: 3D COVER FLOW */}
            <button
              type="button"
              onClick={() => handleSelectLockTheme('coverflow')}
              aria-pressed={settings.lockTheme === 'coverflow'}
              className={`text-left rounded-[20px] p-2.5 flex flex-col gap-2 transition-all duration-200 cursor-pointer active:scale-[0.985] ${
                settings.lockTheme === 'coverflow'
                  ? 'bg-[#007AFF]/[0.14] dark:bg-white/[0.08] border border-[#007AFF]/70 dark:border-white/45 ring-2 ring-[#007AFF]/35 dark:ring-white/25 shadow-[0_0_24px_rgba(0,122,255,0.22)] dark:shadow-[0_0_24px_rgba(255,255,255,0.12)]'
                  : 'bg-black/20 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.09] hover:border-white/25'
              }`}
            >
              <div className="on-artwork relative w-full h-[176px] rounded-[16px] overflow-hidden bg-[#0A0A0F] border border-white/15 p-2.5 flex flex-col justify-between">
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background: `radial-gradient(circle at 68% 26%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.55), transparent 60%), radial-gradient(circle at 25% 75%, rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.48), transparent 62%), #0A0A10`,
                  }}
                />

                {/* Jam Atas */}
                <div className="relative z-10 text-center pt-1">
                  <p className="font-display font-mono-tabular text-[24px] font-bold leading-none text-white tracking-tight">
                    09:41
                  </p>
                  <p className="text-[8px] text-white/70 mt-0.5">Sen, 1 Des</p>
                </div>

                {/* 3D Cover Flow Carousel */}
                <div
                  className="relative z-10 h-[56px] flex items-center justify-center"
                  style={{ perspective: '260px' }}
                >
                  {/* Left angled album */}
                  <div
                    className="w-10 h-10 rounded-[8px] overflow-hidden border border-white/25 opacity-75 bg-gradient-to-br from-violet-500 to-fuchsia-600 shadow-md -mr-3"
                    style={{ transform: 'rotateY(28deg) scale(0.86)' }}
                  >
                    {resolvedQueueCovers.prevCover && (
                      <img
                        src={resolvedQueueCovers.prevCover}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>

                  {/* Center elevated album */}
                  <div className="relative z-20 w-12 h-12 rounded-[10px] overflow-hidden border border-white/40 bg-gradient-to-br from-sky-400 to-indigo-600 shadow-[0_10px_20px_rgba(0,0,0,0.6)]">
                    {resolvedQueueCovers.currCover ? (
                      <img
                        src={resolvedQueueCovers.currCover}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Music className="w-5 h-5 text-white" />
                      </div>
                    )}
                  </div>

                  {/* Right angled album */}
                  <div
                    className="w-10 h-10 rounded-[8px] overflow-hidden border border-white/25 opacity-75 bg-gradient-to-br from-emerald-500 to-teal-600 shadow-md -ml-3"
                    style={{ transform: 'rotateY(-28deg) scale(0.86)' }}
                  >
                    {resolvedQueueCovers.nextCover && (
                      <img
                        src={resolvedQueueCovers.nextCover}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                </div>

                {/* Track meta + Floating Glass Control Pill */}
                <div className="relative z-10 flex flex-col items-center gap-1.5">
                  <p className="text-[8.5px] font-semibold text-white truncate max-w-full">
                    {previewTitle}
                  </p>
                  <div className="inline-flex items-center gap-3 px-3.5 py-1.5 rounded-full backdrop-blur-md bg-[#1E1E24]/75 border border-white/25 text-white">
                    <SkipBack className="w-2.5 h-2.5" />
                    <Pause className="w-3 h-3" />
                    <SkipForward className="w-2.5 h-2.5" />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-1.5 px-0.5">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">3D Cover Flow</p>
                  <p className="text-[10.5px] text-white/55 truncate">Tumpukan sampul 3D</p>
                </div>
                {settings.lockTheme === 'coverflow' && (
                  <span className="w-5 h-5 rounded-full bg-[#007AFF] dark:bg-white text-white dark:text-[#0B0B0D] flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" strokeWidth={2.5} />
                  </span>
                )}
              </div>
            </button>
          </div>

          {/* Tombol Pratinjau Layar Kunci */}
          <button
            type="button"
            onClick={handleOpenLockPreview}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-[#FFFFFF] dark:bg-white dark:text-[#0B0B0D] dark:hover:bg-white/90 text-xs font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.97] transition-all cursor-pointer shadow-[0_6px_18px_rgba(0,122,255,0.22)] dark:shadow-none"
          >
            <Eye className="w-4 h-4 shrink-0" strokeWidth={2} />
            <span>Pratinjau Layar Kunci</span>
          </button>
        </div>
      </section>

      {/* Web Interactive Fallback Modal untuk Pratinjau Layar Kunci */}
      {lockPreviewTransition.shouldRender && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau Layar Kunci Nocty"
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
              className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/35 to-black/75 pointer-events-none"
            />

            <button
              type="button"
              onClick={() => setIsWebLockPreviewOpen(false)}
              aria-label="Tutup pratinjau layar kunci"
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

            {settings.lockTheme === 'coverflow' ? (
              <div className="relative z-10 flex flex-col items-center gap-4 my-auto">
                <div
                  className="h-[156px] w-full flex items-center justify-center"
                  style={{ perspective: '420px' }}
                >
                  <div
                    onClick={playPrev}
                    className="w-28 h-28 rounded-2xl overflow-hidden border border-white/25 opacity-75 bg-white/10 -mr-10 cursor-pointer"
                    style={{ transform: 'rotateY(26deg) scale(0.86)' }}
                  >
                    {resolvedQueueCovers.prevCover && (
                      <img
                        src={resolvedQueueCovers.prevCover}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="relative z-20 w-36 h-36 rounded-[22px] overflow-hidden border border-white/40 bg-white/15 shadow-2xl">
                    {resolvedQueueCovers.currCover ? (
                      <img
                        src={resolvedQueueCovers.currCover}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Music className="w-10 h-10 text-white/80" />
                      </div>
                    )}
                  </div>
                  <div
                    onClick={playNext}
                    className="w-28 h-28 rounded-2xl overflow-hidden border border-white/25 opacity-75 bg-white/10 -ml-10 cursor-pointer"
                    style={{ transform: 'rotateY(-26deg) scale(0.86)' }}
                  >
                    {resolvedQueueCovers.nextCover && (
                      <img
                        src={resolvedQueueCovers.nextCover}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                </div>

                <div className="text-center px-3">
                  <p className="text-base font-bold text-white truncate">{previewTitle}</p>
                  <p className="text-xs text-white/70 truncate mt-0.5">{previewArtist}</p>
                </div>

                <div className="inline-flex items-center gap-6 px-6 py-3 rounded-full backdrop-blur-xl bg-[#1E1E24]/75 border border-white/25 text-white">
                  <button type="button" onClick={playPrev} aria-label="Lagu sebelumnya" className="cursor-pointer">
                    <SkipBack className="w-5 h-5" />
                  </button>
                  <button type="button" onClick={togglePlayPause} aria-label="Putar atau jeda" className="cursor-pointer">
                    {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6" />}
                  </button>
                  <button type="button" onClick={playNext} aria-label="Lagu berikutnya" className="cursor-pointer">
                    <SkipForward className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="relative z-10 rounded-[26px] backdrop-blur-xl bg-[#1C1C22]/75 border border-white/25 p-4 space-y-3.5 my-auto">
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
                    <div className="h-full w-1/4 rounded-full bg-white" />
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
            )}

            <button
              type="button"
              onClick={() => setIsWebLockPreviewOpen(false)}
              className="relative z-10 text-center text-[11px] font-medium text-white/70 hover:text-white py-2 cursor-pointer"
            >
              Ketuk untuk tutup pratinjau
            </button>
          </div>
        </div>
      )}
    </>
  );
};
