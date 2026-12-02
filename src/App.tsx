import React, { useEffect, useRef } from 'react';
import { AudioWaveform } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NetworkModeProvider } from './context/NetworkModeContext';
import { PerformanceProvider, usePerformance } from './context/PerformanceContext';
import { PlayerProvider, usePlayer } from './context/PlayerContext';
import { SettingsProvider } from './context/SettingsContext';
import { TwinProvider } from './context/TwinContext';
import { TopBar } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import { HomeView } from './components/HomeView';
import { ExploreView } from './components/ExploreView';
import { CollectionView } from './components/CollectionView';
import { LibraryView } from './components/LibraryView';
import { PerformanceView } from './components/PerformanceView';
import { StudioView } from './components/StudioView';
import { SettingsView } from './components/SettingsView';
import { ArtistProfilePage } from './components/ArtistProfilePage';
import { ProfileView } from './components/ProfileView';
import { RecapView } from './components/RecapView';
import { NoctyTwinView } from './components/NoctyTwinView';
import { RightInspectorPanel } from './components/RightInspectorPanel';
import { FloatingPlayerDock } from './components/FloatingPlayerDock';
import { ZenFocusMode } from './components/ZenFocusMode';
import { CreatePlaylistModal } from './components/CreatePlaylistModal';
import { MobileNavBar } from './components/MobileNavBar';
import { LyricWhisperModal } from './components/LyricWhisperModal';
import { LyricCardModal } from './components/LyricCardModal';
import { WhisperReceiverModal } from './components/WhisperReceiverModal';
import { WeeklyAuraModal } from './components/WeeklyAuraModal';
import { NoctyTwinModal } from './components/NoctyTwinModal';
import { SlipNoctyModal } from './components/SlipNoctyModal';
import { NoctyStudioSheet } from './components/NoctyStudioSheet';
import { DynamicIslandPill } from './components/DynamicIslandPill';
import { NetworkModePrompt } from './components/NetworkModePrompt';
import { PermissionOnboardingModal } from './components/PermissionOnboardingModal';
import { WelcomeAuthGate } from './components/WelcomeAuthGate';
import { FirstTimeProfileSetupModal } from './components/FirstTimeProfileSetupModal';
import { FloatingLockScreenCard } from './components/FloatingLockScreenCard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useTabSwipeNavigation } from './hooks/useTabSwipeNavigation';

const NoctyShell: React.FC = () => {
  const {
    activeView,
    setActiveView,
    isZenMode,
    currentTrack,
    ambientPalette,
    toasts,
    sleepTimerMode,
  } = usePlayer();
  const { setActiveCoverUrlForGuard, setSleepTimerAutoSleepActive } = usePerformance();
  const { primary, secondary, gradientIntensity } = ambientPalette;
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const { touchHandlers, contentStyle } = useTabSwipeNavigation({
    activeView,
    setActiveView,
    disabled: isZenMode,
    scrollContainerRef: mainScrollRef,
  });

  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [activeView]);

  useEffect(() => {
    setActiveCoverUrlForGuard(currentTrack?.coverUrl);
  }, [currentTrack?.coverUrl, setActiveCoverUrlForGuard]);

  useEffect(() => {
    setSleepTimerAutoSleepActive(sleepTimerMode !== 'off');
  }, [sleepTimerMode, setSleepTimerAutoSleepActive]);

  return (
    <div className="relative z-10 h-[100dvh] w-screen overflow-hidden bg-transparent text-[#111318] dark:text-[#F5F5F7] flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* Global SVG Edge Refraction Filter for Apple iOS 26 Liquid Glass Focus Elements */}
      <svg className="hidden" aria-hidden="true">
        <defs>
          <filter id="nocty-liquid-refraction" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.015"
              numOctaves="2"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="5"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      {/* Minimal Top Bar */}
      <div className="relative z-10 shrink-0">
        <TopBar />
      </div>

      {/* Neutral Monochromatic Smoke Glass Workspace */}
      <div className="relative z-10 flex-1 min-h-0 flex gap-3 px-2.5 sm:px-3 pb-0 lg:pb-3">
        {/* Compact Smoke Glass Left Sidebar */}
        <Sidebar />

        {/* Spacious Rounded Scroll Container (matches desktop frame cleanly on mobile) */}
        <main
          ref={mainScrollRef}
          {...touchHandlers}
          className="nocty-scroll-container relative flex-1 min-w-0 h-full rounded-t-[28px] lg:rounded-[24px] bg-white/45 dark:bg-white/[0.025] border border-b-0 lg:border-b border-white/80 dark:border-white/[0.08] overflow-y-auto overflow-x-hidden touch-pan-y scroll-pt-8"
        >
          {/* Quiet Artwork-Only Ambient Depth (zero hardcoded purple/neon fallbacks) */}
          {currentTrack && (
            <div
              aria-hidden="true"
              className="ambient-aura-layer pointer-events-none absolute -top-28 inset-x-0 h-[340px] blur-[110px] transition-all duration-1000"
              style={{
                opacity: Math.min(0.24, gradientIntensity * 0.45),
                background: `
                  radial-gradient(ellipse 60% 55% at 24% 12%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.85) 0%, transparent 72%),
                  radial-gradient(ellipse 50% 50% at 78% 10%, rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.75) 0%, transparent 70%)
                `,
              }}
            />
          )}

          <div
            style={contentStyle}
            className={`relative z-10 max-w-[1360px] mx-auto px-4 sm:px-7 pt-3 sm:pt-7 ${
              activeView === 'settings' || activeView === 'performance'
                ? 'pb-4 lg:pb-6'
                : activeView === 'profile' || activeView === 'twin' || activeView === 'recap'
                  ? 'pb-0 lg:pb-24'
                  : 'pb-28 lg:pb-28'
            }`}
          >
            <div key={activeView} className="ios-tab-enter">
              {activeView === 'home' && <HomeView />}
              {activeView === 'explore' && <ExploreView />}
              {activeView === 'studio' && <StudioView />}
              {activeView === 'liked' && <CollectionView mode="liked" />}
              {activeView === 'local' && <CollectionView mode="local" />}
              {activeView === 'playlist' && <CollectionView mode="playlist" />}
              {activeView === 'library' && <LibraryView />}
              {activeView === 'artist' && <ArtistProfilePage />}
              {activeView === 'profile' && <ProfileView />}
              {activeView === 'recap' && <RecapView />}
              {activeView === 'twin' && <NoctyTwinView />}
              {activeView === 'settings' && <SettingsView />}
              {activeView === 'performance' && <PerformanceView />}
            </div>
          </div>
        </main>

        {/* Right Panel: Queue & Synced Lyrics (Default CLOSED) */}
        <RightInspectorPanel />
      </div>

      {/* Floating Frosted Glass Player Bar + Mobile Mini-Player */}
      <FloatingPlayerDock />

      {/* Mobile 4-Tab Apple Liquid Glass Bottom Navigation */}
      <MobileNavBar />

      {/* Interactive iOS Dynamic Island Pill (visible across Web & APK whenever a track is loaded outside ZenFocusMode) */}
      <DynamicIslandPill />

      {/* Adaptive Smart Network Consent / Recovery Prompt */}
      <NetworkModePrompt />

      {/* First-Launch Native Android Permission Onboarding */}
      <PermissionOnboardingModal />

      {/* Fullscreen Zen / Now Playing Overlay */}
      <ZenFocusMode />

      {/* Create Playlist Modal */}
      <CreatePlaylistModal />

      {/* Lyric Whisper Composer, 9:16 Shareable Card, ?whisper= Receiver & Weekly Aura */}
      <LyricWhisperModal />
      <LyricCardModal />
      <WhisperReceiverModal />
      <WeeklyAuraModal />
      <NoctyTwinModal />
      <SlipNoctyModal />
      <NoctyStudioSheet />

      {/* Interactive Floating Lock Screen Player Overlay */}
      <FloatingLockScreenCard />

      {/* First-Time Auto-Username Profile Setup */}
      <FirstTimeProfileSetupModal />

      {/* Non-Blocking Frosted Glass Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed top-[68px] right-4 z-[60] space-y-2 pointer-events-none">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="tahoe-modal-glass ios-drawer-enter px-4 py-2.5 rounded-2xl border border-white/80 dark:border-white/30 text-xs font-medium text-white"
            >
              {toast.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const AuthGatedRoot: React.FC = () => {
  const { user, isAuthLoading } = useAuth();

  if (isAuthLoading) {
    return (
      <div className="on-artwork h-[100dvh] w-screen bg-[#07070B] flex flex-col items-center justify-center gap-3 text-white">
        <div className="w-16 h-16 rounded-2xl bg-white/[0.06] border border-white/15 flex items-center justify-center animate-pulse shadow-2xl">
          <AudioWaveform className="w-8 h-8 text-white" strokeWidth={2.1} />
        </div>
        <p className="text-xs font-medium tracking-wider uppercase text-white/55">
          Memuat Nocty...
        </p>
      </div>
    );
  }

  if (!user) {
    return <WelcomeAuthGate />;
  }

  return (
    <PerformanceProvider>
      <NetworkModeProvider>
        <PlayerProvider>
          <TwinProvider>
            <NoctyShell />
          </TwinProvider>
        </PlayerProvider>
      </NetworkModeProvider>
    </PerformanceProvider>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <SettingsProvider>
        <AuthProvider>
          <AuthGatedRoot />
        </AuthProvider>
      </SettingsProvider>
    </ErrorBoundary>
  );
}
