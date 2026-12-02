import React, { useEffect, useState } from 'react';
import { Fingerprint, Lock, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useSettings } from '../context/SettingsContext';
import { triggerHaptic } from '../utils/haptics';
import { ClearGlossyMediaCard } from './NoctyGlass';

/**
 * Interactive Floating Lock Screen Player Overlay
 * Triggered on Web or Preview when `settings.lockMode === 'floating'`
 * via native/web event `nocty-open-lockscreen` or the Lock Screen preview button.
 */
export const FloatingLockScreenCard: React.FC = () => {
  const { settings } = useSettings();
  const {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    isShuffled,
    loopMode,
    togglePlayPause,
    playPrev,
    playNext,
    toggleShuffle,
    cycleLoopMode,
    seekTo,
    setIsZenMode,
  } = usePlayer();

  const [isOpen, setIsOpen] = useState(false);
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
  );
  const [dateText, setDateText] = useState(() =>
    new Date().toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
  );

  useEffect(() => {
    const onOpen = () => setIsOpen(true);
    window.addEventListener('nocty-open-lockscreen', onOpen);
    return () => window.removeEventListener('nocty-open-lockscreen', onOpen);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const syncClock = () => {
      const now = new Date();
      setClockText(
        now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
      );
      setDateText(
        now.toLocaleDateString('id-ID', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })
      );
    };
    syncClock();
    const timer = window.setInterval(syncClock, 15000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  if (!isOpen || settings.lockMode !== 'floating') {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pemutar Layar Kunci Nocty"
      className="on-artwork fixed inset-0 z-[95] bg-[#07070B] text-white flex flex-col justify-between px-5 py-[calc(24px+env(safe-area-inset-top))] pb-[calc(28px+env(safe-area-inset-bottom))] overflow-hidden"
    >
      {/* Dimmed Album Cover Wallpaper */}
      {currentTrack?.coverUrl && (
        <img
          src={currentTrack.coverUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover scale-110 blur-3xl opacity-55"
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-black/30 to-black/75"
      />

      {/* Top Lock Clock & Close */}
      <div className="relative z-10 flex flex-col items-center text-center pt-4">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(8);
            setIsOpen(false);
          }}
          aria-label="Tutup layar kunci"
          className="absolute top-0 right-0 w-11 h-11 rounded-full nocty-tier2-glass flex items-center justify-center text-white/85 hover:text-white active:scale-95 transition-transform cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <Lock className="w-4 h-4 text-white/70 mb-2" strokeWidth={2} />
        <p className="font-display font-mono-tabular text-[58px] sm:text-[68px] font-bold leading-none tracking-tight text-white">
          {clockText}
        </p>
        <p className="text-sm font-medium text-white/80 capitalize mt-1.5">{dateText}</p>
      </div>

      {/* Clear Glossy Liquid Glass Floating Card */}
      <div className="relative z-10 w-full max-w-md mx-auto my-auto">
        <ClearGlossyMediaCard
          track={currentTrack}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          isShuffled={isShuffled}
          loopMode={loopMode}
          onTogglePlayPause={togglePlayPause}
          onPrev={playPrev}
          onNext={playNext}
          onToggleShuffle={toggleShuffle}
          onCycleLoop={cycleLoopMode}
          onSeek={seekTo}
          onOpenTrack={() => {
            setIsOpen(false);
            setIsZenMode(true);
          }}
        />
      </div>

      {/* Bottom Unlock Hint */}
      <div className="relative z-10 flex flex-col items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            setIsOpen(false);
          }}
          className="nocty-tier2-glass min-h-[44px] px-5 py-2.5 rounded-full inline-flex items-center gap-2 text-xs font-semibold text-white active:scale-95 transition-transform cursor-pointer"
        >
          <Fingerprint className="w-4 h-4 text-white/85" />
          <span>Buka Kembali Nocty</span>
        </button>
      </div>
    </div>
  );
};
