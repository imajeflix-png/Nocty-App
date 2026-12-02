import React, { useEffect, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  BatteryLow,
  Check,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Disc,
  Gauge,
  Layers,
  Moon,
  RefreshCw,
  Shield,
  Sliders,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Type,
  Wind,
  Zap,
} from 'lucide-react';
import { usePerformance } from '../context/PerformanceContext';
import { usePlayer } from '../context/PlayerContext';
import { useSettings } from '../context/SettingsContext';
import { useModalTransition } from '../hooks/useModalTransition';
import {
  DeviceBenchmarkResult,
  PERFORMANCE_EFFECT_META,
  PERFORMANCE_MODE_ORDER,
  PERFORMANCE_MODE_PRESETS,
  PerformanceEffectKey,
  PerformanceModeId,
  runDeviceBenchmark,
} from '../services/performanceService';
import { triggerHaptic } from '../utils/haptics';
import { IosLiquidGlassSwitch } from './IosLiquidGlassSwitch';

const EFFECT_ICON_MAP: Record<PerformanceEffectKey, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  liquidGlass: Sparkles,
  glassLens: Layers,
  lyricsBlur: Type,
  coverGlow: Sun,
  animatedCovers: Disc,
  springAnimations: Wind,
  highRefreshRate: Zap,
  audioVisualizer: Activity,
  hapticFeedback: Smartphone,
  autoClearRam: Trash2,
};

export const PerformanceView: React.FC = () => {
  const { setActiveView, pushToast } = usePlayer();
  const { settings: appSettings, toggleHapticFeedback } = useSettings();
  const {
    mode,
    effectiveModeLabel,
    activePresetMeta,
    effectiveEffects,
    activeEffectCount,
    deviceCaps,
    batteryShieldEnabled,
    batteryLevelPct,
    isBatteryCharging,
    batterySupported,
    isEcoShieldActive,
    isSleepTimerAutoSleepActive,
    imageCacheStats,
    setPerformanceMode,
    toggleEffect,
    toggleBatteryShield,
    clearRamImageCache,
    refreshImageCacheStats,
  } = usePerformance();

  const [isModeSheetOpen, setIsModeSheetOpen] = useState(false);
  const modeSheetTransition = useModalTransition(isModeSheetOpen);
  const [isBenchmarking, setIsBenchmarking] = useState(false);
  const [benchmarkProgress, setBenchmarkProgress] = useState(0);
  const [benchmarkResult, setBenchmarkResult] = useState<DeviceBenchmarkResult | null>(null);
  const [inspectedBarIdx, setInspectedBarIdx] = useState<number | null>(null);

  useEffect(() => {
    refreshImageCacheStats();
  }, [refreshImageCacheStats]);

  useEffect(() => {
    if (!isModeSheetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsModeSheetOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModeSheetOpen]);

  const handleClearRam = () => {
    triggerHaptic(12);
    const res = clearRamImageCache();
    pushToast(
      res.freedCount > 0
        ? `RAM dibersihkan · ${res.freedMb} MB sampul album (${res.freedCount} item) dibebaskan`
        : 'Cache RAM sampul album sudah bersih (0.00 MB)',
      'success'
    );
  };

  const handleRunBenchmark = async () => {
    if (isBenchmarking) return;
    triggerHaptic(12);
    setIsBenchmarking(true);
    setBenchmarkProgress(0);
    try {
      const result = await runDeviceBenchmark((pct) => {
        setBenchmarkProgress(pct);
      }, 3000);
      setBenchmarkResult(result);
      pushToast(`Tes HP selesai: ${result.measuredFps} FPS (${result.refreshRateHz}Hz)`, 'success');
    } finally {
      setIsBenchmarking(false);
    }
  };

  const handleSelectMode = (nextMode: PerformanceModeId) => {
    triggerHaptic(12);
    setPerformanceMode(nextMode);
    setIsModeSheetOpen(false);
    pushToast(`Mode Performa: ${PERFORMANCE_MODE_PRESETS[nextMode].label}`, 'success');
  };

  const handleToggleEffectRow = (key: (typeof PERFORMANCE_EFFECT_META)[number]['key']) => {
    if (key === 'hapticFeedback') {
      const nextHaptic = !effectiveEffects.hapticFeedback;
      if (appSettings.hapticFeedbackEnabled !== nextHaptic) {
        toggleHapticFeedback();
      }
    }
    toggleEffect(key);
  };

  // Dynamic 10-bar color palette matching the active mode
  const barTheme = activePresetMeta.barTheme;
  const activeBarClass =
    barTheme === 'eco'
      ? isSleepTimerAutoSleepActive || mode === 'sleep'
        ? 'bg-gradient-to-t from-slate-500 to-emerald-400'
        : 'bg-gradient-to-t from-[#248A3D] to-[#34C759]'
      : barTheme === 'balanced'
        ? 'bg-gradient-to-t from-[#007AFF] to-[#5AC8FA]'
        : 'bg-gradient-to-t from-[#FF3B30] to-[#FF9500]';

  const badgeToneClass =
    barTheme === 'eco'
      ? 'bg-[#34C759]/15 border-[#34C759]/35 text-[#34C759]'
      : barTheme === 'balanced'
        ? 'bg-[#007AFF]/15 border-[#007AFF]/35 text-[#5AC8FA] dark:text-[#5AC8FA]'
        : 'bg-[#FF9500]/15 border-[#FF9500]/35 text-[#FF9500]';

  const barHeights = [34, 42, 50, 58, 66, 74, 82, 88, 94, 100];

  return (
    <div className="relative max-w-2xl mx-auto pt-3 sm:pt-4 lg:pt-0 pb-6 lg:pb-6 space-y-3.5 sm:space-y-5">
      {/* Header with Back Navigation to Settings */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            setActiveView('settings');
          }}
          aria-label="Kembali ke Pengaturan"
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/90 dark:bg-[#141417] border border-white/80 dark:border-white/[0.09] shadow-[0_8px_24px_rgba(15,23,42,0.06)] dark:shadow-none flex items-center justify-center text-[#007AFF] dark:text-white/85 hover:text-[#0066D6] dark:hover:text-white active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0"
        >
          <ChevronLeft className="w-5 h-5" strokeWidth={2} />
        </button>
        <div className="min-w-0">
          <h1 className="font-display text-[22px] sm:text-[24px] font-bold tracking-tight text-white truncate">
            Performa &amp; Grafis
          </h1>
        </div>
      </div>

      {/* Kartu Header & Grafik 10 Bar Interaktif (Animated Ambient Glow + Liquid Glass) */}
      <div className="relative">
        <div
          aria-hidden="true"
          className="ambient-aura-layer animate-orb-pulse pointer-events-none absolute -inset-3 rounded-[32px] blur-2xl opacity-45"
          style={{
            background:
              'radial-gradient(circle at 18% 25%, rgba(56, 189, 248, 0.55) 0%, transparent 55%), radial-gradient(circle at 82% 20%, rgba(168, 85, 247, 0.48) 0%, transparent 55%), radial-gradient(circle at 55% 85%, rgba(251, 146, 60, 0.42) 0%, transparent 58%)',
          }}
        />
        <section
          aria-label="Ringkasan Mode Performa"
          className="relative z-10 rounded-[24px] p-4 sm:p-5 space-y-3 sm:space-y-4 bg-white/80 dark:bg-white/[0.06] backdrop-blur-2xl border border-white/85 dark:border-white/[0.16] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_16px_38px_rgba(0,0,0,0.22)]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className="text-[11px] font-bold tracking-[0.12em] uppercase text-white/55">
                MODE PERFORMA
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-[18px] sm:text-xl font-bold tracking-tight text-white">
                  {effectiveModeLabel}
                </h2>
                {isSleepTimerAutoSleepActive && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/20 border border-indigo-400/35 text-indigo-300">
                    <Moon className="w-3 h-3" strokeWidth={2} />
                    <span>Sleep Timer Aktif</span>
                  </span>
                )}
                {isEcoShieldActive && !isSleepTimerAutoSleepActive && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 border border-amber-400/35 text-amber-300">
                    <BatteryLow className="w-3 h-3" strokeWidth={2} />
                    <span>Eco Shield &lt;20%</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-white/65 leading-relaxed">
                {activePresetMeta.description}
              </p>
            </div>

            <span
              className={`font-mono-tabular px-2.5 py-1 rounded-full border text-xs font-bold shrink-0 whitespace-nowrap ${badgeToneClass}`}
            >
              {activeEffectCount}/10 efek
            </span>
          </div>

          {/* 10 Interactive Vertical Bars + 10 Illumination Icons */}
          <div className="rounded-[18px] bg-black/25 dark:bg-black/35 border border-slate-200/60 dark:border-white/[0.10] px-3 py-3.5 space-y-2.5">
            <div
              role="group"
              aria-label="Grafik 10 efek grafis aktif"
              className="grid grid-cols-10 gap-1.5 sm:gap-2"
            >
              {PERFORMANCE_EFFECT_META.map((meta, idx) => {
                const isOn = effectiveEffects[meta.key];
                const isInspected = inspectedBarIdx === idx;
                const EffectIcon = EFFECT_ICON_MAP[meta.key];
                const activeIconColor =
                  barTheme === 'eco'
                    ? 'text-[#34C759]'
                    : barTheme === 'balanced'
                      ? 'text-[#5AC8FA]'
                      : 'text-[#FF9F0A]';

                return (
                  <button
                    key={meta.key}
                    type="button"
                    title={`${meta.label}: ${isOn ? 'Aktif' : 'Nonaktif'}`}
                    aria-label={`${meta.label} (${isOn ? 'Aktif' : 'Nonaktif'})`}
                    onClick={() => {
                      setInspectedBarIdx(idx);
                      handleToggleEffectRow(meta.key);
                    }}
                    className="group flex flex-col items-center gap-2 focus:outline-none active:scale-[0.94] transition-transform duration-150"
                  >
                    <div className="w-full h-14 flex items-end justify-center">
                      <span
                        style={{ height: `${barHeights[idx]}%` }}
                        className={`w-full rounded-full transition-opacity duration-200 ${
                          isOn
                            ? `${activeBarClass} opacity-100`
                            : 'bg-slate-300/60 dark:bg-white/[0.10] opacity-75'
                        } ${isInspected ? 'ring-2 ring-white/70' : ''}`}
                      />
                    </div>
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center transition-opacity duration-200 ${
                        isOn
                          ? `${activeIconColor} bg-white/[0.08] opacity-100`
                          : 'text-white/45 opacity-35'
                      } ${isInspected ? 'ring-1 ring-white/45' : ''}`}
                    >
                      <EffectIcon className="w-3.5 h-3.5" strokeWidth={2} />
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-white/60 pt-0.5">
              <span className="truncate">
                {inspectedBarIdx !== null
                  ? `${PERFORMANCE_EFFECT_META[inspectedBarIdx].label}: ${
                      effectiveEffects[PERFORMANCE_EFFECT_META[inspectedBarIdx].key]
                        ? 'Aktif'
                        : 'Nonaktif'
                    }`
                  : 'Ketuk batang atau ikon untuk ubah efek instan'}
              </span>
              <span className="font-mono-tabular shrink-0">
                Cache: {imageCacheStats.count}/{imageCacheStats.maxEntries} ({imageCacheStats.estimatedMb} MB)
              </span>
            </div>
          </div>

        {/* Quick Actions Row inside Header Card: Ganti Mode + Bersihkan RAM */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              setIsModeSheetOpen(true);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-semibold text-white active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <Sliders className="w-3.5 h-3.5 text-[#007AFF] dark:text-white/80" strokeWidth={2} />
            <span>Pilih Mode</span>
          </button>

          <button
            type="button"
            onClick={handleClearRam}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-[#FFFFFF] dark:bg-white dark:text-[#0B0B0D] dark:hover:bg-white/90 text-xs font-semibold active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] shadow-[0_4px_14px_rgba(0,122,255,0.22)] dark:shadow-none"
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Bersihkan RAM</span>
          </button>
        </div>
        </section>
      </div>

      {/* Grup 1: Pemilih Mode & Tes HP */}
      <section className="space-y-1.5">
        <h2 className="px-3 text-[11px] font-semibold uppercase tracking-wider text-white/45">
          Preset &amp; Diagnosis Perangkat
        </h2>
        <div className="ios-liquid-glass rounded-[22px] divide-y divide-slate-200/60 dark:divide-white/[0.07] overflow-hidden">
          {/* Pemilih Mode Action Sheet Trigger */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              setIsModeSheetOpen(true);
            }}
            className="w-full h-[54px] px-4 flex items-center justify-between gap-3 text-left hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.04] active:scale-[0.98] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Gauge className="w-[18px] h-[18px] text-[#007AFF] dark:text-white/80 shrink-0" strokeWidth={1.85} />
              <div className="min-w-0">
                <p className="text-sm font-medium text-white truncate">Mode Performa</p>
                <p className="text-[11px] text-white/55 truncate">
                  7 preset termasuk Gaming &amp; Mode Tidur
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-semibold text-[#007AFF] dark:text-white/75">
                {effectiveModeLabel}
              </span>
              <ChevronRight className="w-4 h-4 text-white/40" strokeWidth={1.75} />
            </div>
          </button>

          {/* Pelindung Baterai (< 20%) */}
          <div className="min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {isBatteryCharging ? (
                <BatteryCharging className="w-[18px] h-[18px] text-[#34C759] shrink-0" strokeWidth={1.85} />
              ) : (
                <Shield
                  className={`w-[18px] h-[18px] shrink-0 ${
                    batteryShieldEnabled ? 'text-[#34C759]' : 'text-white/55'
                  }`}
                  strokeWidth={1.85}
                />
              )}
              <div className="min-w-0">
                <p className="text-sm font-medium text-white truncate">
                  Pelindung Baterai (&lt; 20%)
                </p>
                <p className="text-[11px] text-white/55 truncate">
                  {batterySupported && batteryLevelPct !== null
                    ? `Baterai ${batteryLevelPct}%${isBatteryCharging ? ' · Mengisi daya' : ''} · Auto Eco Shield`
                    : 'Aktifkan Eco Shield otomatis saat baterai rendah'}
                </p>
              </div>
            </div>
            <IosLiquidGlassSwitch
              checked={batteryShieldEnabled}
              onToggle={toggleBatteryShield}
              label="Pelindung Baterai di bawah 20 persen"
            />
          </div>

          {/* Tes HP (Real-Time Benchmark 3 Detik) */}
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Activity className="w-[18px] h-[18px] text-[#FF9500] shrink-0" strokeWidth={1.85} />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">
                    Tes HP (Benchmark 3 Detik)
                  </p>
                  <p className="text-[11px] text-white/55 truncate">
                    Ukur FPS aktual, refresh rate layar &amp; kapasitas RAM
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isBenchmarking}
                onClick={handleRunBenchmark}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.10] hover:bg-white/[0.16] border border-white/[0.14] text-xs font-semibold text-white active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isBenchmarking ? 'animate-spin' : ''}`}
                  strokeWidth={2}
                />
                <span>{isBenchmarking ? `${benchmarkProgress}%` : 'Tes HP'}</span>
              </button>
            </div>

            {isBenchmarking && (
              <div className="space-y-1.5">
                <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#007AFF] to-[#34C759] transition-transform duration-150 origin-left"
                    style={{ transform: `scaleX(${Math.max(0.04, benchmarkProgress / 100)})` }}
                  />
                </div>
                <p className="text-[11px] text-white/55 font-mono-tabular">
                  Mengukur frame-time GPU secara real-time...
                </p>
              </div>
            )}

            {benchmarkResult && !isBenchmarking && (
              <div className="rounded-[18px] bg-black/25 dark:bg-white/[0.05] border border-slate-200/70 dark:border-white/[0.10] p-3.5 space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] px-2.5 py-2">
                    <p className="text-[10px] text-white/50">FPS Aktual</p>
                    <p className="font-mono-tabular text-sm font-bold text-white mt-0.5">
                      {benchmarkResult.measuredFps} FPS
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] px-2.5 py-2">
                    <p className="text-[10px] text-white/50">Refresh Rate</p>
                    <p className="font-mono-tabular text-sm font-bold text-white mt-0.5">
                      {benchmarkResult.refreshRateHz}Hz
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] px-2.5 py-2">
                    <p className="text-[10px] text-white/50">Kapasitas RAM</p>
                    <p className="font-mono-tabular text-sm font-bold text-white mt-0.5">
                      {benchmarkResult.ramGb} GB
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] px-2.5 py-2">
                    <p className="text-[10px] text-white/50">Memori App</p>
                    <p className="font-mono-tabular text-sm font-bold text-white mt-0.5">
                      {benchmarkResult.appMemoryMb !== null
                        ? `${benchmarkResult.appMemoryMb} MB`
                        : `${imageCacheStats.estimatedMb} MB`}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-white/75 leading-relaxed">
                  {benchmarkResult.diagnosis}
                </p>

                <button
                  type="button"
                  onClick={() => handleSelectMode(benchmarkResult.recommendedMode)}
                  className="w-full py-2.5 px-4 rounded-full bg-[#34C759] hover:bg-[#2FB350] text-[#0B0B0D] font-semibold text-xs inline-flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform duration-200"
                >
                  <Zap className="w-3.5 h-3.5" strokeWidth={2.2} />
                  <span>Pakai {benchmarkResult.recommendedLabel}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Grup 2: 10 Sakelar Rincian Efek Real-Time */}
      <section className="space-y-1.5">
        <div className="px-3 flex items-center justify-between gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-white/45">
            Rincian 10 Efek Real-Time
          </h2>
          <span className="font-mono-tabular text-[11px] text-white/45">
            {deviceCaps.ramGb} GB RAM · {deviceCaps.cores} Core
          </span>
        </div>

        <div className="ios-liquid-glass rounded-[22px] divide-y divide-slate-200/60 dark:divide-white/[0.07] overflow-hidden">
          {PERFORMANCE_EFFECT_META.map((item) => {
            const checked = effectiveEffects[item.key];
            return (
              <div
                key={item.key}
                className="min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-white truncate">{item.label}</p>
                  <p className="text-[11px] text-white/55 truncate mt-0.5">
                    {item.description}
                  </p>
                </div>
                <IosLiquidGlassSwitch
                  checked={checked}
                  onToggle={() => handleToggleEffectRow(item.key)}
                  label={item.label}
                  disableAutoHaptic={item.key === 'hapticFeedback'}
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* Grup 3: Info Auto-Freeze GPU Latar Belakang */}
      <section className="space-y-1.5">
        <h2 className="px-3 text-[11px] font-semibold uppercase tracking-wider text-white/45">
          Proteksi Latar Belakang
        </h2>
        <div className="ios-liquid-glass rounded-[22px] px-4 py-3.5 flex items-start gap-3">
          <Cpu className="w-[18px] h-[18px] text-[#34C759] shrink-0 mt-0.5" strokeWidth={1.85} />
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-medium text-white">
              Auto-Freeze GPU di Latar Belakang Aktif
            </p>
            <p className="text-xs text-white/60 leading-relaxed">
              Saat aplikasi diminimalkan atau layar terkunci, seluruh animasi visualizer dan rotasi
              vinyl dijeda otomatis tanpa memutus audio maupun sinkronisasi lirik ke sistem Android.
            </p>
          </div>
        </div>
      </section>

      {/* iOS Action Sheet: Pemilih 7 Mode Performa */}
      {modeSheetTransition.shouldRender && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pilih Mode Performa"
          onClick={() => setIsModeSheetOpen(false)}
          className={`fixed inset-0 z-[82] flex items-end sm:items-center justify-center p-2.5 sm:p-4 bg-black/65 backdrop-blur-md ${modeSheetTransition.backdropClass}`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`tahoe-modal-glass w-full max-w-md max-h-[80dvh] flex flex-col rounded-[24px] border border-white/80 dark:border-white/25 overflow-hidden p-4 sm:p-6 gap-3 ${modeSheetTransition.panelClass}`}
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/30 mx-auto shrink-0" />
            <div className="text-center space-y-0.5 shrink-0">
              <h3 className="font-display text-base font-bold text-white">
                Pilih Mode Performa
              </h3>
              <p className="text-xs text-white/60">
                Atur keseimbangan visual kaca iOS 26, RAM &amp; daya baterai
              </p>
            </div>

            <div className="nocty-scroll-container flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
              {PERFORMANCE_MODE_ORDER.map((id) => {
                const preset = PERFORMANCE_MODE_PRESETS[id];
                const isSelected = mode === id;
                const count =
                  id === 'custom'
                    ? activeEffectCount
                    : Object.values(preset.effects).filter(Boolean).length;

                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectMode(id)}
                    className={`w-full px-3.5 py-2.5 sm:py-3 rounded-[18px] border text-left flex items-center justify-between gap-3 active:scale-[0.98] transition-transform duration-150 ${
                      isSelected
                        ? 'bg-[#007AFF]/18 dark:bg-white/[0.14] border-[#007AFF]/45 dark:border-white/35'
                        : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.08]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[13.5px] sm:text-sm font-semibold text-white truncate">
                          {preset.label}
                        </span>
                        <span className="font-mono-tabular text-[10px] text-white/55">
                          {count}/10 efek
                        </span>
                      </div>
                      <p className="text-[11px] text-white/60 mt-0.5 leading-snug">
                        {preset.description}
                      </p>
                    </div>
                    {isSelected && (
                      <span className="w-6 h-6 rounded-full bg-[#34C759] text-white flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setIsModeSheetOpen(false)}
              className="w-full py-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-[13.5px] sm:text-xs font-semibold text-white active:scale-[0.97] transition-transform duration-150 shrink-0"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
