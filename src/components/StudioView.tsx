import React from 'react';
import {
  ArrowUpRight,
  ChevronRight,
  Flame,
  Headphones,
  Image as ImageIcon,
  MessageSquareHeart,
  Plane,
  Sparkles,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { formatDuration } from '../utils/audioUtils';
import { triggerHaptic } from '../utils/haptics';

const BARCODE_PATTERN = [
  2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 1, 2, 1, 3, 2, 1, 2, 1, 3, 1, 2, 1, 2, 3, 1,
];

export const StudioView: React.FC = () => {
  const {
    currentTrack,
    queueTracks,
    setIsSlipModalOpen,
    setIsLyricCardOpen,
    setIsTwinModalOpen,
    setIsWeeklyAuraOpen,
    setIsWhisperComposerOpen,
    pushToast,
  } = usePlayer();

  const previewTracks = [
    currentTrack || queueTracks[0] || { title: 'Midnight Tape', artist: 'Nocty', duration: 204 },
    queueTracks[1] || { title: 'Paper Static', artist: 'Analog', duration: 178 },
    queueTracks[2] || { title: 'After Hours', artist: 'Session', duration: 246 },
  ];

  const totalSec = previewTracks.reduce((sum, item) => sum + (item.duration || 180), 0);

  const openLyricCard = () => {
    triggerHaptic(12);
    if (!currentTrack) {
      pushToast('Putar lagu terlebih dahulu untuk membuat Kartu Lirik', 'info');
      return;
    }
    setIsLyricCardOpen(true);
  };

  const openWhisper = () => {
    triggerHaptic(12);
    if (!currentTrack) {
      pushToast('Putar lagu terlebih dahulu untuk mengirim Lyric Whisper', 'info');
      return;
    }
    setIsWhisperComposerOpen(true);
  };

  return (
    <div className="relative max-w-3xl mx-auto pt-3 sm:pt-4 lg:pt-0 pb-44 sm:pb-48 lg:pb-12 space-y-5 sm:space-y-8">
      {/* 1. Editorial Header */}
      <header className="space-y-1 sm:space-y-1.5">
        <h1 className="font-display text-[22px] sm:text-[24px] font-bold tracking-tight text-white">
          Nocty Studio
        </h1>
        <p className="text-[12.5px] sm:text-sm text-zinc-400">
          Cetak struk musik, poster lirik, dengar bareng, dan arsipkan selera audio.
        </p>
      </header>

      {/* 2. Primary Visual Showcase: Slip Nocty (5 Template Lengkap) */}
      <section aria-label="Slip Nocty Showcase">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(12);
            setIsSlipModalOpen(true);
          }}
          className="ios-liquid-glass group w-full text-left rounded-[24px] sm:rounded-[26px] p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8 active:scale-[0.99] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
        >
          {/* Physical Tilted Receipt Paper Preview */}
          <div
            aria-hidden="true"
            className="on-artwork relative mx-auto sm:mx-0 w-[160px] sm:w-[196px] shrink-0 -rotate-[2.5deg] group-hover:rotate-0 group-hover:-translate-y-1 transition-transform duration-300 ease-out"
          >
            <div
              className="rounded-sm px-4 py-3.5 shadow-[0_24px_50px_rgba(0,0,0,0.65),0_6px_16px_rgba(0,0,0,0.4)] border border-black/10"
              style={{
                backgroundColor: '#F5F3EC',
                color: '#141418',
              }}
            >
              <div className="flex items-center justify-between border-b border-dashed border-black/25 pb-1.5">
                <span className="font-mono-tabular text-[10px] font-bold tracking-[0.18em] uppercase">
                  NOCTY
                </span>
                <span className="font-mono-tabular text-[9px] tracking-wider opacity-60">
                  5 TEMPLATE · 9:16
                </span>
              </div>

              <div className="mt-2.5 space-y-1.5 font-mono-tabular text-[10px]">
                {previewTracks.map((item, idx) => (
                  <div key={idx} className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-medium">
                      0{idx + 1} {item.title}
                    </span>
                    <span className="opacity-65 shrink-0">
                      {formatDuration(item.duration || 180)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-2.5 pt-2 border-t border-dashed border-black/25 flex items-center justify-between font-mono-tabular text-[9.5px]">
                <span className="uppercase tracking-wider opacity-65">TOTAL</span>
                <span className="font-semibold">{formatDuration(totalSec)}</span>
              </div>

              <div className="mt-2.5 pt-2 border-t border-black/15">
                <div className="flex items-end justify-between h-7 gap-[1.5px]">
                  {BARCODE_PATTERN.map((w, idx) => (
                    <span
                      key={idx}
                      className="h-full"
                      style={{
                        width: `${w}px`,
                        backgroundColor: '#141418',
                      }}
                    />
                  ))}
                </div>
                <p className="mt-1 text-center font-mono-tabular text-[8px] tracking-[0.26em] opacity-70">
                  NCT-0194-882
                </p>
              </div>
            </div>
          </div>

          {/* Editorial Copy & Minimal Action */}
          <div className="flex-1 min-w-0 space-y-2 sm:space-y-2.5 text-center sm:text-left">
            <p className="text-[10.5px] sm:text-[11px] font-bold uppercase tracking-[0.14em] text-zinc-400">
              Studio Utama · 5 Template 9:16
            </p>
            <h2 className="font-display text-[20px] sm:text-3xl font-bold tracking-tight text-white">
              Slip Nocty (5 Template)
            </h2>
            <p className="text-[12.5px] sm:text-sm text-zinc-400 leading-relaxed">
              Denim &amp; Gingham, Struk Kasir, Nocturnal Aura, Editorial Vinyl, hingga Minimalist Glass lengkap dengan barcode Code 128 dan spidol coret.
            </p>
            <div className="pt-1">
              <span className="inline-flex items-center gap-1.5 px-4 py-2 sm:py-2 rounded-full bg-white text-[#0B0B0D] text-[13px] sm:text-xs font-semibold shadow-sm group-hover:translate-x-0.5 transition-transform">
                <span>Buka Editor Slip</span>
                <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2.2} />
              </span>
            </div>
          </div>
        </button>
      </section>

      {/* 3. Responsive Studio Feature Grid (Single Cohesive Page, Zero Overlapping Popups) */}
      <section aria-label="Fitur Kreatif dan Sosial Studio" className="space-y-2.5 sm:space-y-3">
        <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-white/50">
          Alat Kreatif &amp; Sosial
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
          {/* Kartu Lirik & Foto Kaca */}
          <button
            type="button"
            onClick={openLyricCard}
            className="ios-liquid-glass group rounded-[20px] sm:rounded-[22px] p-3.5 sm:p-4 flex items-center justify-between gap-3 sm:gap-3.5 text-left active:scale-[0.98] transition-transform"
          >
            <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
              <span className="w-11 h-11 rounded-[14px] bg-sky-500/18 border border-sky-400/30 text-sky-400 flex items-center justify-center shrink-0">
                <ImageIcon className="w-5 h-5" strokeWidth={1.9} />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-sm sm:text-base font-bold text-white truncate">
                  Kartu Lirik &amp; Foto Kaca
                </h3>
                <p className="text-xs text-zinc-400 leading-snug mt-0.5">
                  3 gaya kartu Apple Music, foto galeri &amp; 3 pilihan font 9:16
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-white shrink-0 transition-colors" strokeWidth={2} />
          </button>

          {/* Nocty Twin */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(12);
              setIsTwinModalOpen(true);
            }}
            className="ios-liquid-glass group rounded-[20px] sm:rounded-[22px] p-3.5 sm:p-4 flex items-center justify-between gap-3 sm:gap-3.5 text-left active:scale-[0.98] transition-transform"
          >
            <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
              <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-[14px] bg-rose-500/18 border border-rose-400/30 text-rose-400 flex items-center justify-center shrink-0">
                <Headphones className="w-5 h-5" strokeWidth={1.9} />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-[14px] sm:text-base font-bold text-white truncate">
                  Nocty Twin (Dengar Bareng)
                </h3>
                <p className="text-[12px] sm:text-xs text-zinc-400 leading-snug mt-0.5">
                  Dengarkan lagu secara sinkron bersama teman &amp; Tap Heart
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-white shrink-0 transition-colors" strokeWidth={2} />
          </button>

          {/* Weekly Aura */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(12);
              setIsWeeklyAuraOpen(true);
            }}
            className="ios-liquid-glass group rounded-[20px] sm:rounded-[22px] p-3.5 sm:p-4 flex items-center justify-between gap-3 sm:gap-3.5 text-left active:scale-[0.98] transition-transform"
          >
            <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
              <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-[14px] bg-violet-500/18 border border-violet-400/30 text-violet-400 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" strokeWidth={1.9} />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-[14px] sm:text-base font-bold text-white truncate">
                  Weekly Aura (Raport Mingguan)
                </h3>
                <p className="text-[12px] sm:text-xs text-zinc-400 leading-snug mt-0.5">
                  Ringkasan suasana hati mingguan &amp; poster statistik 9:16
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-white shrink-0 transition-colors" strokeWidth={2} />
          </button>

          {/* Kirim Lyric Whisper */}
          <button
            type="button"
            onClick={openWhisper}
            className="ios-liquid-glass group rounded-[20px] sm:rounded-[22px] p-3.5 sm:p-4 flex items-center justify-between gap-3 sm:gap-3.5 text-left active:scale-[0.98] transition-transform"
          >
            <div className="flex items-center gap-3 sm:gap-3.5 min-w-0">
              <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-[14px] bg-amber-500/18 border border-amber-400/30 text-amber-400 flex items-center justify-center shrink-0">
                <MessageSquareHeart className="w-5 h-5" strokeWidth={1.9} />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-[14px] sm:text-base font-bold text-white truncate">
                  Kirim Lyric Whisper
                </h3>
                <p className="text-[12px] sm:text-xs text-zinc-400 leading-snug mt-0.5">
                  Titipkan pesan lirik tersembunyi pada lagu untuk orang spesial
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-white shrink-0 transition-colors" strokeWidth={2} />
          </button>
        </div>
      </section>

      {/* 4. Segera Hadir */}
      <section aria-label="Segera Hadir di Studio" className="space-y-2.5 sm:space-y-3">
        <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-white/45">
          Segera Hadir
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
          <div className="rounded-[20px] p-3.5 sm:p-4 border border-dashed border-white/[0.14] bg-white/[0.03] flex items-center gap-3 sm:gap-3.5 opacity-80">
            <span className="w-10 h-10 rounded-[12px] bg-white/[0.08] border border-white/[0.12] text-white/75 flex items-center justify-center shrink-0">
              <Plane className="w-4 h-4" strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold text-white truncate">
                Boarding Pass
              </p>
              <p className="text-xs text-zinc-400 truncate mt-0.5">
                Tiket perjalanan musik personal · Segera hadir
              </p>
            </div>
          </div>

          <div className="rounded-[20px] p-3.5 sm:p-4 border border-dashed border-white/[0.14] bg-white/[0.03] flex items-center gap-3 sm:gap-3.5 opacity-80">
            <span className="w-10 h-10 rounded-[12px] bg-white/[0.08] border border-white/[0.12] text-white/75 flex items-center justify-center shrink-0">
              <Flame className="w-4 h-4" strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold text-white truncate">
                Roast My Taste
              </p>
              <p className="text-xs text-zinc-400 truncate mt-0.5">
                Ulasan jenaka selera musikmu · Segera hadir
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
