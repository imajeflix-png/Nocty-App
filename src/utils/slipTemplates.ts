import { Track } from '../types/music';
import { detectTrackMood } from './audioUtils';

export type SlipTemplateId =
  | 'denim-gingham'
  | 'slip-struk'
  | 'nocturnal-aura'
  | 'editorial-vinyl'
  | 'minimalist-glass';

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
  kind: 'denim-gingham' | 'image' | 'glass-aura' | 'editorial-vinyl' | 'minimalist-glass';
  name: string;
  subtitle: string;
  vibeSummary: string;
  imageUrl?: string;
  maxTracks: number;
  barcodeHeightPx: number;
  safeZone: SlipSafeZone;
}

export const SLIP_TEMPLATES: Record<SlipTemplateId, SlipTemplateConfig> = {
  'denim-gingham': {
    id: 'denim-gingham',
    kind: 'denim-gingham',
    name: 'Denim & Gingham',
    subtitle: 'Serif · Denim Frame',
    vibeSummary:
      'Tipografi editorial serif di atas kertas kotak-kotak biru denim dengan stempel tanggal & barcode',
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
  'slip-struk': {
    id: 'slip-struk',
    kind: 'image',
    name: 'Slip Struk Kasir',
    subtitle: 'Thermal Receipt · Code 128',
    vibeSummary:
      'Struk kertas retro putih/krem dengan rincian durasi, nomor transaksi & barcode Code 128',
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
  'nocturnal-aura': {
    id: 'nocturnal-aura',
    kind: 'glass-aura',
    name: 'Nocturnal Aura',
    subtitle: 'Gradasi Gelap · Sampul Besar',
    vibeSummary:
      'Gradasi gelap atmosferik dengan sampul album besar bercahaya, daftar lagu & durasi dengar',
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
  'editorial-vinyl': {
    id: 'editorial-vinyl',
    kind: 'editorial-vinyl',
    name: 'Editorial Vinyl',
    subtitle: 'Polaroid · Piringan Vinyl',
    vibeSummary:
      'Bingkai foto Polaroid klasik dengan piringan vinyl transparan & catatan suasana hati',
    maxTracks: 4,
    barcodeHeightPx: 34,
    safeZone: {
      topPct: 7,
      leftPct: 8,
      widthPct: 84,
      heightPct: 86,
      rotateDeg: 0,
      padXPx: 14,
      padRightPx: 14,
      padYPx: 14,
    },
  },
  'minimalist-glass': {
    id: 'minimalist-glass',
    kind: 'minimalist-glass',
    name: 'Minimalist Glass',
    subtitle: 'iOS 26 · Kartu Kaca Bersih',
    vibeSummary:
      'Kartu kaca bening modern bergaya iOS 26 dengan tipografi bersih dan kilau tepi halus',
    maxTracks: 5,
    barcodeHeightPx: 36,
    safeZone: {
      topPct: 6,
      leftPct: 7,
      widthPct: 86,
      heightPct: 88,
      rotateDeg: 0,
      padXPx: 16,
      padRightPx: 16,
      padYPx: 16,
    },
  },
};

export const SLIP_TEMPLATE_LIST: SlipTemplateConfig[] = [
  SLIP_TEMPLATES['denim-gingham'],
  SLIP_TEMPLATES['slip-struk'],
  SLIP_TEMPLATES['nocturnal-aura'],
  SLIP_TEMPLATES['editorial-vinyl'],
  SLIP_TEMPLATES['minimalist-glass'],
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

const VINYL_POLAROID_KEYWORDS = [
  'vinyl',
  'polaroid',
  'retro',
  'classic',
  'jazz',
  'soul',
  'nadin',
  'kunto aji',
  'sal priadi',
  'pamungkas',
  'laufey',
  'frank ocean',
  'daniel caesar',
  'mac miller',
  'sunset',
  'kenangan',
  'memory',
  'tape',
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
      reason: 'Cocok untuk Nocturnal Aura',
    };
  }

  if (VINYL_POLAROID_KEYWORDS.some((kw) => haystack.includes(kw))) {
    return {
      templateId: 'editorial-vinyl',
      reason: 'Cocok untuk Editorial Vinyl & Polaroid',
    };
  }

  if (
    RECEIPT_ROCK_ALT_INDIE_ARTISTS.some((a) => haystack.includes(a)) ||
    RECEIPT_KEYWORDS.some((kw) => haystack.includes(kw))
  ) {
    return {
      templateId: 'slip-struk',
      reason: 'Cocok untuk gaya Slip Struk Kasir',
    };
  }

  const mood = detectTrackMood(track);
  if (mood.mood === 'focus') {
    return {
      templateId: 'minimalist-glass',
      reason: 'Cocok untuk Minimalist Glass iOS 26',
    };
  }

  if (DENIM_EDITORIAL_ARTISTS.some((a) => haystack.includes(a)) || mood.mood === 'upbeat') {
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
