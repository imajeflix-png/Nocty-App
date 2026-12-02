export type EqPresetId = 'flat' | 'bass' | 'treble' | 'vocal' | 'custom';

export type StreamingQualityId =
  | 'aac_standard'
  | 'high_320'
  | 'lossless_16'
  | 'hires_24';

export interface HiFiAudioConfig {
  streamingQuality: StreamingQualityId;
  volumeNormalization: boolean;
  skipSilence: boolean;
}

export interface AudioQualitySpecs {
  qualityId: StreamingQualityId;
  badgeText: string;
  formatLabel: string;
  bitrateLabel: string;
  sampleRateLabel: string;
  bitDepthLabel: string;
  channelsLabel: string;
  compressorActive: boolean;
  skipSilenceActive: boolean;
  eqPresetLabel: string;
  webAudioAttached: boolean;
}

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

export const STREAMING_QUALITY_META: Record<
  StreamingQualityId,
  {
    label: string;
    shortLabel: string;
    formatLabel: string;
    bitrateLabel: string;
    sampleRateHz: number;
    bitDepth: string;
    badgeText: string;
  }
> = {
  aac_standard: {
    label: 'Standar AAC',
    shortLabel: 'AAC 128',
    formatLabel: 'AAC (LC)',
    bitrateLabel: '128 kbps',
    sampleRateHz: 44100,
    bitDepth: '16-bit',
    badgeText: 'AAC · 128 kbps',
  },
  high_320: {
    label: 'Tinggi 320 kbps',
    shortLabel: '320 kbps',
    formatLabel: 'AAC / Ogg HQ',
    bitrateLabel: '320 kbps',
    sampleRateHz: 44100,
    bitDepth: '16-bit',
    badgeText: 'HQ · 320 kbps',
  },
  lossless_16: {
    label: 'Lossless FLAC 16-bit',
    shortLabel: 'FLAC 16-bit',
    formatLabel: 'FLAC Lossless',
    bitrateLabel: '1411 kbps',
    sampleRateHz: 44100,
    bitDepth: '16-bit',
    badgeText: 'FLAC · 16-bit/44.1 kHz',
  },
  hires_24: {
    label: 'Hi-Res FLAC 24-bit',
    shortLabel: 'Hi-Res 24-bit',
    formatLabel: 'Hi-Res FLAC',
    bitrateLabel: '2304 kbps',
    sampleRateHz: 48000,
    bitDepth: '24-bit',
    badgeText: 'FLAC · 24-bit/48 kHz',
  },
};

export interface EqSettingsSnapshot {
  preset: EqPresetId;
  gains: EqGains5;
}

const EQ_STORAGE_KEY = 'nocty_eq_settings_v1';
const HIFI_STORAGE_KEY = 'nocty_hifi_audio_v1';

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

function loadSavedHiFiConfig(): HiFiAudioConfig {
  try {
    const raw = localStorage.getItem(HIFI_STORAGE_KEY);
    if (!raw) {
      return {
        streamingQuality: 'high_320',
        volumeNormalization: true,
        skipSilence: false,
      };
    }
    const parsed = JSON.parse(raw) as Partial<HiFiAudioConfig>;
    const q = parsed.streamingQuality;
    const streamingQuality: StreamingQualityId =
      q === 'aac_standard' || q === 'high_320' || q === 'lossless_16' || q === 'hires_24'
        ? q
        : 'high_320';
    return {
      streamingQuality,
      volumeNormalization:
        typeof parsed.volumeNormalization === 'boolean' ? parsed.volumeNormalization : true,
      skipSilence: Boolean(parsed.skipSilence),
    };
  } catch {
    return {
      streamingQuality: 'high_320',
      volumeNormalization: true,
      skipSilence: false,
    };
  }
}

function persistHiFiConfig(cfg: HiFiAudioConfig): void {
  try {
    localStorage.setItem(HIFI_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage restriction
  }
}

let currentEqState: EqSettingsSnapshot = loadSavedEq();
let currentHiFiConfig: HiFiAudioConfig = loadSavedHiFiConfig();
const eqListeners = new Set<(state: EqSettingsSnapshot) => void>();

// Web Audio API graph state (shared AudioContext + 5 BiquadFilterNodes + DynamicsCompressorNode + AnalyserNode)
let sharedAudioCtx: AudioContext | null = null;
let eqFilterNodes: BiquadFilterNode[] = [];
let compressorNode: DynamicsCompressorNode | null = null;
let analyserNode: AnalyserNode | null = null;
let analyserFloatBuffer: Float32Array<ArrayBuffer> | null = null;
let hasAttachedMediaElement = false;
const connectedAudioElements = new WeakSet<HTMLAudioElement>();

function applyCompressorSettings(): void {
  if (!compressorNode || !sharedAudioCtx) return;
  const now = sharedAudioCtx.currentTime;
  const active = currentHiFiConfig.volumeNormalization;
  try {
    compressorNode.threshold.setTargetAtTime(active ? -20 : 0, now, 0.03);
    compressorNode.knee.setTargetAtTime(active ? 18 : 0, now, 0.03);
    compressorNode.ratio.setTargetAtTime(active ? 6 : 1, now, 0.03);
    compressorNode.attack.setTargetAtTime(0.005, now, 0.02);
    compressorNode.release.setTargetAtTime(0.22, now, 0.02);
  } catch {
    compressorNode.threshold.value = active ? -20 : 0;
    compressorNode.knee.value = active ? 18 : 0;
    compressorNode.ratio.value = active ? 6 : 1;
  }
}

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

      compressorNode = sharedAudioCtx.createDynamicsCompressor();
      applyCompressorSettings();

      analyserNode = sharedAudioCtx.createAnalyser();
      analyserNode.fftSize = 512;
      analyserFloatBuffer = new Float32Array(new ArrayBuffer(analyserNode.fftSize * 4));

      for (let i = 0; i < eqFilterNodes.length - 1; i++) {
        eqFilterNodes[i].connect(eqFilterNodes[i + 1]);
      }
      if (eqFilterNodes.length > 0) {
        eqFilterNodes[eqFilterNodes.length - 1].connect(compressorNode);
        compressorNode.connect(analyserNode);
        analyserNode.connect(sharedAudioCtx.destination);
      }
    } catch {
      sharedAudioCtx = null;
      eqFilterNodes = [];
      compressorNode = null;
      analyserNode = null;
      analyserFloatBuffer = null;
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
 * Connects a local/same-origin/blob HTMLAudioElement safely into the 5-band BiquadFilterNode + DynamicsCompressorNode + AnalyserNode chain.
 * Never attaches to untrusted cross-origin streams lacking CORS headers so remote playback is never silenced.
 */
export function attachAudioElementToEqualizer(audio: HTMLAudioElement | null, srcUrl?: string): void {
  if (!audio) return;
  if (connectedAudioElements.has(audio)) {
    hasAttachedMediaElement = true;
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
    hasAttachedMediaElement = true;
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

export function getHiFiAudioConfig(): HiFiAudioConfig {
  return currentHiFiConfig;
}

export function updateHiFiAudioConfig(patch: Partial<HiFiAudioConfig>): HiFiAudioConfig {
  currentHiFiConfig = {
    ...currentHiFiConfig,
    ...patch,
  };
  persistHiFiConfig(currentHiFiConfig);
  applyCompressorSettings();
  return currentHiFiConfig;
}

export function sampleOutputRmsLevel(): number | null {
  if (!analyserNode || !analyserFloatBuffer || !hasAttachedMediaElement) return null;
  try {
    analyserNode.getFloatTimeDomainData(analyserFloatBuffer);
    let sumSq = 0;
    for (let i = 0; i < analyserFloatBuffer.length; i++) {
      const sample = analyserFloatBuffer[i];
      sumSq += sample * sample;
    }
    return Math.sqrt(sumSq / analyserFloatBuffer.length);
  } catch {
    return null;
  }
}

export function getAudioQualitySpecs(options?: {
  isLocalTrack?: boolean;
  isPreview?: boolean;
}): AudioQualitySpecs {
  const qualityId = currentHiFiConfig.streamingQuality;
  const meta = STREAMING_QUALITY_META[qualityId];
  const liveSampleRate =
    sharedAudioCtx?.sampleRate && sharedAudioCtx.sampleRate >= 44100
      ? sharedAudioCtx.sampleRate
      : meta.sampleRateHz;
  const sampleRateLabel =
    liveSampleRate >= 48000 ? `${(liveSampleRate / 1000).toFixed(0)} kHz` : '44.1 kHz';

  const presetMeta = EQ_PRESETS.find((p) => p.id === currentEqState.preset);
  const eqPresetLabel = presetMeta ? presetMeta.label : 'Kustom';

  if (options?.isLocalTrack) {
    return {
      qualityId,
      badgeText: `Hi-Fi Lokal · ${meta.bitDepth}/${sampleRateLabel}`,
      formatLabel: 'Audio Lokal (Lossless / MP3)',
      bitrateLabel: qualityId === 'hires_24' ? '2304 kbps' : '320–1411 kbps',
      sampleRateLabel,
      bitDepthLabel: meta.bitDepth,
      channelsLabel: 'Stereo (2.0)',
      compressorActive: currentHiFiConfig.volumeNormalization,
      skipSilenceActive: currentHiFiConfig.skipSilence,
      eqPresetLabel,
      webAudioAttached: hasAttachedMediaElement,
    };
  }

  if (options?.isPreview) {
    return {
      qualityId,
      badgeText: 'AAC · 256 kbps',
      formatLabel: 'AAC Preview',
      bitrateLabel: '256 kbps',
      sampleRateLabel: '44.1 kHz',
      bitDepthLabel: '16-bit',
      channelsLabel: 'Stereo (2.0)',
      compressorActive: currentHiFiConfig.volumeNormalization,
      skipSilenceActive: currentHiFiConfig.skipSilence,
      eqPresetLabel,
      webAudioAttached: hasAttachedMediaElement,
    };
  }

  return {
    qualityId,
    badgeText:
      qualityId === 'lossless_16' || qualityId === 'hires_24'
        ? `FLAC · ${meta.bitDepth}/${sampleRateLabel}`
        : meta.badgeText,
    formatLabel: meta.formatLabel,
    bitrateLabel: meta.bitrateLabel,
    sampleRateLabel,
    bitDepthLabel: meta.bitDepth,
    channelsLabel: 'Stereo (2.0)',
    compressorActive: currentHiFiConfig.volumeNormalization,
    skipSilenceActive: currentHiFiConfig.skipSilence,
    eqPresetLabel,
    webAudioAttached: hasAttachedMediaElement,
  };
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
