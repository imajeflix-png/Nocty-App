import React, { useEffect, useRef, useState } from 'react';
import { Compass, Home, Library, Loader2, Search, Sparkles, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { triggerHaptic } from '../utils/haptics';
import { TrackRow } from './TrackRow';

const QUICK_SEARCH_SUGGESTIONS = [
  'Hindia',
  'Tulus',
  'Nadin Amizah',
  'Pamungkas',
  'Daniel Caesar',
  'LANY',
];

export const MobileNavBar: React.FC = () => {
  const {
    activeView,
    setActiveView,
    searchQuery,
    setSearchQuery,
    isMobileSearchFocused,
    setIsMobileSearchFocused,
    setIsMobileSearchOrbOpen,
    isMobileKeyboardOpen,
    searchResults,
    isSearching,
    recentSearches,
    recordRecentSearch,
    hasOpenModal,
  } = usePlayer();

  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [localInput, setLocalInput] = useState(() => searchQuery);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const skipNextDebounceRef = useRef(false);

  // One-way debounced sync from localInput -> global searchQuery (never overwrite localInput from searchQuery via effect)
  useEffect(() => {
    if (skipNextDebounceRef.current) {
      skipNextDebounceRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      setSearchQuery(localInput);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [localInput, setSearchQuery]);

  useEffect(() => {
    setIsMobileSearchOrbOpen(isSearchExpanded);
    return () => setIsMobileSearchOrbOpen(false);
  }, [isSearchExpanded, setIsMobileSearchOrbOpen]);

  const isLibraryActive =
    activeView === 'library' ||
    activeView === 'liked' ||
    activeView === 'playlist' ||
    activeView === 'local';

  const tabs = [
    {
      id: 'home' as const,
      label: 'Home',
      active: activeView === 'home',
      icon: Home,
      onClick: () => {
        triggerHaptic(12);
        setActiveView('home');
      },
    },
    {
      id: 'explore' as const,
      label: 'Explore',
      active: activeView === 'explore',
      icon: Compass,
      onClick: () => {
        triggerHaptic(12);
        setActiveView('explore');
      },
    },
    {
      id: 'studio' as const,
      label: 'Studio',
      active: activeView === 'studio',
      icon: Sparkles,
      onClick: () => {
        triggerHaptic(12);
        setActiveView('studio');
      },
    },
    {
      id: 'library' as const,
      label: 'Library',
      active: isLibraryActive,
      icon: Library,
      onClick: () => {
        triggerHaptic(12);
        setActiveView('library');
      },
    },
  ];

  const activeIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.active)
  );

  useEffect(() => {
    if (!isSearchExpanded) return;

    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 80);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSearchExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isSearchExpanded]);

  const openSearchOrb = () => {
    triggerHaptic(12);
    skipNextDebounceRef.current = true;
    setLocalInput(searchQuery);
    setIsSearchExpanded(true);
  };

  const closeSearchOrb = () => {
    triggerHaptic(10);
    skipNextDebounceRef.current = true;
    setLocalInput('');
    setSearchQuery('');
    setIsMobileSearchFocused(false);
    setIsSearchExpanded(false);
  };

  const applyQuickQuery = (term: string) => {
    triggerHaptic(10);
    skipNextDebounceRef.current = true;
    setLocalInput(term);
    setSearchQuery(term);
  };

  const trimmedQuery = localInput.trim() || searchQuery.trim();
  const hideDockForKeyboard =
    !isSearchExpanded && (isMobileSearchFocused || isMobileKeyboardOpen);
  const hideDockOnSettingsOrModal =
    !isSearchExpanded &&
    (activeView === 'settings' || activeView === 'performance' || hasOpenModal);

  if (hideDockForKeyboard) {
    return null;
  }

  return (
    <>
      {/* Backdrop & Expanded Unified Search Results Sheet (Zero blur for 60fps Android WebView) */}
      {isSearchExpanded && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setIsSearchExpanded(false)}
            className="fixed inset-0 z-[47] bg-black/60 lg:hidden"
          />

          <section
            aria-label="Pencarian Terpadu Nocty"
            className="on-artwork ios-liquid-glass-crystal ios-drawer-enter fixed inset-x-4 bottom-[calc(82px+env(safe-area-inset-bottom))] top-[calc(4.75rem+env(safe-area-inset-top))] z-[48] lg:hidden rounded-[28px] p-4 flex flex-col overflow-hidden"
          >
            <div className="relative z-10 flex items-center justify-between gap-2 pb-3 border-b border-white/[0.12] shrink-0">
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold text-white truncate">
                  {trimmedQuery ? 'Hasil Pencarian' : 'Cari Musik Resmi'}
                </h2>
                <p className="text-xs text-white/60 truncate">
                  {trimmedQuery
                    ? isSearching
                      ? `Mencari "${trimmedQuery}" di katalog global & lokal...`
                      : `${searchResults.length} lagu ditemukan`
                    : 'Ketik judul lagu, artis, atau lirik'}
                </p>
              </div>
              {isSearching && trimmedQuery && (
                <Loader2 className="w-4 h-4 text-white/75 animate-spin shrink-0" strokeWidth={2} />
              )}
            </div>

            <div className="nocty-scroll-container relative z-10 flex-1 min-h-0 overflow-y-auto pt-3 space-y-4">
              {!trimmedQuery ? (
                <>
                  {recentSearches.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-white/65">Pencarian Terakhir</p>
                      <div className="flex flex-wrap gap-2">
                        {recentSearches.slice(0, 6).map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => applyQuickQuery(term)}
                            className="px-3.5 py-2 rounded-full bg-white/[0.10] hover:bg-white/[0.18] border border-white/[0.16] text-xs font-medium text-white active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap"
                          >
                            {term}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-white/65">Artis Pilihan</p>
                    <div className="flex flex-wrap gap-2">
                      {QUICK_SEARCH_SUGGESTIONS.map((artist) => (
                        <button
                          key={artist}
                          type="button"
                          onClick={() => {
                            applyQuickQuery(artist);
                            recordRecentSearch(artist);
                          }}
                          className="px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.14] text-xs font-medium text-white/90 active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap"
                        >
                          {artist}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : isSearching && searchResults.length === 0 ? (
                <div className="space-y-2 py-1">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="h-14 rounded-xl bg-white/[0.06] animate-pulse" />
                  ))}
                </div>
              ) : searchResults.length === 0 ? (
                <div className="py-10 text-center space-y-1.5 px-4">
                  <p className="text-sm text-white/85">
                    Tidak ada lagu ditemukan untuk &ldquo;{trimmedQuery}&rdquo;.
                  </p>
                  <p className="text-xs text-white/55">
                    Coba periksa ejaan judul lagu atau nama artis lainnya.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.08]">
                  {searchResults.map((track, idx) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      index={idx}
                      contextTracks={searchResults}
                      isSearchResult={true}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        </>
      )}

      {/* GlassEffectContainer: Apple iOS 26 Liquid Glass Bottom Dock + Search Orb */}
      <div
        aria-hidden={hideDockOnSettingsOrModal}
        className={`fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-4 right-4 z-50 lg:hidden h-14 pointer-events-none transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          hideDockOnSettingsOrModal
            ? 'opacity-0 translate-y-12'
            : 'opacity-100 translate-y-0'
        }`}
      >
        {!isSearchExpanded ? (
          <div className="flex items-center gap-2.5 h-full w-full">
            {/* Floating Element 1: Primary 4-Tab .glassEffect(.regular.interactive(), in: .capsule) */}
            <nav
              aria-label="Navigasi seluler"
              className={`ios26-glass-dock flex-1 min-w-0 h-14 px-1.5 py-1.5 rounded-full bg-white/95 dark:bg-[#0B0B0F]/92 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.22] shadow-[0_10px_28px_rgba(15,23,42,0.14)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.85)] ${
                hideDockOnSettingsOrModal ? 'pointer-events-none' : 'pointer-events-auto'
              }`}
            >
              <div className="relative z-10 grid grid-cols-4 gap-1 h-full">
                {/* Focus Element 1: Morphing 3D Refractive Tab Lens (SVG edge refraction + scale-[1.06]) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-1/4 px-0.5 ios-spring-transform"
                  style={{
                    transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
                  }}
                >
                  <div className="tahoe-tab-lens w-full h-full rounded-full scale-[1.06] ios-spring-transform" />
                </div>

                {tabs.map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      tabIndex={hideDockOnSettingsOrModal ? -1 : undefined}
                      onClick={tab.onClick}
                      aria-current={tab.active ? 'page' : undefined}
                      className={`group relative z-10 flex flex-col items-center justify-center gap-0.5 h-full rounded-full transition-transform duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)] active:scale-[0.95] hover:scale-[1.03] hover:shadow-[inset_0_1px_1px_rgba(255,255,255,0.55)] active:shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.75)] min-w-0 ${
                        tab.active
                          ? 'scale-[1.06] text-[#007AFF] dark:text-white'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={tab.active ? 2.2 : 1.75} />
                      <span className="text-[11px] font-medium leading-tight tracking-tight truncate max-w-full px-1">
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </nav>

            {/* Focus Element 2: Interactive Circular Search Orb (SVG edge refraction + specular shimmer) */}
            <button
              type="button"
              tabIndex={hideDockOnSettingsOrModal ? -1 : undefined}
              onClick={openSearchOrb}
              aria-label="Buka pencarian"
              className={`ios26-search-orb w-14 h-14 shrink-0 rounded-full flex items-center justify-center text-white bg-white/95 dark:bg-[#0B0B0F]/92 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.22] shadow-[0_10px_28px_rgba(15,23,42,0.14)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.85)] active:scale-[0.95] hover:scale-[1.03] ${
                hideDockOnSettingsOrModal ? 'pointer-events-none' : 'pointer-events-auto'
              }`}
            >
              <Search className="w-5 h-5" strokeWidth={2} />
            </button>
          </div>
        ) : (
          /* Expanded Morphing Search Capsule (no SVG filter on bar to preserve 60fps 2-element limit) */
          <div className="ios26-glass-dock ios-island-enter pointer-events-auto h-14 w-full px-4 gap-2.5 rounded-full flex items-center bg-white/95 dark:bg-[#0B0B0F]/92 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.22] shadow-[0_10px_28px_rgba(15,23,42,0.14)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.85)]">
            <Search className="w-4 h-4 text-white/80 shrink-0" strokeWidth={2} />
            <input
              ref={searchInputRef}
              type="search"
              value={localInput}
              onChange={(e) => setLocalInput(e.target.value)}
              onFocus={() => setIsMobileSearchFocused(true)}
              onBlur={() => setIsMobileSearchFocused(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  skipNextDebounceRef.current = true;
                  setSearchQuery(localInput);
                  if (localInput.trim()) {
                    recordRecentSearch(localInput);
                  }
                  e.currentTarget.blur();
                }
              }}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="search"
              placeholder="Cari lagu, artis, atau MV..."
              aria-label="Cari lagu, artis, atau MV"
              className="relative z-10 flex-1 min-w-0 bg-transparent text-sm text-white placeholder-[#111318]/45 dark:placeholder-white/55 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {isSearching && trimmedQuery && (
              <Loader2 className="relative z-10 w-4 h-4 text-white/80 animate-spin shrink-0" strokeWidth={2} />
            )}
            <button
              type="button"
              onClick={closeSearchOrb}
              aria-label="Tutup pencarian"
              className="relative z-10 w-8 h-8 rounded-full bg-black/[0.08] dark:bg-white/[0.16] hover:bg-black/[0.14] dark:hover:bg-white/[0.24] flex items-center justify-center text-white transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 active:scale-[0.96]"
            >
              <X className="w-4 h-4" strokeWidth={2} />
            </button>
          </div>
        )}
      </div>
    </>
  );
};
