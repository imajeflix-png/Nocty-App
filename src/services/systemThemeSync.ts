import { App } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';

export type AppThemeMode = 'light' | 'dark' | 'system';
export type ResolvedThemeMode = 'light' | 'dark';

const THEME_PREF_KEY = 'nocty_theme_mode';
const INTERNAL_THEME_MODE_KEY = 'theme_mode';

export function getSystemPreferredTheme(): ResolvedThemeMode {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'dark';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function loadSavedThemePreference(): AppThemeMode {
  try {
    const saved = localStorage.getItem(THEME_PREF_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      return saved;
    }
    const legacy = localStorage.getItem(INTERNAL_THEME_MODE_KEY);
    if (legacy === 'light' || legacy === 'dark') {
      return legacy;
    }
  } catch {
    // Ignore storage access errors in restricted WebViews
  }
  return 'system';
}

export function syncAndPersistThemeMode(
  themeMode: AppThemeMode,
  resolvedTheme: ResolvedThemeMode
): void {
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(resolvedTheme);
    root.style.colorScheme = resolvedTheme;

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolvedTheme === 'dark' ? '#08080A' : '#F4F6FA');
    }
  }

  try {
    localStorage.setItem(THEME_PREF_KEY, themeMode);
    localStorage.setItem(INTERNAL_THEME_MODE_KEY, resolvedTheme);
  } catch {
    // Ignore storage access errors
  }
}

/**
 * Synchronizes Nocty's theme with device OS settings using both
 * Capacitor's App plugin lifecycle events (appStateChange + resume) and
 * the browser prefers-color-scheme media query.
 */
export function subscribeToSystemThemeSync(
  onSystemThemeDetected: (systemTheme: ResolvedThemeMode) => void
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  let disposed = false;
  let lastDetected: ResolvedThemeMode = getSystemPreferredTheme();

  const evaluateSystemTheme = (forceEmit = false) => {
    if (disposed) return;
    const current = getSystemPreferredTheme();
    if (forceEmit || current !== lastDetected) {
      lastDetected = current;
      onSystemThemeDetected(current);
    }
  };

  evaluateSystemTheme(true);

  const mediaQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;

  const handleMediaChange = (e: MediaQueryListEvent) => {
    if (disposed) return;
    const next: ResolvedThemeMode = e.matches ? 'dark' : 'light';
    lastDetected = next;
    onSystemThemeDetected(next);
  };

  if (mediaQuery) {
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleMediaChange);
    } else if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(handleMediaChange);
    }
  }

  const listenerHandles: PluginListenerHandle[] = [];

  const registerCapacitorAppListeners = async () => {
    try {
      if (Capacitor.isNativePlatform()) {
        const currentState = await App.getState();
        if (!disposed && currentState.isActive) {
          evaluateSystemTheme();
        }
      }

      const stateHandle = await App.addListener('appStateChange', ({ isActive }) => {
        if (isActive && !disposed) {
          evaluateSystemTheme();
        }
      });

      if (disposed) {
        await stateHandle.remove();
      } else {
        listenerHandles.push(stateHandle);
      }

      const resumeHandle = await App.addListener('resume', () => {
        if (!disposed) {
          evaluateSystemTheme();
        }
      });

      if (disposed) {
        await resumeHandle.remove();
      } else {
        listenerHandles.push(resumeHandle);
      }
    } catch {
      // Safe fallback on environments without native App plugin
    }
  };

  void registerCapacitorAppListeners();

  return () => {
    disposed = true;
    if (mediaQuery) {
      if (typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', handleMediaChange);
      } else if (typeof mediaQuery.removeListener === 'function') {
        mediaQuery.removeListener(handleMediaChange);
      }
    }
    listenerHandles.forEach((handle) => {
      void handle.remove();
    });
  };
}
