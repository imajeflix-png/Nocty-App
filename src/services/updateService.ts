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

export async function checkForNoctyUpdates(
  currentVersion: string = getCurrentAppVersion()
): Promise<UpdateCheckResult> {
  const normalizedCurrent = normalizeVersionString(currentVersion) || getCurrentAppVersion();
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(GITHUB_RELEASES_LATEST_API, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
      },
      cache: 'no-store',
      signal: controller.signal,
    });

    if (response.status === 404) {
      return {
        hasUpdate: false,
        currentVersion: normalizedCurrent,
        latestVersion: normalizedCurrent,
        update: null,
      };
    }

    if (!response.ok) {
      return {
        hasUpdate: false,
        currentVersion: normalizedCurrent,
        latestVersion: normalizedCurrent,
        update: null,
        error: `HTTP ${response.status}`,
      };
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
    const hasUpdate = !data.draft && isNewerVersion(rawTag, normalizedCurrent);

    if (!hasUpdate) {
      return {
        hasUpdate: false,
        currentVersion: normalizedCurrent,
        latestVersion,
        update: null,
      };
    }

    const assets = Array.isArray(data.assets) ? data.assets : [];
    const apkAsset = assets.find(
      (asset) =>
        typeof asset.name === 'string' &&
        asset.name.toLowerCase().endsWith('.apk') &&
        isSafeHttpsUrl(asset.browser_download_url)
    );

    const fallbackReleaseUrl = isSafeHttpsUrl(data.html_url)
      ? data.html_url.trim()
      : 'https://github.com/imajeflix-png/Nocty-App/releases/latest';

    const apkUrl =
      apkAsset && isSafeHttpsUrl(apkAsset.browser_download_url)
        ? apkAsset.browser_download_url.trim()
        : fallbackReleaseUrl;

    return {
      hasUpdate: true,
      currentVersion: normalizedCurrent,
      latestVersion,
      update: {
        version: latestVersion,
        tagName: `v${latestVersion}`,
        title: String(data.name || `Nocty v${latestVersion}`).trim(),
        changelog: String(data.body || '').trim(),
        apkUrl,
        releaseUrl: fallbackReleaseUrl,
        publishedAt: data.published_at,
      },
    };
  } catch (err) {
    return {
      hasUpdate: false,
      currentVersion: normalizedCurrent,
      latestVersion: normalizedCurrent,
      update: null,
      error: err instanceof Error ? err.message : 'Network error',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}
