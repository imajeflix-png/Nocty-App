import React, { useEffect, useState } from 'react';
import { Play, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useModalTransition } from '../hooks/useModalTransition';
import { formatDuration } from '../utils/audioUtils';
import {
  WHISPER_BADGE_EMOJI,
  WhisperPayload,
  decodeWhisperPayload,
  whisperToTrack,
} from '../utils/whisperUtils';
import { safeStringArray } from '../utils/safeArray';
import { AppleEmoji } from './AppleEmoji';
import { CoverArt } from './CoverArt';

export const WhisperReceiverModal: React.FC = () => {
  const { playTrackAtTime, setIsZenMode, ambientPalette } = usePlayer();
  const [whisper, setWhisper] = useState<WhisperPayload | null>(null);
  const [renderedWhisper, setRenderedWhisper] = useState<WhisperPayload | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('whisper');
    if (!token) return;

    const decoded = decodeWhisperPayload(token);
    if (decoded) {
      setWhisper(decoded);
      setRenderedWhisper(decoded);
    }
  }, []);

  const { shouldRender, backdropClass, panelClass } = useModalTransition(Boolean(whisper));
  const activeWhisper = whisper || renderedWhisper;

  if (!shouldRender || !activeWhisper) return null;

  const { primary, secondary } = ambientPalette;

  const clearWhisperUrlParam = () => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('whisper')) {
      url.searchParams.delete('whisper');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  };

  const handleDismiss = () => {
    clearWhisperUrlParam();
    setWhisper(null);
  };

  const handlePlayMoment = () => {
    const track = whisperToTrack(activeWhisper);
    playTrackAtTime(track, activeWhisper.startTime);
    setIsZenMode(true);
    clearWhisperUrlParam();
    setWhisper(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Nocty Whisper diterima"
      className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4"
    >
      <div
        className={`fixed inset-0 bg-black/65 backdrop-blur-md ${backdropClass}`}
        onClick={handleDismiss}
        aria-hidden="true"
      />

      <div
        className={`relative z-10 w-full max-w-md max-h-[80dvh] flex flex-col rounded-[24px] bg-[#141417] border border-white/[0.14] shadow-[0_24px_64px_rgba(0,0,0,0.75)] overflow-hidden ${panelClass}`}
      >
        {/* Soft Cover Ambient Mesh */}
        <div
          aria-hidden="true"
          className="ambient-aura-layer pointer-events-none absolute -top-24 inset-x-0 h-60 blur-3xl opacity-30"
          style={{
            background: `
              radial-gradient(circle at 25% 25%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.95) 0%, transparent 65%),
              radial-gradient(circle at 80% 70%, rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.85) 0%, transparent 65%)
            `,
          }}
        />

        <div className="nocty-scroll-container relative z-10 flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-5">
          {/* Header Row */}
          <div className="flex items-center justify-between gap-2.5">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 border border-white/[0.10] text-xs font-medium text-white">
              <AppleEmoji unified="2728" size={14} />
              <span>Nocty Whisper</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.12] border border-white/[0.12] text-xs font-medium text-white">
                <AppleEmoji unified={WHISPER_BADGE_EMOJI[activeWhisper.badge]} size={14} />
                <span>{activeWhisper.badge}</span>
              </span>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Tutup Whisper"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center text-white/75 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" strokeWidth={1.9} />
              </button>
            </div>
          </div>

          {/* Sender Info */}
          <div>
            <p className="text-[11px] uppercase tracking-wider text-white/45 font-medium">
              Titipan Pesan Dari
            </p>
            <p className="mt-0.5 font-display text-base sm:text-lg font-bold text-white">
              {activeWhisper.senderName}
            </p>
          </div>

          {/* Highlighted Lyric Snippet */}
          <div className="rounded-2xl bg-white/[0.06] border border-white/[0.10] p-3.5 sm:p-4 space-y-2">
            {safeStringArray(activeWhisper.lines).length > 0 ? (
              safeStringArray(activeWhisper.lines).map((line, idx) => (
                <p
                  key={idx}
                  className="font-display text-[15px] sm:text-lg font-bold leading-snug text-white"
                >
                  &ldquo;{line}&rdquo;
                </p>
              ))
            ) : (
              <p className="font-display text-[15px] sm:text-base font-bold text-white">
                &ldquo;{activeWhisper.track.title}&rdquo;
              </p>
            )}

            {activeWhisper.message && (
              <p className="pt-2 border-t border-white/[0.08] text-xs sm:text-sm text-white/80 italic leading-relaxed">
                {activeWhisper.message}
              </p>
            )}
          </div>

          {/* Track Summary */}
          <div className="flex items-center gap-3 p-2.5 sm:p-3 rounded-2xl bg-black/30 border border-white/[0.08]">
            <CoverArt
              src={activeWhisper.track.coverUrl}
              alt={activeWhisper.track.title}
              className="w-11 h-11 sm:w-12 sm:h-12 shrink-0"
              roundedClass="rounded-xl"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-white truncate">{activeWhisper.track.title}</p>
              <p className="text-xs text-white/60 truncate mt-0.5">{activeWhisper.track.artist}</p>
            </div>
            {activeWhisper.startTime > 0 && (
              <span className="font-mono-tabular text-[11px] px-2.5 py-1 rounded-full bg-white/10 text-white/80 shrink-0">
                {formatDuration(activeWhisper.startTime)}
              </span>
            )}
          </div>

          {/* Primary Action */}
          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handlePlayMoment}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-3 rounded-full bg-white text-[#0B0B0D] hover:bg-white/90 text-[13.5px] sm:text-sm font-semibold transition-all shadow-[0_8px_28px_rgba(255,255,255,0.22)]"
            >
              <Play className="w-4 h-4 fill-[#0B0B0D]" strokeWidth={2} />
              <span>Putar Momen Ini</span>
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="px-4 py-2.5 sm:py-3 rounded-full bg-white/10 hover:bg-white/15 text-xs font-medium text-white/80 transition-colors"
            >
              Nanti
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
