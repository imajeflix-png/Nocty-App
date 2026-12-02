import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Heart,
  ListOrdered,
  Loader2,
  Maximize2,
  Mic2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useTwin } from '../context/TwinContext';
import { useModalTransition } from '../hooks/useModalTransition';
import { formatDuration } from '../utils/audioUtils';
import { CoverArt } from './CoverArt';
import { EqualizerBars } from './EqualizerBars';

const SLEEP_PRESETS_MINUTES = [5, 10, 15, 30, 45, 60];

function formatSleepCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const FloatingPlayerDock: React.FC = () => {
  const {
    activeView,
    currentTrack,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    volume,
    isMuted,
    isShuffled,
    isMoodShuffle,
    isMoodShuffleLoading,
    moodSessionProfile,
    loopMode,
    rightPanelTab,
    ambientPalette,
    isDynamicThemeSync,
    sleepTimerRemaining,
    sleepTimerMode,
    setSleepTimerMinutes,
    setSleepTimerEndOfTrack,
    cancelSleepTimer,
    togglePlayPause,
    playNext,
    playPrev,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    toggleMoodShuffle,
    cycleLoopMode,
    toggleLike,
    isLiked,
    toggleRightPanelTab,
    setIsZenMode,
    setIsTwinModalOpen,
    openArtistProfile,
    isMobileSearchFocused,
    isMobileSearchOrbOpen,
    isMobileKeyboardOpen,
    hasOpenModal,
  } = usePlayer();
  const { room: twinRoom } = useTwin();

  const seekBarRef = useRef<HTMLDivElement>(null);
  const [hoverSeekRatio, setHoverSeekRatio] = useState<number | null>(null);
  const [isSleepOverlayOpen, setIsSleepOverlayOpen] = useState(false);
  const sleepTransition = useModalTransition(isSleepOverlayOpen);

  useEffect(() => {
    if (!isSleepOverlayOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSleepOverlayOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSleepOverlayOpen]);

  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const liked = currentTrack ? isLiked(currentTrack.id) : false;
  const { primary, secondary, gradientIntensity } = ambientPalette;
  const accentStyleColor = isDynamicThemeSync ? primary.hex : undefined;
  const isSleepActive = sleepTimerMode !== 'off';

  const computeSeekFromPointer = (clientX: number) => {
    if (!seekBarRef.current || duration <= 0) return;
    const rect = seekBarRef.current.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    seekTo(ratio * duration);
  };

  const isSettingsOrPerformance =
    activeView === 'settings' || activeView === 'performance';

  const isContextualHiddenView =
    isSettingsOrPerformance ||
    activeView === 'profile' ||
    activeView === 'twin' ||
    activeView === 'recap';

  const hideMobileMiniPlayer =
    isContextualHiddenView ||
    isMobileSearchFocused ||
    isMobileKeyboardOpen ||
    isMobileSearchOrbOpen ||
    hasOpenModal;

  return (
    <>
      {/* Floating Element 3: Mobile Tahoe 26 & iOS 26 Liquid Glass Mini Player (< lg) */}
      <div
        aria-hidden={hideMobileMiniPlayer}
        className={`lg:hidden fixed bottom-[calc(72px+env(safe-area-inset-bottom))] left-4 right-4 z-30 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          hideMobileMiniPlayer
            ? 'opacity-0 translate-y-full pointer-events-none'
            : 'opacity-100 translate-y-0'
        }`}
      >
        <div className="relative">
          {currentTrack && (
            <div
              aria-hidden="true"
              className="ambient-aura-layer pointer-events-none absolute -inset-2 rounded-full opacity-25 blur-2xl transition-opacity duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                background: `linear-gradient(120deg, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.95), rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.85))`,
              }}
            />
          )}
          <div className="relative overflow-hidden rounded-full backdrop-blur-xl bg-white/88 dark:bg-zinc-900/80 border border-white/80 dark:border-white/15 shadow-[0_10px_28px_rgba(15,23,42,0.12)] dark:shadow-[0_14px_34px_rgba(0,0,0,0.45)]">
            {currentTrack && (
              <div
                aria-hidden="true"
                className="ambient-aura-layer pointer-events-none absolute inset-0 transition-opacity duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  opacity: Math.min(0.14, gradientIntensity * 0.24),
                  background: `linear-gradient(110deg, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.55), rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.4))`,
                }}
              />
            )}

            <div className="relative z-10 flex items-center justify-between gap-2 pl-2.5 pr-2.5 py-2">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setIsZenMode(true)}
                  aria-label="Buka Now Playing"
                  className="shrink-0 active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                >
                  <CoverArt
                    src={currentTrack?.coverUrl}
                    alt={currentTrack?.title || 'Nocty'}
                    sizeHint="xs"
                    className="w-10 h-10"
                    roundedClass="rounded-full"
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => setIsZenMode(true)}
                    className="w-full text-left active:scale-[0.98] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] block"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="text-xs font-semibold text-white truncate">
                        {currentTrack ? currentTrack.title : 'Nocty Siap'}
                      </p>
                      {currentTrack && isPlaying && (
                        <EqualizerBars active={true} className="h-2.5" barColor={accentStyleColor} />
                      )}
                    </div>
                  </button>
                  {currentTrack ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openArtistProfile(currentTrack.artist, currentTrack);
                      }}
                      className="text-[11px] text-white/65 hover:text-white hover:underline truncate block max-w-full text-left transition-colors"
                    >
                      {currentTrack.artist}
                    </button>
                  ) : (
                    <p className="text-[11px] text-white/65 truncate">Pilih lagu untuk mulai</p>
                  )}
                  {twinRoom && (
                    <button
                      type="button"
                      onClick={() => setIsTwinModalOpen(true)}
                      aria-label={`Buka Ruang Nocty Twin (${twinRoom.participants.length} orang)`}
                      className="mt-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/12 hover:bg-white/20 border border-white/20 text-[10px] font-semibold text-white active:scale-[0.96] transition-transform max-w-full"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                      <span className="truncate">
                        🎧 Nocty Twin · {twinRoom.participants.length} Orang
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                {currentTrack && (
                  <button
                    type="button"
                    onClick={() => toggleLike(currentTrack)}
                    aria-label={liked ? 'Hapus dari disukai' : 'Sukai lagu'}
                    className={`w-8 h-8 rounded-full flex items-center justify-center active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      liked ? 'text-white' : 'text-white/60 hover:text-white'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${liked ? 'fill-white' : ''}`} strokeWidth={1.85} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => toggleRightPanelTab('queue')}
                  aria-label="Antrean Pemutaran"
                  aria-pressed={rightPanelTab === 'queue'}
                  title="Antrean"
                  className={`w-8 h-8 rounded-full flex items-center justify-center active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    rightPanelTab === 'queue'
                      ? 'bg-white text-[#0B0B0D]'
                      : 'text-white/70 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <ListOrdered className="w-4 h-4" strokeWidth={1.9} />
                </button>

                <button
                  type="button"
                  onClick={() => setIsSleepOverlayOpen((prev) => !prev)}
                  aria-label="Sleep Timer"
                  aria-expanded={isSleepOverlayOpen}
                  aria-haspopup="dialog"
                  title={
                    sleepTimerMode === 'countdown' && sleepTimerRemaining !== null
                      ? `Sleep Timer: ${formatSleepCountdown(sleepTimerRemaining)}`
                      : sleepTimerMode === 'end_of_track'
                        ? 'Sleep Timer: Akhir lagu'
                        : 'Sleep Timer'
                  }
                  className={`w-8 h-8 rounded-full flex items-center justify-center active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    isSleepActive
                      ? 'bg-white text-[#0B0B0D]'
                      : 'text-white/70 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Clock className="w-4 h-4" strokeWidth={1.9} />
                </button>

                <button
                  type="button"
                  onClick={togglePlayPause}
                  aria-label={isPlaying ? 'Jeda' : 'Putar'}
                  className="ml-0.5 w-9 h-9 rounded-full bg-white text-[#0B0B0D] flex items-center justify-center active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] shadow-md"
                >
                  {isBuffering ? (
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2.3} />
                  ) : isPlaying ? (
                    <Pause className="w-4 h-4 fill-[#0B0B0D]" strokeWidth={2} />
                  ) : (
                    <Play className="w-4 h-4 fill-[#0B0B0D] ml-0.5" strokeWidth={2} />
                  )}
                </button>
              </div>
            </div>

            {/* Slim bottom edge progress line (inset inside capsule curve, GPU-composited scaleX) */}
            <div className="relative z-10 px-6 pb-1">
              <div className="h-[2.5px] w-full rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
                <div
                  className="h-full w-full origin-left bg-[#111318] dark:bg-white rounded-full transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    transform: `scaleX(${progressRatio})`,
                    backgroundColor: accentStyleColor,
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Desktop Tahoe 26 & iOS 26 Liquid Glass Bottom Player Bar (floats over scrollable main) */}
      <footer
        aria-hidden={isSettingsOrPerformance}
        className={`hidden lg:block lg:fixed lg:bottom-3 lg:inset-x-3 lg:z-30 pointer-events-none select-none transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isSettingsOrPerformance
            ? 'opacity-0 translate-y-full'
            : 'opacity-100 translate-y-0'
        }`}
      >
        <div className="relative">
          {currentTrack && (
            <div
              aria-hidden="true"
              className="ambient-aura-layer pointer-events-none absolute -inset-2 rounded-[34px] opacity-25 blur-2xl transition-opacity duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                background: `
                  radial-gradient(ellipse 40% 110% at 15% 50%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.95) 0%, transparent 75%),
                  radial-gradient(ellipse 40% 110% at 85% 50%, rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.85) 0%, transparent 75%)
                `,
              }}
            />
          )}
          <div
            className={`ios-clear-glass relative h-[82px] w-full rounded-[26px] border border-white/80 dark:border-white/30 px-5 flex items-center justify-between gap-4 overflow-hidden ${
              isSettingsOrPerformance ? 'pointer-events-none' : 'pointer-events-auto'
            }`}
          >
            {currentTrack && (
              <div
                aria-hidden="true"
                className="ambient-aura-layer pointer-events-none absolute inset-0 transition-opacity duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  opacity: Math.min(0.12, gradientIntensity * 0.22),
                  background: `
                    radial-gradient(ellipse 40% 110% at 15% 50%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.6) 0%, transparent 75%),
                    radial-gradient(ellipse 40% 110% at 85% 50%, rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.48) 0%, transparent 75%)
                  `,
                }}
              />
            )}

            {/* Left (30%): 52x52 Cover, Title (click to open Now Playing), Clickable Artist, Heart */}
            <div className="relative z-10 flex items-center gap-3 w-[30%] min-w-0">
              <div className="group flex items-center gap-3.5 min-w-0 rounded-xl p-1 -m-1 hover:bg-white/[0.06] transition-colors">
                <button
                  type="button"
                  onClick={() => setIsZenMode(true)}
                  aria-label="Buka layar Now Playing"
                  className="shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-xl"
                >
                  <CoverArt
                    src={currentTrack?.coverUrl}
                    alt={currentTrack?.title || 'Nocty'}
                    sizeHint="sm"
                    className="w-[52px] h-[52px] shadow-[0_6px_18px_rgba(15,23,42,0.18)] dark:shadow-[0_6px_18px_rgba(0,0,0,0.28)] group-hover:scale-[1.03] transition-transform duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                    roundedClass="rounded-xl"
                  />
                </button>

                <div className="min-w-0 max-w-[200px]">
                  <button
                    type="button"
                    onClick={() => setIsZenMode(true)}
                    className="flex items-center gap-2 min-w-0 max-w-full text-left focus-visible:outline-none"
                  >
                    <p className="text-sm font-semibold text-white truncate">
                      {currentTrack ? currentTrack.title : 'Nocty Siap'}
                    </p>
                    {currentTrack && isPlaying && (
                      <EqualizerBars active={true} className="h-3" barColor={accentStyleColor} />
                    )}
                  </button>
                  {currentTrack ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openArtistProfile(currentTrack.artist, currentTrack);
                      }}
                      className="text-xs text-white/55 hover:text-white hover:underline truncate mt-0.5 block max-w-full text-left transition-colors"
                    >
                      {currentTrack.artist}
                      {currentTrack.isPreview ? ' · Preview 30d' : ''}
                    </button>
                  ) : (
                    <p className="text-xs text-white/55 truncate mt-0.5">
                      Pilih lagu untuk diputar
                    </p>
                  )}
                </div>
              </div>

            {currentTrack && (
              <button
                type="button"
                onClick={() => toggleLike(currentTrack)}
                aria-label={liked ? 'Hapus dari disukai' : 'Sukai lagu ini'}
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96] shrink-0 ${
                  liked ? 'text-white' : 'text-white/45 hover:text-white'
                }`}
              >
                <Heart className={`w-4 h-4 ${liked ? 'fill-white' : ''}`} strokeWidth={1.85} />
              </button>
            )}

            {twinRoom && (
              <button
                type="button"
                onClick={() => setIsTwinModalOpen(true)}
                aria-label={`Buka Ruang Nocty Twin (${twinRoom.participants.length} orang)`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/12 hover:bg-white/20 border border-white/20 text-[11px] font-semibold text-white active:scale-[0.96] transition-transform shrink-0 whitespace-nowrap"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <span>🎧 Nocty Twin · {twinRoom.participants.length} Orang</span>
              </button>
            )}
          </div>

          {/* Center (40%): Clean Transport Controls + Seek Bar */}
          <div className="relative z-10 flex flex-col items-center justify-center w-[40%] max-w-[600px]">
            <div className="flex items-center gap-2.5 mb-1.5">
              <button
                type="button"
                onClick={toggleMoodShuffle}
                aria-label="Mood Shuffle (Gemini AI)"
                aria-pressed={isMoodShuffle}
                title={
                  isMoodShuffle && moodSessionProfile
                    ? `Mood Shuffle: ${moodSessionProfile.moodProfile} (${moodSessionProfile.tempoBpm} BPM)`
                    : 'Mood Shuffle (filter lagu sesuai energi & tempo via Gemini)'
                }
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96] ${
                  isMoodShuffle
                    ? 'bg-white text-[#0B0B0D] shadow-sm'
                    : 'text-white/55 hover:text-white hover:bg-white/10'
                }`}
              >
                {isMoodShuffleLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2} />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" strokeWidth={1.9} />
                )}
              </button>

              <button
                type="button"
                onClick={toggleShuffle}
                aria-label="Smart Shuffle"
                title="Smart Shuffle (hindari artis sama & sesuai riwayat)"
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96] ${
                  isShuffled
                    ? 'bg-white/15 text-white'
                    : 'text-white/55 hover:text-white hover:bg-white/10'
                }`}
              >
                <Shuffle className="w-3.5 h-3.5" strokeWidth={1.9} />
              </button>

              <button
                type="button"
                onClick={playPrev}
                aria-label="Lagu sebelumnya"
                className="w-8 h-8 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <SkipBack className="w-4 h-4 fill-current" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isPlaying ? 'Jeda' : 'Putar'}
                className="w-9 h-9 rounded-full bg-white text-[#0B0B0D] flex items-center justify-center hover:scale-105 active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] shadow-[0_4px_18px_rgba(255,255,255,0.22)] shrink-0"
              >
                {isBuffering ? (
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2.4} />
                ) : isPlaying ? (
                  <Pause className="w-4 h-4 fill-[#0B0B0D]" strokeWidth={2} />
                ) : (
                  <Play className="w-4 h-4 fill-[#0B0B0D] ml-0.5" strokeWidth={2} />
                )}
              </button>

              <button
                type="button"
                onClick={playNext}
                aria-label="Lagu berikutnya"
                className="w-8 h-8 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                <SkipForward className="w-4 h-4 fill-current" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                onClick={cycleLoopMode}
                aria-label={`Loop: ${loopMode}`}
                title={`Loop: ${loopMode}`}
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96] ${
                  loopMode !== 'off'
                    ? 'bg-white/15 text-white'
                    : 'text-white/55 hover:text-white hover:bg-white/10'
                }`}
              >
                {loopMode === 'one' ? (
                  <Repeat1 className="w-3.5 h-3.5" strokeWidth={1.9} />
                ) : (
                  <Repeat className="w-3.5 h-3.5" strokeWidth={1.9} />
                )}
              </button>
            </div>

            <div className="w-full flex items-center gap-2.5">
              <span className="font-mono-tabular text-[11px] text-white/50 w-10 text-right">
                {formatDuration(currentTime)}
              </span>

              <div
                ref={seekBarRef}
                role="slider"
                tabIndex={0}
                aria-label="Seek posisi lagu"
                aria-valuemin={0}
                aria-valuemax={Math.round(duration)}
                aria-valuenow={Math.round(currentTime)}
                onClick={(e) => computeSeekFromPointer(e.clientX)}
                onMouseMove={(e) => {
                  if (!seekBarRef.current) return;
                  const rect = seekBarRef.current.getBoundingClientRect();
                  setHoverSeekRatio(Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)));
                }}
                onMouseLeave={() => setHoverSeekRatio(null)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') seekTo(currentTime + 5);
                  if (e.key === 'ArrowLeft') seekTo(currentTime - 5);
                }}
                className="group relative flex-1 py-1.5 cursor-pointer focus-visible:outline-none"
              >
                <div className="relative h-1 group-hover:scale-y-125 transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] rounded-full bg-white/15 overflow-hidden">
                  {hoverSeekRatio !== null && (
                    <div
                      className="absolute inset-0 w-full origin-left bg-white/20 rounded-full pointer-events-none"
                      style={{ transform: `scaleX(${hoverSeekRatio})` }}
                    />
                  )}
                  <div
                    className="absolute inset-0 w-full origin-left bg-white rounded-full transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{
                      transform: `scaleX(${progressRatio})`,
                      backgroundColor: accentStyleColor,
                    }}
                  />
                </div>
                <div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-white shadow-md opacity-0 group-hover:opacity-100 transition-opacity duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
                  style={{
                    left: `${progressRatio * 100}%`,
                    backgroundColor: accentStyleColor,
                  }}
                />
              </div>

              <span className="font-mono-tabular text-[11px] text-white/50 w-10">
                {formatDuration(duration)}
              </span>
            </div>
          </div>

          {/* Right (30%): Secondary Controls (Lyrics, Queue, Sleep Timer, Zen, Volume) */}
          <div className="relative z-10 flex items-center justify-end gap-1.5 w-[30%] shrink-0">
            <button
              type="button"
              onClick={() => toggleRightPanelTab('lyrics')}
              aria-label="Toggle panel lirik"
              title="Lirik Sinkron"
              className={`w-8 h-8 rounded-full flex items-center justify-center active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 ${
                rightPanelTab === 'lyrics'
                  ? 'bg-white/20 text-white'
                  : 'bg-white/10 hover:bg-white/15 text-white/70 hover:text-white'
              }`}
            >
              <Mic2 className="w-3.5 h-3.5" strokeWidth={1.85} />
            </button>

            <button
              type="button"
              onClick={() => toggleRightPanelTab('queue')}
              aria-label="Toggle panel antrean"
              title="Antrean"
              className={`w-8 h-8 rounded-full flex items-center justify-center active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0 ${
                rightPanelTab === 'queue'
                  ? 'bg-white/20 text-white'
                  : 'bg-white/10 hover:bg-white/15 text-white/70 hover:text-white'
              }`}
            >
              <ListOrdered className="w-3.5 h-3.5" strokeWidth={1.85} />
            </button>

            <button
              type="button"
              onClick={() => setIsSleepOverlayOpen((prev) => !prev)}
              aria-label="Sleep Timer"
              aria-expanded={isSleepOverlayOpen}
              aria-haspopup="dialog"
              title="Sleep Timer"
              className={`h-8 rounded-full flex items-center justify-center gap-1.5 active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap shrink-0 ${
                isSleepActive
                  ? 'px-2.5 bg-white text-[#0B0B0D] font-semibold'
                  : 'w-8 bg-white/10 hover:bg-white/15 text-white/70 hover:text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.95} />
              {sleepTimerMode === 'countdown' && sleepTimerRemaining !== null && (
                <span className="font-mono-tabular text-[11px] leading-none">
                  {formatSleepCountdown(sleepTimerRemaining)}
                </span>
              )}
              {sleepTimerMode === 'end_of_track' && (
                <span className="text-[11px] leading-none">Akhir</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsZenMode(true)}
              aria-label="Zen Mode (Fullscreen)"
              title="Now Playing"
              className="w-8 h-8 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/15 text-white/70 hover:text-white active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0"
            >
              <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.85} />
            </button>

            <div className="flex items-center gap-1.5 ml-0.5 shrink-0">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Bunyikan suara' : 'Bisukan suara'}
                className="w-8 h-8 rounded-full flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-white/50" strokeWidth={1.85} />
                ) : (
                  <Volume2 className="w-4 h-4" strokeWidth={1.85} />
                )}
              </button>

              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={isMuted ? 0 : volume}
                onChange={(e) => setVolume(parseFloat(e.target.value))}
                aria-label="Kontrol volume"
                style={accentStyleColor ? { accentColor: accentStyleColor } : undefined}
                className="w-20 xl:w-24 accent-white cursor-pointer h-1 bg-white/20 rounded-lg"
              />
            </div>
          </div>
          </div>
        </div>
      </footer>

      {/* Sleep Timer Overlay (Tahoe 26 Liquid Glass + Soft Ambient Bleed) */}
      {sleepTransition.shouldRender && (
        <div
          className={`fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-end lg:items-end justify-center lg:justify-end p-3 sm:p-4 pb-24 lg:pb-[100px] ${sleepTransition.backdropClass}`}
          onClick={() => setIsSleepOverlayOpen(false)}
        >
          <div className="relative w-full max-w-[360px] lg:w-[320px]">
            {currentTrack && (
              <div
                aria-hidden="true"
                className="ambient-aura-layer pointer-events-none absolute -inset-3 rounded-[34px] opacity-25 blur-2xl"
                style={{
                  background: `radial-gradient(circle at 30% 25%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.95), rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.8), transparent 75%)`,
                }}
              />
            )}
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Pengaturan Sleep Timer"
              onClick={(e) => e.stopPropagation()}
              className={`tahoe-modal-glass relative w-full max-h-[80dvh] flex flex-col rounded-[24px] border border-white/80 dark:border-white/30 p-4 sm:p-6 overflow-hidden ${sleepTransition.panelClass}`}
            >
              <div className="relative z-10">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-semibold text-white">Sleep Timer</h3>
                  <p className="text-xs text-white/55 mt-0.5">
                    Jeda pemutaran otomatis saat waktu habis
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSleepOverlayOpen(false)}
                  aria-label="Tutup sleep timer"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] shrink-0"
                >
                  <X className="w-4 h-4" strokeWidth={1.9} />
                </button>
              </div>

              {isSleepActive && (
                <div className="mt-3 rounded-xl bg-white/[0.07] border border-white/[0.09] px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] text-white/55">Timer aktif</p>
                    <p className="font-mono-tabular text-base font-semibold text-white leading-tight mt-0.5">
                      {sleepTimerMode === 'countdown' && sleepTimerRemaining !== null
                        ? formatSleepCountdown(sleepTimerRemaining)
                        : 'Akhir lagu ini'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      cancelSleepTimer();
                      setIsSleepOverlayOpen(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-xs font-medium text-white active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap shrink-0"
                  >
                    Matikan
                  </button>
                </div>
              )}

              <div className="mt-3.5 grid grid-cols-3 gap-2">
                {SLEEP_PRESETS_MINUTES.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      setSleepTimerMinutes(mins);
                      setIsSleepOverlayOpen(false);
                    }}
                    className="py-2.5 px-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.08] text-xs font-medium text-white/90 hover:text-white active:scale-[0.96] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap"
                  >
                    <span className="font-mono-tabular">{mins}</span> menit
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setSleepTimerEndOfTrack();
                  setIsSleepOverlayOpen(false);
                }}
                className={`w-full mt-2 py-2.5 px-3 rounded-xl flex items-center justify-between text-xs font-medium active:scale-[0.98] transition-transform duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] whitespace-nowrap ${
                  sleepTimerMode === 'end_of_track'
                    ? 'bg-white text-[#0B0B0D]'
                    : 'bg-white/[0.06] hover:bg-white/[0.13] border border-white/[0.08] text-white/85 hover:text-white'
                }`}
              >
                <span>Akhir lagu ini</span>
                {sleepTimerMode === 'end_of_track' && (
                  <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.3} />
                )}
              </button>
            </div>
          </div>
        </div>
        </div>
      )}
    </>
  );
};
