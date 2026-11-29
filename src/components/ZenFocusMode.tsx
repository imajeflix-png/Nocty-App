import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Clock,
  Disc3,
  Film,
  Gauge,
  Heart,
  HeartHandshake,
  Image as ImageIcon,
  Link2,
  ListOrdered,
  Loader2,
  MoreHorizontal,
  Pause,
  Play,
  Receipt,
  RefreshCw,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useNetworkMode } from '../context/NetworkModeContext';
import { loadYouTubeIframeApi, usePlayer } from '../context/PlayerContext';
import { formatDuration } from '../utils/audioUtils';
import { triggerHaptic } from '../utils/haptics';
import { AppleEmoji } from './AppleEmoji';
import { CoverArt } from './CoverArt';
import { EqualizerBars } from './EqualizerBars';
import { IosLiquidGlassSwitchTrack } from './IosLiquidGlassSwitch';
import { LyricsLayoutMode, SyncedLyricsList } from './SyncedLyricsList';

type FocusViewMode = 'cover' | 'vinyl' | 'mv';

const FOCUS_VIEW_MODES: Array<{
  id: FocusViewMode;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { id: 'cover', label: 'Sampul', icon: ImageIcon },
  { id: 'vinyl', label: 'Vinyl', icon: Disc3 },
  { id: 'mv', label: 'Official MV', icon: Film },
];

type ControlCenterView = 'grid' | 'sleep' | 'speed';

const SLEEP_PRESETS = [5, 10, 15, 30, 45, 60];
const SPEED_PRESETS = [0.75, 0.9, 1, 1.1, 1.25, 1.5];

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

export const ZenFocusMode: React.FC = () => {
  const { mode: networkMode, isAppInBackground } = useNetworkMode();
  const {
    isZenMode,
    setIsZenMode,
    currentTrack,
    isPlaying,
    isBuffering,
    currentTime,
    duration,
    isShuffled,
    isMoodShuffle,
    isMoodShuffleLoading,
    moodSessionProfile,
    loopMode,
    ambientPalette,
    queueTracks,
    currentMood,
    ambientVideoId,
    ambientVideoCandidates,
    selectAmbientVideoId,
    isResolvingAmbientVideo,
    setIsFocusMvActive,
    isAmbientVideoEnabled,
    toggleAmbientVideo,
    sleepTimerRemaining,
    sleepTimerMode,
    setSleepTimerMinutes,
    setSleepTimerEndOfTrack,
    cancelSleepTimer,
    playbackRate,
    setPlaybackRate,
    preservesPitch,
    togglePreservesPitch,
    playTrack,
    togglePlayPause,
    playNext,
    playPrev,
    seekTo,
    toggleShuffle,
    toggleMoodShuffle,
    cycleLoopMode,
    toggleLike,
    isLiked,
    removeFromQueue,
    clearUpcomingQueue,
    setIsStudioSheetOpen,
    setIsTwinModalOpen,
    setIsSlipModalOpen,
    resolvedTheme,
    isDynamicThemeSync,
    pushToast,
  } = usePlayer();

  const [isRendered, setIsRendered] = useState(isZenMode);
  const [isSheetVisible, setIsSheetVisible] = useState(false);
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [isMvPickerOpen, setIsMvPickerOpen] = useState(false);
  const [isControlCenterOpen, setIsControlCenterOpen] = useState(false);
  const [controlCenterView, setControlCenterView] = useState<ControlCenterView>('grid');
  const [linkCopiedFeedback, setLinkCopiedFeedback] = useState(false);
  const [mvEmbedFailed, setMvEmbedFailed] = useState(false);
  const [focusViewMode, setFocusViewMode] = useState<FocusViewMode>('cover');
  const [lyricsLayoutMode, setLyricsLayoutMode] = useState<LyricsLayoutMode>(() => {
    try {
      const saved = window.localStorage.getItem('nocty_lyrics_layout_v1');
      return saved === 'seamless' ? 'seamless' : 'glass';
    } catch {
      return 'glass';
    }
  });
  const [scrubProgress, setScrubProgress] = useState<number | null>(null);
  const [showcaseDragX, setShowcaseDragX] = useState(0);
  const [isDraggingShowcase, setIsDraggingShowcase] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDraggingDown, setIsDraggingDown] = useState(false);
  const [isClosingAnim, setIsClosingAnim] = useState(false);

  const seekRef = useRef<HTMLDivElement>(null);
  const isScrubbingRef = useRef(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const touchStartYRef = useRef<number | null>(null);
  const canSwipeDismissRef = useRef(false);
  const mvContainerRef = useRef<HTMLDivElement>(null);
  const mvPlayerRef = useRef<any>(null);
  const mvPlayerReadyRef = useRef(false);
  const failedMvIdsRef = useRef<Set<string>>(new Set());
  const lastMvSyncAtRef = useRef<number>(0);
  const sheetCloseTimerRef = useRef<number | null>(null);
  const copyResetTimerRef = useRef<number | null>(null);

  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;
  const ambientVideoCandidatesRef = useRef(ambientVideoCandidates);
  ambientVideoCandidatesRef.current = ambientVideoCandidates;
  const selectAmbientVideoIdRef = useRef(selectAmbientVideoId);
  selectAmbientVideoIdRef.current = selectAmbientVideoId;

  const showcaseTouchRef = useRef<{
    startX: number;
    startY: number;
    axis: 'x' | 'y' | null;
  } | null>(null);

  const playbackRateRef = useRef(playbackRate);
  playbackRateRef.current = playbackRate;
  const prevIsPlayingForMvRef = useRef(isPlaying);

  useEffect(() => {
    setIsFocusMvActive(isZenMode && focusViewMode === 'mv');
  }, [focusViewMode, isZenMode, setIsFocusMvActive]);

  // 60fps iOS Spring open/close lifecycle (keeps sheet mounted while animating)
  useEffect(() => {
    if (sheetCloseTimerRef.current !== null) {
      window.clearTimeout(sheetCloseTimerRef.current);
      sheetCloseTimerRef.current = null;
    }

    if (isZenMode) {
      setIsRendered(true);
      setIsClosingAnim(false);
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setIsSheetVisible(true);
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }

    setIsSheetVisible(false);
    sheetCloseTimerRef.current = window.setTimeout(() => {
      setIsRendered(false);
      setIsClosingAnim(false);
      setDragOffsetY(0);
      sheetCloseTimerRef.current = null;
    }, 400);

    return () => {
      if (sheetCloseTimerRef.current !== null) {
        window.clearTimeout(sheetCloseTimerRef.current);
        sheetCloseTimerRef.current = null;
      }
    };
  }, [isZenMode]);

  useEffect(() => {
    return () => {
      if (copyResetTimerRef.current !== null) {
        window.clearTimeout(copyResetTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    failedMvIdsRef.current.clear();
    setMvEmbedFailed(false);
    setIsMvPickerOpen(false);
    setLinkCopiedFeedback(false);
  }, [currentTrack?.id]);

  useEffect(() => {
    setMvEmbedFailed(false);
  }, [ambientVideoId]);

  useEffect(() => {
    if (!isZenMode) {
      setIsQueueOpen(false);
      setIsMvPickerOpen(false);
      setIsControlCenterOpen(false);
      setControlCenterView('grid');
      setIsDraggingDown(false);
      setShowcaseDragX(0);
      setIsDraggingShowcase(false);
      touchStartYRef.current = null;
      canSwipeDismissRef.current = false;
      showcaseTouchRef.current = null;
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isControlCenterOpen) {
          setIsControlCenterOpen(false);
          setControlCenterView('grid');
        } else if (isMvPickerOpen) {
          setIsMvPickerOpen(false);
        } else if (isQueueOpen) {
          setIsQueueOpen(false);
        } else {
          setIsZenMode(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isControlCenterOpen, isMvPickerOpen, isQueueOpen, isZenMode, setIsZenMode]);

  const wantsMvBackdrop = focusViewMode === 'mv' || isAmbientVideoEnabled;
  const isAmbientVideoShowing =
    isZenMode &&
    wantsMvBackdrop &&
    networkMode === 'normal' &&
    !isAppInBackground &&
    Boolean(ambientVideoId) &&
    currentTrack?.sourceType !== 'local' &&
    !mvEmbedFailed;

  // Mount & sync YouTube IFrame Player API for Official MV background (muted, start-synced, play/pause-synced)
  useEffect(() => {
    const container = mvContainerRef.current;
    if (!isAmbientVideoShowing || !ambientVideoId || !container) {
      mvPlayerReadyRef.current = false;
      if (mvPlayerRef.current) {
        try {
          mvPlayerRef.current.destroy();
        } catch {
          // Ignore destroy failure
        }
        mvPlayerRef.current = null;
      }
      if (container) container.innerHTML = '';
      return;
    }

    let cancelled = false;
    let fallbackTriggered = false;
    let hasConfirmedFrame = false;
    let watchdogTimer: number | null = null;
    mvPlayerReadyRef.current = false;
    container.innerHTML = '';
    const mountEl = document.createElement('div');
    mountEl.className = 'w-full h-full';
    container.appendChild(mountEl);

    const triggerMvFallback = (reason: 'error' | 'timeout') => {
      if (cancelled || fallbackTriggered) return;
      fallbackTriggered = true;
      if (watchdogTimer !== null) {
        window.clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
      failedMvIdsRef.current.add(ambientVideoId);
      const nextCandidate = ambientVideoCandidatesRef.current.find(
        (c) => c.videoId && !failedMvIdsRef.current.has(c.videoId)
      );
      if (nextCandidate?.videoId) {
        selectAmbientVideoIdRef.current(nextCandidate.videoId);
        pushToast(
          reason === 'timeout'
            ? 'Video klip utama lambat memuat, beralih ke sumber MV berikutnya...'
            : 'Video klip utama dibatasi embed, beralih ke sumber MV lain...',
          'info'
        );
      } else {
        setMvEmbedFailed(true);
      }
    };

    const startWatchdog = () => {
      if (watchdogTimer !== null) window.clearTimeout(watchdogTimer);
      watchdogTimer = window.setTimeout(() => {
        if (cancelled || hasConfirmedFrame) return;
        const player = mvPlayerRef.current;
        let activeState = -99;
        let currentSec = 0;
        try {
          activeState = typeof player?.getPlayerState === 'function' ? player.getPlayerState() : -99;
          currentSec = typeof player?.getCurrentTime === 'function' ? player.getCurrentTime() : 0;
        } catch {
          // Ignore YT state probe errors
        }
        const loadedProperly = activeState === 1 || currentSec > 0.1;
        if (loadedProperly) {
          hasConfirmedFrame = true;
          return;
        }
        triggerMvFallback('timeout');
      }, 2500);
    };

    startWatchdog();

    loadYouTubeIframeApi().then(() => {
      if (cancelled || !window.YT?.Player || !container.contains(mountEl)) return;

      const startSec = Math.max(0, Math.floor(currentTimeRef.current));
      const player = new window.YT.Player(mountEl, {
        width: '100%',
        height: '100%',
        videoId: ambientVideoId,
        playerVars: {
          autoplay: 1,
          mute: 1,
          controls: 0,
          playsinline: 1,
          enablejsapi: 1,
          rel: 0,
          modestbranding: 1,
          iv_load_policy: 3,
          disablekb: 1,
          fs: 0,
          loop: 1,
          playlist: ambientVideoId,
          start: startSec,
        },
        events: {
          onReady: (ev) => {
            if (cancelled) return;
            mvPlayerReadyRef.current = true;
            try {
              ev.target.mute();
              ev.target.setPlaybackRate?.(playbackRateRef.current);
              const targetSec = Math.max(0, currentTimeRef.current);
              if (targetSec > 1) {
                ev.target.seekTo(targetSec, true);
              }
              ev.target.playVideo();
            } catch {
              // Ignore YT ready sync error
            }
          },
          onStateChange: (ev) => {
            if (cancelled) return;
            try {
              ev.target.mute();
              if (ev.data === 1) {
                hasConfirmedFrame = true;
                if (watchdogTimer !== null) {
                  window.clearTimeout(watchdogTimer);
                  watchdogTimer = null;
                }
              }
              if (ev.data === 0) {
                // Ended: loop cleanly
                ev.target.seekTo(0, true);
                ev.target.playVideo();
              }
            } catch {
              // Ignore state sync error
            }
          },
          onError: (ev: { data?: number }) => {
            // Code 101 / 150 = embed restricted by rights holder, or any other YouTube error
            const code = ev?.data;
            if (code === 101 || code === 150 || typeof code === 'number' || code === undefined) {
              triggerMvFallback('error');
            }
          },
        },
      });

      mvPlayerRef.current = player;
    });

    return () => {
      cancelled = true;
      mvPlayerReadyRef.current = false;
      if (watchdogTimer !== null) {
        window.clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
      if (mvPlayerRef.current) {
        try {
          mvPlayerRef.current.destroy();
        } catch {
          // Ignore destroy failure
        }
        mvPlayerRef.current = null;
      }
      container.innerHTML = '';
    };
  }, [ambientVideoId, isAmbientVideoShowing, pushToast]);

  // Sync Play/Pause only on explicit audio playback transitions (keep MV auto-playing when tab is opened while paused)
  useEffect(() => {
    const prev = prevIsPlayingForMvRef.current;
    prevIsPlayingForMvRef.current = isPlaying;
    const player = mvPlayerRef.current;
    if (!isAmbientVideoShowing || !mvPlayerReadyRef.current || !player) return;
    if (prev === isPlaying) return;
    try {
      player.mute();
      if (isPlaying) {
        player.playVideo();
      } else {
        player.pauseVideo();
      }
    } catch {
      // Ignore YT control call failure
    }
  }, [isPlaying, isAmbientVideoShowing]);

  // Sync video timestamp when audio jumps/seeks (> 2.5s drift)
  useEffect(() => {
    const player = mvPlayerRef.current;
    if (!isAmbientVideoShowing || !mvPlayerReadyRef.current || !player) return;
    const now = Date.now();
    if (now - lastMvSyncAtRef.current < 1200) return;

    try {
      const mvSec = typeof player.getCurrentTime === 'function' ? player.getCurrentTime() : 0;
      if (Number.isFinite(mvSec) && Math.abs(mvSec - currentTime) > 2.5) {
        lastMvSyncAtRef.current = now;
        player.seekTo(Math.max(0, currentTime), true);
      }
    } catch {
      // Ignore seek sync failure
    }
  }, [currentTime, isAmbientVideoShowing]);

  // Sync MV playbackRate with active audio speed
  useEffect(() => {
    const player = mvPlayerRef.current;
    if (!isAmbientVideoShowing || !mvPlayerReadyRef.current || !player) return;
    try {
      player.setPlaybackRate?.(playbackRate);
    } catch {
      // Ignore MV speed sync failure
    }
  }, [playbackRate, isAmbientVideoShowing]);

  if (!isRendered) return null;

  const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const displayProgress = scrubProgress !== null ? scrubProgress : progress;
  const displayCurrentTime = scrubProgress !== null ? scrubProgress * duration : currentTime;
  const liked = currentTrack ? isLiked(currentTrack.id) : false;
  const { primary, secondary, gradientIntensity } = ambientPalette;
  const accentStyleColor = isDynamicThemeSync ? primary.hex : undefined;
  const activeFocusIndex = Math.max(
    0,
    FOCUS_VIEW_MODES.findIndex((m) => m.id === focusViewMode)
  );
  const isSleepActive = sleepTimerMode !== 'off';

  const selectFocusMode = (nextMode: FocusViewMode) => {
    if (nextMode === focusViewMode) return;
    triggerHaptic(12);
    setFocusViewMode(nextMode);
  };

  const toggleLyricsLayoutMode = () => {
    triggerHaptic(12);
    setLyricsLayoutMode((prev) => {
      const next: LyricsLayoutMode = prev === 'glass' ? 'seamless' : 'glass';
      try {
        window.localStorage.setItem('nocty_lyrics_layout_v1', next);
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const getSeekRatio = (clientX: number) => {
    if (!seekRef.current) return 0;
    const rect = seekRef.current.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };

  const handleCopyTrackLink = async () => {
    if (!currentTrack) return;
    triggerHaptic(12);
    const shareUrl = `${window.location.origin}/?q=${encodeURIComponent(
      `${currentTrack.artist} ${currentTrack.title}`
    )}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const el = document.createElement('textarea');
        el.value = shareUrl;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setLinkCopiedFeedback(true);
      pushToast(`Tautan "${currentTrack.title}" disalin ke papan klip`, 'success');
      if (copyResetTimerRef.current !== null) {
        window.clearTimeout(copyResetTimerRef.current);
      }
      copyResetTimerRef.current = window.setTimeout(() => {
        setLinkCopiedFeedback(false);
      }, 2000);
    } catch {
      pushToast('Gagal menyalin tautan lagu', 'info');
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isQueueOpen || isControlCenterOpen || isMvPickerOpen || isClosingAnim) return;
    if ((e.target as HTMLElement | null)?.closest('[data-focus-showcase="true"]')) {
      canSwipeDismissRef.current = false;
      return;
    }
    const outerTop = scrollContainerRef.current?.scrollTop ?? 0;
    if (outerTop > 2) {
      canSwipeDismissRef.current = false;
      return;
    }

    let node = e.target as HTMLElement | null;
    while (node && node !== e.currentTarget) {
      if (node !== scrollContainerRef.current && node.scrollHeight > node.clientHeight + 4 && node.scrollTop > 2) {
        canSwipeDismissRef.current = false;
        return;
      }
      node = node.parentElement;
    }

    touchStartYRef.current = e.touches[0].clientY;
    canSwipeDismissRef.current = true;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!canSwipeDismissRef.current || touchStartYRef.current === null) return;
    const deltaY = e.touches[0].clientY - touchStartYRef.current;
    if (deltaY > 0) {
      setIsDraggingDown(true);
      setDragOffsetY(deltaY);
    } else if (deltaY < -6) {
      canSwipeDismissRef.current = false;
      touchStartYRef.current = null;
      setIsDraggingDown(false);
      setDragOffsetY(0);
    }
  };

  const handleTouchEnd = () => {
    if (!canSwipeDismissRef.current) {
      touchStartYRef.current = null;
      return;
    }
    canSwipeDismissRef.current = false;
    touchStartYRef.current = null;
    setIsDraggingDown(false);

    if (dragOffsetY > 90) {
      setIsClosingAnim(true);
      setIsZenMode(false);
    } else {
      setDragOffsetY(0);
    }
  };

  const handleShowcaseTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    showcaseTouchRef.current = {
      startX: e.touches[0].clientX,
      startY: e.touches[0].clientY,
      axis: null,
    };
  };

  const handleShowcaseTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const state = showcaseTouchRef.current;
    if (!state || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - state.startX;
    const dy = e.touches[0].clientY - state.startY;

    if (!state.axis) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        state.axis = 'x';
        setIsDraggingShowcase(true);
      } else if (Math.abs(dy) > 10) {
        state.axis = 'y';
      }
    }

    if (state.axis === 'x') {
      e.stopPropagation();
      const clamped = Math.max(-130, Math.min(130, dx * 0.72));
      setShowcaseDragX(clamped);
    }
  };

  const handleShowcaseTouchEnd = () => {
    const state = showcaseTouchRef.current;
    showcaseTouchRef.current = null;
    setIsDraggingShowcase(false);

    if (state?.axis === 'x') {
      const currentIdx = FOCUS_VIEW_MODES.findIndex((m) => m.id === focusViewMode);
      if (showcaseDragX <= -36 && currentIdx < FOCUS_VIEW_MODES.length - 1) {
        selectFocusMode(FOCUS_VIEW_MODES[currentIdx + 1].id);
      } else if (showcaseDragX >= 36 && currentIdx > 0) {
        selectFocusMode(FOCUS_VIEW_MODES[currentIdx - 1].id);
      }
    }
    setShowcaseDragX(0);
  };

  const sheetTransform = isClosingAnim
    ? 'translate3d(0, 100%, 0)'
    : !isSheetVisible
      ? 'translate3d(0, 100%, 0)'
      : dragOffsetY > 0
        ? `translate3d(0, ${dragOffsetY}px, 0)`
        : 'translate3d(0, 0, 0)';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Now Playing"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{
        transform: sheetTransform,
        opacity: isSheetVisible && !isClosingAnim ? 1 : 0,
        willChange: isDraggingDown ? 'transform, opacity' : undefined,
      }}
      className={`fixed inset-0 z-[55] flex flex-col overflow-hidden ${
        !isDraggingDown ? 'ios-spring-transform' : ''
      } ${
        isAmbientVideoShowing
          ? 'bg-[#08080A] on-artwork'
          : 'bg-[#EEF1F6] dark:bg-[#08080A]'
      }`}
    >
      {/* Internal Solid Base + Fullscreen Official Music Video OR Cover Ambient Glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden ${
          isAmbientVideoShowing ? 'bg-[#08080A]' : 'bg-[#F2F4F8] dark:bg-[#08080A]'
        }`}
      >
        {isAmbientVideoShowing && ambientVideoId ? (
          <>
            <div
              ref={mvContainerRef}
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 min-w-full min-h-full w-[177.78vh] h-[56.25vw] scale-[1.24] opacity-90 pointer-events-none [&>iframe]:w-full [&>iframe]:h-full [&>iframe]:border-0"
            />
            <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#08080A]/65 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-[#08080A] via-[#08080A]/85 via-45% to-transparent" />
          </>
        ) : (
          <>
            <div
              className="ambient-aura-layer absolute inset-0 blur-3xl transition-all duration-1000"
              style={{
                opacity:
                  resolvedTheme === 'light'
                    ? Math.min(0.48, gradientIntensity * 0.85)
                    : Math.min(0.62, gradientIntensity),
                background: `
                  radial-gradient(circle at 24% 38%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.95) 0%, transparent 58%),
                  radial-gradient(circle at 76% 68%, rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.9) 0%, transparent 58%)
                `,
              }}
            />
            {focusViewMode === 'vinyl' && resolvedTheme === 'dark' && (
              <div className="absolute inset-x-0 bottom-0 h-[56%] bg-gradient-to-t from-[#08080A] via-[#08080A]/85 via-45% to-transparent" />
            )}
          </>
        )}
      </div>

      {/* Top Swipe Handle Pill */}
      <div className="relative z-10 pt-2.5 pb-1 shrink-0 flex justify-center">
        <div className="w-10 h-1 rounded-full bg-white/30 mx-auto" />
      </div>

      {/* Slim Single-Row Compact Header: Left Minimize, Center Mode Switcher, Right Queue + Control Center */}
      <header className="ios-liquid-glass relative z-10 flex items-center justify-between gap-2 px-3 sm:px-8 py-2.5 border-x-0 border-t-0 rounded-none shrink-0">
        {/* Kiri: Minimize Now Playing */}
        <button
          type="button"
          onClick={() => setIsZenMode(false)}
          aria-label="Tutup Now Playing"
          title="Tarik ke bawah atau ketuk untuk minimize"
          className="w-9 h-9 rounded-full bg-white/12 hover:bg-white/18 border border-white/[0.14] flex items-center justify-center text-white active:scale-95 transition-transform shrink-0"
        >
          <ChevronDown className="w-4 h-4 text-white/95" strokeWidth={2.1} />
        </button>

        {/* Tengah: Mode Switcher Pill (Sampul | Vinyl | Official MV) */}
        <div
          role="tablist"
          aria-label="Mode tampilan pemutar"
          className="ios-liquid-glass relative inline-grid grid-cols-3 p-[3px] rounded-full min-w-0 shrink"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-[3px] left-[3px] w-[calc((100%-6px)/3)] rounded-full bg-white shadow-sm ios-spring-transform"
            style={{
              transform: `translate3d(${activeFocusIndex * 100}%, 0, 0)`,
            }}
          />
          {FOCUS_VIEW_MODES.map((mode) => {
            const Icon = mode.icon;
            const selected = focusViewMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => selectFocusMode(mode.id)}
                className={`relative z-10 inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[10.5px] sm:text-[11px] font-semibold transition-colors duration-200 whitespace-nowrap ${
                  selected ? 'text-[#0B0B0D]' : 'text-white/75 hover:text-white'
                }`}
              >
                <Icon className="hidden min-[430px]:block w-3 h-3 shrink-0" strokeWidth={2} />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>

        {/* Kanan: Antrean + Panel Kontrol (•••) */}
        <div className="flex items-center gap-1.5 flex-nowrap justify-end shrink-0">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(12);
              setIsQueueOpen(true);
            }}
            aria-label="Antrean Pemutaran"
            title="Antrean Pemutaran"
            className="w-9 h-9 sm:w-auto sm:h-9 sm:px-3 rounded-full bg-white/[0.10] hover:bg-white/[0.18] border border-white/[0.15] inline-flex items-center justify-center gap-1.5 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 active:scale-95"
          >
            <ListOrdered className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" strokeWidth={1.9} />
            <span className="hidden sm:inline">Antrean</span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(12);
              setControlCenterView('grid');
              setIsControlCenterOpen(true);
            }}
            aria-label="Panel Kontrol Cepat"
            aria-expanded={isControlCenterOpen}
            aria-haspopup="dialog"
            title="Panel Kontrol (•••)"
            className="w-9 h-9 rounded-full bg-white/[0.10] hover:bg-white/[0.18] border border-white/[0.18] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.28)] flex items-center justify-center text-white active:scale-95 transition-transform shrink-0"
          >
            <MoreHorizontal className="w-4 h-4" strokeWidth={2} />
          </button>
        </div>
      </header>

      {/* Single Scrollable Vertical Layout: Swipeable Showcase -> Title/Artist -> Progress & Controls -> Studio -> Lyrics */}
      <div
        ref={scrollContainerRef}
        className="nocty-scroll-container relative z-10 flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 py-4 sm:py-6"
      >
        <div className="w-full max-w-xl mx-auto flex flex-col items-center gap-5 pb-10">

          {/* 1. 60fps GPU Horizontal Carousel Showcase Stage (Sampul / Vinyl / Official MV) */}
          <div
            data-focus-showcase="true"
            onTouchStart={handleShowcaseTouchStart}
            onTouchMove={handleShowcaseTouchMove}
            onTouchEnd={handleShowcaseTouchEnd}
            onTouchCancel={handleShowcaseTouchEnd}
            className="relative w-full max-w-[340px] sm:max-w-[380px] overflow-hidden shrink-0 touch-pan-y select-none"
          >
            <div
              style={{
                transform: `translate3d(calc(-${activeFocusIndex * 100}% + ${showcaseDragX}px), 0, 0)`,
                willChange: isDraggingShowcase ? 'transform' : undefined,
              }}
              className={`flex items-center ${!isDraggingShowcase ? 'ios-spring-transform' : ''}`}
            >
              {/* Slide 0: Sampul */}
              <div className="w-full shrink-0 flex items-center justify-center py-2">
                <div className="relative">
                  <div
                    aria-hidden="true"
                    className="ambient-aura-layer absolute -inset-5 top-4 rounded-3xl blur-3xl transition-all duration-1000"
                    style={{
                      opacity: Math.min(0.65, gradientIntensity * 1.1),
                      background: `radial-gradient(circle, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.85), rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.6), transparent 72%)`,
                    }}
                  />
                  <CoverArt
                    src={currentTrack?.coverUrl}
                    alt={currentTrack?.title || 'Nocty'}
                    sizeHint={networkMode === 'lite' ? 'sm' : 'lg'}
                    className="relative w-56 h-56 sm:w-64 sm:h-64 lg:w-72 lg:h-72 shadow-[0_24px_60px_rgba(0,0,0,0.65)] ring-1 ring-white/15"
                    roundedClass="rounded-[20px]"
                  />
                </div>
              </div>

              {/* Slide 1: Turntable Vinyl */}
              <div className="w-full shrink-0 flex items-center justify-center py-2">
                <div className="on-artwork relative w-60 h-60 sm:w-72 sm:h-72 lg:w-80 lg:h-80 rounded-[20px] bg-gradient-to-br from-[#1C1D24] via-[#121318] to-[#0B0B0E] border border-white/15 shadow-[0_26px_65px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.18)] p-4 flex items-center justify-center overflow-hidden">
                  {/* Ambient Turntable Subtle Glow */}
                  <div
                    aria-hidden="true"
                    className="ambient-aura-layer pointer-events-none absolute -inset-4 blur-2xl opacity-35"
                    style={{
                      background: `radial-gradient(circle at 35% 35%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.75), transparent 65%)`,
                    }}
                  />

                  {/* Metallic Platter Base */}
                  <div className="relative w-[86%] h-[86%] rounded-full bg-gradient-to-br from-white/10 to-black/70 p-1.5 shadow-[0_14px_34px_rgba(0,0,0,0.85)] ring-1 ring-white/10 flex items-center justify-center">
                    {/* Rotating Vinyl Disc + Center Album Art Label */}
                    <div
                      className={`relative w-full h-full rounded-full flex items-center justify-center shadow-inner animate-disc-spin ${
                        isPlaying ? 'disc-running' : 'disc-paused'
                      }`}
                      style={{
                        background: `
                          radial-gradient(circle, rgba(20,20,24,0) 27%, rgba(255,255,255,0.06) 27.5%, rgba(15,15,18,0.96) 28.5%, rgba(12,12,15,0.98) 42%, rgba(255,255,255,0.05) 42.5%, rgba(14,14,17,0.98) 43.5%, rgba(10,10,13,0.98) 60%, rgba(255,255,255,0.045) 60.5%, rgba(12,12,15,0.98) 61.5%, rgba(10,10,13,0.99) 78%, rgba(255,255,255,0.04) 78.5%, rgba(12,12,14,1) 80%, #09090B 100%),
                          conic-gradient(from 40deg, rgba(255,255,255,0.14) 0deg, transparent 50deg, rgba(255,255,255,0.04) 140deg, transparent 210deg, rgba(255,255,255,0.12) 290deg, transparent 360deg)
                        `,
                      }}
                    >
                      {/* Center Label Ring + Album Cover */}
                      <div className="relative w-[42%] h-[42%] rounded-full p-1 bg-white/15 ring-1 ring-white/25 shadow-lg overflow-hidden">
                        <CoverArt
                          src={currentTrack?.coverUrl}
                          alt={currentTrack?.title || 'Vinyl Nocty'}
                          sizeHint={networkMode === 'lite' ? 'sm' : 'md'}
                          className="w-full h-full rounded-full"
                          roundedClass="rounded-full"
                        />
                      </div>
                    </div>

                    {/* Center Spindle Pin (stationary) */}
                    <div className="pointer-events-none absolute w-3.5 h-3.5 rounded-full bg-gradient-to-b from-zinc-200 to-zinc-500 border border-black/60 shadow-md z-10" />
                  </div>

                  {/* Articulated Turntable Tonearm (Needle pivots onto vinyl when playing) */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-3.5 right-3.5 z-20 w-9 h-9 flex items-center justify-center"
                  >
                    {/* Gimbal Base */}
                    <div className="relative w-8 h-8 rounded-full bg-gradient-to-b from-zinc-600 to-zinc-900 border border-white/20 shadow-lg flex items-center justify-center">
                      <div className="w-4 h-4 rounded-full bg-gradient-to-b from-zinc-300 to-zinc-500 shadow-inner" />

                      {/* Pivoting Arm Assembly */}
                      <div
                        className={`absolute top-1/2 left-1/2 -translate-x-1/2 origin-[50%_0%] transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                          isPlaying ? 'rotate-[25deg]' : 'rotate-[-6deg]'
                        }`}
                      >
                        {/* Counterweight */}
                        <div className="w-3.5 h-4 -mt-5 mx-auto rounded-sm bg-gradient-to-r from-zinc-400 via-zinc-200 to-zinc-500 border border-black/40 shadow" />
                        {/* Tonearm Tube */}
                        <div className="w-1.5 h-28 sm:h-36 lg:h-40 mx-auto rounded-full bg-gradient-to-r from-zinc-400 via-zinc-100 to-zinc-500 shadow-[2px_4px_10px_rgba(0,0,0,0.65)]" />
                        {/* Angled Headshell & Stylus Cartridge */}
                        <div className="w-3 h-6 -mt-1 mx-auto rotate-[16deg] rounded-sm bg-gradient-to-b from-zinc-800 to-black border border-white/20 shadow-md flex flex-col items-center justify-end pb-0.5">
                          <span
                            className={`w-1 h-1 rounded-full ${
                              isPlaying ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]' : 'bg-white/30'
                            }`}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Slide 2: Official MV */}
              <div className="w-full shrink-0 flex items-center justify-center py-2">
                <div className="on-artwork relative w-60 h-60 sm:w-72 sm:h-72 lg:w-80 lg:h-80 rounded-[20px] overflow-hidden flex flex-col items-center justify-center p-5 text-center">
                  {isAmbientVideoShowing ? (
                    <div className="w-full h-full" />
                  ) : (
                    <div className="ios-liquid-glass-dark w-full h-full rounded-[20px] flex flex-col items-center justify-center p-5">
                      {isResolvingAmbientVideo ? (
                        <div className="flex items-center gap-2 text-xs font-medium text-white/85">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2.1} />
                          <span>Mencari Official Music Video...</span>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-xs text-white/75 leading-relaxed max-w-[220px]">
                            {currentTrack?.sourceType === 'local'
                              ? 'File MP3 lokal tidak memiliki video klip YouTube.'
                              : networkMode === 'lite'
                                ? 'Video nonaktif saat Mode Ringan hemat kuota aktif.'
                                : mvEmbedFailed
                                  ? 'Video klip utama diblokir untuk embed. Coba pilih sumber MV lain.'
                                  : 'Official Music Video resmi belum ditemukan untuk lagu ini.'}
                          </p>
                          {ambientVideoCandidates.length > 0 && networkMode === 'normal' && (
                            <button
                              type="button"
                              onClick={() => setIsMvPickerOpen(true)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-[11px] font-semibold text-white transition-colors"
                            >
                              <RefreshCw className="w-3 h-3" strokeWidth={2} />
                              <span>Ganti Sumber MV</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Subtle Swipe Hint */}
          <div className="flex items-center gap-1.5 -mt-2" aria-hidden="true">
            {FOCUS_VIEW_MODES.map((m) => (
              <span
                key={m.id}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  focusViewMode === m.id ? 'w-5 bg-white/90' : 'w-1.5 bg-white/30'
                }`}
              />
            ))}
          </div>

          {/* 2. Track Title, Artist & Like */}
          <div className="w-full max-w-md flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white truncate">
                  {currentTrack ? currentTrack.title : 'Belum Ada Lagu'}
                </h2>
                {currentTrack && isPlaying && (
                  <EqualizerBars active={true} barColor={accentStyleColor} />
                )}
              </div>
              <p className="mt-1 text-sm text-white/65 truncate">
                {currentTrack ? currentTrack.artist : 'Pilih lagu untuk mulai'}
              </p>
              {isMoodShuffle && moodSessionProfile && (
                <p className="mt-1 text-xs text-white/75 flex items-center gap-1.5 truncate">
                  <Sparkles className="w-3 h-3 shrink-0" strokeWidth={2} />
                  <span>
                    Mood Shuffle: {moodSessionProfile.moodProfile} ·{' '}
                    <span className="font-mono-tabular">{moodSessionProfile.tempoBpm} BPM</span>
                  </span>
                </p>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {currentTrack && (
                <button
                  type="button"
                  onClick={() => toggleLike(currentTrack)}
                  aria-label="Sukai lagu"
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                    liked ? 'text-white' : 'text-white/55 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Heart className={`w-5 h-5 ${liked ? 'fill-white' : ''}`} strokeWidth={1.85} />
                </button>
              )}
            </div>
          </div>

          {/* 3. Progress Bar & Main Controls */}
          <div className="w-full max-w-md space-y-4">
            <div>
              <div
                ref={seekRef}
                role="slider"
                aria-label="Posisi pemutaran"
                aria-valuemin={0}
                aria-valuemax={Math.round(duration)}
                aria-valuenow={Math.round(displayCurrentTime)}
                onPointerDown={(e) => {
                  if (duration <= 0) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  isScrubbingRef.current = true;
                  setScrubProgress(getSeekRatio(e.clientX));
                }}
                onPointerMove={(e) => {
                  if (!isScrubbingRef.current || duration <= 0) return;
                  setScrubProgress(getSeekRatio(e.clientX));
                }}
                onPointerUp={(e) => {
                  if (!isScrubbingRef.current) return;
                  isScrubbingRef.current = false;
                  const ratio = getSeekRatio(e.clientX);
                  setScrubProgress(null);
                  if (duration > 0) {
                    triggerHaptic(8);
                    seekTo(ratio * duration);
                  }
                }}
                onPointerCancel={() => {
                  isScrubbingRef.current = false;
                  setScrubProgress(null);
                }}
                className="group py-3 cursor-pointer touch-none select-none"
              >
                <div className="relative h-[5px] rounded-full bg-white/20">
                  <div
                    className="h-full bg-white rounded-full"
                    style={{
                      width: `${displayProgress * 100}%`,
                    }}
                  />
                  <div
                    className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full bg-white shadow-[0_1px_6px_rgba(0,0,0,0.45)] transition-transform duration-150 ${
                      scrubProgress !== null ? 'w-4 h-4 scale-110' : 'w-3.5 h-3.5'
                    }`}
                    style={{
                      left: `${displayProgress * 100}%`,
                    }}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between font-mono-tabular text-xs text-white/65">
                <span>{formatDuration(displayCurrentTime)}</span>
                <span>{formatDuration(duration)}</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 sm:gap-4">
              <button
                type="button"
                onClick={toggleMoodShuffle}
                aria-label="Mood Shuffle (Gemini AI)"
                aria-pressed={isMoodShuffle}
                title="Mood Shuffle — analisis energi & tempo via Gemini"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  isMoodShuffle
                    ? 'bg-white text-[#0B0B0D]'
                    : 'text-white/60 hover:text-white hover:bg-white/10'
                }`}
              >
                {isMoodShuffleLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
                ) : (
                  <Sparkles className="w-4 h-4" strokeWidth={1.85} />
                )}
              </button>

              <button
                type="button"
                onClick={toggleShuffle}
                aria-label="Smart Shuffle"
                title="Smart Shuffle (hindari artis sama & sesuai riwayat)"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  isShuffled ? 'bg-white/18 text-white' : 'text-white/60 hover:text-white hover:bg-white/10'
                }`}
              >
                <Shuffle className="w-4 h-4" strokeWidth={1.85} />
              </button>

              <button
                type="button"
                onClick={playPrev}
                aria-label="Sebelumnya"
                className="w-10 h-10 rounded-full flex items-center justify-center text-white/85 hover:text-white hover:bg-white/10 transition-colors"
              >
                <SkipBack className="w-5 h-5 fill-current" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isPlaying ? 'Jeda' : 'Putar'}
                className="w-14 h-14 rounded-full bg-white text-[#0B0B0D] flex items-center justify-center hover:scale-105 active:scale-95 transition-transform shadow-[0_8px_32px_rgba(255,255,255,0.25)]"
              >
                {isBuffering ? (
                  <Loader2 className="w-6 h-6 animate-spin" strokeWidth={2.2} />
                ) : isPlaying ? (
                  <Pause className="w-6 h-6 fill-[#0B0B0D]" strokeWidth={2} />
                ) : (
                  <Play className="w-6 h-6 fill-[#0B0B0D] ml-0.5" strokeWidth={2} />
                )}
              </button>

              <button
                type="button"
                onClick={playNext}
                aria-label="Berikutnya"
                className="w-10 h-10 rounded-full flex items-center justify-center text-white/85 hover:text-white hover:bg-white/10 transition-colors"
              >
                <SkipForward className="w-5 h-5 fill-current" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                onClick={cycleLoopMode}
                aria-label="Loop"
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  loopMode !== 'off' ? 'bg-white/18 text-white' : 'text-white/60 hover:text-white hover:bg-white/10'
                }`}
              >
                {loopMode === 'one' ? (
                  <Repeat1 className="w-4 h-4" strokeWidth={1.85} />
                ) : (
                  <Repeat className="w-4 h-4" strokeWidth={1.85} />
                )}
              </button>
            </div>
          </div>

          {/* 4. Satu Pintu Akses True iOS Liquid Glass: ✦ Nocty Studio */}
          <div className="w-full max-w-md flex justify-center pt-1">
            <button
              type="button"
              onClick={() => setIsStudioSheetOpen(true)}
              className="ios-liquid-glass inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full text-xs sm:text-sm font-semibold text-white tracking-tight ios-spring-transform active:scale-95 whitespace-nowrap"
            >
              <span aria-hidden="true" className="text-white/90">
                ✦
              </span>
              <span>Nocty Studio</span>
            </button>
          </div>

          {/* 5. Open Synced Lyrics Box Directly Below (Lightweight Card vs Seamless Editorial Mode) */}
          <div
            className={
              lyricsLayoutMode === 'glass'
                ? 'w-full h-[360px] sm:h-[400px] rounded-[20px] bg-white/[0.05] border border-white/[0.12] overflow-hidden flex flex-col transition-all duration-300'
                : 'w-full h-[380px] sm:h-[420px] bg-transparent border-0 shadow-none overflow-hidden flex flex-col transition-all duration-300'
            }
          >
            <SyncedLyricsList
              variant="zen"
              hideActionButtons={true}
              layoutMode={lyricsLayoutMode}
              onToggleLayoutMode={toggleLyricsLayoutMode}
            />
          </div>
        </div>
      </div>

      {/* iOS Control Center Glass Drawer (opened via ••• button) */}
      {isControlCenterOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-sm"
          onClick={() => {
            setIsControlCenterOpen(false);
            setControlCenterView('grid');
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Panel Kontrol Cepat Now Playing"
            onClick={(e) => e.stopPropagation()}
            className="ios-liquid-glass ios-drawer-enter relative w-full sm:max-w-[440px] rounded-t-[30px] sm:rounded-[30px] p-5 pb-7 overflow-hidden"
          >
            {/* Grab Handle on mobile */}
            <div className="sm:hidden w-10 h-1 rounded-full bg-white/30 mx-auto mb-3.5" />

            {/* Header */}
            <div className="relative z-10 flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5 min-w-0">
                {controlCenterView !== 'grid' && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(12);
                      setControlCenterView('grid');
                    }}
                    aria-label="Kembali ke Panel Kontrol"
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/16 flex items-center justify-center text-white transition-colors shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4" strokeWidth={2} />
                  </button>
                )}
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-white truncate">
                    {controlCenterView === 'sleep'
                      ? 'Sleep Timer'
                      : controlCenterView === 'speed'
                        ? 'Kecepatan & Nada'
                        : 'Pusat Kontrol'}
                  </h2>
                  <p className="text-xs text-white/60 truncate">
                    {currentTrack ? `${currentTrack.title} · ${currentTrack.artist}` : 'Nocty Audio'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsControlCenterOpen(false);
                  setControlCenterView('grid');
                }}
                aria-label="Tutup panel kontrol"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center text-white/80 hover:text-white transition-colors shrink-0"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>

            {/* Subview 1: 2x3 Symmetrical Control Center Glass Tile Grid */}
            {controlCenterView === 'grid' && (
              <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 gap-3">
                {/* 1. Mode Video/MV */}
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(12);
                    toggleAmbientVideo();
                    if (!isAmbientVideoEnabled && focusViewMode !== 'mv') {
                      setFocusViewMode('mv');
                    }
                  }}
                  className={`min-h-[104px] p-3.5 rounded-[22px] border flex flex-col justify-between text-left transition-transform active:scale-[0.97] ${
                    isAmbientVideoEnabled
                      ? 'bg-white text-[#0B0B0D] border-white/40 shadow-lg'
                      : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.16] text-white'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      isAmbientVideoEnabled ? 'bg-black/10' : 'bg-white/12'
                    }`}
                  >
                    <Film className="w-4 h-4" strokeWidth={2} />
                  </span>
                  <div className="pt-2">
                    <p className="text-xs font-semibold leading-tight">Mode Video / MV</p>
                    <p
                      className={`text-[11px] mt-0.5 leading-tight ${
                        isAmbientVideoEnabled ? 'opacity-70' : 'text-white/55'
                      }`}
                    >
                      {isAmbientVideoEnabled ? 'Aktif' : 'Nonaktif'}
                    </p>
                  </div>
                </button>

                {/* 2. Sleep Timer */}
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(12);
                    setControlCenterView('sleep');
                  }}
                  className={`min-h-[104px] p-3.5 rounded-[22px] border flex flex-col justify-between text-left transition-transform active:scale-[0.97] ${
                    isSleepActive
                      ? 'bg-white text-[#0B0B0D] border-white/40 shadow-lg'
                      : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.16] text-white'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      isSleepActive ? 'bg-black/10' : 'bg-white/12'
                    }`}
                  >
                    <Clock className="w-4 h-4" strokeWidth={2} />
                  </span>
                  <div className="pt-2">
                    <p className="text-xs font-semibold leading-tight">Sleep Timer</p>
                    <p
                      className={`font-mono-tabular text-[11px] mt-0.5 leading-tight ${
                        isSleepActive ? 'opacity-75 font-semibold' : 'text-white/55'
                      }`}
                    >
                      {sleepTimerMode === 'countdown' && sleepTimerRemaining !== null
                        ? formatSleepCountdown(sleepTimerRemaining)
                        : sleepTimerMode === 'end_of_track'
                          ? 'Akhir lagu'
                          : 'Mati'}
                    </p>
                  </div>
                </button>

                {/* 3. Atur Kecepatan / Nada */}
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(12);
                    setControlCenterView('speed');
                  }}
                  className={`min-h-[104px] p-3.5 rounded-[22px] border flex flex-col justify-between text-left transition-transform active:scale-[0.97] ${
                    playbackRate !== 1 || !preservesPitch
                      ? 'bg-white text-[#0B0B0D] border-white/40 shadow-lg'
                      : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.16] text-white'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      playbackRate !== 1 || !preservesPitch ? 'bg-black/10' : 'bg-white/12'
                    }`}
                  >
                    <Gauge className="w-4 h-4" strokeWidth={2} />
                  </span>
                  <div className="pt-2">
                    <p className="text-xs font-semibold leading-tight">Kecepatan &amp; Nada</p>
                    <p
                      className={`font-mono-tabular text-[11px] mt-0.5 leading-tight ${
                        playbackRate !== 1 || !preservesPitch ? 'opacity-75 font-semibold' : 'text-white/55'
                      }`}
                    >
                      {playbackRate}x · {preservesPitch ? 'Normal' : 'Vinyl'}
                    </p>
                  </div>
                </button>

                {/* 4. Nocty Twin */}
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(12);
                    setIsControlCenterOpen(false);
                    setIsTwinModalOpen(true);
                  }}
                  className="min-h-[104px] p-3.5 rounded-[22px] border bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.16] text-white flex flex-col justify-between text-left transition-transform active:scale-[0.97]"
                >
                  <span className="w-9 h-9 rounded-xl bg-white/12 flex items-center justify-center">
                    <HeartHandshake className="w-4 h-4" strokeWidth={2} />
                  </span>
                  <div className="pt-2">
                    <p className="text-xs font-semibold leading-tight">Nocty Twin</p>
                    <p className="text-[11px] text-white/55 mt-0.5 leading-tight">
                      Dengar bareng
                    </p>
                  </div>
                </button>

                {/* 5. Cetak Slip Nocty */}
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(12);
                    setIsControlCenterOpen(false);
                    setIsSlipModalOpen(true);
                  }}
                  className="min-h-[104px] p-3.5 rounded-[22px] border bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.16] text-white flex flex-col justify-between text-left transition-transform active:scale-[0.97]"
                >
                  <span className="w-9 h-9 rounded-xl bg-white/12 flex items-center justify-center">
                    <Receipt className="w-4 h-4" strokeWidth={2} />
                  </span>
                  <div className="pt-2">
                    <p className="text-xs font-semibold leading-tight">Cetak Slip Nocty</p>
                    <p className="text-[11px] text-white/55 mt-0.5 leading-tight">
                      Struk 9:16
                    </p>
                  </div>
                </button>

                {/* 6. Salin Tautan */}
                <button
                  type="button"
                  onClick={handleCopyTrackLink}
                  className={`min-h-[104px] p-3.5 rounded-[22px] border flex flex-col justify-between text-left transition-transform active:scale-[0.97] ${
                    linkCopiedFeedback
                      ? 'bg-white text-[#0B0B0D] border-white/40 shadow-lg'
                      : 'bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.16] text-white'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                      linkCopiedFeedback ? 'bg-black/10' : 'bg-white/12'
                    }`}
                  >
                    {linkCopiedFeedback ? (
                      <Check className="w-4 h-4" strokeWidth={2.3} />
                    ) : (
                      <Link2 className="w-4 h-4" strokeWidth={2} />
                    )}
                  </span>
                  <div className="pt-2">
                    <p className="text-xs font-semibold leading-tight">Salin Tautan</p>
                    <p
                      className={`text-[11px] mt-0.5 leading-tight ${
                        linkCopiedFeedback ? 'opacity-75 font-semibold' : 'text-white/55'
                      }`}
                    >
                      {linkCopiedFeedback ? 'Tersalin!' : 'Bagikan lagu'}
                    </p>
                  </div>
                </button>

                {currentTrack?.sourceType !== 'local' && networkMode === 'normal' && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(12);
                        setIsControlCenterOpen(false);
                        setIsMvPickerOpen(true);
                      }}
                      className="col-span-2 sm:col-span-3 rounded-[20px] border bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.16] text-white px-4 py-3 flex items-center justify-between gap-3 text-left transition-transform active:scale-[0.98]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                          <RefreshCw className="w-4 h-4" strokeWidth={2} />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold leading-tight">Ganti Sumber MV</p>
                          <p className="text-[11px] text-white/55 truncate mt-0.5">
                            {ambientVideoCandidates.length > 0
                              ? `${ambientVideoCandidates.length} video klip tersedia`
                              : 'Cari ulang sumber video klip resmi'}
                          </p>
                        </div>
                      </div>
                    </button>
                  )}
              </div>
            )}

            {/* Subview 2: Sleep Timer Presets */}
            {controlCenterView === 'sleep' && (
              <div className="relative z-10 space-y-3">
                {isSleepActive && (
                  <div className="rounded-2xl bg-white/[0.09] border border-white/[0.12] px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] text-white/60">Timer berjalan</p>
                      <p className="font-mono-tabular text-base font-bold text-white">
                        {sleepTimerMode === 'countdown' && sleepTimerRemaining !== null
                          ? formatSleepCountdown(sleepTimerRemaining)
                          : 'Akhir lagu ini'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(12);
                        cancelSleepTimer();
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold text-white transition-colors"
                    >
                      Matikan
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2.5">
                  {SLEEP_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => {
                        triggerHaptic(12);
                        setSleepTimerMinutes(mins);
                        setControlCenterView('grid');
                      }}
                      className="py-3 px-2 rounded-2xl bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.14] text-xs font-semibold text-white active:scale-[0.97] transition-transform"
                    >
                      <span className="font-mono-tabular">{mins}</span> menit
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(12);
                    setSleepTimerEndOfTrack();
                    setControlCenterView('grid');
                  }}
                  className={`w-full py-3 px-4 rounded-2xl flex items-center justify-between text-xs font-semibold transition-colors ${
                    sleepTimerMode === 'end_of_track'
                      ? 'bg-white text-[#0B0B0D]'
                      : 'bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] text-white'
                  }`}
                >
                  <span>Berhenti di akhir lagu ini</span>
                  {sleepTimerMode === 'end_of_track' && <Check className="w-4 h-4" strokeWidth={2.4} />}
                </button>
              </div>
            )}

            {/* Subview 3: Speed & Pitch Adjustment */}
            {controlCenterView === 'speed' && (
              <div className="relative z-10 space-y-3.5">
                <div className="grid grid-cols-3 gap-2.5">
                  {SPEED_PRESETS.map((rate) => {
                    const active = Math.abs(playbackRate - rate) < 0.01;
                    return (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => {
                          triggerHaptic(12);
                          setPlaybackRate(rate);
                        }}
                        className={`py-3 px-2 rounded-2xl border text-xs font-semibold font-mono-tabular active:scale-[0.97] transition-transform ${
                          active
                            ? 'bg-white text-[#0B0B0D] border-white/40 shadow-md'
                            : 'bg-white/[0.08] hover:bg-white/[0.15] border-white/[0.14] text-white'
                        }`}
                      >
                        {rate === 1 ? '1.0x Normal' : `${rate}x`}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(12);
                    togglePreservesPitch();
                  }}
                  className="w-full rounded-2xl bg-white/[0.08] hover:bg-white/[0.13] border border-white/[0.14] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-white">Kunci Nada (Pitch Lock)</p>
                    <p className="text-[11px] text-white/60 mt-0.5 leading-snug">
                      {preservesPitch
                        ? 'Aktif — nada tetap sama saat kecepatan diubah'
                        : 'Mati — nada turun/naik ala piringan hitam (MP3/Stream)'}
                    </p>
                  </div>
                  <IosLiquidGlassSwitchTrack checked={preservesPitch} size="compact" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Queue Overlay (opened via Antrean button) */}
      {isQueueOpen && (
        <div
          className="fixed inset-0 z-30 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65 backdrop-blur-sm"
          onClick={() => setIsQueueOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Antrean Pemutaran"
            onClick={(e) => e.stopPropagation()}
            className="ios-liquid-glass ios-drawer-enter relative w-full sm:max-w-lg h-[78vh] sm:h-[74vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col"
          >
            <div className="flex flex-col gap-2 px-5 py-3.5 border-b border-white/[0.08] shrink-0">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <h2 className="font-display text-base font-semibold text-white">
                    Antrean Pemutaran
                  </h2>
                  <span className="font-mono-tabular text-xs text-white/50">
                    {queueTracks.length} lagu
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {queueTracks.length > 0 && (
                    <button
                      type="button"
                      onClick={clearUpcomingQueue}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/16 border border-white/[0.08] text-xs font-medium text-white/85 hover:text-white transition-colors whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.85} />
                      <span>Clear Queue</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsQueueOpen(false)}
                    aria-label="Tutup antrean"
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/16 flex items-center justify-center text-white/75 hover:text-white transition-colors shrink-0"
                  >
                    <X className="w-4 h-4" strokeWidth={1.9} />
                  </button>
                </div>
              </div>

              {currentMood && (
                <div className="flex items-center">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/[0.10] text-[11px] font-medium text-white/90">
                    <AppleEmoji unified={currentMood.emojiUnified} size={13} />
                    <span>{currentMood.badgeText}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="nocty-scroll-container flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-1">
              {queueTracks.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12">
                  <ListOrdered className="w-8 h-8 text-white/25 mb-3" strokeWidth={1.6} />
                  <p className="text-sm font-medium text-white/65">Antrean kosong</p>
                  <p className="text-xs text-white/40 mt-1">
                    Pilih lagu dari Home atau Explore untuk mulai memutar.
                  </p>
                </div>
              ) : (
                queueTracks.map((track, idx) => {
                  const active = currentTrack?.id === track.id;
                  return (
                    <div
                      key={`${track.id}-${idx}`}
                      className={`group flex items-center gap-3 p-2.5 rounded-xl transition-colors ${
                        active ? 'bg-white/12' : 'hover:bg-white/[0.06]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => playTrack(track)}
                        className="flex items-center gap-3 flex-1 min-w-0 text-left"
                      >
                        <span className="w-5 text-center font-mono-tabular text-xs text-white/40 shrink-0">
                          {active && isPlaying ? (
                            <EqualizerBars active={true} className="h-3 mx-auto" />
                          ) : (
                            idx + 1
                          )}
                        </span>

                        <CoverArt
                          src={track.coverUrl}
                          alt={track.title}
                          className="w-11 h-11 shrink-0"
                          roundedClass="rounded-lg"
                        />

                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-sm truncate ${
                              active ? 'text-white font-semibold' : 'text-white/90 font-medium'
                            }`}
                          >
                            {track.title}
                          </p>
                          <p className="text-xs text-white/55 truncate mt-0.5">{track.artist}</p>
                        </div>
                      </button>

                      <span className="font-mono-tabular text-xs text-white/45 shrink-0 hidden sm:inline">
                        {formatDuration(track.duration)}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFromQueue(idx);
                        }}
                        aria-label={`Hapus ${track.title} dari antrean`}
                        title="Hapus dari antrean"
                        className="w-8 h-8 rounded-full flex items-center justify-center text-white/45 hover:text-white hover:bg-white/12 transition-colors shrink-0"
                      >
                        <X className="w-4 h-4" strokeWidth={1.9} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* MV Source Picker Overlay (opened via 'Ganti Sumber MV') */}
      {isMvPickerOpen && (
        <div
          className="fixed inset-0 z-30 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65 backdrop-blur-sm"
          onClick={() => setIsMvPickerOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Pilih Sumber Official MV"
            onClick={(e) => e.stopPropagation()}
            className="ios-liquid-glass ios-drawer-enter relative w-full sm:max-w-md max-h-[72vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col"
          >
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/[0.08] shrink-0">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Ganti Sumber MV
                </h2>
                <p className="text-[11px] text-zinc-400">
                  Pilih video klip alternatif jika video utama diblokir embed
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsMvPickerOpen(false)}
                aria-label="Tutup pilihan sumber MV"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/16 flex items-center justify-center text-white/75 hover:text-white transition-colors shrink-0"
              >
                <X className="w-4 h-4" strokeWidth={1.9} />
              </button>
            </div>

            <div className="nocty-scroll-container flex-1 min-h-0 overflow-y-auto p-3 space-y-1.5">
              {isResolvingAmbientVideo ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-zinc-400">
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
                  <span>Memuat daftar kandidat Official MV...</span>
                </div>
              ) : ambientVideoCandidates.length === 0 ? (
                <div className="py-10 text-center px-4">
                  <p className="text-sm text-zinc-300">Belum ada kandidat video klip yang lolos filter.</p>
                  <p className="text-xs text-zinc-500 mt-1">
                    Audio/Static/Lyrics/Topic otomatis disaring agar hanya video klip bergerak yang tampil.
                  </p>
                </div>
              ) : (
                ambientVideoCandidates.map((cand) => {
                  const selected = cand.videoId === ambientVideoId;
                  return (
                    <button
                      key={cand.videoId || cand.id}
                      type="button"
                      onClick={() => {
                        if (!cand.videoId) return;
                        triggerHaptic(12);
                        failedMvIdsRef.current.delete(cand.videoId);
                        setMvEmbedFailed(false);
                        selectAmbientVideoId(cand.videoId);
                        setIsMvPickerOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 p-2.5 rounded-2xl text-left transition-colors ${
                        selected
                          ? 'bg-white/12 border border-white/20'
                          : 'hover:bg-white/[0.06] border border-transparent'
                      }`}
                    >
                      <CoverArt
                        src={cand.coverUrl}
                        alt={cand.rawTitle || cand.title}
                        className="w-16 h-10 shrink-0"
                        roundedClass="rounded-lg"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-white line-clamp-1">
                          {cand.rawTitle || cand.title}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                          {cand.channelName || cand.artist} ·{' '}
                          <span className="font-mono-tabular">{formatDuration(cand.duration)}</span>
                        </p>
                      </div>
                      {selected && (
                        <span className="w-6 h-6 rounded-full bg-white text-[#0B0B0D] flex items-center justify-center shrink-0">
                          <Check className="w-3.5 h-3.5" strokeWidth={2.4} />
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
