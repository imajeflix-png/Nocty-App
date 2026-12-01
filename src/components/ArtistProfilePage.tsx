import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Disc3,
  Heart,
  ListPlus,
  Loader2,
  Pause,
  Play,
  Shuffle,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { DEFAULT_COVER_URL } from '../data/moods';
import { searchOnlineTracks } from '../services/musicApi';
import { AmbientPalette, Track } from '../types/music';
import {
  DEFAULT_AMBIENT_PALETTE,
  detectTrackMood,
  extractCoverAmbientPalette,
  extractPrimaryArtistName,
  filterCleanOfficialTracks,
  formatDuration,
  getPrimaryArtistKey,
  getSimilarArtistsForTrack,
  mixTracksByMood,
  smartShuffleTracks,
} from '../utils/audioUtils';
import { triggerHaptic } from '../utils/haptics';
import { CoverArt } from './CoverArt';
import { EqualizerBars } from './EqualizerBars';
import { TrackActionsMenu } from './TrackActionsMenu';

const artistSearchCache = new Map<string, Track[]>();

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function formatMonthlyListeners(artistKey: string, trackCount: number): string {
  const hash = hashString(artistKey || 'nocty');
  const baseThousands = 240 + (hash % 6800) + trackCount * 45;
  if (baseThousands >= 1000) {
    const millions = (baseThousands / 1000).toFixed(1).replace('.', ',');
    return `${millions} jt pendengar bulanan`;
  }
  return `${baseThousands} rb pendengar bulanan`;
}

function formatEstimatedPlays(track: Track, rankIndex: number): string {
  const hash = hashString(`${track.id}:${track.title}`);
  const decay = Math.max(1, 10 - rankIndex);
  const millions = ((1.2 + (hash % 48) / 10) * (decay * 0.38)).toFixed(1).replace('.', ',');
  return `${millions} jt`;
}

interface ArtistReleaseGroup {
  id: string;
  title: string;
  coverUrl: string;
  kind: 'Album' | 'EP' | 'Single';
  tracks: Track[];
}

interface CuratedArtistPlaylist {
  id: string;
  title: string;
  subtitle: string;
  coverUrl: string;
  tracks: Track[];
}

export const ArtistProfilePage: React.FC = () => {
  const {
    selectedArtistName,
    artistSeedTrack,
    goBackFromArtistProfile,
    openArtistProfile,
    toggleFollowArtist,
    isArtistFollowed,
    currentTrack,
    isPlaying,
    isBuffering,
    playTrack,
    addToQueue,
    toggleLike,
    isLiked,
    registerTracks,
    trackRegistry,
    featuredTracks,
    indonesiaTrending,
    viralTracks,
    indieRnbTracks,
    likedTracks,
    localTracks,
    listeningHistory,
    ambientPalette,
    pushToast,
  } = usePlayer();

  const artistDisplayName = useMemo(() => {
    const raw = selectedArtistName || currentTrack?.artist || 'Artis Nocty';
    return extractPrimaryArtistName(raw) || raw.trim();
  }, [selectedArtistName, currentTrack?.artist]);

  const artistKey = useMemo(() => getPrimaryArtistKey(artistDisplayName), [artistDisplayName]);

  const [fetchedTracks, setFetchedTracks] = useState<Track[]>(
    () => artistSearchCache.get(artistKey) || []
  );
  const [isLoadingArtist, setIsLoadingArtist] = useState<boolean>(false);
  const [showAllTopTracks, setShowAllTopTracks] = useState<boolean>(false);
  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(null);
  const [heroPalette, setHeroPalette] = useState<AmbientPalette>(ambientPalette);

  // Reset UI expansions when switching to another artist
  useEffect(() => {
    setShowAllTopTracks(false);
    setSelectedReleaseId(null);
    setFetchedTracks(artistSearchCache.get(artistKey) || []);
  }, [artistKey]);

  // Fetch rich artist catalog from online music API in background
  useEffect(() => {
    if (!artistDisplayName || !artistKey) return;
    const cached = artistSearchCache.get(artistKey);
    if (cached && cached.length >= 8) {
      setFetchedTracks(cached);
      setIsLoadingArtist(false);
      return;
    }

    const controller = new AbortController();
    setIsLoadingArtist(true);

    searchOnlineTracks(artistDisplayName, controller.signal, 25)
      .then(({ tracks }) => {
        if (controller.signal.aborted) return;
        const cleaned = filterCleanOfficialTracks(tracks, artistDisplayName);
        const strictMatched = cleaned.filter((t) => {
          const pKey = getPrimaryArtistKey(t.artist);
          return (
            pKey === artistKey ||
            pKey.includes(artistKey) ||
            artistKey.includes(pKey) ||
            t.artist.toLowerCase().includes(artistKey)
          );
        });
        const finalPool = strictMatched.length > 0 ? strictMatched : cleaned.slice(0, 12);
        artistSearchCache.set(artistKey, finalPool);
        registerTracks(finalPool);
        setFetchedTracks(finalPool);
      })
      .catch(() => {
        // Keep local catalog tracks cleanly if network search fails
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingArtist(false);
        }
      });

    return () => controller.abort();
  }, [artistDisplayName, artistKey, registerTracks]);

  // Deduplicated pool of all tracks belonging to this artist
  const artistTracks = useMemo<Track[]>(() => {
    const map = new Map<string, Track>();
    const seenTitle = new Set<string>();

    const matchesArtist = (t: Track | null | undefined): t is Track => {
      if (!t || !t.id) return false;
      const tKey = getPrimaryArtistKey(t.artist);
      const lowerArtist = (t.artist || '').toLowerCase();
      return (
        tKey === artistKey ||
        (tKey.length >= 3 && (artistKey.includes(tKey) || tKey.includes(artistKey))) ||
        lowerArtist.includes(artistKey)
      );
    };

    const append = (list: Array<Track | null | undefined>) => {
      for (const t of list) {
        if (!matchesArtist(t)) continue;
        const titleKey = t.title.toLowerCase().replace(/\s+/g, ' ').trim();
        if (map.has(t.id) || seenTitle.has(titleKey)) continue;
        map.set(t.id, t);
        seenTitle.add(titleKey);
      }
    };

    if (artistSeedTrack) append([artistSeedTrack]);
    append(fetchedTracks);
    append(likedTracks);
    append(localTracks);
    append(indonesiaTrending);
    append(featuredTracks);
    append(viralTracks);
    append(indieRnbTracks);
    append(Object.values(trackRegistry));

    return filterCleanOfficialTracks(Array.from(map.values()), artistDisplayName);
  }, [
    artistDisplayName,
    artistKey,
    artistSeedTrack,
    featuredTracks,
    fetchedTracks,
    indieRnbTracks,
    indonesiaTrending,
    likedTracks,
    localTracks,
    trackRegistry,
    viralTracks,
  ]);

  const heroTrack = artistTracks[0] || artistSeedTrack || null;
  const heroCoverUrl = heroTrack?.coverUrl || DEFAULT_COVER_URL;

  useEffect(() => {
    let active = true;
    if (!heroCoverUrl || heroCoverUrl === DEFAULT_COVER_URL) {
      setHeroPalette(DEFAULT_AMBIENT_PALETTE);
      return;
    }
    extractCoverAmbientPalette(heroCoverUrl, artistDisplayName).then((palette) => {
      if (active) setHeroPalette(palette);
    });
    return () => {
      active = false;
    };
  }, [heroCoverUrl, artistDisplayName]);

  const followed = isArtistFollowed(artistDisplayName);
  const monthlyListenersText = useMemo(
    () => formatMonthlyListeners(artistKey, artistTracks.length),
    [artistKey, artistTracks.length]
  );

  const artistMood = useMemo(
    () => (heroTrack ? detectTrackMood(heroTrack) : null),
    [heroTrack]
  );

  const topTracks = useMemo(() => artistTracks.slice(0, 10), [artistTracks]);
  const visibleTopTracks = showAllTopTracks ? topTracks : topTracks.slice(0, 5);

  // Group artist tracks into Albums, EPs & Singles
  const releases = useMemo<ArtistReleaseGroup[]>(() => {
    const groups = new Map<string, Track[]>();
    for (const track of artistTracks) {
      const albumRaw = (track.album || '').trim();
      const albumLabel =
        albumRaw &&
        !/^(single|unknown|terakhir diputar|lagu lokal|nocty music)$/i.test(albumRaw)
          ? albumRaw
          : track.title;
      const key = albumLabel.toLowerCase();
      const list = groups.get(key) || [];
      list.push(track);
      groups.set(key, list);
    }

    const list: ArtistReleaseGroup[] = [];
    for (const [key, tracks] of groups.entries()) {
      const first = tracks[0];
      const title =
        (first.album || '').trim() &&
        !/^(single|unknown|terakhir diputar|lagu lokal|nocty music)$/i.test(first.album || '')
          ? first.album!.trim()
          : first.title;
      const kind: ArtistReleaseGroup['kind'] =
        tracks.length >= 4 ? 'Album' : tracks.length >= 2 ? 'EP' : 'Single';
      list.push({
        id: `rel-${key}`,
        title,
        coverUrl: first.coverUrl || heroCoverUrl,
        kind,
        tracks,
      });
    }

    return list.sort((a, b) => b.tracks.length - a.tracks.length).slice(0, 12);
  }, [artistTracks, heroCoverUrl]);

  const selectedRelease = useMemo(
    () => releases.find((r) => r.id === selectedReleaseId) || null,
    [releases, selectedReleaseId]
  );

  // Curated Nocty Playlists ("Muncul Di")
  const curatedPlaylists = useMemo<CuratedArtistPlaylist[]>(() => {
    if (artistTracks.length === 0) return [];
    const catalogPool = filterCleanOfficialTracks([
      ...indonesiaTrending,
      ...featuredTracks,
      ...indieRnbTracks,
      ...viralTracks,
    ]);
    const moodMix = heroTrack
      ? mixTracksByMood(heroTrack, artistTracks, catalogPool).slice(0, 16)
      : artistTracks;

    const items: CuratedArtistPlaylist[] = [
      {
        id: `this-is-${artistKey}`,
        title: `This Is ${artistDisplayName}`,
        subtitle: `Koleksi esensial dan lagu terbaik ${artistDisplayName}.`,
        coverUrl: artistTracks[0]?.coverUrl || heroCoverUrl,
        tracks: artistTracks.slice(0, 20),
      },
      {
        id: `midnight-${artistKey}`,
        title: `Tengah Malam bersama ${artistDisplayName}`,
        subtitle: artistMood
          ? `${artistMood.label} · Lagu pilihan senada`
          : 'Kurasi malam dengan nuansa seirama',
        coverUrl: artistTracks[1]?.coverUrl || artistTracks[0]?.coverUrl || heroCoverUrl,
        tracks: moodMix,
      },
    ];

    if (artistTracks.length >= 3) {
      items.push({
        id: `radio-${artistKey}`,
        title: `Radio ${artistDisplayName}`,
        subtitle: `Mix otomatis terinspirasi dari ${artistDisplayName}`,
        coverUrl: artistTracks[2]?.coverUrl || heroCoverUrl,
        tracks: smartShuffleTracks(moodMix, listeningHistory, heroTrack),
      });
    }

    return items;
  }, [
    artistDisplayName,
    artistKey,
    artistMood,
    artistTracks,
    featuredTracks,
    heroCoverUrl,
    heroTrack,
    indieRnbTracks,
    indonesiaTrending,
    listeningHistory,
    viralTracks,
  ]);

  // Similar Artists ("Fans Juga Menyukai") with best available cover from local catalog
  const similarArtists = useMemo<Array<{ name: string; coverUrl: string }>>(() => {
    const seed: Track = heroTrack || {
      id: `seed-${artistKey}`,
      title: artistDisplayName,
      artist: artistDisplayName,
      duration: 200,
      coverUrl: heroCoverUrl,
      sourceType: 'online',
      lyrics: [],
      createdAt: Date.now(),
    };

    const names = getSimilarArtistsForTrack(seed).filter(
      (n) => getPrimaryArtistKey(n) !== artistKey
    );

    const catalog = [
      ...indonesiaTrending,
      ...featuredTracks,
      ...viralTracks,
      ...indieRnbTracks,
      ...likedTracks,
      ...Object.values(trackRegistry),
    ];

    return names.map((name) => {
      const targetKey = getPrimaryArtistKey(name);
      const hit = catalog.find((t) => {
        const k = getPrimaryArtistKey(t.artist);
        return k === targetKey || k.includes(targetKey) || t.artist.toLowerCase().includes(targetKey);
      });
      return {
        name,
        coverUrl: hit?.coverUrl || DEFAULT_COVER_URL,
      };
    });
  }, [
    artistDisplayName,
    artistKey,
    featuredTracks,
    heroCoverUrl,
    heroTrack,
    indieRnbTracks,
    indonesiaTrending,
    likedTracks,
    trackRegistry,
    viralTracks,
  ]);

  const isArtistPlayingNow = Boolean(
    currentTrack && artistTracks.some((t) => t.id === currentTrack.id) && isPlaying
  );

  const handlePlayAll = () => {
    if (artistTracks.length === 0) {
      pushToast(`Belum ada lagu siap putar untuk ${artistDisplayName}`, 'info');
      return;
    }
    triggerHaptic(12);
    playTrack(artistTracks[0], artistTracks, { preserveOrder: true });
  };

  const handleShuffleAll = () => {
    if (artistTracks.length === 0) {
      pushToast(`Belum ada lagu siap acak untuk ${artistDisplayName}`, 'info');
      return;
    }
    triggerHaptic(12);
    const shuffled = smartShuffleTracks(artistTracks, listeningHistory);
    playTrack(shuffled[0], shuffled, { preserveOrder: true });
  };

  const { primary, secondary } = heroPalette;

  return (
    <div className="relative space-y-6 sm:space-y-8 pb-44 sm:pb-48 lg:pb-12">
      {/* Top Sticky-Feel Back Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(8);
            goBackFromArtistProfile();
          }}
          className="inline-flex items-center gap-1.5 min-h-[40px] pl-2.5 pr-4 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-xs sm:text-sm font-medium text-white transition-transform active:scale-[0.97]"
        >
          <ChevronLeft className="w-4 h-4 shrink-0" strokeWidth={2.2} />
          <span>Kembali</span>
        </button>

        {isLoadingArtist && (
          <div className="inline-flex items-center gap-1.5 text-xs text-white/60">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Memuat katalog artis...</span>
          </div>
        )}
      </div>

      {/* 1. HERO HEADER */}
      <section className="relative overflow-hidden rounded-[26px] border border-white/[0.12] bg-white/[0.04] p-5 sm:p-7">
        {/* Ambient blurred cover backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <img
            src={heroCoverUrl}
            alt=""
            className="w-full h-full object-cover scale-125 blur-3xl opacity-30"
          />
          <div
            className="absolute inset-0"
            style={{
              background: `
                radial-gradient(ellipse 65% 65% at 18% 25%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.42) 0%, transparent 72%),
                radial-gradient(ellipse 55% 60% at 85% 75%, rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.34) 0%, transparent 72%),
                linear-gradient(180deg, rgba(11,11,13,0.32) 0%, rgba(11,11,13,0.86) 100%)
              `,
            }}
          />
        </div>

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-end gap-5 sm:gap-6">
          {/* Artist High-Res Avatar */}
          <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-full overflow-hidden ring-2 ring-white/25 shadow-[0_18px_42px_rgba(0,0,0,0.55)] shrink-0">
            <CoverArt
              src={heroCoverUrl}
              alt={artistDisplayName}
              sizeHint="lg"
              className="w-full h-full"
              roundedClass="rounded-full"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300">
                <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" strokeWidth={2.2} />
                <span>Artis Terverifikasi</span>
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-white tracking-tight truncate">
                {artistDisplayName}
              </h1>
              <p className="text-xs sm:text-sm text-white/70 font-mono-tabular flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>{monthlyListenersText}</span>
                {artistTracks.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{artistTracks.length} lagu tersedia</span>
                  </>
                )}
                {artistMood && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans text-white/60">{artistMood.label}</span>
                  </>
                )}
              </p>
            </div>

            {/* Hero Action Bar: Play, Shuffle, Follow */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handlePlayAll}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#0B0B0D] hover:bg-white/90 text-xs sm:text-sm font-semibold active:scale-[0.97] transition-transform shadow-[0_8px_24px_rgba(255,255,255,0.2)] whitespace-nowrap"
              >
                {isArtistPlayingNow ? (
                  <Pause className="w-4 h-4 fill-[#0B0B0D]" strokeWidth={2} />
                ) : (
                  <Play className="w-4 h-4 fill-[#0B0B0D]" strokeWidth={2} />
                )}
                <span>{isArtistPlayingNow ? 'Sedang Diputar' : 'Putar'}</span>
              </button>

              <button
                type="button"
                onClick={handleShuffleAll}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white/12 hover:bg-white/18 border border-white/[0.18] text-xs sm:text-sm font-semibold text-white active:scale-[0.97] transition-transform whitespace-nowrap"
              >
                <Shuffle className="w-4 h-4" strokeWidth={2} />
                <span>Acak</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  toggleFollowArtist(artistDisplayName);
                }}
                aria-pressed={followed}
                className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full border text-xs sm:text-sm font-semibold active:scale-[0.97] transition-colors whitespace-nowrap ${
                  followed
                    ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/30'
                    : 'bg-white/[0.06] hover:bg-white/[0.14] border-white/[0.18] text-white'
                }`}
              >
                {followed ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                    <span>Mengikuti</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4 shrink-0" strokeWidth={2} />
                    <span>Ikuti</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. TOP TRACKS */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg sm:text-xl font-bold text-white tracking-tight">
            Lagu Teratas
          </h2>
          {topTracks.length > 5 && (
            <button
              type="button"
              onClick={() => setShowAllTopTracks((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-white/65 hover:text-white transition-colors whitespace-nowrap"
            >
              <span>{showAllTopTracks ? 'Tampilkan lebih sedikit' : 'Lihat 10 teratas'}</span>
              {showAllTopTracks ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>

        {isLoadingArtist && artistTracks.length === 0 ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-14 rounded-2xl bg-white/[0.05] animate-pulse" />
            ))}
          </div>
        ) : visibleTopTracks.length === 0 ? (
          <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-6 text-center text-sm text-white/55">
            Belum ada lagu ditemukan untuk {artistDisplayName}.
          </div>
        ) : (
          <div className="rounded-[22px] bg-white/[0.03] border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden">
            {visibleTopTracks.map((track, idx) => {
              const active = currentTrack?.id === track.id;
              const liked = isLiked(track.id);
              return (
                <div
                  key={track.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    triggerHaptic(10);
                    playTrack(track, topTracks, { preserveOrder: true });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      playTrack(track, topTracks, { preserveOrder: true });
                    }
                  }}
                  className={`group flex items-center gap-3 px-3.5 sm:px-4 py-2.5 cursor-pointer transition-colors ${
                    active ? 'bg-white/10' : 'hover:bg-white/[0.05]'
                  }`}
                >
                  {/* Rank 1..10 */}
                  <div className="w-6 flex items-center justify-center shrink-0">
                    {active && isBuffering ? (
                      <Loader2 className="w-4 h-4 text-white animate-spin" />
                    ) : active && isPlaying ? (
                      <EqualizerBars active={true} className="h-3.5" />
                    ) : (
                      <span className="font-mono-tabular text-xs font-semibold text-white/55">
                        {idx + 1}
                      </span>
                    )}
                  </div>

                  {/* Cover */}
                  <CoverArt
                    src={track.coverUrl}
                    alt={track.title}
                    sizeHint="xs"
                    className="w-11 h-11 shrink-0 shadow-md"
                    roundedClass="rounded-lg"
                  />

                  {/* Title + Plays */}
                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-sm font-medium truncate ${
                        active ? 'text-white font-semibold' : 'text-white/95'
                      }`}
                    >
                      {track.title}
                    </p>
                    <p className="text-[11.5px] text-white/55 truncate mt-0.5 flex items-center gap-1.5">
                      <span className="font-mono-tabular">{formatEstimatedPlays(track, idx)} diputar</span>
                      {track.album && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{track.album}</span>
                        </>
                      )}
                    </p>
                  </div>

                  {/* Actions: Like, Add to Queue, Duration, Menu */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleLike(track);
                      }}
                      aria-label={liked ? `Hapus ${track.title} dari disukai` : `Sukai ${track.title}`}
                      className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                        liked ? 'text-white' : 'text-white/45 hover:text-white'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${liked ? 'fill-white' : ''}`} strokeWidth={1.85} />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        addToQueue(track);
                      }}
                      aria-label={`Tambah ${track.title} ke antrean`}
                      title="Tambah ke antrean"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white/55 hover:text-white hover:bg-white/10 transition-colors"
                    >
                      <ListPlus className="w-4 h-4" strokeWidth={1.85} />
                    </button>

                    <span className="hidden sm:inline-block font-mono-tabular text-xs text-white/50 w-11 text-right">
                      {formatDuration(track.duration)}
                    </span>

                    <TrackActionsMenu track={track} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. POPULAR ALBUMS & SINGLES */}
      {releases.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg sm:text-xl font-bold text-white tracking-tight">
              Album &amp; Single Populer
            </h2>
            <span className="font-mono-tabular text-xs text-white/45">
              {releases.length} rilisan
            </span>
          </div>

          <div className="overflow-x-auto flex gap-3.5 sm:gap-4 -mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 pb-2 no-scrollbar snap-x snap-mandatory">
            {releases.map((rel) => {
              const isSelected = selectedReleaseId === rel.id;
              return (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    if (rel.tracks.length === 1) {
                      playTrack(rel.tracks[0], artistTracks);
                    } else {
                      setSelectedReleaseId((prev) => (prev === rel.id ? null : rel.id));
                    }
                  }}
                  className={`group w-[150px] sm:w-[176px] shrink-0 snap-start rounded-[20px] p-2.5 text-left transition-transform active:scale-[0.98] border ${
                    isSelected
                      ? 'bg-white/[0.12] border-white/35'
                      : 'bg-white/[0.05] hover:bg-white/[0.09] border-white/[0.10]'
                  }`}
                >
                  <div className="relative aspect-square w-full rounded-[14px] overflow-hidden shadow-lg shadow-black/45">
                    <CoverArt
                      src={rel.coverUrl}
                      alt={rel.title}
                      sizeHint="md"
                      className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
                      roundedClass="rounded-[14px]"
                    />
                    <span className="on-artwork absolute right-2 bottom-2 w-8 h-8 rounded-full bg-white text-[#0B0B0D] flex items-center justify-center opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 transition-all shadow-lg">
                      <Play className="w-3.5 h-3.5 fill-[#0B0B0D] ml-0.5" />
                    </span>
                  </div>
                  <p className="mt-2.5 text-[13px] font-semibold text-white truncate">
                    {rel.title}
                  </p>
                  <p className="text-[11px] text-white/55 truncate mt-0.5 font-mono-tabular">
                    {rel.kind} · {rel.tracks.length} lagu
                  </p>
                </button>
              );
            })}
          </div>

          {/* Expandable Release Tracklist Inspection Drawer */}
          {selectedRelease && (
            <div className="rounded-[22px] bg-white/[0.05] border border-white/[0.12] p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <CoverArt
                    src={selectedRelease.coverUrl}
                    alt={selectedRelease.title}
                    sizeHint="xs"
                    className="w-12 h-12 shrink-0"
                    roundedClass="rounded-xl"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-white/55 flex items-center gap-1">
                      <Disc3 className="w-3 h-3" />
                      <span>{selectedRelease.kind}</span>
                    </p>
                    <h3 className="font-display text-base font-bold text-white truncate">
                      {selectedRelease.title}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    playTrack(selectedRelease.tracks[0], selectedRelease.tracks, {
                      preserveOrder: true,
                    })
                  }
                  className="min-h-[38px] px-4 rounded-full bg-white text-[#0B0B0D] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Play className="w-3.5 h-3.5 fill-[#0B0B0D]" />
                  <span>Putar {selectedRelease.kind}</span>
                </button>
              </div>

              <div className="divide-y divide-white/[0.06]">
                {selectedRelease.tracks.map((track, idx) => (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() =>
                      playTrack(track, selectedRelease.tracks, { preserveOrder: true })
                    }
                    className="w-full flex items-center justify-between gap-3 py-2 px-1 text-left hover:bg-white/[0.04] rounded-lg transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-5 text-center font-mono-tabular text-xs text-white/45">
                        {idx + 1}
                      </span>
                      <span className="text-xs sm:text-sm font-medium text-white truncate">
                        {track.title}
                      </span>
                    </div>
                    <span className="font-mono-tabular text-xs text-white/50 shrink-0">
                      {formatDuration(track.duration)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 4. CURATED PLAYLISTS / MUNCUL DI */}
      {curatedPlaylists.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg sm:text-xl font-bold text-white tracking-tight">
              Playlist Pilihan · Muncul Di
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {curatedPlaylists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => {
                  if (pl.tracks.length === 0) return;
                  triggerHaptic(10);
                  playTrack(pl.tracks[0], pl.tracks, { preserveOrder: true });
                }}
                className="group flex items-center gap-3.5 p-3 rounded-[20px] bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.10] text-left transition-transform active:scale-[0.98]"
              >
                <div className="relative w-16 h-16 rounded-2xl overflow-hidden shrink-0 shadow-md">
                  <CoverArt
                    src={pl.coverUrl}
                    alt={pl.title}
                    sizeHint="sm"
                    className="w-full h-full"
                    roundedClass="rounded-2xl"
                  />
                  <span className="on-artwork absolute inset-0 bg-black/35 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <Play className="w-5 h-5 text-white fill-white" />
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-white/55">
                    <Sparkles className="w-3 h-3" />
                    <span>Kurasi Nocty · {pl.tracks.length} lagu</span>
                  </p>
                  <p className="font-display text-sm font-bold text-white truncate mt-0.5">
                    {pl.title}
                  </p>
                  <p className="text-xs text-white/55 truncate mt-0.5">{pl.subtitle}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 5. SIMILAR ARTISTS ("FANS JUGA MENYUKAI") */}
      {similarArtists.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-lg sm:text-xl font-bold text-white tracking-tight">
            Fans Juga Menyukai
          </h2>

          <div className="overflow-x-auto flex gap-3.5 sm:gap-4 -mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 pb-2 no-scrollbar snap-x snap-mandatory">
            {similarArtists.map((sim) => (
              <button
                key={sim.name}
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  openArtistProfile(sim.name);
                }}
                className="group w-[124px] sm:w-[144px] shrink-0 snap-start flex flex-col items-center text-center gap-2.5 p-3 rounded-[22px] bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.09] transition-transform active:scale-[0.97]"
              >
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden ring-1 ring-white/20 shadow-lg group-hover:scale-[1.03] transition-transform">
                  <CoverArt
                    src={sim.coverUrl}
                    alt={sim.name}
                    sizeHint="sm"
                    className="w-full h-full"
                    roundedClass="rounded-full"
                  />
                </div>
                <div className="w-full min-w-0">
                  <p className="text-xs sm:text-[13px] font-semibold text-white truncate">
                    {sim.name}
                  </p>
                  <p className="text-[11px] text-white/50 truncate">Artis</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
