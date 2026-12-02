import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Pause, Play } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { DEFAULT_COVER_URL } from '../data/moods';
import { HomeMoodFilterId, fetchHomeMoodTracks } from '../services/musicApi';
import { Track } from '../types/music';
import { TrackMoodId, detectTrackMood, filterCleanOfficialTracks } from '../utils/audioUtils';
import { triggerHaptic } from '../utils/haptics';
import { computeListeningStreak } from '../utils/weeklyAuraUtils';
import { AppleEmoji } from './AppleEmoji';
import { CoverArt } from './CoverArt';
import { EqualizerBars } from './EqualizerBars';

interface MoodPillConfig {
  id: HomeMoodFilterId;
  label: string;
  moodOrder: TrackMoodId[];
}

const HOME_MOOD_PILLS: MoodPillConfig[] = [
  { id: 'tengah-malam', label: 'Tengah Malam', moodOrder: ['chill', 'melancholic', 'focus', 'upbeat'] },
  { id: 'santai-sore', label: 'Santai Sore', moodOrder: ['chill', 'upbeat', 'melancholic', 'focus'] },
  { id: 'fokus', label: 'Fokus', moodOrder: ['focus', 'chill', 'melancholic', 'upbeat'] },
  { id: 'patah-hati', label: 'Patah Hati', moodOrder: ['melancholic', 'chill', 'focus', 'upbeat'] },
  { id: 'indie-pilihan', label: 'Indie Pilihan', moodOrder: ['melancholic', 'focus', 'chill', 'upbeat'] },
];

function getTimeGreeting(hour: number): { title: string; subtitle: string } {
  if (hour >= 4 && hour < 11) {
    return {
      title: 'Selamat pagi',
      subtitle: 'Awali hari dengan kurasi rilisan resmi.',
    };
  }
  if (hour >= 11 && hour < 15) {
    return {
      title: 'Selamat siang',
      subtitle: 'Temukan lagu favorit & hidden gems pilihan.',
    };
  }
  if (hour >= 15 && hour < 18) {
    return {
      title: 'Selamat sore',
      subtitle: 'Alunan hangat untuk menemani senja.',
    };
  }
  return {
    title: 'Selamat malam',
    subtitle: 'Dengarkan musik & lirik sinkron di jam sunyi.',
  };
}

function deduplicateTracks(tracks: Track[]): Track[] {
  const seenIds = new Set<string>();
  const seenMeta = new Set<string>();
  const result: Track[] = [];

  for (const t of tracks) {
    if (!t || !t.id) continue;
    const metaKey = `${t.title.toLowerCase().trim()}::${t.artist.toLowerCase().trim()}`;
    if (seenIds.has(t.id) || seenMeta.has(metaKey)) continue;
    seenIds.add(t.id);
    seenMeta.add(metaKey);
    result.push(t);
  }
  return result;
}

function sortLocalTracksByMood(tracks: Track[], moodOrder: TrackMoodId[]): Track[] {
  if (tracks.length <= 1) return tracks;
  return tracks
    .map((track, idx) => ({
      track,
      idx,
      rank: moodOrder.indexOf(detectTrackMood(track).mood),
    }))
    .sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      return a.idx - b.idx;
    })
    .map((entry) => entry.track);
}

interface HorizontalShelfProps {
  title: string;
  tracks: Track[];
  isLoading: boolean;
  isMoodRefreshing?: boolean;
}

const HorizontalTrackShelf: React.FC<HorizontalShelfProps> = ({
  title,
  tracks,
  isLoading,
  isMoodRefreshing = false,
}) => {
  const { currentTrack, isPlaying, isBuffering, playTrack, openArtistProfile } = usePlayer();
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollByAmount = (direction: 'left' | 'right') => {
    if (!scrollRef.current) return;
    const offset = direction === 'left' ? -440 : 440;
    scrollRef.current.scrollBy({ left: offset, behavior: 'smooth' });
  };

  return (
    <section className="space-y-3 sm:space-y-3.5">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="font-display text-[18px] sm:text-xl font-bold tracking-tight text-white truncate">
            {title}
          </h2>
          {isMoodRefreshing && (
            <Loader2 className="w-4 h-4 text-zinc-400 animate-spin shrink-0" strokeWidth={2} />
          )}
        </div>

        {!isLoading && tracks.length > 0 && (
          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => scrollByAmount('left')}
              aria-label={`Geser ${title} ke kiri`}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 border border-white/[0.08] flex items-center justify-center text-white/75 hover:text-white transition-colors"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={() => scrollByAmount('right')}
              aria-label={`Geser ${title} ke kanan`}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 border border-white/[0.08] flex items-center justify-center text-white/75 hover:text-white transition-colors"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={2} />
            </button>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="flex gap-3.5 sm:gap-4 overflow-x-auto -mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:scroll-px-0 pb-2 no-scrollbar">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="w-[148px] sm:w-[172px] shrink-0 space-y-2.5">
              <div className="aspect-square w-full rounded-2xl bg-white/[0.06] animate-pulse" />
              <div className="h-3.5 w-3/4 rounded bg-white/[0.06] animate-pulse" />
              <div className="h-3 w-1/2 rounded bg-white/[0.04] animate-pulse" />
            </div>
          ))}
        </div>
      ) : (
        <div
          ref={scrollRef}
          className="overflow-x-auto flex gap-3.5 sm:gap-4 -mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:scroll-px-0 pb-2 no-scrollbar snap-x snap-mandatory"
        >
          {tracks.map((track) => {
            const active = currentTrack?.id === track.id;
            const playingThis = active && isPlaying;
            const bufferingThis = active && isBuffering;

            return (
              <div
                key={track.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  triggerHaptic(10);
                  playTrack(track, tracks);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    triggerHaptic(10);
                    playTrack(track, tracks);
                  }
                }}
                className="group w-[150px] sm:w-[176px] lg:w-[184px] shrink-0 snap-start cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 rounded-[20px] p-2 bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.10] transition-transform duration-200 active:scale-[0.98]"
              >
                <div className="relative aspect-square w-full rounded-[14px] overflow-hidden shadow-lg shadow-black/45">
                  <CoverArt
                    src={track.coverUrl}
                    alt={track.title}
                    sizeHint="md"
                    className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
                    roundedClass="rounded-[14px]"
                  />

                  <span
                    className={`on-artwork absolute right-2.5 bottom-2.5 w-9 h-9 rounded-full bg-white text-[#0B0B0D] flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.5)] transition-all duration-200 ${
                      active
                        ? 'opacity-100 translate-y-0'
                        : 'opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0'
                    }`}
                  >
                    {bufferingThis ? (
                      <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2.2} />
                    ) : playingThis ? (
                      <Pause className="w-4 h-4 fill-[#0B0B0D]" strokeWidth={2} />
                    ) : (
                      <Play className="w-4 h-4 fill-[#0B0B0D] ml-0.5" strokeWidth={2} />
                    )}
                  </span>
                </div>

                <p className="mt-2.5 px-0.5 text-[13px] sm:text-sm font-semibold text-white truncate">
                  {track.title}
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openArtistProfile(track.artist, track);
                  }}
                  className="px-0.5 pb-0.5 text-xs text-zinc-400 hover:text-white hover:underline truncate mt-0.5 block max-w-full text-left transition-colors"
                >
                  {track.artist}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};

export const HomeView: React.FC = () => {
  const {
    featuredTracks,
    indonesiaTrending,
    viralTracks,
    indieRnbTracks,
    likedTracks,
    trackRegistry,
    listeningHistory,
    isTrendingLoading,
    currentTrack,
    isPlaying,
    isBuffering,
    ambientPalette,
    playTrack,
    openArtistProfile,
    registerTracks,
    isDynamicThemeSync,
    setActiveView,
    setIsSlipModalOpen,
  } = usePlayer();

  const [selectedMoodId, setSelectedMoodId] = useState<HomeMoodFilterId | null>(null);
  const [moodTracks, setMoodTracks] = useState<Track[]>([]);
  const [isMoodLoading, setIsMoodLoading] = useState(false);

  const greeting = useMemo(() => getTimeGreeting(new Date().getHours()), []);
  const { primary, secondary } = ambientPalette;

  // Clean official curated shelves (never expose koplo/remix/cover/karaoke spam on Home)
  const cleanIndonesia = useMemo(
    () => filterCleanOfficialTracks(indonesiaTrending),
    [indonesiaTrending]
  );
  const cleanGlobal = useMemo(() => filterCleanOfficialTracks(featuredTracks), [featuredTracks]);
  const cleanIndieGems = useMemo(
    () => deduplicateTracks(filterCleanOfficialTracks([...indieRnbTracks, ...viralTracks])),
    [indieRnbTracks, viralTracks]
  );

  // Recent history tracks for Quick Picks & "Lanjutkan"
  const recentHistoryTracks = useMemo<Track[]>(() => {
    if (listeningHistory.length === 0) return [];
    const reversed = [...listeningHistory].reverse();
    const mapped: Track[] = [];
    for (const entry of reversed) {
      const reg = trackRegistry[entry.trackId];
      if (reg) {
        mapped.push(reg);
      } else if (entry.title && entry.artist) {
        mapped.push({
          id: entry.trackId,
          title: entry.title,
          artist: entry.artist,
          album: 'Terakhir Diputar',
          duration: Math.max(120, Math.round(entry.durationListened || 200)),
          coverUrl: entry.artwork || DEFAULT_COVER_URL,
          sourceType: 'online',
          lyrics: [],
          lyricsStatus: 'idle',
          createdAt: entry.timestamp,
        });
      }
    }
    return deduplicateTracks(filterCleanOfficialTracks(mapped));
  }, [listeningHistory, trackRegistry]);

  // Row 2: Strictly 6 compact Quick-Play tiles (2 cols x 3 rows)
  const quickPicks = useMemo(() => {
    const cleanLiked = filterCleanOfficialTracks(likedTracks);
    const pool = deduplicateTracks([
      ...recentHistoryTracks.slice(0, 2),
      ...cleanLiked.slice(0, 2),
      ...cleanIndonesia,
      ...cleanIndieGems,
      ...cleanGlobal,
    ]);
    return pool.slice(0, 6);
  }, [recentHistoryTracks, likedTracks, cleanIndonesia, cleanIndieGems, cleanGlobal]);

  // Row 3: Listening Pulse / Daily Streak stats
  const streakStats = useMemo(
    () => computeListeningStreak(listeningHistory),
    [listeningHistory]
  );

  // Row 4 -> Row 5: Interactive Mood Pill fetching clean official iTunes tracks
  useEffect(() => {
    if (!selectedMoodId) {
      setMoodTracks([]);
      setIsMoodLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsMoodLoading(true);

    fetchHomeMoodTracks(selectedMoodId, controller.signal)
      .then((tracks) => {
        if (controller.signal.aborted) return;
        if (tracks.length > 0) {
          registerTracks(tracks);
          setMoodTracks(tracks);
        }
      })
      .catch(() => {
        // Keep local mood fallback silently if offline
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsMoodLoading(false);
        }
      });

    return () => controller.abort();
  }, [selectedMoodId, registerTracks]);

  const continueTracks = useMemo(() => {
    const quickIds = new Set(quickPicks.map((t) => t.id));
    const supplement = [...cleanGlobal, ...cleanIndonesia].filter((t) => !quickIds.has(t.id));
    return deduplicateTracks([...recentHistoryTracks, ...supplement]).slice(0, 14);
  }, [recentHistoryTracks, cleanGlobal, cleanIndonesia, quickPicks]);

  const activeMoodConfig = useMemo(
    () => HOME_MOOD_PILLS.find((m) => m.id === selectedMoodId) || null,
    [selectedMoodId]
  );

  const hiddenGemsTracks = useMemo(() => {
    if (!activeMoodConfig) {
      return cleanIndieGems.slice(0, 18);
    }
    if (moodTracks.length > 0) {
      return moodTracks;
    }
    const localCombined = deduplicateTracks([...cleanIndieGems, ...cleanIndonesia, ...cleanGlobal]);
    return sortLocalTracksByMood(localCombined, activeMoodConfig.moodOrder).slice(0, 16);
  }, [activeMoodConfig, moodTracks, cleanIndieGems, cleanIndonesia, cleanGlobal]);

  const hiddenGemsTitle = activeMoodConfig
    ? `Pilihan Buatmu · ${activeMoodConfig.label}`
    : 'Pilihan Buatmu';

  return (
    <div className="relative space-y-4 sm:space-y-7 pt-3 sm:pt-4 lg:pt-0 pb-44 sm:pb-48 lg:pb-12">
      {/* Ambient Color Bleed Halus dari Sampul Lagu */}
      {currentTrack && (
        <div
          aria-hidden="true"
          className="ambient-aura-layer pointer-events-none absolute -top-12 -inset-x-4 h-72 opacity-25 transition-opacity duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            background: `
              radial-gradient(ellipse 65% 60% at 20% 25%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.95) 0%, transparent 72%),
              radial-gradient(ellipse 55% 55% at 82% 20%, rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.85) 0%, transparent 72%)
            `,
          }}
        />
      )}

      {/* Baris 1: Sapaan Waktu Dinamis + Subjudul Ringkas */}
      <header className="relative z-10 space-y-1">
        <h1 className="font-display text-[22px] sm:text-[24px] font-bold tracking-tight text-white text-balance">
          {greeting.title}
        </h1>
        <p className="text-[12.5px] sm:text-sm text-zinc-400 text-balance">{greeting.subtitle}</p>
      </header>

      {/* Baris 2: Grid 2 Kolom Quick-Play — 6 Kartu Kaca Mini (2 kolom x 3 baris) */}
      <section aria-label="Putar Cepat" className="relative z-10">
        {isTrendingLoading && quickPicks.length === 0 ? (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-[58px] rounded-[18px] bg-white/[0.05] animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {quickPicks.map((track) => {
              const active = currentTrack?.id === track.id;
              return (
                <div
                  key={track.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    triggerHaptic(10);
                    playTrack(track, quickPicks);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      triggerHaptic(10);
                      playTrack(track, quickPicks);
                    }
                  }}
                  className={`group flex items-center gap-2.5 sm:gap-3 p-1.5 pr-2.5 sm:pr-3 rounded-[18px] bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] min-h-[58px] text-left cursor-pointer transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
                    active ? 'ring-1 ring-white/30 bg-white/[0.10]' : ''
                  }`}
                >
                  <CoverArt
                    src={track.coverUrl}
                    alt={track.title}
                    sizeHint="sm"
                    className="w-11 h-11 sm:w-12 sm:h-12 shrink-0 shadow-sm"
                    roundedClass="rounded-[13px]"
                  />

                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] sm:text-sm font-semibold text-white truncate leading-tight">
                      {track.title}
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openArtistProfile(track.artist, track);
                      }}
                      className="text-[11px] text-zinc-400 hover:text-white hover:underline truncate mt-0.5 leading-tight block max-w-full text-left transition-colors"
                    >
                      {track.artist}
                    </button>
                  </div>

                  {active && (
                    <span className="shrink-0">
                      {isBuffering ? (
                        <Loader2 className="w-4 h-4 text-white animate-spin" strokeWidth={2.2} />
                      ) : isPlaying ? (
                        <EqualizerBars active={true} />
                      ) : null}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Baris 3: Kartu Streak Harian / Listening Pulse + Akses Nocty Recap */}
      <div className="relative z-10 flex flex-wrap sm:flex-nowrap items-stretch gap-2">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            setIsSlipModalOpen(true);
          }}
          className="nocty-tier2-glass flex-1 min-w-0 rounded-[18px] px-3.5 sm:px-4 py-2 sm:py-2.5 min-h-[44px] sm:min-h-[46px] flex items-center justify-between gap-3 text-left transition-transform duration-150 active:scale-[0.99] hover:bg-white/[0.10]"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="shrink-0 flex items-center justify-center" aria-hidden="true">
              <AppleEmoji unified="1f525" size={16} />
            </span>
            <span className="text-xs sm:text-[13px] font-medium text-white truncate">
              {streakStats.headline}
            </span>
          </div>

          <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 shrink-0 whitespace-nowrap">
            <span>{streakStats.actionLabel}</span>
            <ChevronRight className="w-3.5 h-3.5" strokeWidth={2} />
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            setActiveView('recap');
          }}
          className="nocty-tier2-glass rounded-[18px] px-3.5 sm:px-4 py-2 min-h-[44px] sm:min-h-[46px] inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white hover:bg-white/[0.14] active:scale-[0.98] transition-transform whitespace-nowrap shrink-0"
        >
          <AppleEmoji unified="2728" size={14} />
          <span>Recap</span>
        </button>
      </div>

      {/* Baris 4: Pil Filter Suasana Hati */}
      <section aria-label="Filter Suasana Hati" className="relative z-10">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:scroll-px-0 py-0.5">
          {HOME_MOOD_PILLS.map((pill) => {
            const selected = selectedMoodId === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  triggerHaptic(10);
                  setSelectedMoodId((prev) => (prev === pill.id ? null : pill.id));
                }}
                style={
                  selected && isDynamicThemeSync
                    ? {
                        boxShadow: `0 0 18px rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.32)`,
                      }
                    : undefined
                }
                className={`min-h-[40px] px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.97] ${
                  selected
                    ? 'bg-white text-[#0B0B0D] shadow-[0_6px_20px_rgba(255,255,255,0.18)]'
                    : 'nocty-tier2-glass text-white/85 hover:text-white'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Baris 5A: Carousel Horizontal "Pilihan Buatmu" (langsung bereaksi terhadap pil suasana hati) */}
      <HorizontalTrackShelf
        title={hiddenGemsTitle}
        tracks={hiddenGemsTracks}
        isLoading={isTrendingLoading && hiddenGemsTracks.length === 0}
        isMoodRefreshing={isMoodLoading}
      />

      {/* Baris 5B: Carousel Horizontal "Lanjutkan" */}
      <HorizontalTrackShelf
        title="Lanjutkan"
        tracks={continueTracks}
        isLoading={isTrendingLoading && continueTracks.length === 0}
      />

      {/* Kurasi Tangga Lagu Resmi Indonesia & Global */}
      <HorizontalTrackShelf
        title="Top Hits Indonesia"
        tracks={cleanIndonesia}
        isLoading={isTrendingLoading}
      />

      <HorizontalTrackShelf
        title="Global Top 50"
        tracks={cleanGlobal}
        isLoading={isTrendingLoading}
      />
    </div>
  );
};
