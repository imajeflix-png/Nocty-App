import { BrowserPermissionState } from '../context/SettingsContext';

export interface NativePermissionsSnapshot {
  notifications: BrowserPermissionState;
  batteryOptimization: BrowserPermissionState;
  storage: BrowserPermissionState;
  camera: BrowserPermissionState;
  overlay: BrowserPermissionState;
  accessibility?: BrowserPermissionState;
}

export type NativeIslandShape = 'pill' | 'notch';
export type NativeIslandStyle = 'oled' | 'glass';
export type NativeLockMode = 'system' | 'floating';

export interface NativeConfigSnapshot {
  islandShape: NativeIslandShape;
  islandStyle: NativeIslandStyle;
  islandOffsetX: number;
  lockMode: NativeLockMode;
}

export interface NativeDeviceBrandInfo {
  manufacturer: string;
  label: string;
  guide: string;
  batteryExempt: boolean;
}

export type NativeNotifVisualMode = 'cover' | 'mv';

export interface NativePlaybackPayload {
  title: string;
  artist: string;
  artwork: string;
  duration: number;
  position: number;
  isPlaying: boolean;
  activeLyric?: string;
  showOverlay: boolean;
  visualMode?: NativeNotifVisualMode;
  progressPct?: number;
  currentMs?: number;
  durationMs?: number;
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
  openXiaomiOrAppBatterySettings?: () => Promise<void> | void;
  openBrandBatteryProtection?: () => Promise<void> | void;
  openAccessibilitySettings?: () => Promise<void> | void;
  getAppVersion?: () => string;
  getDeviceBrandInfoJson?: () => Promise<string> | string;
  getNativeConfigJson?: () => Promise<string> | string;
  setIslandConfig?: (shape: NativeIslandShape, style: NativeIslandStyle) => Promise<void> | void;
  nudgeIslandX?: (deltaPx: number) => Promise<void> | void;
  setLockScreenMode?: (mode: NativeLockMode) => Promise<void> | void;
  openLockScreenPreview?: () => Promise<void> | void;
  hasAccessibilityPermission?: () => Promise<boolean | string> | boolean | string;
  hasNotificationPermission?: () => Promise<boolean | string> | boolean | string;
  hasCameraPermission?: () => Promise<boolean | string> | boolean | string;
  hasStoragePermission?: () => Promise<boolean | string> | boolean | string;
  canDrawOverlays?: () => Promise<boolean | string> | boolean | string;
  isIgnoringBatteryOptimizations?: () => Promise<boolean | string> | boolean | string;
  checkAllPermissions?: () =>
    | Promise<Partial<NativePermissionsSnapshot> | string>
    | Partial<NativePermissionsSnapshot>
    | string;
  requestAllPermissions?: () =>
    | Promise<Partial<NativePermissionsSnapshot> | string>
    | Partial<NativePermissionsSnapshot>
    | string;
  updateProgressTick?: (
    progressPct: number,
    currentMs: number,
    durationMs: number
  ) => Promise<void> | void;
  updatePlaybackState?: {
    (
      title: string,
      artist: string,
      isPlaying: boolean,
      activeLyric?: string
    ): Promise<void> | void;
    (payload: NativePlaybackPayload | string): Promise<void> | void;
  };
  updatePlaybackStateWithCover?: (
    title: string,
    artist: string,
    isPlaying: boolean,
    activeLyric?: string,
    coverUrl?: string
  ) => Promise<void> | void;
  updatePlaybackRich?: (
    title: string,
    artist: string,
    isPlaying: boolean,
    activeLyric?: string,
    coverUrl?: string,
    visualMode?: NativeNotifVisualMode,
    progressPct?: number
  ) => Promise<void> | void;
  updatePlaybackFull?: (
    title: string,
    artist: string,
    isPlaying: boolean,
    activeLyric?: string,
    coverUrl?: string,
    visualMode?: NativeNotifVisualMode,
    progressPct?: number,
    currentMs?: number,
    durationMs?: number
  ) => Promise<void> | void;
  hidePlaybackOverlay?: () => Promise<void> | void;
  __isJsBridgeFallback?: boolean;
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
    visualMode?: NativeNotifVisualMode;
    progressPct?: number;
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

function getExternalNativeBridge(): NoctyNativeInterface | undefined {
  if (typeof window === 'undefined') return undefined;
  if (window.NoctyNative && !window.NoctyNative.__isJsBridgeFallback) {
    return window.NoctyNative;
  }
  return undefined;
}

function getCapacitorIslandPlugin(): DynamicIslandCapacitorPlugin | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.Capacitor?.Plugins?.DynamicIsland as DynamicIslandCapacitorPlugin | undefined;
}

export function isNativeAndroidRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.Capacitor?.isNativePlatform?.()) return true;
  if (getExternalNativeBridge()) return true;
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
  if (typeof raw === 'boolean') {
    return raw ? 'granted' : 'prompt';
  }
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
    const obj = raw as {
      state?: unknown;
      granted?: unknown;
      display?: unknown;
      camera?: unknown;
      publicStorage?: unknown;
      receive?: unknown;
    };
    if (obj.granted === true) return 'granted';
    if (typeof obj.state === 'string') {
      return normalizePermissionResult(obj.state, fallback);
    }
    if (typeof obj.display === 'string') {
      return normalizePermissionResult(obj.display, fallback);
    }
    if (typeof obj.camera === 'string') {
      return normalizePermissionResult(obj.camera, fallback);
    }
    if (typeof obj.publicStorage === 'string') {
      return normalizePermissionResult(obj.publicStorage, fallback);
    }
    if (typeof obj.receive === 'string') {
      return normalizePermissionResult(obj.receive, fallback);
    }
    if (obj.granted === false) return 'denied';
  }
  return fallback;
}

function normalizeBooleanCheckResult(raw: unknown): BrowserPermissionState {
  if (typeof raw === 'boolean') return raw ? 'granted' : 'prompt';
  return normalizePermissionResult(raw, 'prompt');
}

export async function syncNativePermissions(): Promise<NativePermissionsSnapshot> {
  const result: NativePermissionsSnapshot = {
    notifications: 'prompt',
    batteryOptimization: 'prompt',
    storage: 'prompt',
    camera: 'prompt',
    overlay: 'prompt',
    accessibility: 'prompt',
  };

  if (!isNativeAndroidRuntime()) return result;

  const externalNative = getExternalNativeBridge();
  let resolvedOverlay = false;
  let resolvedNotif = false;
  let resolvedCam = false;
  let resolvedStorage = false;
  let resolvedBattery = false;

  // 1. Direct NoctyNative individual boolean/string check methods (if exposed by Android APK bridge)
  if (externalNative) {
    if (typeof externalNative.hasAccessibilityPermission === 'function') {
      try {
        const val = await Promise.resolve(externalNative.hasAccessibilityPermission());
        result.accessibility = normalizeBooleanCheckResult(val);
      } catch {
        // Ignore bridge check failure
      }
    }

    if (typeof externalNative.hasNotificationPermission === 'function') {
      try {
        const val = await Promise.resolve(externalNative.hasNotificationPermission());
        result.notifications = normalizeBooleanCheckResult(val);
        resolvedNotif = true;
      } catch {
        // Ignore bridge check failure
      }
    }

    if (typeof externalNative.hasCameraPermission === 'function') {
      try {
        const val = await Promise.resolve(externalNative.hasCameraPermission());
        result.camera = normalizeBooleanCheckResult(val);
        resolvedCam = true;
      } catch {
        // Ignore bridge check failure
      }
    }

    if (typeof externalNative.hasStoragePermission === 'function') {
      try {
        const val = await Promise.resolve(externalNative.hasStoragePermission());
        result.storage = normalizeBooleanCheckResult(val);
        resolvedStorage = true;
      } catch {
        // Ignore bridge check failure
      }
    }

    if (typeof externalNative.canDrawOverlays === 'function') {
      try {
        const val = await Promise.resolve(externalNative.canDrawOverlays());
        result.overlay = normalizeBooleanCheckResult(val);
        resolvedOverlay = true;
      } catch {
        // Ignore bridge check failure
      }
    }

    if (typeof externalNative.isIgnoringBatteryOptimizations === 'function') {
      try {
        const val = await Promise.resolve(externalNative.isIgnoringBatteryOptimizations());
        result.batteryOptimization = normalizeBooleanCheckResult(val);
        resolvedBattery = true;
      } catch {
        // Ignore bridge check failure
      }
    }

    if (typeof externalNative.checkAllPermissions === 'function') {
      try {
        const raw = await Promise.resolve(externalNative.checkAllPermissions());
        const parsed =
          typeof raw === 'string' ? (JSON.parse(raw) as Partial<NativePermissionsSnapshot>) : raw;
        if (!resolvedNotif && parsed?.notifications !== undefined) {
          result.notifications = normalizePermissionResult(parsed.notifications, result.notifications);
          resolvedNotif = true;
        }
        if (!resolvedBattery && parsed?.batteryOptimization !== undefined) {
          result.batteryOptimization = normalizePermissionResult(
            parsed.batteryOptimization,
            result.batteryOptimization
          );
          resolvedBattery = true;
        }
        if (!resolvedStorage && parsed?.storage !== undefined) {
          result.storage = normalizePermissionResult(parsed.storage, result.storage);
          resolvedStorage = true;
        }
        if (!resolvedCam && parsed?.camera !== undefined) {
          result.camera = normalizePermissionResult(parsed.camera, result.camera);
          resolvedCam = true;
        }
        if (!resolvedOverlay && parsed?.overlay !== undefined) {
          result.overlay = normalizePermissionResult(parsed.overlay, result.overlay);
          resolvedOverlay = true;
        }
      } catch {
        // Fall through to Capacitor plugins
      }
    }
  }

  // 2. Capacitor DynamicIsland plugin checks
  const plugin = getCapacitorIslandPlugin();
  if (plugin && typeof plugin.checkSystemPermissions === 'function') {
    try {
      const res = await plugin.checkSystemPermissions();
      if (!resolvedNotif && res?.notifications !== undefined) {
        result.notifications = normalizePermissionResult(res.notifications, result.notifications);
        resolvedNotif = true;
      }
      if (!resolvedBattery && res?.batteryOptimization !== undefined) {
        result.batteryOptimization = normalizePermissionResult(
          res.batteryOptimization,
          result.batteryOptimization
        );
        resolvedBattery = true;
      }
      if (!resolvedStorage && res?.storage !== undefined) {
        result.storage = normalizePermissionResult(res.storage, result.storage);
        resolvedStorage = true;
      }
      if (!resolvedCam && res?.camera !== undefined) {
        result.camera = normalizePermissionResult(res.camera, result.camera);
        resolvedCam = true;
      }
      if (!resolvedOverlay && res?.overlay !== undefined) {
        result.overlay = normalizePermissionResult(res.overlay, result.overlay);
        resolvedOverlay = true;
      }
    } catch {
      // Fall through
    }
  }

  if (!resolvedOverlay && plugin && typeof plugin.checkOverlayPermission === 'function') {
    try {
      const res = await plugin.checkOverlayPermission();
      result.overlay = res?.granted ? 'granted' : 'prompt';
      resolvedOverlay = true;
    } catch {
      // Ignore
    }
  }

  // 3. Standard Capacitor plugin permission checks (if installed)
  const capPlugins = (
    window.Capacitor?.Plugins as
      | Record<string, { checkPermissions?: () => Promise<unknown> }>
      | undefined
  );
  if (capPlugins) {
    if (!resolvedNotif) {
      const notifPlugin = capPlugins.LocalNotifications || capPlugins.PushNotifications;
      if (notifPlugin && typeof notifPlugin.checkPermissions === 'function') {
        try {
          const res = await notifPlugin.checkPermissions();
          result.notifications = normalizePermissionResult(res, result.notifications);
          resolvedNotif = result.notifications !== 'prompt';
        } catch {
          // Ignore
        }
      }
    }
    if (!resolvedCam && capPlugins.Camera && typeof capPlugins.Camera.checkPermissions === 'function') {
      try {
        const res = await capPlugins.Camera.checkPermissions();
        result.camera = normalizePermissionResult(res, result.camera);
        resolvedCam = result.camera !== 'prompt';
      } catch {
        // Ignore
      }
    }
    if (!resolvedStorage && capPlugins.Filesystem && typeof capPlugins.Filesystem.checkPermissions === 'function') {
      try {
        const res = await capPlugins.Filesystem.checkPermissions();
        result.storage = normalizePermissionResult(res, result.storage);
        resolvedStorage = result.storage !== 'prompt';
      } catch {
        // Ignore
      }
    }
  }

  // 4. WebView Notification API & Permissions API fallback
  if (!resolvedNotif && typeof Notification !== 'undefined') {
    if (Notification.permission === 'granted') {
      result.notifications = 'granted';
      resolvedNotif = true;
    } else if (Notification.permission === 'denied') {
      result.notifications = 'denied';
    }
  }

  if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
    if (!resolvedNotif) {
      try {
        const notifRes = await navigator.permissions.query({
          name: 'notifications' as PermissionName,
        });
        if (notifRes?.state) {
          result.notifications = normalizePermissionResult(notifRes.state, result.notifications);
        }
      } catch {
        // Ignore unsupported query
      }
    }
    if (!resolvedCam) {
      try {
        const camRes = await navigator.permissions.query({
          name: 'camera' as PermissionName,
        });
        if (camRes?.state) {
          result.camera = normalizePermissionResult(camRes.state, result.camera);
        }
      } catch {
        // Ignore unsupported query
      }
    }
  }

  return result;
}

export async function requestNativeNotificationPermission(): Promise<BrowserPermissionState> {
  const externalNative = getExternalNativeBridge();
  if (externalNative?.requestNotificationPermission) {
    try {
      const res = await Promise.resolve(externalNative.requestNotificationPermission());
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
  const externalNative = getExternalNativeBridge();
  if (externalNative?.requestBatteryOptimizationExemption) {
    try {
      const res = await Promise.resolve(externalNative.requestBatteryOptimizationExemption());
      return normalizePermissionResult(res, 'granted');
    } catch {
      // Fall through
    }
  }
  if (externalNative?.requestBackgroundAudioPermission) {
    try {
      const res = await Promise.resolve(externalNative.requestBackgroundAudioPermission());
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
  const externalNative = getExternalNativeBridge();
  if (externalNative?.requestStoragePermission) {
    try {
      const res = await Promise.resolve(externalNative.requestStoragePermission());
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
  const externalNative = getExternalNativeBridge();
  if (externalNative?.requestCameraPermission) {
    try {
      const res = await Promise.resolve(externalNative.requestCameraPermission());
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
  const externalNative = getExternalNativeBridge();
  if (externalNative?.requestOverlayPermission) {
    try {
      const res = await Promise.resolve(externalNative.requestOverlayPermission());
      return normalizePermissionResult(res, 'prompt');
    } catch {
      // Fall through
    }
  }
  if (externalNative?.openOverlaySettings) {
    try {
      await Promise.resolve(externalNative.openOverlaySettings());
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
  const externalNative = getExternalNativeBridge();
  if (externalNative?.openAppSettings) {
    try {
      await Promise.resolve(externalNative.openAppSettings());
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
  const externalNative = getExternalNativeBridge();
  if (externalNative?.openOverlaySettings) {
    try {
      await Promise.resolve(externalNative.openOverlaySettings());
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

export async function openNativeXiaomiOrAppBatterySettings(): Promise<'opened' | 'web-fallback'> {
  return openNativeBrandBatteryProtection();
}

export async function openNativeBrandBatteryProtection(): Promise<'opened' | 'web-fallback'> {
  const externalNative = getExternalNativeBridge();
  if (externalNative?.openBrandBatteryProtection) {
    try {
      await Promise.resolve(externalNative.openBrandBatteryProtection());
      return 'opened';
    } catch {
      // Fall through
    }
  }
  if (externalNative?.openXiaomiOrAppBatterySettings) {
    try {
      await Promise.resolve(externalNative.openXiaomiOrAppBatterySettings());
      return 'opened';
    } catch {
      // Fall through
    }
  }

  return openNativeAppSettings();
}

export async function getNativeDeviceBrandInfo(): Promise<NativeDeviceBrandInfo | null> {
  try {
    const externalNative = getExternalNativeBridge();
    if (!externalNative?.getDeviceBrandInfoJson) return null;
    const raw = await Promise.resolve(externalNative.getDeviceBrandInfoJson());
    if (!raw || typeof raw !== 'string') return null;
    const parsed = JSON.parse(raw) as Partial<NativeDeviceBrandInfo>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      manufacturer: typeof parsed.manufacturer === 'string' ? parsed.manufacturer : 'Android',
      label: typeof parsed.label === 'string' && parsed.label ? parsed.label : 'Perangkat Android',
      guide:
        typeof parsed.guide === 'string' && parsed.guide
          ? parsed.guide
          : "Aktifkan 'Izinkan aktivitas latar belakang' pada pengaturan baterai aplikasi.",
      batteryExempt: Boolean(parsed.batteryExempt),
    };
  } catch {
    return null;
  }
}

export async function openNativeAccessibilitySettings(): Promise<'opened' | 'web-fallback'> {
  const externalNative = getExternalNativeBridge();
  if (externalNative?.openAccessibilitySettings) {
    try {
      await Promise.resolve(externalNative.openAccessibilitySettings());
      return 'opened';
    } catch {
      // Fall through
    }
  }

  return openNativeAppSettings();
}

export async function getNativeIslandAndLockConfig(): Promise<Partial<NativeConfigSnapshot> | null> {
  try {
    const externalNative = getExternalNativeBridge();
    if (!externalNative?.getNativeConfigJson) return null;
    const raw = await Promise.resolve(externalNative.getNativeConfigJson());
    if (!raw || typeof raw !== 'string') return null;
    const parsed = JSON.parse(raw) as Partial<NativeConfigSnapshot>;
    return parsed;
  } catch {
    return null;
  }
}

export function setNativeIslandConfig(shape: NativeIslandShape, style: NativeIslandStyle): void {
  try {
    const externalNative = getExternalNativeBridge();
    if (typeof externalNative?.setIslandConfig === 'function') {
      Promise.resolve(externalNative.setIslandConfig(shape, style)).catch((err) => {
        console.warn('Native bridge skipped:', err);
      });
    }
  } catch (err) {
    console.warn('Native bridge skipped:', err);
  }
}

export function nudgeNativeIslandX(deltaPx: number): void {
  try {
    const externalNative = getExternalNativeBridge();
    if (typeof externalNative?.nudgeIslandX === 'function') {
      Promise.resolve(externalNative.nudgeIslandX(deltaPx)).catch((err) => {
        console.warn('Native bridge skipped:', err);
      });
    }
  } catch (err) {
    console.warn('Native bridge skipped:', err);
  }
}

export function setNativeLockScreenMode(mode: NativeLockMode): void {
  try {
    const externalNative = getExternalNativeBridge();
    if (typeof externalNative?.setLockScreenMode === 'function') {
      Promise.resolve(externalNative.setLockScreenMode(mode === 'floating' ? 'floating' : 'system')).catch(
        (err) => {
          console.warn('Native bridge skipped:', err);
        }
      );
    }
  } catch (err) {
    console.warn('Native bridge skipped:', err);
  }
}

export async function openNativeLockScreenPreview(): Promise<'opened' | 'web-fallback'> {
  const externalNative = getExternalNativeBridge();
  if (typeof externalNative?.openLockScreenPreview === 'function') {
    try {
      await Promise.resolve(externalNative.openLockScreenPreview());
      return 'opened';
    } catch {
      // Fall through
    }
  }
  return 'web-fallback';
}

function clampProgressPct(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

function normalizePlaybackMs(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return -1;
  return Math.round(value);
}

export function dispatchNativeProgressTick(
  progressPct: number,
  currentMs: number,
  durationMs: number
): void {
  try {
    const externalNative = getExternalNativeBridge();
    if (!externalNative) return;
    if (typeof externalNative.updateProgressTick === 'function') {
      Promise.resolve(
        externalNative.updateProgressTick(
          clampProgressPct(progressPct),
          normalizePlaybackMs(currentMs),
          normalizePlaybackMs(durationMs)
        )
      ).catch((err) => {
        console.warn('Native bridge skipped:', err);
      });
    }
  } catch (err) {
    console.warn('Native bridge skipped:', err);
  }
}

export function dispatchNativePlaybackUpdate(params: {
  title: string;
  artist?: string;
  isPlaying: boolean;
  activeLyric?: string;
  coverUrl?: string;
  visualMode?: NativeNotifVisualMode;
  progressPct?: number;
  currentMs?: number;
  durationMs?: number;
}): void {
  try {
    const externalNative = getExternalNativeBridge();
    if (!externalNative) return;

    const title = params.title || '';
    const artist = params.artist || 'Nocty';
    const isPlaying = Boolean(params.isPlaying);
    const activeLyric = params.activeLyric || '';
    const coverUrl = params.coverUrl || '';
    const visualMode: NativeNotifVisualMode = params.visualMode === 'mv' ? 'mv' : 'cover';
    const progressPct = clampProgressPct(params.progressPct);
    const currentMs = normalizePlaybackMs(params.currentMs);
    const durationMs = normalizePlaybackMs(params.durationMs);

    if (typeof externalNative.updatePlaybackFull === 'function') {
      Promise.resolve(
        externalNative.updatePlaybackFull(
          title,
          artist,
          isPlaying,
          activeLyric,
          coverUrl,
          visualMode,
          progressPct,
          currentMs,
          durationMs
        )
      ).catch((err) => {
        console.warn('Native bridge skipped:', err);
      });
    } else if (typeof externalNative.updatePlaybackRich === 'function') {
      Promise.resolve(
        externalNative.updatePlaybackRich(
          title,
          artist,
          isPlaying,
          activeLyric,
          coverUrl,
          visualMode,
          progressPct
        )
      ).catch((err) => {
        console.warn('Native bridge skipped:', err);
      });
    } else if (typeof externalNative.updatePlaybackStateWithCover === 'function') {
      Promise.resolve(
        externalNative.updatePlaybackStateWithCover(
          title,
          artist,
          isPlaying,
          activeLyric,
          coverUrl
        )
      ).catch((err) => {
        console.warn('Native bridge skipped:', err);
      });
    } else if (typeof externalNative.updatePlaybackState === 'function') {
      Promise.resolve(
        externalNative.updatePlaybackState(title, artist, isPlaying, activeLyric)
      ).catch((err) => {
        console.warn('Native bridge skipped:', err);
      });
    }
  } catch (err) {
    console.warn('Native bridge skipped:', err);
  }
}

export async function pushNativePlaybackState(payload: NativePlaybackPayload): Promise<void> {
  if (!isNativeAndroidRuntime()) return;

  const visualMode: NativeNotifVisualMode = payload.visualMode === 'mv' ? 'mv' : 'cover';
  const progressPct =
    typeof payload.progressPct === 'number'
      ? clampProgressPct(payload.progressPct)
      : payload.duration > 0
        ? clampProgressPct((payload.position / payload.duration) * 100)
        : 0;
  const currentMs =
    typeof payload.currentMs === 'number'
      ? normalizePlaybackMs(payload.currentMs)
      : Number.isFinite(payload.position) && payload.position >= 0
        ? Math.round(payload.position * 1000)
        : -1;
  const durationMs =
    typeof payload.durationMs === 'number'
      ? normalizePlaybackMs(payload.durationMs)
      : Number.isFinite(payload.duration) && payload.duration > 0
        ? Math.round(payload.duration * 1000)
        : -1;

  const externalNative = getExternalNativeBridge();
  if (externalNative) {
    if (typeof externalNative.updatePlaybackFull === 'function') {
      try {
        await Promise.resolve(
          externalNative.updatePlaybackFull(
            payload.title,
            payload.artist || 'Nocty',
            Boolean(payload.isPlaying),
            payload.activeLyric || '',
            payload.artwork || '',
            visualMode,
            progressPct,
            currentMs,
            durationMs
          )
        );
      } catch (err) {
        console.warn('Native bridge skipped:', err);
      }
    } else if (typeof externalNative.updatePlaybackRich === 'function') {
      try {
        await Promise.resolve(
          externalNative.updatePlaybackRich(
            payload.title,
            payload.artist || 'Nocty',
            Boolean(payload.isPlaying),
            payload.activeLyric || '',
            payload.artwork || '',
            visualMode,
            progressPct
          )
        );
      } catch (err) {
        console.warn('Native bridge skipped:', err);
      }
    } else if (typeof externalNative.updatePlaybackStateWithCover === 'function') {
      try {
        await Promise.resolve(
          externalNative.updatePlaybackStateWithCover(
            payload.title,
            payload.artist || 'Nocty',
            Boolean(payload.isPlaying),
            payload.activeLyric || '',
            payload.artwork || ''
          )
        );
      } catch (err) {
        console.warn('Native bridge skipped:', err);
      }
    } else if (typeof externalNative.updatePlaybackState === 'function') {
      try {
        await Promise.resolve(
          externalNative.updatePlaybackState(
            payload.title,
            payload.artist || 'Nocty',
            Boolean(payload.isPlaying),
            payload.activeLyric || ''
          )
        );
      } catch (err) {
        console.warn('Native bridge skipped:', err);
      }
    }
  }

  const plugin = getCapacitorIslandPlugin();
  if (plugin && typeof plugin.updateState === 'function') {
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
        visualMode,
        progressPct,
      });
    } catch (err) {
      console.warn('Native bridge skipped:', err);
    }
  }
}

export async function pushCapacitorIslandState(payload: NativePlaybackPayload): Promise<void> {
  if (typeof window === 'undefined') return;
  const plugin = getCapacitorIslandPlugin();
  if (plugin && typeof plugin.updateState === 'function') {
    const visualMode: NativeNotifVisualMode = payload.visualMode === 'mv' ? 'mv' : 'cover';
    const progressPct =
      typeof payload.progressPct === 'number'
        ? clampProgressPct(payload.progressPct)
        : payload.duration > 0
          ? clampProgressPct((payload.position / payload.duration) * 100)
          : 0;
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
        visualMode,
        progressPct,
      });
    } catch (err) {
      console.warn('Native bridge skipped:', err);
    }
  }
}

export async function hideNativePlaybackOverlay(): Promise<void> {
  if (!isNativeAndroidRuntime()) return;

  const externalNative = getExternalNativeBridge();
  if (externalNative && typeof externalNative.hidePlaybackOverlay === 'function') {
    try {
      await Promise.resolve(externalNative.hidePlaybackOverlay());
      return;
    } catch (err) {
      console.warn('Native bridge skipped:', err);
    }
  }

  const plugin = getCapacitorIslandPlugin();
  if (plugin && typeof plugin.hide === 'function') {
    try {
      await plugin.hide();
    } catch (err) {
      console.warn('Native bridge skipped:', err);
    }
  }
}

export async function requestAllNativePermissions(): Promise<NativePermissionsSnapshot> {
  const externalNative = getExternalNativeBridge();
  if (externalNative?.requestAllPermissions) {
    try {
      const raw = await Promise.resolve(externalNative.requestAllPermissions());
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
  if (getExternalNativeBridge() || window.NoctyNative) return;
  if (!window.Capacitor?.isNativePlatform?.()) return;

  window.NoctyNative = {
    __isJsBridgeFallback: true,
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
    openXiaomiOrAppBatterySettings: async () => {
      await openNativeBrandBatteryProtection();
    },
    openBrandBatteryProtection: async () => {
      await openNativeBrandBatteryProtection();
    },
    openAccessibilitySettings: async () => {
      await openNativeAccessibilitySettings();
    },
    getDeviceBrandInfoJson: () => '{}',
    hasAccessibilityPermission: async () => false,
    setIslandConfig: () => {},
    nudgeIslandX: () => {},
    setLockScreenMode: () => {},
    openLockScreenPreview: () => {},
    updateProgressTick: () => {},
    checkAllPermissions: syncNativePermissions,
    updatePlaybackState: async (
      titleOrPayload: string | NativePlaybackPayload,
      artistArg?: string,
      isPlayingArg?: boolean,
      activeLyricArg?: string
    ) => {
      try {
        let payload: NativePlaybackPayload;
        if (typeof titleOrPayload === 'string') {
          if (typeof artistArg === 'string' || typeof isPlayingArg === 'boolean') {
            payload = {
              title: titleOrPayload,
              artist: artistArg || 'Nocty',
              artwork: '',
              duration: 0,
              position: 0,
              isPlaying: Boolean(isPlayingArg),
              activeLyric: activeLyricArg || '',
              showOverlay: true,
            };
          } else {
            payload = JSON.parse(titleOrPayload) as NativePlaybackPayload;
          }
        } else {
          payload = titleOrPayload;
        }
        await pushCapacitorIslandState(payload);
      } catch (err) {
        console.warn('Native bridge skipped:', err);
      }
    },
    updatePlaybackStateWithCover: async (
      title: string,
      artist: string,
      isPlaying: boolean,
      activeLyric?: string,
      coverUrl?: string
    ) => {
      try {
        await pushCapacitorIslandState({
          title: title || '',
          artist: artist || 'Nocty',
          artwork: coverUrl || '',
          duration: 0,
          position: 0,
          isPlaying: Boolean(isPlaying),
          activeLyric: activeLyric || '',
          showOverlay: true,
        });
      } catch (err) {
        console.warn('Native bridge skipped:', err);
      }
    },
    updatePlaybackRich: async (
      title: string,
      artist: string,
      isPlaying: boolean,
      activeLyric?: string,
      coverUrl?: string,
      visualMode?: NativeNotifVisualMode,
      progressPct?: number
    ) => {
      try {
        await pushCapacitorIslandState({
          title: title || '',
          artist: artist || 'Nocty',
          artwork: coverUrl || '',
          duration: 100,
          position: clampProgressPct(progressPct),
          isPlaying: Boolean(isPlaying),
          activeLyric: activeLyric || '',
          showOverlay: true,
          visualMode: visualMode === 'mv' ? 'mv' : 'cover',
          progressPct: clampProgressPct(progressPct),
        });
      } catch (err) {
        console.warn('Native bridge skipped:', err);
      }
    },
    updatePlaybackFull: async (
      title: string,
      artist: string,
      isPlaying: boolean,
      activeLyric?: string,
      coverUrl?: string,
      visualMode?: NativeNotifVisualMode,
      progressPct?: number,
      currentMs?: number,
      durationMs?: number
    ) => {
      try {
        const normalizedDurMs = normalizePlaybackMs(durationMs);
        const normalizedCurMs = normalizePlaybackMs(currentMs);
        const durSec = normalizedDurMs > 0 ? normalizedDurMs / 1000 : 100;
        const posSec = normalizedCurMs >= 0 ? normalizedCurMs / 1000 : clampProgressPct(progressPct);
        await pushCapacitorIslandState({
          title: title || '',
          artist: artist || 'Nocty',
          artwork: coverUrl || '',
          duration: durSec,
          position: posSec,
          isPlaying: Boolean(isPlaying),
          activeLyric: activeLyric || '',
          showOverlay: true,
          visualMode: visualMode === 'mv' ? 'mv' : 'cover',
          progressPct: clampProgressPct(progressPct),
          currentMs: normalizedCurMs,
          durationMs: normalizedDurMs,
        });
      } catch (err) {
        console.warn('Native bridge skipped:', err);
      }
    },
    hidePlaybackOverlay: async () => {
      try {
        await hideNativePlaybackOverlay();
      } catch (err) {
        console.warn('Native bridge skipped:', err);
      }
    },
  };
}
