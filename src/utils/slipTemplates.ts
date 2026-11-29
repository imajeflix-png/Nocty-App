import { Track } from '../types/music';
import { detectTrackMood } from './audioUtils';

export type SlipTemplateId = 'nocturnal-aura' | 'slip-struk' | 'denim-gingham';

export interface SlipSafeZone {
  topPct: number;
  leftPct: number;
  widthPct: number;
  heightPct: number;
  rotateDeg: number;
  padXPx?: number;
  padRightPx?: number;
  padYPx?: number;
}

export interface SlipTemplateConfig {
  id: SlipTemplateId;
  kind: 'glass-aura' | 'image' | 'denim-gingham';
  name: string;
  subtitle: string;
  vibeSummary: string;
  imageUrl?: string;
  maxTracks: number;
  barcodeHeightPx: number;
  safeZone: SlipSafeZone;
}

export const SLIP_TEMPLATES: Record<SlipTemplateId, SlipTemplateConfig> = {
  'nocturnal-aura': {
    id: 'nocturnal-aura',
    kind: 'glass-aura',
    name: 'Nocturnal Aura',
    subtitle: 'Gradasi Gelap · Sampul Besar',
    vibeSummary: 'Gradasi gelap atmosferik dengan sampul album besar, daftar lagu & durasi dengar',
    maxTracks: 5,
    barcodeHeightPx: 40,
    safeZone: {
      topPct: 5,
      leftPct: 7,
      widthPct: 86,
      heightPct: 90,
      rotateDeg: 0,
      padXPx: 16,
      padRightPx: 16,
      padYPx: 16,
    },
  },
  'slip-struk': {
    id: 'slip-struk',
    kind: 'image',
    name: 'Slip Struk Mingguan',
    subtitle: 'Struk Kasir · Code 128',
    vibeSummary: 'Gaya struk kasir retro dengan barcode Code 128 yang bisa di-scan',
    imageUrl: '/slip-templates/gingham-clip.webp',
    maxTracks: 6,
    barcodeHeightPx: 40,
    safeZone: {
      topPct: 31.5,
      leftPct: 16.5,
      widthPct: 67,
      heightPct: 41.5,
      rotateDeg: -1.5,
      padXPx: 10,
      padRightPx: 10,
      padYPx: 4,
    },
  },
  'denim-gingham': {
    id: 'denim-gingham',
    kind: 'denim-gingham',
    name: 'Denim & Gingham',
    subtitle: 'Serif · Denim Frame',
    vibeSummary: 'Tipografi serif di atas kertas gingham berbingkai biru denim dengan stempel versi',
    maxTracks: 4,
    barcodeHeightPx: 36,
    safeZone: {
      topPct: 10,
      leftPct: 8,
      widthPct: 84,
      heightPct: 80,
      rotateDeg: -1,
      padXPx: 14,
      padRightPx: 14,
      padYPx: 14,
    },
  },
};

export const SLIP_TEMPLATE_LIST: SlipTemplateConfig[] = [
  SLIP_TEMPLATES['nocturnal-aura'],
  SLIP_TEMPLATES['slip-struk'],
  SLIP_TEMPLATES['denim-gingham'],
];

const RECEIPT_ROCK_ALT_INDIE_ARTISTS = [
  '.feast',
  'feast',
  'hindia',
  'efek rumah kaca',
  'barasuara',
  'perunggu',
  'the adams',
  'reality club',
  'sheila on 7',
  'dewa 19',
  'dewa',
  'payung teduh',
  'fourtwnty',
  'jason ranti',
  'fiersa besari',
  'danilla',
  'arctic monkeys',
  'radiohead',
  'nirvana',
  'oasis',
  'green day',
  'linkin park',
  'my chemical romance',
  'foo fighters',
  'the strokes',
  'tame impala',
  'paramore',
  'coldplay',
  'john mayer',
  'fleetwood mac',
];

const RECEIPT_KEYWORDS = [
  'rock',
  'alternatif',
  'alternative',
  'punk',
  'grunge',
  'acoustic',
  'akustik',
  'unplugged',
  'evaluasi',
  'secukupnya',
  'peradaban',
  'nina',
  'rumah ke rumah',
  'minggu',
];

const DENIM_EDITORIAL_ARTISTS = [
  'newjeans',
  'bts',
  'blackpink',
  'twice',
  'the weeknd',
  'bruno mars',
  'dua lipa',
  'lany',
  'harry styles',
  'sabrina carpenter',
  'charli xcx',
  'taylor swift',
  'lana del rey',
  'niki',
  'rich brian',
  'tulus',
  'raisa',
  'isiana',
  'maliq',
  'hivi',
];

const NOCTURNAL_AURA_KEYWORDS = [
  'dream',
  'dreamer',
  'aura',
  'malam',
  'senja',
  'nocturnal',
  'after hours',
  'starlight',
  'moonlight',
  'velvet',
  'night',
  'midnight',
  'bintang',
  'bulan',
  'galau',
  'lofi',
  'lo-fi',
];

export interface VibeMatchResult {
  templateId: SlipTemplateId;
  reason: string;
}

export function detectSlipTemplateForTrack(track: Track | null | undefined): VibeMatchResult {
  if (!track) {
    return {
      templateId: 'nocturnal-aura',
      reason: 'Default gradasi gelap & sampul besar',
    };
  }

  const haystack = `${track.title} ${track.artist} ${track.album || ''}`.toLowerCase();

  if (NOCTURNAL_AURA_KEYWORDS.some((kw) => haystack.includes(kw))) {
    return {
      templateId: 'nocturnal-aura',
      reason: 'Cocok untuk Dark Glass & Late Night Aura',
    };
  }

  if (
    RECEIPT_ROCK_ALT_INDIE_ARTISTS.some((a) => haystack.includes(a)) ||
    RECEIPT_KEYWORDS.some((kw) => haystack.includes(kw))
  ) {
    return {
      templateId: 'slip-struk',
      reason: 'Cocok untuk gaya Struk Kasir Retro',
    };
  }

  const mood = detectTrackMood(track);
  if (
    DENIM_EDITORIAL_ARTISTS.some((a) => haystack.includes(a)) ||
    mood.mood === 'upbeat' ||
    mood.mood === 'focus'
  ) {
    return {
      templateId: 'denim-gingham',
      reason: 'Cocok untuk Denim & Gingham Editorial',
    };
  }

  return {
    templateId: 'nocturnal-aura',
    reason: 'Cocok untuk Nocturnal Aura',
  };
}
