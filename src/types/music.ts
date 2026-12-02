export type TrackSourceType = 'online' | 'local' | 'preview';

export interface LyricLine {
  time: number;
  text: string;
}

export interface Track {
  id: string;
  videoId?: string;
  title: string;
  rawTitle?: string;
  channelName?: string;
  description?: string;
  isVerifiedChannel?: boolean;
  artist: string;
  album?: string;
  duration: number; // in seconds
  coverUrl: string;
  audioUrl?: string;
  fallbackAudioUrls?: string[];
  sourceType: TrackSourceType;
  isPreview?: boolean;
  lyrics: LyricLine[];
  plainLyrics?: string;
  lyricsStatus?: 'idle' | 'loading' | 'loaded' | 'empty' | 'error';
  localFilePath?: string;
  localFileSize?: number;
  storageEngine?: 'capacitor-filesystem' | 'indexeddb';
  createdAt: number;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  createdAt: number;
}

export type LoopMode = 'off' | 'all' | 'one';

export type NavView =
  | 'home'
  | 'explore'
  | 'studio'
  | 'liked'
  | 'playlist'
  | 'library'
  | 'local'
  | 'artist'
  | 'profile'
  | 'recap'
  | 'twin'
  | 'settings'
  | 'performance';

export type RightPanelTab = 'queue' | 'lyrics' | null;

export interface AmbientColor {
  r: number;
  g: number;
  b: number;
  hex: string;
}

export interface AmbientPalette {
  primary: AmbientColor;
  secondary: AmbientColor;
  vibrancy: number;
  gradientIntensity: number;
  accentContrast: '#0B0B0D' | '#FFFFFF';
}

export interface MoodCategory {
  id: string;
  label: string;
  subtitle: string;
  query: string;
  coverUrl: string;
  accentHex: string;
}
