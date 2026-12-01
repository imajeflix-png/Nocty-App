import pkg from '../../package.json';

const PACKAGE_APP_VERSION = String(pkg.version || '1.2.6')
  .replace(/^v/i, '')
  .trim();

export function normalizeVersionString(raw: string): string {
  return String(raw || '')
    .replace(/^v/i, '')
    .trim();
}

/**
 * Single source of truth for active Nocty version:
 * 1) Android native bridge window.NoctyNative.getAppVersion() if running in APK
 * 2) Fallback to package.json version ("1.2.6")
 */
export function getCurrentAppVersion(): string {
  if (typeof window !== 'undefined') {
    try {
      const native = (
        window as Window & {
          NoctyNative?: { getAppVersion?: () => unknown };
        }
      ).NoctyNative;
      if (native && typeof native.getAppVersion === 'function') {
        const nativeRaw = native.getAppVersion();
        const normalizedNative = normalizeVersionString(String(nativeRaw ?? ''));
        if (normalizedNative) {
          return normalizedNative;
        }
      }
    } catch {
      // Ignore native bridge error and fall back to package.json
    }
  }
  return PACKAGE_APP_VERSION;
}

export function getCurrentAppVersionTag(): string {
  return `v${getCurrentAppVersion()}`;
}

export const APP_VERSION = getCurrentAppVersion();
export const APP_VERSION_TAG = `v${APP_VERSION}`;

const GITHUB_RELEASES_LATEST_API =
  'https://api.github.com/repos/imajeflix-png/Nocty-App/releases/latest';
const RAW_PACKAGE_JSON_FALLBACK_BASE =
  'https://raw.githubusercontent.com/imajeflix-png/Nocty-App/main/package.json';
const GITHUB_RELEASES_LATEST_WEB =
  'https://github.com/imajeflix-png/Nocty-App/releases/latest';

const RELEASE_ETAG_STORAGE_KEY = 'nocty_app_release_etag';
const RELEASE_CACHE_STORAGE_KEY = 'nocty_app_release_cache_v1';

export interface NoctyReleaseUpdate {
  version: string;
  tagName: string;
  title: string;
  changelog: string;
  apkUrl: string;
  releaseUrl: string;
  publishedAt?: string;
}

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  update: NoctyReleaseUpdate | null;
  error?: string;
}

interface CachedReleasePayload {
  version: string;
  draft: boolean;
  update: NoctyReleaseUpdate;
}

function loadSavedReleaseEtag(): string | null {
  try {
    const val = localStorage.getItem(RELEASE_ETAG_STORAGE_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

function saveReleaseEtag(etag: string): void {
  try {
    localStorage.setItem(RELEASE_ETAG_STORAGE_KEY, etag.trim());
  } catch {
    // Ignore storage restriction
  }
}

function clearSavedReleaseEtag(): void {
  try {
    localStorage.removeItem(RELEASE_ETAG_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

function loadCachedReleasePayload(): CachedReleasePayload | null {
  try {
    const raw = localStorage.getItem(RELEASE_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedReleasePayload>;
    if (
      !parsed ||
      typeof parsed.version !== 'string' ||
      !parsed.update ||
      typeof parsed.update.version !== 'string'
    ) {
      return null;
    }
    return {
      version: normalizeVersionString(parsed.version),
      draft: Boolean(parsed.draft),
      update: parsed.update,
    };
  } catch {
    return null;
  }
}

function saveCachedReleasePayload(payload: CachedReleasePayload): void {
  try {
    localStorage.setItem(RELEASE_CACHE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage restriction
  }
}

function parseSemverTuple(raw: string): [number, number, number] {
  const cleaned = normalizeVersionString(raw).split(/[-+]/)[0] || '';
  const parts = cleaned.split('.');
  const parseDigit = (value: string | undefined): number => {
    if (!value) return 0;
    const match = value.match(/\d+/);
    if (!match) return 0;
    const n = Number.parseInt(match[0], 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  return [parseDigit(parts[0]), parseDigit(parts[1]), parseDigit(parts[2])];
}

/**
 * Compares 3-part Semantic Versioning tags (vX.Y.Z).
 * Strips optional leading 'v' and compares major -> minor -> patch sequentially.
 */
export function isNewerVersion(
  latestTag: string,
  currentVersion: string = getCurrentAppVersion()
): boolean {
  const latest = parseSemverTuple(latestTag);
  const current = parseSemverTuple(currentVersion);

  for (let i = 0; i < 3; i += 1) {
    if (latest[i] > current[i]) return true;
    if (latest[i] < current[i]) return false;
  }
  return false;
}

function isSafeHttpsUrl(url: unknown): url is string {
  return typeof url === 'string' && /^https:\/\//i.test(url.trim());
}

interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
}

interface GitHubLatestReleaseResponse {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubReleaseAsset[];
}

function evaluateCachedReleaseResult(
  cached: CachedReleasePayload,
  normalizedCurrent: string
): UpdateCheckResult {
  const latestVersion = normalizeVersionString(cached.version) || normalizedCurrent;
  const hasUpdate = !cached.draft && isNewerVersion(latestVersion, normalizedCurrent);
  return {
    hasUpdate,
    currentVersion: normalizedCurrent,
    latestVersion,
    update: hasUpdate ? cached.update : null,
  };
}

async function checkUpdatesViaRawPackageJson(
  normalizedCurrent: string,
  primaryError: string
): Promise<UpdateCheckResult> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 8000);

  try {
    const fallbackUrl = `${RAW_PACKAGE_JSON_FALLBACK_BASE}?t=${Date.now()}`;
    const res = await fetch(fallbackUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        hasUpdate: false,
        currentVersion: normalizedCurrent,
        latestVersion: normalizedCurrent,
        update: null,
        error: primaryError || `HTTP ${res.status}`,
      };
    }

    const pkgJson = (await res.json()) as { version?: unknown };
    const latestVersion = normalizeVersionString(String(pkgJson?.version || ''));
    if (!latestVersion) {
      return {
        hasUpdate: false,
        currentVersion: normalizedCurrent,
        latestVersion: normalizedCurrent,
        update: null,
        error: primaryError || 'Versi tidak valid',
      };
    }

    const hasUpdate = isNewerVersion(latestVersion, normalizedCurrent);
    if (!hasUpdate) {
      return {
        hasUpdate: false,
        currentVersion: normalizedCurrent,
        latestVersion,
        update: null,
      };
    }

    return {
      hasUpdate: true,
      currentVersion: normalizedCurrent,
      latestVersion,
      update: {
        version: latestVersion,
        tagName: `v${latestVersion}`,
        title: `Nocty v${latestVersion}`,
        changelog:
          'Pembaruan versi terbaru tersedia. Ketuk tombol di bawah untuk membuka dan mengunduh rilisan terbaru Nocty.',
        apkUrl: GITHUB_RELEASES_LATEST_WEB,
        releaseUrl: GITHUB_RELEASES_LATEST_WEB,
      },
    };
  } catch (err) {
    return {
      hasUpdate: false,
      currentVersion: normalizedCurrent,
      latestVersion: normalizedCurrent,
      update: null,
      error: primaryError || (err instanceof Error ? err.message : 'Network error'),
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function checkForNoctyUpdates(
  currentVersion: string = getCurrentAppVersion()
): Promise<UpdateCheckResult> {
  const normalizedCurrent = normalizeVersionString(currentVersion) || getCurrentAppVersion();
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 10000);

  const savedEtag = loadSavedReleaseEtag();
  const cachedRelease = loadCachedReleasePayload();

  try {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
    };
    if (savedEtag && cachedRelease) {
      headers['If-None-Match'] = savedEtag;
    }

    const response = await fetch(GITHUB_RELEASES_LATEST_API, {
      method: 'GET',
      headers,
      cache: 'no-store',
      signal: controller.signal,
    });

    if (response.status === 304) {
      if (cachedRelease) {
        return evaluateCachedReleaseResult(cachedRelease, normalizedCurrent);
      }
      clearSavedReleaseEtag();
      return await checkUpdatesViaRawPackageJson(normalizedCurrent, 'Cache rilis tidak tersedia');
    }

    if (response.status === 404) {
      return await checkUpdatesViaRawPackageJson(normalizedCurrent, '');
    }

    if (!response.ok) {
      return await checkUpdatesViaRawPackageJson(normalizedCurrent, `HTTP ${response.status}`);
    }

    const responseEtag = response.headers.get('ETag') || response.headers.get('etag');
    if (responseEtag) {
      saveReleaseEtag(responseEtag);
    }

    const data = (await response.json()) as GitHubLatestReleaseResponse;
    const rawTag = String(data.tag_name || '').trim();
    if (!rawTag) {
      return {
        hasUpdate: false,
        currentVersion: normalizedCurrent,
        latestVersion: normalizedCurrent,
        update: null,
      };
    }

    const latestVersion = normalizeVersionString(rawTag);
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const apkAsset = assets.find(
      (asset) =>
        typeof asset.name === 'string' &&
        asset.name.toLowerCase().endsWith('.apk') &&
        isSafeHttpsUrl(asset.browser_download_url)
    );

    const fallbackReleaseUrl = isSafeHttpsUrl(data.html_url)
      ? data.html_url.trim()
      : GITHUB_RELEASES_LATEST_WEB;

    const apkUrl =
      apkAsset && isSafeHttpsUrl(apkAsset.browser_download_url)
        ? apkAsset.browser_download_url.trim()
        : fallbackReleaseUrl;

    const releaseUpdate: NoctyReleaseUpdate = {
      version: latestVersion,
      tagName: `v${latestVersion}`,
      title: String(data.name || `Nocty v${latestVersion}`).trim(),
      changelog: String(data.body || '').trim(),
      apkUrl,
      releaseUrl: fallbackReleaseUrl,
      publishedAt: data.published_at,
    };

    const payloadToCache: CachedReleasePayload = {
      version: latestVersion,
      draft: Boolean(data.draft),
      update: releaseUpdate,
    };
    saveCachedReleasePayload(payloadToCache);

    return evaluateCachedReleaseResult(payloadToCache, normalizedCurrent);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Network error';
    return await checkUpdatesViaRawPackageJson(normalizedCurrent, errMsg);
  } finally {
    window.clearTimeout(timeoutId);
  }
}
