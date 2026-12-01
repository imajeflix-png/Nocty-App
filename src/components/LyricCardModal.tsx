import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  Download,
  Image as ImageIcon,
  Loader2,
  Share2,
  Trash2,
  Type,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useModalTransition, useRegisterOpenModal } from '../hooks/useModalTransition';
import { triggerHaptic } from '../utils/haptics';
import {
  LyricCardBgMode,
  LyricCardFont,
  LyricCardStyle,
  renderLyricCardPng,
} from '../utils/lyricCardCanvas';

const CARD_STYLE_OPTIONS: Array<{ id: LyricCardStyle; label: string }> = [
  { id: 'glass-player', label: 'Pemutar Kaca' },
  { id: 'big-lyrics', label: 'Fokus Lirik' },
  { id: 'editorial-poster', label: 'Poster Editorial' },
];

const BG_MODE_OPTIONS: Array<{ id: LyricCardBgMode; label: string }> = [
  { id: 'dynamic-cover', label: 'Blur Sampul' },
  { id: 'custom-photo', label: 'Foto Galeri' },
  { id: 'dark-glass', label: 'Liquid Glass' },
  { id: 'aura-gradient', label: 'Gradasi Aura' },
];

const FONT_OPTIONS: Array<{ id: LyricCardFont; label: string; sampleClass: string }> = [
  { id: 'jakarta', label: 'Jakarta Sans', sampleClass: 'font-display' },
  { id: 'playfair', label: 'Playfair Serif', sampleClass: 'font-serif italic' },
  { id: 'system', label: 'System iOS', sampleClass: 'font-sans' },
];

export const LyricCardModal: React.FC = () => {
  const {
    isLyricCardOpen,
    setIsLyricCardOpen,
    currentTrack,
    currentTime,
    duration,
    lyricOffset,
    ambientPalette,
    pushToast,
  } = usePlayer();

  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [customText, setCustomText] = useState('');
  const [cardStyle, setCardStyle] = useState<LyricCardStyle>('glass-player');
  const [bgMode, setBgMode] = useState<LyricCardBgMode>('dynamic-cover');
  const [fontChoice, setFontChoice] = useState<LyricCardFont>('jakarta');
  const [customPhotoUrl, setCustomPhotoUrl] = useState<string | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [renderedBlob, setRenderedBlob] = useState<Blob | null>(null);
  const [isRendering, setIsRendering] = useState(false);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const customPhotoUrlRef = useRef<string | null>(null);

  useEffect(() => {
    customPhotoUrlRef.current = customPhotoUrl;
  }, [customPhotoUrl]);

  useEffect(() => {
    return () => {
      if (customPhotoUrlRef.current && customPhotoUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(customPhotoUrlRef.current);
      }
    };
  }, []);

  const lyricLines: string[] = useMemo(() => {
    if (!currentTrack) return [];
    if (currentTrack.lyrics.length > 0) {
      return currentTrack.lyrics.map((l) => l.text.trim()).filter(Boolean);
    }
    if (currentTrack.plainLyrics) {
      return currentTrack.plainLyrics
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
    }
    return [];
  }, [currentTrack]);

  useEffect(() => {
    if (!isLyricCardOpen || !currentTrack) return;
    setCustomText('');

    if (lyricLines.length > 0) {
      const adjusted = currentTime + lyricOffset;
      let activeIdx = 0;
      if (currentTrack.lyrics.length > 0) {
        for (let i = 0; i < currentTrack.lyrics.length; i++) {
          if (currentTrack.lyrics[i].time <= adjusted + 0.15) {
            activeIdx = i;
          } else {
            break;
          }
        }
      }
      const start = Math.max(0, Math.min(activeIdx, Math.max(0, lyricLines.length - 3)));
      const picks: number[] = [];
      for (let i = start; i < Math.min(lyricLines.length, start + 3); i++) {
        picks.push(i);
      }
      setSelectedIndices(picks);
    } else {
      setSelectedIndices([]);
    }
  }, [isLyricCardOpen, currentTrack?.id]);

  const chosenLines = useMemo(() => {
    if (lyricLines.length > 0) {
      const rows = selectedIndices
        .map((idx) => lyricLines[idx])
        .filter((line): line is string => Boolean(line));
      return rows.length > 0 ? rows : lyricLines.slice(0, 2);
    }
    const manual = customText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4);
    return manual.length > 0 ? manual : currentTrack ? [currentTrack.title] : [];
  }, [lyricLines, selectedIndices, customText, currentTrack]);

  const effectiveDuration = duration > 0 ? duration : currentTrack?.duration || 205;
  const progressRatio =
    effectiveDuration > 0 ? Math.min(0.92, Math.max(0.12, currentTime / effectiveDuration)) : 0.36;

  useEffect(() => {
    if (!isLyricCardOpen || !currentTrack) return;
    let cancelled = false;
    setIsRendering(true);

    renderLyricCardPng({
      track: currentTrack,
      lines: chosenLines,
      palette: ambientPalette,
      cardStyle,
      bgMode,
      fontChoice,
      customPhotoUrl,
      progressRatio,
      currentTimeSec: currentTime,
      durationSec: effectiveDuration,
    })
      .then(({ blob, dataUrl }) => {
        if (cancelled) return;
        setRenderedBlob(blob);
        setPreviewDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) {
          pushToast('Gagal merender kartu lirik', 'info');
        }
      })
      .finally(() => {
        if (!cancelled) setIsRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    isLyricCardOpen,
    currentTrack,
    chosenLines,
    ambientPalette,
    cardStyle,
    bgMode,
    fontChoice,
    customPhotoUrl,
    pushToast,
  ]);

  useEffect(() => {
    if (!isLyricCardOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsLyricCardOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isLyricCardOpen, setIsLyricCardOpen]);

  useRegisterOpenModal(Boolean(isLyricCardOpen && currentTrack));
  const { shouldRender, backdropClass } = useModalTransition(
    Boolean(isLyricCardOpen && currentTrack)
  );

  if (!shouldRender || !currentTrack) return null;

  const toggleLine = (idx: number) => {
    triggerHaptic(8);
    setSelectedIndices((prev) => {
      if (prev.includes(idx)) {
        if (prev.length <= 1) return prev;
        return prev.filter((i) => i !== idx);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), idx].sort((a, b) => a - b);
      }
      return [...prev, idx].sort((a, b) => a - b);
    });
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (customPhotoUrl && customPhotoUrl.startsWith('blob:')) {
      URL.revokeObjectURL(customPhotoUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    setCustomPhotoUrl(nextUrl);
    setBgMode('custom-photo');
    e.target.value = '';
    pushToast('Foto galeri dipasang ke latar Kartu Lirik', 'success');
  };

  const handleClearPhoto = () => {
    if (customPhotoUrl && customPhotoUrl.startsWith('blob:')) {
      URL.revokeObjectURL(customPhotoUrl);
    }
    setCustomPhotoUrl(null);
    if (bgMode === 'custom-photo') {
      setBgMode('dynamic-cover');
    }
  };

  const fileSafeName = `${currentTrack.artist}-${currentTrack.title}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

  const handleDownload = () => {
    if (!renderedBlob && !previewDataUrl) return;
    triggerHaptic(12);
    const url = renderedBlob ? URL.createObjectURL(renderedBlob) : previewDataUrl!;
    const a = document.createElement('a');
    a.href = url;
    a.download = `nocty-${fileSafeName || 'lyric-card'}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (renderedBlob) {
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    }
    pushToast('Kartu Lirik 9:16 berhasil diunduh', 'success');
  };

  const handleShareIgStory = async () => {
    if (!renderedBlob) return;
    triggerHaptic(12);
    const file = new File([renderedBlob], `nocty-${fileSafeName || 'lyric-card'}.png`, {
      type: 'image/png',
    });

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      (!navigator.canShare || navigator.canShare({ files: [file] }))
    ) {
      try {
        await navigator.share({
          files: [file],
          title: `${currentTrack.title} — ${currentTrack.artist}`,
          text: 'Didengarkan di Nocty',
        });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }

    handleDownload();
    pushToast('Peramban tidak mendukung share langsung — gambar telah diunduh untuk IG Story', 'info');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kartu Lirik & Foto Kaca 9:16"
      className={`fixed inset-0 z-[72] bg-[#0B0B0D] flex flex-col overflow-hidden ${backdropClass}`}
    >
      {/* Subtle Ambient Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 inset-x-0 h-[340px] blur-[100px] opacity-30"
        style={{
          background: `
            radial-gradient(ellipse 65% 55% at 22% 20%, rgba(${ambientPalette.primary.r}, ${ambientPalette.primary.g}, ${ambientPalette.primary.b}, 0.85) 0%, transparent 72%),
            radial-gradient(ellipse 55% 50% at 80% 18%, rgba(${ambientPalette.secondary.r}, ${ambientPalette.secondary.g}, ${ambientPalette.secondary.b}, 0.72) 0%, transparent 70%)
          `,
        }}
      />

      {/* Full-Screen Top Navigation Header */}
      <header className="relative z-10 flex items-center justify-between gap-3 px-4 sm:px-6 pt-[max(0.85rem,env(safe-area-inset-top))] pb-3 border-b border-white/[0.08] bg-white/[0.03] backdrop-blur-xl shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setIsLyricCardOpen(false)}
            aria-label="Kembali dari Kartu Lirik"
            className="w-10 h-10 rounded-full bg-white/[0.09] hover:bg-white/[0.16] border border-white/[0.16] flex items-center justify-center text-white active:scale-95 transition-transform shrink-0"
          >
            <ChevronLeft className="w-5 h-5" strokeWidth={2.1} />
          </button>

          <div className="min-w-0">
            <h2 className="font-display text-[15px] sm:text-base font-bold text-white truncate">
              Kartu Lirik &amp; Foto Kaca 9:16
            </h2>
            <p className="text-[11px] sm:text-xs text-white/55 truncate">
              {currentTrack.title} · {currentTrack.artist}
            </p>
          </div>
        </div>

        <span className="w-9 h-9 rounded-full bg-white/[0.07] border border-white/[0.12] flex items-center justify-center shrink-0 text-white/80">
          <ImageIcon className="w-4 h-4" strokeWidth={1.9} />
        </span>
      </header>

      {/* Responsive Full-Screen Workspace: Preview Stage + Scrollable Editor */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[380px_1fr] overflow-hidden max-w-6xl w-full mx-auto">
        {/* 9:16 Preview Box */}
        <div className="shrink-0 flex flex-col items-center justify-center px-4 py-3 lg:p-6 border-b border-white/[0.08] lg:border-b-0 lg:border-r lg:border-white/[0.08] bg-black/25">
          <div className="on-artwork relative h-[32dvh] sm:h-[36vh] lg:h-auto lg:max-h-[68vh] w-auto lg:w-full lg:max-w-[300px] aspect-[9/16] rounded-2xl overflow-hidden bg-black/60 border border-white/[0.14] shadow-[0_22px_54px_rgba(0,0,0,0.65)] flex items-center justify-center">
            {previewDataUrl ? (
              <img
                src={previewDataUrl}
                alt={`Kartu lirik ${currentTrack.title}`}
                className="w-full h-full object-cover"
              />
            ) : (
              <Loader2 className="w-6 h-6 text-white/70 animate-spin" />
            )}
            {isRendering && previewDataUrl && (
              <div className="on-artwork absolute inset-0 bg-black/45 flex items-center justify-center">
                <Loader2 className="w-5 h-5 text-white animate-spin" />
              </div>
            )}
          </div>
        </div>

        {/* Scrollable Customizer Controls */}
        <div className="nocty-scroll-container flex-1 min-w-0 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
            {/* 1. 3 Gaya Kartu */}
            <section className="space-y-2 min-w-0">
              <p className="text-xs font-semibold text-white/80">Gaya Kartu</p>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-white/[0.06] border border-white/[0.08]">
                {CARD_STYLE_OPTIONS.map((opt) => {
                  const active = cardStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic(8);
                        setCardStyle(opt.id);
                      }}
                      className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors text-center leading-tight ${
                        active
                          ? 'bg-white text-[#0B0B0D] font-semibold shadow-sm'
                          : 'text-white/75 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 2. 4 Latar Belakang + Upload Foto Galeri / Selfie */}
            <section className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-white/80">Latar Belakang</p>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/16 border border-white/[0.12] text-[11px] font-medium text-white transition-colors"
                  >
                    <Camera className="w-3 h-3" strokeWidth={2} />
                    <span>{customPhotoUrl ? 'Ganti Foto' : 'Upload Foto / Selfie'}</span>
                  </button>
                  {customPhotoUrl && (
                    <button
                      type="button"
                      onClick={handleClearPhoto}
                      aria-label="Hapus foto kustom"
                      className="w-6 h-6 rounded-full bg-white/10 hover:bg-rose-500/25 text-white/75 hover:text-rose-300 flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-3 h-3" strokeWidth={2} />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {BG_MODE_OPTIONS.map((opt) => {
                  const active = bgMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic(8);
                        if (opt.id === 'custom-photo' && !customPhotoUrl) {
                          photoInputRef.current?.click();
                          return;
                        }
                        setBgMode(opt.id);
                      }}
                      className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-[11px] sm:text-xs font-medium transition-colors text-center leading-tight ${
                        active
                          ? 'bg-white text-[#0B0B0D] border-white font-semibold'
                          : 'bg-white/[0.05] text-white/75 border-white/[0.10] hover:bg-white/[0.10]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. 3 Pilihan Font */}
            <section className="space-y-2 min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white/80">
                <Type className="w-3.5 h-3.5 text-white/65" strokeWidth={2} />
                <span>Pilihan Font</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {FONT_OPTIONS.map((opt) => {
                  const active = fontChoice === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic(8);
                        setFontChoice(opt.id);
                      }}
                      className={`min-h-[40px] px-2.5 py-1.5 rounded-xl border text-xs transition-colors flex flex-col items-center justify-center ${
                        active
                          ? 'bg-white text-[#0B0B0D] border-white font-semibold'
                          : 'bg-white/[0.05] text-white/80 border-white/[0.10] hover:bg-white/[0.10]'
                      }`}
                    >
                      <span className={`${opt.sampleClass} text-[11px] sm:text-xs leading-tight`}>
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 4. Pilih 2-4 Baris Lirik (Never clipped on mobile) */}
            <section className="space-y-2 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white/85">
                  Pilih 2–4 baris lirik
                </span>
                <span className="font-mono-tabular text-[11px] text-white/55 shrink-0">
                  {chosenLines.length}/4 baris
                </span>
              </div>

            {lyricLines.length > 0 ? (
              <div className="w-full max-h-64 overflow-y-auto overflow-x-hidden rounded-xl bg-black/35 border border-white/[0.08] p-1.5 space-y-1">
                {lyricLines.map((line, idx) => {
                  const isSelected = selectedIndices.includes(idx);
                  return (
                    <button
                      key={`${idx}-${line.slice(0, 12)}`}
                      type="button"
                      onClick={() => toggleLine(idx)}
                      className={`w-full text-left px-3 py-2.5 rounded-lg text-xs sm:text-[13px] leading-snug whitespace-normal break-words transition-colors ${
                        isSelected
                          ? 'bg-white text-[#0B0B0D] font-semibold shadow-sm'
                          : 'text-white/80 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      {line}
                    </button>
                  );
                })}
              </div>
            ) : (
              <textarea
                rows={4}
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder="Tulis 2–4 baris lirik (pisahkan dengan baris baru)..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.10] text-sm text-white placeholder-white/35 focus:outline-none focus:border-white/30 resize-none"
              />
            )}
          </section>
        </div>
      </div>

      {/* Pinned Bottom Export Actions */}
      <footer className="relative z-20 shrink-0 px-4 sm:px-6 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] border-t border-white/[0.10] bg-[#101014]/95 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto flex items-center gap-2.5">
          <button
            type="button"
            disabled={isRendering || !renderedBlob}
            onClick={handleShareIgStory}
            className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white text-[#0B0B0D] hover:bg-white/90 disabled:opacity-45 text-[13px] sm:text-sm font-semibold transition-transform active:scale-[0.98] shadow-[0_8px_28px_rgba(255,255,255,0.18)] whitespace-nowrap"
          >
            <Share2 className="w-4 h-4" strokeWidth={2} />
            <span>Bagikan ke IG Story</span>
          </button>

          <button
            type="button"
            disabled={isRendering || !renderedBlob}
            onClick={handleDownload}
            className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/16 border border-white/[0.14] disabled:opacity-45 text-[13px] sm:text-sm font-semibold text-white transition-transform active:scale-[0.98] whitespace-nowrap"
          >
            <Download className="w-4 h-4" strokeWidth={1.9} />
            <span>Download PNG</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
