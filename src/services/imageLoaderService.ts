export interface ImageCacheEntry {
  sourceUrl: string;
  objectUrl: string | null;
  estimatedBytes: number;
  lastAccessedAt: number;
}

export interface ImageCacheStats {
  count: number;
  maxEntries: number;
  estimatedBytes: number;
  estimatedMb: string;
  heapUsedMb: number | null;
  heapLimitMb: number | null;
  heapRatio: number | null;
  isLowMemoryDevice: boolean;
}

export interface ClearImageCacheResult {
  freedCount: number;
  freedBytes: number;
  freedMb: string;
}

interface PerformanceMemoryLike {
  usedJSHeapSize?: number;
  totalJSHeapSize?: number;
  jsHeapSizeLimit?: number;
}

const DEFAULT_FALLBACK_IMAGE_BYTES = 64 * 1024;
const LOW_END_MAX_ENTRIES = 35;
const STANDARD_MAX_ENTRIES = 100;
const MEMORY_CHECK_INTERVAL_MS = 15_000;

const lruImageCache = new Map<string, ImageCacheEntry>();
const pendingImageLoads = new Map<string, Promise<string>>();

export function detectLowMemoryDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    hardwareConcurrency?: number;
  };
  const lowRam = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 3;
  const lowCores =
    typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4;
  return lowRam || lowCores;
}

export function getImageCacheLimit(): number {
  return detectLowMemoryDevice() ? LOW_END_MAX_ENTRIES : STANDARD_MAX_ENTRIES;
}

function revokeEntryResources(entry: ImageCacheEntry): void {
  if (entry.objectUrl && entry.objectUrl.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(entry.objectUrl);
    } catch {
      // Ignore revoke error
    }
  }
}

function evictOldestIfNeeded(maxEntries: number, protectUrl?: string): void {
  while (lruImageCache.size >= maxEntries) {
    let keyToDelete: string | null = null;
    for (const key of lruImageCache.keys()) {
      if (!protectUrl || key !== protectUrl) {
        keyToDelete = key;
        break;
      }
    }
    if (!keyToDelete) break;
    const removed = lruImageCache.get(keyToDelete);
    lruImageCache.delete(keyToDelete);
    if (removed) {
      revokeEntryResources(removed);
    }
  }
}

function touchEntry(key: string, entry: ImageCacheEntry): void {
  lruImageCache.delete(key);
  entry.lastAccessedAt = Date.now();
  lruImageCache.set(key, entry);
}

export function getCachedImageSrc(url: string): string | null {
  if (!url) return null;
  const entry = lruImageCache.get(url);
  if (!entry) return null;
  touchEntry(url, entry);
  return entry.objectUrl || entry.sourceUrl;
}

export function registerExternalImageEntry(
  url: string,
  estimatedBytes = DEFAULT_FALLBACK_IMAGE_BYTES
): void {
  if (!url || url.startsWith('data:')) return;
  const existing = lruImageCache.get(url);
  if (existing) {
    existing.estimatedBytes = Math.max(existing.estimatedBytes, estimatedBytes);
    touchEntry(url, existing);
    return;
  }

  evictOldestIfNeeded(getImageCacheLimit());
  lruImageCache.set(url, {
    sourceUrl: url,
    objectUrl: null,
    estimatedBytes,
    lastAccessedAt: Date.now(),
  });
}

export async function preloadAndCacheImage(url: string): Promise<string> {
  if (!url) return url;
  if (url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }

  const cached = getCachedImageSrc(url);
  if (cached) return cached;

  const inflight = pendingImageLoads.get(url);
  if (inflight) return inflight;

  const task = (async (): Promise<string> => {
    try {
      const response = await fetch(url, { mode: 'cors', credentials: 'omit' });
      if (!response.ok) {
        registerExternalImageEntry(url, DEFAULT_FALLBACK_IMAGE_BYTES);
        return url;
      }
      const blob = await response.blob();
      if (!blob || blob.size === 0) {
        registerExternalImageEntry(url, DEFAULT_FALLBACK_IMAGE_BYTES);
        return url;
      }

      const objectUrl = URL.createObjectURL(blob);
      evictOldestIfNeeded(getImageCacheLimit(), url);
      lruImageCache.set(url, {
        sourceUrl: url,
        objectUrl,
        estimatedBytes: blob.size,
        lastAccessedAt: Date.now(),
      });
      return objectUrl;
    } catch {
      // Cross-origin servers without CORS headers still load cleanly via <img src>
      registerExternalImageEntry(url, DEFAULT_FALLBACK_IMAGE_BYTES);
      return url;
    } finally {
      pendingImageLoads.delete(url);
    }
  })();

  pendingImageLoads.set(url, task);
  return task;
}

export function clearImageCache(keepCurrentUrl?: string): ClearImageCacheResult {
  let freedCount = 0;
  let freedBytes = 0;
  let keptEntry: ImageCacheEntry | null = null;

  for (const [key, entry] of lruImageCache.entries()) {
    if (
      keepCurrentUrl &&
      (key === keepCurrentUrl || entry.objectUrl === keepCurrentUrl)
    ) {
      keptEntry = entry;
      continue;
    }
    freedCount += 1;
    freedBytes += entry.estimatedBytes;
    revokeEntryResources(entry);
  }

  lruImageCache.clear();
  if (keptEntry) {
    lruImageCache.set(keptEntry.sourceUrl, keptEntry);
  }

  const freedMb = (freedBytes / (1024 * 1024)).toFixed(2);
  return {
    freedCount,
    freedBytes,
    freedMb,
  };
}

export function getImageCacheStats(): ImageCacheStats {
  let estimatedBytes = 0;
  for (const entry of lruImageCache.values()) {
    estimatedBytes += entry.estimatedBytes;
  }

  const mem =
    typeof performance !== 'undefined'
      ? ((performance as Performance & { memory?: PerformanceMemoryLike }).memory ?? null)
      : null;

  const heapUsedMb =
    mem && typeof mem.usedJSHeapSize === 'number'
      ? Math.round((mem.usedJSHeapSize / (1024 * 1024)) * 10) / 10
      : null;
  const heapLimitMb =
    mem && typeof mem.jsHeapSizeLimit === 'number'
      ? Math.round((mem.jsHeapSizeLimit / (1024 * 1024)) * 10) / 10
      : null;
  const heapRatio =
    mem &&
    typeof mem.usedJSHeapSize === 'number' &&
    typeof mem.jsHeapSizeLimit === 'number' &&
    mem.jsHeapSizeLimit > 0
      ? mem.usedJSHeapSize / mem.jsHeapSizeLimit
      : null;

  return {
    count: lruImageCache.size,
    maxEntries: getImageCacheLimit(),
    estimatedBytes,
    estimatedMb: (estimatedBytes / (1024 * 1024)).toFixed(2),
    heapUsedMb,
    heapLimitMb,
    heapRatio,
    isLowMemoryDevice: detectLowMemoryDevice(),
  };
}

export function initImageCacheGuard(
  getKeepUrl?: () => string | undefined,
  isAutoClearEnabled?: () => boolean,
  onAutoEvict?: (result: ClearImageCacheResult) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const checkMemoryAndEvict = () => {
    const autoAllowed = isAutoClearEnabled ? isAutoClearEnabled() : true;
    if (!autoAllowed) return;

    const stats = getImageCacheStats();
    const threshold = stats.isLowMemoryDevice ? 0.75 : 0.85;
    if (stats.heapRatio !== null && stats.heapRatio >= threshold && stats.count > 1) {
      const res = clearImageCache(getKeepUrl?.());
      if (res.freedCount > 0) {
        onAutoEvict?.(res);
      }
    }
  };

  const intervalId = window.setInterval(checkMemoryAndEvict, MEMORY_CHECK_INTERVAL_MS);

  const handleVisibilityChange = () => {
    if (!document.hidden) return;
    const isLowEnd = detectLowMemoryDevice();
    const autoAllowed = isAutoClearEnabled ? isAutoClearEnabled() : true;
    if (isLowEnd && autoAllowed && lruImageCache.size > 1) {
      const res = clearImageCache(getKeepUrl?.());
      if (res.freedCount > 0) {
        onAutoEvict?.(res);
      }
    }
  };

  const handleNativeLowMemory = () => {
    const res = clearImageCache(getKeepUrl?.());
    if (res.freedCount > 0) {
      onAutoEvict?.(res);
    }
  };

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('nocty-low-memory', handleNativeLowMemory);

  return () => {
    window.clearInterval(intervalId);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('nocty-low-memory', handleNativeLowMemory);
  };
}
