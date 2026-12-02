import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Activity, AudioWaveform, CheckCircle2, Disc3, SlidersHorizontal, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useSettings } from '../context/SettingsContext';
import {
  STREAMING_QUALITY_META,
  StreamingQualityId,
  getAudioQualitySpecs,
} from '../services/audioEqualizerService';
import { triggerHaptic } from '../utils/haptics';

interface AudioQualitySheetProps {
  isOpen: boolean;
  onClose: () => void;
}

const QUALITY_ORDER: StreamingQualityId[] = [
  'aac_standard',
  'high_320',
  'lossless_16',
  'hires_24',
];

export const AudioQualitySheet: React.FC<AudioQualitySheetProps> = ({ isOpen, onClose }) => {
  const { currentTrack, crossfadeDuration, pushToast } = usePlayer();
  const { settings, setStreamingQuality } = useSettings();

  const specs = useMemo(
    () =>
      getAudioQualitySpecs({
        isLocalTrack: currentTrack?.sourceType === 'local',
        isPreview: Boolean(currentTrack?.isPreview),
      }),
    [
      currentTrack?.sourceType,
      currentTrack?.isPreview,
      settings.streamingQuality,
      settings.volumeNormalization,
      settings.skipSilence,
    ]
  );

  const specRows = [
    { label: 'Format', value: specs.formatLabel },
    { label: 'Laju Bit', value: specs.bitrateLabel },
    { label: 'Laju Sampel', value: specs.sampleRateLabel },
    { label: 'Kedalaman Bit', value: specs.bitDepthLabel },
    { label: 'Saluran', value: specs.channelsLabel },
  ];

  const processingItems = [
    {
      label: 'Normalisasi Volume (Compressor)',
      active: specs.compressorActive,
      statusText: specs.compressorActive ? 'Aktif' : 'Nonaktif',
    },
    {
      label: 'Equalizer DSP',
      active: specs.eqPresetLabel !== 'Datar',
      statusText: specs.eqPresetLabel,
    },
    {
      label: 'Crossfade Antar Lagu',
      active: crossfadeDuration > 0,
      statusText: crossfadeDuration > 0 ? `${crossfadeDuration} detik` : 'Nonaktif',
    },
    {
      label: 'Lewati Bagian Hening',
      active: specs.skipSilenceActive,
      statusText: specs.skipSilenceActive ? 'Aktif' : 'Nonaktif',
    },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="audio-quality-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="on-artwork fixed inset-0 z-[92] bg-black/65 backdrop-blur-md flex items-end sm:items-center justify-center p-2.5 sm:p-4"
        >
          <motion.div
            key="audio-quality-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Kualitas Audio Hi-Fi"
            initial={{ y: '100%', opacity: 0.5 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.4 }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 260 }}
            dragElastic={0.18}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 420) {
                triggerHaptic(10);
                onClose();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[28px] backdrop-blur-2xl bg-[#121216]/94 border border-white/20 shadow-[0_24px_64px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.2)] overflow-hidden flex flex-col max-h-[85dvh]"
          >
            {/* Drag Handle */}
            <div className="pt-3 pb-1 flex justify-center shrink-0 cursor-grab active:cursor-grabbing">
              <div className="w-10 h-1 rounded-full bg-white/30" />
            </div>

            {/* Header */}
            <div className="px-5 pt-2 pb-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-400/25 via-indigo-400/20 to-emerald-400/20 border border-white/20 flex items-center justify-center shrink-0">
                  <AudioWaveform className="w-5 h-5 text-white" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-white truncate">
                    Kualitas Audio
                  </h2>
                  <p className="text-[11px] text-white/60 truncate">
                    {specs.badgeText}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup Kualitas Audio"
                className="w-9 h-9 rounded-full bg-white/[0.10] hover:bg-white/[0.18] flex items-center justify-center text-white/80 hover:text-white active:scale-95 transition-transform shrink-0"
              >
                <X className="w-4 h-4" strokeWidth={2.1} />
              </button>
            </div>

            <div className="nocty-scroll-container flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
              {/* Technical Signal Specs */}
              <div className="rounded-2xl bg-white/[0.05] border border-white/[0.10] divide-y divide-white/[0.07]">
                {specRows.map((row) => (
                  <div
                    key={row.label}
                    className="px-4 py-2.5 flex items-center justify-between gap-3"
                  >
                    <span className="text-xs text-white/60">{row.label}</span>
                    <span className="font-mono-tabular text-xs font-semibold text-white">
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>

              {/* Active DSP & Processing Pipeline */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 px-1">
                  <Activity className="w-3.5 h-3.5 text-emerald-400" strokeWidth={2} />
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-white/55">
                    Status Pemrosesan Sinyal
                  </h3>
                </div>
                <div className="rounded-2xl bg-white/[0.05] border border-white/[0.10] divide-y divide-white/[0.07]">
                  {processingItems.map((item) => (
                    <div
                      key={item.label}
                      className="px-4 py-2.5 flex items-center justify-between gap-3"
                    >
                      <span className="text-xs text-white/80">{item.label}</span>
                      <span
                        className={`inline-flex items-center gap-1 font-mono-tabular text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                          item.active
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                            : 'bg-white/[0.07] text-white/55 border border-white/[0.08]'
                        }`}
                      >
                        {item.active && <CheckCircle2 className="w-3 h-3" strokeWidth={2.2} />}
                        <span>{item.statusText}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Quick Quality Preset Selector */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 px-1">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" strokeWidth={2} />
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-white/55">
                    Target Kualitas Streaming
                  </h3>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {QUALITY_ORDER.map((qId) => {
                    const meta = STREAMING_QUALITY_META[qId];
                    const selected = settings.streamingQuality === qId;
                    return (
                      <button
                        key={qId}
                        type="button"
                        onClick={() => {
                          triggerHaptic(12);
                          setStreamingQuality(qId);
                          pushToast(`Kualitas audio: ${meta.label}`, 'success');
                        }}
                        className={`p-3 rounded-2xl border text-left transition-all active:scale-[0.97] ${
                          selected
                            ? 'bg-white text-[#0B0B0D] border-white shadow-[0_6px_20px_rgba(255,255,255,0.2)]'
                            : 'bg-white/[0.05] hover:bg-white/[0.09] border-white/[0.10] text-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold truncate">{meta.label}</span>
                          {selected && <Disc3 className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />}
                        </div>
                        <p
                          className={`font-mono-tabular text-[11px] mt-0.5 ${
                            selected ? 'text-[#0B0B0D]/70' : 'text-white/55'
                          }`}
                        >
                          {meta.bitrateLabel} · {meta.bitDepth}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
