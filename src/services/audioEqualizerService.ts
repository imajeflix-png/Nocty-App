export type EqPresetId = 'flat' | 'bass' | 'treble' | 'vocal' | 'custom';

export interface EqBandMeta {
  index: 0 | 1 | 2 | 3 | 4;
  freqHz: number;
  label: string;
  filterType: BiquadFilterType;
  q?: number;
}

export const EQ_BANDS: EqBandMeta[] = [
  { index: 0, freqHz: 60, label: '60Hz', filterType: 'lowshelf' },
  { index: 1, freqHz: 230, label: '230Hz', filterType: 'peaking', q: 1.0 },
  { index: 2, freqHz: 910, label: '910Hz', filterType: 'peaking', q: 1.0 },
  { index: 3, freqHz: 3600, label: '3.6kHz', filterType: 'peaking', q: 1.0 },
  { index: 4, freqHz: 14000, label: '14kHz', filterType: 'highshelf' },
];

export type EqGains5 = [number, number, number, number, number];

export interface EqPresetOption {
  id: Exclude<EqPresetId, 'custom'>;
  label: string;
  gains: EqGains5;
}

export const EQ_PRESETS: EqPresetOption[] = [
  { id: 'flat', label: 'Datar', gains: [0, 0, 0, 0, 0] },
  { id: 'bass', label: 'Bass Kuat', gains: [7, 5, 0, 1, 2] },
  { id: 'treble', label: 'Treble Kuat', gains: [-1, 0, 2, 5, 7] },
  { id: 'vocal', label: 'Vokal Jelas', gains: [-2, 1, 5, 4, 1] },
];

export interface EqSettingsSnapshot {
  preset: EqPresetId;
  gains: EqGains5;
}

const EQ_STORAGE_KEY = 'nocty_eq_settings_v1';

function clampDb(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(-12, Math.min(12, Math.round(val * 10) / 10));
}

function loadSavedEq(): EqSettingsSnapshot {
  try {
    const raw = localStorage.getItem(EQ_STORAGE_KEY);
    if (!raw) return { preset: 'flat', gains: [0, 0, 0, 0, 0] };
    const parsed = JSON.parse(raw) as Partial<EqSettingsSnapshot>;
    if (Array.isArray(parsed.gains) && parsed.gains.length === 5) {
      const gains: EqGains5 = [
        clampDb(Number(parsed.gains[0])),
        clampDb(Number(parsed.gains[1])),
        clampDb(Number(parsed.gains[2])),
        clampDb(Number(parsed.gains[3])),
        clampDb(Number(parsed.gains[4])),
      ];
      const preset =
        parsed.preset === 'flat' ||
        parsed.preset === 'bass' ||
        parsed.preset === 'treble' ||
        parsed.preset === 'vocal' ||
        parsed.preset === 'custom'
          ? parsed.preset
          : 'custom';
      return { preset, gains };
    }
  } catch {
    // Ignore storage restriction
  }
  return { preset: 'flat', gains: [0, 0, 0, 0, 0] };
}

function persistEq(snapshot: EqSettingsSnapshot): void {
  try {
    localStorage.setItem(EQ_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage restriction
  }
}

let currentEqState: EqSettingsSnapshot = loadSavedEq();
const eqListeners = new Set<(state: EqSettingsSnapshot) => void>();

// Web Audio API graph state (shared AudioContext + 5 BiquadFilterNodes)
let sharedAudioCtx: AudioContext | null = null;
let eqFilterNodes: BiquadFilterNode[] = [];
const connectedAudioElements = new WeakSet<HTMLAudioElement>();

function ensureWebAudioGraph(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
      eqFilterNodes = EQ_BANDS.map((band, idx) => {
        const filter = sharedAudioCtx!.createBiquadFilter();
        filter.type = band.filterType;
        filter.frequency.value = band.freqHz;
        if (band.q) filter.Q.value = band.q;
        filter.gain.value = currentEqState.gains[idx] ?? 0;
        return filter;
      });

      for (let i = 0; i < eqFilterNodes.length - 1; i++) {
        eqFilterNodes[i].connect(eqFilterNodes[i + 1]);
      }
      if (eqFilterNodes.length > 0) {
        eqFilterNodes[eqFilterNodes.length - 1].connect(sharedAudioCtx.destination);
      }
    } catch {
      sharedAudioCtx = null;
      eqFilterNodes = [];
      return null;
    }
  }

  return sharedAudioCtx;
}

function syncFilterNodeGains(gains: EqGains5): void {
  if (eqFilterNodes.length !== 5) return;
  const ctx = sharedAudioCtx;
  const now = ctx ? ctx.currentTime : 0;
  eqFilterNodes.forEach((node, idx) => {
    const target = gains[idx] ?? 0;
    try {
      if (ctx && typeof node.gain.setTargetAtTime === 'function') {
        node.gain.setTargetAtTime(target, now, 0.02);
      } else {
        node.gain.value = target;
      }
    } catch {
      node.gain.value = target;
    }
  });
}

/**
 * Connects a local/same-origin/blob HTMLAudioElement safely into the 5-band BiquadFilterNode chain.
 * Never attaches to untrusted cross-origin streams lacking CORS headers so remote playback is never silenced.
 */
export function attachAudioElementToEqualizer(audio: HTMLAudioElement | null, srcUrl?: string): void {
  if (!audio) return;
  if (connectedAudioElements.has(audio)) {
    if (sharedAudioCtx?.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return;
  }

  const effectiveSrc = srcUrl || audio.currentSrc || audio.src || '';
  const isCorsSafeSource =
    effectiveSrc.startsWith('blob:') ||
    effectiveSrc.startsWith('data:') ||
    (typeof window !== 'undefined' && effectiveSrc.startsWith(window.location.origin));

  if (!isCorsSafeSource) {
    return;
  }

  const ctx = ensureWebAudioGraph();
  if (!ctx || eqFilterNodes.length === 0) return;

  try {
    const source = ctx.createMediaElementSource(audio);
    source.connect(eqFilterNodes[0]);
    connectedAudioElements.add(audio);
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  } catch {
    // Element may already be attached or unsupported by WebView
  }
}

export function resumeEqualizerAudioContext(): void {
  if (sharedAudioCtx?.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
}

export function getEqualizerState(): EqSettingsSnapshot {
  return currentEqState;
}

function notifyEqListeners(next: EqSettingsSnapshot): void {
  currentEqState = next;
  persistEq(next);
  ensureWebAudioGraph();
  syncFilterNodeGains(next.gains);
  eqListeners.forEach((fn) => {
    try {
      fn(next);
    } catch {
      // Ignore listener errors
    }
  });
}

export function subscribeEqualizerState(
  listener: (state: EqSettingsSnapshot) => void
): () => void {
  eqListeners.add(listener);
  return () => {
    eqListeners.delete(listener);
  };
}

export function setEqualizerPreset(presetId: Exclude<EqPresetId, 'custom'>): void {
  const found = EQ_PRESETS.find((p) => p.id === presetId) || EQ_PRESETS[0];
  notifyEqListeners({
    preset: found.id,
    gains: [...found.gains] as EqGains5,
  });
}

export function setEqualizerBandGain(bandIndex: 0 | 1 | 2 | 3 | 4, gainDb: number): void {
  const nextGains: EqGains5 = [...currentEqState.gains] as EqGains5;
  nextGains[bandIndex] = clampDb(gainDb);
  notifyEqListeners({
    preset: 'custom',
    gains: nextGains,
  });
}

export function getEqualizerMacroValues(gains: EqGains5): {
  bass: number;
  vocal: number;
  treble: number;
} {
  return {
    bass: Math.round(((gains[0] + gains[1]) / 2) * 10) / 10,
    vocal: Math.round(gains[2] * 10) / 10,
    treble: Math.round(((gains[3] + gains[4]) / 2) * 10) / 10,
  };
}

export function setEqualizerMacro(
  macro: 'bass' | 'vocal' | 'treble',
  gainDb: number
): void {
  const v = clampDb(gainDb);
  const nextGains: EqGains5 = [...currentEqState.gains] as EqGains5;
  if (macro === 'bass') {
    nextGains[0] = v;
    nextGains[1] = clampDb(v * 0.72);
  } else if (macro === 'vocal') {
    nextGains[2] = v;
    nextGains[3] = clampDb(nextGains[3] * 0.5 + v * 0.35);
  } else {
    nextGains[4] = v;
    nextGains[3] = clampDb(v * 0.72);
  }
  notifyEqListeners({
    preset: 'custom',
    gains: nextGains,
  });
}
