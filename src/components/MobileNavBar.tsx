import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Compass,
  Disc3,
  Headphones,
  Home,
  Settings,
  Share2,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useSettings } from '../context/SettingsContext';
import { useTwin } from '../context/TwinContext';
import {
  Glass,
  GlassDiv,
  animateGlassValue,
  deriveGlass,
  glassEase,
  glassValue,
  useLensWobble,
} from '../lib/liquid-glass';
import { TwinPresenceStatus } from '../types/twin';
import { triggerHaptic } from '../utils/haptics';
import { CoverArt } from './CoverArt';
import { NAV_CAPSULE_OPTICS } from './NoctyGlass';

const SPRING_TRANSITION = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.85,
};

const PRESENCE_OPTIONS: Array<{
  id: TwinPresenceStatus;
  label: string;
  dotClass: string;
}> = [
  { id: 'listening', label: 'Mendengarkan', dotClass: 'bg-emerald-400' },
  { id: 'chill', label: 'Santai', dotClass: 'bg-sky-400' },
  { id: 'dnd', label: 'Jangan Ganggu', dotClass: 'bg-rose-400' },
  { id: 'hidden', label: 'Tersembunyi', dotClass: 'bg-zinc-400' },
];

export const MobileNavBar: React.FC = () => {
  const {
    activeView,
    setActiveView,
    goBackView,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    setIsZenMode,
    isMobileSearchFocused,
    isMobileKeyboardOpen,
    hasOpenModal,
    resolvedTheme,
    pushToast,
  } = usePlayer();
  const { userProfile } = useSettings();
  const { room, myPresenceStatus, setMyPresenceStatus } = useTwin();

  const [isPresencePopoverOpen, setIsPresencePopoverOpen] = useState(false);

  const navBoxRef = useRef<HTMLDivElement | null>(null);
  const [navWidth, setNavWidth] = useState(0);

  // Squash-and-stretch lens wobble physics for active tab transitions
  const tabX = useMemo(() => glassValue(0), []);
  const tabStretch = useMemo(() => glassValue(0), []);
  const holdRef = useRef(0);
  const kickRef = useRef<() => void>(() => {});
  useLensWobble(tabX, tabStretch, holdRef, kickRef);

  const pillScaleX = useMemo(
    () => deriveGlass([tabStretch], () => 1 + tabStretch.get() * 0.42),
    [tabStretch]
  );
  const pillScaleY = useMemo(
    () => deriveGlass([tabStretch], () => 1 - tabStretch.get() * 0.16),
    [tabStretch]
  );

  useEffect(() => {
    setIsPresencePopoverOpen(false);
  }, [activeView, room?.code]);

  useEffect(() => {
    const el = navBoxRef.current;
    if (!el) return;
    const updateWidth = () => setNavWidth(el.clientWidth);
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isTwinRoomContextual = activeView === 'twin' && Boolean(room);
  const isProfileContextual = activeView === 'profile';
  const isContextualMode = isProfileContextual || isTwinRoomContextual;

  const hideDock =
    isMobileSearchFocused ||
    isMobileKeyboardOpen ||
    activeView === 'settings' ||
    activeView === 'performance' ||
    activeView === 'recap' ||
    hasOpenModal;

  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const ringRadius = 21;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - progressRatio);

  const primaryTabs = useMemo(
    () => [
      {
        id: 'home' as const,
        label: 'Beranda',
        active: activeView === 'home',
        icon: Home,
        onClick: () => {
          triggerHaptic(12);
          setActiveView('home');
        },
      },
      {
        id: 'explore' as const,
        label: 'Eksplorasi',
        active: activeView === 'explore',
        icon: Compass,
        onClick: () => {
          triggerHaptic(12);
          setActiveView('explore');
        },
      },
      {
        id: 'twin' as const,
        label: 'Nocty Twin',
        active: activeView === 'twin',
        icon: Headphones,
        onClick: () => {
          triggerHaptic(12);
          setActiveView('twin');
        },
      },
      {
        id: 'profile' as const,
        label: 'Profil',
        active: activeView === 'profile',
        icon: User,
        onClick: () => {
          triggerHaptic(12);
          setActiveView('profile');
        },
      },
    ],
    [activeView, setActiveView]
  );

  const activeTabIndex = primaryTabs.findIndex((t) => t.active);
  const slotWidth = navWidth > 12 ? (navWidth - 12) / 4 : 0;

  useEffect(() => {
    if (isContextualMode || activeTabIndex < 0 || slotWidth <= 0) return;
    const targetX = activeTabIndex * slotWidth;
    kickRef.current();
    const anim = animateGlassValue(tabX, targetX, {
      duration: 0.38,
      ease: glassEase,
    });
    return () => anim.stop();
  }, [activeTabIndex, isContextualMode, slotWidth, tabX]);

  const handleShareProfile = async () => {
    triggerHaptic(12);
    const shareText = `${userProfile.displayName} (@${userProfile.username}) di Nocty — ${userProfile.bio}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${userProfile.displayName} — Nocty`,
          text: shareText,
          url: window.location.origin,
        });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(`@${userProfile.username}`);
      pushToast(`Username @${userProfile.username} disalin!`, 'success');
    } catch {
      pushToast(`@${userProfile.username}`, 'info');
    }
  };

  const activePresenceMeta =
    PRESENCE_OPTIONS.find((p) => p.id === myPresenceStatus) || PRESENCE_OPTIONS[0];

  const isLight = resolvedTheme === 'light';
  const glassCapsuleBg = isLight ? 'rgba(255, 255, 255, 0.58)' : 'rgba(255, 255, 255, 0.1)';

  if (hideDock) {
    return null;
  }

  return (
    <div className="fixed bottom-[calc(12px+env(safe-area-inset-bottom))] left-4 right-4 z-50 lg:hidden pointer-events-none select-none">
      {/* Floating Presence Popover for Nocty Twin Contextual Mode */}
      <AnimatePresence>
        {isTwinRoomContextual && isPresencePopoverOpen && (
          <motion.div
            key="twin-presence-popover"
            initial={{ opacity: 0, y: 12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={SPRING_TRANSITION}
            className="on-artwork pointer-events-auto absolute bottom-[60px] right-0 w-52 rounded-2xl backdrop-blur-2xl bg-zinc-900/92 border border-white/20 p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.55)]"
          >
            <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/50">
              Status Kehadiran
            </p>
            {PRESENCE_OPTIONS.map((opt) => {
              const selected = myPresenceStatus === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setMyPresenceStatus(opt.id);
                    setIsPresencePopoverOpen(false);
                    pushToast(`Status: ${opt.label}`, 'info');
                  }}
                  className={`w-full min-h-[40px] px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-xs font-medium transition-colors ${
                    selected
                      ? 'bg-white/15 text-white'
                      : 'text-white/80 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${opt.dotClass}`} />
                    <span>{opt.label}</span>
                  </span>
                  {selected && <span className="text-[10px] text-emerald-300 font-bold">Aktif</span>}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Morphing Glass Tab Bar Container */}
      <motion.div
        layout
        transition={SPRING_TRANSITION}
        className="flex items-center gap-2.5 w-full"
      >
        {!isContextualMode ? (
          <>
            {/* PRIMARY MODE: Left 4-Icon Optical Liquid Glass Capsule */}
            <Glass
              optics={NAV_CAPSULE_OPTICS}
              radius={999}
              style={{
                display: 'flex',
                backgroundColor: glassCapsuleBg,
              }}
              className="pointer-events-auto flex-1 min-w-0 h-12 rounded-full shadow-[0_10px_28px_rgba(15,23,42,0.16)] dark:shadow-[0_14px_34px_rgba(0,0,0,0.62)]"
            >
              <nav
                ref={navBoxRef}
                aria-label="Navigasi Utama Seluler"
                className="relative w-full h-full px-1.5 grid grid-cols-4 items-center gap-1"
              >
                {/* Wobbling Optical Active Pill */}
                {activeTabIndex >= 0 && slotWidth > 0 && (
                  <GlassDiv
                    x={tabX}
                    scaleX={pillScaleX}
                    scaleY={pillScaleY}
                    aria-hidden="true"
                    style={{ width: `${slotWidth}px` }}
                    className="pointer-events-none absolute top-1 bottom-1 left-1.5 rounded-full bg-black/[0.08] dark:bg-white/[0.18] border border-black/[0.06] dark:border-white/25"
                  />
                )}

                {primaryTabs.map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onPointerDown={() => {
                        holdRef.current = 0.14;
                        kickRef.current();
                      }}
                      onPointerUp={() => {
                        holdRef.current = 0;
                      }}
                      onPointerCancel={() => {
                        holdRef.current = 0;
                      }}
                      onClick={tab.onClick}
                      aria-label={tab.label}
                      aria-current={tab.active ? 'page' : undefined}
                      className={`relative z-10 h-10 rounded-full flex items-center justify-center transition-colors active:scale-95 cursor-pointer ${
                        tab.active
                          ? 'text-[#007AFF] dark:text-white'
                          : 'text-[#111318]/65 dark:text-white/65 hover:text-[#111318] dark:hover:text-white'
                      }`}
                    >
                      <Icon
                        className="w-[19px] h-[19px] shrink-0"
                        strokeWidth={tab.active ? 2.25 : 1.85}
                      />
                      <span className="sr-only">{tab.label}</span>
                    </button>
                  );
                })}
              </nav>
            </Glass>

            {/* PRIMARY MODE: Right Spinning Artwork Circle + SVG Progress Ring */}
            <Glass
              optics={NAV_CAPSULE_OPTICS}
              radius={999}
              style={{
                display: 'flex',
                backgroundColor: glassCapsuleBg,
              }}
              className="pointer-events-auto w-12 h-12 shrink-0 rounded-full shadow-[0_10px_28px_rgba(15,23,42,0.16)] dark:shadow-[0_14px_34px_rgba(0,0,0,0.62)]"
            >
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(12);
                  setIsZenMode(true);
                }}
                aria-label={
                  currentTrack
                    ? `Buka Now Playing: ${currentTrack.title}`
                    : 'Buka Now Playing'
                }
                className="relative w-full h-full rounded-full flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
              >
                <svg
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
                >
                  <circle
                    cx="24"
                    cy="24"
                    r={ringRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="text-black/10 dark:text-white/15"
                  />
                  {currentTrack && duration > 0 && (
                    <circle
                      cx="24"
                      cy="24"
                      r={ringRadius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringDashOffset}
                      className="text-[#007AFF] dark:text-white transition-[stroke-dashoffset] duration-300 ease-linear"
                    />
                  )}
                </svg>

                <div
                  style={{
                    animation: 'spin 14s linear infinite',
                    animationPlayState: isPlaying ? 'running' : 'paused',
                  }}
                  className="w-9 h-9 rounded-full overflow-hidden flex items-center justify-center bg-black/10 dark:bg-white/10"
                >
                  {currentTrack ? (
                    <CoverArt
                      src={currentTrack.coverUrl}
                      alt={currentTrack.title}
                      sizeHint="xs"
                      className="w-full h-full"
                      roundedClass="rounded-full"
                    />
                  ) : (
                    <Disc3 className="w-4 h-4 text-[#111318]/70 dark:text-white/80" />
                  )}
                </div>
              </button>
            </Glass>
          </>
        ) : (
          <>
            {/* CONTEXTUAL MODE: Left Round Back Button */}
            <Glass
              optics={NAV_CAPSULE_OPTICS}
              radius={999}
              style={{
                display: 'flex',
                backgroundColor: glassCapsuleBg,
              }}
              className="pointer-events-auto w-12 h-12 shrink-0 rounded-full shadow-[0_10px_28px_rgba(15,23,42,0.16)] dark:shadow-[0_14px_34px_rgba(0,0,0,0.62)]"
            >
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(12);
                  setIsPresencePopoverOpen(false);
                  goBackView();
                }}
                aria-label="Kembali"
                className="w-full h-full rounded-full flex items-center justify-center text-[#111318] dark:text-white active:scale-95 transition-transform cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" strokeWidth={2.1} />
              </button>
            </Glass>

            {/* CONTEXTUAL MODE: Right Expanded Action Bar */}
            {isProfileContextual ? (
              <Glass
                optics={NAV_CAPSULE_OPTICS}
                radius={999}
                style={{
                  display: 'flex',
                  backgroundColor: glassCapsuleBg,
                }}
                className="pointer-events-auto flex-1 min-w-0 h-12 rounded-full shadow-[0_10px_28px_rgba(15,23,42,0.16)] dark:shadow-[0_14px_34px_rgba(0,0,0,0.62)]"
              >
                <div className="w-full h-full px-2 flex items-center justify-around gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(12);
                      setActiveView('recap');
                    }}
                    className="min-h-[40px] px-3 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.12] text-xs font-semibold text-[#111318] dark:text-white inline-flex items-center gap-1.5 whitespace-nowrap active:scale-95 transition-transform cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#007AFF] dark:text-amber-300" />
                    <span>Recap</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(12);
                      setActiveView('settings');
                    }}
                    className="min-h-[40px] px-3 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.12] text-xs font-semibold text-[#111318] dark:text-white inline-flex items-center gap-1.5 whitespace-nowrap active:scale-95 transition-transform cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Pengaturan</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShareProfile}
                    className="min-h-[40px] px-3 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.12] text-xs font-semibold text-[#111318] dark:text-white inline-flex items-center gap-1.5 whitespace-nowrap active:scale-95 transition-transform cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Bagikan</span>
                  </button>
                </div>
              </Glass>
            ) : (
              <Glass
                optics={NAV_CAPSULE_OPTICS}
                radius={999}
                style={{
                  display: 'flex',
                  backgroundColor: glassCapsuleBg,
                }}
                className="pointer-events-auto flex-1 min-w-0 h-12 rounded-full shadow-[0_10px_28px_rgba(15,23,42,0.16)] dark:shadow-[0_14px_34px_rgba(0,0,0,0.62)]"
              >
                <div className="w-full h-full pl-4 pr-1.5 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="text-xs font-bold text-[#111318] dark:text-white truncate">
                      {room?.name || 'Nocty Twin'}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/[0.06] dark:bg-white/[0.12] font-mono-tabular text-[10.5px] font-semibold text-[#111318]/80 dark:text-white/85 shrink-0">
                      <Users className="w-3 h-3" />
                      <span>{room?.participants.length ?? 1}</span>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      setIsPresencePopoverOpen((v) => !v);
                    }}
                    aria-expanded={isPresencePopoverOpen}
                    aria-label="Ubah status kehadiran"
                    className="min-h-[38px] px-3 rounded-full bg-black/[0.07] dark:bg-white/[0.14] hover:bg-black/[0.12] dark:hover:bg-white/[0.20] border border-black/[0.06] dark:border-white/15 text-[11px] font-semibold text-[#111318] dark:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition-transform cursor-pointer"
                  >
                    <span className={`w-2 h-2 rounded-full ${activePresenceMeta.dotClass}`} />
                    <span>{activePresenceMeta.label}</span>
                  </button>
                </div>
              </Glass>
            )}
          </>
        )}
      </motion.div>
    </div>
  );
};
