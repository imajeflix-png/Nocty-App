import { LoopMode, Playlist, Track } from '../types/music';
import { DEFAULT_COVER_URL } from '../data/moods';
import {
  NativeAudioStorageStats,
  deleteAudioTrackFromNativeFs,
  getNativeAudioStorageStats,
  isNativeFilesystemAvailable,
  loadAudioTracksFromNativeFs,
  saveAudioTrackToNativeFs,
} from './capacitorAudioStorage';

const DB_NAME = 'nocty-audio-db';
const DB_VERSION = 1;
const STORE_NAME = 'local_tracks';

const STORAGE_KEYS = {
  PLAYLISTS: 'nocty_playlists_v1',
  LIKED_IDS: 'nocty_liked_ids_v1',
  SAVED_TRACKS: 'nocty_saved_tracks_v1',
  PREFS: 'nocty_player_prefs_v1',
  AMBIENT_VIDEO: 'nocty_ambient_video',
  AUTOPLAY: 'nocty_autoplay',
  LISTENING_HISTORY: 'nocty_listening_history',
  RECENT_SEARCHES: 'nocty_recent_searches_v1',
  FOLLOWED_ARTISTS: 'nocty_followed_artists_v1',
};

export interface ListeningHistoryEntry {
  trackId: string;
  title: string;
  artist: string;
  artwork: string;
  durationListened: number;
  timestamp: number;
}

interface StoredLocalTrackRecord {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  coverUrl: string;
  blob: Blob;
  createdAt: number;
}

export interface PlayerPrefs {
  volume: number;
  isMuted: boolean;
  isShuffled: boolean;
  loopMode: LoopMode;
  crossfadeDuration: number;
}

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia di browser ini.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Gagal membuka IndexedDB.'));
  });
}

async function saveTrackRecordToIndexedDb(track: Track, blob: Blob): Promise<Track> {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const record: StoredLocalTrackRecord = {
      id: track.id,
      title: track.title,
      artist: track.artist,
      album: track.album || 'Lagu Lokal',
      duration: track.duration,
      coverUrl: track.coverUrl || DEFAULT_COVER_URL,
      blob,
      createdAt: track.createdAt,
    };
    store.put(record);
    tx.oncomplete = () => {
      db.close();
      resolve({
        ...track,
        localFileSize: blob.size,
        storageEngine: 'indexeddb',
      });
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Gagal menyimpan file audio ke IndexedDB.'));
    };
  });
}

async function readAllRecordsFromIndexedDb(): Promise<StoredLocalTrackRecord[]> {
  try {
    const db = await openAudioDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result || []) as StoredLocalTrackRecord[];
        db.close();
        resolve(rows);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return [];
  }
}

async function deleteRecordFromIndexedDb(trackId: string): Promise<void> {
  try {
    const db = await openAudioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(trackId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // Ignore cleanup errors silently
  }
}

export async function saveLocalTrackToDb(track: Track, blob: Blob): Promise<Track> {
  if (isNativeFilesystemAvailable()) {
    try {
      return await saveAudioTrackToNativeFs(track, blob);
    } catch {
      // Fallback to IndexedDB if native Filesystem write fails
    }
  }
  return saveTrackRecordToIndexedDb(track, blob);
}

export async function getAllLocalTracksFromDb(): Promise<Track[]> {
  const nativeTracks = isNativeFilesystemAvailable()
    ? await loadAudioTracksFromNativeFs()
    : [];

  const idbRows = await readAllRecordsFromIndexedDb();

  if (isNativeFilesystemAvailable() && idbRows.length > 0) {
    const existingIds = new Set(nativeTracks.map((t) => t.id));
    for (const row of idbRows) {
      if (existingIds.has(row.id)) {
        await deleteRecordFromIndexedDb(row.id);
        continue;
      }
      try {
        const baseTrack: Track = {
          id: row.id,
          title: row.title,
          artist: row.artist,
          album: row.album || 'Lagu Lokal',
          duration: row.duration,
          coverUrl: row.coverUrl || DEFAULT_COVER_URL,
          sourceType: 'local',
          lyrics: [],
          lyricsStatus: 'idle',
          createdAt: row.createdAt,
        };
        const migrated = await saveAudioTrackToNativeFs(baseTrack, row.blob);
        nativeTracks.push(migrated);
        await deleteRecordFromIndexedDb(row.id);
      } catch {
        // Keep unmigrated IndexedDB track playable via Blob URL below
        nativeTracks.push({
          id: row.id,
          title: row.title,
          artist: row.artist,
          album: row.album,
          duration: row.duration,
          coverUrl: row.coverUrl || DEFAULT_COVER_URL,
          audioUrl: URL.createObjectURL(row.blob),
          sourceType: 'local',
          lyrics: [],
          lyricsStatus: 'idle',
          localFileSize: row.blob.size,
          storageEngine: 'indexeddb',
          createdAt: row.createdAt,
        });
      }
    }
    return nativeTracks.sort((a, b) => b.createdAt - a.createdAt);
  }

  if (isNativeFilesystemAvailable()) {
    return nativeTracks;
  }

  return idbRows
    .map((row) => ({
      id: row.id,
      title: row.title,
      artist: row.artist,
      album: row.album,
      duration: row.duration,
      coverUrl: row.coverUrl || DEFAULT_COVER_URL,
      audioUrl: URL.createObjectURL(row.blob),
      sourceType: 'local' as const,
      lyrics: [],
      lyricsStatus: 'idle' as const,
      localFileSize: row.blob.size,
      storageEngine: 'indexeddb' as const,
      createdAt: row.createdAt,
    }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteLocalTrackFromDb(trackId: string): Promise<void> {
  if (isNativeFilesystemAvailable()) {
    await deleteAudioTrackFromNativeFs(trackId);
  }
  await deleteRecordFromIndexedDb(trackId);
}

export async function getLocalAudioStorageSummary(): Promise<NativeAudioStorageStats> {
  if (isNativeFilesystemAvailable()) {
    const nativeStats = await getNativeAudioStorageStats();
    const idbRows = await readAllRecordsFromIndexedDb();
    const idbBytes = idbRows.reduce((sum, row) => sum + (row.blob?.size || 0), 0);
    return {
      totalBytes: nativeStats.totalBytes + idbBytes,
      trackCount: nativeStats.trackCount + idbRows.length,
      engine: 'capacitor-filesystem',
    };
  }

  const idbRows = await readAllRecordsFromIndexedDb();
  return {
    totalBytes: idbRows.reduce((sum, row) => sum + (row.blob?.size || 0), 0),
    trackCount: idbRows.length,
    engine: 'indexeddb',
  };
}

export function extractLocalFileDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const tempUrl = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';

    const finish = (dur: number) => {
      URL.revokeObjectURL(tempUrl);
      resolve(Number.isFinite(dur) && dur > 0 ? Math.round(dur) : 180);
    };

    const timeout = window.setTimeout(() => finish(180), 3000);

    audio.onloadedmetadata = () => {
      window.clearTimeout(timeout);
      finish(audio.duration);
    };
    audio.onerror = () => {
      window.clearTimeout(timeout);
      finish(180);
    };
    audio.src = tempUrl;
  });
}

export function parseFileNameMeta(fileName: string): { title: string; artist: string } {
  const cleanName = fileName.replace(/\.[^/.]+$/, '').replace(/_/g, ' ').trim();
  const dashSplit = cleanName.split(/\s+-\s+/);
  if (dashSplit.length >= 2) {
    return {
      artist: dashSplit[0].trim() || 'Artis Lokal',
      title: dashSplit.slice(1).join(' - ').trim() || cleanName,
    };
  }
  return {
    title: cleanName || 'Trek Lokal Tanpa Judul',
    artist: 'Koleksi Lokal',
  };
}

export function loadPlaylistsFromStorage(): Playlist[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PLAYLISTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePlaylistsToStorage(playlists: Playlist[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.PLAYLISTS, JSON.stringify(playlists));
  } catch {
    // Ignore quota errors
  }
}

export function loadLikedIdsFromStorage(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LIKED_IDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLikedIdsToStorage(ids: string[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.LIKED_IDS, JSON.stringify(ids));
  } catch {
    // Ignore quota errors
  }
}

export function loadSavedTracksFromStorage(): Record<string, Track> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SAVED_TRACKS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveSavedTracksToStorage(tracksMap: Record<string, Track>): void {
  try {
    const sanitized: Record<string, Track> = {};
    for (const [id, track] of Object.entries(tracksMap)) {
      if (track.sourceType === 'local') continue;
      sanitized[id] = {
        ...track,
        lyricsStatus: track.lyrics.length > 0 ? 'loaded' : 'idle',
      };
    }
    localStorage.setItem(STORAGE_KEYS.SAVED_TRACKS, JSON.stringify(sanitized));
  } catch {
    // Ignore quota errors
  }
}

export function loadPlayerPrefs(): PlayerPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PREFS);
    if (!raw) {
      return {
        volume: 0.8,
        isMuted: false,
        isShuffled: false,
        loopMode: 'off',
        crossfadeDuration: 5,
      };
    }
    const parsed = JSON.parse(raw);
    return {
      volume: typeof parsed.volume === 'number' ? Math.max(0, Math.min(1, parsed.volume)) : 0.8,
      isMuted: Boolean(parsed.isMuted),
      isShuffled: Boolean(parsed.isShuffled),
      loopMode: parsed.loopMode === 'all' || parsed.loopMode === 'one' ? parsed.loopMode : 'off',
      crossfadeDuration:
        typeof parsed.crossfadeDuration === 'number'
          ? Math.max(0, Math.min(12, Math.round(parsed.crossfadeDuration)))
          : 5,
    };
  } catch {
    return {
      volume: 0.8,
      isMuted: false,
      isShuffled: false,
      loopMode: 'off',
      crossfadeDuration: 5,
    };
  }
}

export function savePlayerPrefs(prefs: PlayerPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEYS.PREFS, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}

export function loadAmbientVideoPref(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.AMBIENT_VIDEO);
    if (raw === null) return false;
    return raw === 'true';
  } catch {
    return false;
  }
}

export function saveAmbientVideoPref(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEYS.AMBIENT_VIDEO, String(enabled));
  } catch {
    // Ignore
  }
}

export function loadAutoplayPref(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.AUTOPLAY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function saveAutoplayPref(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEYS.AUTOPLAY, String(enabled));
  } catch {
    // Ignore
  }
}

const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

export function loadListeningHistory(): ListeningHistoryEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LISTENING_HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - FOURTEEN_DAYS_MS;
    return parsed
      .filter(
        (item): item is ListeningHistoryEntry =>
          Boolean(item) &&
          typeof item.trackId === 'string' &&
          typeof item.title === 'string' &&
          typeof item.artist === 'string' &&
          typeof item.durationListened === 'number' &&
          typeof item.timestamp === 'number' &&
          item.timestamp >= cutoff
      )
      .slice(-500);
  } catch {
    return [];
  }
}

export function saveListeningHistory(entries: ListeningHistoryEntry[]): void {
  try {
    const cutoff = Date.now() - FOURTEEN_DAYS_MS;
    const trimmed = entries.filter((e) => e.timestamp >= cutoff).slice(-500);
    localStorage.setItem(STORAGE_KEYS.LISTENING_HISTORY, JSON.stringify(trimmed));
  } catch {
    // Ignore quota errors
  }
}

const MAX_RECENT_SEARCHES = 10;

function sanitizeRecentSearches(items: unknown[]): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const item of items) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (trimmed.length < 2) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(trimmed);
    if (cleaned.length >= MAX_RECENT_SEARCHES) break;
  }

  return cleaned;
}

export function loadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.RECENT_SEARCHES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? sanitizeRecentSearches(parsed) : [];
  } catch {
    return [];
  }
}

export function saveRecentSearches(queries: string[]): void {
  try {
    const sanitized = sanitizeRecentSearches(queries);
    localStorage.setItem(STORAGE_KEYS.RECENT_SEARCHES, JSON.stringify(sanitized));
  } catch {
    // Ignore quota errors
  }
}

export function addRecentSearch(query: string, existing?: string[]): string[] {
  const trimmed = query.trim();
  const base = existing ?? loadRecentSearches();
  if (trimmed.length < 2) return base;

  const lower = trimmed.toLowerCase();
  const next = [trimmed, ...base.filter((item) => item.toLowerCase() !== lower)].slice(
    0,
    MAX_RECENT_SEARCHES
  );
  saveRecentSearches(next);
  return next;
}

export function removeRecentSearch(query: string, existing?: string[]): string[] {
  const lower = query.trim().toLowerCase();
  const base = existing ?? loadRecentSearches();
  const next = base.filter((item) => item.toLowerCase() !== lower);
  saveRecentSearches(next);
  return next;
}

export function clearRecentSearches(): string[] {
  try {
    localStorage.removeItem(STORAGE_KEYS.RECENT_SEARCHES);
  } catch {
    // Ignore storage errors
  }
  return [];
}

export function loadFollowedArtists(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.FOLLOWED_ARTISTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim());
  } catch {
    return [];
  }
}

export function saveFollowedArtists(artists: string[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.FOLLOWED_ARTISTS, JSON.stringify(artists));
  } catch {
    // Ignore quota errors
  }
}
