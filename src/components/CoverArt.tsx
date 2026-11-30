import React, { useEffect, useState } from 'react';
import { Disc3 } from 'lucide-react';
import { DEFAULT_COVER_URL } from '../data/moods';
import { useNetworkMode } from '../context/NetworkModeContext';
import {
  getCachedImageSrc,
  preloadAndCacheImage,
  registerExternalImageEntry,
} from '../services/imageLoaderService';
import { resizeCoverUrlForMode } from '../utils/networkTelemetry';

interface CoverArtProps {
  src?: string;
  alt: string;
  className?: string;
  spinning?: boolean;
  isPlaying?: boolean;
  roundedClass?: string;
  sizeHint?: 'xs' | 'sm' | 'md' | 'lg';
}

export const CoverArt: React.FC<CoverArtProps> = ({
  src,
  alt,
  className = 'w-12 h-12',
  spinning = false,
  isPlaying = false,
  roundedClass = 'rounded-xl',
  sizeHint = 'sm',
}) => {
  const { mode } = useNetworkMode();
  const [hasError, setHasError] = useState(false);

  const rawSrc = !hasError && src ? src : DEFAULT_COVER_URL;
  const effectiveSrc = resizeCoverUrlForMode(rawSrc, mode, sizeHint);
  const [resolvedSrc, setResolvedSrc] = useState<string>(
    () => getCachedImageSrc(effectiveSrc) || effectiveSrc
  );

  useEffect(() => {
    setHasError(false);
  }, [src]);

  useEffect(() => {
    const cached = getCachedImageSrc(effectiveSrc);
    if (cached) {
      setResolvedSrc(cached);
      return;
    }
    setResolvedSrc(effectiveSrc);

    // Only burst-preload via fetch for active fullscreen artwork ('lg'); cards rely on native lazy loading
    if (sizeHint !== 'lg') return;

    let active = true;
    if (
      effectiveSrc &&
      !effectiveSrc.startsWith('data:') &&
      !effectiveSrc.startsWith('blob:')
    ) {
      preloadAndCacheImage(effectiveSrc)
        .then((nextUrl) => {
          if (active && nextUrl) {
            setResolvedSrc(nextUrl);
          }
        })
        .catch(() => {
          // Keep direct URL on error
        });
    }
    return () => {
      active = false;
    };
  }, [effectiveSrc, sizeHint]);

  const isYtLetterboxedThumb =
    effectiveSrc.includes('i.ytimg.com/vi/') && effectiveSrc.includes('hqdefault');
  const shouldSpin = spinning && mode === 'normal';

  return (
    <div
      className={`relative aspect-square overflow-hidden bg-[#141418] shrink-0 select-none ${
        spinning ? 'rounded-full' : roundedClass
      } ${className}`}
    >
      {hasError && rawSrc === DEFAULT_COVER_URL ? (
        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-white/[0.08] via-white/[0.04] to-transparent">
          <Disc3 className="w-1/2 h-1/2 text-white/45" strokeWidth={1.5} />
        </div>
      ) : (
        <img
          src={resolvedSrc}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => registerExternalImageEntry(effectiveSrc)}
          onError={() => {
            if (resolvedSrc !== effectiveSrc) {
              setResolvedSrc(effectiveSrc);
              return;
            }
            setHasError(true);
          }}
          className={`w-full h-full aspect-square object-cover ${
            isYtLetterboxedThumb ? 'scale-[1.36]' : ''
          } ${
            shouldSpin ? `animate-disc-spin ${isPlaying ? 'disc-running' : 'disc-paused'}` : ''
          }`}
        />
      )}
      {spinning && (
        <div
          aria-hidden="true"
          className="absolute inset-0 m-auto w-2.5 h-2.5 rounded-full bg-[#050507] ring-1 ring-white/25 pointer-events-none"
        />
      )}
    </div>
  );
};
