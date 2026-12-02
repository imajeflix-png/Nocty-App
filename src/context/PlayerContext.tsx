import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AmbientColor,
  AmbientPalette,
  LoopMode,
  NavView,
  Playlist,
  RightPanelTab,
  Track,
} from '../types/music';
import { DEFAULT_COVER_URL, EMERGENCY_FALLBACK_TRACKS } from '../data/moods';
import { triggerHaptic } from '../utils/haptics';
import { safeArray, safeStringArray } from '../utils/safeArray';
import {
  getSystemPreferredTheme,
  loadSavedThemePreference,
  subscribeToSystemThemeSync,
  syncAndPersistThemeMode,
} from '../services/systemThemeSync';
import {
  ListeningHistoryEntry,
  addRecentSearch,
  clearRecentSearches as clearRecentSearchesStorage,
  deleteLocalTrackFromDb,
  extractLocalFileDuration,
  getAllLocalTracksFromDb,
  loadAmbientVideoPref,
  loadAutoplayPref,
  loadFollowedArtists,
  loadLikedIdsFromStorage,
  loadListeningHistory,
  loadPlayerPrefs,
  loadPlaylistsFromStorage,
  loadRecentSearches,
  loadSavedTracksFromStorage,
  parseFileNameMeta,
  removeRecentSearch as removeRecentSearchStorage,
  saveAmbientVideoPref,
  saveAutoplayPref,
  saveFollowedArtists,
  saveLikedIdsToStorage,
  saveListeningHistory,
  saveLocalTrackToDb,
  savePlayerPrefs,
  savePlaylistsToStorage,
  saveSavedTracksToStorage,
} from '../services/storageDb';
import {
  fetchPrimaryCuratedFeeds,
  fetchSecondaryCuratedFeeds,
  generateSmartRadioTracks,
  getCachedCuratedFeeds,
  isPreviewAudioUrl,
  isValidOfficialMusicVideoCandidate,
  resolveFullStream,
  resolveYouTubeMusicVideoCandidates,
  searchOnlineTracks,
  searchYouTubeTracks,
} from '../services/musicApi';
import { fetchSyncedLyrics } from '../services/lrclibApi';
import {
  DEFAULT_AMBIENT_PALETTE,
  TrackMoodInfo,
  detectTrackMood,
  extractCoverAmbientPalette,
  extractPrimaryArtistName,
  filterCleanOfficialTracks,
  generateSquircleArtworkDataUrl,
  getPrimaryArtistKey,
  normalizeTypoSearchText,
  smartShuffleTracks,
} from '../utils/audioUtils';
import { generateSimulatedWeeklyHistory } from '../utils/weeklyAuraUtils';
import {
  DynamicIslandCapacitorPlugin,
  dispatchNativePlaybackUpdate,
  dispatchNativeProgressTick,
  ensureNoctyNativeBridgeRegistered,
  hideNativePlaybackOverlay,
  isNativeAndroidRuntime,
  pushCapacitorIslandState,
} from '../utils/noctyNativeBridge';
import {
  attachAudioElementToEqualizer,
  resumeEqualizerAudioContext,
  sampleOutputRmsLevel,
} from '../services/audioEqualizerService';
import { useNetworkMode } from './NetworkModeContext';
import { useSettings } from './SettingsContext';

interface YTPlayerInstance {
  loadVideoById: (arg: string | { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  setPlaybackQuality?: (suggestedQuality: string) => void;
  setPlaybackRate?: (suggestedRate: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: string | HTMLElement,
    options: {
      width?: string | number;
      height?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onError?: (event: { data: number; target: YTPlayerInstance }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: {
        DynamicIsland?: DynamicIslandCapacitorPlugin;
      };
    };
  }
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success';
}

type PlaybackEngine = 'youtube' | 'html5' | null;
export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export interface MoodSessionProfile {
  energy: string;
  tempoBpm: number;
  tempoLabel: string;
  moodProfile: string;
  summary: string;
  matchedCount: number;
}

interface PlayerContextValue {
  // Navigation & Unified Global Search
  activeView: NavView;
  setActiveView: (view: NavView) => void;
  goBackView: () => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  isMobileSearchFocused: boolean;
  setIsMobileSearchFocused: (focused: boolean) => void;
  isMobileSearchOrbOpen: boolean;
  setIsMobileSearchOrbOpen: (open: boolean) => void;
  isMobileKeyboardOpen: boolean;
  searchResults: Track[];
  onlineSearchResults: Track[];
  localSearchMatches: Array<{ track: Track; snippet?: string }>;
  lyricLibraryMatches: Array<{ track: Track; snippet: string }>;
  isSearching: boolean;
  recentSearches: string[];
  recordRecentSearch: (query: string) => void;
  removeRecentSearch: (term: string) => void;
  clearRecentSearches: () => void;
  selectedPlaylistId: string | null;
  openPlaylist: (playlistId: string) => void;
  selectedArtistName: string | null;
  artistSeedTrack: Track | null;
  openArtistProfile: (artistName: string, seedTrack?: Track) => void;
  goBackFromArtistProfile: () => void;
  followedArtists: string[];
  toggleFollowArtist: (artistName: string) => void;
  isArtistFollowed: (artistName: string) => boolean;
  rightPanelTab: RightPanelTab;
  setRightPanelTab: (tab: RightPanelTab) => void;
  toggleRightPanelTab: (tab: Exclude<RightPanelTab, null>) => void;
  isZenMode: boolean;
  setIsZenMode: (value: boolean) => void;
  isCreatePlaylistOpen: boolean;
  setIsCreatePlaylistOpen: (open: boolean) => void;
  hasOpenModal: boolean;
  registerOpenModal: () => () => void;

  // Library & Collections
  localTracks: Track[];
  trackRegistry: Record<string, Track>;
  registerTracks: (tracks: Track[]) => void;
  playlists: Playlist[];
  likedIds: string[];
  likedTracks: Track[];
  createPlaylist: (name: string, description?: string) => Playlist;
  deletePlaylist: (playlistId: string) => void;
  addTrackToPlaylist: (playlistId: string, track: Track) => void;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  toggleLike: (track: Track) => void;
  isLiked: (trackId: string) => boolean;
  uploadLocalFiles: (files: FileList | File[], targetPlaylistId?: string) => Promise<void>;
  deleteLocalTrack: (trackId: string) => Promise<void>;

  // Home & Explore Dynamic Curated Feeds
  featuredTracks: Track[];
  indonesiaTrending: Track[];
  viralTracks: Track[];
  indieRnbTracks: Track[];
  isTrendingLoading: boolean;
  refreshTrending: () => Promise<void>;

  // Active Playback & Queue
  currentTrack: Track | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isShuffled: boolean;
  loopMode: LoopMode;
  queueIds: string[];
  queueTracks: Track[];
  currentIndex: number;
  currentMood: TrackMoodInfo | null;
  ambientColor: AmbientColor;
  ambientPalette: AmbientPalette;

  // Player Actions
  playTrack: (
    track: Track,
    contextTracks?: Track[],
    options?: { preserveOrder?: boolean; fromSearch?: boolean }
  ) => void;
  playTrackAtTime: (track: Track, startSeconds?: number) => void;
  togglePlayPause: () => void;
  playNext: () => void;
  playPrev: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  isMoodShuffle: boolean;
  isMoodShuffleLoading: boolean;
  moodSessionProfile: MoodSessionProfile | null;
  toggleMoodShuffle: () => void;
  cycleLoopMode: () => void;
  addToQueue: (track: Track, playNextPosition?: boolean) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  clearUpcomingQueue: () => void;

  // Sleep Timer
  sleepTimerRemaining: number | null;
  sleepTimerMode: 'off' | 'countdown' | 'end_of_track';
  setSleepTimerMinutes: (minutes: number) => void;
  setSleepTimerEndOfTrack: () => void;
  cancelSleepTimer: () => void;

  // Ambient Video Backdrop & Focus Zone Official MV
  activeEngine: PlaybackEngine;
  ambientVideoId: string | null;
  ambientVideoCandidates: Track[];
  selectAmbientVideoId: (videoId: string) => void;
  isResolvingAmbientVideo: boolean;
  isFocusMvActive: boolean;
  setIsFocusMvActive: (active: boolean) => void;
  isAmbientVideoEnabled: boolean;
  setIsAmbientVideoEnabled: (enabled: boolean) => void;
  toggleAmbientVideo: () => void;

  // Cross-fade Audio Transitions
  crossfadeDuration: number;
  setCrossfadeDuration: (seconds: number, silent?: boolean) => void;
  cycleCrossfadeDuration: () => void;

  // Audio Speed & Pitch Controls
  playbackRate: number;
  setPlaybackRate: (rate: number) => void;
  preservesPitch: boolean;
  togglePreservesPitch: () => void;

  // Autoplay Radio Stream
  isAutoplayEnabled: boolean;
  toggleAutoplay: () => void;

  // Synced Lyrics Offset
  lyricOffset: number;
  setLyricOffset: (offset: number | ((prev: number) => number)) => void;

  // PWA Install Prompt
  isInstallable: boolean;
  promptInstallApp: () => Promise<void>;

  // Social Modals (Lyric Whisper, 9:16 Share Card & Weekly Aura)
  isWhisperComposerOpen: boolean;
  setIsWhisperComposerOpen: (open: boolean) => void;
  isLyricCardOpen: boolean;
  setIsLyricCardOpen: (open: boolean) => void;
  isSlipModalOpen: boolean;
  setIsSlipModalOpen: (open: boolean) => void;
  isStudioSheetOpen: boolean;
  setIsStudioSheetOpen: (open: boolean) => void;
  isWeeklyAuraOpen: boolean;
  setIsWeeklyAuraOpen: (open: boolean) => void;
  isTwinModalOpen: boolean;
  setIsTwinModalOpen: (open: boolean) => void;
  listeningHistory: ListeningHistoryEntry[];
  simulateWeeklyAuraData: () => void;

  // System Auto-Theme & Dynamic Theme Sync
  themeMode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  setThemeMode: (mode: ThemeMode) => void;
  cycleThemeMode: () => void;
  isDynamicThemeSync: boolean;
  toggleDynamicThemeSync: () => void;

  // Notifications
  toasts: ToastMessage[];
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

let ytScriptPromise: Promise<void> | null = null;

export function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (ytScriptPromise) return ytScriptPromise;

  ytScriptPromise = new Promise<void>((resolve) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      resolve();
    };

    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    }
  });

  return ytScriptPromise;
}

function interleaveTracks(lists: Track[][], maxItems = 24): Track[] {
  const result: Track[] = [];
  const seen = new Set<string>();
  const maxLen = Math.max(0, ...lists.map((l) => l.length));

  for (let i = 0; i < maxLen && result.length < maxItems; i++) {
    for (const list of lists) {
      const item = list[i];
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      result.push(item);
      if (result.length >= maxItems) break;
    }
  }
  return result;
}

export const PlayerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  ensureNoctyNativeBridgeRegistered();

  const {
    mode: networkMode,
    isAppInBackground,
    notifyTrackPlayStart,
    notifyPlayerBufferingState,
    notifyPlayerStallEvent,
  } = useNetworkMode();
  const { settings } = useSettings();
  const initialPrefs = useMemo(() => loadPlayerPrefs(), []);

  // Views & UI Panels — always launch on Home with Right Panel CLOSED
  const [activeView, setActiveViewState] = useState<NavView>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [isMobileSearchFocused, setIsMobileSearchFocused] = useState(false);
  const [isMobileSearchOrbOpen, setIsMobileSearchOrbOpen] = useState(false);
  const [isMobileKeyboardOpen, setIsMobileKeyboardOpen] = useState(false);
  const [onlineSearchResults, setOnlineSearchResults] = useState<Track[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [selectedArtistName, setSelectedArtistName] = useState<string | null>(null);
  const [artistSeedTrack, setArtistSeedTrack] = useState<Track | null>(null);
  const previousViewBeforeArtistRef = useRef<NavView>('home');
  const previousMainViewRef = useRef<NavView>('home');
  const activeViewRef = useRef<NavView>('home');
  activeViewRef.current = activeView;
  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>(null);
  const [isZenMode, setIsZenMode] = useState(false);
  const [isCreatePlaylistOpen, setIsCreatePlaylistOpen] = useState(false);
  const [openModalCount, setOpenModalCount] = useState(0);

  const setActiveView = useCallback((nextView: NavView) => {
    const current = activeViewRef.current;
    if (
      current !== nextView &&
      current !== 'profile' &&
      current !== 'twin' &&
      current !== 'recap' &&
      current !== 'settings' &&
      current !== 'performance' &&
      current !== 'artist'
    ) {
      previousMainViewRef.current = current;
    }
    setActiveViewState(nextView);
  }, []);

  const goBackView = useCallback(() => {
    const fallback = previousMainViewRef.current;
    if (
      fallback &&
      fallback !== 'profile' &&
      fallback !== 'twin' &&
      fallback !== 'recap' &&
      fallback !== 'settings' &&
      fallback !== 'performance' &&
      fallback !== 'artist'
    ) {
      setActiveViewState(fallback);
      return;
    }
    setActiveViewState('home');
  }, []);

  const registerOpenModal = useCallback(() => {
    setOpenModalCount((prev) => prev + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      setOpenModalCount((prev) => Math.max(0, prev - 1));
    };
  }, []);

  // Detect virtual soft keyboard on mobile WebView / mobile browsers (< lg)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let baselineWidth = window.innerWidth;
    let maxMobileHeight = window.visualViewport
      ? Math.max(window.innerHeight, window.visualViewport.height)
      : window.innerHeight;

    const checkKeyboardState = () => {
      const width = window.innerWidth;
      if (width >= 1024) {
        setIsMobileKeyboardOpen(false);
        return;
      }
      if (Math.abs(width - baselineWidth) > 50) {
        baselineWidth = width;
        maxMobileHeight = window.visualViewport
          ? Math.max(window.innerHeight, window.visualViewport.height)
          : window.innerHeight;
      }
      const currentH = window.visualViewport
        ? Math.min(window.innerHeight, window.visualViewport.height)
        : window.innerHeight;
      if (currentH > maxMobileHeight) {
        maxMobileHeight = currentH;
      }
      const heightDrop = maxMobileHeight - currentH;
      const activeEl = document.activeElement;
      const isInputActive =
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement ||
        (activeEl instanceof HTMLElement && activeEl.isContentEditable);
      setIsMobileKeyboardOpen(
        heightDrop > 130 || (isInputActive && currentH < maxMobileHeight * 0.82)
      );
    };

    const vv = window.visualViewport;
    vv?.addEventListener('resize', checkKeyboardState);
    window.addEventListener('resize', checkKeyboardState);
    window.addEventListener('focusin', checkKeyboardState);
    window.addEventListener('focusout', checkKeyboardState);
    return () => {
      vv?.removeEventListener('resize', checkKeyboardState);
      window.removeEventListener('resize', checkKeyboardState);
      window.removeEventListener('focusin', checkKeyboardState);
      window.removeEventListener('focusout', checkKeyboardState);
    };
  }, []);

  // Library & Collections
  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const [trackRegistry, setTrackRegistry] = useState<Record<string, Track>>(() => {
    const saved = loadSavedTracksFromStorage();
    const map: Record<string, Track> = {};
    for (const [id, t] of Object.entries(saved || {})) {
      if (t && typeof t === 'object') {
        map[id] = {
          ...t,
          lyrics: safeArray(t.lyrics),
          fallbackAudioUrls: safeStringArray(t.fallbackAudioUrls),
        };
      }
    }
    for (const t of EMERGENCY_FALLBACK_TRACKS) {
      if (!map[t.id]) {
        map[t.id] = {
          ...t,
          lyrics: safeArray(t.lyrics),
          fallbackAudioUrls: safeStringArray(t.fallbackAudioUrls),
        };
      }
    }
    return map;
  });
  const [playlists, setPlaylists] = useState<Playlist[]>(() =>
    safeArray<Playlist>(loadPlaylistsFromStorage()).map((pl) => ({
      ...pl,
      trackIds: safeStringArray(pl?.trackIds),
    }))
  );
  const [likedIds, setLikedIds] = useState<string[]>(() =>
    safeStringArray(loadLikedIdsFromStorage())
  );
  const [followedArtists, setFollowedArtists] = useState<string[]>(() =>
    safeStringArray(loadFollowedArtists())
  );

  // Home & Explore Dynamic Curated Feeds
  const [featuredTracks, setFeaturedTracks] = useState<Track[]>([]);
  const [indonesiaTrending, setIndonesiaTrending] = useState<Track[]>([]);
  const [viralTracks, setViralTracks] = useState<Track[]>([]);
  const [indieRnbTracks, setIndieRnbTracks] = useState<Track[]>([]);
  const [isTrendingLoading, setIsTrendingLoading] = useState(true);

  // Audio & Queue State
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [activeEngine, setActiveEngine] = useState<PlaybackEngine>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(initialPrefs.volume);
  const [isMuted, setIsMuted] = useState(initialPrefs.isMuted);
  const [isShuffled, setIsShuffled] = useState(false);
  const [isMoodShuffle, setIsMoodShuffle] = useState(false);
  const [isMoodShuffleLoading, setIsMoodShuffleLoading] = useState(false);
  const [moodSessionProfile, setMoodSessionProfile] = useState<MoodSessionProfile | null>(null);
  const [loopMode, setLoopMode] = useState<LoopMode>(initialPrefs.loopMode);
  const [originalQueueIds, setOriginalQueueIds] = useState<string[]>([]);
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [extractedPalette, setExtractedPalette] =
    useState<AmbientPalette>(DEFAULT_AMBIENT_PALETTE);
  const [isDynamicThemeSync, setIsDynamicThemeSync] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('nocty_dynamic_theme_sync');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [sleepTimerRemaining, setSleepTimerRemaining] = useState<number | null>(null);
  const [sleepTimerMode, setSleepTimerMode] = useState<'off' | 'countdown' | 'end_of_track'>('off');
  const [isAmbientVideoEnabled, setIsAmbientVideoEnabled] = useState<boolean>(() =>
    loadAmbientVideoPref()
  );
  const [crossfadeDuration, setCrossfadeDurationState] = useState<number>(
    initialPrefs.crossfadeDuration
  );
  const [playbackRate, setPlaybackRateState] = useState<number>(1);
  const [preservesPitch, setPreservesPitch] = useState<boolean>(true);
  const [isAutoplayEnabled, setIsAutoplayEnabled] = useState<boolean>(() => loadAutoplayPref());
  const [lyricOffset, setLyricOffset] = useState<number>(0);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstallable, setIsInstallable] = useState<boolean>(false);
  const [activeYtDeck, setActiveYtDeck] = useState<0 | 1>(0);
  const [isWhisperComposerOpen, setIsWhisperComposerOpen] = useState(false);
  const [isLyricCardOpen, setIsLyricCardOpen] = useState(false);
  const [isSlipModalOpen, setIsSlipModalOpen] = useState(false);
  const [isStudioSheetOpen, setIsStudioSheetOpen] = useState(false);
  const [isWeeklyAuraOpen, setIsWeeklyAuraOpen] = useState(false);
  const isTwinModalOpen = activeView === 'twin';
  const setIsTwinModalOpen = useCallback(
    (open: boolean) => {
      if (open) {
        setIsZenMode(false);
        setIsMobileSearchOrbOpen(false);
        setIsMobileSearchFocused(false);
        setActiveView('twin');
      } else if (activeViewRef.current === 'twin') {
        goBackView();
      }
    },
    [goBackView, setActiveView]
  );
  const [ambientVideoId, setAmbientVideoId] = useState<string | null>(null);
  const [ambientVideoCandidates, setAmbientVideoCandidates] = useState<Track[]>([]);
  const [isResolvingAmbientVideo, setIsResolvingAmbientVideo] = useState<boolean>(false);
  const [isFocusMvActive, setIsFocusMvActive] = useState<boolean>(false);
  const [listeningHistory, setListeningHistory] = useState<ListeningHistoryEntry[]>(() =>
    loadListeningHistory()
  );
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadSavedThemePreference());
  const [osPrefersDark, setOsPrefersDark] = useState<boolean>(
    () => getSystemPreferredTheme() === 'dark'
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Dual Audio Engine Pools (2 YouTube IFrame Decks + 2 DOM-mounted HTML5 <audio> Elements for uninterrupted background playback & cross-fade)
  const html5ElementSlot0Ref = useRef<HTMLAudioElement | null>(null);
  const html5ElementSlot1Ref = useRef<HTMLAudioElement | null>(null);
  const html5PoolRef = useRef<[HTMLAudioElement | null, HTMLAudioElement | null]>([null, null]);
  const activeHtml5SlotRef = useRef<0 | 1>(0);
  const html5FadeTimersRef = useRef<[number | null, number | null]>([null, null]);
  const html5FadeGainRef = useRef<[number, number]>([1, 1]);
  const mediaSessionArtCacheRef = useRef<Record<string, string>>({});

  const ytDeckWrapperRefs = useRef<[HTMLDivElement | null, HTMLDivElement | null]>([null, null]);
  const ytPlayersRef = useRef<[YTPlayerInstance | null, YTPlayerInstance | null]>([null, null]);
  const ytReadyRef = useRef<[boolean, boolean]>([false, false]);
  const activeYtDeckRef = useRef<0 | 1>(0);
  const pendingYtVideoIdsRef = useRef<[(string | { videoId: string; startSeconds?: number }) | null, (string | { videoId: string; startSeconds?: number }) | null]>([null, null]);
  const ytFadeTimersRef = useRef<[number | null, number | null]>([null, null]);
  const ytFadeGainRef = useRef<[number, number]>([1, 1]);
  const ytFadingInPendingRef = useRef<[number | null, number | null]>([null, null]);

  const activeEngineRef = useRef<PlaybackEngine>(null);
  const lastManualSeekAtRef = useRef<number>(0);
  const pendingInitialSeekRef = useRef<{ seq: number; seconds: number } | null>(null);
  const sleepTimerEndAtRef = useRef<number | null>(null);
  const sleepTimeoutRef = useRef<number | null>(null);
  const sleepTimerModeRef = useRef<'off' | 'countdown' | 'end_of_track'>('off');
  sleepTimerModeRef.current = sleepTimerMode;

  const playRequestSeqRef = useRef(0);
  const crossfadeTriggeredSeqRef = useRef<number>(-1);
  const fallbackAttemptIndexRef = useRef<number>(0);
  const ytAltTriedRef = useRef<Record<string, boolean>>({});
  const consecutiveErrorSkipsRef = useRef(0);
  const lyricsAbortRef = useRef<AbortController | null>(null);
  const moodMixSeqRef = useRef(0);
  const moodShuffleAbortRef = useRef<AbortController | null>(null);
  const smartRadioSeqRef = useRef(0);
  const smartRadioAbortRef = useRef<AbortController | null>(null);
  const moodAnalysisCacheRef = useRef<
    Map<string, { profile: MoodSessionProfile; matchedTrackIds: string[] }>
  >(new Map());
  const isTransitioningRef = useRef(false);
  const transitionLockTimerRef = useRef<number | null>(null);

  const trackRegistryRef = useRef(trackRegistry);
  trackRegistryRef.current = trackRegistry;
  const originalQueueIdsRef = useRef(originalQueueIds);
  originalQueueIdsRef.current = originalQueueIds;
  const queueIdsRef = useRef(queueIds);
  queueIdsRef.current = queueIds;
  const currentIndexRef = useRef(currentIndex);
  currentIndexRef.current = currentIndex;
  const currentTrackIdRef = useRef(currentTrackId);
  currentTrackIdRef.current = currentTrackId;
  const isShuffledRef = useRef(isShuffled);
  isShuffledRef.current = isShuffled;
  const isMoodShuffleRef = useRef(isMoodShuffle);
  isMoodShuffleRef.current = isMoodShuffle;
  const networkModeRef = useRef(networkMode);
  networkModeRef.current = networkMode;
  const loopModeRef = useRef(loopMode);
  loopModeRef.current = loopMode;
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;
  const isPlayingRef = useRef(isPlaying);
  const playbackRateRef = useRef(playbackRate);
  playbackRateRef.current = playbackRate;
  const preservesPitchRef = useRef(preservesPitch);
  preservesPitchRef.current = preservesPitch;
  isPlayingRef.current = isPlaying;
  const userInitiatedPauseRef = useRef(false);
  const trackEndedRef = useRef(false);
  const crossfadeDurationRef = useRef(crossfadeDuration);
  crossfadeDurationRef.current = crossfadeDuration;
  const isAutoplayEnabledRef = useRef(isAutoplayEnabled);
  isAutoplayEnabledRef.current = isAutoplayEnabled;
  const listeningHistoryRef = useRef(listeningHistory);
  listeningHistoryRef.current = listeningHistory;

  const listeningSessionRef = useRef<{
    trackId: string;
    title: string;
    artist: string;
    artwork: string;
    accumulatedSeconds: number;
    startedAt: number;
    recordedTimestamp: number | null;
  } | null>(null);

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2800);
  }, []);

  const acquireTransitionLock = useCallback((durationMs = 1500): boolean => {
    if (isTransitioningRef.current) return false;
    isTransitioningRef.current = true;
    if (transitionLockTimerRef.current !== null) {
      window.clearTimeout(transitionLockTimerRef.current);
    }
    transitionLockTimerRef.current = window.setTimeout(() => {
      isTransitioningRef.current = false;
      transitionLockTimerRef.current = null;
    }, durationMs);
    return true;
  }, []);

  const releaseTransitionLock = useCallback(() => {
    isTransitioningRef.current = false;
    if (transitionLockTimerRef.current !== null) {
      window.clearTimeout(transitionLockTimerRef.current);
      transitionLockTimerRef.current = null;
    }
  }, []);

  const getResolvedCurrentIndex = useCallback((queue: string[], curId: string | null): number => {
    if (queue.length === 0) return -1;
    const refIdx = currentIndexRef.current;
    if (refIdx >= 0 && refIdx < queue.length && queue[refIdx] === curId) {
      return refIdx;
    }
    return curId ? queue.indexOf(curId) : -1;
  }, []);

  useEffect(() => {
    return () => {
      if (transitionLockTimerRef.current !== null) {
        window.clearTimeout(transitionLockTimerRef.current);
      }
    };
  }, []);

  const registerTracks = useCallback((tracks: Track[]) => {
    const safeList = safeArray<Track>(tracks).filter((t) => Boolean(t && t.id));
    if (!safeList.length) return;
    setTrackRegistry((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const rawTrack of safeList) {
        const normalizedLyrics = safeArray(rawTrack.lyrics);
        const t: Track = {
          ...rawTrack,
          lyrics: normalizedLyrics,
          fallbackAudioUrls: safeStringArray(rawTrack.fallbackAudioUrls),
        };
        const existing = prev[t.id];
        const existingLyrics = safeArray(existing?.lyrics);
        if (!existing) {
          next[t.id] = t;
          changed = true;
        } else if (
          t.sourceType === 'local' ||
          (!existing.videoId && t.videoId) ||
          (!existing.audioUrl && t.audioUrl) ||
          (existingLyrics.length === 0 && normalizedLyrics.length > 0)
        ) {
          next[t.id] = {
            ...existing,
            ...t,
            videoId: t.videoId || existing.videoId,
            lyrics: normalizedLyrics.length > 0 ? normalizedLyrics : existingLyrics,
            lyricsStatus:
              normalizedLyrics.length > 0 ? 'loaded' : existing.lyricsStatus || t.lyricsStatus,
          };
          changed = true;
        }
      }
      if (changed) {
        trackRegistryRef.current = next;
        return next;
      }
      return prev;
    });
  }, []);

  // System Auto-Theme: listen via Capacitor App plugin + OS prefers-color-scheme and sync theme_mode
  const resolvedTheme: ResolvedTheme =
    themeMode === 'system' ? (osPrefersDark ? 'dark' : 'light') : themeMode;

  useEffect(() => {
    return subscribeToSystemThemeSync((systemTheme) => {
      setOsPrefersDark(systemTheme === 'dark');
    });
  }, []);

  useEffect(() => {
    syncAndPersistThemeMode(themeMode, resolvedTheme);
  }, [themeMode, resolvedTheme]);

  useEffect(() => {
    try {
      localStorage.setItem('nocty_dynamic_theme_sync', String(isDynamicThemeSync));
    } catch {
      // Ignore storage error
    }
  }, [isDynamicThemeSync]);

  const toggleDynamicThemeSync = useCallback(() => {
    setIsDynamicThemeSync((prev) => {
      const next = !prev;
      pushToast(
        next ? 'Dynamic Theme Sync aktif' : 'Dynamic Theme Sync dimatikan',
        'info'
      );
      return next;
    });
  }, [pushToast]);

  const selectThemeMode = useCallback(
    (next: ThemeMode) => {
      setThemeMode(next);
      const label =
        next === 'system'
          ? 'Tema: Mengikuti Sistem OS'
          : next === 'light'
            ? 'Tema: Terang Kaca'
            : 'Tema: Gelap Kaca';
      pushToast(label, 'info');
    },
    [pushToast]
  );

  const cycleThemeMode = useCallback(() => {
    setThemeMode((prev) => {
      const next: ThemeMode = prev === 'system' ? 'light' : prev === 'light' ? 'dark' : 'system';
      const label =
        next === 'system'
          ? 'Tema: Mengikuti Sistem OS'
          : next === 'light'
            ? 'Tema: Terang Kaca'
            : 'Tema: Gelap Kaca';
      pushToast(label, 'info');
      return next;
    });
  }, [pushToast]);

  const setPlaybackRate = useCallback((rate: number) => {
    const clamped = Math.max(0.5, Math.min(2, Math.round(rate * 100) / 100));
    playbackRateRef.current = clamped;
    setPlaybackRateState(clamped);
  }, []);

  const togglePreservesPitch = useCallback(() => {
    setPreservesPitch((prev) => {
      const next = !prev;
      preservesPitchRef.current = next;
      pushToast(
        next ? 'Kunci Nada aktif (tempo tanpa ubah nada)' : 'Mode Vinyl Pitch aktif (nada mengikuti kecepatan)',
        'info'
      );
      return next;
    });
  }, [pushToast]);

  useEffect(() => {
    savePlaylistsToStorage(playlists);
  }, [playlists]);

  useEffect(() => {
    saveLikedIdsToStorage(likedIds);
  }, [likedIds]);

  useEffect(() => {
    saveFollowedArtists(followedArtists);
  }, [followedArtists]);

  useEffect(() => {
    savePlayerPrefs({ volume, isMuted, isShuffled, loopMode, crossfadeDuration });
  }, [volume, isMuted, isShuffled, loopMode, crossfadeDuration]);

  useEffect(() => {
    saveAmbientVideoPref(isAmbientVideoEnabled);
  }, [isAmbientVideoEnabled]);

  useEffect(() => {
    saveAutoplayPref(isAutoplayEnabled);
  }, [isAutoplayEnabled]);

  const toggleAmbientVideo = useCallback(() => {
    setIsAmbientVideoEnabled((prev) => {
      const next = !prev;
      pushToast(next ? 'Ambient Video aktif' : 'Ambient Video dimatikan', 'info');
      return next;
    });
  }, [pushToast]);

  const toggleAutoplay = useCallback(() => {
    setIsAutoplayEnabled((prev) => {
      const next = !prev;
      pushToast(next ? 'Autoplay Radio Stream aktif' : 'Autoplay dimatikan', 'info');
      return next;
    });
  }, [pushToast]);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  const promptInstallApp = useCallback(async () => {
    if (!deferredPrompt) {
      pushToast('Aplikasi sudah ter-install atau tidak didukung browser ini.', 'info');
      return;
    }
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      pushToast('Terima kasih telah meng-install Nocty!', 'success');
    }
    setDeferredPrompt(null);
    setIsInstallable(false);
  }, [deferredPrompt, pushToast]);



  const setCrossfadeDuration = useCallback(
    (seconds: number, silent = false) => {
      const clamped = Math.max(0, Math.min(10, Math.round(seconds)));
      setCrossfadeDurationState(clamped);
      if (!silent) {
        pushToast(
          clamped > 0 ? `Cross-fade diatur: ${clamped} detik` : 'Cross-fade dimatikan',
          'info'
        );
      }
    },
    [pushToast]
  );

  const cycleCrossfadeDuration = useCallback(() => {
    const steps = [0, 3, 5, 8];
    setCrossfadeDurationState((prev) => {
      const idx = steps.indexOf(prev);
      const next = steps[(idx + 1) % steps.length];
      pushToast(
        next > 0 ? `Cross-fade diatur: ${next} detik` : 'Cross-fade dimatikan',
        'info'
      );
      return next;
    });
  }, [pushToast]);

  useEffect(() => {
    const referencedIds = new Set<string>(likedIds);
    for (const pl of playlists) {
      for (const tid of pl.trackIds) referencedIds.add(tid);
    }
    const toPersist: Record<string, Track> = {};
    for (const id of referencedIds) {
      const t = trackRegistry[id];
      if (t && t.sourceType !== 'local') {
        toPersist[id] = t;
      }
    }
    saveSavedTracksToStorage(toPersist);
  }, [playlists, likedIds, trackRegistry]);

  useEffect(() => {
    let active = true;
    getAllLocalTracksFromDb().then((tracks) => {
      if (!active || tracks.length === 0) return;
      setLocalTracks(tracks);
      registerTracks(tracks);
    });
    return () => {
      active = false;
    };
  }, [registerTracks]);

  const refreshTrending = useCallback(async () => {
    const controller = new AbortController();

    const applyFeedsToState = (feeds: {
      indonesia: Track[];
      global: Track[];
      viral: Track[];
      indieRnb: Track[];
    }) => {
      const indonesia = filterCleanOfficialTracks(feeds.indonesia);
      const global = filterCleanOfficialTracks(feeds.global);
      const viral = filterCleanOfficialTracks(feeds.viral);
      const indieRnb = filterCleanOfficialTracks(feeds.indieRnb);

      const safeIndonesia = indonesia.length ? indonesia : EMERGENCY_FALLBACK_TRACKS;
      const safeGlobal = global.length ? global : safeIndonesia;
      const safeViral = viral.length ? viral : safeGlobal;
      const safeIndieRnb = indieRnb.length ? indieRnb : safeIndonesia;

      const combined = interleaveTracks([safeIndonesia, safeGlobal, safeViral, safeIndieRnb], 48);
      registerTracks(combined);
      setIndonesiaTrending(safeIndonesia);
      setFeaturedTracks(safeGlobal);
      setViralTracks(safeViral);
      setIndieRnbTracks(safeIndieRnb);

      if (queueIdsRef.current.length === 0) {
        const initialIds = combined.map((t) => t.id);
        originalQueueIdsRef.current = initialIds;
        queueIdsRef.current = initialIds;
        setOriginalQueueIds(initialIds);
        setQueueIds(initialIds);
      }

      return {
        indonesia: safeIndonesia,
        global: safeGlobal,
      };
    };

    const cachedFeeds = getCachedCuratedFeeds();
    if (cachedFeeds && (cachedFeeds.indonesia.length > 0 || cachedFeeds.global.length > 0)) {
      applyFeedsToState(cachedFeeds);
      setIsTrendingLoading(false);
      return;
    }

    setIsTrendingLoading(true);

    try {
      const { feeds, needsSecondary } = await fetchPrimaryCuratedFeeds(controller.signal).catch(() => ({
        feeds: { indonesia: [] as Track[], global: [] as Track[], viral: [] as Track[], indieRnb: [] as Track[] },
        needsSecondary: true,
      }));

      let { indonesia, global, viral, indieRnb } = feeds;

      if (indonesia.length === 0 || global.length === 0) {
        const [indoFallback, globalFallback] = await Promise.allSettled([
          indonesia.length
            ? Promise.resolve({ tracks: indonesia })
            : searchOnlineTracks('Tulus Hindia Bernadya Nadhif Basalamah', controller.signal, 15),
          global.length
            ? Promise.resolve({ tracks: global })
            : searchOnlineTracks('The Weeknd Coldplay Bruno Mars Billie Eilish', controller.signal, 15),
        ]);

        if (indonesia.length === 0 && indoFallback.status === 'fulfilled') {
          indonesia = filterCleanOfficialTracks(indoFallback.value.tracks);
        }
        if (global.length === 0 && globalFallback.status === 'fulfilled') {
          global = filterCleanOfficialTracks(globalFallback.value.tracks);
        }
      }

      if (indonesia.length === 0 && global.length === 0) {
        indonesia = EMERGENCY_FALLBACK_TRACKS;
        global = [...EMERGENCY_FALLBACK_TRACKS].reverse();
      }

      const appliedPrimary = applyFeedsToState({ indonesia, global, viral, indieRnb });
      setIsTrendingLoading(false);

      if (needsSecondary && !controller.signal.aborted) {
        const scheduleIdle =
          typeof window !== 'undefined' &&
          'requestIdleCallback' in window &&
          typeof (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback === 'function'
            ? (cb: () => void) =>
                (window as Window & { requestIdleCallback: (fn: () => void, opts?: { timeout: number }) => number }).requestIdleCallback(cb, { timeout: 1400 })
            : (cb: () => void) => window.setTimeout(cb, 700);

        scheduleIdle(() => {
          if (controller.signal.aborted) return;
          fetchSecondaryCuratedFeeds(appliedPrimary, controller.signal)
            .then((secondary) => {
              if (controller.signal.aborted) return;
              const nextViral = filterCleanOfficialTracks(secondary.viral);
              const nextIndie = filterCleanOfficialTracks(secondary.indieRnb);
              const extras = interleaveTracks([nextViral, nextIndie], 32);
              if (extras.length > 0) {
                registerTracks(extras);
              }
              if (nextViral.length > 0) {
                setViralTracks(nextViral);
              }
              if (nextIndie.length > 0) {
                setIndieRnbTracks(nextIndie);
              }
            })
            .catch(() => {
              // Keep primary tracks gracefully if secondary fetch fails
            });
        });
      }
    } catch {
      registerTracks(EMERGENCY_FALLBACK_TRACKS);
      setFeaturedTracks(EMERGENCY_FALLBACK_TRACKS);
      setIndonesiaTrending([...EMERGENCY_FALLBACK_TRACKS].reverse());
      setViralTracks(EMERGENCY_FALLBACK_TRACKS);
      setIndieRnbTracks(EMERGENCY_FALLBACK_TRACKS);
      setIsTrendingLoading(false);
    }
  }, [registerTracks]);

  useEffect(() => {
    refreshTrending();
  }, [refreshTrending]);

  const currentTrack = useMemo(
    () => (currentTrackId ? trackRegistry[currentTrackId] || null : null),
    [currentTrackId, trackRegistry]
  );

  const currentMood = useMemo(
    () => (currentTrack ? detectTrackMood(currentTrack) : null),
    [currentTrack]
  );

  const lastMediaSessionPosRef = useRef<{
    trackId: string | null;
    sec: number;
    dur: number;
    playing: boolean;
  }>({ trackId: null, sec: -1, dur: 0, playing: false });

  // Web Media Session API integration (512x512 artwork + full play/pause/prev/next handlers refreshed on every play/pause)
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (!currentTrack) {
      try {
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.playbackState = 'none';
      } catch {
        // Ignore
      }
      lastMediaSessionPosRef.current = { trackId: null, sec: -1, dur: 0, playing: false };
      return;
    }

    let cancelled = false;
    const baseArt = currentTrack.coverUrl;
    const cachedSquircle = mediaSessionArtCacheRef.current[baseArt];
    const buildMetadata = (artworkSrc: string, mimeType: string) =>
      new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album || 'Nocty Music',
        artwork: [
          { src: artworkSrc, sizes: '128x128', type: mimeType },
          { src: artworkSrc, sizes: '256x256', type: mimeType },
          { src: artworkSrc, sizes: '512x512', type: mimeType },
        ],
      });

    try {
      navigator.mediaSession.metadata = cachedSquircle
        ? buildMetadata(cachedSquircle, 'image/png')
        : buildMetadata(baseArt, 'image/jpeg');
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    } catch {
      // Ignore if MediaMetadata rejected
    }

    if (!cachedSquircle) {
      generateSquircleArtworkDataUrl(baseArt, 512).then((squircleUrl) => {
        if (cancelled || !squircleUrl || squircleUrl === baseArt) return;
        mediaSessionArtCacheRef.current[baseArt] = squircleUrl;
        try {
          navigator.mediaSession.metadata = buildMetadata(squircleUrl, 'image/png');
        } catch {
          // Ignore if metadata update rejected
        }
      });
    }

    const registerHandler = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler
    ) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Ignore unsupported MediaSessionAction in older browsers
      }
    };

    registerHandler('play', () => {
      userInitiatedPauseRef.current = false;
      trackEndedRef.current = false;
      if (!isPlayingRef.current) togglePlayPauseRef.current();
    });
    registerHandler('pause', () => {
      userInitiatedPauseRef.current = true;
      trackEndedRef.current = false;
      if (isPlayingRef.current) togglePlayPauseRef.current();
    });
    registerHandler('stop', () => {
      userInitiatedPauseRef.current = true;
      trackEndedRef.current = false;
      if (isPlayingRef.current) togglePlayPauseRef.current();
    });
    registerHandler('previoustrack', () => playPrevRef.current());
    registerHandler('nexttrack', () => playNextRef.current());
    registerHandler('seekbackward', (details) => {
      seekToRef.current(Math.max(0, currentTimeRef.current - (details.seekOffset || 10)));
    });
    registerHandler('seekforward', (details) => {
      seekToRef.current(currentTimeRef.current + (details.seekOffset || 10));
    });
    registerHandler('seekto', (details) => {
      if (details.seekTime !== undefined) seekToRef.current(details.seekTime);
    });

    return () => {
      cancelled = true;
    };
  }, [
    currentTrack?.id,
    currentTrack?.title,
    currentTrack?.artist,
    currentTrack?.album,
    currentTrack?.coverUrl,
    isPlaying,
  ]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = isPlaying
        ? 'playing'
        : currentTrack
          ? 'paused'
          : 'none';

      if (
        currentTrack &&
        'setPositionState' in navigator.mediaSession &&
        duration > 0 &&
        Number.isFinite(currentTime)
      ) {
        const flooredSec = Math.floor(Math.max(0, Math.min(currentTime, duration)));
        const roundedDur = Math.round(duration);
        const prev = lastMediaSessionPosRef.current;

        const shouldSync =
          prev.trackId !== currentTrack.id ||
          prev.sec !== flooredSec ||
          Math.abs(prev.dur - roundedDur) >= 1 ||
          prev.playing !== isPlaying;

        if (shouldSync) {
          lastMediaSessionPosRef.current = {
            trackId: currentTrack.id,
            sec: flooredSec,
            dur: roundedDur,
            playing: isPlaying,
          };
          navigator.mediaSession.setPositionState({
            duration: Math.max(1, duration),
            playbackRate: Math.max(0.25, playbackRate),
            position: Math.max(0, Math.min(flooredSec, duration)),
          });
        }
      }
    } catch {
      // Ignore
    }
  }, [currentTime, duration, isPlaying, currentTrack, playbackRate]);

  // Native Android Dynamic Island Floating Overlay & Media Foreground Service bridge (Capacitor)
  useEffect(() => {
    const cap = window.Capacitor;
    const islandPlugin = cap?.Plugins?.DynamicIsland;
    if (!cap?.isNativePlatform?.() || !islandPlugin?.addListener) return;

    let disposed = false;
    let activeHandle: { remove?: () => Promise<void> | void } | null = null;

    const maybePromise = islandPlugin.addListener('islandAction', ({ action }) => {
      if (action === 'togglePlay') {
        userInitiatedPauseRef.current = isPlayingRef.current;
        trackEndedRef.current = false;
        togglePlayPauseRef.current();
      } else if (action === 'play') {
        userInitiatedPauseRef.current = false;
        trackEndedRef.current = false;
        if (!isPlayingRef.current) togglePlayPauseRef.current();
      } else if (action === 'pause') {
        userInitiatedPauseRef.current = true;
        trackEndedRef.current = false;
        if (isPlayingRef.current) togglePlayPauseRef.current();
      } else if (action === 'next') {
        playNextRef.current();
      } else if (action === 'prev') {
        playPrevRef.current();
      }
    });

    Promise.resolve(maybePromise)
      .then((handle) => {
        if (disposed) {
          handle?.remove?.();
        } else {
          activeHandle = handle;
        }
      })
      .catch(() => {
        // Ignore bridge listener failure
      });

    return () => {
      disposed = true;
      try {
        activeHandle?.remove?.();
      } catch {
        // Ignore cleanup failure
      }
    };
  }, []);

  // Screen WakeLock for uninterrupted background & lock-screen audio sessions
  useEffect(() => {
    if (!settings.backgroundPlaybackEnabled || !isPlaying) return;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (!nav.wakeLock?.request) return;

    let activeSentinel: { release: () => Promise<void> } | null = null;
    let disposed = false;

    const acquire = async () => {
      try {
        if (document.visibilityState === 'visible' && !disposed) {
          activeSentinel = await nav.wakeLock!.request('screen');
        }
      } catch {
        // WakeLock may be disallowed on low-battery or non-visible tabs
      }
    };

    acquire();
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && !activeSentinel) {
        acquire();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      activeSentinel?.release().catch(() => {});
      activeSentinel = null;
    };
  }, [settings.backgroundPlaybackEnabled, isPlaying]);

  const activeLyricLine = useMemo(() => {
    const lines = currentTrack?.lyrics;
    if (!lines || lines.length === 0) return '';
    const adjustedTime = currentTime + lyricOffset;
    let active = '';
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].time <= adjustedTime + 0.15) {
        active = lines[i].text;
      } else {
        break;
      }
    }
    return active;
  }, [currentTrack?.lyrics, currentTime, lyricOffset]);

  const activeLyricLineRef = useRef(activeLyricLine);
  activeLyricLineRef.current = activeLyricLine;

  const mvCaptureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [resolvedNotifMvId, setResolvedNotifMvId] = useState<string | null>(null);
  const resolvedNotifMvRef = useRef<{ trackId: string; videoId: string } | null>(null);

  const resolveTrackCoverUrl = useCallback((track: Track | null): string => {
    if (!track) return '';
    const extended = track as Track & { cover?: string; artwork?: string };
    return extended.coverUrl || extended.cover || extended.artwork || '';
  }, []);

  const captureHtml5VideoFrameDataUrl = useCallback((): string | null => {
    if (typeof document === 'undefined') return null;
    try {
      const videos = Array.from(document.querySelectorAll('video'));
      const activeVideo =
        videos.find(
          (v) =>
            !v.paused &&
            !v.ended &&
            v.readyState >= 2 &&
            v.videoWidth > 0 &&
            v.videoHeight > 0
        ) ||
        videos.find((v) => v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0);
      if (!activeVideo) return null;

      let canvas = mvCaptureCanvasRef.current;
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = 180;
        mvCaptureCanvasRef.current = canvas;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(activeVideo, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      return dataUrl && dataUrl.startsWith('data:image/') ? dataUrl : null;
    } catch {
      return null;
    }
  }, []);

  const resolveRichPlaybackVisual = useCallback(
    (track: Track | null): { artworkUrl: string; visualMode: 'cover' | 'mv'; isHtml5Frame: boolean } => {
      const coverUrl = resolveTrackCoverUrl(track);
      if (!track || settings.notifVisualMode !== 'mv') {
        return { artworkUrl: coverUrl, visualMode: 'cover', isHtml5Frame: false };
      }

      const html5Frame = captureHtml5VideoFrameDataUrl();
      if (html5Frame) {
        return { artworkUrl: html5Frame, visualMode: 'mv', isHtml5Frame: true };
      }

      if (track.sourceType !== 'local') {
        const cachedMvId =
          resolvedNotifMvRef.current?.trackId === track.id
            ? resolvedNotifMvRef.current.videoId
            : null;
        const activeMvId = ambientVideoId || resolvedNotifMvId || cachedMvId;
        if (activeMvId) {
          return {
            artworkUrl: `https://i.ytimg.com/vi/${activeMvId}/hqdefault.jpg`,
            visualMode: 'mv',
            isHtml5Frame: false,
          };
        }
      }

      return { artworkUrl: coverUrl, visualMode: 'cover', isHtml5Frame: false };
    },
    [
      ambientVideoId,
      captureHtml5VideoFrameDataUrl,
      resolveTrackCoverUrl,
      resolvedNotifMvId,
      settings.notifVisualMode,
    ]
  );

  const computeProgressPct = useCallback((posSec: number, durSec: number): number => {
    if (!Number.isFinite(durSec) || durSec <= 0 || !Number.isFinite(posSec)) return 0;
    return Math.min(100, Math.max(0, Math.round((posSec / durSec) * 100)));
  }, []);

  const currentTrackRef = useRef(currentTrack);
  currentTrackRef.current = currentTrack;
  const durationRef = useRef(duration);
  durationRef.current = duration;

  const getLivePlaybackTiming = useCallback(
    (track: Track | null): { positionSec: number; durationSec: number } => {
      let livePos = Number.isFinite(currentTimeRef.current) ? Math.max(0, currentTimeRef.current) : 0;
      let liveDur =
        Number.isFinite(durationRef.current) && durationRef.current > 0
          ? durationRef.current
          : track?.duration || 0;

      if (activeEngineRef.current === 'html5') {
        const audio = html5PoolRef.current[activeHtml5SlotRef.current];
        if (audio) {
          if (Number.isFinite(audio.currentTime) && audio.currentTime >= 0) {
            livePos = audio.currentTime;
          }
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            liveDur = audio.duration;
          }
        }
      } else if (activeEngineRef.current === 'youtube') {
        const deckIdx = activeYtDeckRef.current;
        const ytPlayer = ytPlayersRef.current[deckIdx];
        if (ytReadyRef.current[deckIdx] && ytPlayer) {
          try {
            const ytPos = ytPlayer.getCurrentTime?.();
            const ytDur = ytPlayer.getDuration?.();
            if (typeof ytPos === 'number' && Number.isFinite(ytPos) && ytPos >= 0) {
              livePos = ytPos;
            }
            if (typeof ytDur === 'number' && Number.isFinite(ytDur) && ytDur > 0) {
              liveDur = ytDur;
            }
          } catch {
            // Fall back to React state refs
          }
        }
      }

      return {
        positionSec: Math.max(0, livePos),
        durationSec: Math.max(0, liveDur),
      };
    },
    []
  );

  const syncPlaybackStateToNative = useCallback(
    (
      track: Track | null,
      playing: boolean,
      lyric: string,
      opts?: { durationSec?: number; positionSec?: number }
    ) => {
      if (!track) return;
      const isPlayingBool = Boolean(playing);
      const isHidden =
        typeof document !== 'undefined' && document.visibilityState === 'hidden';
      if (
        !isPlayingBool &&
        isHidden &&
        !userInitiatedPauseRef.current &&
        !trackEndedRef.current
      ) {
        return;
      }

      const title = track.title;
      const artist = track.artist || 'Nocty';
      const activeLyric = lyric || '';
      const { artworkUrl, visualMode } = resolveRichPlaybackVisual(track);
      const effDuration =
        opts?.durationSec !== undefined && Number.isFinite(opts.durationSec) && opts.durationSec > 0
          ? opts.durationSec
          : track.duration || 0;
      const effPosition =
        opts?.positionSec !== undefined && Number.isFinite(opts.positionSec)
          ? Math.max(0, opts.positionSec)
          : 0;
      const progressPct = computeProgressPct(effPosition, effDuration);
      const currentMs = Math.max(0, Math.round(effPosition * 1000));
      const durationMs = Math.max(0, Math.round(effDuration * 1000));

      dispatchNativePlaybackUpdate({
        title,
        artist,
        isPlaying: isPlayingBool,
        activeLyric,
        coverUrl: artworkUrl,
        visualMode,
        progressPct,
        currentMs,
        durationMs,
      });

      if (isNativeAndroidRuntime()) {
        pushCapacitorIslandState({
          title,
          artist,
          artwork: artworkUrl,
          duration: effDuration,
          position: effPosition,
          isPlaying: isPlayingBool,
          activeLyric,
          showOverlay: settings.dynamicIslandEnabled,
          visualMode,
          progressPct,
          currentMs,
          durationMs,
        }).catch((err) => {
          console.warn('Native bridge skipped:', err);
        });
      }
    },
    [computeProgressPct, resolveRichPlaybackVisual, settings.dynamicIslandEnabled]
  );

  const syncPlaybackStateToNativeRef = useRef(syncPlaybackStateToNative);
  syncPlaybackStateToNativeRef.current = syncPlaybackStateToNative;

  const lastNativeSyncRef = useRef<{
    trackId: string | null;
    title: string;
    artist: string;
    coverUrl: string;
    visualMode: 'cover' | 'mv';
    duration: number;
    position: number;
    currentSec: number;
    durationSec: number;
    progressPct: number;
    lastProgressDispatchAt: number;
    lastHtml5FrameAt: number;
    isPlaying: boolean;
    activeLyric: string;
    showOverlay: boolean;
  }>({
    trackId: null,
    title: '',
    artist: '',
    coverUrl: '',
    visualMode: 'cover',
    duration: 0,
    position: -1,
    currentSec: -1,
    durationSec: -1,
    progressPct: -1,
    lastProgressDispatchAt: 0,
    lastHtml5FrameAt: 0,
    isPlaying: false,
    activeLyric: '',
    showOverlay: false,
  });

  const dispatchRichNativeTick = useCallback(
    (track: Track, playing: boolean, lyric: string, posSec: number, durSec: number, force = false) => {
      const isHidden =
        typeof document !== 'undefined' && document.visibilityState === 'hidden';
      if (
        !playing &&
        isHidden &&
        !userInitiatedPauseRef.current &&
        !trackEndedRef.current
      ) {
        return;
      }

      const nowMs = Date.now();
      const prev = lastNativeSyncRef.current;
      const effectiveDuration = Number.isFinite(durSec) && durSec > 0 ? durSec : track.duration || 0;
      const effectivePosition = Number.isFinite(posSec) ? Math.max(0, posSec) : 0;
      const effectiveCurrentSec = Math.floor(effectivePosition);
      const effectiveDurationSec = Math.round(effectiveDuration);
      const effectiveProgressPct = computeProgressPct(effectivePosition, effectiveDuration);
      const currentMs = Math.max(0, Math.round(effectivePosition * 1000));
      const durationMs = Math.max(0, Math.round(effectiveDuration * 1000));

      const coreWithoutCoverChanged =
        prev.trackId !== track.id ||
        prev.title !== track.title ||
        prev.artist !== track.artist ||
        prev.isPlaying !== playing ||
        prev.activeLyric !== lyric ||
        prev.showOverlay !== settings.dynamicIslandEnabled;

      const shouldRefreshHtml5Frame =
        force ||
        coreWithoutCoverChanged ||
        nowMs - prev.lastHtml5FrameAt >= 3000 ||
        !prev.coverUrl.startsWith('data:image/');

      let effectiveCoverUrl = prev.coverUrl;
      let effectiveVisualMode: 'cover' | 'mv' = prev.visualMode;
      let isHtml5Frame = false;

      if (settings.notifVisualMode !== 'mv' || shouldRefreshHtml5Frame) {
        const resolved = resolveRichPlaybackVisual(track);
        effectiveCoverUrl = resolved.artworkUrl;
        effectiveVisualMode = resolved.visualMode;
        isHtml5Frame = resolved.isHtml5Frame;
      } else {
        effectiveVisualMode = 'mv';
        isHtml5Frame = prev.coverUrl.startsWith('data:image/');
      }

      const corePlaybackChanged =
        coreWithoutCoverChanged ||
        prev.visualMode !== effectiveVisualMode ||
        (!isHtml5Frame && prev.coverUrl !== effectiveCoverUrl);

      const secondChanged =
        effectiveCurrentSec !== prev.currentSec || effectiveDurationSec !== prev.durationSec;

      const intervalDue = nowMs - prev.lastProgressDispatchAt >= 950;

      if (!force && !corePlaybackChanged && !secondChanged && !intervalDue) return;

      lastNativeSyncRef.current = {
        trackId: track.id,
        title: track.title,
        artist: track.artist,
        coverUrl: effectiveCoverUrl,
        visualMode: effectiveVisualMode,
        duration: effectiveDuration,
        position: effectivePosition,
        currentSec: effectiveCurrentSec,
        durationSec: effectiveDurationSec,
        progressPct: effectiveProgressPct,
        lastProgressDispatchAt: nowMs,
        lastHtml5FrameAt: isHtml5Frame && shouldRefreshHtml5Frame ? nowMs : prev.lastHtml5FrameAt,
        isPlaying: playing,
        activeLyric: lyric,
        showOverlay: settings.dynamicIslandEnabled,
      };

      if (corePlaybackChanged || force) {
        dispatchNativePlaybackUpdate({
          title: track.title,
          artist: track.artist || 'Nocty',
          isPlaying: Boolean(playing),
          activeLyric: lyric || '',
          coverUrl: effectiveCoverUrl,
          visualMode: effectiveVisualMode,
          progressPct: effectiveProgressPct,
          currentMs,
          durationMs,
        });

        if (
          isNativeAndroidRuntime() &&
          (settings.dynamicIslandEnabled || settings.mediaNotificationsEnabled)
        ) {
          pushCapacitorIslandState({
            title: track.title,
            artist: track.artist || 'Nocty',
            artwork: effectiveCoverUrl,
            duration: effectiveDuration,
            position: effectivePosition,
            isPlaying: Boolean(playing),
            activeLyric: lyric || '',
            showOverlay: settings.dynamicIslandEnabled,
            visualMode: effectiveVisualMode,
            progressPct: effectiveProgressPct,
            currentMs,
            durationMs,
          }).catch((err) => {
            console.warn('Native bridge skipped:', err);
          });
        }
      } else {
        dispatchNativeProgressTick(effectiveProgressPct, currentMs, durationMs);
      }
    },
    [
      computeProgressPct,
      resolveRichPlaybackVisual,
      settings.dynamicIslandEnabled,
      settings.mediaNotificationsEnabled,
      settings.notifVisualMode,
    ]
  );

  // Top-level Android Foreground Service, Persistent Media Notification & Native Dynamic Island sync
  useEffect(() => {
    try {
      ensureNoctyNativeBridgeRegistered();
    } catch (err) {
      console.warn('Native bridge skipped:', err);
    }

    if (!currentTrack) {
      if (lastNativeSyncRef.current.trackId !== null) {
        lastNativeSyncRef.current = {
          trackId: null,
          title: '',
          artist: '',
          coverUrl: '',
          visualMode: 'cover',
          duration: 0,
          position: -1,
          currentSec: -1,
          durationSec: -1,
          progressPct: -1,
          lastProgressDispatchAt: 0,
          lastHtml5FrameAt: 0,
          isPlaying: false,
          activeLyric: '',
          showOverlay: false,
        };
        try {
          const nativeBridge = window.NoctyNative;
          if (typeof nativeBridge?.hidePlaybackOverlay === 'function') {
            Promise.resolve(nativeBridge.hidePlaybackOverlay()).catch((err) => {
              console.warn('Native bridge skipped:', err);
            });
          } else {
            hideNativePlaybackOverlay().catch((err) => {
              console.warn('Native bridge skipped:', err);
            });
          }
        } catch (err) {
          console.warn('Native bridge skipped:', err);
        }
      }
      return;
    }

    const effectiveDuration =
      Number.isFinite(duration) && duration > 0 ? duration : currentTrack.duration || 0;
    const effectivePosition = Number.isFinite(currentTime) ? Math.max(0, currentTime) : 0;

    dispatchRichNativeTick(
      currentTrack,
      isPlaying,
      activeLyricLine,
      effectivePosition,
      effectiveDuration
    );
  }, [
    ambientVideoId,
    currentTrack,
    duration,
    currentTime,
    isPlaying,
    activeLyricLine,
    resolvedNotifMvId,
    dispatchRichNativeTick,
  ]);

  // Every-second native sync heartbeat (runs while playing OR paused)
  useEffect(() => {
    if (!currentTrack) return;

    const timerId = window.setInterval(() => {
      const activeTrack = currentTrackRef.current;
      if (!activeTrack) return;
      const { positionSec, durationSec } = getLivePlaybackTiming(activeTrack);
      dispatchRichNativeTick(
        activeTrack,
        isPlayingRef.current,
        activeLyricLineRef.current,
        positionSec,
        durationSec
      );
    }, 1000);

    return () => {
      window.clearInterval(timerId);
    };
  }, [currentTrack?.id, dispatchRichNativeTick, getLivePlaybackTiming]);

  // Keep WebView HTML5 / YouTube audio & Equalizer AudioContext alive when minimizing to Home Screen
  // and handle native Android notification / Dynamic Island control events
  useEffect(() => {
    const timers: number[] = [];

    const ensureBackgroundAudioAlive = () => {
      if (userInitiatedPauseRef.current || trackEndedRef.current) return;
      if (!currentTrackIdRef.current || !isPlayingRef.current) return;

      resumeEqualizerAudioContext();

      if (activeEngineRef.current === 'html5') {
        const audio = html5PoolRef.current[activeHtml5SlotRef.current];
        if (audio?.src && audio.paused && !audio.ended) {
          audio.play().catch(() => {});
        }
      } else if (activeEngineRef.current === 'youtube') {
        const deckIdx = activeYtDeckRef.current;
        const ytPlayer = ytPlayersRef.current[deckIdx];
        if (ytReadyRef.current[deckIdx] && ytPlayer) {
          try {
            const state = ytPlayer.getPlayerState?.();
            if (state !== 1) {
              ytPlayer.playVideo();
            }
          } catch {
            // Ignore YT state probe failure
          }
        }
      }
    };

    const scheduleBackgroundKeepAlive = () => {
      if (userInitiatedPauseRef.current || trackEndedRef.current || !isPlayingRef.current) {
        return;
      }
      ensureBackgroundAudioAlive();
      timers.push(window.setTimeout(ensureBackgroundAudioAlive, 60));
      timers.push(window.setTimeout(ensureBackgroundAudioAlive, 180));
      timers.push(window.setTimeout(ensureBackgroundAudioAlive, 450));
      timers.push(window.setTimeout(ensureBackgroundAudioAlive, 900));
    };

    const handleVisibility = () => {
      if (document.hidden || document.visibilityState === 'hidden') {
        scheduleBackgroundKeepAlive();
      } else if (document.visibilityState === 'visible' && isPlayingRef.current) {
        resumeEqualizerAudioContext();
        ensureBackgroundAudioAlive();
      }
    };

    const handleAppBackground = () => {
      scheduleBackgroundKeepAlive();
    };

    const handleNativePlay = () => {
      userInitiatedPauseRef.current = false;
      trackEndedRef.current = false;
      if (!isPlayingRef.current) {
        togglePlayPauseRef.current();
      } else {
        ensureBackgroundAudioAlive();
      }
    };

    const handleNativePause = () => {
      userInitiatedPauseRef.current = true;
      trackEndedRef.current = false;
      if (isPlayingRef.current) {
        togglePlayPauseRef.current();
      }
    };

    const handleNativeToggle = () => {
      if (isPlayingRef.current) {
        userInitiatedPauseRef.current = true;
        trackEndedRef.current = false;
      } else {
        userInitiatedPauseRef.current = false;
        trackEndedRef.current = false;
      }
      togglePlayPauseRef.current();
    };

    const handleNativeNext = () => {
      playNextRef.current();
    };

    const handleNativePrev = () => {
      playPrevRef.current();
    };

    const handleNativeSeek = (e: Event) => {
      const detail = (e as CustomEvent<unknown>).detail;
      const seekMs = Number(detail);
      if (!Number.isFinite(seekMs) || seekMs < 0) return;
      const seekSec = seekMs / 1000;
      seekToRef.current(seekSec);
      const activeTrack = currentTrackRef.current;
      if (activeTrack) {
        const effDur =
          Number.isFinite(durationRef.current) && durationRef.current > 0
            ? durationRef.current
            : activeTrack.duration || 0;
        if (typeof window.NoctyNative?.updateProgressTick === 'function') {
          dispatchNativeProgressTick(
            computeProgressPct(seekSec, effDur),
            Math.max(0, Math.round(seekSec * 1000)),
            Math.max(0, Math.round(effDur * 1000))
          );
        } else {
          syncPlaybackStateToNativeRef.current(
            activeTrack,
            isPlayingRef.current,
            activeLyricLineRef.current,
            {
              durationSec: effDur,
              positionSec: seekSec,
            }
          );
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('nocty-app-background', handleAppBackground);
    window.addEventListener('nocty-native-play', handleNativePlay);
    window.addEventListener('nocty-native-pause', handleNativePause);
    window.addEventListener('nocty-native-toggle', handleNativeToggle);
    window.addEventListener('nocty-native-next', handleNativeNext);
    window.addEventListener('nocty-native-prev', handleNativePrev);
    window.addEventListener('nocty-native-seek', handleNativeSeek);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('nocty-app-background', handleAppBackground);
      window.removeEventListener('nocty-native-play', handleNativePlay);
      window.removeEventListener('nocty-native-pause', handleNativePause);
      window.removeEventListener('nocty-native-toggle', handleNativeToggle);
      window.removeEventListener('nocty-native-next', handleNativeNext);
      window.removeEventListener('nocty-native-prev', handleNativePrev);
      window.removeEventListener('nocty-native-seek', handleNativeSeek);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const ambientPalette = useMemo<AmbientPalette>(
    () => (isDynamicThemeSync ? extractedPalette : DEFAULT_AMBIENT_PALETTE),
    [extractedPalette, isDynamicThemeSync]
  );

  useEffect(() => {
    if (!currentTrack) return;
    let cancelled = false;
    extractCoverAmbientPalette(currentTrack.coverUrl, currentTrack.id).then((palette) => {
      if (cancelled) return;
      setExtractedPalette(palette);
    });
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id, currentTrack?.coverUrl]);

  useEffect(() => {
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty(
      '--ambient-rgb',
      `${ambientPalette.primary.r}, ${ambientPalette.primary.g}, ${ambientPalette.primary.b}`
    );
    rootStyle.setProperty(
      '--ambient-secondary-rgb',
      `${ambientPalette.secondary.r}, ${ambientPalette.secondary.g}, ${ambientPalette.secondary.b}`
    );
    rootStyle.setProperty('--accent-hex', ambientPalette.primary.hex);
    rootStyle.setProperty('--accent-contrast', ambientPalette.accentContrast);
    rootStyle.setProperty(
      '--bg-gradient-intensity',
      String(ambientPalette.gradientIntensity)
    );
  }, [ambientPalette]);

  useEffect(() => {
    if (!currentTrack) return;
    if (currentTrack.lyricsStatus === 'loaded' || currentTrack.lyrics.length > 0) return;

    lyricsAbortRef.current?.abort();
    const controller = new AbortController();
    lyricsAbortRef.current = controller;

    const targetId = currentTrack.id;
    setTrackRegistry((prev) => {
      const t = prev[targetId];
      if (!t) return prev;
      return { ...prev, [targetId]: { ...t, lyricsStatus: 'loading' } };
    });

    fetchSyncedLyrics(currentTrack.artist, currentTrack.title, currentTrack.duration, controller.signal)
      .then(({ synced, plain }) => {
        if (controller.signal.aborted) return;
        setTrackRegistry((prev) => {
          const t = prev[targetId];
          if (!t) return prev;
          return {
            ...prev,
            [targetId]: {
              ...t,
              lyrics: synced,
              plainLyrics: plain,
              lyricsStatus: synced.length > 0 || plain ? 'loaded' : 'empty',
            },
          };
        });
      })
      .catch((err) => {
        if ((err as Error)?.name === 'AbortError') return;
        setTrackRegistry((prev) => {
          const t = prev[targetId];
          if (!t) return prev;
          return { ...prev, [targetId]: { ...t, lyricsStatus: 'error' } };
        });
      });

    return () => controller.abort();
  }, [currentTrack?.id]);

  // Sync buffering & play state to Adaptive Smart Network detector + adjust YT quality in Lite Mode
  useEffect(() => {
    notifyPlayerBufferingState(isBuffering, isPlaying);
  }, [isBuffering, isPlaying, notifyPlayerBufferingState]);

  useEffect(() => {
    const suggested = networkMode === 'lite' ? 'small' : 'default';
    ([0, 1] as const).forEach((deckIdx) => {
      if (ytReadyRef.current[deckIdx]) {
        try {
          ytPlayersRef.current[deckIdx]?.setPlaybackQuality?.(suggested);
        } catch {
          // Ignore unsupported YT quality call
        }
      }
    });
  }, [networkMode]);

  const selectAmbientVideoId = useCallback(
    (videoId: string) => {
      setAmbientVideoId(videoId);
      if (currentTrack?.id) {
        resolvedNotifMvRef.current = { trackId: currentTrack.id, videoId };
        setResolvedNotifMvId(videoId);
      }
    },
    [currentTrack?.id]
  );

  // Resolve real moving YouTube Official Music Video candidates (strictly excluding - Topic, Provided to YouTube, Audio/Static/Lyrics/Cover/Karaoke)
  useEffect(() => {
    const wantsNotifMv = settings.notifVisualMode === 'mv';
    const shouldResolveForUi = isAmbientVideoEnabled || (isZenMode && isFocusMvActive);
    const shouldResolveAnyMv = shouldResolveForUi || wantsNotifMv;

    if (!currentTrack || currentTrack.sourceType === 'local' || !shouldResolveAnyMv || networkMode === 'lite') {
      setAmbientVideoId(null);
      setAmbientVideoCandidates([]);
      setIsResolvingAmbientVideo(false);
      resolvedNotifMvRef.current = null;
      setResolvedNotifMvId(null);
      return;
    }

    if (isAppInBackground && !wantsNotifMv) {
      setAmbientVideoId(null);
      setAmbientVideoCandidates([]);
      setIsResolvingAmbientVideo(false);
      return;
    }

    // In background with wantsNotifMv, avoid mounting YouTube MV iframes by keeping ambientVideoId null
    // while still resolving & caching Official MV videoId for notification/island thumbnails.
    if (isAppInBackground) {
      setAmbientVideoId(null);
    }

    const expectedDur = duration > 45 ? duration : currentTrack.duration;
    const raw = (currentTrack.rawTitle || '').toLowerCase();
    const isAlreadyVerifiedMv =
      Boolean(currentTrack.videoId) &&
      (raw.includes('official music video') ||
        raw.includes('official mv') ||
        raw.includes('music video') ||
        raw.includes('official video')) &&
      isValidOfficialMusicVideoCandidate(currentTrack, currentTrack.artist, expectedDur);

    const trackIdForResolve = currentTrack.id;
    const alreadyCachedForTrack =
      resolvedNotifMvRef.current?.trackId === trackIdForResolve
        ? resolvedNotifMvRef.current.videoId
        : null;

    if (isAlreadyVerifiedMv && currentTrack.videoId) {
      if (!isAppInBackground && shouldResolveForUi) {
        setAmbientVideoId(currentTrack.videoId);
      }
      resolvedNotifMvRef.current = { trackId: trackIdForResolve, videoId: currentTrack.videoId };
      setResolvedNotifMvId(currentTrack.videoId);
      setAmbientVideoCandidates([currentTrack]);
      setIsResolvingAmbientVideo(false);
    } else if (alreadyCachedForTrack) {
      if (!isAppInBackground && shouldResolveForUi) {
        setAmbientVideoId(alreadyCachedForTrack);
      }
      setResolvedNotifMvId(alreadyCachedForTrack);
      setIsResolvingAmbientVideo(false);
    } else {
      if (!isAppInBackground) {
        setAmbientVideoId(null);
      }
      setResolvedNotifMvId(null);
      setAmbientVideoCandidates([]);
      setIsResolvingAmbientVideo(true);
    }

    const controller = new AbortController();

    resolveYouTubeMusicVideoCandidates(
      currentTrack.artist,
      currentTrack.title,
      expectedDur,
      controller.signal
    )
      .then((candidates) => {
        if (controller.signal.aborted) return;
        const merged =
          isAlreadyVerifiedMv && currentTrack.videoId
            ? [
                currentTrack,
                ...candidates.filter((c) => c.videoId && c.videoId !== currentTrack.videoId),
              ].slice(0, 10)
            : candidates;

        setAmbientVideoCandidates(merged);
        const chosenMvId =
          (alreadyCachedForTrack && merged.some((c) => c.videoId === alreadyCachedForTrack)
            ? alreadyCachedForTrack
            : null) ||
          (isAlreadyVerifiedMv && currentTrack.videoId ? currentTrack.videoId : null) ||
          merged[0]?.videoId ||
          null;

        if (chosenMvId) {
          resolvedNotifMvRef.current = { trackId: trackIdForResolve, videoId: chosenMvId };
          setResolvedNotifMvId(chosenMvId);
        } else {
          resolvedNotifMvRef.current = null;
          setResolvedNotifMvId(null);
        }

        if (!isAppInBackground) {
          setAmbientVideoId((prev) => {
            if (prev && merged.some((c) => c.videoId === prev)) {
              return prev;
            }
            return chosenMvId;
          });
        }
        setIsResolvingAmbientVideo(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          if (!isAlreadyVerifiedMv && !alreadyCachedForTrack) {
            setAmbientVideoId(null);
            setAmbientVideoCandidates([]);
            resolvedNotifMvRef.current = null;
            setResolvedNotifMvId(null);
          }
          setIsResolvingAmbientVideo(false);
        }
      });

    return () => controller.abort();
  }, [
    currentTrack?.id,
    currentTrack?.videoId,
    currentTrack?.rawTitle,
    currentTrack?.channelName,
    currentTrack?.description,
    currentTrack?.duration,
    currentTrack?.sourceType,
    isAmbientVideoEnabled,
    isZenMode,
    isFocusMvActive,
    settings.notifVisualMode,
    networkMode,
    isAppInBackground,
  ]);

  // Silent Listening History Tracker (>20s per play stored to nocty_listening_history)
  const flushListeningSession = useCallback(() => {
    const session = listeningSessionRef.current;
    if (!session || session.accumulatedSeconds < 20) return;

    const entryTimestamp = session.recordedTimestamp ?? session.startedAt;
    session.recordedTimestamp = entryTimestamp;

    const updatedEntry: ListeningHistoryEntry = {
      trackId: session.trackId,
      title: session.title,
      artist: session.artist,
      artwork: session.artwork,
      durationListened: Math.round(session.accumulatedSeconds),
      timestamp: entryTimestamp,
    };

    setListeningHistory((prev) => {
      const idx = prev.findIndex(
        (item) => item.trackId === updatedEntry.trackId && item.timestamp === entryTimestamp
      );
      const next =
        idx !== -1
          ? prev.map((item, i) => (i === idx ? updatedEntry : item))
          : [...prev, updatedEntry];
      saveListeningHistory(next);
      return next;
    });
  }, []);

  useEffect(() => {
    flushListeningSession();
    if (!currentTrack) {
      listeningSessionRef.current = null;
      return;
    }
    listeningSessionRef.current = {
      trackId: currentTrack.id,
      title: currentTrack.title,
      artist: currentTrack.artist,
      artwork: currentTrack.coverUrl,
      accumulatedSeconds: 0,
      startedAt: Date.now(),
      recordedTimestamp: null,
    };
  }, [currentTrack?.id, flushListeningSession]);

  useEffect(() => {
    if (!isPlaying || !currentTrack) {
      flushListeningSession();
      return;
    }

    const interval = window.setInterval(() => {
      const session = listeningSessionRef.current;
      if (!session || session.trackId !== currentTrack.id) return;
      session.accumulatedSeconds += 1;

      if (
        session.accumulatedSeconds === 20 ||
        (session.accumulatedSeconds > 20 && session.accumulatedSeconds % 10 === 0)
      ) {
        flushListeningSession();
      }
    }, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, [isPlaying, currentTrack?.id, flushListeningSession]);

  const simulateWeeklyAuraData = useCallback(() => {
    const seedPool = [
      ...indonesiaTrending,
      ...featuredTracks,
      ...viralTracks,
      ...indieRnbTracks,
    ];
    const simulated = generateSimulatedWeeklyHistory(seedPool);
    setListeningHistory(simulated);
    saveListeningHistory(simulated);
    pushToast('Data simulasi Weekly Aura minggu ini dibuat', 'success');
  }, [featuredTracks, indieRnbTracks, indonesiaTrending, pushToast, viralTracks]);

  const clearYtFade = useCallback((deckIdx: 0 | 1) => {
    const timer = ytFadeTimersRef.current[deckIdx];
    if (timer !== null) {
      window.clearInterval(timer);
      ytFadeTimersRef.current[deckIdx] = null;
    }
    ytFadingInPendingRef.current[deckIdx] = null;
  }, []);

  const clearHtml5Fade = useCallback((slotIdx: 0 | 1) => {
    const timer = html5FadeTimersRef.current[slotIdx];
    if (timer !== null) {
      window.clearInterval(timer);
      html5FadeTimersRef.current[slotIdx] = null;
    }
  }, []);

  const applyYtDeckGain = useCallback((deckIdx: 0 | 1, gain01: number) => {
    ytFadeGainRef.current[deckIdx] = Math.max(0, Math.min(1, gain01));
    const player = ytPlayersRef.current[deckIdx];
    if (!player || !ytReadyRef.current[deckIdx]) return;
    try {
      const baseVol = isMutedRef.current ? 0 : volumeRef.current;
      const effective = Math.max(0, Math.min(1, ytFadeGainRef.current[deckIdx])) * baseVol;
      player.setVolume(Math.round(effective * 100));
      if (effective <= 0.001) {
        player.mute();
      } else {
        player.unMute();
      }
    } catch {
      // Ignore if YT player not ready
    }
  }, []);

  const applyHtml5SlotGain = useCallback((slotIdx: 0 | 1, gain01: number) => {
    html5FadeGainRef.current[slotIdx] = Math.max(0, Math.min(1, gain01));
    const audio = html5PoolRef.current[slotIdx];
    if (!audio) return;
    const baseVol = isMutedRef.current ? 0 : volumeRef.current;
    audio.volume = Math.max(0, Math.min(1, html5FadeGainRef.current[slotIdx])) * baseVol;
  }, []);

  const fadeOutYtDeck = useCallback(
    (deckIdx: 0 | 1, durationMs: number) => {
      clearYtFade(deckIdx);
      const player = ytPlayersRef.current[deckIdx];
      if (!player || !ytReadyRef.current[deckIdx]) return;

      if (durationMs <= 60) {
        try {
          player.pauseVideo();
        } catch {
          // Ignore
        }
        applyYtDeckGain(deckIdx, 1);
        return;
      }

      const startGain = ytFadeGainRef.current[deckIdx] || 1;
      const startedAt = Date.now();
      ytFadeTimersRef.current[deckIdx] = window.setInterval(() => {
        const elapsed = Date.now() - startedAt;
        const progress = Math.min(1, elapsed / durationMs);
        const gain = startGain * Math.cos(progress * Math.PI * 0.5);
        applyYtDeckGain(deckIdx, gain);

        if (progress >= 1) {
          clearYtFade(deckIdx);
          try {
            ytPlayersRef.current[deckIdx]?.pauseVideo();
          } catch {
            // Ignore
          }
          applyYtDeckGain(deckIdx, 1);
        }
      }, 50);
    },
    [applyYtDeckGain, clearYtFade]
  );

  const fadeInYtDeck = useCallback(
    (deckIdx: 0 | 1, durationMs: number) => {
      clearYtFade(deckIdx);
      if (durationMs <= 60) {
        applyYtDeckGain(deckIdx, 1);
        return;
      }

      applyYtDeckGain(deckIdx, 0.03);
      const startedAt = Date.now();
      ytFadeTimersRef.current[deckIdx] = window.setInterval(() => {
        const elapsed = Date.now() - startedAt;
        const progress = Math.min(1, elapsed / durationMs);
        const gain = Math.sin(progress * Math.PI * 0.5);
        applyYtDeckGain(deckIdx, gain);

        if (progress >= 1) {
          clearYtFade(deckIdx);
          applyYtDeckGain(deckIdx, 1);
        }
      }, 50);
    },
    [applyYtDeckGain, clearYtFade]
  );

  const fadeOutHtml5Slot = useCallback(
    (slotIdx: 0 | 1, durationMs: number) => {
      clearHtml5Fade(slotIdx);
      const audio = html5PoolRef.current[slotIdx];
      if (!audio) return;

      if (durationMs <= 60 || audio.paused) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        applyHtml5SlotGain(slotIdx, 1);
        return;
      }

      const startGain = html5FadeGainRef.current[slotIdx] || 1;
      const startedAt = Date.now();
      html5FadeTimersRef.current[slotIdx] = window.setInterval(() => {
        const elapsed = Date.now() - startedAt;
        const progress = Math.min(1, elapsed / durationMs);
        const gain = startGain * Math.cos(progress * Math.PI * 0.5);
        applyHtml5SlotGain(slotIdx, gain);

        if (progress >= 1) {
          clearHtml5Fade(slotIdx);
          const target = html5PoolRef.current[slotIdx];
          if (target) {
            target.pause();
            target.removeAttribute('src');
            target.load();
          }
          applyHtml5SlotGain(slotIdx, 1);
        }
      }, 50);
    },
    [applyHtml5SlotGain, clearHtml5Fade]
  );

  const fadeInHtml5Slot = useCallback(
    (slotIdx: 0 | 1, durationMs: number) => {
      clearHtml5Fade(slotIdx);
      if (durationMs <= 60) {
        applyHtml5SlotGain(slotIdx, 1);
        return;
      }

      applyHtml5SlotGain(slotIdx, 0.03);
      const startedAt = Date.now();
      html5FadeTimersRef.current[slotIdx] = window.setInterval(() => {
        const elapsed = Date.now() - startedAt;
        const progress = Math.min(1, elapsed / durationMs);
        const gain = Math.sin(progress * Math.PI * 0.5);
        applyHtml5SlotGain(slotIdx, gain);

        if (progress >= 1) {
          clearHtml5Fade(slotIdx);
          applyHtml5SlotGain(slotIdx, 1);
        }
      }, 50);
    },
    [applyHtml5SlotGain, clearHtml5Fade]
  );

  const advanceQueueOnEndOrSkipRef = useRef<() => void>(() => {});
  const startPlaybackRef = useRef<
    (
      track: Track,
      isAutoRecovery?: boolean,
      transitionMode?: 'direct' | 'skip' | 'auto',
      startSeconds?: number
    ) => Promise<void>
  >(async () => {});

  const runMoodShuffleRef = useRef<
    (anchorTrack: Track, sourceQueueIds: string[], curIdx: number, showToast?: boolean) => Promise<void>
  >(async () => {});

  const startPlaybackForTrack = useCallback(
    async (
      track: Track,
      isAutoRecovery = false,
      transitionMode: 'direct' | 'skip' | 'auto' = 'direct',
      startSeconds = 0
    ) => {
      const reqSeq = ++playRequestSeqRef.current;
      userInitiatedPauseRef.current = false;
      trackEndedRef.current = false;
      crossfadeTriggeredSeqRef.current = -1;
      fallbackAttemptIndexRef.current = 0;
      if (!isAutoRecovery) {
        notifyTrackPlayStart();
        consecutiveErrorSkipsRef.current = 0;
      }
      const safeStart = startSeconds > 0 && Number.isFinite(startSeconds) ? startSeconds : 0;
      pendingInitialSeekRef.current = safeStart > 0 ? { seq: reqSeq, seconds: safeStart } : null;

      if (isMoodShuffleRef.current && !isAutoRecovery) {
        const q = queueIdsRef.current;
        const idx = getResolvedCurrentIndex(q, track.id);
        void runMoodShuffleRef.current(track, q, idx, false);
      }

      const prevEngine = activeEngineRef.current;
      const prevYtDeck = activeYtDeckRef.current;
      const prevHtml5Slot = activeHtml5SlotRef.current;

      const cfSeconds = crossfadeDurationRef.current;
      const shouldCrossfade = !isAutoRecovery && cfSeconds > 0 && isPlayingRef.current;
      const fadeOutMs = !shouldCrossfade
        ? 0
        : transitionMode === 'auto'
          ? cfSeconds * 1000
          : Math.min(cfSeconds * 1000, 1600);
      const fadeInMs = !shouldCrossfade
        ? 0
        : transitionMode === 'auto'
          ? cfSeconds * 1000
          : Math.min(cfSeconds * 1000, 1400);

      currentTrackIdRef.current = track.id;
      setCurrentTrackId(track.id);
      setCurrentTime(safeStart);
      const hasFullMetaDuration =
        Number.isFinite(track.duration) &&
        track.duration > 35 &&
        !isPreviewAudioUrl(track.audioUrl);
      setDuration(hasFullMetaDuration ? track.duration : 0);
      setIsBuffering(true);

      // Local MP3s play directly via HTML5 <audio> pool
      if (track.sourceType === 'local') {
        const nextSlot: 0 | 1 =
          prevEngine === 'html5' ? (prevHtml5Slot === 0 ? 1 : 0) : prevHtml5Slot;
        const incomingAudio = html5PoolRef.current[nextSlot];

        activeEngineRef.current = 'html5';
        setActiveEngine('html5');
        activeHtml5SlotRef.current = nextSlot;
        pendingYtVideoIdsRef.current = [null, null];

        // Ensure no lingering 3rd track keeps playing if user skips rapidly
        const otherYtDeck: 0 | 1 = prevYtDeck === 0 ? 1 : 0;
        fadeOutYtDeck(otherYtDeck, 0);
        if (prevEngine === 'youtube') {
          fadeOutYtDeck(prevYtDeck, fadeOutMs);
        } else {
          fadeOutYtDeck(prevYtDeck, 0);
        }
        if (prevEngine === 'html5' && prevHtml5Slot !== nextSlot) {
          fadeOutHtml5Slot(prevHtml5Slot, fadeOutMs);
        }

        clearHtml5Fade(nextSlot);
        if (!incomingAudio || !track.audioUrl) {
          setIsBuffering(false);
          setIsPlaying(false);
          return;
        }

        try {
          applyHtml5SlotGain(nextSlot, fadeInMs > 0 ? 0.03 : 1);
          incomingAudio.src = track.audioUrl;
          attachAudioElementToEqualizer(incomingAudio, track.audioUrl);
          incomingAudio.playbackRate = playbackRateRef.current;
          (incomingAudio as HTMLAudioElement & { preservesPitch?: boolean; mozPreservesPitch?: boolean; webkitPreservesPitch?: boolean }).preservesPitch = preservesPitchRef.current;
          (incomingAudio as HTMLAudioElement & { mozPreservesPitch?: boolean }).mozPreservesPitch = preservesPitchRef.current;
          (incomingAudio as HTMLAudioElement & { webkitPreservesPitch?: boolean }).webkitPreservesPitch = preservesPitchRef.current;
          incomingAudio.load();
          if (safeStart > 0) {
            incomingAudio.currentTime = safeStart;
          }
          resumeEqualizerAudioContext();
          await incomingAudio.play();
          if (safeStart > 0 && Math.abs(incomingAudio.currentTime - safeStart) > 1.2) {
            incomingAudio.currentTime = safeStart;
          }
          pendingInitialSeekRef.current = null;
          if (playRequestSeqRef.current === reqSeq) {
            setIsPlaying(true);
            setIsBuffering(false);
            consecutiveErrorSkipsRef.current = 0;
            fadeInHtml5Slot(nextSlot, fadeInMs);
          }
        } catch {
          if (playRequestSeqRef.current === reqSeq) {
            setIsPlaying(false);
            setIsBuffering(false);
          }
        }
        return;
      }

      // Online tracks (including Search Results): ALWAYS resolve full stream via YouTube first,
      // never playing a 30s previewUrl unless all full-stream resolvers fail.
      const resolved = await resolveFullStream(track);
      if (playRequestSeqRef.current !== reqSeq) return;

      const videoId = resolved.videoId;
      if (videoId) {
        setTrackRegistry((prev) => {
          const existing = prev[track.id];
          const nextDuration =
            resolved.duration && resolved.duration > 45
              ? resolved.duration
              : existing?.duration || track.duration;
          return {
            ...prev,
            [track.id]: {
              ...(existing || track),
              videoId,
              duration: nextDuration,
              isPreview: false,
            },
          };
        });
        if (resolved.duration && resolved.duration > 45) {
          setDuration(resolved.duration);
        }

        const candidateDeck: 0 | 1 =
          prevEngine === 'youtube' ? (prevYtDeck === 0 ? 1 : 0) : prevYtDeck;
        const nextDeck: 0 | 1 =
          ytReadyRef.current[candidateDeck] || !ytReadyRef.current[prevYtDeck]
            ? candidateDeck
            : prevYtDeck;

        activeEngineRef.current = 'youtube';
        setActiveEngine('youtube');
        activeYtDeckRef.current = nextDeck;
        setActiveYtDeck(nextDeck);

        // Silence older HTML5 slot or fade out active HTML5 slot when cross-fading across engines
        const otherHtml5Slot: 0 | 1 = prevHtml5Slot === 0 ? 1 : 0;
        fadeOutHtml5Slot(otherHtml5Slot, 0);
        if (prevEngine === 'html5') {
          fadeOutHtml5Slot(prevHtml5Slot, fadeOutMs);
        } else {
          fadeOutHtml5Slot(prevHtml5Slot, 0);
        }

        if (prevEngine === 'youtube' && prevYtDeck !== nextDeck) {
          fadeOutYtDeck(prevYtDeck, fadeOutMs);
        }

        clearYtFade(nextDeck);

        const ytLoadArg = safeStart > 0 ? { videoId, startSeconds: safeStart } : videoId;
        if (ytReadyRef.current[nextDeck] && ytPlayersRef.current[nextDeck]) {
          pendingYtVideoIdsRef.current[nextDeck] = null;
          if (fadeInMs > 0) {
            applyYtDeckGain(nextDeck, 0.03);
            ytFadingInPendingRef.current[nextDeck] = fadeInMs;
          } else {
            applyYtDeckGain(nextDeck, 1);
            ytFadingInPendingRef.current[nextDeck] = null;
          }
          ytPlayersRef.current[nextDeck]!.loadVideoById(ytLoadArg);
        } else {
          pendingYtVideoIdsRef.current[nextDeck] = ytLoadArg;
          ytFadingInPendingRef.current[nextDeck] = fadeInMs > 0 ? fadeInMs : null;
          loadYouTubeIframeApi();
        }
        return;
      }

      // Fallback HTML5 <audio>: full JioSaavn stream or 30s previewUrl as absolute last resort
      const nextSlot: 0 | 1 =
        prevEngine === 'html5' ? (prevHtml5Slot === 0 ? 1 : 0) : prevHtml5Slot;
      const incomingAudio = html5PoolRef.current[nextSlot];

      activeEngineRef.current = 'html5';
      setActiveEngine('html5');
      activeHtml5SlotRef.current = nextSlot;
      pendingYtVideoIdsRef.current = [null, null];

      const otherYtDeck: 0 | 1 = prevYtDeck === 0 ? 1 : 0;
      fadeOutYtDeck(otherYtDeck, 0);
      if (prevEngine === 'youtube') {
        fadeOutYtDeck(prevYtDeck, fadeOutMs);
      } else {
        fadeOutYtDeck(prevYtDeck, 0);
      }
      if (prevEngine === 'html5' && prevHtml5Slot !== nextSlot) {
        fadeOutHtml5Slot(prevHtml5Slot, fadeOutMs);
      }

      const srcUrl = resolved.audioUrl || track.audioUrl || track.fallbackAudioUrls?.[0];
      clearHtml5Fade(nextSlot);
      if (!incomingAudio || !srcUrl) {
        setIsBuffering(false);
        setIsPlaying(false);
        return;
      }

      if (resolved.isPreviewFallback) {
        setTrackRegistry((prev) => {
          const existing = prev[track.id];
          return {
            ...prev,
            [track.id]: { ...(existing || track), isPreview: true },
          };
        });
      }

      try {
        applyHtml5SlotGain(nextSlot, fadeInMs > 0 ? 0.03 : 1);
        incomingAudio.src = srcUrl;
        attachAudioElementToEqualizer(incomingAudio, srcUrl);
        incomingAudio.playbackRate = playbackRateRef.current;
        (incomingAudio as HTMLAudioElement & { preservesPitch?: boolean; mozPreservesPitch?: boolean; webkitPreservesPitch?: boolean }).preservesPitch = preservesPitchRef.current;
        (incomingAudio as HTMLAudioElement & { mozPreservesPitch?: boolean }).mozPreservesPitch = preservesPitchRef.current;
        (incomingAudio as HTMLAudioElement & { webkitPreservesPitch?: boolean }).webkitPreservesPitch = preservesPitchRef.current;
        incomingAudio.load();
        if (safeStart > 0) {
          incomingAudio.currentTime = safeStart;
        }
        resumeEqualizerAudioContext();
        await incomingAudio.play();
        if (safeStart > 0 && Math.abs(incomingAudio.currentTime - safeStart) > 1.2) {
          incomingAudio.currentTime = safeStart;
        }
        pendingInitialSeekRef.current = null;
        if (playRequestSeqRef.current === reqSeq) {
          setIsPlaying(true);
          setIsBuffering(false);
          consecutiveErrorSkipsRef.current = 0;
          fadeInHtml5Slot(nextSlot, fadeInMs);
        }
      } catch {
        if (playRequestSeqRef.current === reqSeq) {
          setIsPlaying(false);
          setIsBuffering(false);
        }
      }
    },
    [
      applyHtml5SlotGain,
      applyYtDeckGain,
      clearHtml5Fade,
      clearYtFade,
      fadeInHtml5Slot,
      fadeOutHtml5Slot,
      fadeOutYtDeck,
      getResolvedCurrentIndex,
      notifyTrackPlayStart,
    ]
  );

  startPlaybackRef.current = startPlaybackForTrack;

  const triggerEndOfTrackCrossfade = useCallback(() => {
    if (crossfadeTriggeredSeqRef.current === playRequestSeqRef.current) return;
    if (sleepTimerModeRef.current === 'end_of_track') return;
    if (loopModeRef.current === 'one') return;

    const q = queueIdsRef.current;
    const curId = currentTrackIdRef.current;
    if (!curId || q.length === 0) return;

    const idx = getResolvedCurrentIndex(q, curId);
    let nextIdx = -1;
    if (idx !== -1 && idx + 1 < q.length) {
      nextIdx = idx + 1;
    } else if (loopModeRef.current === 'all' && q.length > 0) {
      nextIdx = 0;
    }

    const nextId = nextIdx !== -1 ? q[nextIdx] : undefined;
    if (!nextId || nextId === curId) return;
    const nextTrack = trackRegistryRef.current[nextId];
    if (!nextTrack) return;

    if (!acquireTransitionLock(1500)) return;
    crossfadeTriggeredSeqRef.current = playRequestSeqRef.current;
    currentIndexRef.current = nextIdx;
    setCurrentIndex(nextIdx);
    currentTrackIdRef.current = nextTrack.id;
    startPlaybackRef.current(nextTrack, false, 'auto');
  }, [acquireTransitionLock, getResolvedCurrentIndex]);

  useEffect(() => {
    advanceQueueOnEndOrSkipRef.current = () => {
      if (sleepTimerModeRef.current === 'end_of_track') {
        sleepTimerModeRef.current = 'off';
        sleepTimerEndAtRef.current = null;
        setSleepTimerMode('off');
        setSleepTimerRemaining(null);
        userInitiatedPauseRef.current = true;
        trackEndedRef.current = false;
        setIsPlaying(false);
        setIsBuffering(false);
        pushToast('Sleep timer selesai — pemutaran dijeda', 'info');
        return;
      }

      const mode = loopModeRef.current;
      const q = queueIdsRef.current;
      const curId = currentTrackIdRef.current;

      if (mode === 'one' && curId) {
        userInitiatedPauseRef.current = false;
        trackEndedRef.current = false;
        if (activeEngineRef.current === 'youtube') {
          const deck = ytPlayersRef.current[activeYtDeckRef.current];
          if (deck) {
            lastManualSeekAtRef.current = Date.now();
            setCurrentTime(0);
            deck.seekTo(0, true);
            deck.playVideo();
            return;
          }
        }
        if (activeEngineRef.current === 'html5') {
          const audio = html5PoolRef.current[activeHtml5SlotRef.current];
          if (audio) {
            audio.currentTime = 0;
            audio.play().catch(() => {});
            return;
          }
        }
      }

      // 1.5s debounce/lock prevents duplicate YT.PlayerState.ENDED + HTML5 onEnded double-skips
      if (!acquireTransitionLock(1500)) return;

      const idx = getResolvedCurrentIndex(q, curId);
      if (idx !== -1 && idx + 1 < q.length) {
        const nextIdx = idx + 1;
        const nextTrack = trackRegistryRef.current[q[nextIdx]];
        if (nextTrack) {
          currentIndexRef.current = nextIdx;
          setCurrentIndex(nextIdx);
          currentTrackIdRef.current = nextTrack.id;
          startPlaybackRef.current(nextTrack, false, 'auto');
          return;
        }
      }

      if (mode === 'all' && q.length > 0) {
        const firstTrack = trackRegistryRef.current[q[0]];
        if (firstTrack) {
          currentIndexRef.current = 0;
          setCurrentIndex(0);
          currentTrackIdRef.current = firstTrack.id;
          startPlaybackRef.current(firstTrack, false, 'auto');
          return;
        }
      }

      if (isAutoplayEnabledRef.current && curId) {
        const currentTrackObj = trackRegistryRef.current[curId];
        if (currentTrackObj) {
          const anchorMood = detectTrackMood(currentTrackObj);
          setIsBuffering(true);
          const localPool = Object.values(trackRegistryRef.current);
          generateSmartRadioTracks(currentTrackObj, localPool)
            .then((radioTracks) => {
              const fresh = radioTracks.filter((t) => !queueIdsRef.current.includes(t.id));
              if (fresh.length > 0) {
                registerTracks(fresh);
                const orderedFresh = isShuffledRef.current
                  ? smartShuffleTracks(fresh, listeningHistoryRef.current, currentTrackObj)
                  : fresh;
                const newIds = orderedFresh.map((t) => t.id);
                const prevLen = queueIdsRef.current.length;
                const nextOrig = [...originalQueueIdsRef.current, ...fresh.map((t) => t.id)];
                const nextQ = [...queueIdsRef.current, ...newIds];
                originalQueueIdsRef.current = nextOrig;
                queueIdsRef.current = nextQ;
                setOriginalQueueIds(nextOrig);
                setQueueIds(nextQ);
                const nextId = newIds[0];
                const nextTrack = trackRegistryRef.current[nextId];
                if (nextTrack) {
                  currentIndexRef.current = prevLen;
                  setCurrentIndex(prevLen);
                  currentTrackIdRef.current = nextTrack.id;
                  startPlaybackRef.current(nextTrack, false, 'auto');
                  pushToast(
                    `Smart Radio (${anchorMood.label}): ${nextTrack.title}`,
                    'info'
                  );
                  return;
                }
              }
              trackEndedRef.current = true;
              userInitiatedPauseRef.current = true;
              setIsPlaying(false);
              setIsBuffering(false);
            })
            .catch(() => {
              trackEndedRef.current = true;
              userInitiatedPauseRef.current = true;
              setIsPlaying(false);
              setIsBuffering(false);
            });
          return;
        }
      }

      trackEndedRef.current = true;
      userInitiatedPauseRef.current = true;
      setIsPlaying(false);
      setIsBuffering(false);
    };
  }, [acquireTransitionLock, getResolvedCurrentIndex, pushToast, registerTracks]);

  // Initialize Dual YouTube IFrame Players (Deck 0 & Deck 1) ONCE using isolated slot elements
  useEffect(() => {
    let mounted = true;

    loadYouTubeIframeApi().then(() => {
      const YT = window.YT;
      if (!mounted || !YT?.Player) return;

      ([0, 1] as const).forEach((deckIdx) => {
        const host = ytDeckWrapperRefs.current[deckIdx];
        if (!host) return;

        const slot = document.createElement('div');
        host.innerHTML = '';
        host.appendChild(slot);

        const player = new YT.Player(slot, {
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            enablejsapi: 1,
            fs: 0,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            vq: networkModeRef.current === 'lite' ? 'small' : 'medium',
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (!mounted) return;
              ytPlayersRef.current[deckIdx] = event.target;
              ytReadyRef.current[deckIdx] = true;
              if (networkModeRef.current === 'lite') {
                try {
                  event.target.setPlaybackQuality?.('small');
                } catch {
                  // Ignore
                }
              }

              const pendingVid = pendingYtVideoIdsRef.current[deckIdx];
              if (
                activeEngineRef.current === 'youtube' &&
                activeYtDeckRef.current === deckIdx &&
                pendingVid
              ) {
                pendingYtVideoIdsRef.current[deckIdx] = null;
                const pendingFadeMs = ytFadingInPendingRef.current[deckIdx];
                applyYtDeckGain(deckIdx, pendingFadeMs ? 0.03 : 1);
                event.target.loadVideoById(pendingVid);
              } else {
                applyYtDeckGain(deckIdx, 1);
              }
            },
            onStateChange: (event) => {
              if (
                !mounted ||
                activeEngineRef.current !== 'youtube' ||
                activeYtDeckRef.current !== deckIdx
              ) {
                return;
              }
              const YTState = window.YT?.PlayerState;
              if (!YTState) return;

              if (event.data === YTState.BUFFERING) {
                setIsBuffering(true);
                if (networkModeRef.current === 'lite') {
                  try {
                    event.target.setPlaybackQuality?.('small');
                  } catch {
                    // Ignore
                  }
                }
              } else if (event.data === YTState.PLAYING) {
                userInitiatedPauseRef.current = false;
                trackEndedRef.current = false;
                setIsPlaying(true);
                setIsBuffering(false);
                consecutiveErrorSkipsRef.current = 0;
                try {
                  event.target.setPlaybackRate?.(playbackRateRef.current);
                } catch {
                  // Ignore YT rate sync error
                }
                if (networkModeRef.current === 'lite') {
                  try {
                    event.target.setPlaybackQuality?.('small');
                  } catch {
                    // Ignore
                  }
                }

                const pendingFadeMs = ytFadingInPendingRef.current[deckIdx];
                if (pendingFadeMs && pendingFadeMs > 0) {
                  ytFadingInPendingRef.current[deckIdx] = null;
                  fadeInYtDeck(deckIdx, pendingFadeMs);
                }

                const pendingSeek = pendingInitialSeekRef.current;
                if (pendingSeek && pendingSeek.seq === playRequestSeqRef.current) {
                  pendingInitialSeekRef.current = null;
                  try {
                    const curNow = event.target.getCurrentTime?.() || 0;
                    if (Math.abs(curNow - pendingSeek.seconds) > 1.5) {
                      lastManualSeekAtRef.current = Date.now();
                      setCurrentTime(pendingSeek.seconds);
                      event.target.seekTo(pendingSeek.seconds, true);
                    }
                  } catch {
                    // Ignore
                  }
                }

                try {
                  const dur = event.target.getDuration?.();
                  const cur = event.target.getCurrentTime?.();
                  if (Number.isFinite(dur) && dur > 0) {
                    setDuration(dur);
                    const activeId = currentTrackIdRef.current;
                    if (activeId && dur > 35) {
                      const roundedDur = Math.round(dur);
                      setTrackRegistry((prev) => {
                        const existing = prev[activeId];
                        if (!existing) return prev;
                        if (existing.duration === roundedDur && !existing.isPreview) return prev;
                        return {
                          ...prev,
                          [activeId]: {
                            ...existing,
                            duration: roundedDur,
                            isPreview: false,
                          },
                        };
                      });
                    }
                  }
                  if (
                    Number.isFinite(cur) &&
                    cur >= 0 &&
                    Date.now() - lastManualSeekAtRef.current > 350
                  ) {
                    setCurrentTime(cur);
                  }
                } catch {
                  // Ignore
                }
              } else if (event.data === YTState.PAUSED) {
                if (
                  !userInitiatedPauseRef.current &&
                  !trackEndedRef.current &&
                  isPlayingRef.current &&
                  currentTrackIdRef.current
                ) {
                  try {
                    event.target.playVideo();
                  } catch {
                    // Ignore YT background resume error
                  }
                  window.setTimeout(() => {
                    if (
                      mounted &&
                      activeEngineRef.current === 'youtube' &&
                      activeYtDeckRef.current === deckIdx &&
                      !userInitiatedPauseRef.current &&
                      !trackEndedRef.current &&
                      isPlayingRef.current
                    ) {
                      try {
                        if (event.target.getPlayerState?.() !== 1) {
                          event.target.playVideo();
                        }
                      } catch {
                        // Ignore
                      }
                    }
                  }, 100);
                  return;
                }
                setIsPlaying(false);
                setIsBuffering(false);
              } else if (event.data === YTState.ENDED) {
                trackEndedRef.current = true;
                userInitiatedPauseRef.current = true;
                advanceQueueOnEndOrSkipRef.current();
              }
            },
            onError: async () => {
              if (
                !mounted ||
                activeEngineRef.current !== 'youtube' ||
                activeYtDeckRef.current !== deckIdx
              ) {
                return;
              }
              const curId = currentTrackIdRef.current;
              const curTrack = curId ? trackRegistryRef.current[curId] : null;

              // Silent recovery 1: search an alternate full embeddable lyric/audio video for the same song
              if (curTrack && !ytAltTriedRef.current[curTrack.id]) {
                ytAltTriedRef.current[curTrack.id] = true;
                try {
                  const alts = await searchYouTubeTracks(
                    `${curTrack.title} ${curTrack.artist} lyrics`,
                    undefined,
                    6
                  );
                  const alt =
                    alts.find(
                      (a) => a.videoId && a.videoId !== curTrack.videoId && a.duration >= 45
                    ) || alts.find((a) => a.videoId && a.videoId !== curTrack.videoId);
                  if (alt?.videoId && currentTrackIdRef.current === curTrack.id) {
                    setTrackRegistry((prev) => ({
                      ...prev,
                      [curTrack.id]: {
                        ...curTrack,
                        videoId: alt.videoId,
                        duration: alt.duration >= 45 ? alt.duration : curTrack.duration,
                        isPreview: false,
                      },
                    }));
                    ytPlayersRef.current[deckIdx]?.loadVideoById(alt.videoId);
                    return;
                  }
                } catch {
                  // Continue to fallback
                }
              }

              // Silent recovery 2: fall back to direct full HTML5 audioUrl (or previewUrl only as final resort)
              if (curTrack?.audioUrl) {
                const slot = activeHtml5SlotRef.current;
                activeEngineRef.current = 'html5';
                setActiveEngine('html5');
                const audio = html5PoolRef.current[slot];
                if (audio) {
                  applyHtml5SlotGain(slot, 1);
                  audio.src = curTrack.audioUrl;
                  audio.load();
                  audio.play().catch(() => {
                    setIsPlaying(false);
                    setIsBuffering(false);
                  });
                  return;
                }
              }

              // Silent recovery 3: advance cleanly to next track (bounded)
              if (consecutiveErrorSkipsRef.current < 3) {
                consecutiveErrorSkipsRef.current += 1;
                const q = queueIdsRef.current;
                const idx = getResolvedCurrentIndex(q, curId);
                if (idx !== -1 && idx + 1 < q.length) {
                  const nextIdx = idx + 1;
                  const nextTrack = trackRegistryRef.current[q[nextIdx]];
                  if (nextTrack) {
                    currentIndexRef.current = nextIdx;
                    setCurrentIndex(nextIdx);
                    startPlaybackRef.current(nextTrack, true, 'direct');
                    return;
                  }
                }
              }

              setIsPlaying(false);
              setIsBuffering(false);
            },
          },
        });

        ytPlayersRef.current[deckIdx] = player;
      });
    });

    return () => {
      mounted = false;
      ([0, 1] as const).forEach((deckIdx) => {
        clearYtFade(deckIdx);
        try {
          ytPlayersRef.current[deckIdx]?.destroy?.();
        } catch {
          // Ignore cleanup errors
        }
        ytPlayersRef.current[deckIdx] = null;
        ytReadyRef.current[deckIdx] = false;
      });
    };
  }, [applyHtml5SlotGain, applyYtDeckGain, clearYtFade, fadeInYtDeck, getResolvedCurrentIndex]);

  // Active 200ms polling loop for active YouTube deck currentTime, duration, synced lyrics & auto cross-fade
  useEffect(() => {
    if (activeEngine !== 'youtube' || (!isPlaying && !isBuffering)) return;

    const timer = window.setInterval(() => {
      const deckIdx = activeYtDeckRef.current;
      const player = ytPlayersRef.current[deckIdx];
      if (!player || !ytReadyRef.current[deckIdx] || activeEngineRef.current !== 'youtube') return;

      try {
        const state = player.getPlayerState?.();
        const YTState = window.YT?.PlayerState;
        if (YTState && state === YTState.PLAYING) {
          setIsPlaying(true);
          setIsBuffering(false);

          const pendingFadeMs = ytFadingInPendingRef.current[deckIdx];
          if (pendingFadeMs && pendingFadeMs > 0) {
            ytFadingInPendingRef.current[deckIdx] = null;
            fadeInYtDeck(deckIdx, pendingFadeMs);
          }
        }

        const dur = player.getDuration?.();
        if (Number.isFinite(dur) && dur > 0) {
          setDuration(dur);
          const activeId = currentTrackIdRef.current;
          if (activeId && dur > 35) {
            const roundedDur = Math.round(dur);
            setTrackRegistry((prev) => {
              const existing = prev[activeId];
              if (!existing) return prev;
              if (existing.duration === roundedDur && !existing.isPreview) return prev;
              return {
                ...prev,
                [activeId]: {
                  ...existing,
                  duration: roundedDur,
                  isPreview: false,
                },
              };
            });
          }
        }

        const cur = player.getCurrentTime?.();
        if (
          Number.isFinite(cur) &&
          cur >= 0 &&
          Date.now() - lastManualSeekAtRef.current > 350
        ) {
          setCurrentTime(cur);

          const cf = crossfadeDurationRef.current;
          if (
            cf > 0 &&
            YTState &&
            state === YTState.PLAYING &&
            Number.isFinite(dur) &&
            dur >= cf * 2.2 &&
            dur - cur <= cf &&
            dur - cur > 0.25
          ) {
            triggerEndOfTrackCrossfade();
          }
        }
      } catch {
        // Ignore polling errors
      }
    }, 200);

    return () => window.clearInterval(timer);
  }, [activeEngine, isPlaying, isBuffering, fadeInYtDeck, triggerEndOfTrackCrossfade]);

  // Bind Root DOM-Mounted Dual HTML5 <audio> Pool (Slot 0 & Slot 1) — never paused or reset on visibilitychange / pagehide
  useEffect(() => {
    const cleanups: Array<() => void> = [];

    ([0, 1] as const).forEach((slotIdx) => {
      const domAudio =
        slotIdx === 0 ? html5ElementSlot0Ref.current : html5ElementSlot1Ref.current;
      const audio = domAudio || new Audio();
      audio.preload = 'auto';
      audio.setAttribute('playsinline', '');
      audio.volume = isMutedRef.current ? 0 : volumeRef.current;
      html5PoolRef.current[slotIdx] = audio;

      const isActiveSlot = () =>
        activeEngineRef.current === 'html5' && activeHtml5SlotRef.current === slotIdx;

      const handleTimeUpdate = () => {
        if (!isActiveSlot()) return;
        const cur = audio.currentTime || 0;
        const dur = audio.duration;
        setCurrentTime(cur);

        const cf = crossfadeDurationRef.current;
        if (
          cf > 0 &&
          !audio.paused &&
          Number.isFinite(dur) &&
          dur >= cf * 2.2 &&
          dur - cur <= cf &&
          dur - cur > 0.25
        ) {
          triggerEndOfTrackCrossfade();
        }
      };

      const handleLoadedMetadata = () => {
        if (!isActiveSlot()) return;
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setDuration(audio.duration);
        }
      };

      const handlePlay = () => {
        if (!isActiveSlot()) return;
        userInitiatedPauseRef.current = false;
        trackEndedRef.current = false;
      };

      const handlePlaying = () => {
        if (!isActiveSlot()) return;
        userInitiatedPauseRef.current = false;
        trackEndedRef.current = false;
        setIsPlaying(true);
        setIsBuffering(false);
      };

      const handlePause = () => {
        if (!isActiveSlot()) return;
        if (
          !userInitiatedPauseRef.current &&
          !trackEndedRef.current &&
          isPlayingRef.current &&
          currentTrackIdRef.current &&
          !audio.ended
        ) {
          resumeEqualizerAudioContext();
          audio.play().catch(() => {});
          return;
        }
        setIsPlaying(false);
      };

      const handleWaiting = () => {
        if (!isActiveSlot()) return;
        setIsBuffering(true);
        notifyPlayerStallEvent();
      };

      const handleStalled = () => {
        if (!isActiveSlot()) return;
        notifyPlayerStallEvent();
      };

      const handleCanPlay = () => {
        if (!isActiveSlot()) return;
        setIsBuffering(false);
      };

      const handleEnded = () => {
        if (!isActiveSlot()) return;
        trackEndedRef.current = true;
        userInitiatedPauseRef.current = true;
        advanceQueueOnEndOrSkipRef.current();
      };

      const handleError = () => {
        if (!isActiveSlot()) return;
        const curId = currentTrackIdRef.current;
        const curTrack = curId ? trackRegistryRef.current[curId] : null;
        const fallbacks = curTrack?.fallbackAudioUrls || [];
        const nextIdx = fallbackAttemptIndexRef.current;
        if (fallbacks[nextIdx]) {
          fallbackAttemptIndexRef.current = nextIdx + 1;
          audio.src = fallbacks[nextIdx];
          audio.load();
          audio.play().catch(() => {
            setIsPlaying(false);
            setIsBuffering(false);
          });
          return;
        }
        setIsPlaying(false);
        setIsBuffering(false);
      };

      audio.addEventListener('timeupdate', handleTimeUpdate);
      audio.addEventListener('loadedmetadata', handleLoadedMetadata);
      audio.addEventListener('play', handlePlay);
      audio.addEventListener('playing', handlePlaying);
      audio.addEventListener('pause', handlePause);
      audio.addEventListener('waiting', handleWaiting);
      audio.addEventListener('stalled', handleStalled);
      audio.addEventListener('canplay', handleCanPlay);
      audio.addEventListener('ended', handleEnded);
      audio.addEventListener('error', handleError);

      cleanups.push(() => {
        clearHtml5Fade(slotIdx);
        audio.pause();
        audio.src = '';
        audio.removeEventListener('timeupdate', handleTimeUpdate);
        audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
        audio.removeEventListener('play', handlePlay);
        audio.removeEventListener('playing', handlePlaying);
        audio.removeEventListener('pause', handlePause);
        audio.removeEventListener('waiting', handleWaiting);
        audio.removeEventListener('stalled', handleStalled);
        audio.removeEventListener('canplay', handleCanPlay);
        audio.removeEventListener('ended', handleEnded);
        audio.removeEventListener('error', handleError);
        html5PoolRef.current[slotIdx] = null;
      });
    });

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [clearHtml5Fade, notifyPlayerStallEvent, triggerEndOfTrackCrossfade]);

  // Sync live volume & mute across both decks and pools (scaling any ongoing cross-fade cleanly)
  useEffect(() => {
    ([0, 1] as const).forEach((idx) => {
      applyHtml5SlotGain(idx, html5FadeGainRef.current[idx]);
      applyYtDeckGain(idx, ytFadeGainRef.current[idx]);
    });
  }, [volume, isMuted, applyHtml5SlotGain, applyYtDeckGain]);

  // Sync live playbackRate & preservesPitch across HTML5 audio pool and YouTube decks
  useEffect(() => {
    ([0, 1] as const).forEach((idx) => {
      const audio = html5PoolRef.current[idx];
      if (audio) {
        audio.playbackRate = playbackRate;
        const pitchAudio = audio as HTMLAudioElement & {
          preservesPitch?: boolean;
          mozPreservesPitch?: boolean;
          webkitPreservesPitch?: boolean;
        };
        pitchAudio.preservesPitch = preservesPitch;
        pitchAudio.mozPreservesPitch = preservesPitch;
        pitchAudio.webkitPreservesPitch = preservesPitch;
      }
      const ytPlayer = ytPlayersRef.current[idx];
      if (ytPlayer && ytReadyRef.current[idx]) {
        try {
          ytPlayer.setPlaybackRate?.(playbackRate);
        } catch {
          // Ignore YT rate error
        }
      }
    });
  }, [playbackRate, preservesPitch]);

  const playTrack = useCallback(
    (
      track: Track,
      contextTracks?: Track[],
      options?: { preserveOrder?: boolean; fromSearch?: boolean }
    ) => {
      releaseTransitionLock();

      if (track.id === currentTrackIdRef.current && !contextTracks && !options?.fromSearch) {
        const deckIdx = activeYtDeckRef.current;
        const ytPlayer = ytPlayersRef.current[deckIdx];
        if (activeEngineRef.current === 'youtube' && ytReadyRef.current[deckIdx] && ytPlayer) {
          if (isPlayingRef.current) {
            userInitiatedPauseRef.current = true;
            trackEndedRef.current = false;
            isPlayingRef.current = false;
            setIsPlaying(false);
            setIsBuffering(false);
            syncPlaybackStateToNative(track, false, activeLyricLineRef.current, {
              durationSec: duration,
              positionSec: currentTimeRef.current,
            });
            ytPlayer.pauseVideo();
          } else {
            userInitiatedPauseRef.current = false;
            trackEndedRef.current = false;
            isPlayingRef.current = true;
            setIsPlaying(true);
            syncPlaybackStateToNative(track, true, activeLyricLineRef.current, {
              durationSec: duration,
              positionSec: currentTimeRef.current,
            });
            setIsBuffering(true);
            ytPlayer.playVideo();
          }
          return;
        }
        const slot = activeHtml5SlotRef.current;
        const audio = html5PoolRef.current[slot];
        if (activeEngineRef.current === 'html5' && audio?.src) {
          if (isPlayingRef.current) {
            userInitiatedPauseRef.current = true;
            trackEndedRef.current = false;
            isPlayingRef.current = false;
            setIsPlaying(false);
            setIsBuffering(false);
            syncPlaybackStateToNative(track, false, activeLyricLineRef.current, {
              durationSec: duration,
              positionSec: currentTimeRef.current,
            });
            audio.pause();
          } else {
            userInitiatedPauseRef.current = false;
            trackEndedRef.current = false;
            isPlayingRef.current = true;
            setIsPlaying(true);
            syncPlaybackStateToNative(track, true, activeLyricLineRef.current, {
              durationSec: duration,
              positionSec: currentTimeRef.current,
            });
            setIsBuffering(true);
            audio.play().catch(() => startPlaybackForTrack(track));
          }
          return;
        }
      }

      // Immediately start Foreground Service inside user-gesture when launching a track
      userInitiatedPauseRef.current = false;
      trackEndedRef.current = false;
      syncPlaybackStateToNative(track, true, '', {
        durationSec: track.duration || 0,
        positionSec: 0,
      });

      // Clicking a track already inside the visible Queue updates currentIndex in-place without scrambling
      if (!contextTracks && !options?.fromSearch && queueIdsRef.current.includes(track.id)) {
        registerTracks([track]);
        const idxInQueue = queueIdsRef.current.indexOf(track.id);
        currentIndexRef.current = idxInQueue;
        setCurrentIndex(idxInQueue);
        currentTrackIdRef.current = track.id;
        startPlaybackForTrack(track, false, 'skip');
        return;
      }

      ++moodMixSeqRef.current;
      smartRadioAbortRef.current?.abort();
      const radioSeq = ++smartRadioSeqRef.current;

      if (options?.fromSearch) {
        // IMPORTANT: When playing from Search Results, NEVER queue the other search results
        // (which often share the same title across unrelated genres). Queue ONLY the chosen track
        // and immediately generate a Spotify-style Smart Radio Queue in the background.
        registerTracks([track]);
        isShuffledRef.current = false;
        setIsShuffled(false);
        originalQueueIdsRef.current = [track.id];
        queueIdsRef.current = [track.id];
        setOriginalQueueIds([track.id]);
        setQueueIds([track.id]);
        currentIndexRef.current = 0;
        setCurrentIndex(0);
        currentTrackIdRef.current = track.id;
        startPlaybackForTrack(track, false, 'skip');

        const radioController = new AbortController();
        smartRadioAbortRef.current = radioController;
        const localPool = [
          ...indonesiaTrending,
          ...featuredTracks,
          ...viralTracks,
          ...indieRnbTracks,
          ...likedIds.map((id) => trackRegistryRef.current[id]).filter((t): t is Track => Boolean(t)),
        ];

        generateSmartRadioTracks(track, localPool, radioController.signal)
          .then((radioTracks) => {
            if (
              radioController.signal.aborted ||
              smartRadioSeqRef.current !== radioSeq ||
              currentTrackIdRef.current !== track.id ||
              radioTracks.length === 0
            ) {
              return;
            }
            registerTracks(radioTracks);
            const nextIds = [track.id, ...radioTracks.map((t) => t.id)];
            originalQueueIdsRef.current = nextIds;
            queueIdsRef.current = nextIds;
            setOriginalQueueIds(nextIds);
            setQueueIds(nextIds);
            currentIndexRef.current = 0;
            setCurrentIndex(0);
          })
          .catch(() => {
            // Silently ignore background radio generation failures; autoplay handles end-of-track
          });
        return;
      }

      if (contextTracks && contextTracks.length > 0) {
        // Explicit sequential queue (index 0, 1, 2, ...) matching Playlist / Shelf order
        registerTracks(contextTracks);
        const baseIds = Array.from(new Set(contextTracks.map((t) => t.id)));
        if (!baseIds.includes(track.id)) baseIds.unshift(track.id);
        const clickedIdx = baseIds.indexOf(track.id);

        isShuffledRef.current = false;
        setIsShuffled(false);
        originalQueueIdsRef.current = baseIds;
        queueIdsRef.current = baseIds;
        setOriginalQueueIds(baseIds);
        setQueueIds(baseIds);
        currentIndexRef.current = clickedIdx;
        setCurrentIndex(clickedIdx);
      } else {
        const globalPool = [
          track,
          ...indonesiaTrending,
          ...featuredTracks,
          ...viralTracks,
          ...indieRnbTracks,
        ];
        registerTracks(globalPool);
        const baseIds = Array.from(new Set(globalPool.map((t) => t.id)));
        const clickedIdx = baseIds.indexOf(track.id);

        isShuffledRef.current = false;
        setIsShuffled(false);
        originalQueueIdsRef.current = baseIds;
        queueIdsRef.current = baseIds;
        setOriginalQueueIds(baseIds);
        setQueueIds(baseIds);
        currentIndexRef.current = clickedIdx;
        setCurrentIndex(clickedIdx);
      }

      currentTrackIdRef.current = track.id;
      startPlaybackForTrack(track, false, 'skip');
    },
    [
      featuredTracks,
      indieRnbTracks,
      indonesiaTrending,
      likedIds,
      registerTracks,
      releaseTransitionLock,
      startPlaybackForTrack,
      syncPlaybackStateToNative,
      duration,
      viralTracks,
    ]
  );

  const playTrackAtTime = useCallback(
    (track: Track, startSeconds = 0) => {
      releaseTransitionLock();
      userInitiatedPauseRef.current = false;
      trackEndedRef.current = false;
      syncPlaybackStateToNative(track, true, '', {
        durationSec: track.duration || 0,
        positionSec: startSeconds,
      });
      smartRadioAbortRef.current?.abort();
      ++smartRadioSeqRef.current;
      const pool = [
        track,
        ...indonesiaTrending,
        ...featuredTracks,
        ...viralTracks,
        ...indieRnbTracks,
      ];
      registerTracks(pool);

      const baseIds = Array.from(new Set(pool.map((t) => t.id)));
      const idx = baseIds.indexOf(track.id);
      isShuffledRef.current = false;
      setIsShuffled(false);
      originalQueueIdsRef.current = baseIds;
      queueIdsRef.current = baseIds;
      setOriginalQueueIds(baseIds);
      setQueueIds(baseIds);
      currentIndexRef.current = idx;
      setCurrentIndex(idx);

      if (track.id === currentTrackIdRef.current) {
        const deckIdx = activeYtDeckRef.current;
        const ytPlayer = ytPlayersRef.current[deckIdx];
        if (activeEngineRef.current === 'youtube' && ytReadyRef.current[deckIdx] && ytPlayer) {
          lastManualSeekAtRef.current = Date.now();
          setCurrentTime(startSeconds);
          ytPlayer.seekTo(startSeconds, true);
          ytPlayer.playVideo();
          return;
        }
        const audio = html5PoolRef.current[activeHtml5SlotRef.current];
        if (activeEngineRef.current === 'html5' && audio?.src) {
          audio.currentTime = startSeconds;
          setCurrentTime(startSeconds);
          audio.play().catch(() => startPlaybackForTrack(track, false, 'skip', startSeconds));
          return;
        }
      }

      currentTrackIdRef.current = track.id;
      startPlaybackForTrack(track, false, 'skip', startSeconds);
    },
    [
      featuredTracks,
      indieRnbTracks,
      indonesiaTrending,
      registerTracks,
      releaseTransitionLock,
      startPlaybackForTrack,
      syncPlaybackStateToNative,
      viralTracks,
    ]
  );

  const togglePlayPause = useCallback(() => {
    triggerHaptic(12);
    if (!currentTrack) {
      const firstId = queueIds[0];
      const first =
        (firstId ? trackRegistry[firstId] : null) ||
        indonesiaTrending[0] ||
        featuredTracks[0] ||
        localTracks[0];
      if (first) {
        playTrack(
          first,
          indonesiaTrending.length
            ? indonesiaTrending
            : featuredTracks.length
              ? featuredTracks
              : localTracks
        );
      }
      return;
    }

    // Invoke native bridge synchronously inside user gesture so Android starts Foreground Service immediately
    const nextPlayingState = !isPlayingRef.current;
    userInitiatedPauseRef.current = !nextPlayingState;
    trackEndedRef.current = false;
    isPlayingRef.current = nextPlayingState;
    setIsPlaying(nextPlayingState);
    if (!nextPlayingState) {
      setIsBuffering(false);
    }
    syncPlaybackStateToNative(currentTrack, nextPlayingState, activeLyricLineRef.current, {
      durationSec: duration,
      positionSec: currentTimeRef.current,
    });

    const deckIdx = activeYtDeckRef.current;
    const ytPlayer = ytPlayersRef.current[deckIdx];
    if (activeEngineRef.current === 'youtube' && ytReadyRef.current[deckIdx] && ytPlayer) {
      if (!nextPlayingState) {
        ytPlayer.pauseVideo();
      } else {
        setIsBuffering(true);
        ytPlayer.playVideo();
      }
      return;
    }

    const audio = html5PoolRef.current[activeHtml5SlotRef.current];
    if (activeEngineRef.current === 'html5' && audio) {
      if (!nextPlayingState) {
        audio.pause();
      } else if (audio.src) {
        setIsBuffering(true);
        attachAudioElementToEqualizer(audio, audio.src);
        resumeEqualizerAudioContext();
        audio.play().catch(() => startPlaybackForTrack(currentTrack));
      } else {
        startPlaybackForTrack(currentTrack);
      }
      return;
    }

    startPlaybackForTrack(currentTrack);
  }, [
    currentTrack,
    duration,
    featuredTracks,
    indonesiaTrending,
    isPlaying,
    localTracks,
    playTrack,
    queueIds,
    startPlaybackForTrack,
    syncPlaybackStateToNative,
    trackRegistry,
  ]);

  const playNext = useCallback(() => {
    const queue = queueIdsRef.current;
    if (queue.length === 0) return;

    // 1.5s debounce / lock prevents double triggers from UI + onEnded / YT.PlayerState.ENDED
    if (!acquireTransitionLock(1500)) return;

    const curIdx = getResolvedCurrentIndex(queue, currentTrackIdRef.current);
    const nextIdx = curIdx === -1 ? 0 : (curIdx + 1) % queue.length;
    const nextTrack = trackRegistryRef.current[queue[nextIdx]];
    if (nextTrack) {
      currentIndexRef.current = nextIdx;
      setCurrentIndex(nextIdx);
      currentTrackIdRef.current = nextTrack.id;
      startPlaybackForTrack(nextTrack, false, 'skip');
    }
  }, [acquireTransitionLock, getResolvedCurrentIndex, startPlaybackForTrack]);

  const seekTo = useCallback(
    (seconds: number) => {
      const deckIdx = activeYtDeckRef.current;
      const ytPlayer = ytPlayersRef.current[deckIdx];
      if (activeEngineRef.current === 'youtube' && ytReadyRef.current[deckIdx] && ytPlayer) {
        const ytDur = ytPlayer.getDuration?.() || duration || 0;
        const maxVal = ytDur > 0 ? ytDur : seconds;
        const clamped = Math.max(0, Math.min(seconds, maxVal));
        lastManualSeekAtRef.current = Date.now();
        setCurrentTime(clamped);
        ytPlayer.seekTo(clamped, true);
        return;
      }

      const audio = html5PoolRef.current[activeHtml5SlotRef.current];
      if (!audio) return;
      const clamped = Math.max(0, Math.min(seconds, audio.duration || duration || 0));
      audio.currentTime = clamped;
      setCurrentTime(clamped);
    },
    [duration]
  );

  // Hi-Fi Audio Engine: Skip Silence detector via Web Audio AnalyserNode
  const silenceTicksRef = useRef(0);
  const lastSilenceSkipAtRef = useRef(0);

  useEffect(() => {
    if (!settings.skipSilence || !isPlaying || activeEngine !== 'html5') {
      silenceTicksRef.current = 0;
      return;
    }

    const timer = window.setInterval(() => {
      const dur = durationRef.current;
      const cur = currentTimeRef.current;
      if (!dur || dur <= 10 || cur <= 2 || cur >= dur - 2.5) {
        silenceTicksRef.current = 0;
        return;
      }
      const rms = sampleOutputRmsLevel();
      if (rms === null) {
        silenceTicksRef.current = 0;
        return;
      }
      if (rms < 0.0045) {
        silenceTicksRef.current += 1;
        const now = Date.now();
        if (silenceTicksRef.current >= 5 && now - lastSilenceSkipAtRef.current > 2500) {
          silenceTicksRef.current = 0;
          lastSilenceSkipAtRef.current = now;
          seekTo(Math.min(dur - 0.8, cur + 1.2));
        }
      } else {
        silenceTicksRef.current = 0;
      }
    }, 250);

    return () => window.clearInterval(timer);
  }, [activeEngine, isPlaying, seekTo, settings.skipSilence]);

  const playPrev = useCallback(() => {
    const deckIdx = activeYtDeckRef.current;
    const ytPlayer = ytPlayersRef.current[deckIdx];
    const audio = html5PoolRef.current[activeHtml5SlotRef.current];
    const elapsed =
      activeEngineRef.current === 'youtube' && ytReadyRef.current[deckIdx] && ytPlayer
        ? ytPlayer.getCurrentTime?.() ?? currentTimeRef.current
        : audio?.currentTime ?? currentTimeRef.current;

    if (elapsed > 3) {
      seekTo(0);
      return;
    }

    const queue = queueIdsRef.current;
    if (queue.length === 0) return;
    if (!acquireTransitionLock(1500)) return;

    const curIdx = getResolvedCurrentIndex(queue, currentTrackIdRef.current);
    const prevIdx = curIdx <= 0 ? queue.length - 1 : curIdx - 1;
    const prevTrack = trackRegistryRef.current[queue[prevIdx]];
    if (prevTrack) {
      currentIndexRef.current = prevIdx;
      setCurrentIndex(prevIdx);
      currentTrackIdRef.current = prevTrack.id;
      startPlaybackForTrack(prevTrack, false, 'skip');
    }
  }, [acquireTransitionLock, getResolvedCurrentIndex, seekTo, startPlaybackForTrack]);

  const togglePlayPauseRef = useRef(togglePlayPause);
  togglePlayPauseRef.current = togglePlayPause;
  const playPrevRef = useRef(playPrev);
  playPrevRef.current = playPrev;
  const playNextRef = useRef(playNext);
  playNextRef.current = playNext;
  const seekToRef = useRef(seekTo);
  seekToRef.current = seekTo;

  const setVolume = useCallback(
    (vol: number) => {
      const clamped = Math.max(0, Math.min(1, vol));
      setVolumeState(clamped);
      if (clamped > 0 && isMuted) {
        setIsMuted(false);
      }
    },
    [isMuted]
  );

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const runGeminiMoodShuffleFilter = useCallback(
    async (
      anchorTrack: Track,
      sourceQueueIds: string[],
      curIdx: number,
      showToast = false
    ) => {
      moodShuffleAbortRef.current?.abort();
      const controller = new AbortController();
      moodShuffleAbortRef.current = controller;

      const basePoolIds =
        originalQueueIdsRef.current.length > 0 ? originalQueueIdsRef.current : sourceQueueIds;
      const prefix =
        curIdx >= 0 && curIdx < sourceQueueIds.length
          ? sourceQueueIds.slice(0, curIdx + 1)
          : [anchorTrack.id];

      // Build candidate pool from remaining/original queue + curated feeds if small
      const seenCandidates = new Set<string>([anchorTrack.id]);
      const candidateTracks: Track[] = [];
      const addCandidateId = (id: string) => {
        if (seenCandidates.has(id)) return;
        const t = trackRegistryRef.current[id];
        if (!t) return;
        seenCandidates.add(id);
        candidateTracks.push(t);
      };

      const upcomingIds =
        curIdx >= 0 && curIdx < sourceQueueIds.length ? sourceQueueIds.slice(curIdx + 1) : [];
      upcomingIds.forEach(addCandidateId);
      basePoolIds.forEach(addCandidateId);
      if (candidateTracks.length < 6) {
        [
          ...indonesiaTrending,
          ...featuredTracks,
          ...viralTracks,
          ...indieRnbTracks,
        ].forEach((t) => {
          if (!seenCandidates.has(t.id)) {
            seenCandidates.add(t.id);
            candidateTracks.push(t);
          }
        });
      }

      if (candidateTracks.length === 0) {
        setMoodSessionProfile(null);
        return;
      }

      const limitedCandidates = candidateTracks.slice(0, 35);
      const cacheKey = `${anchorTrack.id}::${limitedCandidates
        .map((c) => c.id)
        .slice(0, 12)
        .join(',')}`;

      const applyFilteredQueue = (profile: MoodSessionProfile, matchedIds: string[]) => {
        if (!isMoodShuffleRef.current) return;
        const prefixSet = new Set(prefix);
        const dedupedMatches = matchedIds.filter((id) => id !== anchorTrack.id && !prefixSet.has(id));
        const fallbackMatches = limitedCandidates
          .map((t) => t.id)
          .filter((id) => id !== anchorTrack.id && !prefixSet.has(id) && !dedupedMatches.includes(id));
        const finalUpcoming =
          dedupedMatches.length > 0 ? dedupedMatches : fallbackMatches;

        const nextQueue = [...prefix, ...finalUpcoming];
        queueIdsRef.current = nextQueue;
        setQueueIds(nextQueue);
        const syncedIdx = nextQueue.indexOf(anchorTrack.id);
        currentIndexRef.current = syncedIdx;
        setCurrentIndex(syncedIdx);
        setMoodSessionProfile({ ...profile, matchedCount: finalUpcoming.length });
      };

      const cached = moodAnalysisCacheRef.current.get(cacheKey);
      if (cached) {
        applyFilteredQueue(cached.profile, cached.matchedTrackIds);
        if (showToast) {
          pushToast(
            `Mood Shuffle: ${cached.profile.moodProfile} (${cached.profile.tempoBpm} BPM)`,
            'success'
          );
        }
        return;
      }

      const buildClientSideMoodShuffle = (): {
        profile: MoodSessionProfile;
        matchedTrackIds: string[];
      } => {
        const anchorMood = detectTrackMood(anchorTrack).mood;
        const anchorArtistKey = getPrimaryArtistKey(anchorTrack.artist);
        const anchorAlbum = (anchorTrack.album || '').toLowerCase().trim();
        const anchorDuration = anchorTrack.duration || 210;
        const recentTrackIds = new Set(
          listeningHistoryRef.current.slice(-6).map((entry) => entry.trackId)
        );

        const moodMetaMap: Record<
          ReturnType<typeof detectTrackMood>['mood'],
          Omit<MoodSessionProfile, 'matchedCount'>
        > = {
          melancholic: {
            energy: 'low-medium',
            tempoBpm: 84,
            tempoLabel: 'Slow-Mid',
            moodProfile: 'Melancholic & Deep',
            summary: 'Alunan emosional dan reflektif yang selaras dengan nuansa lagu aktif.',
          },
          chill: {
            energy: 'medium',
            tempoBpm: 96,
            tempoLabel: 'Mid-tempo Chill',
            moodProfile: 'Late Night Chill',
            summary: 'Ritme hangat dan santai untuk mengalirkan suasana sesi dengar saat ini.',
          },
          upbeat: {
            energy: 'high',
            tempoBpm: 122,
            tempoLabel: 'Upbeat Groove',
            moodProfile: 'Euphoria & Groove',
            summary: 'Beat energik dan tempo dinamis yang seimbang dengan lagu yang sedang diputar.',
          },
          focus: {
            energy: 'low',
            tempoBpm: 78,
            tempoLabel: 'Calm & Steady',
            moodProfile: 'Deep Focus Flow',
            summary: 'Komposisi tenang dengan tempo stabil untuk menjaga ritme fokus tanpa distraksi.',
          },
        };

        const compatibleMoodPairs = new Set([
          'chill::melancholic',
          'melancholic::chill',
          'chill::focus',
          'focus::chill',
          'melancholic::focus',
          'focus::melancholic',
        ]);

        const scored = limitedCandidates
          .filter((t) => t.id !== anchorTrack.id)
          .map((track) => {
            let score = Math.random() * 14;
            const candMood = detectTrackMood(track).mood;
            if (candMood === anchorMood) {
              score += 55;
            } else if (compatibleMoodPairs.has(`${anchorMood}::${candMood}`)) {
              score += 22;
            }

            const candArtistKey = getPrimaryArtistKey(track.artist);
            if (anchorArtistKey && candArtistKey === anchorArtistKey) {
              score += 18;
            }
            if (anchorAlbum && (track.album || '').toLowerCase().trim() === anchorAlbum) {
              score += 10;
            }

            const durDiff = Math.abs((track.duration || anchorDuration) - anchorDuration);
            if (durDiff <= 45) score += 16;
            else if (durDiff <= 90) score += 8;

            if (!recentTrackIds.has(track.id)) {
              score += 6;
            }

            return { track, score };
          })
          .sort((a, b) => b.score - a.score);

        // Interleave slightly so consecutive tracks aren't only one artist when multiple fit the vibe
        const ordered: Track[] = [];
        const pool = [...scored];
        let lastArtist = anchorArtistKey;
        while (pool.length > 0) {
          const diffArtistIdx = pool.findIndex(
            (item, idx) => idx < 5 && getPrimaryArtistKey(item.track.artist) !== lastArtist
          );
          const pickIdx = diffArtistIdx >= 0 ? diffArtistIdx : 0;
          const [picked] = pool.splice(pickIdx, 1);
          ordered.push(picked.track);
          lastArtist = getPrimaryArtistKey(picked.track.artist);
        }

        const matchedTrackIds = ordered.map((t) => t.id);
        const meta = moodMetaMap[anchorMood];
        return {
          profile: {
            ...meta,
            matchedCount: matchedTrackIds.length,
          },
          matchedTrackIds,
        };
      };

      const applySmartFallback = () => {
        if (controller.signal.aborted || !isMoodShuffleRef.current) return;
        const localResult = buildClientSideMoodShuffle();
        moodAnalysisCacheRef.current.set(cacheKey, localResult);
        applyFilteredQueue(localResult.profile, localResult.matchedTrackIds);
        if (showToast) {
          pushToast(
            `Mood Shuffle aktif: ${localResult.profile.moodProfile} · ${localResult.profile.tempoBpm} BPM`,
            'success'
          );
        }
      };

      setIsMoodShuffleLoading(true);
      try {
        const recentSession = listeningHistoryRef.current
          .slice(-2)
          .map((h) => ({ title: h.title, artist: h.artist }));

        const res = await fetch('/api/gemini/mood-shuffle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            currentTrack: {
              id: anchorTrack.id,
              title: anchorTrack.title,
              artist: anchorTrack.artist,
              album: anchorTrack.album,
              duration: anchorTrack.duration,
            },
            candidateTracks: limitedCandidates.map((t) => ({
              id: t.id,
              title: t.title,
              artist: t.artist,
              album: t.album,
              duration: t.duration,
            })),
            sessionTracks: recentSession,
          }),
        });

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (!res.ok || !contentType.includes('application/json')) {
          applySmartFallback();
          return;
        }

        const payload = await res.json().catch(() => null);
        if (!payload || typeof payload !== 'object') {
          applySmartFallback();
          return;
        }

        if (controller.signal.aborted || !isMoodShuffleRef.current) return;

        const matchedTrackIds: string[] = Array.isArray(payload.matchedTrackIds)
          ? payload.matchedTrackIds
          : [];
        if (matchedTrackIds.length === 0) {
          applySmartFallback();
          return;
        }

        const profile: MoodSessionProfile = {
          energy: typeof payload.energy === 'string' ? payload.energy : 'medium',
          tempoBpm: Number.isFinite(payload.tempoBpm) ? payload.tempoBpm : 110,
          tempoLabel: typeof payload.tempoLabel === 'string' ? payload.tempoLabel : 'Mid-tempo',
          moodProfile: typeof payload.moodProfile === 'string' ? payload.moodProfile : 'Session Flow',
          summary:
            typeof payload.summary === 'string'
              ? payload.summary
              : 'Antrean disaring sesuai energi dan tempo sesi saat ini.',
          matchedCount: matchedTrackIds.length,
        };

        moodAnalysisCacheRef.current.set(cacheKey, { profile, matchedTrackIds });
        applyFilteredQueue(profile, matchedTrackIds);

        if (showToast) {
          pushToast(
            `Mood Shuffle aktif: ${profile.moodProfile} · ${profile.tempoBpm} BPM`,
            'success'
          );
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        applySmartFallback();
      } finally {
        if (moodShuffleAbortRef.current === controller) {
          setIsMoodShuffleLoading(false);
        }
      }
    },
    [featuredTracks, indieRnbTracks, indonesiaTrending, pushToast, viralTracks]
  );

  runMoodShuffleRef.current = runGeminiMoodShuffleFilter;

  const toggleMoodShuffle = useCallback(() => {
    const next = !isMoodShuffleRef.current;

    if (!next) {
      moodShuffleAbortRef.current?.abort();
      isMoodShuffleRef.current = false;
      setIsMoodShuffle(false);
      setIsMoodShuffleLoading(false);
      setMoodSessionProfile(null);

      const base =
        originalQueueIdsRef.current.length > 0 ? originalQueueIdsRef.current : queueIdsRef.current;
      const cur = currentTrackIdRef.current;
      const restored = [...base];
      queueIdsRef.current = restored;
      setQueueIds(restored);
      const nextIdx = cur ? restored.indexOf(cur) : -1;
      currentIndexRef.current = nextIdx;
      setCurrentIndex(nextIdx);
      pushToast('Mood Shuffle dimatikan — antrean penuh dipulihkan', 'info');
      return;
    }

    const curId = currentTrackIdRef.current;
    const anchorTrack =
      (curId ? trackRegistryRef.current[curId] : null) ||
      (queueIdsRef.current[0] ? trackRegistryRef.current[queueIdsRef.current[0]] : null) ||
      indonesiaTrending[0] ||
      featuredTracks[0] ||
      null;

    if (!anchorTrack) {
      pushToast('Putar lagu terlebih dahulu untuk mengaktifkan Mood Shuffle', 'info');
      return;
    }

    isShuffledRef.current = false;
    setIsShuffled(false);
    isMoodShuffleRef.current = true;
    setIsMoodShuffle(true);

    const curIdx = getResolvedCurrentIndex(queueIdsRef.current, anchorTrack.id);
    void runGeminiMoodShuffleFilter(anchorTrack, queueIdsRef.current, curIdx, true);
  }, [
    featuredTracks,
    getResolvedCurrentIndex,
    indonesiaTrending,
    pushToast,
    runGeminiMoodShuffleFilter,
  ]);

  const toggleShuffle = useCallback(() => {
    const next = !isShuffledRef.current;
    isShuffledRef.current = next;
    setIsShuffled(next);

    if (next && isMoodShuffleRef.current) {
      moodShuffleAbortRef.current?.abort();
      isMoodShuffleRef.current = false;
      setIsMoodShuffle(false);
      setIsMoodShuffleLoading(false);
      setMoodSessionProfile(null);
    }

    const base =
      originalQueueIdsRef.current.length > 0 ? originalQueueIdsRef.current : queueIdsRef.current;
    const cur = currentTrackIdRef.current;
    if (next) {
      const anchorTrack = cur ? trackRegistryRef.current[cur] || null : null;
      const otherTracks = (cur ? base.filter((id) => id !== cur) : base)
        .map((id) => trackRegistryRef.current[id])
        .filter((t): t is Track => Boolean(t));
      const smartOrderedIds = smartShuffleTracks(
        otherTracks,
        listeningHistoryRef.current,
        anchorTrack
      ).map((t) => t.id);
      const shuffled = cur ? [cur, ...smartOrderedIds] : smartOrderedIds;
      queueIdsRef.current = shuffled;
      setQueueIds(shuffled);
      const nextIdx = cur ? shuffled.indexOf(cur) : -1;
      currentIndexRef.current = nextIdx;
      setCurrentIndex(nextIdx);
      pushToast('Smart Shuffle aktif (hindari artis sama & sesuai riwayat)', 'success');
    } else {
      const restored = [...base];
      queueIdsRef.current = restored;
      setQueueIds(restored);
      const nextIdx = cur ? restored.indexOf(cur) : -1;
      currentIndexRef.current = nextIdx;
      setCurrentIndex(nextIdx);
      pushToast('Urutan antrean normal', 'info');
    }
  }, [pushToast]);

  const cycleLoopMode = useCallback(() => {
    setLoopMode((prev) => {
      const next: LoopMode = prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off';
      const label =
        next === 'all' ? 'Ulangi semua antrean' : next === 'one' ? 'Ulangi satu lagu' : 'Loop dimatikan';
      pushToast(label, 'info');
      return next;
    });
  }, [pushToast]);

  const pauseActivePlayback = useCallback(() => {
    userInitiatedPauseRef.current = true;
    trackEndedRef.current = false;
    isPlayingRef.current = false;
    ([0, 1] as const).forEach((idx) => {
      clearYtFade(idx);
      clearHtml5Fade(idx);
      if (ytReadyRef.current[idx] && ytPlayersRef.current[idx]) {
        try {
          ytPlayersRef.current[idx]!.pauseVideo();
        } catch {
          // Ignore if YT player unavailable
        }
      }
      const audio = html5PoolRef.current[idx];
      if (audio) {
        try {
          audio.pause();
        } catch {
          // Ignore
        }
      }
    });
    setIsPlaying(false);
    setIsBuffering(false);
  }, [clearHtml5Fade, clearYtFade]);

  const clearSleepTimeout = useCallback(() => {
    if (sleepTimeoutRef.current !== null) {
      window.clearTimeout(sleepTimeoutRef.current);
      sleepTimeoutRef.current = null;
    }
  }, []);

  const triggerSleepStop = useCallback(() => {
    clearSleepTimeout();
    sleepTimerEndAtRef.current = null;
    sleepTimerModeRef.current = 'off';
    setSleepTimerMode('off');
    setSleepTimerRemaining(null);
    pauseActivePlayback();
    pushToast('Sleep timer selesai — pemutaran dijeda', 'info');
  }, [clearSleepTimeout, pauseActivePlayback, pushToast]);

  const setSleepTimerMinutes = useCallback(
    (minutes: number) => {
      const safeMinutes = Math.max(1, Math.min(240, Math.round(minutes)));
      const totalSeconds = safeMinutes * 60;
      clearSleepTimeout();
      sleepTimerEndAtRef.current = Date.now() + totalSeconds * 1000;
      sleepTimerModeRef.current = 'countdown';
      setSleepTimerMode('countdown');
      setSleepTimerRemaining(totalSeconds);
      sleepTimeoutRef.current = window.setTimeout(() => {
        triggerSleepStop();
      }, totalSeconds * 1000);
      pushToast(`Sleep timer diatur: ${safeMinutes} menit`, 'success');
    },
    [clearSleepTimeout, pushToast, triggerSleepStop]
  );

  const setSleepTimerEndOfTrack = useCallback(() => {
    clearSleepTimeout();
    sleepTimerEndAtRef.current = null;
    sleepTimerModeRef.current = 'end_of_track';
    setSleepTimerMode('end_of_track');
    setSleepTimerRemaining(null);
    pushToast('Pemutaran akan dijeda saat lagu ini selesai', 'success');
  }, [clearSleepTimeout, pushToast]);

  const cancelSleepTimer = useCallback(() => {
    clearSleepTimeout();
    sleepTimerEndAtRef.current = null;
    sleepTimerModeRef.current = 'off';
    setSleepTimerMode('off');
    setSleepTimerRemaining(null);
    pushToast('Sleep timer dibatalkan', 'info');
  }, [clearSleepTimeout, pushToast]);

  useEffect(() => {
    return () => {
      clearSleepTimeout();
    };
  }, [clearSleepTimeout]);

  useEffect(() => {
    if (sleepTimerMode !== 'countdown') return;

    const tick = () => {
      const endAt = sleepTimerEndAtRef.current;
      if (!endAt) return;
      const remaining = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setSleepTimerRemaining(remaining);

      if (remaining <= 0) {
        triggerSleepStop();
      }
    };

    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [sleepTimerMode, triggerSleepStop]);

  const addToQueue = useCallback(
    (track: Track, playNextPosition = false) => {
      registerTracks([track]);
      const nextOrig = originalQueueIdsRef.current.includes(track.id)
        ? originalQueueIdsRef.current
        : [...originalQueueIdsRef.current, track.id];
      originalQueueIdsRef.current = nextOrig;
      setOriginalQueueIds(nextOrig);

      const filtered = queueIdsRef.current.filter((id) => id !== track.id);
      const curId = currentTrackIdRef.current;
      let nextQueue: string[];
      if (playNextPosition && curId) {
        const curIdx = filtered.indexOf(curId);
        if (curIdx !== -1) {
          const copy = [...filtered];
          copy.splice(curIdx + 1, 0, track.id);
          nextQueue = copy;
        } else {
          nextQueue = [...filtered, track.id];
        }
      } else {
        nextQueue = [...filtered, track.id];
      }
      queueIdsRef.current = nextQueue;
      setQueueIds(nextQueue);
      if (curId) {
        const idx = nextQueue.indexOf(curId);
        currentIndexRef.current = idx;
        setCurrentIndex(idx);
      }
      pushToast(`"${track.title}" ditambahkan ke antrean`, 'success');
    },
    [pushToast, registerTracks]
  );

  const removeFromQueue = useCallback(
    (index: number) => {
      const currentList = queueIdsRef.current;
      if (index < 0 || index >= currentList.length) return;
      const targetId = currentList[index];
      const nextList = [...currentList];
      nextList.splice(index, 1);

      queueIdsRef.current = nextList;
      setQueueIds(nextList);

      if (targetId === currentTrackIdRef.current) {
        if (nextList.length > 0) {
          const nextIdx = Math.min(index, nextList.length - 1);
          const replacement = trackRegistryRef.current[nextList[nextIdx]];
          if (replacement) {
            currentIndexRef.current = nextIdx;
            setCurrentIndex(nextIdx);
            currentTrackIdRef.current = replacement.id;
            startPlaybackRef.current(replacement, false, 'skip');
            return;
          }
        }
        pauseActivePlayback();
        currentIndexRef.current = -1;
        setCurrentIndex(-1);
        currentTrackIdRef.current = null;
        setCurrentTrackId(null);
      } else if (currentTrackIdRef.current) {
        const newIdx = nextList.indexOf(currentTrackIdRef.current);
        currentIndexRef.current = newIdx;
        setCurrentIndex(newIdx);
      }
    },
    [pauseActivePlayback]
  );

  const reorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    const prev = queueIdsRef.current;
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= prev.length ||
      toIndex >= prev.length
    ) {
      return;
    }
    const copy = [...prev];
    const [moved] = copy.splice(fromIndex, 1);
    copy.splice(toIndex, 0, moved);
    queueIdsRef.current = copy;
    setQueueIds(copy);
    if (currentTrackIdRef.current) {
      const newIdx = copy.indexOf(currentTrackIdRef.current);
      currentIndexRef.current = newIdx;
      setCurrentIndex(newIdx);
    }
  }, []);

  const clearUpcomingQueue = useCallback(() => {
    const curId = currentTrackIdRef.current;
    const nextQueue =
      isPlayingRef.current && curId && queueIdsRef.current.includes(curId) ? [curId] : [];
    queueIdsRef.current = nextQueue;
    setQueueIds(nextQueue);
    const nextIdx = nextQueue.length > 0 ? 0 : -1;
    currentIndexRef.current = nextIdx;
    setCurrentIndex(nextIdx);
    pushToast('Antrean dibersihkan', 'info');
  }, [pushToast]);

  const openPlaylist = useCallback((playlistId: string) => {
    setSelectedPlaylistId(playlistId);
    setActiveView('playlist');
  }, []);

  const openArtistProfile = useCallback(
    (artistName: string, seedTrack?: Track) => {
      const cleaned = extractPrimaryArtistName(artistName) || artistName.trim();
      if (!cleaned) return;
      if (activeViewRef.current !== 'artist') {
        previousViewBeforeArtistRef.current = activeViewRef.current;
      }
      if (seedTrack) {
        registerTracks([seedTrack]);
        setArtistSeedTrack(seedTrack);
      } else {
        setArtistSeedTrack(null);
      }
      setSelectedArtistName(cleaned);
      setIsZenMode(false);
      setIsMobileSearchOrbOpen(false);
      setIsTwinModalOpen(false);
      setIsMobileSearchFocused(false);
      setActiveView('artist');
    },
    [registerTracks]
  );

  const goBackFromArtistProfile = useCallback(() => {
    const target =
      previousViewBeforeArtistRef.current && previousViewBeforeArtistRef.current !== 'artist'
        ? previousViewBeforeArtistRef.current
        : 'home';
    setActiveView(target);
  }, []);

  const isArtistFollowed = useCallback(
    (artistName: string) => {
      const key = getPrimaryArtistKey(artistName);
      if (!key) return false;
      return followedArtists.some((item) => getPrimaryArtistKey(item) === key);
    },
    [followedArtists]
  );

  const toggleFollowArtist = useCallback(
    (artistName: string) => {
      const cleaned = extractPrimaryArtistName(artistName) || artistName.trim();
      const key = getPrimaryArtistKey(cleaned);
      if (!key) return;
      setFollowedArtists((prev) => {
        const exists = prev.some((item) => getPrimaryArtistKey(item) === key);
        if (exists) {
          pushToast(`Berhenti mengikuti ${cleaned}`, 'info');
          return prev.filter((item) => getPrimaryArtistKey(item) !== key);
        }
        pushToast(`Mengikuti ${cleaned}`, 'success');
        return [cleaned, ...prev];
      });
    },
    [pushToast]
  );

  const toggleRightPanelTab = useCallback((tab: Exclude<RightPanelTab, null>) => {
    setRightPanelTab((prev) => (prev === tab ? null : tab));
  }, []);

  const createPlaylist = useCallback(
    (name: string, description = ''): Playlist => {
      const playlist: Playlist = {
        id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim() || 'Playlist Baru',
        description: description.trim(),
        trackIds: [],
        createdAt: Date.now(),
      };
      setPlaylists((prev) => [playlist, ...prev]);
      pushToast(`Playlist "${playlist.name}" dibuat`, 'success');
      return playlist;
    },
    [pushToast]
  );

  const deletePlaylist = useCallback(
    (playlistId: string) => {
      setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
      if (selectedPlaylistId === playlistId) {
        setSelectedPlaylistId(null);
        setActiveView('home');
      }
      pushToast('Playlist dihapus', 'info');
    },
    [pushToast, selectedPlaylistId]
  );

  const addTrackToPlaylist = useCallback(
    (playlistId: string, track: Track) => {
      registerTracks([track]);
      let playlistName = '';
      let alreadyExists = false;

      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          playlistName = pl.name;
          if (pl.trackIds.includes(track.id)) {
            alreadyExists = true;
            return pl;
          }
          return { ...pl, trackIds: [...pl.trackIds, track.id] };
        })
      );

      if (alreadyExists) {
        pushToast(`"${track.title}" sudah ada di ${playlistName}`, 'info');
      } else if (playlistName) {
        pushToast(`Ditambahkan ke ${playlistName}`, 'success');
      }
    },
    [pushToast, registerTracks]
  );

  const removeTrackFromPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      setPlaylists((prev) =>
        prev.map((pl) =>
          pl.id === playlistId
            ? { ...pl, trackIds: pl.trackIds.filter((id) => id !== trackId) }
            : pl
        )
      );
      pushToast('Lagu dihapus dari playlist', 'info');
    },
    [pushToast]
  );

  const toggleLike = useCallback(
    (track: Track) => {
      registerTracks([track]);
      setLikedIds((prev) => {
        const exists = prev.includes(track.id);
        if (exists) {
          pushToast('Dihapus dari Liked Songs', 'info');
          return prev.filter((id) => id !== track.id);
        }
        pushToast(`"${track.title}" disimpan ke Liked Songs`, 'success');
        return [track.id, ...prev];
      });
    },
    [pushToast, registerTracks]
  );

  const isLiked = useCallback((trackId: string) => likedIds.includes(trackId), [likedIds]);

  const uploadLocalFiles = useCallback(
    async (files: FileList | File[], targetPlaylistId?: string) => {
      const fileArray = Array.from(files).filter(
        (f) => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(f.name)
      );
      if (fileArray.length === 0) {
        pushToast('Pilih file audio MP3, WAV, OGG, atau M4A yang valid.', 'info');
        return;
      }

      const addedTracks: Track[] = [];
      for (const file of fileArray) {
        const durationSec = await extractLocalFileDuration(file);
        const { title, artist } = parseFileNameMeta(file.name);
        const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const objectUrl = URL.createObjectURL(file);
        const newTrack: Track = {
          id,
          title,
          artist,
          album: 'Lagu Lokal',
          duration: durationSec,
          coverUrl: DEFAULT_COVER_URL,
          audioUrl: objectUrl,
          sourceType: 'local',
          lyrics: [],
          lyricsStatus: 'idle',
          createdAt: Date.now(),
        };

        const persistedTrack = await saveLocalTrackToDb(newTrack, file);
        addedTracks.push(persistedTrack);
      }

      registerTracks(addedTracks);
      setLocalTracks((prev) => [...addedTracks, ...prev]);

      if (targetPlaylistId) {
        setPlaylists((prev) =>
          prev.map((pl) =>
            pl.id === targetPlaylistId
              ? { ...pl, trackIds: [...pl.trackIds, ...addedTracks.map((t) => t.id)] }
              : pl
          )
        );
      }

      pushToast(`${addedTracks.length} lagu lokal disimpan permanen`, 'success');

      if (!currentTrackId && addedTracks[0]) {
        playTrack(addedTracks[0], addedTracks);
      }
    },
    [currentTrackId, playTrack, pushToast, registerTracks]
  );

  const deleteLocalTrack = useCallback(
    async (trackId: string) => {
      const target = trackRegistry[trackId];
      if (target?.audioUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(target.audioUrl);
      }
      await deleteLocalTrackFromDb(trackId);
      setLocalTracks((prev) => prev.filter((t) => t.id !== trackId));
      setLikedIds((prev) => prev.filter((id) => id !== trackId));
      setQueueIds((prev) => prev.filter((id) => id !== trackId));
      setPlaylists((prev) =>
        prev.map((pl) => ({ ...pl, trackIds: pl.trackIds.filter((id) => id !== trackId) }))
      );
      pushToast('Lagu lokal dihapus', 'info');
    },
    [pushToast, trackRegistry]
  );

  const recordRecentSearch = useCallback((query: string) => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    setRecentSearches((prev) => addRecentSearch(trimmed, prev));
  }, []);

  const removeRecentSearch = useCallback((term: string) => {
    setRecentSearches((prev) => removeRecentSearchStorage(term, prev));
  }, []);

  const clearRecentSearches = useCallback(() => {
    setRecentSearches(clearRecentSearchesStorage());
  }, []);

  // Unified Real-Time Global Search (400ms debounced iTunes + YouTube + Deezer + JioSaavn)
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setOnlineSearchResults([]);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    setIsSearching(true);

    const timer = window.setTimeout(async () => {
      try {
        const { tracks } = await searchOnlineTracks(trimmed, controller.signal, 40);
        if (controller.signal.aborted) return;
        registerTracks(tracks);
        setOnlineSearchResults(tracks);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        setOnlineSearchResults([]);
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 30);

    const settleTimer =
      trimmed.length >= 2
        ? window.setTimeout(() => {
            recordRecentSearch(trimmed);
          }, 900)
        : null;

    return () => {
      window.clearTimeout(timer);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      controller.abort();
    };
  }, [searchQuery, registerTracks, recordRecentSearch]);

  const likedTracks = useMemo(
    () => likedIds.map((id) => trackRegistry[id]).filter((t): t is Track => Boolean(t)),
    [likedIds, trackRegistry]
  );

  const queueTracks = useMemo(
    () => queueIds.map((id) => trackRegistry[id]).filter((t): t is Track => Boolean(t)),
    [queueIds, trackRegistry]
  );

  const localSearchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qSqueezed = normalizeTypoSearchText(searchQuery);
    const pool = localTracks.map((t) => trackRegistry[t.id] || t);
    if (!q) return pool.map((track) => ({ track, snippet: undefined as string | undefined }));

    const matched: Array<{ track: Track; snippet?: string }> = [];
    for (const track of pool) {
      const titleHit =
        track.title.toLowerCase().includes(q) ||
        (qSqueezed.length >= 2 && normalizeTypoSearchText(track.title).includes(qSqueezed));
      const artistHit =
        track.artist.toLowerCase().includes(q) ||
        (qSqueezed.length >= 2 && normalizeTypoSearchText(track.artist).includes(qSqueezed));
      const albumHit =
        (track.album || '').toLowerCase().includes(q) ||
        (qSqueezed.length >= 2 && normalizeTypoSearchText(track.album || '').includes(qSqueezed));
      const lyricHit = safeArray(track.lyrics).find((l) => l.text?.toLowerCase().includes(q));
      const plainHit =
        !lyricHit && track.plainLyrics
          ? track.plainLyrics.split('\n').find((line) => line.toLowerCase().includes(q))
          : undefined;

      if (titleHit || artistHit || albumHit || lyricHit || plainHit) {
        matched.push({
          track,
          snippet: lyricHit?.text || plainHit,
        });
      }
    }
    return matched;
  }, [localTracks, searchQuery, trackRegistry]);

  const lyricLibraryMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 3) return [];
    const results: Array<{ track: Track; snippet: string }> = [];
    for (const track of Object.values(trackRegistry)) {
      if (!track || track.sourceType === 'local') continue;
      const line = safeArray(track.lyrics).find((l) => l.text?.toLowerCase().includes(q));
      if (line) {
        results.push({ track, snippet: line.text });
      }
    }
    return results;
  }, [searchQuery, trackRegistry]);

  const searchResults = useMemo<Track[]>(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return [];

    const map = new Map<string, Track>();
    const append = (list: Track[]) => {
      for (const t of list) {
        if (t && !map.has(t.id)) {
          map.set(t.id, t);
        }
      }
    };

    append(localSearchMatches.map((m) => m.track));
    append(onlineSearchResults);
    append(lyricLibraryMatches.map((m) => m.track));

    // Provide instant local/chart feedback while debounced global search is still fetching (typo-tolerant)
    if (onlineSearchResults.length === 0) {
      const tokens = normalizeTypoSearchText(trimmed).split(/\s+/).filter(Boolean);
      const instantPool = [
        ...likedTracks,
        ...indonesiaTrending,
        ...featuredTracks,
        ...viralTracks,
        ...indieRnbTracks,
        ...queueTracks,
      ];
      for (const t of instantPool) {
        const hay = normalizeTypoSearchText(`${t.title} ${t.artist} ${t.album || ''}`);
        if (tokens.length > 0 && tokens.every((tok) => hay.includes(tok)) && !map.has(t.id)) {
          map.set(t.id, t);
        }
      }
    }

    return Array.from(map.values());
  }, [
    featuredTracks,
    indieRnbTracks,
    indonesiaTrending,
    likedTracks,
    localSearchMatches,
    lyricLibraryMatches,
    onlineSearchResults,
    queueTracks,
    searchQuery,
    viralTracks,
  ]);

  const value: PlayerContextValue = {
    activeView,
    setActiveView,
    goBackView,
    searchQuery,
    setSearchQuery,
    isMobileSearchFocused,
    setIsMobileSearchFocused,
    isMobileSearchOrbOpen,
    setIsMobileSearchOrbOpen,
    isMobileKeyboardOpen,
    searchResults,
    onlineSearchResults,
    localSearchMatches,
    lyricLibraryMatches,
    isSearching,
    recentSearches,
    recordRecentSearch,
    removeRecentSearch,
    clearRecentSearches,
    selectedPlaylistId,
    openPlaylist,
    selectedArtistName,
    artistSeedTrack,
    openArtistProfile,
    goBackFromArtistProfile,
    followedArtists,
    toggleFollowArtist,
    isArtistFollowed,
    rightPanelTab,
    setRightPanelTab,
    toggleRightPanelTab,
    isZenMode,
    setIsZenMode,
    isCreatePlaylistOpen,
    setIsCreatePlaylistOpen,
    hasOpenModal: openModalCount > 0,
    registerOpenModal,
    localTracks,
    trackRegistry,
    registerTracks,
    playlists,
    likedIds,
    likedTracks,
    createPlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    toggleLike,
    isLiked,
    uploadLocalFiles,
    deleteLocalTrack,
    featuredTracks,
    indonesiaTrending,
    viralTracks,
    indieRnbTracks,
    isTrendingLoading,
    refreshTrending,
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
    queueIds,
    queueTracks,
    currentIndex,
    currentMood,
    ambientColor: ambientPalette.primary,
    ambientPalette,
    playTrack,
    playTrackAtTime,
    togglePlayPause,
    playNext,
    playPrev,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    toggleMoodShuffle,
    cycleLoopMode,
    addToQueue,
    removeFromQueue,
    reorderQueue,
    clearUpcomingQueue,
    sleepTimerRemaining,
    sleepTimerMode,
    setSleepTimerMinutes,
    setSleepTimerEndOfTrack,
    cancelSleepTimer,
    activeEngine,
    ambientVideoId,
    ambientVideoCandidates,
    selectAmbientVideoId,
    isResolvingAmbientVideo,
    isFocusMvActive,
    setIsFocusMvActive,
    isAmbientVideoEnabled,
    setIsAmbientVideoEnabled,
    toggleAmbientVideo,
    crossfadeDuration,
    setCrossfadeDuration,
    cycleCrossfadeDuration,
    playbackRate,
    setPlaybackRate,
    preservesPitch,
    togglePreservesPitch,
    isAutoplayEnabled,
    toggleAutoplay,
    lyricOffset,
    setLyricOffset,
    isInstallable,
    promptInstallApp,
    isWhisperComposerOpen,
    setIsWhisperComposerOpen,
    isLyricCardOpen,
    setIsLyricCardOpen,
    isSlipModalOpen,
    setIsSlipModalOpen,
    isStudioSheetOpen,
    setIsStudioSheetOpen,
    isWeeklyAuraOpen,
    setIsWeeklyAuraOpen,
    isTwinModalOpen,
    setIsTwinModalOpen,
    listeningHistory,
    simulateWeeklyAuraData,
    themeMode,
    resolvedTheme,
    setThemeMode: selectThemeMode,
    cycleThemeMode,
    isDynamicThemeSync,
    toggleDynamicThemeSync,
    toasts,
    pushToast,
  };

  const showHomeAmbientVideo =
    !isZenMode &&
    isAmbientVideoEnabled &&
    networkMode === 'normal' &&
    !isAppInBackground &&
    Boolean(ambientVideoId) &&
    currentTrack?.sourceType !== 'local';

  return (
    <PlayerContext.Provider value={value}>
      {/* Persistent Root HTML5 <audio> Pool (continues playing across background tabs & lock screen) */}
      <audio
        ref={html5ElementSlot0Ref}
        playsInline
        preload="auto"
        aria-hidden="true"
        className="hidden"
      />
      <audio
        ref={html5ElementSlot1Ref}
        playsInline
        preload="auto"
        aria-hidden="true"
        className="hidden"
      />

      {/* Hidden Dual-Deck YouTube IFrame Audio Engine (Official Audio synced with LRCLIB) */}
      <div
        aria-hidden="true"
        className="fixed -left-[9999px] -top-[9999px] w-1 h-1 opacity-0 pointer-events-none overflow-hidden"
      >
        {([0, 1] as const).map((deckIdx) => (
          <div
            key={deckIdx}
            ref={(el) => {
              ytDeckWrapperRefs.current[deckIdx] = el;
            }}
            className="w-full h-full [&>iframe]:w-full [&>iframe]:h-full"
          />
        ))}
      </div>

      {/* Layer 0: Neutral #08080A Canvas + Optional Subtle Album-Derived Tint / MV */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#F2F4F8] dark:bg-[#08080A] transition-colors duration-300"
      >
        {showHomeAmbientVideo && ambientVideoId && (
          <iframe
            key={`home-mv-${ambientVideoId}`}
            title="Nocty Subtle Ambient Music Video"
            src={`https://www.youtube.com/embed/${ambientVideoId}?autoplay=1&mute=1&loop=1&playlist=${ambientVideoId}&controls=0&playsinline=1&enablejsapi=1&rel=0&modestbranding=1&iv_load_policy=3&disablekb=1`}
            allow="autoplay; encrypted-media; picture-in-picture"
            tabIndex={-1}
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 min-w-full min-h-full w-[177.78vh] h-[56.25vw] scale-125 opacity-20 blur-xl pointer-events-none border-0"
          />
        )}
        <div
          className={`absolute inset-0 transition-opacity duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            showHomeAmbientVideo
              ? resolvedTheme === 'light'
                ? 'bg-[#F2F4F8]/88'
                : 'bg-[#08080A]/88'
              : ''
          }`}
          style={
            !showHomeAmbientVideo && currentTrack
              ? {
                  opacity:
                    resolvedTheme === 'light'
                      ? Math.min(0.24, ambientPalette.gradientIntensity * 0.4)
                      : Math.min(0.28, ambientPalette.gradientIntensity * 0.45),
                  background: `
                    radial-gradient(circle at 22% 18%, rgba(${ambientPalette.primary.r}, ${ambientPalette.primary.g}, ${ambientPalette.primary.b}, 0.55) 0%, transparent 55%),
                    radial-gradient(circle at 80% 78%, rgba(${ambientPalette.secondary.r}, ${ambientPalette.secondary.g}, ${ambientPalette.secondary.b}, 0.45) 0%, transparent 55%)
                  `,
                }
              : undefined
          }
        />
      </div>
      {children}
    </PlayerContext.Provider>
  );
};

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) {
    throw new Error('usePlayer harus digunakan di dalam PlayerProvider');
  }
  return ctx;
}
