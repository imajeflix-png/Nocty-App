import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Disc3,
  Download,
  Flame,
  Headphones,
  Play,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useSettings } from '../context/SettingsContext';
import { Track } from '../types/music';
import { detectTrackMood } from '../utils/audioUtils';
import { triggerHaptic } from '../utils/haptics';
import { AppleEmoji } from './AppleEmoji';
import { CoverArt } from './CoverArt';

type RecapPeriodId = 'year' | '30d' | 'all';

const PERIOD_OPTIONS: Array<{ id: RecapPeriodId; label: string }> = [
  { id: 'year', label: 'Tahun Ini' },
  { id: '30d', label: '30 Hari Terakhir' },
  { id: 'all', label: 'Sepanjang Waktu' },
];

function getGenreLabelFromMood(mood: ReturnType<typeof detectTrackMood>['mood']): string {
  switch (mood) {
    case 'melancholic':
      return 'Indie & Akustik';
    case 'focus':
      return 'Lo-Fi & Instrumental';
    case 'upbeat':
      return 'Pop & Ritmis';
    case 'chill':
    default:
      return 'Chill & R&B';
  }
}

function deriveListenerCharacter(peakHour: number, topGenre: string): {
  title: string;
  subtitle: string;
  emojiUnified: string;
  traits: string[];
} {
  if (peakHour >= 22 || peakHour < 4) {
    return {
      title: 'Sang Burung Hantu',
      subtitle: 'Paling hidup di jam sunyi larut malam bersama alunan mendalam.',
      emojiUnified: '1f989',
      traits: ['@jam-sunyi', '@larut-malam', topGenre.split(' ')[0].toLowerCase()],
    };
  }
  if (peakHour >= 16 && peakHour < 22) {
    return {
      title: 'Penjelajah Senja',
      subtitle: 'Menjadikan senja dan awal malam sebagai momen soundtrack utama.',
      emojiUnified: '1f307',
      traits: ['@penjelajah-senja', '@hangat', topGenre.split(' ')[0].toLowerCase()],
    };
  }
  if (peakHour >= 5 && peakHour < 11) {
    return {
      title: 'Pencari Embun Pagi',
      subtitle: 'Membuka pagi dengan kurasi lagu jernih yang membangkitkan fokus.',
      emojiUnified: '2600-fe0f',
      traits: ['@pagi-tenang', '@energi-awal', topGenre.split(' ')[0].toLowerCase()],
    };
  }
  return {
    title: 'Kolektor Lirik',
    subtitle: 'Setia memutar lagu berulang sambil meresapi setiap baris lirik.',
    emojiUnified: '1f3b5',
    traits: ['@kolektor-lirik', '@setia', topGenre.split(' ')[0].toLowerCase()],
  };
}

export const RecapView: React.FC = () => {
  const {
    listeningHistory,
    trackRegistry,
    goBackView,
    playTrack,
    simulateWeeklyAuraData,
    pushToast,
  } = usePlayer();
  const { userProfile } = useSettings();

  const [period, setPeriod] = useState<RecapPeriodId>('year');
  const [isStoryOpen, setIsStoryOpen] = useState(false);
  const [storySlide, setStorySlide] = useState(0);

  const filteredEntries = useMemo(() => {
    const now = Date.now();
    const yearStart = new Date(new Date().getFullYear(), 0, 1).getTime();
    const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;
    return listeningHistory.filter((entry) => {
      if (period === '30d') return entry.timestamp >= thirtyDaysAgo;
      if (period === 'year') return entry.timestamp >= yearStart;
      return true;
    });
  }, [listeningHistory, period]);

  const recapStats = useMemo(() => {
    let totalSec = 0;
    const monthTotals = new Map<string, number>();
    const hourTotals = new Array<number>(24).fill(0);
    const uniqueTrackIds = new Set<string>();
    const uniqueArtists = new Set<string>();
    const genreTotals = new Map<string, number>();
    const trackMap = new Map<
      string,
      { id: string; title: string; artist: string; artwork: string; seconds: number; plays: number }
    >();

    for (const entry of filteredEntries) {
      const sec = Math.max(15, entry.durationListened || 0);
      totalSec += sec;
      uniqueTrackIds.add(entry.trackId);
      if (entry.artist) uniqueArtists.add(entry.artist.toLowerCase().trim());

      const d = new Date(entry.timestamp);
      const monthName = d.toLocaleDateString('id-ID', { month: 'long' });
      monthTotals.set(monthName, (monthTotals.get(monthName) || 0) + sec);
      hourTotals[d.getHours()] += sec;

      const resolvedTrack = trackRegistry[entry.trackId];
      const moodInfo = detectTrackMood(
        resolvedTrack || {
          id: entry.trackId,
          title: entry.title,
          artist: entry.artist,
          album: '',
          duration: 180,
          coverUrl: entry.artwork,
          audioUrl: '',
          sourceType: 'online',
          lyrics: [],
          createdAt: entry.timestamp || Date.now(),
        }
      );
      const genreLabel = getGenreLabelFromMood(moodInfo.mood);
      genreTotals.set(genreLabel, (genreTotals.get(genreLabel) || 0) + sec);

      const prev = trackMap.get(entry.trackId);
      if (prev) {
        prev.seconds += sec;
        prev.plays += 1;
      } else {
        trackMap.set(entry.trackId, {
          id: entry.trackId,
          title: entry.title,
          artist: entry.artist,
          artwork: entry.artwork,
          seconds: sec,
          plays: 1,
        });
      }
    }

    let peakMonth = 'Bulan Ini';
    let peakMonthSec = -1;
    for (const [m, s] of monthTotals.entries()) {
      if (s > peakMonthSec) {
        peakMonth = m;
        peakMonthSec = s;
      }
    }

    let peakHour = 22;
    let peakHourSec = -1;
    hourTotals.forEach((s, h) => {
      if (s > peakHourSec) {
        peakHourSec = s;
        peakHour = h;
      }
    });

    const sortedGenres = Array.from(genreTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name, sec]) => ({
        name,
        percent: totalSec > 0 ? Math.max(8, Math.round((sec / totalSec) * 100)) : 25,
      }));

    if (sortedGenres.length === 0) {
      sortedGenres.push(
        { name: 'Chill & R&B', percent: 45 },
        { name: 'Indie & Akustik', percent: 30 },
        { name: 'Lo-Fi & Instrumental', percent: 25 }
      );
    }

    const sortedTracks = Array.from(trackMap.values()).sort((a, b) => b.seconds - a.seconds);
    const topTrackEntry = sortedTracks[0] || null;
    const topTrackObj: Track | null = topTrackEntry
      ? trackRegistry[topTrackEntry.id] || {
          id: topTrackEntry.id,
          title: topTrackEntry.title,
          artist: topTrackEntry.artist,
          album: 'Nocty Recap',
          duration: 180,
          coverUrl: topTrackEntry.artwork,
          audioUrl: '',
          sourceType: 'online',
        }
      : null;

    const character = deriveListenerCharacter(peakHour, sortedGenres[0].name);

    return {
      totalMinutes: Math.max(0, Math.round(totalSec / 60)),
      peakMonth,
      peakHour,
      peakHourFormatted: `${String(peakHour).padStart(2, '0')}:00`,
      uniqueTracksCount: uniqueTrackIds.size,
      uniqueArtistsCount: uniqueArtists.size,
      genres: sortedGenres,
      character,
      topTrackEntry,
      topTrackObj,
    };
  }, [filteredEntries, trackRegistry]);

  // Auto-advance Story Recap slides
  useEffect(() => {
    if (!isStoryOpen) return;
    const timer = window.setInterval(() => {
      setStorySlide((prev) => (prev < 3 ? prev + 1 : 0));
    }, 4500);
    return () => window.clearInterval(timer);
  }, [isStoryOpen]);

  const exportRecapCardPng = async (mode: 'download' | 'share') => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
      grad.addColorStop(0, '#1D4ED8');
      grad.addColorStop(0.5, '#5B21B6');
      grad.addColorStop(1, '#09090B');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1920);

      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.roundRect(72, 120, 936, 1680, 56);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 42px system-ui, sans-serif';
      ctx.fillText('NOCTY RECAP', 132, 230);

      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.font = '500 30px system-ui, sans-serif';
      ctx.fillText(`@${userProfile.username}`, 132, 282);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 132px system-ui, sans-serif';
      ctx.fillText(`${recapStats.totalMinutes}`, 132, 500);

      ctx.font = '600 40px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.fillText('Menit Didengarkan', 132, 560);

      ctx.fillStyle = '#B6F542';
      ctx.beginPath();
      ctx.roundRect(132, 660, 816, 260, 36);
      ctx.fill();

      ctx.fillStyle = '#0B0B0D';
      ctx.font = '700 28px system-ui, sans-serif';
      ctx.fillText('KARAKTER PENDENGAR', 176, 730);
      ctx.font = '800 54px system-ui, sans-serif';
      ctx.fillText(recapStats.character.title, 176, 804);
      ctx.font = '500 28px system-ui, sans-serif';
      ctx.fillText(`Genre Teratas: ${recapStats.genres[0]?.name || 'Chill & R&B'}`, 176, 868);

      if (recapStats.topTrackEntry) {
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.beginPath();
        ctx.roundRect(132, 980, 816, 240, 36);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.68)';
        ctx.font = '700 26px system-ui, sans-serif';
        ctx.fillText('LAGU PALING SERING DIPUTAR', 176, 1052);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 44px system-ui, sans-serif';
        ctx.fillText(recapStats.topTrackEntry.title.slice(0, 28), 176, 1118);
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.font = '500 32px system-ui, sans-serif';
        ctx.fillText(recapStats.topTrackEntry.artist.slice(0, 32), 176, 1170);
      }

      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = '500 28px system-ui, sans-serif';
      ctx.fillText(
        `${recapStats.uniqueTracksCount} lagu unik · ${recapStats.uniqueArtistsCount} artis · Jam Favorit ${recapStats.peakHourFormatted}`,
        132,
        1690
      );

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) return;

      if (mode === 'share' && navigator.share) {
        const file = new File([blob], 'nocty-recap.png', { type: 'image/png' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'Nocty Recap',
            text: `${recapStats.totalMinutes} menit mendengarkan musik di Nocty!`,
          });
          return;
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nocty-recap-${period}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      pushToast('Kartu Nocty Recap berhasil disimpan', 'success');
    } catch {
      pushToast('Gagal mengekspor kartu Recap', 'info');
    }
  };

  return (
    <div className="max-w-3xl mx-auto pt-2 sm:pt-3 pb-28 lg:pb-10 space-y-5">
      {/* Header + Period Filter Capsule */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={goBackView}
            aria-label="Kembali"
            className="w-10 h-10 rounded-full bg-white/90 dark:bg-white/10 border border-white/80 dark:border-white/15 flex items-center justify-center text-[#007AFF] dark:text-white active:scale-95 transition-transform shrink-0"
          >
            <ChevronLeft className="w-5 h-5" strokeWidth={2} />
          </button>
          <div>
            <h1 className="font-display text-[22px] sm:text-2xl font-bold tracking-tight text-white">
              Nocty Recap
            </h1>
            <p className="text-xs text-white/55">Kartu persona &amp; statistik pendengar</p>
          </div>
        </div>

        <div
          role="radiogroup"
          aria-label="Filter periode Recap"
          className="inline-flex items-center p-1 rounded-full bg-white/[0.08] border border-white/[0.12] overflow-x-auto max-w-full"
        >
          {PERIOD_OPTIONS.map((opt) => {
            const active = period === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  triggerHaptic(10);
                  setPeriod(opt.id);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                  active
                    ? 'bg-white text-[#0B0B0D] shadow-sm'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Empty history helper */}
      {filteredEntries.length === 0 && (
        <div className="ios-liquid-glass rounded-[24px] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">Belum ada riwayat pada periode ini</p>
            <p className="text-xs text-white/60 mt-0.5">
              Putar beberapa lagu atau muat contoh riwayat untuk mencoba pratinjau Recap.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(12);
              simulateWeeklyAuraData();
            }}
            className="min-h-[40px] px-4 rounded-full bg-white text-[#0B0B0D] text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Muat Contoh Data
          </button>
        </div>
      )}

      {/* Main Stats Hero Card (Electric Blue/Purple Gradient) */}
      <section className="on-artwork relative rounded-[28px] overflow-hidden bg-gradient-to-br from-[#2563EB] via-[#5B21B6] to-[#3B0764] border border-white/25 p-5 sm:p-7 shadow-[0_20px_50px_rgba(37,99,235,0.3)] space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-[11px] font-semibold text-white">
              <Headphones className="w-3.5 h-3.5" strokeWidth={2} />
              <span>Total Waktu Dengar</span>
            </span>
            <p className="font-mono-tabular text-5xl sm:text-6xl font-extrabold text-white tracking-tight mt-3 leading-none">
              {recapStats.totalMinutes}
            </p>
            <p className="text-sm font-semibold text-white/85 mt-1.5">
              Menit Didengarkan · Puncak di {recapStats.peakMonth}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(12);
              setStorySlide(0);
              setIsStoryOpen(true);
            }}
            className="min-h-[44px] px-4 py-2 rounded-full bg-white text-[#0B0B0D] hover:bg-white/90 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 active:scale-95 transition-transform shadow-lg whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-[#0B0B0D]" strokeWidth={2} />
            <span>Tonton Recap</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <div className="rounded-2xl bg-black/20 border border-white/15 px-4 py-3">
            <p className="font-mono-tabular text-2xl font-bold text-white">
              {recapStats.uniqueTracksCount}
            </p>
            <p className="text-xs text-white/75 mt-0.5">Lagu Unik Diputar</p>
          </div>
          <div className="rounded-2xl bg-black/20 border border-white/15 px-4 py-3">
            <p className="font-mono-tabular text-2xl font-bold text-white">
              {recapStats.uniqueArtistsCount}
            </p>
            <p className="text-xs text-white/75 mt-0.5">Artis Dijelajahi</p>
          </div>
        </div>
      </section>

      {/* Bento Grid: Lime Genre Card + Dark Character Card */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Lime-Green Top Genres Card */}
        <section className="on-artwork rounded-[28px] bg-gradient-to-br from-[#C8F94E] to-[#84CC16] p-5 text-[#0B0B0D] space-y-4 shadow-[0_14px_34px_rgba(132,204,22,0.22)]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0B0B0D]/70">
              Genre Teratas
            </span>
            <Disc3 className="w-4 h-4 text-[#0B0B0D]/70" strokeWidth={2.2} />
          </div>

          <div className="space-y-3">
            {recapStats.genres.map((g, idx) => (
              <div key={g.name} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span className="truncate">
                    {idx + 1}. {g.name}
                  </span>
                  <span className="font-mono-tabular shrink-0">{g.percent}%</span>
                </div>
                <div className="h-2 rounded-full bg-black/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0B0B0D]"
                    style={{ width: `${Math.min(100, Math.max(8, g.percent))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Dark Listener Character Card */}
        <section className="on-artwork rounded-[28px] bg-[#111218] border border-white/15 p-5 text-white flex flex-col justify-between gap-4 shadow-xl">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-white/55">
                Karakter Pendengar
              </span>
              <AppleEmoji unified={recapStats.character.emojiUnified} size={22} />
            </div>

            <h2 className="font-display text-2xl font-bold text-white leading-tight">
              {recapStats.character.title}
            </h2>
            <p className="text-xs text-white/70 leading-relaxed">
              {recapStats.character.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {recapStats.character.traits.map((t) => (
              <span
                key={t}
                className="px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/15 text-[11px] font-medium text-white/85"
              >
                {t}
              </span>
            ))}
          </div>
        </section>
      </div>

      {/* Sorotan Card: Favorite Hour & #1 Track */}
      <section className="ios-liquid-glass rounded-[28px] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-white">Sorotan Sesi</h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void exportRecapCardPng('download')}
              className="min-h-[38px] px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Simpan PNG</span>
            </button>
            <button
              type="button"
              onClick={() => void exportRecapCardPng('share')}
              className="min-h-[38px] px-3 rounded-full bg-white text-[#0B0B0D] text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Bagikan</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white/[0.05] border border-white/[0.10] p-4 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-amber-400/15 border border-amber-300/30 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5 text-amber-300" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-white/55">Jam Favorit Mendengar</p>
              <p className="font-mono-tabular text-xl font-bold text-white mt-0.5">
                {recapStats.peakHourFormatted}
              </p>
            </div>
          </div>

          {recapStats.topTrackEntry ? (
            <button
              type="button"
              onClick={() => {
                if (recapStats.topTrackObj) {
                  playTrack(recapStats.topTrackObj);
                }
              }}
              className="rounded-2xl bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.10] p-3.5 flex items-center gap-3 text-left transition-colors"
            >
              <CoverArt
                src={recapStats.topTrackEntry.artwork}
                alt={recapStats.topTrackEntry.title}
                sizeHint="xs"
                className="w-12 h-12 shrink-0"
                roundedClass="rounded-xl"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-white/55">Lagu #1 Teratas</p>
                <p className="text-sm font-bold text-white truncate">
                  {recapStats.topTrackEntry.title}
                </p>
                <p className="text-xs text-white/60 truncate">
                  {recapStats.topTrackEntry.artist} ·{' '}
                  <span className="font-mono-tabular">
                    {Math.max(1, Math.round(recapStats.topTrackEntry.seconds / 60))} mnt
                  </span>
                </p>
              </div>
              <Play className="w-4 h-4 text-white/75 shrink-0" />
            </button>
          ) : (
            <div className="rounded-2xl bg-white/[0.05] border border-white/[0.10] p-4 flex items-center gap-3">
              <Flame className="w-5 h-5 text-white/45 shrink-0" />
              <p className="text-xs text-white/60">Putar lagu untuk memunculkan lagu #1 Anda.</p>
            </div>
          )}
        </div>
      </section>

      {/* Fullscreen Animated Story-Style Recap Overlay */}
      <AnimatePresence>
        {isStoryOpen && (
          <motion.div
            key="recap-story-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="on-artwork fixed inset-0 z-[95] bg-[#07080D] text-white flex flex-col justify-between p-4 sm:p-8 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            {/* Top Progress Bars + Close */}
            <div className="max-w-md w-full mx-auto space-y-3 relative z-20">
              <div className="grid grid-cols-4 gap-1.5">
                {[0, 1, 2, 3].map((idx) => (
                  <div key={idx} className="h-1 rounded-full bg-white/25 overflow-hidden">
                    <motion.div
                      key={`${idx}-${storySlide === idx ? 'active' : 'idle'}`}
                      initial={{ scaleX: idx < storySlide ? 1 : 0 }}
                      animate={{
                        scaleX: idx < storySlide ? 1 : idx === storySlide ? 1 : 0,
                      }}
                      transition={{
                        duration: idx === storySlide ? 4.5 : 0.2,
                        ease: 'linear',
                      }}
                      className="h-full w-full origin-left bg-white"
                    />
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-white" />
                  <span className="font-display text-sm font-bold">
                    Nocty Recap · @{userProfile.username}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsStoryOpen(false)}
                  aria-label="Tutup Story Recap"
                  className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Interactive Story Tap Areas + Slide Content */}
            <div className="relative flex-1 max-w-md w-full mx-auto flex items-center justify-center my-4">
              <button
                type="button"
                aria-label="Slide sebelumnya"
                onClick={() => setStorySlide((s) => Math.max(0, s - 1))}
                className="absolute inset-y-0 left-0 w-1/3 z-10 cursor-pointer"
              />
              <button
                type="button"
                aria-label="Slide berikutnya"
                onClick={() =>
                  setStorySlide((s) => (s < 3 ? s + 1 : (setIsStoryOpen(false), 0)))
                }
                className="absolute inset-y-0 right-0 w-2/3 z-10 cursor-pointer"
              />

              <AnimatePresence mode="wait">
                {storySlide === 0 && (
                  <motion.div
                    key="slide-0"
                    initial={{ opacity: 0, scale: 0.94, y: 16 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: -12 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                    className="w-full rounded-[32px] bg-gradient-to-br from-[#2563EB] via-[#5B21B6] to-[#3B0764] p-7 border border-white/25 shadow-2xl space-y-4 text-center"
                  >
                    <p className="text-xs font-bold uppercase tracking-widest text-white/75">
                      Total Menit Dengar
                    </p>
                    <p className="font-mono-tabular text-7xl font-extrabold text-white">
                      {recapStats.totalMinutes}
                    </p>
                    <p className="text-sm text-white/85">
                      Menit menemani harimu bersama {recapStats.uniqueTracksCount} lagu unik.
                    </p>
                  </motion.div>
                )}

                {storySlide === 1 && (
                  <motion.div
                    key="slide-1"
                    initial={{ opacity: 0, scale: 0.94, y: 16 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: -12 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                    className="w-full rounded-[32px] bg-gradient-to-br from-[#C8F94E] to-[#84CC16] p-7 text-[#0B0B0D] shadow-2xl space-y-4"
                  >
                    <p className="text-xs font-extrabold uppercase tracking-widest text-[#0B0B0D]/70">
                      Genre Paling Sering Diputar
                    </p>
                    <h3 className="font-display text-3xl font-extrabold">
                      {recapStats.genres[0]?.name}
                    </h3>
                    <div className="space-y-2.5 pt-2">
                      {recapStats.genres.map((g) => (
                        <div key={g.name} className="flex items-center justify-between text-sm font-bold">
                          <span>{g.name}</span>
                          <span className="font-mono-tabular">{g.percent}%</span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}

                {storySlide === 2 && (
                  <motion.div
                    key="slide-2"
                    initial={{ opacity: 0, scale: 0.94, y: 16 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: -12 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                    className="w-full rounded-[32px] bg-[#14151D] border border-white/20 p-7 shadow-2xl space-y-4 text-center"
                  >
                    <div className="flex justify-center">
                      <AppleEmoji unified={recapStats.character.emojiUnified} size={46} />
                    </div>
                    <p className="text-xs font-bold uppercase tracking-widest text-white/55">
                      Karakter Pendengar Kamu
                    </p>
                    <h3 className="font-display text-3xl font-bold text-white">
                      {recapStats.character.title}
                    </h3>
                    <p className="text-sm text-white/75 leading-relaxed">
                      {recapStats.character.subtitle}
                    </p>
                  </motion.div>
                )}

                {storySlide === 3 && (
                  <motion.div
                    key="slide-3"
                    initial={{ opacity: 0, scale: 0.94, y: 16 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96, y: -12 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                    className="w-full rounded-[32px] bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#0B0B0F] border border-white/20 p-7 shadow-2xl space-y-4 text-center"
                  >
                    <p className="text-xs font-bold uppercase tracking-widest text-white/60">
                      Lagu #1 &amp; Jam Favorit
                    </p>
                    {recapStats.topTrackEntry && (
                      <div className="flex justify-center">
                        <CoverArt
                          src={recapStats.topTrackEntry.artwork}
                          alt={recapStats.topTrackEntry.title}
                          sizeHint="md"
                          className="w-36 h-36 shadow-2xl"
                          roundedClass="rounded-3xl"
                        />
                      </div>
                    )}
                    <h3 className="font-display text-2xl font-bold text-white truncate">
                      {recapStats.topTrackEntry?.title || 'Sesi Musik Nocty'}
                    </h3>
                    <p className="text-sm text-white/70">
                      {recapStats.topTrackEntry?.artist || 'Beragam Artis'} · Jam Favorit{' '}
                      <span className="font-mono-tabular font-semibold">
                        {recapStats.peakHourFormatted}
                      </span>
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Bottom Story Controls */}
            <div className="max-w-md w-full mx-auto flex items-center gap-2.5 relative z-20">
              <button
                type="button"
                onClick={() => void exportRecapCardPng('download')}
                className="flex-1 min-h-[46px] rounded-full bg-white/14 hover:bg-white/22 border border-white/20 text-xs font-semibold text-white inline-flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Download PNG</span>
              </button>
              <button
                type="button"
                onClick={() => void exportRecapCardPng('share')}
                className="flex-1 min-h-[46px] rounded-full bg-white text-[#0B0B0D] hover:bg-white/90 text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <Share2 className="w-4 h-4" />
                <span>Bagikan Story</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setStorySlide((s) => (s < 3 ? s + 1 : 0))
                }
                aria-label="Slide berikutnya"
                className="w-11 h-11 rounded-full bg-white/14 hover:bg-white/22 border border-white/20 flex items-center justify-center text-white shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
