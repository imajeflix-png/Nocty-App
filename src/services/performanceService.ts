export type PerformanceModeId =
  | 'auto'
  | 'eco'
  | 'balanced'
  | 'max'
  | 'gaming'
  | 'sleep'
  | 'custom';

export interface PerformanceEffects {
  liquidGlass: boolean;
  glassLens: boolean;
  lyricsBlur: boolean;
  coverGlow: boolean;
  animatedCovers: boolean;
  springAnimations: boolean;
  highRefreshRate: boolean;
  audioVisualizer: boolean;
  hapticFeedback: boolean;
  autoClearRam: boolean;
}

export type PerformanceEffectKey = keyof PerformanceEffects;

export interface PerformanceEffectMeta {
  key: PerformanceEffectKey;
  label: string;
  description: string;
  datasetAttr: string;
}

export const PERFORMANCE_EFFECT_META: PerformanceEffectMeta[] = [
  {
    key: 'liquidGlass',
    label: 'Efek kaca Liquid Glass',
    description: 'Lapisan buram transparan iOS 26 pada dock & pemutar melayang',
    datasetAttr: 'perfLiquidGlass',
  },
  {
    key: 'glassLens',
    label: 'Lensa kaca & kilau tepi',
    description: 'Refraksi tepi lensa 3D & kilau spekular pada kapsul navigasi',
    datasetAttr: 'perfGlassLens',
  },
  {
    key: 'lyricsBlur',
    label: 'Blur baris lirik',
    description: 'Efek kedalaman buram pada baris lirik yang belum aktif',
    datasetAttr: 'perfLyricsBlur',
  },
  {
    key: 'coverGlow',
    label: 'Pendaran warna sampul',
    description: 'Aura gradien warna dari sampul lagu di latar belakang',
    datasetAttr: 'perfCoverGlow',
  },
  {
    key: 'animatedCovers',
    label: 'Sampul animasi',
    description: 'Rotasi piringan vinyl & animasi gerak lembut pada pemutar',
    datasetAttr: 'perfAnimatedCovers',
  },
  {
    key: 'springAnimations',
    label: 'Animasi pegas halus',
    description: 'Transisi buka-tutup layar & pegas sentuh GPU 60fps',
    datasetAttr: 'perfSpring',
  },
  {
    key: 'highRefreshRate',
    label: 'Refresh rate tinggi',
    description: 'Sinkronisasi animasi mulus hingga 90Hz/120Hz jika didukung layar',
    datasetAttr: 'perfHighFps',
  },
  {
    key: 'audioVisualizer',
    label: 'Audio visualizer',
    description: 'Indikator batang equalizer bergerak saat lagu diputar',
    datasetAttr: 'perfVisualizer',
  },
  {
    key: 'hapticFeedback',
    label: 'Haptic feedback',
    description: 'Getaran mikro taktil saat mengetuk kontrol utama',
    datasetAttr: 'perfHaptic',
  },
  {
    key: 'autoClearRam',
    label: 'Auto-bersih cache RAM',
    description: 'Pangkas cache sampul album otomatis saat memori menipis',
    datasetAttr: 'perfAutoRam',
  },
];

export type PerformanceBarTheme = 'eco' | 'balanced' | 'max';

export interface PerformanceModePreset {
  id: PerformanceModeId;
  label: string;
  shortLabel: string;
  description: string;
  barTheme: PerformanceBarTheme;
  effects: PerformanceEffects;
}

export const PERFORMANCE_MODE_PRESETS: Record<PerformanceModeId, PerformanceModePreset> = {
  auto: {
    id: 'auto',
    label: 'Otomatis',
    shortLabel: 'Otomatis',
    description: 'Menyesuaikan efek grafis secara pintar sesuai RAM & GPU perangkat',
    barTheme: 'max',
    effects: {
      liquidGlass: true,
      glassLens: true,
      lyricsBlur: true,
      coverGlow: true,
      animatedCovers: true,
      springAnimations: true,
      highRefreshRate: true,
      audioVisualizer: true,
      hapticFeedback: true,
      autoClearRam: true,
    },
  },
  eco: {
    id: 'eco',
    label: 'Hemat',
    shortLabel: 'Hemat',
    description: 'Matikan blur & animasi berat untuk baterai awet serta perangkat hemat RAM',
    barTheme: 'eco',
    effects: {
      liquidGlass: false,
      glassLens: false,
      lyricsBlur: false,
      coverGlow: false,
      animatedCovers: false,
      springAnimations: true,
      highRefreshRate: false,
      audioVisualizer: false,
      hapticFeedback: false,
      autoClearRam: true,
    },
  },
  balanced: {
    id: 'balanced',
    label: 'Seimbang',
    shortLabel: 'Seimbang',
    description: 'Kaca lembut & transisi halus dengan konsumsi GPU & RAM terkendali',
    barTheme: 'balanced',
    effects: {
      liquidGlass: true,
      glassLens: true,
      lyricsBlur: false,
      coverGlow: true,
      animatedCovers: false,
      springAnimations: true,
      highRefreshRate: false,
      audioVisualizer: true,
      hapticFeedback: true,
      autoClearRam: true,
    },
  },
  max: {
    id: 'max',
    label: 'Maksimal',
    shortLabel: 'Maksimal',
    description: 'Aktifkan seluruh efek optik Apple Liquid Glass, aura sampul & 120Hz',
    barTheme: 'max',
    effects: {
      liquidGlass: true,
      glassLens: true,
      lyricsBlur: true,
      coverGlow: true,
      animatedCovers: true,
      springAnimations: true,
      highRefreshRate: true,
      audioVisualizer: true,
      hapticFeedback: true,
      autoClearRam: false,
    },
  },
  gaming: {
    id: 'gaming',
    label: 'Gaming & Multitasking',
    shortLabel: 'Gaming',
    description: 'Jejak RAM super kecil agar audio latar tidak mati saat bermain game',
    barTheme: 'balanced',
    effects: {
      liquidGlass: false,
      glassLens: false,
      lyricsBlur: false,
      coverGlow: false,
      animatedCovers: false,
      springAnimations: false,
      highRefreshRate: false,
      audioVisualizer: true,
      hapticFeedback: false,
      autoClearRam: true,
    },
  },
  sleep: {
    id: 'sleep',
    label: 'Mode Tidur / Sleep',
    shortLabel: 'Mode Tidur',
    description: 'Matikan visualizer, pendaran terang & kilau kaca untuk pemakaian semalaman',
    barTheme: 'eco',
    effects: {
      liquidGlass: false,
      glassLens: false,
      lyricsBlur: false,
      coverGlow: false,
      animatedCovers: false,
      springAnimations: true,
      highRefreshRate: false,
      audioVisualizer: false,
      hapticFeedback: false,
      autoClearRam: true,
    },
  },
  custom: {
    id: 'custom',
    label: 'Kustom',
    shortLabel: 'Kustom',
    description: 'Konfigurasi efek grafis pilihanmu sendiri secara real-time',
    barTheme: 'max',
    effects: {
      liquidGlass: true,
      glassLens: true,
      lyricsBlur: true,
      coverGlow: true,
      animatedCovers: true,
      springAnimations: true,
      highRefreshRate: true,
      audioVisualizer: true,
      hapticFeedback: true,
      autoClearRam: true,
    },
  },
};

export const PERFORMANCE_MODE_ORDER: PerformanceModeId[] = [
  'auto',
  'balanced',
  'max',
  'gaming',
  'sleep',
  'eco',
  'custom',
];

export interface DeviceCapabilities {
  ramGb: number;
  cores: number;
  isLowEnd: boolean;
  recommendedMode: Exclude<PerformanceModeId, 'auto' | 'custom'>;
}

export function detectDeviceCapabilities(): DeviceCapabilities {
  if (typeof navigator === 'undefined') {
    return { ramGb: 4, cores: 4, isLowEnd: false, recommendedMode: 'balanced' };
  }
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    hardwareConcurrency?: number;
  };
  const ramGb = typeof nav.deviceMemory === 'number' && nav.deviceMemory > 0 ? nav.deviceMemory : 4;
  const cores =
    typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0
      ? nav.hardwareConcurrency
      : 4;
  const isLowEnd = ramGb <= 3 || cores <= 4;

  let recommendedMode: Exclude<PerformanceModeId, 'auto' | 'custom'> = 'balanced';
  if (ramGb <= 2) {
    recommendedMode = 'eco';
  } else if (ramGb <= 4 || isLowEnd) {
    recommendedMode = 'balanced';
  } else {
    recommendedMode = 'max';
  }

  return { ramGb, cores, isLowEnd, recommendedMode };
}

export function countActiveEffects(effects: PerformanceEffects): number {
  return PERFORMANCE_EFFECT_META.reduce(
    (sum, item) => sum + (effects[item.key] ? 1 : 0),
    0
  );
}

export function resolveEffectiveEffects(
  mode: PerformanceModeId,
  customEffects: PerformanceEffects,
  options: { isEcoShieldActive?: boolean; isSleepOverrideActive?: boolean } = {}
): PerformanceEffects {
  if (options.isSleepOverrideActive) {
    return { ...PERFORMANCE_MODE_PRESETS.sleep.effects };
  }
  if (options.isEcoShieldActive) {
    return { ...PERFORMANCE_MODE_PRESETS.eco.effects };
  }
  if (mode === 'custom') {
    return { ...customEffects };
  }
  if (mode === 'auto') {
    const caps = detectDeviceCapabilities();
    return { ...PERFORMANCE_MODE_PRESETS[caps.recommendedMode].effects, autoClearRam: true };
  }
  return { ...PERFORMANCE_MODE_PRESETS[mode].effects };
}

export function applyPerformanceDatasetToDom(
  effects: PerformanceEffects,
  isAppBackground: boolean
): void {
  if (typeof document === 'undefined') return;
  const ds = document.documentElement.dataset;

  for (const meta of PERFORMANCE_EFFECT_META) {
    ds[meta.datasetAttr] = effects[meta.key] ? 'on' : 'off';
  }
  ds.appBackground = isAppBackground ? 'true' : 'false';
}

export interface DeviceBenchmarkResult {
  measuredFps: number;
  refreshRateHz: 60 | 90 | 120;
  ramGb: number;
  appMemoryMb: number | null;
  recommendedMode: 'eco' | 'balanced' | 'max' | 'gaming';
  recommendedLabel: string;
  diagnosis: string;
}

export function runDeviceBenchmark(
  onProgress?: (percent: number) => void,
  durationMs = 3000
): Promise<DeviceBenchmarkResult> {
  return new Promise((resolve) => {
    const caps = detectDeviceCapabilities();
    if (typeof window === 'undefined' || typeof requestAnimationFrame !== 'function') {
      resolve({
        measuredFps: 60,
        refreshRateHz: 60,
        ramGb: caps.ramGb,
        appMemoryMb: null,
        recommendedMode: 'balanced',
        recommendedLabel: PERFORMANCE_MODE_PRESETS.balanced.label,
        diagnosis: 'Perangkat siap menjalankan Nocty pada mode Seimbang.',
      });
      return;
    }

    const frameDeltas: number[] = [];
    let startTime = 0;
    let lastTime = 0;
    let rafId = 0;

    const finish = () => {
      cancelAnimationFrame(rafId);
      onProgress?.(100);

      const elapsedSec = Math.max(0.5, (lastTime - startTime) / 1000);
      const totalFrames = frameDeltas.length + 1;
      const measuredFps = Math.max(15, Math.min(144, Math.round(totalFrames / elapsedSec)));

      // Infer display refresh rate from minimum/25th-percentile frame interval
      const sorted = [...frameDeltas].filter((d) => d > 2 && d < 100).sort((a, b) => a - b);
      const p25Delta = sorted.length > 0 ? sorted[Math.floor(sorted.length * 0.25)] : 16.6;
      const refreshRateHz: 60 | 90 | 120 =
        p25Delta <= 9.6 ? 120 : p25Delta <= 12.8 ? 90 : 60;

      const perfMem = (
        performance as Performance & { memory?: { usedJSHeapSize?: number } }
      ).memory;
      const appMemoryMb =
        perfMem && typeof perfMem.usedJSHeapSize === 'number'
          ? Math.round((perfMem.usedJSHeapSize / (1024 * 1024)) * 10) / 10
          : null;

      let recommendedMode: 'eco' | 'balanced' | 'max' | 'gaming' = 'balanced';
      let diagnosis = '';

      if (measuredFps < 38 || caps.ramGb <= 2) {
        recommendedMode = 'eco';
        diagnosis = `Terdeteksi ${measuredFps} FPS dengan RAM ${caps.ramGb} GB. Mode Hemat disarankan agar scrolling & pemutar tetap mulus tanpa lag.`;
      } else if (measuredFps >= 55 && caps.ramGb >= 6) {
        recommendedMode = 'max';
        diagnosis = `Performa GPU sangat kencang (${measuredFps} FPS · ${refreshRateHz}Hz). Perangkat kuat menjalankan seluruh efek Apple Liquid Glass.`;
      } else if (caps.ramGb <= 3) {
        recommendedMode = 'gaming';
        diagnosis = `RAM terbatas (${caps.ramGb} GB) dengan ${measuredFps} FPS. Mode Gaming & Multitasking menjaga memori tetap longgar.`;
      } else {
        recommendedMode = 'balanced';
        diagnosis = `Performa stabil di ${measuredFps} FPS (${refreshRateHz}Hz). Mode Seimbang memberikan tampilan kaca halus dan konsumsi RAM ringan.`;
      }

      resolve({
        measuredFps,
        refreshRateHz,
        ramGb: caps.ramGb,
        appMemoryMb,
        recommendedMode,
        recommendedLabel: PERFORMANCE_MODE_PRESETS[recommendedMode].label,
        diagnosis,
      });
    };

    const tick = (now: number) => {
      if (!startTime) {
        startTime = now;
        lastTime = now;
        rafId = requestAnimationFrame(tick);
        return;
      }

      const delta = now - lastTime;
      lastTime = now;
      if (delta > 0) {
        frameDeltas.push(delta);
      }

      const elapsed = now - startTime;
      const pct = Math.min(99, Math.round((elapsed / durationMs) * 100));
      onProgress?.(pct);

      if (elapsed >= durationMs) {
        finish();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  });
}

export interface BatteryManagerLike extends EventTarget {
  level: number;
  charging: boolean;
}

export async function getBatteryManagerSafe(): Promise<BatteryManagerLike | null> {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    getBattery?: () => Promise<BatteryManagerLike>;
  };
  if (typeof nav.getBattery !== 'function') return null;
  try {
    return await nav.getBattery();
  } catch {
    return null;
  }
}
