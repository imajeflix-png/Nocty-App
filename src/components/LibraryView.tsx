import React, { useMemo, useRef } from 'react';
import { BadgeCheck, ChevronRight, Heart, ListMusic, Plus, Upload } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { DEFAULT_COVER_URL } from '../data/moods';
import { getPrimaryArtistKey } from '../utils/audioUtils';
import { analyzeWeeklyAura } from '../utils/weeklyAuraUtils';
import { AppleEmoji } from './AppleEmoji';
import { CoverArt } from './CoverArt';
import { TrackRow } from './TrackRow';

export const LibraryView: React.FC = () => {
  const {
    likedTracks,
    playlists,
    localTracks,
    followedArtists,
    trackRegistry,
    featuredTracks,
    indonesiaTrending,
    viralTracks,
    indieRnbTracks,
    listeningHistory,
    setActiveView,
    openPlaylist,
    openArtistProfile,
    setIsCreatePlaylistOpen,
    setIsStudioSheetOpen,
    uploadLocalFiles,
  } = usePlayer();

  const weeklyReport = useMemo(() => analyzeWeeklyAura(listeningHistory), [listeningHistory]);

  const followedArtistCards = useMemo(() => {
    if (followedArtists.length === 0) return [];
    const pool = [
      ...likedTracks,
      ...localTracks,
      ...indonesiaTrending,
      ...featuredTracks,
      ...viralTracks,
      ...indieRnbTracks,
      ...Object.values(trackRegistry),
    ];
    return followedArtists.map((name) => {
      const key = getPrimaryArtistKey(name);
      const hit = pool.find((t) => {
        const k = getPrimaryArtistKey(t.artist);
        return k === key || k.includes(key) || t.artist.toLowerCase().includes(key);
      });
      return {
        name,
        coverUrl: hit?.coverUrl || DEFAULT_COVER_URL,
      };
    });
  }, [
    featuredTracks,
    followedArtists,
    indieRnbTracks,
    indonesiaTrending,
    likedTracks,
    localTracks,
    trackRegistry,
    viralTracks,
  ]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await uploadLocalFiles(e.target.files);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5 sm:space-y-8 pb-44 sm:pb-48 lg:pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display text-[22px] sm:text-[24px] font-bold text-white tracking-tight">
            Library Anda
          </h1>
          <p className="mt-1 text-[12.5px] sm:text-sm text-white/55">
            Lagu favorit, playlist pribadi, dan koleksi MP3 lokal tersimpan.
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2 rounded-full text-[12.5px] sm:text-xs font-medium text-white bg-white/10 hover:bg-white/15 border border-white/[0.08] transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" strokeWidth={1.85} />
            <span>Upload MP3</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCreatePlaylistOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-[12.5px] sm:text-xs font-semibold text-[#0B0B0D] bg-white hover:bg-white/90 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.1} />
            <span>Buat Playlist</span>
          </button>
        </div>
      </div>

      {/* Nocty Studio Unified Banner (Slip Nocty & Nocturnal Aura 9:16) */}
      <button
        type="button"
        onClick={() => setIsStudioSheetOpen(true)}
        className="group relative w-full overflow-hidden rounded-2xl p-4 sm:p-5 text-left transition-transform active:scale-[0.99] bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.12]"
      >
        <div className="relative z-10 flex items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
            <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/[0.06] border border-white/[0.10] flex items-center justify-center shrink-0">
              <AppleEmoji unified="2728" size={20} />
            </span>
            <div className="min-w-0">
              <p className="font-display text-[14px] sm:text-base font-bold text-white flex items-center gap-1.5 truncate">
                <span>✦ Nocty Studio — Slip Nocty &amp; Nocturnal Aura</span>
              </p>
              <p className="text-[12px] sm:text-xs text-white/60 truncate mt-0.5">
                {weeklyReport.hasEnoughData
                  ? `${weeklyReport.auraTitle} · Cetak struk & kartu 9:16 siap IG Story`
                  : 'Cetak struk musik 9:16, Nocturnal Aura & barcode Code 128'}
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-white/60 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
        </div>
      </button>

      {/* Quick Library Access Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() => setActiveView('liked')}
          className="flex items-center justify-between gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-2xl transition-transform active:scale-[0.98] text-left bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.12]"
        >
          <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
            <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Heart className="w-5 h-5 text-white fill-white" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold text-white">Liked Songs</p>
              <p className="text-xs text-white/55 font-mono-tabular mt-0.5">
                {likedTracks.length} lagu favorit
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-white/45 shrink-0" />
        </button>

        {playlists.map((pl) => (
          <button
            key={pl.id}
            type="button"
            onClick={() => openPlaylist(pl.id)}
            className="flex items-center justify-between gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-2xl transition-transform active:scale-[0.98] text-left bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.12]"
          >
            <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
              <span className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                <ListMusic className="w-5 h-5 text-white/80" strokeWidth={1.75} />
              </span>
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold text-white truncate">{pl.name}</p>
                <p className="text-xs text-white/55 font-mono-tabular mt-0.5">
                  {pl.trackIds.length} lagu
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-white/45 shrink-0" />
          </button>
        ))}
      </div>

      {/* Followed Artists persisted in Library */}
      {followedArtistCards.length > 0 && (
        <section className="space-y-2.5 sm:space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[17px] sm:text-base font-semibold text-white">
              Artis Diikuti
            </h2>
            <span className="font-mono-tabular text-xs text-white/45">
              {followedArtistCards.length} artis
            </span>
          </div>

          <div className="overflow-x-auto flex gap-3 -mx-4 px-4 sm:mx-0 sm:px-0 pb-1 no-scrollbar snap-x snap-mandatory">
            {followedArtistCards.map((artist) => (
              <button
                key={artist.name}
                type="button"
                onClick={() => openArtistProfile(artist.name)}
                className="group w-[112px] sm:w-[128px] shrink-0 snap-start flex flex-col items-center text-center gap-2 p-2.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.10] transition-transform active:scale-[0.97]"
              >
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden ring-1 ring-white/20">
                  <CoverArt
                    src={artist.coverUrl}
                    alt={artist.name}
                    sizeHint="sm"
                    className="w-full h-full group-hover:scale-[1.04] transition-transform"
                    roundedClass="rounded-full"
                  />
                </div>
                <div className="w-full min-w-0">
                  <p className="text-xs font-semibold text-white truncate flex items-center justify-center gap-1">
                    <span className="truncate">{artist.name}</span>
                    <BadgeCheck className="w-3 h-3 text-sky-400 shrink-0" />
                  </p>
                  <p className="text-[10.5px] text-white/50">Artis</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Local MP3s stored in nocty-audio-db */}
      <section className="space-y-2.5 sm:space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[17px] sm:text-base font-semibold text-white">Lagu Lokal Tersimpan</h2>
          <span className="font-mono-tabular text-xs text-white/45">{localTracks.length} file</span>
        </div>

        {localTracks.length === 0 ? (
          <p className="py-6 text-sm text-white/45">
            Belum ada file MP3 lokal di browser. Tekan &ldquo;Upload MP3&rdquo; untuk menyimpannya secara permanen.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {localTracks.map((track, idx) => (
              <TrackRow
                key={track.id}
                track={track}
                index={idx}
                contextTracks={localTracks}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
