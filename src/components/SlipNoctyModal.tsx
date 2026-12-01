import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Download,
  Eraser,
  Loader2,
  PenTool,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Share2,
  Smile,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useSettings } from '../context/SettingsContext';
import { useModalTransition, useRegisterOpenModal } from '../hooks/useModalTransition';
import { getCurrentAppVersionTag } from '../services/updateService';
import { Track } from '../types/music';
import { detectTrackMood, formatDuration } from '../utils/audioUtils';
import { triggerHaptic } from '../utils/haptics';
import { analyzeWeeklyAura } from '../utils/weeklyAuraUtils';
import { encodeCode128B, normalizeCode128Text } from '../utils/code128';
import {
  SLIP_EXPORT_HEIGHT,
  SLIP_EXPORT_WIDTH,
  SLIP_STICKER_OPTIONS,
  ScribbleColor,
  SlipPlacedSticker,
  SlipPoint,
  SlipStickerOption,
  SlipStroke,
  formatSlipDate,
  renderSlipNoctyPng,
} from '../utils/slipCanvasRenderer';
import {
  SLIP_TEMPLATES,
  SLIP_TEMPLATE_LIST,
  SlipTemplateId,
  detectSlipTemplateForTrack,
} from '../utils/slipTemplates';
import { AppleEmoji } from './AppleEmoji';
import { CoverArt } from './CoverArt';

type TrackSourceMode = 'queue' | 'top' | 'manual';

const VIRTUAL_STAGE_W = 540;
const VIRTUAL_STAGE_H = 960;

const SCRIBBLE_COLORS: Array<{ id: ScribbleColor; label: string; swatchClass: string }> = [
  { id: '#D92D20', label: 'Spidol Merah', swatchClass: 'bg-[#D92D20]' },
  { id: '#175CD3', label: 'Spidol Biru', swatchClass: 'bg-[#175CD3]' },
  { id: '#141414', label: 'Spidol Hitam', swatchClass: 'bg-[#141414]' },
];

function generateOrderCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function buildSvgStrokePath(points: SlipPoint[], w: number, h: number): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const x = (points[0].x * w).toFixed(1);
    const y = (points[0].y * h).toFixed(1);
    return `M ${x} ${y} L ${(points[0].x * w + 0.4).toFixed(1)} ${(points[0].y * h + 0.4).toFixed(1)}`;
  }

  let d = `M ${(points[0].x * w).toFixed(1)} ${(points[0].y * h).toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const midX = (((curr.x + next.x) / 2) * w).toFixed(1);
    const midY = (((curr.y + next.y) / 2) * h).toFixed(1);
    d += ` Q ${(curr.x * w).toFixed(1)} ${(curr.y * h).toFixed(1)} ${midX} ${midY}`;
  }
  const last = points[points.length - 1];
  d += ` L ${(last.x * w).toFixed(1)} ${(last.y * h).toFixed(1)}`;
  return d;
}

export const SlipNoctyModal: React.FC = () => {
  const {
    isSlipModalOpen,
    setIsSlipModalOpen,
    currentTrack,
    queueTracks,
    likedTracks,
    localTracks,
    featuredTracks,
    indonesiaTrending,
    viralTracks,
    indieRnbTracks,
    trackRegistry,
    listeningHistory,
    ambientPalette,
    pushToast,
  } = usePlayer();
  const { settings } = useSettings();

  const [templateId, setTemplateId] = useState<SlipTemplateId>('nocturnal-aura');
  const [autoVibeReason, setAutoVibeReason] = useState<string>('Cocok untuk suasana saat ini');
  const [autoMatchedId, setAutoMatchedId] = useState<SlipTemplateId>('nocturnal-aura');

  const [sourceMode, setSourceMode] = useState<TrackSourceMode>('queue');
  const [manualTrackIds, setManualTrackIds] = useState<string[]>([]);
  const [manualSearch, setManualSearch] = useState('');

  const [orderCode, setOrderCode] = useState<string>(() => generateOrderCode());
  const [secretMessage, setSecretMessage] = useState<string>('');

  const [isScribbleActive, setIsScribbleActive] = useState<boolean>(false);
  const [scribbleColor, setScribbleColor] = useState<ScribbleColor>('#D92D20');
  const [strokes, setStrokes] = useState<SlipStroke[]>([]);
  const [activeStroke, setActiveStroke] = useState<SlipStroke | null>(null);

  const [stickers, setStickers] = useState<SlipPlacedSticker[]>([]);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const stageWrapperRef = useRef<HTMLDivElement>(null);
  const [stageScale, setStageScale] = useState<number>(300 / VIRTUAL_STAGE_W);
  const activeStrokeRef = useRef<SlipStroke | null>(null);
  const draggingStickerRef = useRef<{
    id: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const todayDateLabel = useMemo(() => formatSlipDate(new Date()), []);
  const yearLabel = useMemo(() => String(new Date().getFullYear()), []);

  useRegisterOpenModal(isSlipModalOpen);
  const { shouldRender, backdropClass } = useModalTransition(isSlipModalOpen);

  // Measure responsive 9:16 stage width to keep 1:1 fidelity with 1080x1920 PNG export
  useEffect(() => {
    if (!shouldRender) return;
    const el = stageWrapperRef.current;
    if (!el) return;

    const updateScale = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setStageScale(rect.width / VIRTUAL_STAGE_W);
      }
    };

    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, [shouldRender]);

  const weeklyAura = useMemo(() => analyzeWeeklyAura(listeningHistory), [listeningHistory]);
  const nocturnalAuraTitle = weeklyAura.hasEnoughData
    ? weeklyAura.auraTitle
    : 'Soft Hearted Dreamer';
  const nocturnalAuraSubtitle = weeklyAura.hasEnoughData
    ? `${todayDateLabel} · ${weeklyAura.personaLabel}`
    : `${todayDateLabel} · LATE NIGHT LISTENER`;

  const nocturnalAuraColors = useMemo(() => {
    const mood = currentTrack ? detectTrackMood(currentTrack) : { mood: 'chill' as const };
    const isDefaultSlate =
      ambientPalette.primary.hex.toLowerCase() === '#94a3b8';
    if (!isDefaultSlate) {
      return {
        primary: {
          r: ambientPalette.primary.r,
          g: ambientPalette.primary.g,
          b: ambientPalette.primary.b,
        },
        secondary: {
          r: ambientPalette.secondary.r,
          g: ambientPalette.secondary.g,
          b: ambientPalette.secondary.b,
        },
      };
    }
    const moodPairs: Record<
      ReturnType<typeof detectTrackMood>['mood'],
      { primary: { r: number; g: number; b: number }; secondary: { r: number; g: number; b: number } }
    > = {
      upbeat: { primary: { r: 236, g: 72, b: 153 }, secondary: { r: 56, g: 189, b: 248 } },
      chill: { primary: { r: 168, g: 85, b: 247 }, secondary: { r: 244, g: 63, b: 94 } },
      focus: { primary: { r: 45, g: 212, b: 191 }, secondary: { r: 99, g: 102, b: 241 } },
      melancholic: { primary: { r: 139, g: 92, b: 246 }, secondary: { r: 225, g: 29, b: 72 } },
    };
    return moodPairs[mood.mood];
  }, [currentTrack, ambientPalette.primary, ambientPalette.secondary]);

  // Auto-Vibe template match & initial seed when opening modal
  useEffect(() => {
    if (!isSlipModalOpen) return;
    const vibe = detectSlipTemplateForTrack(currentTrack);
    if (settings.slipAutoVibeEnabled) {
      setTemplateId(vibe.templateId);
    }
    setAutoMatchedId(vibe.templateId);
    setAutoVibeReason(
      settings.slipAutoVibeEnabled ? vibe.reason : 'Auto-Vibe nonaktif di Pengaturan'
    );
    setOrderCode((prev) => prev || generateOrderCode());
    setIsScribbleActive(false);
    setSelectedStickerId(null);

    if (manualTrackIds.length === 0) {
      const initialIds: string[] = [];
      if (currentTrack) initialIds.push(currentTrack.id);
      for (const t of queueTracks) {
        if (!initialIds.includes(t.id) && initialIds.length < 6) {
          initialIds.push(t.id);
        }
      }
      if (initialIds.length === 0) {
        for (const t of featuredTracks.slice(0, 4)) {
          initialIds.push(t.id);
        }
      }
      setManualTrackIds(initialIds);
    }
  }, [isSlipModalOpen, currentTrack?.id, settings.slipAutoVibeEnabled]);

  // Escape key closes modal
  useEffect(() => {
    if (!isSlipModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSlipModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSlipModalOpen, setIsSlipModalOpen]);

  // Deduplicated catalog of all available tracks for manual picker
  const allCatalogTracks = useMemo<Track[]>(() => {
    const map = new Map<string, Track>();
    const append = (list: Track[]) => {
      for (const t of list) {
        if (t && !map.has(t.id)) map.set(t.id, t);
      }
    };
    if (currentTrack) append([currentTrack]);
    append(queueTracks);
    append(likedTracks);
    append(localTracks);
    append(featuredTracks);
    append(indonesiaTrending);
    append(viralTracks);
    append(indieRnbTracks);
    append(Object.values(trackRegistry));
    return Array.from(map.values());
  }, [
    currentTrack,
    queueTracks,
    likedTracks,
    localTracks,
    featuredTracks,
    indonesiaTrending,
    viralTracks,
    indieRnbTracks,
    trackRegistry,
  ]);

  // Top tracks built from listening history play count + fallback feeds
  const topHistoryTracks = useMemo<Track[]>(() => {
    const scoreMap = new Map<
      string,
      { count: number; seconds: number; metaTrack: Track | null }
    >();

    for (const entry of listeningHistory) {
      const existing = scoreMap.get(entry.trackId) || {
        count: 0,
        seconds: 0,
        metaTrack: trackRegistry[entry.trackId] || null,
      };
      existing.count += 1;
      existing.seconds += entry.durationListened || 0;
      if (!existing.metaTrack) {
        existing.metaTrack = {
          id: entry.trackId,
          title: entry.title,
          artist: entry.artist,
          duration: Math.max(120, Math.round(entry.durationListened || 185)),
          coverUrl: entry.artwork,
          sourceType: 'online',
          lyrics: [],
          createdAt: entry.timestamp,
        };
      }
      scoreMap.set(entry.trackId, existing);
    }

    const ranked = Array.from(scoreMap.values())
      .sort((a, b) => b.count - a.count || b.seconds - a.seconds)
      .map((item) => item.metaTrack)
      .filter((t): t is Track => Boolean(t));

    const seen = new Set(ranked.map((t) => t.id));
    for (const fallback of [...likedTracks, ...featuredTracks, ...indonesiaTrending]) {
      if (ranked.length >= 6) break;
      if (!seen.has(fallback.id)) {
        seen.add(fallback.id);
        ranked.push(fallback);
      }
    }
    return ranked.slice(0, 6);
  }, [listeningHistory, trackRegistry, likedTracks, featuredTracks, indonesiaTrending]);

  // Queue-based track list (currentTrack first + upcoming tracks)
  const activeQueueReceiptTracks = useMemo<Track[]>(() => {
    const list: Track[] = [];
    const seen = new Set<string>();
    if (currentTrack) {
      list.push(currentTrack);
      seen.add(currentTrack.id);
    }
    for (const t of queueTracks) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        list.push(t);
      }
    }
    if (list.length === 0) {
      return featuredTracks.slice(0, 6);
    }
    return list.slice(0, 6);
  }, [currentTrack, queueTracks, featuredTracks]);

  const manualSelectedTracks = useMemo<Track[]>(() => {
    const lookup = new Map(allCatalogTracks.map((t) => [t.id, t]));
    return manualTrackIds
      .map((id) => lookup.get(id))
      .filter((t): t is Track => Boolean(t))
      .slice(0, 6);
  }, [allCatalogTracks, manualTrackIds]);

  const selectedTemplate = SLIP_TEMPLATES[templateId];

  const receiptTracks = useMemo<Track[]>(() => {
    const pool =
      sourceMode === 'queue'
        ? activeQueueReceiptTracks
        : sourceMode === 'top'
          ? topHistoryTracks
          : manualSelectedTracks;
    return pool.slice(0, selectedTemplate.maxTracks);
  }, [
    sourceMode,
    activeQueueReceiptTracks,
    topHistoryTracks,
    manualSelectedTracks,
    selectedTemplate.maxTracks,
  ]);

  const totalReceiptSeconds = useMemo(
    () => receiptTracks.reduce((acc, t) => acc + Math.max(0, Math.round(t.duration || 0)), 0),
    [receiptTracks]
  );

  const defaultShareUrl = `NOCTY.APP/S/${orderCode}`;
  const rawBarcodePayload = secretMessage.trim() || defaultShareUrl;
  const encodedBarcode = useMemo(() => encodeCode128B(rawBarcodePayload), [rawBarcodePayload]);
  const serialCode = `*NOCTY-${yearLabel}-${orderCode}*`;

  const filteredCatalog = useMemo(() => {
    const q = manualSearch.trim().toLowerCase();
    if (!q) return allCatalogTracks.slice(0, 30);
    return allCatalogTracks
      .filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q)
      )
      .slice(0, 30);
  }, [allCatalogTracks, manualSearch]);

  const toggleManualTrack = (trackId: string) => {
    setManualTrackIds((prev) => {
      if (prev.includes(trackId)) {
        if (prev.length <= 1) {
          pushToast('Pilih minimal 1 lagu untuk Slip Nocty', 'info');
          return prev;
        }
        return prev.filter((id) => id !== trackId);
      }
      if (prev.length >= 6) {
        pushToast('Maksimal 6 lagu dipilih manual', 'info');
        return prev;
      }
      return [...prev, trackId];
    });
  };

  // Normalized pointer coordinate helper
  const getNormalizedPoint = useCallback((clientX: number, clientY: number): SlipPoint | null => {
    const el = stageWrapperRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.min(0.98, Math.max(0.02, (clientX - rect.left) / rect.width)),
      y: Math.min(0.98, Math.max(0.02, (clientY - rect.top) / rect.height)),
    };
  }, []);

  // Scribble drawing pointer handlers
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScribbleActive) {
      setSelectedStickerId(null);
      return;
    }
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const stroke: SlipStroke = {
      id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      color: scribbleColor,
      points: [pt],
      widthNorm: 0.0065,
    };
    activeStrokeRef.current = stroke;
    setActiveStroke(stroke);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingStickerRef.current) {
      const pt = getNormalizedPoint(e.clientX, e.clientY);
      if (!pt) return;
      const { id, offsetX, offsetY } = draggingStickerRef.current;
      const nx = Math.min(0.92, Math.max(0.08, pt.x - offsetX));
      const ny = Math.min(0.94, Math.max(0.06, pt.y - offsetY));
      setStickers((prev) =>
        prev.map((s) => (s.id === id ? { ...s, x: nx, y: ny } : s))
      );
      return;
    }

    if (!isScribbleActive || !activeStrokeRef.current) return;
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;
    const lastPt = activeStrokeRef.current.points[activeStrokeRef.current.points.length - 1];
    const dist = Math.hypot(pt.x - lastPt.x, pt.y - lastPt.y);
    if (dist < 0.003) return;

    const updated: SlipStroke = {
      ...activeStrokeRef.current,
      points: [...activeStrokeRef.current.points, pt],
    };
    activeStrokeRef.current = updated;
    setActiveStroke(updated);
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingStickerRef.current) {
      draggingStickerRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      return;
    }
    if (activeStrokeRef.current) {
      const finalized = activeStrokeRef.current;
      activeStrokeRef.current = null;
      setActiveStroke(null);
      setStrokes((prev) => [...prev, finalized]);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handleStickerPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    sticker: SlipPlacedSticker
  ) => {
    if (isScribbleActive) return;
    e.stopPropagation();
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;
    setSelectedStickerId(sticker.id);
    draggingStickerRef.current = {
      id: sticker.id,
      offsetX: pt.x - sticker.x,
      offsetY: pt.y - sticker.y,
    };
    stageWrapperRef.current?.setPointerCapture(e.pointerId);
  };

  const handleAddSticker = (opt: SlipStickerOption) => {
    const idx = stickers.length;
    const { safeZone } = selectedTemplate;
    // Place neatly inside or around paper corners with gentle scatter
    const baseX = (safeZone.leftPct + safeZone.widthPct * 0.82) / 100;
    const baseY = (safeZone.topPct + safeZone.heightPct * 0.22) / 100;
    const offsetX = ((idx % 3) - 1) * 0.08;
    const offsetY = (Math.floor(idx / 3) % 3) * 0.09;

    const placed: SlipPlacedSticker = {
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      unified: opt.unified,
      label: opt.label,
      fallbackSymbol: opt.fallbackSymbol,
      x: Math.min(0.86, Math.max(0.14, baseX + offsetX)),
      y: Math.min(0.86, Math.max(0.16, baseY + offsetY)),
      rotationDeg: ((idx % 2 === 0 ? -1 : 1) * (5 + (idx % 4) * 4)),
      scale: 1,
    };
    setStickers((prev) => [...prev, placed]);
    setSelectedStickerId(placed.id);
    setIsScribbleActive(false);
  };

  const handleRemoveSticker = (id: string) => {
    setStickers((prev) => prev.filter((s) => s.id !== id));
    if (selectedStickerId === id) setSelectedStickerId(null);
  };

  const featuredSlipTrack = receiptTracks[0] || currentTrack;

  const buildExportImage = async () => {
    return renderSlipNoctyPng({
      templateId,
      tracks: receiptTracks,
      featuredCoverUrl: featuredSlipTrack?.coverUrl,
      versionTag: getCurrentAppVersionTag(),
      orderCode,
      dateLabel: todayDateLabel,
      barcodePayload: rawBarcodePayload,
      serialCode,
      strokes,
      stickers,
      auraTitle: nocturnalAuraTitle,
      auraSubtitle: nocturnalAuraSubtitle,
      auraPrimaryRgb: nocturnalAuraColors.primary,
      auraSecondaryRgb: nocturnalAuraColors.secondary,
    });
  };

  const triggerImmediateBlobDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Revoke immediately after click/macro-task to release RAM promptly
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const handleSaveSlipPng = async () => {
    if (isExporting) return;
    triggerHaptic(12);
    setIsExporting(true);
    try {
      const { blob } = await buildExportImage();
      triggerImmediateBlobDownload(blob, `nocty-slip-${orderCode}.png`);
      pushToast('Slip Nocty 9:16 PNG berhasil diunduh', 'success');
    } catch {
      pushToast('Gagal mengekspor gambar Slip Nocty', 'info');
    } finally {
      setIsExporting(false);
    }
  };

  const handleShareSlipStory = async () => {
    if (isExporting) return;
    triggerHaptic(12);
    setIsExporting(true);
    try {
      const { blob } = await buildExportImage();
      const pngFile = new File([blob], `nocty-slip-${orderCode}.png`, {
        type: 'image/png',
      });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        (!navigator.canShare || navigator.canShare({ files: [pngFile] }))
      ) {
        try {
          await navigator.share({
            files: [pngFile],
            title: `Slip Nocty #${orderCode}`,
            text: 'Struk musik pilihan dari Nocty',
          });
          return;
        } catch (err) {
          if ((err as Error)?.name === 'AbortError') return;
        }
      }

      triggerImmediateBlobDownload(blob, `nocty-slip-${orderCode}.png`);
      pushToast('Gambar 9:16 diunduh otomatis untuk dibagikan', 'info');
    } catch {
      pushToast('Gagal membagikan Slip Nocty', 'info');
    } finally {
      setIsExporting(false);
    }
  };

  if (!shouldRender) return null;

  // Scaled geometry matching export 1080x1920 at exact 0.5x virtual coordinates (540x960)
  const { safeZone } = selectedTemplate;
  const metaSizePx = 13;
  const headerSizePx = 11.5;
  const trackSizePx = 16;
  const artistSizePx = 12;
  const durationSizePx = 13;
  const footerSizePx = 13;
  const serialSizePx = 10;
  const trackRowGapPx = 7.5;
  const barcodeHeightPx = selectedTemplate.barcodeHeightPx;
  const padLeftPx = safeZone.padXPx ?? 10;
  const padRightPx = safeZone.padRightPx ?? safeZone.padXPx ?? 10;
  const padYPx = safeZone.padYPx ?? 4;
  const noColWPx = Math.round(trackSizePx * 1.62);
  const timeColWPx = Math.round(durationSizePx * 3.55);

  const zoneWVirtual = (safeZone.widthPct / 100) * VIRTUAL_STAGE_W;
  const zoneInnerWVirtual = zoneWVirtual - padLeftPx - padRightPx;
  const zoneHVirtual = (safeZone.heightPct / 100) * VIRTUAL_STAGE_H;
  const topHeaderVirtualH = metaSizePx * 1.24 + headerSizePx * 1.24 + 7;
  const bottomReservedVirtualH = 6 + footerSizePx * 1.26 + 7 + barcodeHeightPx + 3 + serialSizePx * 1.15 + 2;
  const availableRowsVirtual = Math.max(
    35,
    zoneHVirtual - padYPx * 2 - topHeaderVirtualH - bottomReservedVirtualH
  );
  const showTwoLineTrack =
    availableRowsVirtual / Math.max(1, receiptTracks.length) >= trackSizePx + artistSizePx + 2;

  const allStrokesToRender = activeStroke ? [...strokes, activeStroke] : strokes;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Slip Nocty — Struk Musik 9:16"
      className={`fixed inset-0 z-[74] bg-[#0B0B0D] flex flex-col overflow-hidden ${backdropClass}`}
    >
      {/* Subtle Ambient Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 inset-x-0 h-[340px] blur-[100px] opacity-30"
        style={{
          background: `
            radial-gradient(ellipse 65% 55% at 22% 20%, rgba(${nocturnalAuraColors.primary.r}, ${nocturnalAuraColors.primary.g}, ${nocturnalAuraColors.primary.b}, 0.85) 0%, transparent 72%),
            radial-gradient(ellipse 55% 50% at 80% 18%, rgba(${nocturnalAuraColors.secondary.r}, ${nocturnalAuraColors.secondary.g}, ${nocturnalAuraColors.secondary.b}, 0.72) 0%, transparent 70%)
          `,
        }}
      />

      {/* Full-Screen Top Navigation Header */}
      <header className="relative z-10 flex items-center justify-between gap-3 px-4 sm:px-6 pt-[max(0.85rem,env(safe-area-inset-top))] pb-3 border-b border-white/[0.08] bg-white/[0.03] backdrop-blur-xl shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setIsSlipModalOpen(false)}
            aria-label="Kembali dari Slip Nocty"
            className="w-10 h-10 rounded-full bg-white/[0.09] hover:bg-white/[0.16] border border-white/[0.16] flex items-center justify-center text-white active:scale-95 transition-transform shrink-0"
          >
            <ChevronLeft className="w-5 h-5" strokeWidth={2.1} />
          </button>

          <div className="min-w-0">
            <h2 className="font-display text-[15px] sm:text-lg font-bold text-white truncate">
              Slip Nocty
            </h2>
            <p className="text-[11px] sm:text-xs text-white/60 truncate">
              Struk musik 9:16 · {autoVibeReason}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] border border-white/[0.12] text-[11px] font-mono-tabular font-semibold text-white/85 shrink-0">
          <Receipt className="w-3.5 h-3.5 text-white/75" strokeWidth={1.9} />
          <span>#{orderCode}</span>
        </span>
      </header>

      {/* Main Full-Screen Workspace: Clear Top Preview + Spacious Scrollable Controls */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[400px_1fr] overflow-hidden max-w-6xl w-full mx-auto">
        {/* PREVIEW STAGE */}
        <div className="shrink-0 flex flex-col items-center justify-center px-4 py-3 lg:p-6 border-b border-white/[0.08] lg:border-b-0 lg:border-r lg:border-white/[0.08] bg-black/25">
          <div
            ref={stageWrapperRef}
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerCancel={handleStagePointerUp}
            className={`on-artwork relative h-[32dvh] sm:h-[36vh] w-auto aspect-[9/16] lg:h-auto lg:max-h-[68vh] lg:w-full lg:max-w-[320px] rounded-2xl overflow-hidden bg-[#18181D] border border-white/[0.14] shadow-[0_22px_54px_rgba(0,0,0,0.68)] select-none ${
              isScribbleActive ? 'cursor-crosshair touch-none' : ''
            }`}
          >
              {/* Exact 540x960 scaled coordinate stage */}
              <div
                style={{
                  width: VIRTUAL_STAGE_W,
                  height: VIRTUAL_STAGE_H,
                  transform: `scale(${stageScale})`,
                  transformOrigin: 'top left',
                }}
                className="relative overflow-hidden"
              >
                {selectedTemplate.kind === 'glass-aura' ? (
                  <div className="absolute inset-0 bg-[#0B0B0D] overflow-hidden pointer-events-none flex flex-col justify-between px-[42px] pt-[46px] pb-[44px]">
                    {/* Mood-Matched Radial Aura Glow */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0"
                      style={{
                        background: `
                          radial-gradient(circle at 24% 22%, rgba(${nocturnalAuraColors.primary.r}, ${nocturnalAuraColors.primary.g}, ${nocturnalAuraColors.primary.b}, 0.62) 0%, rgba(${nocturnalAuraColors.primary.r}, ${nocturnalAuraColors.primary.g}, ${nocturnalAuraColors.primary.b}, 0.2) 45%, transparent 72%),
                          radial-gradient(circle at 80% 72%, rgba(${nocturnalAuraColors.secondary.r}, ${nocturnalAuraColors.secondary.g}, ${nocturnalAuraColors.secondary.b}, 0.52) 0%, rgba(${nocturnalAuraColors.secondary.r}, ${nocturnalAuraColors.secondary.g}, ${nocturnalAuraColors.secondary.b}, 0.16) 46%, transparent 72%)
                        `,
                      }}
                    />

                    {/* Top Eyebrow + Title */}
                    <div className="relative z-10 text-center space-y-1.5">
                      <div className="inline-flex items-center justify-center gap-1.5 text-[11.5px] font-semibold tracking-wider text-white/75">
                        <AppleEmoji unified="2728" size={13} />
                        <span>NOCTURNAL AURA · ORDER #{orderCode}</span>
                      </div>
                      <h3 className="font-display text-[28px] font-extrabold tracking-tight text-white leading-tight truncate">
                        {nocturnalAuraTitle}
                      </h3>
                      <p
                        style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                        className="text-[11px] font-medium tracking-wide text-white/65 uppercase truncate"
                      >
                        {nocturnalAuraSubtitle}
                      </p>
                    </div>

                    {/* Large Rounded Album Cover */}
                    <div className="relative z-10 flex justify-center my-1">
                      <div
                        className="w-[155px] h-[155px] rounded-[18px] overflow-hidden border border-white/30"
                        style={{
                          boxShadow: `0 18px 42px rgba(${nocturnalAuraColors.primary.r}, ${nocturnalAuraColors.primary.g}, ${nocturnalAuraColors.primary.b}, 0.42)`,
                        }}
                      >
                        <CoverArt
                          src={featuredSlipTrack?.coverUrl}
                          alt={featuredSlipTrack?.title || 'Nocturnal Aura Cover'}
                          sizeHint="md"
                          className="w-full h-full"
                          roundedClass="rounded-[18px]"
                        />
                      </div>
                    </div>

                    {/* Middle Glass Card (Tracks + Durations) */}
                    <div className="relative z-10 h-[412px] rounded-[22px] bg-white/[0.08] border border-white/[0.18] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.28),0_16px_38px_rgba(0,0,0,0.45)] px-[23px] py-[18px] flex flex-col justify-between overflow-hidden">
                      <div className="shrink-0">
                        <div
                          style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                          className="flex items-center justify-between text-[11px] font-bold text-white/90 pb-1.5"
                        >
                          <span>NO &nbsp; TRACK / ARTIST</span>
                          <span>DURASI</span>
                        </div>
                        <div className="w-full border-b-2 border-dashed border-white/40" />
                      </div>

                      <div className="flex-1 min-h-0 flex flex-col justify-start gap-2 pt-2 pb-1 divide-y divide-white/[0.10] overflow-hidden">
                        {receiptTracks.length === 0 ? (
                          <p className="text-center text-sm font-semibold text-white/65 my-auto">
                            BELUM ADA LAGU DIPILIH
                          </p>
                        ) : (
                          receiptTracks.map((t, idx) => (
                            <div
                              key={`${t.id}-${idx}`}
                              className="flex items-start gap-2 pt-1.5 first:pt-0 min-w-0"
                            >
                              <span
                                style={{
                                  fontFamily: '"Courier Prime", "JetBrains Mono", monospace',
                                }}
                                className="w-6 text-[15px] font-extrabold text-white tabular-nums shrink-0 leading-none"
                              >
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <div className="flex-1 min-w-0">
                                <p className="font-display text-[15px] font-extrabold text-white uppercase truncate leading-none">
                                  {t.title}
                                </p>
                                <p className="text-[11px] font-semibold text-white/75 truncate mt-[2px] leading-tight">
                                  {t.artist}
                                </p>
                              </div>
                              <span
                                style={{
                                  fontFamily: '"Courier Prime", "JetBrains Mono", monospace',
                                }}
                                className="text-[12px] font-bold text-white/95 tabular-nums text-right shrink-0 leading-tight"
                              >
                                {formatDuration(t.duration || 0)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>

                      <div className="shrink-0">
                        <div className="w-full border-b-2 border-dashed border-white/40 mb-2" />
                        <div
                          style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                          className="flex items-center justify-between text-[12px] font-bold text-white tabular-nums"
                        >
                          <span>TOTAL LAGU: {receiptTracks.length}</span>
                          <span>DURASI: {formatDuration(totalReceiptSeconds)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Bottom Code 128 Barcode inside Dark Liquid Glass Dock */}
                    <div className="relative z-10 space-y-2">
                      <div className="rounded-[20px] bg-white/[0.08] border border-white/[0.18] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.28),0_14px_32px_rgba(0,0,0,0.4)] px-[26px] py-[18px] flex flex-col items-center gap-2.5">
                        <svg
                          viewBox={`0 0 ${encodedBarcode.totalModules} ${barcodeHeightPx}`}
                          preserveAspectRatio="none"
                          style={{ width: '84%', height: barcodeHeightPx }}
                          aria-label={`Barcode Code 128 berisi ${encodedBarcode.normalizedText}`}
                          shapeRendering="crispEdges"
                        >
                          {encodedBarcode.bars.map((bar, idx) => (
                            <rect
                              key={idx}
                              x={bar.x}
                              y={0}
                              width={bar.w}
                              height={barcodeHeightPx}
                              fill="#FFFFFF"
                            />
                          ))}
                        </svg>
                        <p
                          style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                          className="text-[10px] font-bold tracking-wider text-white/90 text-center"
                        >
                          {serialCode}
                        </p>
                      </div>

                      <p className="text-center font-display text-[11.5px] font-semibold text-white/55">
                        Nocty {getCurrentAppVersionTag()} · {todayDateLabel}
                      </p>
                    </div>
                  </div>
                ) : selectedTemplate.kind === 'denim-gingham' ? (
                  <div
                    className="absolute inset-0 overflow-hidden pointer-events-none flex flex-col items-center justify-between px-[24px] pt-[42px] pb-[34px]"
                    style={{
                      background:
                        'linear-gradient(180deg, #294370 0%, #1B3157 50%, #122240 100%)',
                    }}
                  >
                    {/* Stitched Amber Denim Perimeter */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-[18px] rounded-[21px] border-[1.75px] border-dashed border-[#E5B363]/65 pointer-events-none"
                    />

                    {/* Top Denim Patch */}
                    <div
                      style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                      className="relative z-10 px-5 py-1.5 rounded-full bg-[#F9F5EC]/15 border border-[#F9F5EC]/35 text-[10.5px] font-bold tracking-wider text-[#FAF6EE]"
                    >
                      NOCTY EDITION · ORDER #{orderCode}
                    </div>

                    {/* Checkered Gingham Paper Card */}
                    <div
                      style={{
                        transform: 'rotate(-1deg)',
                        backgroundColor: '#FAF6EE',
                        backgroundImage:
                          'linear-gradient(90deg, rgba(59,98,158,0.08) 50%, transparent 50%), linear-gradient(rgba(59,98,158,0.08) 50%, transparent 50%)',
                        backgroundSize: '44px 44px',
                        fontFamily: '"Playfair Display", Georgia, "Times New Roman", serif',
                      }}
                      className="relative z-10 w-[455px] h-[755px] rounded-[17px] shadow-[0_20px_45px_rgba(0,0,0,0.45)] overflow-hidden flex flex-col justify-between text-[#141B29]"
                    >
                      {/* Top Gingham Band */}
                      <div
                        className="h-[26px] w-full shrink-0"
                        style={{
                          backgroundColor: '#EFE9DC',
                          backgroundImage:
                            'linear-gradient(90deg, rgba(43,76,126,0.28) 50%, transparent 50%), linear-gradient(rgba(43,76,126,0.28) 50%, transparent 50%)',
                          backgroundSize: '24px 24px',
                        }}
                      />

                      <div className="flex-1 min-h-0 px-[28px] py-[14px] flex flex-col justify-between">
                        <div>
                          <div
                            style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                            className="flex items-center justify-between text-[11px] font-bold text-[#2B4C7E]"
                          >
                            <span>SLIP EDITORIAL · #{orderCode}</span>
                            <span className="text-[#5B6472]">{todayDateLabel}</span>
                          </div>
                          <h3 className="text-[33px] font-bold italic leading-tight mt-1 text-[#141B29]">
                            Minggu Ini
                          </h3>
                          <p className="text-[13px] text-[#4B5563] truncate">
                            {nocturnalAuraTitle}
                          </p>
                        </div>

                        {/* Rounded Album Cover + Featured Meta */}
                        <div className="flex items-center gap-4">
                          <div className="w-[118px] h-[118px] rounded-[16px] overflow-hidden border border-[#141B29]/15 shadow-md shrink-0 bg-[#1B3157]">
                            <CoverArt
                              src={featuredSlipTrack?.coverUrl}
                              alt={featuredSlipTrack?.title || 'Denim Cover'}
                              sizeHint="md"
                              className="w-full h-full"
                              roundedClass="rounded-[16px]"
                            />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <p
                              style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                              className="text-[10px] font-bold text-[#2B4C7E] tracking-wider"
                            >
                              SEDANG DISOROT
                            </p>
                            <p className="text-[19px] font-bold leading-snug text-[#141B29] truncate">
                              {featuredSlipTrack?.title || 'Pilihan Nocty'}
                            </p>
                            <p className="text-[14px] italic text-[#4B5563] truncate">
                              {featuredSlipTrack?.artist || 'Nocty Listener'}
                            </p>
                            <p
                              style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                              className="text-[11px] font-bold text-[#2B4C7E] pt-1"
                            >
                              {receiptTracks.length} LAGU · {formatDuration(totalReceiptSeconds)}
                            </p>
                          </div>
                        </div>

                        <div className="border-t border-[#2B4C7E]/25" />

                        {/* Track List */}
                        <div className="space-y-2">
                          <div className="flex items-baseline justify-between">
                            <span className="text-[16px] font-bold text-[#141B29]">
                              Daftar Putar Minggu Ini
                            </span>
                            <span
                              style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                              className="text-[10.5px] font-bold text-[#2B4C7E]"
                            >
                              DURASI
                            </span>
                          </div>

                          <div className="divide-y divide-dashed divide-[#141B29]/15 space-y-2">
                            {receiptTracks.length === 0 ? (
                              <p className="text-center text-sm text-[#6B7280] py-6">
                                Belum ada lagu dipilih
                              </p>
                            ) : (
                              receiptTracks.map((t, idx) => (
                                <div
                                  key={`${t.id}-${idx}`}
                                  className="flex items-center gap-2.5 pt-2 first:pt-0 min-w-0"
                                >
                                  <span
                                    style={{
                                      fontFamily: '"Courier Prime", "JetBrains Mono", monospace',
                                    }}
                                    className="w-6 text-[14px] font-bold text-[#2B4C7E] shrink-0"
                                  >
                                    {String(idx + 1).padStart(2, '0')}
                                  </span>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-[17px] font-bold text-[#141B29] truncate leading-tight">
                                      {t.title}
                                    </p>
                                    <p className="text-[12px] italic text-[#4B5563] truncate">
                                      {t.artist}
                                    </p>
                                  </div>
                                  <span
                                    style={{
                                      fontFamily: '"Courier Prime", "JetBrains Mono", monospace',
                                    }}
                                    className="text-[12px] font-bold text-[#141B29] shrink-0 tabular-nums"
                                  >
                                    {formatDuration(t.duration || 0)}
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        {/* Barcode + Version & Date Stamp */}
                        <div className="flex flex-col items-center pt-1">
                          <svg
                            viewBox={`0 0 ${encodedBarcode.totalModules} ${barcodeHeightPx}`}
                            preserveAspectRatio="none"
                            style={{ width: '72%', height: barcodeHeightPx }}
                            aria-label={`Barcode Code 128 berisi ${encodedBarcode.normalizedText}`}
                            shapeRendering="crispEdges"
                          >
                            {encodedBarcode.bars.map((bar, idx) => (
                              <rect
                                key={idx}
                                x={bar.x}
                                y={0}
                                width={bar.w}
                                height={barcodeHeightPx}
                                fill="#141B29"
                              />
                            ))}
                          </svg>
                          <p
                            style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                            className="mt-1 text-[9.5px] font-bold tracking-wider text-[#141B29]"
                          >
                            {serialCode}
                          </p>
                          <p className="mt-1 text-[11px] italic font-semibold text-[#2B4C7E]">
                            NOCTY {getCurrentAppVersionTag()} • {todayDateLabel}
                          </p>
                        </div>
                      </div>

                      {/* Bottom Gingham Band */}
                      <div
                        className="h-[26px] w-full shrink-0"
                        style={{
                          backgroundColor: '#EFE9DC',
                          backgroundImage:
                            'linear-gradient(90deg, rgba(43,76,126,0.28) 50%, transparent 50%), linear-gradient(rgba(43,76,126,0.28) 50%, transparent 50%)',
                          backgroundSize: '24px 24px',
                        }}
                      />
                    </div>

                    <p
                      style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                      className="relative z-10 text-[12px] font-semibold text-[#FAF6EE]/80"
                    >
                      Nocty Editorial • {getCurrentAppVersionTag()} · {todayDateLabel}
                    </p>
                  </div>
                ) : selectedTemplate.kind === 'editorial-vinyl' ? (
                  <div
                    className="absolute inset-0 overflow-hidden pointer-events-none flex flex-col justify-between px-[48px] pt-[40px] pb-[36px]"
                    style={{
                      background: 'linear-gradient(155deg, #1A1715 0%, #12100E 55%, #0C0B0A 100%)',
                    }}
                  >
                    <div
                      aria-hidden="true"
                      className="absolute inset-0"
                      style={{
                        background: `radial-gradient(circle at 35% 25%, rgba(${nocturnalAuraColors.primary.r}, ${nocturnalAuraColors.primary.g}, ${nocturnalAuraColors.primary.b}, 0.28) 0%, transparent 65%)`,
                      }}
                    />

                    <p
                      style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                      className="relative z-10 text-center text-[11px] font-bold tracking-wider text-[#F7F3EA]/72"
                    >
                      NOCTY ARCHIVE · SIDE A · #{orderCode}
                    </p>

                    {/* Polaroid + Peeking Translucent Vinyl Disc */}
                    <div className="relative z-10 h-[358px] flex items-center justify-start pl-3">
                      {/* Peeking Vinyl */}
                      <div
                        className="absolute right-[18px] top-[34px] w-[212px] h-[212px] rounded-full border border-white/25 flex items-center justify-center shadow-[0_20px_42px_rgba(0,0,0,0.55)]"
                        style={{
                          background:
                            'repeating-radial-gradient(circle, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 1px, rgba(24,24,28,0.88) 2px, rgba(24,24,28,0.88) 7px)',
                        }}
                      >
                        <div
                          className="w-[66px] h-[66px] rounded-full flex items-center justify-center"
                          style={{
                            backgroundColor: `rgba(${nocturnalAuraColors.primary.r}, ${nocturnalAuraColors.primary.g}, ${nocturnalAuraColors.primary.b}, 0.85)`,
                          }}
                        >
                          <span className="w-[14px] h-[14px] rounded-full bg-[#141210]" />
                        </div>
                      </div>

                      {/* Tilted Polaroid */}
                      <div
                        style={{
                          transform: 'rotate(-1.6deg)',
                          fontFamily: '"Playfair Display", Georgia, serif',
                        }}
                        className="relative z-10 w-[295px] h-[348px] rounded-[9px] bg-[#F7F3EA] p-[17px] shadow-[0_22px_46px_rgba(0,0,0,0.58)] flex flex-col justify-between text-[#181614]"
                      >
                        <div className="w-full aspect-square rounded-[5px] overflow-hidden border border-[#141210]/15 bg-[#262320]">
                          <CoverArt
                            src={featuredSlipTrack?.coverUrl}
                            alt={featuredSlipTrack?.title || 'Polaroid Cover'}
                            sizeHint="md"
                            className="w-full h-full"
                            roundedClass="rounded-[5px]"
                          />
                        </div>
                        <div className="pt-2">
                          <p className="text-[17px] font-bold italic truncate leading-tight">
                            {featuredSlipTrack?.title || 'Vinyl Session'}
                          </p>
                          <p className="text-[11px] text-[#5A534B] truncate mt-0.5">
                            {featuredSlipTrack?.artist || 'Nocty'} · &ldquo;{nocturnalAuraTitle}&rdquo;
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Tracklist Sheet + Code 128 Barcode */}
                    <div className="relative z-10 h-[428px] rounded-[16px] bg-[#F7F3EA]/[0.06] border border-[#F7F3EA]/[0.18] px-[23px] py-[17px] flex flex-col justify-between">
                      <div>
                        <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-[#F7F3EA]/20">
                          <span
                            style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                            className="text-[18px] font-bold italic text-[#F7F3EA]"
                          >
                            Catatan Suasana Hati
                          </span>
                          <span
                            style={{
                              fontFamily: '"Courier Prime", "JetBrains Mono", monospace',
                              color: `rgb(${nocturnalAuraColors.primary.r}, ${nocturnalAuraColors.primary.g}, ${nocturnalAuraColors.primary.b})`,
                            }}
                            className="text-[10.5px] font-bold shrink-0"
                          >
                            {receiptTracks.length} LAGU · {formatDuration(totalReceiptSeconds)}
                          </span>
                        </div>

                        <div className="divide-y divide-dashed divide-[#F7F3EA]/12 pt-2 space-y-2">
                          {receiptTracks.length === 0 ? (
                            <p className="text-center text-xs text-[#F7F3EA]/65 py-8">
                              Belum ada lagu dipilih
                            </p>
                          ) : (
                            receiptTracks.map((t, idx) => (
                              <div
                                key={`${t.id}-${idx}`}
                                className="flex items-center gap-2.5 pt-2 first:pt-0 min-w-0"
                              >
                                <span
                                  style={{
                                    fontFamily: '"Courier Prime", "JetBrains Mono", monospace',
                                    color: `rgb(${nocturnalAuraColors.primary.r}, ${nocturnalAuraColors.primary.g}, ${nocturnalAuraColors.primary.b})`,
                                  }}
                                  className="w-6 text-[13px] font-bold shrink-0"
                                >
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <div className="flex-1 min-w-0">
                                  <p
                                    style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                                    className="text-[16px] font-bold text-[#F7F3EA] truncate leading-tight"
                                  >
                                    {t.title}
                                  </p>
                                  <p
                                    style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                                    className="text-[11.5px] italic text-[#F7F3EA]/65 truncate"
                                  >
                                    {t.artist}
                                  </p>
                                </div>
                                <span
                                  style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                                  className="text-[11.5px] font-bold text-[#F7F3EA]/90 tabular-nums shrink-0"
                                >
                                  {formatDuration(t.duration || 0)}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col items-center pt-1">
                        <svg
                          viewBox={`0 0 ${encodedBarcode.totalModules} ${barcodeHeightPx}`}
                          preserveAspectRatio="none"
                          style={{ width: '78%', height: barcodeHeightPx }}
                          aria-label={`Barcode Code 128 berisi ${encodedBarcode.normalizedText}`}
                          shapeRendering="crispEdges"
                        >
                          {encodedBarcode.bars.map((bar, idx) => (
                            <rect
                              key={idx}
                              x={bar.x}
                              y={0}
                              width={bar.w}
                              height={barcodeHeightPx}
                              fill="#F7F3EA"
                            />
                          ))}
                        </svg>
                        <p
                          style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                          className="mt-1 text-[9.5px] font-bold tracking-wider text-[#F7F3EA]/85"
                        >
                          {serialCode}
                        </p>
                      </div>
                    </div>

                    <p
                      style={{ fontFamily: '"Playfair Display", Georgia, serif' }}
                      className="relative z-10 text-center text-[11px] font-semibold text-[#F7F3EA]/55"
                    >
                      Nocty Vinyl Press · {getCurrentAppVersionTag()} · {todayDateLabel}
                    </p>
                  </div>
                ) : selectedTemplate.kind === 'minimalist-glass' ? (
                  <div className="absolute inset-0 bg-[#0D1017] overflow-hidden pointer-events-none flex flex-col justify-between px-[41px] pt-[64px] pb-[42px]">
                    <div
                      aria-hidden="true"
                      className="absolute inset-0"
                      style={{
                        background: `
                          radial-gradient(circle at 18% 16%, rgba(${nocturnalAuraColors.primary.r}, ${nocturnalAuraColors.primary.g}, ${nocturnalAuraColors.primary.b}, 0.52) 0%, transparent 62%),
                          radial-gradient(circle at 84% 82%, rgba(${nocturnalAuraColors.secondary.r}, ${nocturnalAuraColors.secondary.g}, ${nocturnalAuraColors.secondary.b}, 0.44) 0%, transparent 62%)
                        `,
                      }}
                    />

                    {/* Central Minimalist iOS 26 Glass Card */}
                    <div className="relative z-10 h-[806px] rounded-[26px] bg-white/[0.11] border border-white/[0.28] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.48),0_24px_54px_rgba(0,0,0,0.45)] p-[26px] flex flex-col justify-between">
                      <div className="space-y-4">
                        <div
                          style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                          className="flex items-center justify-between text-[11px] font-bold text-white/78"
                        >
                          <span>NOCTY GLASS · #{orderCode}</span>
                          <span className="text-white/60">{todayDateLabel}</span>
                        </div>

                        <div className="flex items-center gap-4">
                          <div className="w-[108px] h-[108px] rounded-[16px] overflow-hidden border border-white/30 shadow-md shrink-0 bg-[#181C26]">
                            <CoverArt
                              src={featuredSlipTrack?.coverUrl}
                              alt={featuredSlipTrack?.title || 'Minimalist Glass Cover'}
                              sizeHint="md"
                              className="w-full h-full"
                              roundedClass="rounded-[16px]"
                            />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-[10px] font-bold tracking-wider text-white/60">
                              NOW ROTATING
                            </p>
                            <p className="font-display text-[20px] font-extrabold text-white truncate leading-tight">
                              {featuredSlipTrack?.title || 'Nocty Mix'}
                            </p>
                            <p className="text-[14px] font-medium text-white/72 truncate">
                              {featuredSlipTrack?.artist || 'Nocty Listener'}
                            </p>
                            <p
                              style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                              className="text-[10.5px] font-semibold text-white/55 pt-0.5"
                            >
                              {receiptTracks.length} TRACKS · {formatDuration(totalReceiptSeconds)}
                            </p>
                          </div>
                        </div>

                        <div className="border-t border-white/[0.16]" />
                      </div>

                      <div className="flex-1 min-h-0 flex flex-col justify-start gap-3.5 py-4 divide-y divide-white/[0.08] overflow-hidden">
                        {receiptTracks.length === 0 ? (
                          <p className="text-center text-sm text-white/65 my-auto">
                            Belum ada lagu dipilih
                          </p>
                        ) : (
                          receiptTracks.map((t, idx) => (
                            <div
                              key={`${t.id}-${idx}`}
                              className="flex items-center gap-2.5 pt-2.5 first:pt-0 min-w-0"
                            >
                              <span
                                style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                                className="w-6 text-[13px] font-bold text-white/55 shrink-0"
                              >
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <div className="flex-1 min-w-0">
                                <p className="font-display text-[17px] font-bold text-white truncate leading-tight">
                                  {t.title}
                                </p>
                                <p className="text-[12px] font-medium text-white/66 truncate mt-0.5">
                                  {t.artist}
                                </p>
                              </div>
                              <span
                                style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                                className="text-[12px] font-bold text-white/88 tabular-nums shrink-0"
                              >
                                {formatDuration(t.duration || 0)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Bottom Barcode Pill */}
                      <div className="rounded-[17px] bg-white/[0.08] border border-white/[0.20] px-5 py-4 flex flex-col items-center gap-2">
                        <svg
                          viewBox={`0 0 ${encodedBarcode.totalModules} ${barcodeHeightPx}`}
                          preserveAspectRatio="none"
                          style={{ width: '80%', height: barcodeHeightPx }}
                          aria-label={`Barcode Code 128 berisi ${encodedBarcode.normalizedText}`}
                          shapeRendering="crispEdges"
                        >
                          {encodedBarcode.bars.map((bar, idx) => (
                            <rect
                              key={idx}
                              x={bar.x}
                              y={0}
                              width={bar.w}
                              height={barcodeHeightPx}
                              fill="#FFFFFF"
                            />
                          ))}
                        </svg>
                        <p
                          style={{ fontFamily: '"Courier Prime", "JetBrains Mono", monospace' }}
                          className="text-[10px] font-bold tracking-wider text-white/85 text-center"
                        >
                          {serialCode}
                        </p>
                      </div>
                    </div>

                    <p className="relative z-10 text-center font-display text-[11.5px] font-semibold text-white/55">
                      Nocty Glass {getCurrentAppVersionTag()} · {todayDateLabel}
                    </p>
                  </div>
                ) : (
                  <>
                    {/* WebP Template Graphic (Slip Struk Mingguan) */}
                    <img
                      src={selectedTemplate.imageUrl}
                      alt={selectedTemplate.name}
                      draggable={false}
                      className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                    />

                    {/* Calibrated Receipt Safe-Zone Overlay */}
                    <div
                      style={{
                        top: `${safeZone.topPct}%`,
                        left: `${safeZone.leftPct}%`,
                        width: `${safeZone.widthPct}%`,
                        height: `${safeZone.heightPct}%`,
                        transform: `rotate(${safeZone.rotateDeg}deg)`,
                        paddingLeft: padLeftPx,
                        paddingRight: padRightPx,
                        paddingTop: padYPx,
                        paddingBottom: padYPx,
                        fontFamily: '"Courier Prime", "JetBrains Mono", monospace',
                        color: '#111111',
                        textShadow: '0 0 0.65px rgba(17, 17, 17, 0.32)',
                      }}
                      className="absolute flex flex-col justify-between overflow-hidden pointer-events-none"
                    >
                      {/* Top Group: ORDER # & Daftar Lagu */}
                      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                        <div className="shrink-0">
                          <div
                            style={{ fontSize: metaSizePx, lineHeight: 1.24 }}
                            className="flex items-center justify-between font-extrabold tracking-tight"
                          >
                            <span>ORDER #{orderCode}</span>
                            <span>{todayDateLabel}</span>
                          </div>

                          <div
                            style={{ fontSize: headerSizePx, lineHeight: 1.24 }}
                            className="mt-[1px] flex items-center font-extrabold"
                          >
                            <span style={{ width: noColWPx }} className="shrink-0">
                              NO
                            </span>
                            <span className="flex-1 min-w-0 truncate">TRACK / ARTIST</span>
                            <span style={{ width: timeColWPx }} className="text-right shrink-0">
                              TIME
                            </span>
                          </div>

                          <div className="my-1 w-full border-b-2 border-dashed border-[#1A1A1A]/70" />
                        </div>

                        {/* Dense Thermal Receipt Track List */}
                        <div
                          style={{ gap: `${trackRowGapPx}px` }}
                          className="flex-1 min-h-0 flex flex-col justify-start overflow-hidden pt-0.5"
                        >
                          {receiptTracks.length === 0 ? (
                            <p
                              style={{ fontSize: trackSizePx }}
                              className="text-center font-semibold opacity-75 my-auto"
                            >
                              BELUM ADA LAGU DIPILIH
                            </p>
                          ) : (
                            receiptTracks.map((t, idx) => (
                              <div
                                key={`${t.id}-${idx}`}
                                className="flex items-start gap-0 min-w-0"
                              >
                                <span
                                  style={{ fontSize: trackSizePx, width: noColWPx, lineHeight: 1.05 }}
                                  className="font-extrabold shrink-0 tabular-nums"
                                >
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <div className="flex-1 min-w-0 pr-1">
                                  {showTwoLineTrack ? (
                                    <>
                                      <p
                                        style={{
                                          fontSize: trackSizePx,
                                          lineHeight: 1.05,
                                          fontWeight: 800,
                                          color: '#111111',
                                        }}
                                        className="truncate uppercase"
                                      >
                                        {t.title}
                                      </p>
                                      <p
                                        style={{
                                          fontSize: artistSizePx,
                                          lineHeight: 1.1,
                                          fontWeight: 600,
                                          color: '#333333',
                                          marginTop: '1px',
                                          textShadow: '0 0 0.45px rgba(17, 17, 17, 0.2)',
                                        }}
                                        className="truncate"
                                      >
                                        {t.artist}
                                      </p>
                                    </>
                                  ) : (
                                    <p
                                      style={{
                                        fontSize: trackSizePx,
                                        lineHeight: 1.1,
                                        fontWeight: 800,
                                        color: '#111111',
                                      }}
                                      className="truncate uppercase"
                                    >
                                      {t.title} - {t.artist}
                                    </p>
                                  )}
                                </div>
                                <span
                                  style={{
                                    fontSize: durationSizePx,
                                    width: timeColWPx,
                                    lineHeight: 1.1,
                                  }}
                                  className="text-right font-extrabold shrink-0 tabular-nums"
                                >
                                  {formatDuration(t.duration || 0)}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Bottom Locked Group: TOTAL + Full-Width Dashed Line + Tall Code 128 Barcode */}
                      <div className="shrink-0 pt-0.5">
                        <div className="mb-1 w-full border-b-2 border-dashed border-[#1A1A1A]/70" />
                        <div
                          style={{ fontSize: footerSizePx, lineHeight: 1.24 }}
                          className="flex items-center justify-between font-extrabold tabular-nums mb-1"
                        >
                          <span>ITEM COUNT: {receiptTracks.length}</span>
                          <span>TOTAL: {formatDuration(totalReceiptSeconds)}</span>
                        </div>

                        {/* Real 1D Code 128 SVG Barcode (85% paper width) */}
                        <div className="flex flex-col items-center">
                          <svg
                            viewBox={`0 0 ${encodedBarcode.totalModules} ${barcodeHeightPx}`}
                            preserveAspectRatio="none"
                            style={{
                              width: Math.round(zoneInnerWVirtual * 0.85),
                              height: barcodeHeightPx,
                            }}
                            aria-label={`Barcode Code 128 berisi ${encodedBarcode.normalizedText}`}
                            shapeRendering="crispEdges"
                          >
                            {encodedBarcode.bars.map((bar, idx) => (
                              <rect
                                key={idx}
                                x={bar.x}
                                y={0}
                                width={bar.w}
                                height={barcodeHeightPx}
                                fill="#111111"
                              />
                            ))}
                          </svg>
                          <p
                            style={{ fontSize: serialSizePx, lineHeight: 1.15 }}
                            className="mt-0.5 font-extrabold tracking-wider text-center text-[#111111]"
                          >
                            {serialCode}
                          </p>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* Scribble Ink SVG Layer */}
                <svg
                  viewBox={`0 0 ${VIRTUAL_STAGE_W} ${VIRTUAL_STAGE_H}`}
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  {allStrokesToRender.map((stroke) => (
                    <path
                      key={stroke.id}
                      d={buildSvgStrokePath(stroke.points, VIRTUAL_STAGE_W, VIRTUAL_STAGE_H)}
                      fill="none"
                      stroke={stroke.color}
                      strokeWidth={Math.max(2, stroke.widthNorm * VIRTUAL_STAGE_W)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeOpacity={0.9}
                    />
                  ))}
                </svg>

                {/* Placed Interactive Mini Stickers */}
                {stickers.map((sticker) => {
                  const isSelected = selectedStickerId === sticker.id;
                  return (
                    <div
                      key={sticker.id}
                      onPointerDown={(e) => handleStickerPointerDown(e, sticker)}
                      style={{
                        left: `${sticker.x * 100}%`,
                        top: `${sticker.y * 100}%`,
                        transform: `translate(-50%, -50%) rotate(${sticker.rotationDeg}deg) scale(${sticker.scale})`,
                      }}
                      className={`group absolute touch-none ${
                        isScribbleActive ? 'pointer-events-none' : 'cursor-grab active:cursor-grabbing'
                      }`}
                    >
                      <div
                        className={`relative w-[46px] h-[46px] rounded-full bg-white shadow-[0_3px_10px_rgba(0,0,0,0.3)] flex items-center justify-center ${
                          isSelected ? 'ring-2 ring-amber-400' : ''
                        }`}
                      >
                        <AppleEmoji unified={sticker.unified} size={36} alt={sticker.label} />
                        {!isScribbleActive && (
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveSticker(sticker.id);
                            }}
                            aria-label={`Hapus stiker ${sticker.label}`}
                            className={`absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[#0B0B0D] text-white border border-white/25 flex items-center justify-center transition-opacity ${
                              isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                            }`}
                          >
                            <X className="w-3 h-3" strokeWidth={2.5} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Scribble mode subtle helper badge inside stage edge */}
              {isScribbleActive && (
                <div className="pointer-events-none absolute top-2 left-2 right-2 px-2 py-1 rounded-lg bg-black/75 text-white text-[10px] font-medium text-center">
                  Spidol Aktif — coret di atas struk
                </div>
              )}
            </div>
          </div>

          {/* SCROLLABLE CONTROLS PANEL */}
          <div className="nocty-scroll-container flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
            {/* 0. 5 Gaya Kertas & Template (Horizontal snap-x scroll on mobile) */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-white">
                  Gaya Kertas &amp; Template ({selectedTemplate.maxTracks} lagu maks.)
                </h3>
                {templateId === autoMatchedId && settings.slipAutoVibeEnabled && (
                  <span className="text-[11px] font-semibold text-emerald-300">
                    Rekomendasi Vibe
                  </span>
                )}
              </div>

              <div className="flex sm:grid sm:grid-cols-2 xl:grid-cols-3 gap-2 overflow-x-auto snap-x snap-mandatory scroll-px-4 touch-pan-x no-scrollbar pb-0.5">
                {SLIP_TEMPLATE_LIST.map((tpl) => {
                  const active = tpl.id === templateId;
                  const isRecommended = tpl.id === autoMatchedId && settings.slipAutoVibeEnabled;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setTemplateId(tpl.id);
                      }}
                      className={`on-artwork group relative rounded-2xl p-2.5 border text-left transition-transform active:scale-[0.97] flex items-center gap-2.5 min-w-[172px] sm:min-w-0 shrink-0 snap-start ${
                        active
                          ? 'border-white ring-1 ring-white/50 bg-white/[0.12]'
                          : 'border-white/[0.10] bg-white/[0.04] hover:border-white/25'
                      }`}
                    >
                      {/* Mini Thumbnail */}
                      <div className="relative w-9 h-12 rounded-lg overflow-hidden shrink-0 border border-white/15 bg-[#0B0B0D]">
                        {tpl.kind === 'glass-aura' ? (
                          <div
                            className="w-full h-full flex flex-col items-center justify-center p-1 gap-1"
                            style={{
                              background: `radial-gradient(circle at 30% 25%, rgba(${nocturnalAuraColors.primary.r}, ${nocturnalAuraColors.primary.g}, ${nocturnalAuraColors.primary.b}, 0.78) 0%, transparent 65%), #0B0B0D`,
                            }}
                          >
                            <span className="w-4 h-4 rounded bg-white/80" />
                            <span className="w-full h-2 rounded-sm bg-white/20" />
                          </div>
                        ) : tpl.kind === 'denim-gingham' ? (
                          <div className="w-full h-full bg-[#1B3157] p-1 flex items-center justify-center">
                            <div className="w-full h-full rounded-sm bg-[#FAF6EE] flex flex-col justify-between p-1">
                              <span className="h-1.5 w-3/4 rounded-full bg-[#2B4C7E]/70" />
                              <span className="h-2.5 w-2.5 rounded-sm bg-[#1B3157]/80" />
                              <span className="h-1 w-full rounded-full bg-[#141B29]/45" />
                            </div>
                          </div>
                        ) : tpl.kind === 'editorial-vinyl' ? (
                          <div className="w-full h-full bg-[#161311] p-1 flex flex-col items-center justify-between relative">
                            <span className="absolute right-0.5 top-2 w-4 h-4 rounded-full bg-white/25 border border-white/40" />
                            <span className="relative z-10 w-5 h-6 rounded-[2px] bg-[#F7F3EA] p-0.5 flex flex-col">
                              <span className="w-full h-3.5 bg-[#2A2420] rounded-[1px]" />
                            </span>
                            <span className="w-full h-2 rounded-sm bg-white/15" />
                          </div>
                        ) : tpl.kind === 'minimalist-glass' ? (
                          <div
                            className="w-full h-full p-1 flex items-center justify-center"
                            style={{
                              background: `radial-gradient(circle at 25% 20%, rgba(${nocturnalAuraColors.primary.r}, ${nocturnalAuraColors.primary.g}, ${nocturnalAuraColors.primary.b}, 0.55) 0%, transparent 65%), #0D1017`,
                            }}
                          >
                            <div className="w-full h-full rounded-md bg-white/15 border border-white/35 p-1 flex flex-col justify-between">
                              <span className="w-2.5 h-2.5 rounded bg-white/75" />
                              <span className="w-full h-1 rounded-full bg-white/35" />
                              <span className="w-2/3 h-1 rounded-full bg-white/25" />
                            </div>
                          </div>
                        ) : (
                          <img
                            src={tpl.imageUrl}
                            alt={tpl.name}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <p className="text-xs font-bold text-white truncate leading-tight">
                            {tpl.name}
                          </p>
                          {isRecommended && (
                            <span className="px-1 py-0.5 rounded bg-emerald-500/20 text-[8px] font-semibold text-emerald-300 shrink-0">
                              Auto
                            </span>
                          )}
                        </div>
                        <p className="text-[10.5px] text-white/55 truncate mt-0.5">
                          {tpl.subtitle}
                        </p>
                      </div>

                      {active && (
                        <span className="w-4 h-4 rounded-full bg-white text-[#0B0B0D] flex items-center justify-center shrink-0">
                          <Check className="w-2.5 h-2.5" strokeWidth={2.6} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="border-t border-white/[0.08]" />

            {/* 1. Sumber Lagu Segmented Control */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">Sumber Daftar Lagu</h3>
                  <span className="font-mono-tabular text-xs text-white/55">
                    Menampilkan {receiptTracks.length}/{selectedTemplate.maxTracks} lagu
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-white/[0.06] border border-white/[0.08]">
                  {(
                    [
                      { id: 'queue', label: 'Antrean Aktif' },
                      { id: 'top', label: 'Top Tracks' },
                      { id: 'manual', label: 'Pilih Manual' },
                    ] as const
                  ).map((tab) => {
                    const active = sourceMode === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSourceMode(tab.id)}
                        className={`min-h-[40px] px-2.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-white text-[#0B0B0D] shadow-sm font-semibold'
                            : 'text-white/70 hover:text-white hover:bg-white/[0.06]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {sourceMode === 'manual' ? (
                  <div className="space-y-2 pt-1">
                    <div className="relative">
                      <Search
                        className="w-3.5 h-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        strokeWidth={1.9}
                      />
                      <input
                        type="text"
                        value={manualSearch}
                        onChange={(e) => setManualSearch(e.target.value)}
                        placeholder="Filter lagu dari antrean, disukai, atau lokal..."
                        className="w-full h-10 pl-9 pr-3 rounded-xl bg-white/[0.06] border border-white/[0.10] text-xs text-white placeholder-white/40 focus:outline-none focus:border-white/30"
                      />
                    </div>

                    <div className="max-h-44 overflow-y-auto rounded-xl bg-black/35 border border-white/[0.08] p-1.5 space-y-1">
                      {filteredCatalog.map((track) => {
                        const checked = manualTrackIds.includes(track.id);
                        const orderIndex = manualTrackIds.indexOf(track.id);
                        return (
                          <button
                            key={track.id}
                            type="button"
                            onClick={() => toggleManualTrack(track.id)}
                            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
                              checked
                                ? 'bg-white/14 text-white'
                                : 'text-white/75 hover:bg-white/[0.06]'
                            }`}
                          >
                            <span
                              className={`w-5 h-5 rounded-md flex items-center justify-center text-[11px] font-bold shrink-0 ${
                                checked
                                  ? 'bg-white text-[#0B0B0D]'
                                  : 'border border-white/25 text-transparent'
                              }`}
                            >
                              {checked ? orderIndex + 1 : <Plus className="w-3 h-3" />}
                            </span>
                            <CoverArt
                              src={track.coverUrl}
                              alt={track.title}
                              sizeHint="sm"
                              className="w-8 h-8 shrink-0"
                              roundedClass="rounded-md"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium truncate">{track.title}</p>
                              <p className="text-[11px] text-white/55 truncate">{track.artist}</p>
                            </div>
                            <span className="font-mono-tabular text-[11px] text-white/45 shrink-0">
                              {formatDuration(track.duration)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-white/55">
                    {sourceMode === 'queue'
                      ? 'Mengambil lagu yang sedang diputar beserta antrean berikutnya secara otomatis.'
                      : 'Mengambil daftar lagu yang paling sering kamu putar di Nocty.'}
                  </p>
                )}
              </section>

              <div className="border-t border-white/[0.08]" />

              {/* 2. Pesan Rahasia Barcode (1D Code 128) & Nomor Order */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="slip-secret-barcode"
                    className="text-sm font-semibold text-white"
                  >
                    Pesan Rahasia Barcode (Code 128)
                  </label>
                  <button
                    type="button"
                    onClick={() => setOrderCode(generateOrderCode())}
                    className="inline-flex items-center gap-1 text-xs text-white/70 hover:text-white transition-colors whitespace-nowrap"
                  >
                    <RefreshCw className="w-3 h-3" strokeWidth={2} />
                    <span>Acak Order #{orderCode}</span>
                  </button>
                </div>

                <input
                  id="slip-secret-barcode"
                  type="text"
                  maxLength={44}
                  value={secretMessage}
                  onChange={(e) => setSecretMessage(e.target.value)}
                  placeholder={`Default: ${defaultShareUrl} — atau tulis pesan rahasia...`}
                  className="w-full h-11 px-3.5 rounded-xl bg-white/[0.06] border border-white/[0.10] text-sm text-white placeholder-white/40 focus:outline-none focus:border-white/30"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/55">
                  <span>
                    Terbaca saat di-scan:{' '}
                    <strong className="font-mono-tabular text-white/85">
                      {normalizeCode128Text(rawBarcodePayload)}
                    </strong>
                  </span>
                  <span className="font-mono-tabular">{secretMessage.length}/44</span>
                </div>
              </section>

              <div className="border-t border-white/[0.08]" />

              {/* 3. Spidol Coretan (Scribble Mode) & Stiker Mini */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-white">Coretan Spidol &amp; Stiker</h3>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                      disabled={strokes.length === 0}
                      aria-label="Undo coretan terakhir"
                      className="min-h-[36px] px-2.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] disabled:opacity-35 text-xs text-white/85 inline-flex items-center gap-1 transition-colors"
                    >
                      <Undo2 className="w-3.5 h-3.5" strokeWidth={1.9} />
                      <span>Undo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStrokes([])}
                      disabled={strokes.length === 0}
                      aria-label="Hapus semua coretan"
                      className="min-h-[36px] px-2.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] disabled:opacity-35 text-xs text-white/85 inline-flex items-center gap-1 transition-colors"
                    >
                      <Eraser className="w-3.5 h-3.5" strokeWidth={1.9} />
                      <span>Bersihkan</span>
                    </button>
                  </div>
                </div>

                {/* Scribble Toggle + 3 Color Pickers */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsScribbleActive((prev) => !prev)}
                    aria-pressed={isScribbleActive}
                    className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border transition-colors whitespace-nowrap ${
                      isScribbleActive
                        ? 'bg-white text-[#0B0B0D] border-white'
                        : 'bg-white/[0.07] hover:bg-white/[0.12] text-white border-white/[0.10]'
                    }`}
                  >
                    <PenTool className="w-3.5 h-3.5" strokeWidth={2} />
                    <span>{isScribbleActive ? 'Spidol Aktif (Selesai)' : 'Aktifkan Spidol'}</span>
                  </button>

                  <div className="flex items-center gap-2 px-2 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.08]">
                    {SCRIBBLE_COLORS.map((c) => {
                      const active = scribbleColor === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setScribbleColor(c.id);
                            setIsScribbleActive(true);
                          }}
                          aria-label={c.label}
                          title={c.label}
                          className={`w-7 h-7 rounded-full ${c.swatchClass} border-2 transition-transform ${
                            active
                              ? 'border-white scale-110 ring-2 ring-white/40'
                              : 'border-white/30 hover:scale-105'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Mini Stickers Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-white/60">
                    <span className="inline-flex items-center gap-1.5">
                      <Smile className="w-3.5 h-3.5" strokeWidth={1.85} />
                      <span>Tambah Stiker Mini (geser di struk untuk pindah posisi)</span>
                    </span>
                    {stickers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setStickers([])}
                        className="inline-flex items-center gap-1 text-white/65 hover:text-white transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Hapus Stiker</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                    {SLIP_STICKER_OPTIONS.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => handleAddSticker(opt)}
                        title={`Tambah stiker ${opt.label}`}
                        aria-label={`Tambah stiker ${opt.label}`}
                        className="min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.08] flex items-center justify-center transition-transform active:scale-95"
                      >
                        <AppleEmoji unified={opt.unified} size={22} alt={opt.label} />
                      </button>
                    ))}
                  </div>
                </div>
              </section>

          </div>
        </div>

        {/* STICKY BOTTOM THUMB-ZONE BAR (Vibe Auto-Match, Coretan Spidol, Bagikan, Download PNG) */}
        <footer className="relative z-20 shrink-0 px-4 sm:px-6 pt-2.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] border-t border-white/[0.10] bg-[#101014]/95 backdrop-blur-xl">
          <div className="max-w-6xl mx-auto space-y-2">
            {/* Quick Thumb Row: Vibe Auto-Match + Coretan Spidol */}
            <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(12);
                  const vibe = detectSlipTemplateForTrack(currentTrack);
                  setTemplateId(vibe.templateId);
                  setAutoMatchedId(vibe.templateId);
                  setAutoVibeReason(vibe.reason);
                  pushToast(
                    `Vibe Auto-Match: ${SLIP_TEMPLATES[vibe.templateId].name}`,
                    'success'
                  );
                }}
                className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition-transform active:scale-[0.96] whitespace-nowrap shrink-0 ${
                  templateId === autoMatchedId
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45'
                    : 'bg-white/[0.08] hover:bg-white/[0.14] text-white border-white/[0.14]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                <span>Vibe Auto-Match</span>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setIsScribbleActive((prev) => !prev);
                  }}
                  aria-pressed={isScribbleActive}
                  className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 border transition-transform active:scale-[0.96] whitespace-nowrap ${
                    isScribbleActive
                      ? 'bg-white text-[#0B0B0D] border-white shadow-sm'
                      : 'bg-white/[0.08] hover:bg-white/[0.14] text-white border-white/[0.14]'
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                  <span>{isScribbleActive ? 'Coretan Aktif' : 'Coretan Spidol'}</span>
                </button>

                {isScribbleActive && (
                  <div className="flex items-center gap-1 px-1.5 py-1 rounded-full bg-white/[0.08] border border-white/[0.12]">
                    {SCRIBBLE_COLORS.map((c) => {
                      const active = scribbleColor === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setScribbleColor(c.id)}
                          aria-label={c.label}
                          className={`w-5 h-5 rounded-full ${c.swatchClass} border transition-transform ${
                            active ? 'border-white scale-110' : 'border-white/35'
                          }`}
                        />
                      );
                    })}
                    {strokes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                        aria-label="Undo coretan terakhir"
                        className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white ml-0.5"
                      >
                        <Undo2 className="w-3 h-3" strokeWidth={2.1} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Primary Export Row: Bagikan + Download PNG */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={isExporting}
                onClick={handleShareSlipStory}
                className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-full bg-white text-[#0B0B0D] hover:bg-white/90 disabled:opacity-50 text-sm font-semibold active:scale-[0.98] transition-transform shadow-[0_8px_28px_rgba(255,255,255,0.18)] whitespace-nowrap"
              >
                {isExporting ? (
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2.2} />
                ) : (
                  <Share2 className="w-4 h-4" strokeWidth={2} />
                )}
                <span>
                  {isExporting
                    ? `Merender ${SLIP_EXPORT_WIDTH}×${SLIP_EXPORT_HEIGHT}...`
                    : 'Bagikan'}
                </span>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={handleSaveSlipPng}
                className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-full bg-white/12 hover:bg-white/18 border border-white/[0.16] disabled:opacity-50 text-sm font-semibold text-white active:scale-[0.98] transition-transform whitespace-nowrap"
              >
                <Download className="w-4 h-4" strokeWidth={2} />
                <span>Download PNG</span>
              </button>
            </div>
          </div>
        </footer>
    </div>
  );
};
