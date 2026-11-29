import { BrowserPermissionState } from '../context/SettingsContext';

export interface NativePermissionsSnapshot {
  notifications: BrowserPermissionState;
  batteryOptimization: BrowserPermissionState;
  storage: BrowserPermissionState;
  camera: BrowserPermissionState;
  overlay: BrowserPermissionState;
}

export interface NativePlaybackPayload {
  title: string;
  artist: string;
  artwork: string;
  duration: number;
  position: number;
  isPlaying: boolean;
  activeLyric?: string;
  showOverlay: boolean;
}

export interface NoctyNativeInterface {
  requestNotificationPermission?: () =>
    | Promise<BrowserPermissionState | { state?: string; granted?: boolean } | string>
    | BrowserPermissionState
    | { state?: string; granted?: boolean }
    | string;
  requestBackgroundAudioPermission?: () =>
    | Promise<BrowserPermissionState | { state?: string; granted?: boolean } | string>
    | BrowserPermissionState
    | { state?: string; granted?: boolean }
    | string;
  requestBatteryOptimizationExemption?: () =>
    | Promise<BrowserPermissionState | { state?: string; granted?: boolean } | string>
    | BrowserPermissionState
    | { state?: string; granted?: boolean }
    | string;
  requestStoragePermission?: () =>
    | Promise<BrowserPermissionState | { state?: string; granted?: boolean } | string>
    | BrowserPermissionState
    | { state?: string; granted?: boolean }
    | string;
  requestCameraPermission?: () =>
    | Promise<BrowserPermissionState | { state?: string; granted?: boolean } | string>
    | BrowserPermissionState
    | { state?: string; granted?: boolean }
    | string;
  requestOverlayPermission?: () =>
    | Promise<BrowserPermissionState | { state?: string; granted?: boolean } | string>
    | BrowserPermissionState
    | { state?: string; granted?: boolean }
    | string;
  openAppSettings?: () => Promise<void> | void;
  openOverlaySettings?: () => Promise<void> | void;
  checkAllPermissions?: () =>
    | Promise<Partial<NativePermissionsSnapshot> | string>
    | Partial<NativePermissionsSnapshot>
    | string;
  requestAllPermissions?: () =>
    | Promise<Partial<NativePermissionsSnapshot> | string>
    | Partial<NativePermissionsSnapshot>
    | string;
  updatePlaybackState?: (payload: NativePlaybackPayload | string) => Promise<void> | void;
  hidePlaybackOverlay?: () => Promise<void> | void;
}

export interface DynamicIslandCapacitorPlugin {
  updateState?: (options: {
    title: string;
    artist: string;
    isPlaying: boolean;
    artwork: string;
    duration?: number;
    position?: number;
    activeLyric?: string;
    showOverlay?: boolean;
  }) => Promise<{ canDrawOverlays?: boolean }>;
  hide?: () => Promise<void>;
  checkOverlayPermission?: () => Promise<{ granted: boolean }>;
  requestOverlayPermission?: () => Promise<{ granted?: boolean; state?: string } | void>;
  requestBatteryOptimizationExemption?: () => Promise<{ state?: string; granted?: boolean }>;
  requestStoragePermission?: () => Promise<{ state?: string; granted?: boolean }>;
  requestCameraPermission?: () => Promise<{ state?: string; granted?: boolean }>;
  checkSystemPermissions?: () => Promise<{
    notifications?: BrowserPermissionState;
    camera?: BrowserPermissionState;
    storage?: BrowserPermissionState;
    batteryOptimization?: BrowserPermissionState;
    overlay?: BrowserPermissionState;
  }>;
  requestNotificationPermission?: () => Promise<{ state?: string; granted?: boolean }>;
  openAppSettings?: () => Promise<void>;
  addListener?: (
    eventName: 'islandAction',
    listenerFunc: (data: { action: string }) => void
  ) => Promise<{ remove: () => Promise<void> | void }> | { remove: () => void };
}

declare global {
  interface Window {
    NoctyNative?: NoctyNativeInterface;
    __NOCTY_EXTERNAL_NATIVE__?: NoctyNativeInterface;
  }
}

const externalNativeRef: NoctyNativeInterface | undefined =
  typeof window !== 'undefined' ? window.NoctyNative : undefined;

function getCapacitorIslandPlugin(): DynamicIslandCapacitorPlugin | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.Capacitor?.Plugins?.DynamicIsland as DynamicIslandCapacitorPlugin | undefined;
}

export function isNativeAndroidRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.Capacitor?.isNativePlatform?.()) return true;
  if (externalNativeRef) return true;
  if (typeof navigator !== 'undefined' && /\bwv\b/i.test(navigator.userAgent) && /Android/i.test(navigator.userAgent)) {
    return Boolean(window.Capacitor?.Plugins?.DynamicIsland);
  }
  return false;
}

function normalizePermissionResult(
  raw: unknown,
  fallback: BrowserPermissionState = 'prompt'
): BrowserPermissionState {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw === 'string') {
    const trimmed = raw.trim().toLowerCase();
    if (trimmed === 'granted' || trimmed === 'true' || trimmed === 'ok') return 'granted';
    if (trimmed === 'denied' || trimmed === 'false') return 'denied';
    if (trimmed === 'prompt') return 'prompt';
    try {
      return normalizePermissionResult(JSON.parse(raw), fallback);
    } catch {
      return fallback;
    }
  }
  if (typeof raw === 'object') {
    const obj = raw as { state?: unknown; granted?: unknown };
    if (obj.granted === true) return 'granted';
    if (typeof obj.state === 'string') {
      return normalizePermissionResult(obj.state, fallback);
    }
    if (obj.granted === false) return 'denied';
  }
  return fallback;
}

export async function syncNativePermissions(): Promise<NativePermissionsSnapshot> {
  const defaults: NativePermissionsSnapshot = {
    notifications: 'prompt',
    batteryOptimization: 'prompt',
    storage: 'prompt',
    camera: 'prompt',
    overlay: 'prompt',
  };

  if (!isNativeAndroidRuntime()) return defaults;

  if (externalNativeRef?.checkAllPermissions) {
    try {
      const raw = await Promise.resolve(externalNativeRef.checkAllPermissions());
      const parsed =
        typeof raw === 'string' ? (JSON.parse(raw) as Partial<NativePermissionsSnapshot>) : raw;
      return {
        notifications: normalizePermissionResult(parsed?.notifications, defaults.notifications),
        batteryOptimization: normalizePermissionResult(
          parsed?.batteryOptimization,
          defaults.batteryOptimization
        ),
        storage: normalizePermissionResult(parsed?.storage, defaults.storage),
        camera: normalizePermissionResult(parsed?.camera, defaults.camera),
        overlay: normalizePermissionResult(parsed?.overlay, defaults.overlay),
      };
    } catch {
      // Fall through to Capacitor plugin
    }
  }

  const plugin = getCapacitorIslandPlugin();
  if (plugin?.checkSystemPermissions) {
    try {
      const res = await plugin.checkSystemPermissions();
      return {
        notifications: normalizePermissionResult(res?.notifications, 'prompt'),
        batteryOptimization: normalizePermissionResult(res?.batteryOptimization, 'prompt'),
        storage: normalizePermissionResult(res?.storage, 'prompt'),
        camera: normalizePermissionResult(res?.camera, 'prompt'),
        overlay: normalizePermissionResult(res?.overlay, 'prompt'),
      };
    } catch {
      // Fall through to checkOverlayPermission
    }
  }

  if (plugin?.checkOverlayPermission) {
    try {
      const res = await plugin.checkOverlayPermission();
      return {
        ...defaults,
        overlay: res?.granted ? 'granted' : 'prompt',
      };
    } catch {
      return defaults;
    }
  }

  return defaults;
}

export async function requestNativeNotificationPermission(): Promise<BrowserPermissionState> {
  if (externalNativeRef?.requestNotificationPermission) {
    try {
      const res = await Promise.resolve(externalNativeRef.requestNotificationPermission());
      return normalizePermissionResult(res, 'prompt');
    } catch {
      // Fall through
    }
  }

  const plugin = getCapacitorIslandPlugin();
  if (plugin?.requestNotificationPermission) {
    try {
      const res = await plugin.requestNotificationPermission();
      return normalizePermissionResult(res, 'denied');
    } catch {
      return 'denied';
    }
  }

  // On Android API < 33 without runtime POST_NOTIFICATIONS or bare Capacitor wrapper, notifications are active via ForegroundService
  return isNativeAndroidRuntime() ? 'granted' : 'unsupported';
}

export async function requestNativeBackgroundAudioPermission(): Promise<BrowserPermissionState> {
  if (externalNativeRef?.requestBatteryOptimizationExemption) {
    try {
      const res = await Promise.resolve(externalNativeRef.requestBatteryOptimizationExemption());
      return normalizePermissionResult(res, 'granted');
    } catch {
      // Fall through
    }
  }
  if (externalNativeRef?.requestBackgroundAudioPermission) {
    try {
      const res = await Promise.resolve(externalNativeRef.requestBackgroundAudioPermission());
      return normalizePermissionResult(res, 'granted');
    } catch {
      // Fall through
    }
  }

  const plugin = getCapacitorIslandPlugin();
  if (plugin?.requestBatteryOptimizationExemption) {
    try {
      const res = await plugin.requestBatteryOptimizationExemption();
      return normalizePermissionResult(res, 'granted');
    } catch {
      return 'prompt';
    }
  }

  return isNativeAndroidRuntime() ? 'granted' : 'prompt';
}

export async function requestNativeStoragePermission(): Promise<BrowserPermissionState> {
  if (externalNativeRef?.requestStoragePermission) {
    try {
      const res = await Promise.resolve(externalNativeRef.requestStoragePermission());
      return normalizePermissionResult(res, 'prompt');
    } catch {
      // Fall through
    }
  }

  const plugin = getCapacitorIslandPlugin();
  if (plugin?.requestStoragePermission) {
    try {
      const res = await plugin.requestStoragePermission();
      return normalizePermissionResult(res, 'denied');
    } catch {
      return 'denied';
    }
  }

  return isNativeAndroidRuntime() ? 'granted' : 'prompt';
}

export async function requestNativeCameraPermission(): Promise<BrowserPermissionState> {
  if (externalNativeRef?.requestCameraPermission) {
    try {
      const res = await Promise.resolve(externalNativeRef.requestCameraPermission());
      return normalizePermissionResult(res, 'prompt');
    } catch {
      // Fall through
    }
  }

  const plugin = getCapacitorIslandPlugin();
  if (plugin?.requestCameraPermission) {
    try {
      const res = await plugin.requestCameraPermission();
      return normalizePermissionResult(res, 'denied');
    } catch {
      return 'denied';
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function') {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((t) => t.stop());
      return 'granted';
    } catch {
      return 'denied';
    }
  }

  return 'denied';
}

export async function requestNativeOverlayPermission(): Promise<BrowserPermissionState> {
  if (externalNativeRef?.requestOverlayPermission) {
    try {
      const res = await Promise.resolve(externalNativeRef.requestOverlayPermission());
      return normalizePermissionResult(res, 'prompt');
    } catch {
      // Fall through
    }
  }
  if (externalNativeRef?.openOverlaySettings) {
    try {
      await Promise.resolve(externalNativeRef.openOverlaySettings());
      return 'prompt';
    } catch {
      // Fall through
    }
  }

  const plugin = getCapacitorIslandPlugin();
  if (plugin?.requestOverlayPermission) {
    try {
      const res = await plugin.requestOverlayPermission();
      if (res) return normalizePermissionResult(res, 'prompt');
      const check = await plugin.checkOverlayPermission?.();
      return check?.granted ? 'granted' : 'prompt';
    } catch {
      return 'prompt';
    }
  }

  return 'prompt';
}

export async function openNativeAppSettings(): Promise<'opened' | 'web-fallback'> {
  if (externalNativeRef?.openAppSettings) {
    try {
      await Promise.resolve(externalNativeRef.openAppSettings());
      return 'opened';
    } catch {
      // Fall through
    }
  }

  const plugin = getCapacitorIslandPlugin();
  if (plugin?.openAppSettings) {
    try {
      await plugin.openAppSettings();
      return 'opened';
    } catch {
      // Fall through
    }
  }

  return 'web-fallback';
}

export async function openNativeOverlaySettings(): Promise<'opened' | 'web-fallback'> {
  if (externalNativeRef?.openOverlaySettings) {
    try {
      await Promise.resolve(externalNativeRef.openOverlaySettings());
      return 'opened';
    } catch {
      // Fall through
    }
  }

  const plugin = getCapacitorIslandPlugin();
  if (plugin?.requestOverlayPermission) {
    try {
      await plugin.requestOverlayPermission();
      return 'opened';
    } catch {
      // Fall through
    }
  }

  return openNativeAppSettings();
}

export async function pushNativePlaybackState(payload: NativePlaybackPayload): Promise<void> {
  if (!isNativeAndroidRuntime()) return;

  if (externalNativeRef?.updatePlaybackState) {
    try {
      await Promise.resolve(externalNativeRef.updatePlaybackState(payload));
      return;
    } catch {
      // Fall through to Capacitor plugin
    }
  }

  const plugin = getCapacitorIslandPlugin();
  if (plugin?.updateState) {
    try {
      await plugin.updateState({
        title: payload.title,
        artist: payload.artist,
        isPlaying: payload.isPlaying,
        artwork: payload.artwork,
        duration: payload.duration,
        position: payload.position,
        activeLyric: payload.activeLyric || '',
        showOverlay: payload.showOverlay,
      });
    } catch {
      // Ignore bridge runtime errors
    }
  }
}

export async function hideNativePlaybackOverlay(): Promise<void> {
  if (!isNativeAndroidRuntime()) return;

  if (externalNativeRef?.hidePlaybackOverlay) {
    try {
      await Promise.resolve(externalNativeRef.hidePlaybackOverlay());
      return;
    } catch {
      // Fall through
    }
  }

  const plugin = getCapacitorIslandPlugin();
  if (plugin?.hide) {
    try {
      await plugin.hide();
    } catch {
      // Ignore
    }
  }
}

export async function requestAllNativePermissions(): Promise<NativePermissionsSnapshot> {
  if (externalNativeRef?.requestAllPermissions) {
    try {
      const raw = await Promise.resolve(externalNativeRef.requestAllPermissions());
      const parsed =
        typeof raw === 'string' ? (JSON.parse(raw) as Partial<NativePermissionsSnapshot>) : raw;
      const synced = await syncNativePermissions();
      return {
        notifications: normalizePermissionResult(parsed?.notifications, synced.notifications),
        batteryOptimization: normalizePermissionResult(
          parsed?.batteryOptimization,
          synced.batteryOptimization
        ),
        storage: normalizePermissionResult(parsed?.storage, synced.storage),
        camera: normalizePermissionResult(parsed?.camera, synced.camera),
        overlay: normalizePermissionResult(parsed?.overlay, synced.overlay),
      };
    } catch {
      // Fall through to sequential requests
    }
  }

  const notifications = await requestNativeNotificationPermission();
  const batteryOptimization = await requestNativeBackgroundAudioPermission();
  const storage = await requestNativeStoragePermission();
  const camera = await requestNativeCameraPermission();
  const overlay = await requestNativeOverlayPermission();

  return {
    notifications,
    batteryOptimization,
    storage,
    camera,
    overlay,
  };
}

/**
 * Exposes window.NoctyNative on Capacitor Android builds so callers can always invoke
 * window.NoctyNative?.updatePlaybackState(...) or permission helpers consistently.
 */
export function ensureNoctyNativeBridgeRegistered(): void {
  if (typeof window === 'undefined') return;
  if (externalNativeRef || window.NoctyNative) return;
  if (!window.Capacitor?.isNativePlatform?.()) return;

  window.NoctyNative = {
    requestNotificationPermission: requestNativeNotificationPermission,
    requestBackgroundAudioPermission: requestNativeBackgroundAudioPermission,
    requestBatteryOptimizationExemption: requestNativeBackgroundAudioPermission,
    requestStoragePermission: requestNativeStoragePermission,
    requestCameraPermission: requestNativeCameraPermission,
    requestOverlayPermission: requestNativeOverlayPermission,
    requestAllPermissions: requestAllNativePermissions,
    openAppSettings: async () => {
      await openNativeAppSettings();
    },
    openOverlaySettings: async () => {
      await openNativeOverlaySettings();
    },
    checkAllPermissions: syncNativePermissions,
    updatePlaybackState: async (payloadOrJson) => {
      const payload: NativePlaybackPayload =
        typeof payloadOrJson === 'string'
          ? (JSON.parse(payloadOrJson) as NativePlaybackPayload)
          : payloadOrJson;
      await pushNativePlaybackState(payload);
    },
    hidePlaybackOverlay: hideNativePlaybackOverlay,
  };
}
