import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { setHapticFeedbackEnabledState, triggerHaptic } from '../utils/haptics';
import { setAdaptiveNetworkModeEnabledState } from '../utils/networkTelemetry';
import { ProfileBgType } from '../lib/supabase';
import { safeJsonParse, safeStringArray } from '../utils/safeArray';
import {
  NoctyReleaseUpdate,
  UpdateCheckResult,
  checkForNoctyUpdates,
  getCurrentAppVersion,
} from '../services/updateService';
import {
  NativeIslandShape,
  NativeIslandStyle,
  NativeLockMode,
  ensureNoctyNativeBridgeRegistered,
  getNativeIslandAndLockConfig,
  isNativeAndroidRuntime,
  openNativeAccessibilitySettings,
  openNativeAppSettings,
  openNativeBrandBatteryProtection,
  openNativeOverlaySettings,
  requestAllNativePermissions,
  requestNativeBackgroundAudioPermission,
  requestNativeCameraPermission,
  requestNativeNotificationPermission,
  requestNativeOverlayPermission,
  requestNativeStoragePermission,
  syncNativePermissions,
} from '../utils/noctyNativeBridge';

import {
  HiFiAudioConfig,
  StreamingQualityId,
  getHiFiAudioConfig,
  updateHiFiAudioConfig,
} from '../services/audioEqualizerService';

const SETTINGS_STORAGE_KEY = 'nocty_app_settings_v1';
const NOTIF_VISUAL_MODE_STORAGE_KEY = 'nocty_notif_visual_mode';
const USER_PROFILE_STORAGE_KEY = 'nocty_user_profile_v1';

const TEMP_CACHE_KEYS = [
  'nocty_search_cache_v1',
  'nocty_curated_cache_v1',
  'nocty_stream_cache_v1',
  'nocty_lyrics_cache_v1',
];

export type BrowserPermissionState = 'granted' | 'prompt' | 'denied' | 'unsupported';
export type NotifVisualMode = 'cover' | 'mv';

export interface UserProfileState {
  displayName: string;
  username: string;
  bio: string;
  avatarUrl: string;
  personaTags: string[];
  bgType: ProfileBgType;
  bgMediaUrl: string;
}
export type IslandShape = NativeIslandShape;
export type IslandStyle = NativeIslandStyle;
export type LockScreenMode = NativeLockMode;

export interface AppSettingsState {
  // A. Izin Sistem & Aksesibilitas
  mediaNotificationsEnabled: boolean;
  backgroundPlaybackEnabled: boolean;
  galleryStorageEnabled: boolean;
  cameraScannerEnabled: boolean;
  hapticFeedbackEnabled: boolean;
  // B. Pemutar & Jaringan Pintar
  adaptiveNetworkEnabled: boolean;
  dynamicIslandEnabled: boolean;
  notifVisualMode: NotifVisualMode;
  islandShape: IslandShape;
  islandStyle: IslandStyle;
  islandOffsetX: number;
  lockMode: LockScreenMode;
  // C. Sosial & Studio
  twinNotificationsEnabled: boolean;
  slipAutoVibeEnabled: boolean;
  // D. Pemutaran & Audio Hi-Fi
  streamingQuality: StreamingQualityId;
  volumeNormalization: boolean;
  skipSilence: boolean;
}

const initialHiFi: HiFiAudioConfig = getHiFiAudioConfig();

const DEFAULT_SETTINGS: AppSettingsState = {
  mediaNotificationsEnabled: false,
  backgroundPlaybackEnabled: true,
  galleryStorageEnabled: true,
  cameraScannerEnabled: false,
  hapticFeedbackEnabled: true,
  adaptiveNetworkEnabled: true,
  dynamicIslandEnabled: true,
  notifVisualMode: 'cover',
  islandShape: 'pill',
  islandStyle: 'oled',
  islandOffsetX: 0,
  lockMode: 'system',
  twinNotificationsEnabled: true,
  slipAutoVibeEnabled: true,
  streamingQuality: initialHiFi.streamingQuality,
  volumeNormalization: initialHiFi.volumeNormalization,
  skipSilence: initialHiFi.skipSilence,
};

const DEFAULT_USER_PROFILE: UserProfileState = {
  displayName: 'Pendengar Nocty',
  username: 'pendengar_nocty',
  bio: 'Menemukan ketenangan di setiap frekuensi malam, lirik sinkron, dan suara Hi-Fi.',
  avatarUrl: '',
  personaTags: ['@sang-burung-hantu', '@lofi', '@indie', '@jam-sunyi'],
  bgType: 'gradient',
  bgMediaUrl: '',
};

const VALID_BG_TYPES: ProfileBgType[] = ['cover', 'mv', 'photo', 'video', 'gradient'];

function normalizeBgType(val: unknown): ProfileBgType {
  return VALID_BG_TYPES.includes(val as ProfileBgType) ? (val as ProfileBgType) : 'gradient';
}

function loadSavedUserProfile(): UserProfileState {
  try {
    const raw = localStorage.getItem(USER_PROFILE_STORAGE_KEY);
    if (!raw) {
      const twinSavedName = localStorage.getItem('nocty_twin_username_v1')?.trim();
      if (twinSavedName) {
        return {
          ...DEFAULT_USER_PROFILE,
          displayName: twinSavedName,
          username: twinSavedName.toLowerCase().replace(/[^a-z0-9_]/g, '_') || 'pendengar_nocty',
        };
      }
      return DEFAULT_USER_PROFILE;
    }
    const parsed = safeJsonParse<Partial<UserProfileState>>(raw, {});
    const safeTags = safeStringArray(parsed.personaTags).slice(0, 6);
    return {
      displayName:
        typeof parsed.displayName === 'string' && parsed.displayName.trim()
          ? parsed.displayName.trim().slice(0, 32)
          : DEFAULT_USER_PROFILE.displayName,
      username:
        typeof parsed.username === 'string' && parsed.username.trim()
          ? parsed.username.trim().replace(/^@+/, '').toLowerCase().slice(0, 28)
          : DEFAULT_USER_PROFILE.username,
      bio:
        typeof parsed.bio === 'string'
          ? parsed.bio.slice(0, 160)
          : DEFAULT_USER_PROFILE.bio,
      avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : '',
      personaTags: safeTags.length > 0 ? safeTags : DEFAULT_USER_PROFILE.personaTags,
      bgType: normalizeBgType(parsed.bgType),
      bgMediaUrl: typeof parsed.bgMediaUrl === 'string' ? parsed.bgMediaUrl : '',
    };
  } catch {
    return DEFAULT_USER_PROFILE;
  }
}

function saveUserProfile(profile: UserProfileState): void {
  try {
    localStorage.setItem(USER_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage error
  }
}

function loadSavedNotifVisualMode(): NotifVisualMode {
  try {
    const raw = localStorage.getItem(NOTIF_VISUAL_MODE_STORAGE_KEY);
    return raw === 'mv' ? 'mv' : 'cover';
  } catch {
    return 'cover';
  }
}

function saveNotifVisualMode(mode: NotifVisualMode): void {
  try {
    localStorage.setItem(NOTIF_VISUAL_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota / private mode restriction
  }
}

function loadSavedSettings(): AppSettingsState {
  const persistedVisualMode = loadSavedNotifVisualMode();
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_SETTINGS,
        notifVisualMode: persistedVisualMode,
      };
    }
    const parsed = JSON.parse(raw) as Partial<AppSettingsState>;
    const mergedMode: NotifVisualMode =
      persistedVisualMode === 'mv' || (!localStorage.getItem(NOTIF_VISUAL_MODE_STORAGE_KEY) && parsed.notifVisualMode === 'mv')
        ? 'mv'
        : 'cover';
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      notifVisualMode: mergedMode,
    };
  } catch {
    return {
      ...DEFAULT_SETTINGS,
      notifVisualMode: persistedVisualMode,
    };
  }
}

function saveSettings(next: AppSettingsState): void {
  saveNotifVisualMode(next.notifVisualMode);
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota / private mode restriction
  }
}

export interface BrowserPermissionsStatus {
  notifications: BrowserPermissionState;
  batteryOptimization: BrowserPermissionState;
  storage: BrowserPermissionState;
  camera: BrowserPermissionState;
  overlay: BrowserPermissionState;
  accessibility: BrowserPermissionState;
  storagePersisted: boolean;
  wakeLockSupported: boolean;
  isNativeAndroid: boolean;
}

export interface PermissionRequestOptions {
  openSettingsIfDenied?: boolean;
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

interface SettingsContextValue {
  settings: AppSettingsState;
  permissions: BrowserPermissionsStatus;
  cacheSizeBytes: number;
  formattedCacheSize: string;
  isClearingCache: boolean;
  syncBrowserPermissions: () => Promise<void>;
  refreshCacheEstimate: () => Promise<void>;
  requestNotificationAccess: (
    opts?: PermissionRequestOptions
  ) => Promise<{ permission: BrowserPermissionState }>;
  requestBackgroundAudioAccess: (
    opts?: PermissionRequestOptions
  ) => Promise<{ permission: BrowserPermissionState }>;
  requestStorageAccess: (
    opts?: PermissionRequestOptions
  ) => Promise<{ permission: BrowserPermissionState }>;
  requestAllPermissions: () => Promise<void>;
  toggleMediaNotifications: () => Promise<{ permission: BrowserPermissionState }>;
  toggleBackgroundPlayback: (opts?: { skipNativeExemptionPrompt?: boolean }) => Promise<void>;
  toggleGalleryStorage: () => Promise<void>;
  toggleCameraScanner: () => Promise<{ permission: BrowserPermissionState }>;
  toggleHapticFeedback: () => void;
  toggleAdaptiveNetwork: () => void;
  toggleDynamicIsland: () => Promise<void>;
  setNotifVisualMode: (mode: NotifVisualMode) => void;
  toggleNotifVisualMode: () => NotifVisualMode;
  setIslandShapeAndStyle: (shape: IslandShape, style: IslandStyle) => void;
  nudgeIslandHorizontal: (deltaPx: number) => void;
  setLockScreenMode: (mode: LockScreenMode) => void;
  openLockScreenPreview: () => Promise<'opened' | 'web-fallback'>;
  toggleTwinNotifications: () => void;
  toggleSlipAutoVibe: () => void;
  setStreamingQuality: (quality: StreamingQualityId) => void;
  toggleVolumeNormalization: () => void;
  toggleSkipSilence: () => void;
  userProfile: UserProfileState;
  updateUserProfile: (patch: Partial<UserProfileState>) => void;
  openSystemSettings: () => Promise<'opened' | 'web-fallback'>;
  openOverlayPermissionSettings: () => Promise<'opened' | 'web-fallback'>;
  openXiaomiBatterySettings: () => Promise<'opened' | 'web-fallback'>;
  openBrandBatteryProtection: () => Promise<'opened' | 'web-fallback'>;
  openAccessibilityPermissionSettings: () => Promise<'opened' | 'web-fallback'>;
  clearAppCache: () => Promise<number>;
  availableUpdate: NoctyReleaseUpdate | null;
  isCheckingUpdate: boolean;
  checkForUpdates: () => Promise<UpdateCheckResult>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  ensureNoctyNativeBridgeRegistered();

  const [settings, setSettings] = useState<AppSettingsState>(() => {
    const initial = loadSavedSettings();
    setAdaptiveNetworkModeEnabledState(initial.adaptiveNetworkEnabled);
    setHapticFeedbackEnabledState(initial.hapticFeedbackEnabled);
    updateHiFiAudioConfig({
      streamingQuality: initial.streamingQuality,
      volumeNormalization: initial.volumeNormalization,
      skipSilence: initial.skipSilence,
    });
    return initial;
  });
  const [userProfile, setUserProfile] = useState<UserProfileState>(() => loadSavedUserProfile());

  const [permissions, setPermissions] = useState<BrowserPermissionsStatus>(() => {
    const nativeAndroid = isNativeAndroidRuntime();
    return {
      notifications: nativeAndroid
        ? 'prompt'
        : typeof Notification !== 'undefined'
          ? (Notification.permission === 'default'
              ? 'prompt'
              : Notification.permission) as BrowserPermissionState
          : 'unsupported',
      batteryOptimization: nativeAndroid ? 'prompt' : 'granted',
      storage: 'prompt',
      camera: 'prompt',
      overlay: nativeAndroid ? 'prompt' : 'granted',
      accessibility: nativeAndroid ? 'prompt' : 'unsupported',
      storagePersisted: false,
      wakeLockSupported: typeof navigator !== 'undefined' && 'wakeLock' in navigator,
      isNativeAndroid: nativeAndroid,
    };
  });

  const [cacheSizeBytes, setCacheSizeBytes] = useState<number>(0);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<NoctyReleaseUpdate | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);

  const checkForUpdates = useCallback(async (): Promise<UpdateCheckResult> => {
    setIsCheckingUpdate(true);
    try {
      const result = await checkForNoctyUpdates(getCurrentAppVersion());
      if (result.hasUpdate && result.update) {
        setAvailableUpdate(result.update);
      } else if (!result.error) {
        setAvailableUpdate(null);
      }
      return result;
    } finally {
      setIsCheckingUpdate(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void checkForUpdates();
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [checkForUpdates]);

  const updateSettings = useCallback(
    (updater: (prev: AppSettingsState) => AppSettingsState) => {
      setSettings((prev) => {
        const next = updater(prev);
        saveSettings(next);
        setAdaptiveNetworkModeEnabledState(next.adaptiveNetworkEnabled);
        setHapticFeedbackEnabledState(next.hapticFeedbackEnabled);
        return next;
      });
    },
    []
  );

  const syncBrowserPermissions = useCallback(async () => {
    ensureNoctyNativeBridgeRegistered();
    const nativeAndroid = isNativeAndroidRuntime();

    let storagePersisted = false;
    if (typeof navigator !== 'undefined' && navigator.storage?.persisted) {
      try {
        storagePersisted = await navigator.storage.persisted();
      } catch {
        storagePersisted = false;
      }
    }

    if (nativeAndroid) {
      const nativeSnap = await syncNativePermissions();

      setPermissions({
        notifications: nativeSnap.notifications,
        batteryOptimization: nativeSnap.batteryOptimization,
        storage: nativeSnap.storage,
        camera: nativeSnap.camera,
        overlay: nativeSnap.overlay,
        accessibility: nativeSnap.accessibility || 'prompt',
        storagePersisted,
        wakeLockSupported: typeof navigator !== 'undefined' && 'wakeLock' in navigator,
        isNativeAndroid: true,
      });

      setSettings((prev) => {
        let changed = false;
        const next = { ...prev };
        if (nativeSnap.notifications === 'denied' && prev.mediaNotificationsEnabled) {
          next.mediaNotificationsEnabled = false;
          changed = true;
        } else if (nativeSnap.notifications === 'granted' && !prev.mediaNotificationsEnabled) {
          next.mediaNotificationsEnabled = true;
          changed = true;
        }
        if (nativeSnap.camera === 'denied' && prev.cameraScannerEnabled) {
          next.cameraScannerEnabled = false;
          changed = true;
        } else if (nativeSnap.camera === 'granted' && !prev.cameraScannerEnabled) {
          next.cameraScannerEnabled = true;
          changed = true;
        }
        if (nativeSnap.storage === 'denied' && prev.galleryStorageEnabled) {
          next.galleryStorageEnabled = false;
          changed = true;
        } else if (nativeSnap.storage === 'granted' && !prev.galleryStorageEnabled) {
          next.galleryStorageEnabled = true;
          changed = true;
        }
        if (nativeSnap.batteryOptimization === 'granted' && !prev.backgroundPlaybackEnabled) {
          next.backgroundPlaybackEnabled = true;
          changed = true;
        }
        if (nativeSnap.overlay === 'granted' && !prev.dynamicIslandEnabled) {
          next.dynamicIslandEnabled = true;
          changed = true;
        }
        if (changed) saveSettings(next);
        return changed ? next : prev;
      });
      return;
    }

    let notifState: BrowserPermissionState = 'unsupported';
    if (typeof Notification !== 'undefined') {
      notifState = (
        Notification.permission === 'default' ? 'prompt' : Notification.permission
      ) as BrowserPermissionState;
    }

    let cameraState: BrowserPermissionState =
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function'
        ? 'prompt'
        : 'unsupported';

    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      try {
        const notifRes = await navigator.permissions.query({
          name: 'notifications' as PermissionName,
        });
        if (notifRes.state) {
          notifState = notifRes.state as BrowserPermissionState;
        }
      } catch {
        // Fallback to Notification.permission
      }

      try {
        const camRes = await navigator.permissions.query({
          name: 'camera' as PermissionName,
        });
        if (camRes.state) {
          cameraState = camRes.state as BrowserPermissionState;
        }
      } catch {
        // Safari/older browsers may not support camera in Permissions API
      }
    }

    setPermissions({
      notifications: notifState,
      batteryOptimization: 'granted',
      storage: storagePersisted ? 'granted' : 'prompt',
      camera: cameraState,
      overlay: 'granted',
      accessibility: 'unsupported',
      storagePersisted,
      wakeLockSupported: typeof navigator !== 'undefined' && 'wakeLock' in navigator,
      isNativeAndroid: false,
    });

    setSettings((prev) => {
      let changed = false;
      const next = { ...prev };
      if (notifState === 'denied' && prev.mediaNotificationsEnabled) {
        next.mediaNotificationsEnabled = false;
        changed = true;
      } else if (notifState === 'granted' && !prev.mediaNotificationsEnabled) {
        next.mediaNotificationsEnabled = true;
        changed = true;
      }
      if (cameraState === 'denied' && prev.cameraScannerEnabled) {
        next.cameraScannerEnabled = false;
        changed = true;
      } else if (cameraState === 'granted' && !prev.cameraScannerEnabled) {
        next.cameraScannerEnabled = true;
        changed = true;
      }
      if (changed) saveSettings(next);
      return changed ? next : prev;
    });
  }, []);

  const refreshCacheEstimate = useCallback(async () => {
    let totalBytes = 0;

    try {
      for (const key of TEMP_CACHE_KEYS) {
        const val = localStorage.getItem(key);
        if (val) {
          totalBytes += val.length * 2;
        }
      }
    } catch {
      // Ignore storage access errors
    }

    if (typeof caches !== 'undefined') {
      try {
        const cacheNames = await caches.keys();
        for (const name of cacheNames) {
          const cache = await caches.open(name);
          const reqs = await cache.keys();
          totalBytes += reqs.length * 24 * 1024;
        }
      } catch {
        // Ignore CacheStorage error
      }
    }

    setCacheSizeBytes(totalBytes);
  }, []);

  useEffect(() => {
    syncBrowserPermissions();
    refreshCacheEstimate();

    if (isNativeAndroidRuntime()) {
      getNativeIslandAndLockConfig()
        .then((nativeCfg) => {
          if (!nativeCfg) return;
          updateSettings((prev) => ({
            ...prev,
            islandShape: nativeCfg.islandShape === 'notch' ? 'notch' : nativeCfg.islandShape === 'pill' ? 'pill' : prev.islandShape,
            islandStyle: nativeCfg.islandStyle === 'glass' ? 'glass' : nativeCfg.islandStyle === 'oled' ? 'oled' : prev.islandStyle,
            islandOffsetX:
              typeof nativeCfg.islandOffsetX === 'number' && Number.isFinite(nativeCfg.islandOffsetX)
                ? nativeCfg.islandOffsetX
                : prev.islandOffsetX,
            lockMode:
              nativeCfg.lockMode === 'floating'
                ? 'floating'
                : nativeCfg.lockMode === 'system'
                  ? 'system'
                  : prev.lockMode,
          }));
        })
        .catch(() => {});
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        syncBrowserPermissions();
      }
    };
    const onFocus = () => {
      syncBrowserPermissions();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
    };
  }, [syncBrowserPermissions, refreshCacheEstimate, updateSettings]);

  // Keep adaptive telemetry & haptic flags synced with settings
  useEffect(() => {
    setAdaptiveNetworkModeEnabledState(settings.adaptiveNetworkEnabled);
    setHapticFeedbackEnabledState(settings.hapticFeedbackEnabled);
  }, [settings.adaptiveNetworkEnabled, settings.hapticFeedbackEnabled]);

  const requestNotificationAccess = useCallback(
    async ({ openSettingsIfDenied = true }: PermissionRequestOptions = {}) => {
      if (isNativeAndroidRuntime()) {
        if (permissions.notifications === 'denied' && openSettingsIfDenied) {
          await openNativeAppSettings();
          await syncBrowserPermissions();
          return { permission: 'denied' as BrowserPermissionState };
        }

        const nativeResult = await requestNativeNotificationPermission();
        const granted = nativeResult === 'granted';
        updateSettings((prev) => ({ ...prev, mediaNotificationsEnabled: granted }));

        if (nativeResult === 'denied' && openSettingsIfDenied) {
          await openNativeAppSettings();
        }

        await syncBrowserPermissions();
        return { permission: nativeResult };
      }

      if (typeof Notification === 'undefined') {
        updateSettings((prev) => ({ ...prev, mediaNotificationsEnabled: false }));
        await syncBrowserPermissions();
        return { permission: 'unsupported' as BrowserPermissionState };
      }

      let resultPermission: NotificationPermission = Notification.permission;
      if (resultPermission === 'default') {
        try {
          resultPermission = await Notification.requestPermission();
        } catch {
          resultPermission = Notification.permission;
        }
      }

      const mapped: BrowserPermissionState =
        resultPermission === 'default' ? 'prompt' : (resultPermission as BrowserPermissionState);
      const granted = resultPermission === 'granted';

      updateSettings((prev) => ({ ...prev, mediaNotificationsEnabled: granted }));
      await syncBrowserPermissions();
      return { permission: mapped };
    },
    [permissions.notifications, syncBrowserPermissions, updateSettings]
  );

  const requestBackgroundAudioAccess = useCallback(
    async ({ openSettingsIfDenied = false }: PermissionRequestOptions = {}) => {
      if (isNativeAndroidRuntime()) {
        const nativeResult = await requestNativeBackgroundAudioPermission();
        updateSettings((prev) => ({ ...prev, backgroundPlaybackEnabled: true }));
        if (nativeResult === 'denied' && openSettingsIfDenied) {
          await openNativeAppSettings();
        }
        await syncBrowserPermissions();
        return { permission: nativeResult };
      }

      updateSettings((prev) => ({ ...prev, backgroundPlaybackEnabled: true }));
      return { permission: 'granted' as BrowserPermissionState };
    },
    [syncBrowserPermissions, updateSettings]
  );

  const requestStorageAccess = useCallback(
    async ({ openSettingsIfDenied = true }: PermissionRequestOptions = {}) => {
      if (isNativeAndroidRuntime()) {
        if (permissions.storage === 'denied' && openSettingsIfDenied) {
          await openNativeAppSettings();
          await syncBrowserPermissions();
          return { permission: 'denied' as BrowserPermissionState };
        }

        const nativeResult = await requestNativeStoragePermission();
        const granted = nativeResult !== 'denied';
        updateSettings((prev) => ({ ...prev, galleryStorageEnabled: granted }));

        if (nativeResult === 'denied' && openSettingsIfDenied) {
          await openNativeAppSettings();
        }

        await syncBrowserPermissions();
        return { permission: nativeResult };
      }

      updateSettings((prev) => ({ ...prev, galleryStorageEnabled: true }));
      if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
        try {
          await navigator.storage.persist();
        } catch {
          // Optional persistence hint
        }
      }
      await syncBrowserPermissions();
      return { permission: 'granted' as BrowserPermissionState };
    },
    [permissions.storage, syncBrowserPermissions, updateSettings]
  );

  const toggleMediaNotifications = useCallback(async () => {
    const turningOn = !settings.mediaNotificationsEnabled || permissions.notifications !== 'granted';
    if (settings.mediaNotificationsEnabled && permissions.notifications === 'granted') {
      updateSettings((prev) => ({ ...prev, mediaNotificationsEnabled: false }));
      return { permission: permissions.notifications };
    }
    if (!turningOn) {
      updateSettings((prev) => ({ ...prev, mediaNotificationsEnabled: false }));
      return { permission: permissions.notifications };
    }
    return requestNotificationAccess({ openSettingsIfDenied: true });
  }, [
    permissions.notifications,
    requestNotificationAccess,
    settings.mediaNotificationsEnabled,
    updateSettings,
  ]);

  const toggleBackgroundPlayback = useCallback(
    async (opts?: { skipNativeExemptionPrompt?: boolean }) => {
      const needsNativeGrant =
        permissions.isNativeAndroid && permissions.batteryOptimization !== 'granted';
      const turningOn = !settings.backgroundPlaybackEnabled || needsNativeGrant;
      if (!turningOn) {
        updateSettings((prev) => ({
          ...prev,
          backgroundPlaybackEnabled: false,
        }));
        if (opts?.skipNativeExemptionPrompt) {
          await syncBrowserPermissions();
        }
        return;
      }

      if (opts?.skipNativeExemptionPrompt) {
        updateSettings((prev) => ({ ...prev, backgroundPlaybackEnabled: true }));
        await syncBrowserPermissions();
        return;
      }

      await requestBackgroundAudioAccess({ openSettingsIfDenied: false });
    },
    [
      permissions.batteryOptimization,
      permissions.isNativeAndroid,
      requestBackgroundAudioAccess,
      settings.backgroundPlaybackEnabled,
      syncBrowserPermissions,
      updateSettings,
    ]
  );

  const toggleGalleryStorage = useCallback(async () => {
    const turningOn = !settings.galleryStorageEnabled;
    if (!turningOn) {
      updateSettings((prev) => ({
        ...prev,
        galleryStorageEnabled: false,
      }));
      return;
    }

    await requestStorageAccess({ openSettingsIfDenied: true });
  }, [requestStorageAccess, settings.galleryStorageEnabled, updateSettings]);

  const toggleCameraScanner = useCallback(async () => {
    if (settings.cameraScannerEnabled && permissions.camera === 'granted') {
      updateSettings((prev) => ({ ...prev, cameraScannerEnabled: false }));
      return { permission: permissions.camera };
    }

    if (isNativeAndroidRuntime()) {
      if (permissions.camera === 'denied') {
        await openNativeAppSettings();
        await syncBrowserPermissions();
        return { permission: 'denied' as BrowserPermissionState };
      }

      const nativeResult = await requestNativeCameraPermission();
      const granted = nativeResult === 'granted';
      updateSettings((prev) => ({ ...prev, cameraScannerEnabled: granted }));

      if (nativeResult === 'denied') {
        await openNativeAppSettings();
      }

      await syncBrowserPermissions();
      return { permission: nativeResult };
    }

    if (
      typeof navigator === 'undefined' ||
      typeof navigator.mediaDevices?.getUserMedia !== 'function'
    ) {
      updateSettings((prev) => ({ ...prev, cameraScannerEnabled: false }));
      await syncBrowserPermissions();
      return { permission: 'unsupported' as BrowserPermissionState };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((t) => t.stop());
      updateSettings((prev) => ({ ...prev, cameraScannerEnabled: true }));
      await syncBrowserPermissions();
      return { permission: 'granted' as BrowserPermissionState };
    } catch {
      updateSettings((prev) => ({ ...prev, cameraScannerEnabled: false }));
      await syncBrowserPermissions();
      return { permission: 'denied' as BrowserPermissionState };
    }
  }, [permissions.camera, settings.cameraScannerEnabled, syncBrowserPermissions, updateSettings]);

  const toggleHapticFeedback = useCallback(() => {
    const nextEnabled = !settings.hapticFeedbackEnabled;
    setHapticFeedbackEnabledState(nextEnabled);
    updateSettings((prev) => ({
      ...prev,
      hapticFeedbackEnabled: nextEnabled,
    }));
    if (nextEnabled) {
      triggerHaptic(12);
    }
  }, [settings.hapticFeedbackEnabled, updateSettings]);

  const toggleAdaptiveNetwork = useCallback(() => {
    updateSettings((prev) => ({
      ...prev,
      adaptiveNetworkEnabled: !prev.adaptiveNetworkEnabled,
    }));
  }, [updateSettings]);

  const toggleDynamicIsland = useCallback(async () => {
    const needsOverlayGrant = permissions.isNativeAndroid && permissions.overlay !== 'granted';
    const turningOn = !settings.dynamicIslandEnabled || needsOverlayGrant;
    updateSettings((prev) => ({
      ...prev,
      dynamicIslandEnabled: turningOn,
    }));

    if (turningOn && isNativeAndroidRuntime()) {
      if (permissions.overlay !== 'granted') {
        await requestNativeOverlayPermission();
      }
      await syncBrowserPermissions();
    }
  }, [
    permissions.isNativeAndroid,
    permissions.overlay,
    settings.dynamicIslandEnabled,
    syncBrowserPermissions,
    updateSettings,
  ]);

  const setNotifVisualMode = useCallback(
    (mode: NotifVisualMode) => {
      const normalized: NotifVisualMode = mode === 'mv' ? 'mv' : 'cover';
      saveNotifVisualMode(normalized);
      updateSettings((prev) => ({
        ...prev,
        notifVisualMode: normalized,
      }));
    },
    [updateSettings]
  );

  const toggleNotifVisualMode = useCallback((): NotifVisualMode => {
    const next: NotifVisualMode = settings.notifVisualMode === 'mv' ? 'cover' : 'mv';
    saveNotifVisualMode(next);
    updateSettings((prev) => ({
      ...prev,
      notifVisualMode: next,
    }));
    return next;
  }, [settings.notifVisualMode, updateSettings]);

  const setIslandShapeAndStyle = useCallback(
    (shape: IslandShape, style: IslandStyle) => {
      const normalizedShape: IslandShape = shape === 'notch' ? 'notch' : 'pill';
      const normalizedStyle: IslandStyle = style === 'glass' ? 'glass' : 'oled';
      updateSettings((prev) => ({
        ...prev,
        islandShape: normalizedShape,
        islandStyle: normalizedStyle,
      }));
      try {
        window.NoctyNative?.setIslandConfig?.(normalizedShape, normalizedStyle);
      } catch {
        // Ignore bridge error
      }
    },
    [updateSettings]
  );

  const nudgeIslandHorizontal = useCallback(
    (deltaPx: number) => {
      const delta = Number.isFinite(deltaPx) ? Math.round(deltaPx) : 0;
      updateSettings((prev) => ({
        ...prev,
        islandOffsetX: delta === 0 ? 0 : prev.islandOffsetX + delta,
      }));
      try {
        window.NoctyNative?.nudgeIslandX?.(delta);
      } catch {
        // Ignore bridge error
      }
    },
    [updateSettings]
  );

  const setLockScreenMode = useCallback(
    (mode: LockScreenMode) => {
      const normalizedMode: LockScreenMode = mode === 'floating' ? 'floating' : 'system';
      updateSettings((prev) => ({
        ...prev,
        lockMode: normalizedMode,
      }));
      try {
        window.NoctyNative?.setLockScreenMode?.(normalizedMode);
      } catch {
        // Ignore bridge error
      }
    },
    [updateSettings]
  );

  const openLockScreenPreview = useCallback(async (): Promise<'opened' | 'web-fallback'> => {
    if (
      typeof window !== 'undefined' &&
      isNativeAndroidRuntime() &&
      typeof window.NoctyNative?.openLockScreenPreview === 'function'
    ) {
      try {
        await Promise.resolve(window.NoctyNative.openLockScreenPreview());
        return 'opened';
      } catch {
        return 'web-fallback';
      }
    }
    return 'web-fallback';
  }, []);

  const toggleTwinNotifications = useCallback(() => {
    updateSettings((prev) => ({
      ...prev,
      twinNotificationsEnabled: !prev.twinNotificationsEnabled,
    }));
  }, [updateSettings]);

  const toggleSlipAutoVibe = useCallback(() => {
    updateSettings((prev) => ({
      ...prev,
      slipAutoVibeEnabled: !prev.slipAutoVibeEnabled,
    }));
  }, [updateSettings]);

  const setStreamingQuality = useCallback(
    (quality: StreamingQualityId) => {
      updateHiFiAudioConfig({ streamingQuality: quality });
      updateSettings((prev) => ({
        ...prev,
        streamingQuality: quality,
      }));
    },
    [updateSettings]
  );

  const toggleVolumeNormalization = useCallback(() => {
    updateSettings((prev) => {
      const nextVal = !prev.volumeNormalization;
      updateHiFiAudioConfig({ volumeNormalization: nextVal });
      return {
        ...prev,
        volumeNormalization: nextVal,
      };
    });
  }, [updateSettings]);

  const toggleSkipSilence = useCallback(() => {
    updateSettings((prev) => {
      const nextVal = !prev.skipSilence;
      updateHiFiAudioConfig({ skipSilence: nextVal });
      return {
        ...prev,
        skipSilence: nextVal,
      };
    });
  }, [updateSettings]);

  const updateUserProfile = useCallback((patch: Partial<UserProfileState>) => {
    setUserProfile((prev) => {
      const nextTags =
        patch.personaTags !== undefined
          ? safeStringArray(patch.personaTags).slice(0, 6)
          : prev.personaTags;
      const next: UserProfileState = {
        displayName:
          typeof patch.displayName === 'string'
            ? patch.displayName.trim().slice(0, 32) || prev.displayName
            : prev.displayName,
        username:
          typeof patch.username === 'string'
            ? patch.username.trim().replace(/^@+/, '').toLowerCase().slice(0, 28) || prev.username
            : prev.username,
        bio: typeof patch.bio === 'string' ? patch.bio.slice(0, 160) : prev.bio,
        avatarUrl: typeof patch.avatarUrl === 'string' ? patch.avatarUrl : prev.avatarUrl,
        personaTags: nextTags,
        bgType: patch.bgType !== undefined ? normalizeBgType(patch.bgType) : prev.bgType,
        bgMediaUrl: typeof patch.bgMediaUrl === 'string' ? patch.bgMediaUrl : prev.bgMediaUrl,
      };
      saveUserProfile(next);
      return next;
    });
  }, []);

  const openSystemSettings = useCallback(async (): Promise<'opened' | 'web-fallback'> => {
    return openNativeAppSettings();
  }, []);

  const openOverlayPermissionSettings = useCallback(
    async (): Promise<'opened' | 'web-fallback'> => {
      return openNativeOverlaySettings();
    },
    []
  );

  const openBrandBatteryProtection = useCallback(
    async (): Promise<'opened' | 'web-fallback'> => {
      if (
        typeof window !== 'undefined' &&
        isNativeAndroidRuntime() &&
        typeof window.NoctyNative?.openBrandBatteryProtection === 'function'
      ) {
        try {
          await Promise.resolve(window.NoctyNative.openBrandBatteryProtection());
          return 'opened';
        } catch {
          // Fall through
        }
      }
      return openNativeBrandBatteryProtection();
    },
    []
  );

  const openXiaomiBatterySettings = useCallback(
    async (): Promise<'opened' | 'web-fallback'> => {
      return openBrandBatteryProtection();
    },
    [openBrandBatteryProtection]
  );

  const openAccessibilityPermissionSettings = useCallback(
    async (): Promise<'opened' | 'web-fallback'> => {
      if (
        typeof window !== 'undefined' &&
        isNativeAndroidRuntime() &&
        typeof window.NoctyNative?.openAccessibilitySettings === 'function'
      ) {
        try {
          await Promise.resolve(window.NoctyNative.openAccessibilitySettings());
          return 'opened';
        } catch {
          // Fall through
        }
      }
      return openNativeAccessibilitySettings();
    },
    []
  );

  const requestAllPermissions = useCallback(async () => {
    if (isNativeAndroidRuntime()) {
      ensureNoctyNativeBridgeRegistered();
      if (window.NoctyNative?.requestAllPermissions) {
        await Promise.resolve(window.NoctyNative.requestAllPermissions());
      } else {
        await requestAllNativePermissions();
      }
      await syncBrowserPermissions();
      const latest = await syncNativePermissions();
      updateSettings((prev) => ({
        ...prev,
        mediaNotificationsEnabled: latest.notifications === 'granted',
        backgroundPlaybackEnabled: true,
        galleryStorageEnabled: latest.storage !== 'denied',
        cameraScannerEnabled: latest.camera === 'granted',
        dynamicIslandEnabled: true,
      }));
      return;
    }

    await requestNotificationAccess({ openSettingsIfDenied: false });
    await requestBackgroundAudioAccess({ openSettingsIfDenied: false });
    await requestStorageAccess({ openSettingsIfDenied: false });
    await syncBrowserPermissions();
  }, [
    requestBackgroundAudioAccess,
    requestNotificationAccess,
    requestStorageAccess,
    syncBrowserPermissions,
    updateSettings,
  ]);

  const clearAppCache = useCallback(async (): Promise<number> => {
    setIsClearingCache(true);
    const prevBytes = cacheSizeBytes;
    try {
      for (const key of TEMP_CACHE_KEYS) {
        try {
          localStorage.removeItem(key);
        } catch {
          // ignore
        }
      }

      if (typeof caches !== 'undefined') {
        try {
          const names = await caches.keys();
          await Promise.all(names.map((n) => caches.delete(n)));
        } catch {
          // ignore
        }
      }
      await refreshCacheEstimate();
      return prevBytes;
    } finally {
      setIsClearingCache(false);
    }
  }, [cacheSizeBytes, refreshCacheEstimate]);

  const value = useMemo<SettingsContextValue>(
    () => ({
      settings,
      permissions,
      cacheSizeBytes,
      formattedCacheSize: formatBytesCompact(cacheSizeBytes),
      isClearingCache,
      syncBrowserPermissions,
      refreshCacheEstimate,
      requestNotificationAccess,
      requestBackgroundAudioAccess,
      requestStorageAccess,
      requestAllPermissions,
      toggleMediaNotifications,
      toggleBackgroundPlayback,
      toggleGalleryStorage,
      toggleCameraScanner,
      toggleHapticFeedback,
      toggleAdaptiveNetwork,
      toggleDynamicIsland,
      setNotifVisualMode,
      toggleNotifVisualMode,
      setIslandShapeAndStyle,
      nudgeIslandHorizontal,
      setLockScreenMode,
      openLockScreenPreview,
      toggleTwinNotifications,
      toggleSlipAutoVibe,
      setStreamingQuality,
      toggleVolumeNormalization,
      toggleSkipSilence,
      userProfile,
      updateUserProfile,
      openSystemSettings,
      openOverlayPermissionSettings,
      openXiaomiBatterySettings,
      openBrandBatteryProtection,
      openAccessibilityPermissionSettings,
      clearAppCache,
      availableUpdate,
      isCheckingUpdate,
      checkForUpdates,
    }),
    [
      availableUpdate,
      cacheSizeBytes,
      checkForUpdates,
      clearAppCache,
      isCheckingUpdate,
      isClearingCache,
      nudgeIslandHorizontal,
      openAccessibilityPermissionSettings,
      openBrandBatteryProtection,
      openLockScreenPreview,
      openOverlayPermissionSettings,
      openSystemSettings,
      openXiaomiBatterySettings,
      permissions,
      refreshCacheEstimate,
      requestAllPermissions,
      requestBackgroundAudioAccess,
      requestNotificationAccess,
      requestStorageAccess,
      setIslandShapeAndStyle,
      setLockScreenMode,
      setNotifVisualMode,
      setStreamingQuality,
      settings,
      syncBrowserPermissions,
      toggleAdaptiveNetwork,
      toggleBackgroundPlayback,
      toggleCameraScanner,
      toggleDynamicIsland,
      toggleGalleryStorage,
      toggleHapticFeedback,
      toggleMediaNotifications,
      toggleNotifVisualMode,
      toggleSkipSilence,
      toggleSlipAutoVibe,
      toggleTwinNotifications,
      toggleVolumeNormalization,
      updateUserProfile,
      userProfile,
    ]
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
};

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error('useSettings harus digunakan di dalam SettingsProvider');
  }
  return ctx;
}
