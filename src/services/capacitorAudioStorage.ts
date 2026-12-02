import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { DEFAULT_COVER_URL } from '../data/moods';
import { Track } from '../types/music';
import { safeArray, safeJsonParse } from '../utils/safeArray';

const AUDIO_DIR = 'nocty_audio';
const INDEX_FILE_PATH = `${AUDIO_DIR}/index.json`;
const INDEX_CACHE_KEY = 'nocty_native_audio_index_v1';
// 768 KB per chunk (divisible by 3 -> zero '=' base64 padding in intermediate chunks)
const WRITE_CHUNK_BYTES = 768 * 1024;

export interface NativeAudioTrackMeta {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  coverUrl: string;
  filePath: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: number;
}

export interface NativeAudioStorageStats {
  totalBytes: number;
  trackCount: number;
  engine: 'capacitor-filesystem' | 'indexeddb';
}

export function isNativeFilesystemAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(
      Capacitor.isNativePlatform() || window.Capacitor?.isNativePlatform?.()
    );
  } catch {
    return false;
  }
}

function inferExtension(blob: Blob, title: string): string {
  const mime = (blob.type || '').toLowerCase();
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
  if (mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac')) return 'm4a';
  if (mime.includes('flac')) return 'flac';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('wav')) return 'wav';
  if (mime.includes('webm')) return 'webm';

  const nameMatch = title.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  if (nameMatch?.[1]) return nameMatch[1];
  return 'mp3';
}

function inferMimeType(filePath: string, fallback = 'audio/mpeg'): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.m4a') || lower.endsWith('.aac')) return 'audio/mp4';
  if (lower.endsWith('.flac')) return 'audio/flac';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.webm')) return 'audio/webm';
  return fallback;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const sliceLen = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += sliceLen) {
    const chunk = bytes.subarray(i, Math.min(i + sliceLen, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const clean = base64.includes(',') ? base64.slice(base64.indexOf(',') + 1) : base64;
  const binary = atob(clean);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

async function ensureAudioDirectory(): Promise<void> {
  try {
    await Filesystem.mkdir({
      path: AUDIO_DIR,
      directory: Directory.Data,
      recursive: true,
    });
  } catch {
    // Directory already exists
  }
}

function readCachedIndex(): NativeAudioTrackMeta[] {
  try {
    const raw = localStorage.getItem(INDEX_CACHE_KEY);
    return safeArray<NativeAudioTrackMeta>(safeJsonParse(raw, []));
  } catch {
    return [];
  }
}

function writeCachedIndex(entries: NativeAudioTrackMeta[]): void {
  try {
    localStorage.setItem(INDEX_CACHE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota warnings
  }
}

async function readNativeIndex(): Promise<NativeAudioTrackMeta[]> {
  await ensureAudioDirectory();
  try {
    const res = await Filesystem.readFile({
      path: INDEX_FILE_PATH,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
    });
    const text = typeof res.data === 'string' ? res.data : await res.data.text();
    const parsed = safeJsonParse<unknown>(text, null);
    if (Array.isArray(parsed)) {
      const list = safeArray<NativeAudioTrackMeta>(parsed);
      writeCachedIndex(list);
      return list;
    }
  } catch {
    // Fallback to cached mirror if index.json doesn't exist yet
  }
  return readCachedIndex();
}

async function writeNativeIndex(entries: NativeAudioTrackMeta[]): Promise<void> {
  await ensureAudioDirectory();
  writeCachedIndex(entries);
  await Filesystem.writeFile({
    path: INDEX_FILE_PATH,
    directory: Directory.Data,
    data: JSON.stringify(entries),
    encoding: Encoding.UTF8,
    recursive: true,
  });
}

async function writeBlobInChunks(filePath: string, blob: Blob): Promise<void> {
  await ensureAudioDirectory();
  const totalSize = blob.size;

  if (totalSize === 0) {
    await Filesystem.writeFile({
      path: filePath,
      directory: Directory.Data,
      data: '',
      recursive: true,
    });
    return;
  }

  let offset = 0;
  let isFirstChunk = true;

  while (offset < totalSize) {
    const end = Math.min(offset + WRITE_CHUNK_BYTES, totalSize);
    const slice = blob.slice(offset, end);
    const buffer = await slice.arrayBuffer();
    const base64Chunk = uint8ArrayToBase64(new Uint8Array(buffer));

    if (isFirstChunk) {
      await Filesystem.writeFile({
        path: filePath,
        directory: Directory.Data,
        data: base64Chunk,
        recursive: true,
      });
      isFirstChunk = false;
    } else {
      await Filesystem.appendFile({
        path: filePath,
        directory: Directory.Data,
        data: base64Chunk,
      });
    }

    offset = end;
    if (offset < totalSize) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }
  }
}

export async function resolveNativeFilePlaybackUrl(
  filePath: string,
  mimeType = 'audio/mpeg'
): Promise<string | undefined> {
  if (!isNativeFilesystemAvailable()) return undefined;

  try {
    const { uri } = await Filesystem.getUri({
      path: filePath,
      directory: Directory.Data,
    });
    if (uri) {
      const converted = Capacitor.convertFileSrc(uri);
      if (converted) return converted;
    }
  } catch {
    // Fallback to reading file into Blob URL below
  }

  try {
    const readRes = await Filesystem.readFile({
      path: filePath,
      directory: Directory.Data,
    });
    if (typeof readRes.data === 'string') {
      const blob = base64ToBlob(readRes.data, mimeType);
      return URL.createObjectURL(blob);
    }
    return URL.createObjectURL(readRes.data);
  } catch {
    return undefined;
  }
}

export async function saveAudioTrackToNativeFs(
  track: Track,
  blob: Blob
): Promise<Track> {
  const ext = inferExtension(blob, track.title);
  const safeId = track.id.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filePath = `${AUDIO_DIR}/${safeId}.${ext}`;
  const mimeType = blob.type || inferMimeType(filePath);

  await writeBlobInChunks(filePath, blob);

  let sizeBytes = blob.size;
  try {
    const stat = await Filesystem.stat({
      path: filePath,
      directory: Directory.Data,
    });
    if (typeof stat.size === 'number' && stat.size > 0) {
      sizeBytes = stat.size;
    }
  } catch {
    // Keep blob.size if stat unavailable
  }

  const index = await readNativeIndex();
  const meta: NativeAudioTrackMeta = {
    id: track.id,
    title: track.title,
    artist: track.artist,
    album: track.album || 'Lagu Lokal',
    duration: track.duration,
    coverUrl: track.coverUrl || DEFAULT_COVER_URL,
    filePath,
    mimeType,
    sizeBytes,
    createdAt: track.createdAt,
  };

  const nextIndex = [meta, ...index.filter((item) => item.id !== track.id)].sort(
    (a, b) => b.createdAt - a.createdAt
  );
  await writeNativeIndex(nextIndex);

  const playableUrl =
    (await resolveNativeFilePlaybackUrl(filePath, mimeType)) || track.audioUrl;

  if (
    track.audioUrl?.startsWith('blob:') &&
    playableUrl &&
    playableUrl !== track.audioUrl
  ) {
    URL.revokeObjectURL(track.audioUrl);
  }

  return {
    ...track,
    album: meta.album,
    coverUrl: meta.coverUrl,
    audioUrl: playableUrl,
    sourceType: 'local',
    localFilePath: filePath,
    localFileSize: sizeBytes,
    storageEngine: 'capacitor-filesystem',
  };
}

export async function loadAudioTracksFromNativeFs(): Promise<Track[]> {
  if (!isNativeFilesystemAvailable()) return [];

  try {
    const entries = await readNativeIndex();
    if (entries.length === 0) return [];

    const validEntries: NativeAudioTrackMeta[] = [];
    const tracks: Track[] = [];

    for (const entry of entries) {
      try {
        await Filesystem.stat({
          path: entry.filePath,
          directory: Directory.Data,
        });
        const playableUrl = await resolveNativeFilePlaybackUrl(
          entry.filePath,
          entry.mimeType
        );
        if (!playableUrl) continue;

        validEntries.push(entry);
        tracks.push({
          id: entry.id,
          title: entry.title,
          artist: entry.artist,
          album: entry.album || 'Lagu Lokal',
          duration: entry.duration,
          coverUrl: entry.coverUrl || DEFAULT_COVER_URL,
          audioUrl: playableUrl,
          sourceType: 'local',
          lyrics: [],
          lyricsStatus: 'idle',
          localFilePath: entry.filePath,
          localFileSize: entry.sizeBytes,
          storageEngine: 'capacitor-filesystem',
          createdAt: entry.createdAt,
        });
      } catch {
        // File missing on disk; prune from index below
      }
    }

    if (validEntries.length !== entries.length) {
      await writeNativeIndex(validEntries);
    }

    return tracks.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function deleteAudioTrackFromNativeFs(trackId: string): Promise<void> {
  if (!isNativeFilesystemAvailable()) return;

  try {
    const entries = await readNativeIndex();
    const target = entries.find((entry) => entry.id === trackId);

    if (target?.filePath) {
      try {
        await Filesystem.deleteFile({
          path: target.filePath,
          directory: Directory.Data,
        });
      } catch {
        // Ignore if file already removed
      }
    }

    const nextEntries = entries.filter((entry) => entry.id !== trackId);
    if (nextEntries.length !== entries.length) {
      await writeNativeIndex(nextEntries);
    }
  } catch {
    // Ignore cleanup errors silently
  }
}

export async function getNativeAudioStorageStats(): Promise<NativeAudioStorageStats> {
  if (!isNativeFilesystemAvailable()) {
    return { totalBytes: 0, trackCount: 0, engine: 'indexeddb' };
  }

  const entries = await readNativeIndex();
  const totalBytes = entries.reduce((sum, entry) => sum + (entry.sizeBytes || 0), 0);
  return {
    totalBytes,
    trackCount: entries.length,
    engine: 'capacitor-filesystem',
  };
}

export async function clearAllNativeAudioTracks(): Promise<void> {
  if (!isNativeFilesystemAvailable()) return;
  try {
    const entries = await readNativeIndex();
    for (const entry of entries) {
      try {
        await Filesystem.deleteFile({
          path: entry.filePath,
          directory: Directory.Data,
        });
      } catch {
        // ignore missing file
      }
    }
    await writeNativeIndex([]);
  } catch {
    // ignore
  }
}
