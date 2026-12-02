import React, { useEffect, useState } from 'react';
import {
  Disc3,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { Glass, type GlassOptics } from '../lib/liquid-glass';
import type { LoopMode, Track } from '../types/music';
import { formatDuration } from '../utils/audioUtils';
import { triggerHaptic } from '../utils/haptics';
import { CoverArt } from './CoverArt';

/**
 * Tier 1 Optics Presets for Nocty Stage 2.5 Optical Liquid Glass
 */
export const PROFILE_VELVET_OPTICS: Partial<GlassOptics> = {
  frost: 14,
  bend: 0.5,
  curvature: 0.35,
  strength: 0.055,
  sheen: 0.35,
  dispersion: 0.28,
  saturate: 1.2,
  brightness: 0,
};

export const CLEAR_GLOSSY_OPTICS: Partial<GlassOptics> = {
  frost: 3,
  dispersion: 0.38,
  sheen: 0.45,
  strength: 0.065,
  bend: 0.52,
  curvature: 0.35,
  saturate: 1.25,
  brightness: 0,
};

export const NAV_CAPSULE_OPTICS: Partial<GlassOptics> = {
  frost: 6,
  dispersion: 0.26,
  sheen: 0.34,
  strength: 0.045,
  bend: 0.45,
  curvature: 0.3,
  saturate: 1.18,
  brightness: 0,
};

/**
 * Adaptive Luminance Dimming hook:
 * Samples image brightness via a tiny offscreen canvas so Frosted Velvet glass
 * automatically adds a soft dark veil (`rgba(0,0,0,0.32)`) over bright backgrounds.
 */
export function useAdaptiveImageLuminance(imageUrl?: string | null): boolean {
  const [isBright, setIsBright] = useState(false);

  useEffect(() => {
    const src = (imageUrl || '').trim();
    if (!src || typeof document === 'undefined') {
      setIsBright(false);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';

    img.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 16, 16);
        const { data } = ctx.getImageData(0, 0, 16, 16);
        let sum = 0;
        const pixels = data.length / 4;
        for (let i = 0; i < data.length; i += 4) {
          sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        }
        const avg = pixels > 0 ? sum / pixels : 0;
        if (!cancelled) {
          setIsBright(avg > 152);
        }
      } catch {
        if (!cancelled) setIsBright(false);
      }
    };

    img.onerror = () => {
      if (!cancelled) setIsBright(false);
    };

    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  return isBright;
}

export interface ClearGlossyMediaCardProps {
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  isShuffled?: boolean;
  loopMode?: LoopMode;
  onTogglePlayPause: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onToggleShuffle?: () => void;
  onCycleLoop?: () => void;
  onSeek?: (seconds: number) => void;
  onOpenTrack?: () => void;
  subtitleBadge?: string;
  className?: string;
}

/**
 * Clear Glossy Glass Media Card:
 * Strict layout matching iOS Clear Liquid Glass specs:
 * - Left: full-height rounded-square album art with thin margin
 * - Right-top: bold track title & artist
 * - Right-middle: solid white progress scrubber with clean thumb & elapsed / remaining
 * - Right-bottom: 5 pure-white icon controls (Shuffle, Prev, Play/Pause, Next, Repeat)
 *   with NO heavy circular button backgrounds
 */
export const ClearGlossyMediaCard: React.FC<ClearGlossyMediaCardProps> = ({
  track,
  isPlaying,
  currentTime,
  duration,
  isShuffled = false,
  loopMode = 'off',
  onTogglePlayPause,
  onPrev,
  onNext,
  onToggleShuffle,
  onCycleLoop,
  onSeek,
  onOpenTrack,
  subtitleBadge,
  className = '',
}) => {
  const safeDuration =
    duration > 0 ? duration : track?.duration && track.duration > 0 ? track.duration : 0;
  const clampedTime =
    safeDuration > 0 ? Math.min(safeDuration, Math.max(0, currentTime)) : Math.max(0, currentTime);
  const progressPct = safeDuration > 0 ? Math.min(100, Math.max(0, (clampedTime / safeDuration) * 100)) : 0;
  const remainingSec = safeDuration > 0 ? Math.max(0, safeDuration - clampedTime) : 0;

  return (
    <Glass
      optics={CLEAR_GLOSSY_OPTICS}
      radius={28}
      style={{
        display: 'block',
        width: '100%',
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
      }}
      className={`on-artwork rounded-[28px] p-2.5 sm:p-3 shadow-[0_22px_52px_rgba(0,0,0,0.48)] ${className}`}
    >
      <div className="flex items-stretch gap-3 sm:gap-3.5">
        {/* Left: Full-Height Rounded-Square Album Artwork */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic(8);
            onOpenTrack?.();
          }}
          aria-label={track ? `Buka detail ${track.title}` : 'Sampul lagu'}
          className="relative w-[96px] sm:w-[110px] aspect-square shrink-0 rounded-[20px] overflow-hidden bg-white/10 shadow-[0_10px_24px_rgba(0,0,0,0.38)] self-stretch active:scale-[0.97] transition-transform cursor-pointer"
        >
          {track?.coverUrl ? (
            <CoverArt
              src={track.coverUrl}
              alt={track.title}
              sizeHint="sm"
              className="w-full h-full"
              roundedClass="rounded-[20px]"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-white/15 to-white/5">
              <Disc3 className="w-8 h-8 text-white/70" />
            </div>
          )}
        </button>

        {/* Right: Title/Artist -> White Scrubber -> 5 Pure-White Controls */}
        <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5 pr-1">
          {/* Right-Top: Bold Track Title & Artist */}
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-[15px] sm:text-base font-bold text-white leading-tight truncate">
                {track?.title || 'Belum ada lagu aktif'}
              </p>
              {subtitleBadge && (
                <span className="nocty-tier2-glass px-2 py-0.5 rounded-full text-[9.5px] font-semibold uppercase tracking-wider text-white/90 shrink-0">
                  {subtitleBadge}
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-white/70 truncate mt-0.5">
              {track?.artist || 'Putar lagu dari Beranda'}
            </p>
          </div>

          {/* Right-Middle: Solid White Progress Scrubber & Timestamps */}
          <div className="space-y-1 my-1.5">
            <div className="relative h-4 flex items-center">
              <div className="w-full h-[3.5px] rounded-full bg-white/25 overflow-hidden">
                <div
                  className="h-full rounded-full bg-white transition-[width] duration-150 ease-linear"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-white shadow-[0_1px_6px_rgba(0,0,0,0.45)]"
                style={{ left: `${progressPct}%` }}
              />
              {onSeek && safeDuration > 0 && (
                <input
                  type="range"
                  min={0}
                  max={safeDuration}
                  step={0.5}
                  value={clampedTime}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  aria-label="Geser durasi lagu"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              )}
            </div>

            <div className="flex items-center justify-between font-mono-tabular text-[10px] font-medium text-white/70 leading-none">
              <span>{formatDuration(clampedTime)}</span>
              <span>{safeDuration > 0 ? `-${formatDuration(remainingSec)}` : '0:00'}</span>
            </div>
          </div>

          {/* Right-Bottom: 5 Pure-White Icon Controls (No Circular Backgrounds) */}
          <div className="flex items-center justify-between gap-1 text-white">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onToggleShuffle?.();
              }}
              aria-label="Acak antrean"
              className={`min-w-[32px] min-h-[34px] flex items-center justify-center active:scale-90 transition-transform cursor-pointer ${
                isShuffled ? 'text-white opacity-100' : 'text-white/60 hover:text-white'
              }`}
            >
              <Shuffle className="w-[15px] h-[15px]" strokeWidth={isShuffled ? 2.4 : 1.9} />
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onPrev?.();
              }}
              aria-label="Lagu sebelumnya"
              className="min-w-[34px] min-h-[34px] flex items-center justify-center text-white active:scale-90 transition-transform cursor-pointer"
            >
              <SkipBack className="w-[18px] h-[18px] fill-white" strokeWidth={1.8} />
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(12);
                onTogglePlayPause();
              }}
              aria-label={isPlaying ? 'Jeda lagu' : 'Putar lagu'}
              className="min-w-[38px] min-h-[36px] flex items-center justify-center text-white active:scale-90 transition-transform cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="w-[22px] h-[22px] fill-white" strokeWidth={1.8} />
              ) : (
                <Play className="w-[22px] h-[22px] fill-white ml-0.5" strokeWidth={1.8} />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                onNext?.();
              }}
              aria-label="Lagu berikutnya"
              className="min-w-[34px] min-h-[34px] flex items-center justify-center text-white active:scale-90 transition-transform cursor-pointer"
            >
              <SkipForward className="w-[18px] h-[18px] fill-white" strokeWidth={1.8} />
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                onCycleLoop?.();
              }}
              aria-label="Mode ulangi"
              className={`min-w-[32px] min-h-[34px] flex items-center justify-center active:scale-90 transition-transform cursor-pointer ${
                loopMode !== 'off' ? 'text-white opacity-100' : 'text-white/60 hover:text-white'
              }`}
            >
              {loopMode === 'one' ? (
                <Repeat1 className="w-[15px] h-[15px]" strokeWidth={2.4} />
              ) : (
                <Repeat className="w-[15px] h-[15px]" strokeWidth={loopMode === 'all' ? 2.4 : 1.9} />
              )}
            </button>
          </div>
        </div>
      </div>
    </Glass>
  );
};
