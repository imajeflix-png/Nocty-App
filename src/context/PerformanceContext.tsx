import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BatteryManagerLike,
  DeviceCapabilities,
  PERFORMANCE_MODE_PRESETS,
  PerformanceEffectKey,
  PerformanceEffects,
  PerformanceModeId,
  applyPerformanceDatasetToDom,
  countActiveEffects,
  detectDeviceCapabilities,
  getBatteryManagerSafe,
  resolveEffectiveEffects,
} from '../services/performanceService';
import {
  ClearImageCacheResult,
  ImageCacheStats,
  clearImageCache,
  getImageCacheStats,
  initImageCacheGuard,
} from '../services/imageLoaderService';
import { setHapticFeedbackEnabledState } from '../utils/haptics';

const PERF_STORAGE_KEY = 'nocty_performance_settings_v1';

interface StoredPerfConfig {
  mode: PerformanceModeId;
  customEffects: PerformanceEffects;
  batteryShieldEnabled: boolean;
}

function loadStoredPerfConfig(): StoredPerfConfig {
  const defaultEffects = { ...PERFORMANCE_MODE_PRESETS.auto.effects };
  try {
    const raw = localStorage.getItem(PERF_STORAGE_KEY);
    if (!raw) {
      return {
        mode: 'auto',
        customEffects: defaultEffects,
        batteryShieldEnabled: true,
      };
    }
    const parsed = JSON.parse(raw) as Partial<StoredPerfConfig>;
    const validMode: PerformanceModeId =
      parsed.mode && parsed.mode in PERFORMANCE_MODE_PRESETS
        ? (parsed.mode as PerformanceModeId)
        : 'auto';
    return {
      mode: validMode,
      customEffects: {
        ...defaultEffects,
        ...(parsed.customEffects || {}),
      },
      batteryShieldEnabled:
        typeof parsed.batteryShieldEnabled === 'boolean'
          ? parsed.batteryShieldEnabled
          : true,
    };
  } catch {
    return {
      mode: 'auto',
      customEffects: defaultEffects,
      batteryShieldEnabled: true,
    };
  }
}

function saveStoredPerfConfig(cfg: StoredPerfConfig): void {
  try {
    localStorage.setItem(PERF_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota restriction
  }
}

interface PerformanceContextValue {
  mode: PerformanceModeId;
  effectiveModeLabel: string;
  activePresetMeta: (typeof PERFORMANCE_MODE_PRESETS)[PerformanceModeId];
  effectiveEffects: PerformanceEffects;
  activeEffectCount: number;
  deviceCaps: DeviceCapabilities;
  batteryShieldEnabled: boolean;
  batteryLevelPct: number | null;
  isBatteryCharging: boolean;
  batterySupported: boolean;
  isEcoShieldActive: boolean;
  isSleepTimerAutoSleepActive: boolean;
  isAppBackground: boolean;
  imageCacheStats: ImageCacheStats;
  setPerformanceMode: (mode: PerformanceModeId) => void;
  toggleEffect: (key: PerformanceEffectKey) => void;
  toggleBatteryShield: () => void;
  setSleepTimerAutoSleepActive: (active: boolean) => void;
  setActiveCoverUrlForGuard: (url: string | undefined) => void;
  clearRamImageCache: () => ClearImageCacheResult;
  refreshImageCacheStats: () => void;
}

const PerformanceContext = createContext<PerformanceContextValue | null>(null);

export const PerformanceProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const initialConfig = useMemo(() => loadStoredPerfConfig(), []);
  const deviceCaps = useMemo(() => detectDeviceCapabilities(), []);

  const [mode, setMode] = useState<PerformanceModeId>(initialConfig.mode);
  const [customEffects, setCustomEffects] = useState<PerformanceEffects>(
    initialConfig.customEffects
  );
  const [batteryShieldEnabled, setBatteryShieldEnabled] = useState<boolean>(
    initialConfig.batteryShieldEnabled
  );

  const [batterySupported, setBatterySupported] = useState(false);
  const [batteryLevelPct, setBatteryLevelPct] = useState<number | null>(null);
  const [isBatteryCharging, setIsBatteryCharging] = useState(true);
  const [isSleepTimerAutoSleepActive, setSleepTimerAutoSleepActive] = useState(false);
  const [isAppBackground, setIsAppBackground] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );
  const [imageCacheStats, setImageCacheStats] = useState<ImageCacheStats>(() =>
    getImageCacheStats()
  );

  const activeCoverUrlRef = useRef<string | undefined>(undefined);

  const isEcoShieldActive =
    batteryShieldEnabled &&
    batterySupported &&
    batteryLevelPct !== null &&
    batteryLevelPct < 20 &&
    !isBatteryCharging;

  const effectiveEffects = useMemo(
    () =>
      resolveEffectiveEffects(mode, customEffects, {
        isEcoShieldActive,
        isSleepOverrideActive: isSleepTimerAutoSleepActive,
      }),
    [mode, customEffects, isEcoShieldActive, isSleepTimerAutoSleepActive]
  );

  const activeEffectCount = useMemo(
    () => countActiveEffects(effectiveEffects),
    [effectiveEffects]
  );

  // Persist user configuration
  useEffect(() => {
    saveStoredPerfConfig({
      mode,
      customEffects,
      batteryShieldEnabled,
    });
  }, [mode, customEffects, batteryShieldEnabled]);

  // Apply 10 dataset flags + background GPU auto-freeze immediately to <html>
  useEffect(() => {
    applyPerformanceDatasetToDom(effectiveEffects, isAppBackground);
    setHapticFeedbackEnabledState(effectiveEffects.hapticFeedback);
  }, [effectiveEffects, isAppBackground]);

  // Track document.hidden for GPU Auto-Freeze in background (never stops audio or NoctyNative lyrics)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      setIsAppBackground(document.hidden);
    };
    onVisibilityChange();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Battery Status API (< 20% Smart Eco Shield) with safe fallback
  useEffect(() => {
    let mounted = true;
    let batteryRef: BatteryManagerLike | null = null;

    const syncBattery = () => {
      if (!mounted || !batteryRef) return;
      setBatteryLevelPct(Math.round(batteryRef.level * 100));
      setIsBatteryCharging(Boolean(batteryRef.charging));
    };

    getBatteryManagerSafe().then((bat) => {
      if (!mounted || !bat) return;
      batteryRef = bat;
      setBatterySupported(true);
      syncBattery();
      bat.addEventListener('levelchange', syncBattery);
      bat.addEventListener('chargingchange', syncBattery);
    });

    return () => {
      mounted = false;
      if (batteryRef) {
        batteryRef.removeEventListener('levelchange', syncBattery);
        batteryRef.removeEventListener('chargingchange', syncBattery);
      }
    };
  }, []);

  const refreshImageCacheStats = useCallback(() => {
    setImageCacheStats(getImageCacheStats());
  }, []);

  const autoClearRamRef = useRef(effectiveEffects.autoClearRam);
  autoClearRamRef.current = effectiveEffects.autoClearRam;

  // Bounded LRU image cache memory guard (15s heap check + visibility + native nocty-low-memory)
  useEffect(() => {
    const cleanup = initImageCacheGuard(
      () => activeCoverUrlRef.current,
      () => autoClearRamRef.current,
      () => {
        setImageCacheStats(getImageCacheStats());
      }
    );
    const statsTimer = window.setInterval(() => {
      setImageCacheStats(getImageCacheStats());
    }, 8000);
    return () => {
      cleanup();
      window.clearInterval(statsTimer);
    };
  }, []);

  const setActiveCoverUrlForGuard = useCallback((url: string | undefined) => {
    activeCoverUrlRef.current = url;
  }, []);

  const setPerformanceMode = useCallback((nextMode: PerformanceModeId) => {
    setMode(nextMode);
    if (nextMode !== 'custom') {
      const resolved =
        nextMode === 'auto'
          ? {
              ...PERFORMANCE_MODE_PRESETS[detectDeviceCapabilities().recommendedMode].effects,
              autoClearRam: true,
            }
          : PERFORMANCE_MODE_PRESETS[nextMode].effects;
      setCustomEffects({ ...resolved });
    }
  }, []);

  const toggleEffect = useCallback(
    (key: PerformanceEffectKey) => {
      setCustomEffects((prev) => {
        const base = mode === 'custom' ? prev : effectiveEffects;
        return {
          ...base,
          [key]: !base[key],
        };
      });
      setMode('custom');
    },
    [effectiveEffects, mode]
  );

  const toggleBatteryShield = useCallback(() => {
    setBatteryShieldEnabled((prev) => !prev);
  }, []);

  const clearRamImageCache = useCallback(() => {
    const res = clearImageCache(activeCoverUrlRef.current);
    setImageCacheStats(getImageCacheStats());
    return res;
  }, []);

  const activePresetMeta = isSleepTimerAutoSleepActive
    ? PERFORMANCE_MODE_PRESETS.sleep
    : isEcoShieldActive
      ? PERFORMANCE_MODE_PRESETS.eco
      : PERFORMANCE_MODE_PRESETS[mode];

  const effectiveModeLabel = isSleepTimerAutoSleepActive
    ? 'Mode Tidur'
    : isEcoShieldActive
      ? 'Hemat (Pelindung)'
      : PERFORMANCE_MODE_PRESETS[mode].shortLabel;

  const value = useMemo<PerformanceContextValue>(
    () => ({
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
      isAppBackground,
      imageCacheStats,
      setPerformanceMode,
      toggleEffect,
      toggleBatteryShield,
      setSleepTimerAutoSleepActive,
      setActiveCoverUrlForGuard,
      clearRamImageCache,
      refreshImageCacheStats,
    }),
    [
      activeEffectCount,
      activePresetMeta,
      batteryLevelPct,
      batteryShieldEnabled,
      batterySupported,
      clearRamImageCache,
      deviceCaps,
      effectiveEffects,
      effectiveModeLabel,
      imageCacheStats,
      isAppBackground,
      isBatteryCharging,
      isEcoShieldActive,
      isSleepTimerAutoSleepActive,
      mode,
      refreshImageCacheStats,
      setActiveCoverUrlForGuard,
      setPerformanceMode,
      toggleBatteryShield,
      toggleEffect,
    ]
  );

  return (
    <PerformanceContext.Provider value={value}>{children}</PerformanceContext.Provider>
  );
};

export function usePerformance(): PerformanceContextValue {
  const ctx = useContext(PerformanceContext);
  if (!ctx) {
    throw new Error('usePerformance harus digunakan di dalam PerformanceProvider');
  }
  return ctx;
}
