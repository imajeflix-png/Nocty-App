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

  if (hideDockForKeyboard) {
    return null;
  }

  return (
    <>
      {/* Backdrop & Expanded Unified Search Results Sheet (Mobile Search Orb) */}
      {isSearchExpanded && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setIsSearchExpanded(false)}
            className="fixed inset-0 z-[47] bg-black/50 backdrop-blur-[3px] lg:hidden"
          />

          <section
            aria-label="Pencarian Terpadu Nocty"
            className="on-artwork ios-liquid-glass-crystal ios-drawer-enter fixed inset-x-4 bottom-[82px] top-[76px] z-[48] lg:hidden rounded-[28px] p-4 flex flex-col overflow-hidden"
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
                            className="px-3.5 py-2 rounded-full bg-white/[0.10] hover:bg-white/[0.18] border border-white/[0.16] text-xs font-medium text-white transition-colors whitespace-nowrap"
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
                          className="px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.14] text-xs font-medium text-white/90 transition-colors whitespace-nowrap"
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

      {/* Dual Floating Bottom Dock: Left 4-Tab Pill + Right Circular Search Orb */}
      <div className="fixed bottom-4 left-4 right-4 z-50 lg:hidden flex items-center gap-2.5 pointer-events-none">
        {/* Left: Primary 4-Tab iOS 26 Liquid Glass Pill */}
        <nav
          aria-label="Navigasi seluler"
          aria-hidden={isSearchExpanded}
          style={{
            transitionTimingFunction: 'cubic-bezier(0.32, 0.72, 0, 1)',
          }}
          className={`on-artwork ios-liquid-glass-crystal h-14 rounded-full overflow-hidden transition-all duration-300 ${
            isSearchExpanded
              ? 'w-0 flex-[0_0_0px] opacity-0 px-0 py-0 border-0 pointer-events-none scale-95'
              : 'flex-1 min-w-0 px-1.5 py-1.5 opacity-100 scale-100 pointer-events-auto'
          }`}
        >
          <div className="relative z-10 grid grid-cols-4 gap-1 h-full">
            {/* GPU-composited sliding clear glossy Liquid Glass lens (no nested backdrop-blur) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-1/4 px-0.5 ios-spring-transform"
              style={{
                transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
              }}
            >
              <div className="w-full h-full rounded-full bg-white/[0.16] border border-white/[0.32] shadow-[inset_0_1px_1px_rgba(255,255,255,0.5),0_4px_14px_rgba(0,0,0,0.35)]" />
            </div>

            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  tabIndex={isSearchExpanded ? -1 : 0}
                  onClick={tab.onClick}
                  aria-current={tab.active ? 'page' : undefined}
                  className={`relative z-10 flex flex-col items-center justify-center gap-0.5 h-full rounded-full transition-transform duration-200 active:scale-95 min-w-0 ${
                    tab.active ? 'text-white' : 'text-white/60 hover:text-white'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={tab.active ? 2.15 : 1.75} />
                  <span className="text-[11px] font-medium leading-tight tracking-tight truncate max-w-full px-1">
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Right: Separate Glass Search Orb that morphs smoothly into full-width Search Bar */}
        <div
          style={{
            transitionTimingFunction: 'cubic-bezier(0.32, 0.72, 0, 1)',
          }}
          className={`on-artwork ios-liquid-glass-crystal pointer-events-auto h-14 rounded-full flex items-center transition-all duration-300 ${
            isSearchExpanded
              ? 'flex-1 w-full px-4 gap-2.5'
              : 'w-14 shrink-0 justify-center'
          }`}
        >
          {isSearchExpanded ? (
            <>
              <Search className="w-4 h-4 text-white/75 shrink-0" strokeWidth={2} />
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
                className="relative z-10 flex-1 min-w-0 bg-transparent text-sm text-white placeholder-white/50 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
              />
              {isSearching && trimmedQuery && (
                <Loader2 className="relative z-10 w-4 h-4 text-white/75 animate-spin shrink-0" strokeWidth={2} />
              )}
              <button
                type="button"
                onClick={closeSearchOrb}
                aria-label="Tutup pencarian"
                className="relative z-10 w-8 h-8 rounded-full bg-white/[0.14] hover:bg-white/[0.22] flex items-center justify-center text-white transition-colors shrink-0 active:scale-95"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={openSearchOrb}
              aria-label="Buka pencarian"
              className="relative z-10 w-full h-full rounded-full flex items-center justify-center text-white active:scale-95 transition-transform"
            >
              <Search className="w-5 h-5" strokeWidth={2} />
            </button>
          )}
        </div>
      </div>
    </>
  );
};
