import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { attachNoctyTwinServer } from './serverTwin.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface CatalogTrack {
  id: string;
  videoId?: string;
  title: string;
  rawTitle?: string;
  channelName?: string;
  description?: string;
  isVerifiedChannel?: boolean;
  artist: string;
  album: string;
  duration: number;
  coverUrl: string;
  audioUrl?: string;
  fallbackAudioUrls?: string[];
  sourceType: 'online';
  isPreview?: boolean;
}

interface InnerTubeRun {
  text?: string;
}

interface InnerTubeBadge {
  metadataBadgeRenderer?: {
    style?: string;
    tooltip?: string;
  };
}

interface InnerTubeVideoRenderer {
  videoId?: string;
  title?: { runs?: InnerTubeRun[]; simpleText?: string };
  ownerText?: { runs?: InnerTubeRun[] };
  longBylineText?: { runs?: InnerTubeRun[] };
  lengthText?: { simpleText?: string };
  ownerBadges?: InnerTubeBadge[];
  descriptionSnippet?: { runs?: InnerTubeRun[] };
  detailedMetadataSnippets?: Array<{
    snippetText?: { runs?: InnerTubeRun[] };
  }>;
}

interface SaavnQualityUrl {
  quality?: string;
  url?: string;
  link?: string;
}

interface SaavnSongItem {
  id?: string;
  name?: string;
  title?: string;
  duration?: number | string;
  album?: { name?: string } | string;
  primaryArtists?: string;
  artists?: {
    primary?: Array<{ name?: string }>;
    all?: Array<{ name?: string }>;
  };
  image?: SaavnQualityUrl[];
  downloadUrl?: SaavnQualityUrl[];
}

interface ItunesSearchResult {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
}

interface ItunesRssEntry {
  id?: { attributes?: { 'im:id'?: string } };
  'im:name'?: { label?: string };
  'im:artist'?: { label?: string };
  'im:collection'?: { 'im:name'?: { label?: string } };
  'im:image'?: Array<{ label?: string }>;
  link?: Array<{ attributes?: { href?: string; type?: string } }> | { attributes?: { href?: string } };
}

interface DeezerSearchItem {
  id?: number;
  title?: string;
  duration?: number;
  preview?: string;
  artist?: { name?: string };
  album?: { title?: string; cover_xl?: string; cover_big?: string; cover_medium?: string };
}

function decodeText(input: string): string {
  return input
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function normalizeSearchText(input: string): string {
  return decodeText(input)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function collapseRepeatedChars(input: string): string {
  return input.replace(/([a-z0-9])\1+/gi, '$1');
}

function normalizeTypoSearchText(input: string): string {
  return collapseRepeatedChars(normalizeSearchText(input)).replace(/\s+/g, ' ').trim();
}

function getTypoQueryVariant(rawQuery: string): string {
  const trimmed = rawQuery.trim();
  if (!trimmed) return '';
  let cleaned = trimmed.replace(/([a-z])\1{2,}/gi, '$1');
  cleaned = cleaned.replace(/([aiu])\1+/gi, '$1');
  cleaned = cleaned.replace(/([jkhqvwxyz])\1+/gi, '$1');
  cleaned = cleaned.replace(/([bcdfghjklmnpqrstvwxyz])([bcdfghjklmnpqrstvwxyz])\2+/gi, '$1$2');
  cleaned = cleaned.replace(/\b([a-z]*[aiueo])([dfgkmpqrvx])\2+\b/gi, '$1$2');
  return cleaned.replace(/\s+/g, ' ').trim();
}

function compactSearchText(input: string): string {
  return normalizeSearchText(input).replace(/\s+/g, '');
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (Math.abs(m - n) > 4) return Math.abs(m - n);

  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

function bigramSimilarity(a: string, b: string): number {
  if (a.length < 2 || b.length < 2) return 0;
  const getBigrams = (str: string) => {
    const map = new Map<string, number>();
    for (let i = 0; i < str.length - 1; i++) {
      const bg = str.slice(i, i + 2);
      map.set(bg, (map.get(bg) || 0) + 1);
    }
    return map;
  };
  const mapA = getBigrams(a);
  const mapB = getBigrams(b);
  let intersection = 0;
  let totalA = 0;
  let totalB = 0;
  for (const v of mapA.values()) totalA += v;
  for (const v of mapB.values()) totalB += v;
  for (const [bg, countA] of mapA.entries()) {
    const countB = mapB.get(bg) || 0;
    intersection += Math.min(countA, countB);
  }
  return (2 * intersection) / (totalA + totalB || 1);
}

function normalizeDedupKey(title: string, artist: string): string {
  const cleanT = title
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cleanA = artist
    .toLowerCase()
    .split(/,|&|\bfeat\.?\b|\bft\.?\b|\bx\b/i)[0]
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${cleanT}::${cleanA}`;
}

function parseLengthSeconds(lengthText?: string): number {
  if (!lengthText) return 0;
  const parts = lengthText
    .trim()
    .split(':')
    .map((p) => parseInt(p, 10));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function cleanChannelName(owner?: string): string {
  if (!owner) return 'Artis';
  return (
    decodeText(owner)
      .replace(/\s*-\s*Topic$/i, '')
      .replace(/\s*Official$/i, '')
      .replace(/VEVO$/i, '')
      .trim() || 'Artis'
  );
}

function cleanMusicTitleAndArtist(rawTitle: string, rawOwner?: string): { title: string; artist: string } {
  const cleaned = decodeText(rawTitle)
    .replace(
      /\s*[\(\[]\s*(Official\s*(Music\s*)?Video|Official\s*Lyric\s*Video|Official\s*Audio|Lyric\s*Video|Lyrics?|Lirik|Audio|Visualizer|HD|HQ|4K|MV|Live\s*Performance|Stripped\s*Version(?:\s*-\s*Official\s*Audio)?)\s*[\)\]]/gi,
      ''
    )
    .replace(/\s*\|\s*(Official|Lyrics?|Lirik|Audio).*$/gi, '')
    .trim();

  const fallbackArtist = cleanChannelName(rawOwner);
  const dashIdx = cleaned.indexOf(' - ');
  if (dashIdx > 0 && dashIdx < cleaned.length - 3) {
    const left = cleaned.slice(0, dashIdx).trim();
    const right = cleaned.slice(dashIdx + 3).trim();
    if (left.length <= 48 && right.length >= 2) {
      return {
        artist: left,
        title: right,
      };
    }
  }

  return {
    artist: fallbackArtist,
    title: cleaned || decodeText(rawTitle),
  };
}

function scoreEmbedFriendly(rawTitle: string, rawOwner: string): number {
  const t = rawTitle.toLowerCase();
  const o = rawOwner.toLowerCase();
  let score = 0;
  if (o.endsWith('- topic')) score += 5;
  if (t.includes('official audio')) score += 4;
  if (t.includes('lyric video') || t.includes('lyrics') || t.includes('lirik')) score += 3;
  if (t.includes('audio')) score += 2;
  if (t.includes('official music video') || t.includes('mv')) score -= 1;
  return score;
}

function extractVideoRenderers(payload: unknown): InnerTubeVideoRenderer[] {
  const root = payload as {
    contents?: {
      twoColumnSearchResultsRenderer?: {
        primaryContents?: {
          sectionListRenderer?: {
            contents?: Array<{
              itemSectionRenderer?: {
                contents?: Array<{ videoRenderer?: InnerTubeVideoRenderer }>;
              };
            }>;
          };
        };
      };
    };
  };

  const sections =
    root?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
  const results: InnerTubeVideoRenderer[] = [];

  for (const section of sections) {
    const items = section?.itemSectionRenderer?.contents || [];
    for (const item of items) {
      if (item?.videoRenderer?.videoId) {
        results.push(item.videoRenderer);
      }
    }
  }
  return results;
}

const OFFICIAL_CHANNEL_REGEX =
  /(vevo|official|records|music|entertainment|musica(?:\s*studios)?|sun\s*eater|suneater|berita\s*angkasa|aquarius|nagaswara|trinity|sony|warner|universal|88rising|label|studio|proaktif|blackboard|ascada|pelangi|falcon|columbia|atlantic|republic|interscope|def\s*jam|rca|capitol|island|parlophone|emi|bmg|smtown|yg|jyp|hybe|bighit)/i;

const AMATEUR_VIDEO_REGEX =
  /\b(karaoke|smule|starmaker|guitar\s*cover|piano\s*cover|drum\s*cover|bass\s*cover|violin\s*cover|vocal\s*cover|acoustic\s*cover|slowed|reverb|nightcore|8d\s*audio|sped\s*up|fan\s*made|fanmade|parody|reaction|tutorial|chord|ringtone)\b/i;

const STRICT_MV_BLOCKED_TITLE_REGEX =
  /\b(audio|static|lyrics?|lirik|karaoke|cover|slowed|sped\s*up|reverb|nightcore|instrumental|8d\s*audio)\b/i;

function isOfficialChannelOrLabel(
  channelOwner: string,
  isVerified = false,
  artistHint = ''
): boolean {
  if (!channelOwner || /-\s*topic\b/i.test(channelOwner)) return false;
  if (isVerified) return true;
  if (OFFICIAL_CHANNEL_REGEX.test(channelOwner)) return true;
  if (artistHint) {
    const normChannel = normalizeSearchText(channelOwner);
    const normArtist = normalizeSearchText(artistHint);
    if (normArtist.length >= 3 && normChannel.includes(normArtist)) return true;
  }
  return false;
}

function isAmateurOrUnofficialCover(rawTitle: string, channelOwner: string): boolean {
  if (AMATEUR_VIDEO_REGEX.test(rawTitle)) return true;
  if (/\bcover\b/i.test(rawTitle)) {
    const hasOfficialTag = /\bofficial\b/i.test(rawTitle) || isOfficialChannelOrLabel(channelOwner);
    return !hasOfficialTag;
  }
  return false;
}

function isStrictBlockedMusicVideo(
  rawTitle: string,
  channelOwner: string,
  description: string
): boolean {
  if (/-\s*topic\b/i.test(channelOwner)) return true;
  if (/provided\s+to\s+youtube/i.test(description)) return true;
  if (STRICT_MV_BLOCKED_TITLE_REGEX.test(rawTitle)) return true;
  return false;
}

function scoreOfficialMusicVideo(
  rawTitle: string,
  channelOwner: string,
  description: string,
  isVerified = false,
  artistHint = ''
): number {
  if (isStrictBlockedMusicVideo(rawTitle, channelOwner, description)) return -1000;

  const t = rawTitle.toLowerCase();
  const isOfficialChannel = isOfficialChannelOrLabel(channelOwner, isVerified, artistHint);
  const hasOfficialMvTitle = t.includes('official music video') || t.includes('official mv');
  const hasMusicVideoTitle = hasOfficialMvTitle || t.includes('music video');
  let score = 0;

  // Top Priority (+150 pts): Official Music Video / Official MV uploaded by official artist/label channel
  if (hasOfficialMvTitle && isOfficialChannel) {
    score += 150;
  } else {
    // Priority 1 (+100 pts): Official Music Video, Official MV, or Music Video
    if (hasMusicVideoTitle) {
      score += 100;
    }

    // Priority 2 (+60 pts): Official Video or official label / VEVO / verified artist channel
    if (t.includes('official video') || isOfficialChannel) {
      score += 60;
    }
  }

  if (/\bmv\b/.test(t)) score += 15;
  if (t.includes('live') || t.includes('concert') || t.includes('acoustic')) score -= 25;
  if (t.includes('visualizer')) score -= 10;

  return score;
}

async function queryYouTubeInnerTube(
  query: string,
  limit: number,
  mode: 'audio' | 'mv' = 'audio',
  expectedDuration = 0,
  artistHint = ''
): Promise<CatalogTrack[]> {
  const response = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: 'WEB',
          clientVersion: '2.20241126.01.00',
        },
      },
      query,
    }),
    signal: AbortSignal.timeout(7000),
  });

  if (!response.ok) {
    throw new Error(`YouTube search HTTP ${response.status}`);
  }

  const data: unknown = await response.json();
  const renderers = extractVideoRenderers(data);
  const wantsLong = /mix|album|mashup|medley|playlist|live\s+concert/i.test(query);
  const wantsAmateur = /\b(karaoke|cover|reaction|tutorial|slowed|reverb|nightcore|sped\s*up)\b/i.test(query);

  const candidates: Array<{ track: CatalogTrack; score: number }> = [];
  const seenKeys = new Set<string>();
  const seenIds = new Set<string>();

  for (const vr of renderers) {
    const videoId = vr.videoId;
    if (!videoId || seenIds.has(videoId)) continue;

    const rawTitle =
      vr.title?.runs?.map((r) => r.text || '').join('') || vr.title?.simpleText || '';
    if (!rawTitle) continue;

    if (!wantsLong && /\b(full\s*album|playlist|kumpulan\s*lagu|nonstop|1\s*jam|compil)/i.test(rawTitle)) {
      continue;
    }

    const rawOwner =
      vr.ownerText?.runs?.[0]?.text || vr.longBylineText?.runs?.[0]?.text || '';
    const description = decodeText(
      vr.detailedMetadataSnippets?.[0]?.snippetText?.runs?.map((r) => r.text || '').join('') ||
        vr.descriptionSnippet?.runs?.map((r) => r.text || '').join('') ||
        ''
    );
    const isVerifiedChannel = Boolean(
      vr.ownerBadges?.some((b) =>
        /VERIFIED|OFFICIAL_ARTIST/i.test(
          `${b?.metadataBadgeRenderer?.style || ''} ${b?.metadataBadgeRenderer?.tooltip || ''}`
        )
      )
    );

    const maxDurationCap = mode === 'mv' ? Math.max(900, expectedDuration + 150) : 720;
    const duration = parseLengthSeconds(vr.lengthText?.simpleText);
    if (duration < 45 || (!wantsLong && duration > maxDurationCap)) continue;

    if (mode === 'mv') {
      if (isStrictBlockedMusicVideo(rawTitle, rawOwner, description)) continue;
      if (expectedDuration > 45) {
        const diff = duration - expectedDuration;
        if (diff < -30 || diff > 150) continue;
      }
    } else if (!wantsAmateur && isAmateurOrUnofficialCover(rawTitle, rawOwner)) {
      continue;
    }

    const { title, artist } = cleanMusicTitleAndArtist(rawTitle, rawOwner);
    const dedupKey = mode === 'mv' ? videoId : normalizeDedupKey(title, artist);
    if (seenKeys.has(dedupKey)) continue;

    seenIds.add(videoId);
    seenKeys.add(dedupKey);

    const inferredArtistHint =
      artistHint || (query.includes(' - ') ? query.split(' - ')[0].trim() : '');
    const mvScore =
      mode === 'mv'
        ? scoreOfficialMusicVideo(rawTitle, rawOwner, description, isVerifiedChannel, inferredArtistHint)
        : scoreEmbedFriendly(rawTitle, rawOwner);

    candidates.push({
      score: mvScore,
      track: {
        id: `yt-${videoId}`,
        videoId,
        title,
        rawTitle: decodeText(rawTitle),
        channelName: decodeText(rawOwner),
        description,
        isVerifiedChannel,
        artist,
        album: 'YouTube Music',
        duration,
        coverUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        sourceType: 'online',
        isPreview: false,
      },
    });
  }

  return candidates
    .map((item, idx) => ({
      item,
      rank: mode === 'mv' ? item.score * 10 - idx : idx - item.score * 0.45,
    }))
    .sort((a, b) => (mode === 'mv' ? b.rank - a.rank : a.rank - b.rank))
    .slice(0, limit)
    .map((entry) => entry.item.track);
}

function parseQualityScore(quality?: string): number {
  if (!quality) return 0;
  const m = quality.match(/(\d+)/);
  return m ? parseInt(m[1], 10) : 0;
}

async function queryJioSaavn(query: string, limit = 30): Promise<CatalogTrack[]> {
  const endpoints = [
    `https://saavn.dev/api/search/songs?query=${encodeURIComponent(query)}&limit=${limit}`,
    `https://saavn.sumit.co/api/search/songs?query=${encodeURIComponent(query)}&limit=${limit}`,
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        data?: { results?: SaavnSongItem[] };
        results?: SaavnSongItem[];
      };
      const items = json?.data?.results || json?.results || [];
      if (!Array.isArray(items) || items.length === 0) continue;

      const mapped: CatalogTrack[] = [];
      for (const item of items) {
        const title = decodeText(item.name || item.title || '');
        if (!title) continue;
        if (/karaoke\s*version/i.test(title) && !/karaoke/i.test(query)) continue;

        const artistList =
          item.artists?.primary?.map((a) => decodeText(a.name || '')).filter(Boolean) || [];
        const artist =
          artistList.join(', ') ||
          (item.primaryArtists ? decodeText(item.primaryArtists) : '') ||
          item.artists?.all?.[0]?.name ||
          'Artis';

        const albumRaw = typeof item.album === 'string' ? item.album : item.album?.name;
        const album = albumRaw ? decodeText(albumRaw) : 'Single';

        const images = [...(item.image || [])]
          .map((i) => ({ url: i.url || i.link || '', score: parseQualityScore(i.quality) }))
          .filter((i) => i.url.startsWith('http'))
          .sort((a, b) => b.score - a.score);

        const downloads = [...(item.downloadUrl || [])]
          .map((d) => ({ url: d.url || d.link || '', score: parseQualityScore(d.quality) }))
          .filter((d) => d.url.startsWith('http'))
          .sort((a, b) => b.score - a.score)
          .map((d) => d.url);

        const dur =
          typeof item.duration === 'number'
            ? item.duration
            : typeof item.duration === 'string'
              ? parseInt(item.duration, 10)
              : 210;

        mapped.push({
          id: `saavn-${item.id || Math.random().toString(36).slice(2, 9)}`,
          title,
          artist,
          album,
          duration: Number.isFinite(dur) && dur > 0 ? dur : 210,
          coverUrl: images[0]?.url || '',
          audioUrl: downloads[0],
          fallbackAudioUrls: downloads.slice(1),
          sourceType: 'online',
          isPreview: false,
        });
      }
      if (mapped.length > 0) return mapped;
    } catch {
      // Try next mirror
    }
  }
  return [];
}

async function fetchItunesByCountry(
  query: string,
  country: 'ID' | 'US',
  limit = 25
): Promise<CatalogTrack[]> {
  try {
    const lang = country === 'ID' ? 'id_id' : 'en_us';
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&country=${country}&lang=${lang}&media=music&entity=song&limit=${limit}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4800) });
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: ItunesSearchResult[] };
    const results = Array.isArray(json?.results) ? json.results : [];

    return results
      .filter((r) => Boolean(r.trackName && r.artistName))
      .map((r) => ({
        id: `itunes-${r.trackId ?? Math.random().toString(36).slice(2, 9)}`,
        title: decodeText(r.trackName || 'Lagu'),
        artist: decodeText(r.artistName || 'Artis'),
        album: decodeText(r.collectionName || 'Single'),
        duration: r.trackTimeMillis && r.trackTimeMillis > 0 ? Math.round(r.trackTimeMillis / 1000) : 210,
        coverUrl: r.artworkUrl100 ? r.artworkUrl100.replace('100x100bb', '600x600bb') : '',
        audioUrl: r.previewUrl,
        sourceType: 'online' as const,
        isPreview: false,
      }));
  } catch {
    return [];
  }
}

async function queryItunes(query: string, limit = 30): Promise<CatalogTrack[]> {
  const [idTracks, usTracks] = await Promise.all([
    fetchItunesByCountry(query, 'ID', limit),
    fetchItunesByCountry(query, 'US', limit),
  ]);

  const combined: CatalogTrack[] = [];
  const seen = new Set<string>();
  const maxLen = Math.max(idTracks.length, usTracks.length);

  for (let i = 0; i < maxLen && combined.length < limit * 2; i++) {
    for (const list of [idTracks, usTracks]) {
      const t = list[i];
      if (!t) continue;
      const key = normalizeDedupKey(t.title, t.artist);
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(t);
    }
  }
  return combined.slice(0, limit);
}

async function queryDeezer(query: string, limit = 25): Promise<CatalogTrack[]> {
  try {
    const url = `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=${limit}`;
    const res = await fetch(url, {
      headers: { 'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7' },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { data?: DeezerSearchItem[] };
    const items = Array.isArray(json?.data) ? json.data : [];

    return items
      .filter((r) => Boolean(r.title && r.artist?.name))
      .map((r) => ({
        id: `deezer-${r.id ?? Math.random().toString(36).slice(2, 9)}`,
        title: decodeText(r.title || 'Lagu'),
        artist: decodeText(r.artist?.name || 'Artis'),
        album: decodeText(r.album?.title || 'Single'),
        duration: r.duration && r.duration > 0 ? Math.round(r.duration) : 210,
        coverUrl: r.album?.cover_xl || r.album?.cover_big || r.album?.cover_medium || '',
        audioUrl: r.preview,
        sourceType: 'online' as const,
        isPreview: false,
      }));
  } catch {
    return [];
  }
}

async function queryPipedMusicFallback(query: string, limit = 15): Promise<CatalogTrack[]> {
  const pipedMirrors = [
    'https://pipedapi.kavin.rocks',
    'https://api.piped.private.coffee',
  ];

  for (const mirror of pipedMirrors) {
    try {
      const url = `${mirror}/search?q=${encodeURIComponent(query)}&filter=music_songs`;
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        items?: Array<{
          url?: string;
          title?: string;
          uploaderName?: string;
          thumbnail?: string;
          duration?: number;
        }>;
      };
      const items = Array.isArray(json?.items) ? json.items : [];
      const mapped: CatalogTrack[] = [];
      for (const item of items) {
        const match = item.url?.match(/[?&]v=([a-zA-Z0-9_-]{11})/) || item.url?.match(/\/watch\?v=([a-zA-Z0-9_-]{11})/);
        const videoId = match?.[1];
        if (!videoId || !item.title) continue;
        const dur = item.duration && item.duration > 40 ? Math.round(item.duration) : 210;
        const { title, artist } = cleanMusicTitleAndArtist(item.title, item.uploaderName);
        mapped.push({
          id: `yt-${videoId}`,
          videoId,
          title,
          artist,
          album: 'YouTube Music',
          duration: dur,
          coverUrl: item.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          sourceType: 'online',
          isPreview: false,
        });
        if (mapped.length >= limit) break;
      }
      if (mapped.length > 0) return mapped;
    } catch {
      // Try next mirror
    }
  }
  return [];
}

async function fetchAppleTopChart(country: string, limit = 20): Promise<CatalogTrack[]> {
  try {
    const url = `https://itunes.apple.com/${encodeURIComponent(country)}/rss/topsongs/limit=${limit}/json`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5500) });
    if (!res.ok) return [];
    const json = (await res.json()) as { feed?: { entry?: ItunesRssEntry[] } };
    const entries = Array.isArray(json?.feed?.entry) ? json.feed.entry : [];

    return entries
      .map((entry, idx) => {
        const title = decodeText(entry['im:name']?.label || '');
        const artist = decodeText(entry['im:artist']?.label || '');
        if (!title || !artist) return null;

        const imgs = entry['im:image'] || [];
        const rawImg = imgs[imgs.length - 1]?.label || '';
        const coverUrl = rawImg
          ? rawImg.replace(/\d+x\d+bb/, '600x600bb')
          : '';

        let previewUrl: string | undefined;
        if (Array.isArray(entry.link)) {
          const audioLink = entry.link.find((l) => l.attributes?.type?.includes('audio'));
          previewUrl = audioLink?.attributes?.href;
        }

        const chartId = entry.id?.attributes?.['im:id'] || `${country}-${idx}`;
        return {
          id: `chart-${country}-${chartId}`,
          title,
          artist,
          album: decodeText(entry['im:collection']?.['im:name']?.label || 'Top Charts'),
          duration: 210,
          coverUrl,
          audioUrl: previewUrl,
          sourceType: 'online' as const,
          isPreview: false,
        };
      })
      .filter((t): t is NonNullable<typeof t> => t !== null);
  } catch {
    return [];
  }
}

const POPULAR_ARTIST_BOOST_SET = new Set([
  'hindia',
  '.feast',
  'feast',
  'tulus',
  'bernadya',
  'nadin amizah',
  'sal priadi',
  'pamungkas',
  'feby putri',
  'mahalini',
  'lyodra',
  'tiara andini',
  'rizky febian',
  'juicy luicy',
  'sheila on 7',
  'dewa 19',
  'dewa',
  'noah',
  'peterpan',
  'padi',
  'ungu',
  'nidji',
  'niki',
  'rich brian',
  'ardhito pramono',
  'nadhif basalamah',
  'raisa',
  'afgan',
  'yura yunita',
  'kunto aji',
  'reality club',
  'fourtwnty',
  'payung teduh',
  'danilla',
  'efek rumah kaca',
  'barasuara',
  'perunggu',
  'the weeknd',
  'bruno mars',
  'taylor swift',
  'billie eilish',
  'ariana grande',
  'dua lipa',
  'coldplay',
  'sza',
  'joji',
  'daniel caesar',
  'frank ocean',
  'keshi',
  'laufey',
  'lany',
  'sabrina carpenter',
  'harry styles',
  'arctic monkeys',
  'radiohead',
  'olivia rodrigo',
  'bts',
  'blackpink',
  'newjeans',
  'bigbang',
  'seventeen',
  'twice',
  'aespa',
  'ive',
  'jungkook',
  'iu',
]);

const SPAM_MUSIC_TERM_RULES: Array<{ trackRegex: RegExp; queryRegex: RegExp }> = [
  { trackRegex: /\bkoplo\b/i, queryRegex: /\bkoplo\b/i },
  { trackRegex: /\bdangdut\b/i, queryRegex: /\bdangdut\b/i },
  { trackRegex: /\bremix(?:ed|es)?\b|\brimek\b/i, queryRegex: /\b(remix|rimek)\b/i },
  { trackRegex: /jedag/i, queryRegex: /jedag/i },
  { trackRegex: /(?:^|[\s(\[-])dj\s+|\bdj\b/i, queryRegex: /\bdj\b/i },
  { trackRegex: /\bfull\s*bass\b/i, queryRegex: /full\s*bass/i },
  { trackRegex: /\bkaraoke\b/i, queryRegex: /\bkaraoke\b/i },
  { trackRegex: /\bcover\b/i, queryRegex: /\bcover\b/i },
  { trackRegex: /\bsped\s*up\b/i, queryRegex: /sped\s*up/i },
  { trackRegex: /\bslowed\b/i, queryRegex: /\bslowed\b/i },
  { trackRegex: /\breverb\b/i, queryRegex: /\breverb\b/i },
  { trackRegex: /\borgan\s*tunggal\b/i, queryRegex: /organ\s*tunggal/i },
  { trackRegex: /\binstrumental\b/i, queryRegex: /\binstrumental\b/i },
];

function hasSpamMusicPenalty(track: CatalogTrack, userQuery = ''): boolean {
  const haystack = `${track.title || ''} ${track.artist || ''} ${track.rawTitle || ''} ${
    track.album || ''
  }`.toLowerCase();
  const qLower = userQuery.toLowerCase();
  for (const rule of SPAM_MUSIC_TERM_RULES) {
    if (rule.trackRegex.test(haystack) && !rule.queryRegex.test(qLower)) {
      return true;
    }
  }
  return false;
}

function filterCleanCuratedTracks(tracks: CatalogTrack[]): CatalogTrack[] {
  return tracks.filter((t) => !hasSpamMusicPenalty(t, ''));
}

function scoreTrackRelevance(
  track: CatalogTrack,
  query: string,
  orderIdx: number,
  sourceHits = 1
): number {
  const q = normalizeSearchText(query);
  if (!q) return -orderIdx * 0.1;

  const t = normalizeSearchText(track.title);
  const a = normalizeSearchText(track.artist);
  const qSqueezed = normalizeTypoSearchText(query);
  const tSqueezed = normalizeTypoSearchText(track.title);
  const aSqueezed = normalizeTypoSearchText(track.artist);

  const qCompact = compactSearchText(query);
  const tCompact = compactSearchText(track.title);
  const aCompact = compactSearchText(track.artist);
  const qSqueezedCompact = qSqueezed.replace(/\s+/g, '');
  const tSqueezedCompact = tSqueezed.replace(/\s+/g, '');
  const aSqueezedCompact = aSqueezed.replace(/\s+/g, '');
  const combinedCompact = `${tCompact}${aCompact}`;

  // Stronger upstream popularity-rank curve (Apple iTunes order carries strong weight)
  let score = Math.max(0, 16 - orderIdx * 0.85);

  // Official iTunes Search API release priority
  if (track.id.startsWith('itunes-') || track.id.startsWith('chart-')) {
    score += 42;
  }

  // Multi-catalog consensus bonus
  if (sourceHits > 1) {
    score += Math.min(26, (sourceHits - 1) * 10);
  }

  // Exact or prefix match on artist / title
  if (a === q || (qSqueezed && aSqueezed === qSqueezed)) score += 28;
  else if (a.startsWith(q) || a.includes(q) || (qSqueezed && aSqueezed.includes(qSqueezed))) score += 16;

  if (t === q || (qSqueezed && tSqueezed === qSqueezed)) score += 36;
  else if (t.startsWith(q) || (qSqueezed && tSqueezed.startsWith(qSqueezed))) score += 22;
  else if (t.includes(q) || (qSqueezed && tSqueezed.includes(qSqueezed))) score += 14;

  // Compact match catches joined/split queries & repeated-letter typos
  if (qSqueezedCompact.length >= 4) {
    if (tCompact === qCompact || tSqueezedCompact === qSqueezedCompact) score += 30;
    else if (tCompact.includes(qCompact) || tSqueezedCompact.includes(qSqueezedCompact)) score += 22;
    else if (aCompact === qCompact || aSqueezedCompact === qSqueezedCompact) score += 22;
    else if (combinedCompact.includes(qCompact)) score += 16;
    else {
      const simTitle = bigramSimilarity(qSqueezedCompact, tSqueezedCompact);
      const simCombined = bigramSimilarity(qSqueezedCompact, `${tSqueezedCompact}${aSqueezedCompact}`);
      const bestSim = Math.max(simTitle, simCombined);
      if (bestSim >= 0.55) {
        score += bestSim * 22;
      }
    }
  }

  // Fuzzy token matching
  const qTokens = qSqueezed.split(' ').filter((tok) => tok.length >= 2);
  const targetTokens = `${tSqueezed} ${aSqueezed}`.split(' ').filter((tok) => tok.length >= 2);
  if (qTokens.length > 0) {
    let tokenScore = 0;
    for (const qt of qTokens) {
      if (aSqueezed.includes(qt) || tSqueezed.includes(qt)) {
        tokenScore += 5;
        continue;
      }
      const maxDist = qt.length >= 7 ? 2 : qt.length >= 4 ? 1 : 0;
      if (maxDist > 0) {
        const fuzzyHit = targetTokens.some((tt) => levenshteinDistance(qt, tt) <= maxDist);
        if (fuzzyHit) {
          tokenScore += 3.5;
        }
      }
    }
    score += tokenScore;
  }

  // Official primary artist & label boost
  const primaryArtistLower = track.artist
    .toLowerCase()
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\s*vevo$/i, '')
    .split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0]
    .trim();
  if (POPULAR_ARTIST_BOOST_SET.has(primaryArtistLower)) {
    score += 28;
  }
  if (track.isVerifiedChannel || /vevo|official/i.test(track.channelName || '')) {
    score += 7;
  }

  if (track.duration >= 90) score += 1.5;

  // Strict Anti-Spam Music Penalty: force remix/koplo/dangdut/jedag/dj/full bass/karaoke/cover/sped up/slowed/reverb/organ tunggal/instrumental to the bottom
  if (hasSpamMusicPenalty(track, query)) {
    score -= 260;
  }

  const combinedRaw = `${track.title} ${track.artist} ${track.rawTitle || ''}`.toLowerCase();
  if (
    !/(masala|biography|tribute|ringtone|parody|mashup)/.test(qSqueezed) &&
    /\b(masala|biography|song\s+for|not\s+a\s+.*song|tribute|ringtone|parody)\b/i.test(combinedRaw)
  ) {
    score -= 120;
  }

  return score;
}

function mergeAndDeduplicate(lists: CatalogTrack[][], limit: number, query = ''): CatalogTrack[] {
  const merged: CatalogTrack[] = [];
  const byKey = new Map<string, number>();
  const hitCounts = new Map<string, number>();

  const maxLen = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < maxLen && merged.length < limit * 2; i++) {
    for (const list of lists) {
      const track = list[i];
      if (!track || !track.title) continue;
      const key = normalizeDedupKey(track.title, track.artist);
      hitCounts.set(key, (hitCounts.get(key) || 0) + 1);
      const existingIdx = byKey.get(key);
      if (existingIdx !== undefined) {
        const existing = merged[existingIdx];
        if (!existing.coverUrl && track.coverUrl) existing.coverUrl = track.coverUrl;
        if (!existing.videoId && track.videoId) existing.videoId = track.videoId;
        if (!existing.rawTitle && track.rawTitle) existing.rawTitle = track.rawTitle;
        if (!existing.channelName && track.channelName) existing.channelName = track.channelName;
        if (!existing.isVerifiedChannel && track.isVerifiedChannel) {
          existing.isVerifiedChannel = track.isVerifiedChannel;
        }
        if (!existing.audioUrl && track.audioUrl) existing.audioUrl = track.audioUrl;
        continue;
      }
      byKey.set(key, merged.length);
      merged.push(track);
    }
  }

  if (!query.trim()) {
    return merged.slice(0, limit);
  }

  return merged
    .map((track, idx) => {
      const key = normalizeDedupKey(track.title, track.artist);
      return {
        track,
        score: scoreTrackRelevance(track, query, idx, hitCounts.get(key) || 1),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.track);
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // iTunes ID + US Primary Catalog Search (Spotify-tier official metadata; YouTube only as fallback or background audio/MV playback)
  app.get('/api/music-search', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 140) : '';
    if (!rawQ) {
      res.status(400).json({ error: 'Query parameter q is required', tracks: [] });
      return;
    }

    const cleanedQ = getTypoQueryVariant(rawQ) || rawQ;
    const activeQ = cleanedQ !== rawQ ? cleanedQ : rawQ;
    const rawLimit = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : 40;
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(50, rawLimit)) : 40;
    const wantsExplicitModifier = /\b(koplo|dangdut|remix|jedag|dj|full\s*bass|karaoke|cover|sped\s*up|slowed|reverb|organ\s*tunggal|instrumental|live)\b/i.test(
      activeQ
    );

    try {
      const itunesTracks = await queryItunes(activeQ, 35);
      const cleanItunesCount = itunesTracks.filter((t) => !hasSpamMusicPenalty(t, activeQ)).length;

      let deezerTracks: CatalogTrack[] = [];
      let saavnTracks: CatalogTrack[] = [];
      let ytTracks: CatalogTrack[] = [];

      // Only supplement from secondary catalogs if iTunes ID+US yielded fewer than 8 clean official tracks or user explicitly requested a remix/cover/live modifier
      if (cleanItunesCount < 8 || wantsExplicitModifier) {
        const tokenCount = activeQ.split(/\s+/).filter(Boolean).length;
        const ytSongQuery =
          wantsExplicitModifier || tokenCount >= 2 ? activeQ : `${activeQ} lagu official`;

        const [deezerRes, saavnRes, ytRes] = await Promise.allSettled([
          queryDeezer(activeQ, 20),
          queryJioSaavn(activeQ, 15),
          queryYouTubeInnerTube(ytSongQuery, 18).then(async (tracks) =>
            tracks.length > 0 ? tracks : queryPipedMusicFallback(activeQ, 12)
          ),
        ]);

        deezerTracks = deezerRes.status === 'fulfilled' ? deezerRes.value : [];
        saavnTracks = saavnRes.status === 'fulfilled' ? saavnRes.value : [];
        ytTracks = ytRes.status === 'fulfilled' ? ytRes.value : [];
      }

      const merged = mergeAndDeduplicate(
        [itunesTracks, deezerTracks, ytTracks, saavnTracks],
        limit,
        activeQ
      );

      res.setHeader('Cache-Control', 'public, max-age=120');
      res.json({ tracks: merged });
    } catch {
      res.status(502).json({ error: 'Search unavailable', tracks: [] });
    }
  });

  // Gemini AI Mood Shuffle Endpoint: Analyzes current track audio features & filters queue by energy and tempo
  app.post('/api/gemini/mood-shuffle', async (req, res) => {
    const { currentTrack, candidateTracks, sessionTracks } = req.body || {};
    if (!currentTrack || !Array.isArray(candidateTracks) || candidateTracks.length === 0) {
      res.status(400).json({
        error: 'currentTrack and candidateTracks are required',
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY belum diatur. Periksa panel Settings > Secrets.',
      });
      return;
    }

    const candidatesSlice = candidateTracks.slice(0, 40).map((t: any) => ({
      id: String(t.id),
      title: String(t.title || ''),
      artist: String(t.artist || ''),
      album: String(t.album || ''),
      duration: Number(t.duration || 210),
    }));
    const validIds = new Set(candidatesSlice.map((t: { id: string }) => t.id));

    const recentSessionSummary = Array.isArray(sessionTracks) && sessionTracks.length > 0
      ? sessionTracks
          .slice(0, 3)
          .map((t: any) => `"${t.title}" - ${t.artist}`)
          .join(', ')
      : 'None';

    try {
      const prompt = `Analyze the current track's audio features from its metadata and current listening session:
Current Track: "${currentTrack.title}" by "${currentTrack.artist}" (album: "${currentTrack.album || 'Unknown'}", duration: ${currentTrack.duration || 210}s)
Recent Session Context: ${recentSessionSummary}

1. Estimate the current track's energy level ("low", "medium", or "high"), tempo in BPM (integer), tempo feel ("Slow", "Mid-tempo", or "Upbeat"), and a concise 2-word mood profile (e.g. "Late Night", "Indie Chill", "Upbeat Pop").
2. Evaluate each candidate track below and filter which ones genuinely match the energy and tempo of this current listening session ("matchedTrackIds", ordered from best match to least, keeping at least the top 3 closest matches if the pool is small).
3. Also provide "orderedTrackIds" ranking all candidates by closeness in energy and tempo.
4. Provide a short 1-sentence Indonesian summary explaining the session's vibe and tempo match.

Candidate tracks:
${JSON.stringify(candidatesSlice)}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              energy: {
                type: Type.STRING,
                description: 'Estimated energy level: low, medium, or high.',
              },
              tempoBpm: {
                type: Type.INTEGER,
                description: 'Estimated tempo in beats per minute (BPM).',
              },
              tempoLabel: {
                type: Type.STRING,
                description: 'Tempo feel label: Slow, Mid-tempo, or Upbeat.',
              },
              moodProfile: {
                type: Type.STRING,
                description: 'Concise 2-word mood profile for the current session.',
              },
              summary: {
                type: Type.STRING,
                description: 'Short 1-sentence Indonesian summary of the analyzed energy and tempo.',
              },
              matchedTrackIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Candidate track IDs that match the session energy and tempo, best match first.',
              },
              orderedTrackIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'All candidate track IDs ordered by energy and tempo similarity.',
              },
            },
            required: [
              'energy',
              'tempoBpm',
              'tempoLabel',
              'moodProfile',
              'summary',
              'matchedTrackIds',
              'orderedTrackIds',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const matchedTrackIds: string[] = Array.isArray(parsed.matchedTrackIds)
        ? Array.from(new Set(parsed.matchedTrackIds.filter((id: unknown): id is string => typeof id === 'string' && validIds.has(id))))
        : [];
      const orderedTrackIds: string[] = Array.isArray(parsed.orderedTrackIds)
        ? Array.from(new Set(parsed.orderedTrackIds.filter((id: unknown): id is string => typeof id === 'string' && validIds.has(id))))
        : [];

      // Append any valid candidate IDs omitted by the model to orderedTrackIds
      for (const c of candidatesSlice) {
        if (!orderedTrackIds.includes(c.id)) {
          orderedTrackIds.push(c.id);
        }
      }

      res.json({
        energy: typeof parsed.energy === 'string' ? parsed.energy : 'medium',
        tempoBpm: Number.isFinite(parsed.tempoBpm) ? Math.max(50, Math.min(200, Math.round(parsed.tempoBpm))) : 110,
        tempoLabel: typeof parsed.tempoLabel === 'string' ? parsed.tempoLabel : 'Mid-tempo',
        moodProfile: typeof parsed.moodProfile === 'string' ? parsed.moodProfile : 'Session Flow',
        summary: typeof parsed.summary === 'string' ? parsed.summary : 'Antrean disesuaikan dengan energi dan tempo sesi saat ini.',
        matchedTrackIds: matchedTrackIds.length > 0 ? matchedTrackIds : orderedTrackIds,
        orderedTrackIds,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menganalisis mood via Gemini API';
      const status = /403|PERMISSION_DENIED|API_KEY_INVALID/i.test(msg)
        ? 403
        : /429|RESOURCE_EXHAUSTED/i.test(msg)
          ? 429
          : 502;
      res.status(status).json({ error: msg });
    }
  });

  // Live Official Top Charts & Hidden Gems: iTunes ID + US Official Releases (anti-spam filtered)
  app.get('/api/curated', async (_req, res) => {
    try {
      const [idChart, globalChart, gemHindia, gemNadin, gemSal, gemPamungkas, gemDaniel, gemLany] =
        await Promise.allSettled([
          fetchAppleTopChart('id', 25),
          fetchAppleTopChart('us', 25),
          queryItunes('Hindia', 10),
          queryItunes('Nadin Amizah', 10),
          queryItunes('Sal Priadi', 10),
          queryItunes('Pamungkas', 10),
          queryItunes('Daniel Caesar', 10),
          queryItunes('LANY', 10),
        ]);

      const pick = (r: PromiseSettledResult<CatalogTrack[]>) =>
        r.status === 'fulfilled' ? filterCleanCuratedTracks(r.value) : [];

      const indonesia = pick(idChart).slice(0, 20);
      const global = pick(globalChart).slice(0, 20);
      const indieRnb = mergeAndDeduplicate(
        [
          pick(gemHindia),
          pick(gemDaniel),
          pick(gemNadin),
          pick(gemLany),
          pick(gemSal),
          pick(gemPamungkas),
        ],
        24
      );
      const viral = mergeAndDeduplicate([pick(idChart).slice(6), pick(globalChart).slice(6)], 20);

      res.setHeader('Cache-Control', 'public, max-age=300');
      res.json({ indonesia, global, viral, indieRnb });
    } catch {
      res.status(502).json({ indonesia: [], global: [], viral: [], indieRnb: [] });
    }
  });

  // YouTube videoId search & background resolver
  app.get('/api/yt-search', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 140) : '';
    if (!rawQ) {
      res.status(400).json({ error: 'Query parameter q is required', tracks: [] });
      return;
    }

    const rawLimit = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : 16;
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(40, rawLimit)) : 16;
    const mode = req.query.mode === 'mv' ? 'mv' : 'audio';
    const rawDuration = typeof req.query.duration === 'string' ? parseInt(req.query.duration, 10) : 0;
    const expectedDuration = Number.isFinite(rawDuration) && rawDuration > 45 ? rawDuration : 0;
    const artistHint = typeof req.query.artist === 'string' ? req.query.artist.trim().slice(0, 100) : '';

    const tokenCount = rawQ.split(/\s+/).filter(Boolean).length;
    const hasMediaHint =
      mode === 'mv' ||
      tokenCount >= 2 ||
      /\b(audio|lyrics?|lirik|song|lagu|remix|cover|live|acoustic|akustik|lofi|beats|music\s*video|official\s*video|official\s*mv|official\s*audio|\bmv\b)\b/i.test(
        rawQ
      );
    const effectiveQuery = hasMediaHint ? rawQ : `${rawQ} official`;

    try {
      let tracks = await queryYouTubeInnerTube(
        effectiveQuery,
        limit,
        mode,
        expectedDuration,
        artistHint
      );
      if (mode !== 'mv' && tracks.length < 3 && effectiveQuery !== rawQ) {
        const fallbackTracks = await queryYouTubeInnerTube(rawQ, limit, mode);
        const existingIds = new Set(tracks.map((t) => t.videoId));
        for (const ft of fallbackTracks) {
          if (!existingIds.has(ft.videoId)) {
            tracks.push(ft);
          }
        }
        tracks = tracks.slice(0, limit);
      }

      res.setHeader('Cache-Control', 'public, max-age=180');
      res.json({ tracks });
    } catch {
      res.status(502).json({ error: 'Search unavailable', tracks: [] });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Not Found');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  const httpServer = http.createServer(app);
  attachNoctyTwinServer(httpServer, app);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Nocty server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
