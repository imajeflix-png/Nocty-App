import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clock,
  Disc3,
  Film,
  Gauge,
  HeartHandshake,
  Link2,
  Loader2,
  Moon,
  Receipt,
  RefreshCw,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import { useNetworkMode } from '../context/NetworkModeContext';
import { usePlayer } from '../context/PlayerContext';
import { useSettings } from '../context/SettingsContext';
import { useModalTransition } from '../hooks/useModalTransition';
import {
  EQ_BANDS,
  EQ_PRESETS,
  EqSettingsSnapshot,
  getEqualizerMacroValues,
  getEqualizerState,
  setEqualizerBandGain,
  setEqualizerMacro,
  setEqualizerPreset,
  subscribeEqualizerState,
} from '../services/audioEqualizerService';
import { triggerHaptic } from '../utils/haptics';
import { IosLiquidGlassSwitchTrack } from './IosLiquidGlassSwitch';

interface ControlPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenMvPicker: () => void;
  onFocusMvMode: () => void;
  linkCopiedFeedback: boolean;
  onCopyTrackLink: () => void;
}

const SLEEP_PILLS = [15, 30, 45, 60] as const;
const SPEED_PRESETS = [0.75, 0.9, 1, 1.1, 1.25, 1.5] as const;

function formatSleepCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const ControlPanelModal: React.FC<ControlPanelModalProps> = ({
  isOpen,
  onClose,
  onOpenMvPicker,
  onFocusMvMode,
  linkCopiedFeedback,
  onCopyTrackLink,
}) => {
  const { mode: networkMode } = useNetworkMode();
  const {
    currentTrack,
    ambientPalette,
    ambientVideoCandidates,
    isAmbientVideoEnabled,
    toggleAmbientVideo,
    sleepTimerRemaining,
    sleepTimerMode,
    setSleepTimerMinutes,
    setSleepTimerEndOfTrack,
    cancelSleepTimer,
    playbackRate,
    setPlaybackRate,
    preservesPitch,
    togglePreservesPitch,
    isMoodShuffle,
    isMoodShuffleLoading,
    toggleMoodShuffle,
    setIsTwinModalOpen,
    setIsSlipModalOpen,
    pushToast,
  } = usePlayer();
  const { settings, toggleNotifVisualMode } = useSettings();

  const [eqState, setEqState] = useState<EqSettingsSnapshot>(() => getEqualizerState());
  const [subView, setSubView] = useState<'main' | 'speed'>('main');
  const [activeSleepMinutes, setActiveSleepMinutes] = useState<number | null>(null);
  const modalTransition = useModalTransition(isOpen);

  useEffect(() => {
    setEqState(getEqualizerState());
    return subscribeEqualizerState((next) => setEqState(next));
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setSubView('main');
    }
  }, [isOpen]);

  useEffect(() => {
    if (sleepTimerMode === 'off') {
      setActiveSleepMinutes(null);
    }
  }, [sleepTimerMode]);

  if (!modalTransition.shouldRender) return null;

  const { primary, secondary } = ambientPalette;
  const macros = getEqualizerMacroValues(eqState.gains);
  const isSleepActive = sleepTimerMode !== 'off';

  return (
    <div
      className={`fixed inset-0 z-40 flex items-end sm:items-center justify-center p-2.5 sm:p-4 bg-black/65 backdrop-blur-md ${modalTransition.backdropClass}`}
      onClick={onClose}
    >
      <div className="relative w-full sm:max-w-[460px]" onClick={(e) => e.stopPropagation()}>
        {currentTrack && (
          <div
            aria-hidden="true"
            className="ambient-aura-layer pointer-events-none absolute -inset-3 rounded-[36px] opacity-25 blur-2xl"
            style={{
              background: `radial-gradient(circle at 25% 25%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.95), rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.8), transparent 74%)`,
            }}
          />
        )}

        <div
          role="dialog"
          aria-modal="true"
          aria-label="Panel Kontrol Now Playing"
          className={`on-artwork relative w-full max-h-[80dvh] flex flex-col bg-[#121216]/85 backdrop-blur-2xl border border-white/[0.18] rounded-[24px] p-4 sm:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden text-white ${modalTransition.panelClass}`}
        >
          {/* Grab Handle */}
          <div className="sm:hidden w-10 h-1 rounded-full bg-white/30 mx-auto mb-2 shrink-0" />

          {/* Header */}
          <header className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.10] shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {subView === 'speed' && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setSubView('main');
                  }}
                  aria-label="Kembali ke Panel Kontrol"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center text-white active:scale-[0.96] transition-transform shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" strokeWidth={2} />
                </button>
              )}
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold text-white truncate">
                  {subView === 'speed' ? 'Kecepatan & Nada' : 'Panel Kontrol'}
                </h2>
                <p className="text-xs text-white/60 truncate">
                  {currentTrack ? `${currentTrack.title} · ${currentTrack.artist}` : 'Nocty Audio Studio'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup Panel Kontrol"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center text-white/80 hover:text-white active:scale-[0.96] transition-transform shrink-0"
            >
              <X className="w-4 h-4" strokeWidth={2} />
            </button>
          </header>

          {/* Scrollable Body */}
          <div className="nocty-scroll-container flex-1 min-h-0 overflow-y-auto pt-3.5 space-y-4">
            {subView === 'speed' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-2.5">
                  {SPEED_PRESETS.map((rate) => {
                    const active = Math.abs(playbackRate - rate) < 0.01;
                    return (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => {
                          triggerHaptic(12);
                          setPlaybackRate(rate);
                        }}
                        className={`py-3 px-2 rounded-2xl border text-xs font-semibold font-mono-tabular active:scale-[0.97] transition-transform ${
                          active
                            ? 'bg-white text-[#0B0B0D] border-white/40 shadow-md'
                            : 'bg-white/[0.08] hover:bg-white/[0.15] border-white/[0.14] text-white'
                        }`}
                      >
                        {rate === 1 ? '1.0x Normal' : `${rate}x`}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(12);
                    togglePreservesPitch();
                  }}
                  className="w-full rounded-2xl bg-white/[0.08] hover:bg-white/[0.13] border border-white/[0.14] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-white">Kunci Nada (Pitch Lock)</p>
                    <p className="text-[11px] text-white/60 mt-0.5 leading-snug">
                      {preservesPitch
                        ? 'Aktif — nada tetap sama saat kecepatan diubah'
                        : 'Mati — nada turun/naik ala piringan hitam (MP3/Stream)'}
                    </p>
                  </div>
                  <IosLiquidGlassSwitchTrack checked={preservesPitch} size="compact" />
                </button>
              </div>
            ) : (
              <>
                {/* 1. Ekualiser Audio 5-Band */}
                <section className="rounded-[22px] bg-white/[0.06] border border-white/[0.12] p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Sliders className="w-4 h-4 text-[#34C759] shrink-0" strokeWidth={2} />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-white/90 truncate">
                        Ekualiser Audio 5-Band
                      </h3>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-[#34C759] font-semibold shrink-0">
                      {EQ_PRESETS.find((p) => p.id === eqState.preset)?.label || 'Kustom'}
                    </span>
                  </div>

                  {/* Interactive 5-Band Vertical Green Bars */}
                  <div className="grid grid-cols-5 gap-2 pt-1">
                    {EQ_BANDS.map((band, idx) => {
                      const gain = eqState.gains[idx] ?? 0;
                      // Map -12..+12 dB to 16%..100% bar fill height
                      const fillPct = Math.round(((gain + 12) / 24) * 84 + 16);
                      return (
                        <div key={band.freqHz} className="flex flex-col items-center gap-1.5">
                          <span className="font-mono-tabular text-[10px] font-semibold text-white/75">
                            {gain > 0 ? `+${gain.toFixed(0)}` : gain.toFixed(0)}dB
                          </span>
                          <div className="relative w-full h-24 rounded-xl bg-black/35 border border-white/[0.10] overflow-hidden flex items-end justify-center p-1">
                            {/* Center 0dB reference hairline */}
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-x-1.5 top-1/2 h-px bg-white/15"
                            />
                            <div
                              className="w-full rounded-lg bg-gradient-to-t from-[#248A3D] to-[#34C759] shadow-[0_0_14px_rgba(52,199,89,0.35)] transition-[height] duration-150"
                              style={{ height: `${fillPct}%` }}
                            />
                            {/* Transparent accessible vertical slider overlay */}
                            <input
                              type="range"
                              min={-12}
                              max={12}
                              step={1}
                              value={gain}
                              aria-label={`Frekuensi ${band.label}`}
                              onChange={(e) => {
                                setEqualizerBandGain(band.index, Number(e.target.value));
                              }}
                              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                              style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                            />
                          </div>
                          <span className="font-mono-tabular text-[10px] font-medium text-white/60">
                            {band.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* 4 Preset Pills */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {EQ_PRESETS.map((preset) => {
                      const active = eqState.preset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            setEqualizerPreset(preset.id);
                          }}
                          className={`py-2 px-1.5 rounded-full text-[11px] font-semibold active:scale-[0.96] transition-transform truncate ${
                            active
                              ? 'bg-[#34C759] text-[#08150C] shadow-[0_4px_14px_rgba(52,199,89,0.35)]'
                              : 'bg-white/[0.08] hover:bg-white/[0.14] text-white/80 border border-white/[0.10]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* 3 Macro Sliders: Bass, Vokal, Treble */}
                  <div className="space-y-2.5 pt-1 border-t border-white/[0.08]">
                    {(
                      [
                        { id: 'bass', label: 'Bass', value: macros.bass },
                        { id: 'vocal', label: 'Vokal', value: macros.vocal },
                        { id: 'treble', label: 'Treble', value: macros.treble },
                      ] as const
                    ).map((slider) => (
                      <label
                        key={slider.id}
                        className="flex items-center gap-3 text-xs"
                      >
                        <span className="w-12 text-white/75 font-medium shrink-0">
                          {slider.label}
                        </span>
                        <input
                          type="range"
                          min={-12}
                          max={12}
                          step={0.5}
                          value={slider.value}
                          onChange={(e) =>
                            setEqualizerMacro(slider.id, Number(e.target.value))
                          }
                          className="flex-1 accent-[#34C759] h-1.5 rounded-full bg-white/15 cursor-pointer"
                        />
                        <span className="w-11 text-right font-mono-tabular text-[11px] text-white/70 shrink-0">
                          {slider.value > 0 ? `+${slider.value.toFixed(1)}` : slider.value.toFixed(1)}
                        </span>
                      </label>
                    ))}
                  </div>
                </section>

                {/* 2. Sleep Timer */}
                <section className="rounded-[22px] bg-white/[0.06] border border-white/[0.12] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Clock className="w-4 h-4 text-[#5AC8FA] shrink-0" strokeWidth={2} />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-white/90 truncate">
                        Sleep Timer
                      </h3>
                    </div>
                    {isSleepActive ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#34C759]/20 border border-[#34C759]/40 text-[10px] font-semibold text-[#34C759] font-mono-tabular">
                          <Moon className="w-3 h-3" strokeWidth={2} />
                          <span>
                            {sleepTimerMode === 'countdown' && sleepTimerRemaining !== null
                              ? formatSleepCountdown(sleepTimerRemaining)
                              : 'Akhir Lagu'}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            cancelSleepTimer();
                          }}
                          className="text-[11px] font-semibold text-white/70 hover:text-white underline-offset-2 hover:underline"
                        >
                          Matikan
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-white/45">Mati</span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {SLEEP_PILLS.map((mins) => {
                      const active =
                        sleepTimerMode === 'countdown' && activeSleepMinutes === mins;
                      return (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => {
                            triggerHaptic(12);
                            setActiveSleepMinutes(mins);
                            setSleepTimerMinutes(mins);
                          }}
                          className={`px-3.5 py-2 rounded-full text-xs font-semibold font-mono-tabular active:scale-[0.96] transition-transform ${
                            active
                              ? 'bg-white text-[#0B0B0D] shadow-sm'
                              : 'bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] text-white/85'
                          }`}
                        >
                          {mins}m
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(12);
                        setActiveSleepMinutes(null);
                        setSleepTimerEndOfTrack();
                      }}
                      className={`px-3.5 py-2 rounded-full text-xs font-semibold active:scale-[0.96] transition-transform ${
                        sleepTimerMode === 'end_of_track'
                          ? 'bg-white text-[#0B0B0D] shadow-sm'
                          : 'bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] text-white/85'
                      }`}
                    >
                      Akhir Lagu
                    </button>
                  </div>

                  {isSleepActive && (
                    <p className="text-[11px] text-emerald-300/85 leading-snug">
                      Mode Tidur aktif otomatis selama timer berjalan untuk menghemat baterai &amp; efek layar.
                    </p>
                  )}
                </section>

                {/* 3. Grid Kartu Aksi Cepat 2 Kolom */}
                <section className="space-y-2">
                  <h3 className="px-1 text-[11px] font-bold uppercase tracking-wider text-white/50">
                    Aksi Cepat
                  </h3>

                  <div className="grid grid-cols-2 gap-2.5">
                    {/* Ambient / Zen Switch */}
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        triggerHaptic(12);
                        toggleAmbientVideo();
                        if (!isAmbientVideoEnabled) {
                          onFocusMvMode();
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          triggerHaptic(12);
                          toggleAmbientVideo();
                          if (!isAmbientVideoEnabled) {
                            onFocusMvMode();
                          }
                        }
                      }}
                      className={`rounded-[20px] p-3.5 border flex flex-col justify-between gap-3 text-left cursor-pointer active:scale-[0.97] transition-transform ${
                        isAmbientVideoEnabled
                          ? 'bg-white/[0.15] border-white/30'
                          : 'bg-white/[0.07] hover:bg-white/[0.12] border-white/[0.12]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="w-8 h-8 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                          <Film className="w-4 h-4 text-white" strokeWidth={2} />
                        </span>
                        <IosLiquidGlassSwitchTrack checked={isAmbientVideoEnabled} size="compact" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-white leading-tight">
                          Ambient / Zen
                        </p>
                        <p className="text-[11px] text-white/60 mt-0.5">
                          {isAmbientVideoEnabled ? 'Video latar aktif' : 'Sampul statis ringan'}
                        </p>
                      </div>
                    </div>

                    {/* Ganti Sumber MV */}
                    <button
                      type="button"
                      disabled={currentTrack?.sourceType === 'local' || networkMode !== 'normal'}
                      onClick={() => {
                        triggerHaptic(12);
                        onClose();
                        onOpenMvPicker();
                      }}
                      className="rounded-[20px] p-3.5 border bg-white/[0.07] hover:bg-white/[0.13] border-white/[0.12] disabled:opacity-45 flex flex-col justify-between gap-3 text-left active:scale-[0.97] transition-transform"
                    >
                      <span className="w-8 h-8 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                        <RefreshCw className="w-4 h-4 text-white" strokeWidth={2} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white leading-tight">
                          Ganti Sumber MV
                        </p>
                        <p className="text-[11px] text-white/60 truncate mt-0.5">
                          {currentTrack?.sourceType === 'local'
                            ? 'Lagu lokal'
                            : networkMode !== 'normal'
                              ? 'Mode hemat kuota'
                              : ambientVideoCandidates.length > 0
                                ? `${ambientVideoCandidates.length} klip tersedia`
                                : 'Pilih video alternatif'}
                        </p>
                      </div>
                    </button>

                    {/* Cetak Slip Nocty */}
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(12);
                        onClose();
                        setIsSlipModalOpen(true);
                      }}
                      className="rounded-[20px] p-3.5 border bg-white/[0.07] hover:bg-white/[0.13] border-white/[0.12] flex flex-col justify-between gap-3 text-left active:scale-[0.97] transition-transform"
                    >
                      <span className="w-8 h-8 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                        <Receipt className="w-4 h-4 text-white" strokeWidth={2} />
                      </span>
                      <div>
                        <p className="text-xs font-semibold text-white leading-tight">
                          Cetak Slip Nocty
                        </p>
                        <p className="text-[11px] text-white/60 mt-0.5">9:16 siap story</p>
                      </div>
                    </button>

                    {/* Salin Tautan */}
                    <button
                      type="button"
                      onClick={onCopyTrackLink}
                      className={`rounded-[20px] p-3.5 border flex flex-col justify-between gap-3 text-left active:scale-[0.97] transition-transform ${
                        linkCopiedFeedback
                          ? 'bg-white text-[#0B0B0D] border-white/40 shadow-md'
                          : 'bg-white/[0.07] hover:bg-white/[0.13] border-white/[0.12] text-white'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          linkCopiedFeedback ? 'bg-black/10' : 'bg-white/12'
                        }`}
                      >
                        {linkCopiedFeedback ? (
                          <Check className="w-4 h-4" strokeWidth={2.3} />
                        ) : (
                          <Link2 className="w-4 h-4" strokeWidth={2} />
                        )}
                      </span>
                      <div>
                        <p className="text-xs font-semibold leading-tight">Salin Tautan</p>
                        <p
                          className={`text-[11px] mt-0.5 ${
                            linkCopiedFeedback ? 'opacity-75 font-semibold' : 'text-white/60'
                          }`}
                        >
                          {linkCopiedFeedback ? 'Tersalin!' : 'Bagikan lagu'}
                        </p>
                      </div>
                    </button>

                    {/* Vibe Shuffle */}
                    <button
                      type="button"
                      disabled={isMoodShuffleLoading}
                      onClick={() => {
                        triggerHaptic(12);
                        toggleMoodShuffle();
                      }}
                      className={`rounded-[20px] p-3.5 border flex flex-col justify-between gap-3 text-left active:scale-[0.97] transition-transform disabled:opacity-60 ${
                        isMoodShuffle
                          ? 'bg-[#34C759]/20 border-[#34C759]/45 text-white'
                          : 'bg-white/[0.07] hover:bg-white/[0.13] border-white/[0.12] text-white'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          isMoodShuffle ? 'bg-[#34C759] text-[#08150C]' : 'bg-white/12 text-white'
                        }`}
                      >
                        {isMoodShuffleLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2} />
                        ) : (
                          <Sparkles className="w-4 h-4" strokeWidth={2} />
                        )}
                      </span>
                      <div>
                        <p className="text-xs font-semibold leading-tight">Vibe Shuffle</p>
                        <p className="text-[11px] text-white/60 mt-0.5">
                          {isMoodShuffle ? 'Radio suasana aktif' : 'Acak sesuai mood'}
                        </p>
                      </div>
                    </button>

                    {/* Kecepatan & Nada */}
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setSubView('speed');
                      }}
                      className={`rounded-[20px] p-3.5 border flex flex-col justify-between gap-3 text-left active:scale-[0.97] transition-transform ${
                        playbackRate !== 1 || !preservesPitch
                          ? 'bg-white/[0.15] border-white/30 text-white'
                          : 'bg-white/[0.07] hover:bg-white/[0.13] border-white/[0.12] text-white'
                      }`}
                    >
                      <span className="w-8 h-8 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                        <Gauge className="w-4 h-4" strokeWidth={2} />
                      </span>
                      <div>
                        <p className="text-xs font-semibold leading-tight">Kecepatan &amp; Nada</p>
                        <p className="font-mono-tabular text-[11px] text-white/60 mt-0.5">
                          {playbackRate}x · {preservesPitch ? 'Normal' : 'Vinyl'}
                        </p>
                      </div>
                    </button>

                    {/* Tampilan Notifikasi & Island (Cover vs MV) */}
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(12);
                        const next = toggleNotifVisualMode();
                        pushToast(
                          next === 'mv'
                            ? 'Notifikasi & Island: Cuplikan MV (Official MV)'
                            : 'Notifikasi & Island: Sampul Album (Cover)',
                          'info'
                        );
                      }}
                      className={`col-span-2 rounded-[20px] px-4 py-3 border flex items-center justify-between gap-3 text-left active:scale-[0.98] transition-transform ${
                        settings.notifVisualMode === 'mv'
                          ? 'bg-white/[0.15] border-white/30 text-white'
                          : 'bg-white/[0.07] hover:bg-white/[0.13] border-white/[0.12] text-white'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                          {settings.notifVisualMode === 'mv' ? (
                            <Film className="w-4 h-4 text-white" strokeWidth={2} />
                          ) : (
                            <Disc3 className="w-4 h-4 text-white" strokeWidth={2} />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold leading-tight">
                            Tampilan Notifikasi &amp; Island
                          </p>
                          <p className="text-[11px] text-white/60 truncate mt-0.5">
                            {settings.notifVisualMode === 'mv'
                              ? 'Cuplikan MV (Official MV)'
                              : 'Sampul Album (Cover)'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 whitespace-nowrap ${
                          settings.notifVisualMode === 'mv'
                            ? 'bg-white text-[#0B0B0D]'
                            : 'bg-white/12 text-white/85'
                        }`}
                      >
                        {settings.notifVisualMode === 'mv' ? 'Official MV' : 'Cover'}
                      </span>
                    </button>

                    {/* Nocty Twin (Full Width Row) */}
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(12);
                        onClose();
                        setIsTwinModalOpen(true);
                      }}
                      className="col-span-2 rounded-[20px] px-4 py-3 border bg-white/[0.07] hover:bg-white/[0.13] border-white/[0.12] text-white flex items-center justify-between gap-3 text-left active:scale-[0.98] transition-transform"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                          <HeartHandshake className="w-4 h-4" strokeWidth={2} />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold leading-tight">Nocty Twin</p>
                          <p className="text-[11px] text-white/60 truncate mt-0.5">
                            Dengar bareng &amp; sinkronisasi sesi musik
                          </p>
                        </div>
                      </div>
                    </button>
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
