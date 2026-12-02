import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  BellDot,
  Camera,
  Check,
  ChevronLeft,
  Copy,
  Crown,
  Download,
  Heart,
  ImagePlus,
  Link2,
  ListMusic,
  Loader2,
  MoreHorizontal,
  Music2,
  Pencil,
  Play,
  Plus,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  Send,
  Share2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { useTwin } from '../context/TwinContext';
import { useModalTransition } from '../hooks/useModalTransition';
import { searchOnlineTracks } from '../services/musicApi';
import type { Track } from '../types/music';
import {
  formatTwinRoomCode,
  normalizeTwinRoomCode,
  type TwinPresenceStatus,
} from '../types/twin';
import { formatDuration } from '../utils/audioUtils';
import { triggerHaptic } from '../utils/haptics';
import { safeArray } from '../utils/safeArray';
import {
  TWIN_BADGE_META,
  TwinBadge,
  renderTwinReceiptPosterPng,
} from '../utils/twinReceiptCanvas';
import { AppleEmoji } from './AppleEmoji';
import { CoverArt } from './CoverArt';
import { ClearGlossyMediaCard } from './NoctyGlass';

type ActiveSheet = 'none' | 'queue' | 'requests' | 'add' | 'invite' | 'settings' | 'scanner' | 'receipt';
type TwinCardTab = 'music' | 'lyrics' | 'picture';

const TWIN_REACTION_EMOJIS: Array<{ unified: string; label: string }> = [
  { unified: '1f525', label: 'Fire' },
  { unified: '1f62d', label: 'Sobbing' },
  { unified: '2764-fe0f', label: 'Heart' },
  { unified: '1f3a7', label: 'Headphones' },
  { unified: '2728', label: 'Sparkles' },
];

const TWIN_BADGES: TwinBadge[] = ['Couple / LDR', 'Late Night Bestie', 'Just Friend'];

const PRESENCE_META: Record<
  TwinPresenceStatus,
  { label: string; dotClass: string }
> = {
  listening: { label: 'Mendengarkan', dotClass: 'bg-emerald-400' },
  chill: { label: 'Santai', dotClass: 'bg-sky-400' },
  dnd: { label: 'Jangan Ganggu', dotClass: 'bg-rose-400' },
  hidden: { label: 'Tersembunyi', dotClass: 'bg-zinc-400' },
};

const AVATAR_GRADIENTS = [
  'from-sky-400 to-indigo-600',
  'from-rose-400 to-fuchsia-600',
  'from-emerald-400 to-teal-600',
  'from-amber-400 to-orange-600',
  'from-violet-400 to-purple-600',
  'from-cyan-400 to-blue-600',
];

function getAvatarGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'N';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatClockTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function estimateTrackTempoBpm(track: Track | null, moodTempoBpm?: number): number {
  if (moodTempoBpm && Number.isFinite(moodTempoBpm) && moodTempoBpm >= 55 && moodTempoBpm <= 185) {
    return Math.round(moodTempoBpm);
  }
  if (!track) return 96;
  const hay = `${track.title} ${track.artist}`.toLowerCase();
  let hash = 0;
  for (let i = 0; i < hay.length; i++) {
    hash = (hash * 31 + hay.charCodeAt(i)) | 0;
  }
  return 78 + (Math.abs(hash) % 51);
}

interface AppleSwitchProps {
  checked: boolean;
  onToggle: () => void;
  label: string;
}

const AppleSwitch: React.FC<AppleSwitchProps> = ({ checked, onToggle, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => {
      triggerHaptic(10);
      onToggle();
    }}
    data-ios-switch-track={checked ? 'on' : 'off'}
    className={`relative inline-flex h-[28px] w-[48px] shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
      checked ? 'bg-[#34C759]' : 'bg-[#787880]/35'
    }`}
  >
    <span
      data-ios-switch-thumb="true"
      className={`inline-block h-[24px] w-[24px] rounded-full bg-white shadow-md transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        checked ? 'translate-x-5' : 'translate-x-0'
      }`}
    />
  </button>
);

export const NoctyTwinView: React.FC = () => {
  const {
    goBackView,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    isShuffled,
    loopMode,
    toggleShuffle,
    cycleLoopMode,
    playPrev,
    setIsZenMode,
    indonesiaTrending,
    featuredTracks,
    likedTracks,
    ambientPalette,
    moodSessionProfile,
    pushToast,
  } = usePlayer();

  const {
    clientId,
    userName,
    setUserName,
    room,
    connectionStatus,
    isCreatingRoom,
    publicRooms,
    isLoadingPublicRooms,
    refreshPublicRooms,
    isHost,
    canControlPlayback,
    canRequestTracks,
    myPresenceStatus,
    setMyPresenceStatus,
    floatingPulses,
    activeHeartTapByParticipantId,
    pendingJoinCode,
    setPendingJoinCode,
    createRoom,
    joinRoom,
    leaveRoom,
    endRoom,
    renameRoom,
    updateRoomSettings,
    kickParticipant,
    regenerateRoomCode,
    addTrackToRoom,
    approveQueueRequest,
    rejectQueueRequest,
    removeQueueItem,
    playNextInRoom,
    syncTogglePlayPause,
    syncSeekTo,
    syncPlayTrack,
    sendChatMessage,
    sendPictureMoment,
    sendTapPulse,
  } = useTwin();

  const [activeSheet, setActiveSheet] = useState<ActiveSheet>('none');
  const [renderedSheet, setRenderedSheet] = useState<ActiveSheet>('none');
  const [activeCardTab, setActiveCardTab] = useState<TwinCardTab>('music');
  const [isUploadingPicture, setIsUploadingPicture] = useState(false);
  const pictureInputRef = useRef<HTMLInputElement>(null);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomPublic, setNewRoomPublic] = useState(true);
  const [joinCodeInput, setJoinCodeInput] = useState(pendingJoinCode);

  const [isEditingRoomName, setIsEditingRoomName] = useState(false);
  const [roomNameDraft, setRoomNameDraft] = useState('');
  const [settingsNameDraft, setSettingsNameDraft] = useState('');

  const [chatInput, setChatInput] = useState('');
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const sheetTransition = useModalTransition(activeSheet !== 'none');

  useEffect(() => {
    if (activeSheet !== 'none') {
      setRenderedSheet(activeSheet);
    }
  }, [activeSheet]);

  const [addSearchQuery, setAddSearchQuery] = useState('');
  const [addSearchResults, setAddSearchResults] = useState<Track[]>([]);
  const [isSearchingAdd, setIsSearchingAdd] = useState(false);

  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [receiptBadge, setReceiptBadge] = useState<TwinBadge>('Couple / LDR');
  const [isRenderingReceipt, setIsRenderingReceipt] = useState(false);
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | null>(null);
  const [receiptBlob, setReceiptBlob] = useState<Blob | null>(null);

  const [scannerError, setScannerError] = useState<string | null>(null);
  const scannerVideoRef = useRef<HTMLVideoElement>(null);
  const scannerCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (pendingJoinCode) {
      setJoinCodeInput(pendingJoinCode);
    }
  }, [pendingJoinCode]);

  useEffect(() => {
    if (!room) {
      void refreshPublicRooms();
    }
  }, [room, refreshPublicRooms]);

  useEffect(() => {
    if (activeSheet === 'none') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveSheet('none');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSheet]);

  useEffect(() => {
    if (room) {
      setRoomNameDraft(room.name);
      setSettingsNameDraft(room.name);
    }
  }, [room?.name]);

  const lastMessageId = room?.messages[room.messages.length - 1]?.id ?? '';
  const messageCount = room?.messages.length ?? 0;
  const prevRoomCodeRef = useRef<string | null>(null);

  useEffect(() => {
    if (!room) {
      prevRoomCodeRef.current = null;
      return;
    }

    const isInitialOrRoomChange = prevRoomCodeRef.current !== room.code;
    prevRoomCodeRef.current = room.code;
    const behavior: ScrollBehavior = isInitialOrRoomChange ? 'auto' : 'smooth';

    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        const el = chatScrollRef.current;
        if (el) {
          el.scrollTo({ top: el.scrollHeight, behavior });
        } else {
          chatEndRef.current?.scrollIntoView({ behavior });
        }
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [activeSheet, room?.code, messageCount, lastMessageId]);

  const inviteShareUrl = useMemo(() => {
    if (!room || typeof window === 'undefined') return '';
    const u = new URL(window.location.origin + window.location.pathname);
    u.searchParams.set('twin', room.code);
    return u.toString();
  }, [room?.code]);

  const qrSvgData = useMemo(() => {
    if (!inviteShareUrl) return null;
    try {
      const qr = QRCode.create(inviteShareUrl, { errorCorrectionLevel: 'M' });
      const size = qr.modules.size;
      const margin = 2;
      const total = size + margin * 2;
      const pathParts: string[] = [];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (qr.modules.get(r, c)) {
            pathParts.push(`M${c + margin},${r + margin}h1v1h-1z`);
          }
        }
      }
      return {
        viewBox: `0 0 ${total} ${total}`,
        pathD: pathParts.join(''),
      };
    } catch {
      return null;
    }
  }, [inviteShareUrl]);

  useEffect(() => {
    if (activeSheet !== 'add') return;
    const trimmed = addSearchQuery.trim();
    if (!trimmed) {
      setAddSearchResults([]);
      setIsSearchingAdd(false);
      return;
    }

    const controller = new AbortController();
    setIsSearchingAdd(true);
    const timer = window.setTimeout(async () => {
      try {
        const { tracks } = await searchOnlineTracks(trimmed, controller.signal, 20);
        if (!controller.signal.aborted) {
          setAddSearchResults(tracks);
        }
      } catch {
        if (!controller.signal.aborted) {
          setAddSearchResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearchingAdd(false);
        }
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeSheet, addSearchQuery]);

  useEffect(() => {
    if (activeSheet !== 'scanner') return;
    setScannerError(null);

    if (
      typeof navigator === 'undefined' ||
      typeof navigator.mediaDevices?.getUserMedia !== 'function'
    ) {
      setScannerError('Kamera tidak tersedia di perangkat atau browser ini.');
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let rafId: number | null = null;

    const extractTwinCodeFromScan = (rawText: string): string => {
      const trimmed = rawText.trim();
      try {
        const maybeUrl = new URL(trimmed);
        const param = maybeUrl.searchParams.get('twin');
        if (param) return normalizeTwinRoomCode(param);
      } catch {
        // Direct room code
      }
      return normalizeTwinRoomCode(trimmed);
    };

    const tick = () => {
      if (cancelled) return;
      const video = scannerVideoRef.current;
      const canvas = scannerCanvasRef.current;
      if (video && canvas && video.readyState >= video.HAVE_ENOUGH_DATA) {
        const w = video.videoWidth;
        const h = video.videoHeight;
        if (w > 0 && h > 0) {
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);
            const imgData = ctx.getImageData(0, 0, w, h);
            const code = jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' });
            if (code?.data) {
              const parsed = extractTwinCodeFromScan(code.data);
              if (parsed.length >= 4) {
                triggerHaptic(20);
                setJoinCodeInput(parsed);
                setPendingJoinCode(parsed);
                setActiveSheet('none');
                joinRoom(parsed);
                return;
              }
            }
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
      .then((mediaStream) => {
        if (cancelled) {
          mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = mediaStream;
        const video = scannerVideoRef.current;
        if (video) {
          video.srcObject = mediaStream;
          void video.play().catch(() => {});
        }
        rafId = window.requestAnimationFrame(tick);
      })
      .catch(() => {
        if (!cancelled) {
          setScannerError(
            'Izin kamera ditolak atau kamera tidak dapat diakses. Ketik kode ruang secara manual.'
          );
        }
      });

    return () => {
      cancelled = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [activeSheet, joinRoom, setPendingJoinCode]);

  const activeTrack = room?.currentTrack || currentTrack || safeArray(indonesiaTrending)[0] || null;
  const activeDuration =
    duration > 0 ? duration : activeTrack?.duration ? activeTrack.duration : 0;
  const activeTime =
    room?.currentTrack?.id === currentTrack?.id
      ? currentTime
      : room?.positionSec || 0;

  const activeTrackLyrics = useMemo(
    () => safeArray(activeTrack?.lyrics),
    [activeTrack?.lyrics]
  );

  const activeLyricIndex = useMemo(() => {
    if (activeTrackLyrics.length === 0) return -1;
    let found = -1;
    for (let i = 0; i < activeTrackLyrics.length; i++) {
      if (activeTrackLyrics[i].time <= activeTime + 0.35) {
        found = i;
      } else {
        break;
      }
    }
    return found;
  }, [activeTime, activeTrackLyrics]);

  const pictureMoments = useMemo(() => {
    const msgs = safeArray(room?.messages);
    return msgs.filter((m) => m.type === 'picture' && Boolean(m.mediaUrl)).reverse();
  }, [room?.messages]);

  const generateReceiptPoster = useCallback(
    async (badgeToUse: TwinBadge) => {
      if (!room) return;
      setIsRenderingReceipt(true);
      try {
        const partnerNames = room.participants
          .filter((p) => p.id !== clientId)
          .map((p) => p.name);
        const partnerLabel =
          partnerNames.length > 0 ? partnerNames.slice(0, 2).join(', ') : 'Twin';
        const elapsedMin = Math.max(1, Math.round((Date.now() - room.createdAt) / 60000));
        const { blob, dataUrl } = await renderTwinReceiptPosterPng({
          track: activeTrack,
          partnerName: partnerLabel,
          badge: badgeToUse,
          syncPercent: connectionStatus === 'connected' ? 99 : 94,
          sessionMinutes: elapsedMin,
          palette: ambientPalette,
        });
        setReceiptBlob(blob);
        setReceiptDataUrl(dataUrl);
      } catch {
        pushToast('Gagal membuat Nocty Twin Receipt', 'info');
        setActiveSheet('none');
      } finally {
        setIsRenderingReceipt(false);
      }
    },
    [activeTrack, ambientPalette, clientId, connectionStatus, pushToast, room]
  );

  const handleOpenReceipt = () => {
    setActiveSheet('receipt');
    void generateReceiptPoster(receiptBadge);
  };

  const handleDownloadReceipt = () => {
    if (!receiptBlob && !receiptDataUrl) return;
    const url = receiptBlob ? URL.createObjectURL(receiptBlob) : receiptDataUrl!;
    const a = document.createElement('a');
    a.href = url;
    a.download = `nocty-twin-${room?.code || 'receipt'}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (receiptBlob) {
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    }
    pushToast('Nocty Twin Receipt 9:16 berhasil diunduh', 'success');
  };

  const handleShareReceipt = async () => {
    if (!receiptBlob) return;
    const file = new File([receiptBlob], 'nocty-twin-receipt.png', { type: 'image/png' });
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      (!navigator.canShare || navigator.canShare({ files: [file] }))
    ) {
      try {
        await navigator.share({
          files: [file],
          title: 'Nocty Twin Music Receipt',
          text: `${receiptBadge} · Mendengarkan ${activeTrack?.title || 'musik'} bersama di Nocty`,
        });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    handleDownloadReceipt();
    pushToast('Gambar diunduh untuk dibagikan', 'info');
  };

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      triggerHaptic(16);
      setCopiedInvite(true);
      pushToast(`Kode ruang ${formatTwinRoomCode(room.code)} disalin!`, 'success');
      window.setTimeout(() => setCopiedInvite(false), 2200);
    } catch {
      pushToast(`Kode Ruang: ${formatTwinRoomCode(room.code)}`, 'info');
    }
  };

  const handleCopyInviteLink = async () => {
    if (!room || !inviteShareUrl) return;
    try {
      await navigator.clipboard.writeText(inviteShareUrl);
      triggerHaptic(18);
      setCopiedLink(true);
      pushToast('Tautan undangan Nocty Twin disalin!', 'success');
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      pushToast(`Kode Ruang: ${formatTwinRoomCode(room.code)}`, 'info');
    }
  };

  const handleShareInviteLink = async () => {
    if (!room || !inviteShareUrl) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${room.name} — Nocty Twin`,
          text: `Gabung ke ruang Dengar Bersama "${room.name}" di Nocty! Kode: ${formatTwinRoomCode(room.code)}`,
          url: inviteShareUrl,
        });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    await handleCopyInviteLink();
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    sendChatMessage(chatInput);
    setChatInput('');
  };

  const handleUploadPictureMoment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isUploadingPicture) return;
    setIsUploadingPicture(true);
    try {
      const caption = chatInput.trim();
      const res = await sendPictureMoment(file, caption);
      if (res.error) {
        pushToast(res.error, 'info');
      } else {
        if (caption) setChatInput('');
        setActiveCardTab('picture');
        pushToast('Momen foto dibagikan ke ruang!', 'success');
      }
    } finally {
      setIsUploadingPicture(false);
    }
  };

  const quickTrackSuggestions = useMemo<Track[]>(() => {
    const map = new Map<string, Track>();
    for (const t of [
      ...safeArray(likedTracks),
      ...safeArray(indonesiaTrending),
      ...safeArray(featuredTracks),
    ]) {
      if (t && !map.has(t.id)) map.set(t.id, t);
      if (map.size >= 16) break;
    }
    return Array.from(map.values());
  }, [featuredTracks, indonesiaTrending, likedTracks]);

  const { primary, secondary } = ambientPalette;
  const safeParticipants = safeArray(room?.participants);
  const safeMessages = safeArray(room?.messages);
  const safeQueue = safeArray(room?.queue);
  const safePendingRequests = safeArray(room?.pendingRequests);
  const safePublicRooms = safeArray(publicRooms);
  const safeFloatingPulses = safeArray(floatingPulses);

  const hostParticipant = safeParticipants.find((p) => p.id === room?.hostId) || null;
  const statusSubtitle = room
    ? isHost
      ? 'Kamu yang mengatur musik'
      : room.settings?.allowAllPlayback
        ? 'Semua peserta boleh mengatur musik'
        : `${hostParticipant?.name || 'Host'} yang mengatur musik`
    : '';
  const pendingCount = safePendingRequests.length;

  return (
    <div className="relative flex flex-col w-full max-w-3xl mx-auto">
      {/* Floating Tap Pulse / Reaction Emoji Layer */}
      {safeFloatingPulses.length > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[85] overflow-hidden"
        >
          {safeFloatingPulses.map((p) => (
            <div
              key={p.id}
              className="absolute bottom-32 animate-float-pulse drop-shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
              style={{ left: `${p.leftPercent}%` }}
            >
              <AppleEmoji unified={p.unified} size={p.size} />
            </div>
          ))}
        </div>
      )}

      {/* Hidden File Picker for Picture Moments */}
      <input
        ref={pictureInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={handleUploadPictureMoment}
        className="hidden"
      />

      {/* ===================================================================== */}
      {/* STATE A: ENTRY / JOIN LOBBY (WHEN NOT IN A ROOM)                      */}
      {/* ===================================================================== */}
      {!room ? (
        <div className="space-y-4 pb-28 lg:pb-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={goBackView}
                aria-label="Kembali"
                className="hidden lg:flex w-10 h-10 rounded-full nocty-tier2-glass items-center justify-center text-white active:scale-95 transition-transform shrink-0"
              >
                <ChevronLeft className="w-5 h-5" strokeWidth={2.1} />
              </button>
              <div className="min-w-0">
                <div className="inline-flex items-center gap-2">
                  <AppleEmoji unified="1f3a7" size={20} />
                  <h1 className="font-display text-[22px] sm:text-2xl font-bold tracking-tight text-white truncate">
                    Nocty Twin
                  </h1>
                </div>
                <p className="text-xs text-white/60 truncate">
                  Ruang Dengar &amp; Berbagi Momen Real-Time
                </p>
              </div>
            </div>
          </div>

          {/* Nickname Profile Pill */}
          <section className="nocty-tier2-glass rounded-[24px] p-4 space-y-2">
            <label
              htmlFor="twin-username-input"
              className="text-xs font-semibold uppercase tracking-wider text-white/65 block"
            >
              Nama Tampilan Kamu
            </label>
            <input
              id="twin-username-input"
              type="text"
              maxLength={28}
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="Tulis nama panggilanmu..."
              className="w-full h-11 px-3.5 rounded-xl bg-black/25 border border-white/[0.14] text-sm font-medium text-white placeholder-white/40 focus:outline-none focus:border-white/35"
            />
          </section>

          {/* 2 Entry Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <section className="nocty-tier2-glass rounded-[24px] p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-white/12 border border-white/[0.16] flex items-center justify-center">
                  <Music2 className="w-5 h-5 text-white" strokeWidth={1.9} />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-white leading-snug">
                    Buat Ruang Dengar Bersama
                  </h2>
                  <p className="text-xs text-white/65 mt-1 leading-relaxed">
                    Putar musik bareng, sinkronkan lirik, &amp; bagikan momen foto dengan kode ruang 6 karakter.
                  </p>
                </div>

                <input
                  type="text"
                  maxLength={40}
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder={`Contoh: Ruang ${userName.trim() || 'Malam'}`}
                  aria-label="Nama Ruang Baru"
                  className="w-full h-10 px-3 rounded-xl bg-black/25 border border-white/[0.12] text-xs text-white placeholder-white/40 focus:outline-none focus:border-white/30"
                />

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-xs text-white/75">Tampilkan di Ruang Aktif</span>
                  <AppleSwitch
                    checked={newRoomPublic}
                    onToggle={() => setNewRoomPublic((v) => !v)}
                    label="Tampilkan ruang di daftar publik"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={isCreatingRoom}
                onClick={() => {
                  triggerHaptic(14);
                  createRoom(newRoomName, newRoomPublic);
                }}
                className="w-full min-h-[46px] rounded-full bg-white text-[#0B0B0D] hover:bg-white/90 disabled:opacity-70 text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform shadow-md cursor-pointer"
              >
                {isCreatingRoom ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2.2} />
                    <span>Membuat Ruang...</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" strokeWidth={2.2} />
                    <span>Buat Ruang</span>
                  </>
                )}
              </button>
            </section>

            <section className="nocty-tier2-glass rounded-[24px] p-4 sm:p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-white/12 border border-white/[0.16] flex items-center justify-center">
                  <UserPlus className="w-5 h-5 text-white" strokeWidth={1.9} />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-white leading-snug">
                    Gabung ke Ruang Teman
                  </h2>
                  <p className="text-xs text-white/65 mt-1 leading-relaxed">
                    Masukkan kode undangan 6 karakter atau scan QR Code dari layar temanmu.
                  </p>
                </div>

                <input
                  type="text"
                  maxLength={9}
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(normalizeTwinRoomCode(e.target.value))}
                  placeholder="Kode Ruang (mis. NCTY88)"
                  aria-label="Kode Ruang"
                  className="w-full h-11 px-3.5 rounded-xl bg-black/25 border border-white/[0.12] font-mono-tabular text-sm font-bold tracking-widest uppercase text-white placeholder:font-sans placeholder:tracking-normal placeholder:font-normal placeholder-white/40 focus:outline-none focus:border-white/35"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={connectionStatus === 'connecting'}
                  onClick={() => {
                    triggerHaptic(12);
                    joinRoom(joinCodeInput);
                  }}
                  className="flex-1 min-h-[46px] rounded-full bg-white text-[#0B0B0D] hover:bg-white/90 disabled:opacity-50 text-sm font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer"
                >
                  {connectionStatus === 'connecting' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>Gabung</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setActiveSheet('scanner');
                  }}
                  aria-label="Scan QR Code Ruang"
                  className="nocty-tier2-glass min-h-[46px] px-4 rounded-full text-xs font-semibold text-white inline-flex items-center gap-1.5 active:scale-[0.97] transition-transform whitespace-nowrap cursor-pointer"
                >
                  <QrCode className="w-4 h-4" strokeWidth={2} />
                  <span>Scan QR</span>
                </button>
              </div>
            </section>
          </div>

          {/* Active Public Rooms */}
          <section className="nocty-tier2-glass rounded-[24px] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <h3 className="text-sm font-semibold text-white">Ruang Aktif</h3>
              </div>
              <button
                type="button"
                onClick={() => void refreshPublicRooms()}
                className="inline-flex items-center gap-1 text-xs text-white/70 hover:text-white transition-colors cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoadingPublicRooms ? 'animate-spin' : ''}`}
                  strokeWidth={2}
                />
                <span>Muat ulang</span>
              </button>
            </div>

            {isLoadingPublicRooms && safePublicRooms.length === 0 ? (
              <div className="py-5 flex items-center justify-center gap-2 text-xs text-white/55">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Memeriksa ruang aktif...</span>
              </div>
            ) : safePublicRooms.length === 0 ? (
              <p className="text-xs text-white/55 py-3 text-center">
                Belum ada ruang publik aktif saat ini. Buat ruang baru dan bagikan kodenya!
              </p>
            ) : (
              <div className="space-y-2">
                {safePublicRooms.map((item) => (
                  <div
                    key={item.code}
                    className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-black/25 border border-white/[0.10]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CoverArt
                        src={item.currentTrackCover}
                        alt={item.currentTrackTitle || item.name}
                        sizeHint="xs"
                        className="w-11 h-11 shrink-0"
                        roundedClass="rounded-xl"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{item.name}</p>
                        <p className="text-[11px] text-white/60 truncate">
                          Host {item.hostName} · {item.participantCount} Orang
                          {item.currentTrackTitle ? ` · ${item.currentTrackTitle}` : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => joinRoom(item.code)}
                      className="px-3.5 py-2 rounded-full bg-white text-[#0B0B0D] text-xs font-semibold shrink-0 active:scale-95 transition-transform cursor-pointer"
                    >
                      Gabung
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* =================================================================== */
        /* STATE B: AIRBUDS-INSPIRED SOCIAL ROOM VIEW                          */
        /* =================================================================== */
        <div className="relative flex flex-col gap-3.5 pb-[100px] lg:pb-8">
          {/* Subtle Ambient Artwork Aura behind Room */}
          {activeTrack && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed -top-24 inset-x-0 h-[360px] opacity-30 blur-[100px] transition-all duration-1000 -z-10"
              style={{
                background: `
                  radial-gradient(circle at 22% 26%, rgba(${primary.r}, ${primary.g}, ${primary.b}, 0.72) 0%, transparent 60%),
                  radial-gradient(circle at 80% 34%, rgba(${secondary.r}, ${secondary.g}, ${secondary.b}, 0.58) 0%, transparent 58%)
                `,
              }}
            />
          )}

          {/* 1. Room Header */}
          <div className="flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={goBackView}
              aria-label="Kembali (sesi tetap berjalan)"
              className="hidden lg:flex w-10 h-10 rounded-full nocty-tier2-glass items-center justify-center text-white active:scale-95 transition-transform shrink-0"
            >
              <ChevronLeft className="w-5 h-5" strokeWidth={2.1} />
            </button>

            <div className="min-w-0 flex-1 lg:text-center">
              {isEditingRoomName && isHost ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    renameRoom(roomNameDraft);
                    setIsEditingRoomName(false);
                  }}
                  className="inline-flex items-center gap-1.5 max-w-full"
                >
                  <input
                    type="text"
                    maxLength={40}
                    autoFocus
                    value={roomNameDraft}
                    onChange={(e) => setRoomNameDraft(e.target.value)}
                    onBlur={() => {
                      if (roomNameDraft.trim() && roomNameDraft.trim() !== room.name) {
                        renameRoom(roomNameDraft);
                      }
                      setIsEditingRoomName(false);
                    }}
                    className="w-44 sm:w-60 px-2.5 py-1 rounded-lg bg-white/12 border border-white/25 text-sm font-bold text-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Simpan nama ruang"
                    className="w-8 h-8 rounded-full bg-white text-[#0B0B0D] flex items-center justify-center shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" strokeWidth={2.4} />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() => {
                    if (!isHost) return;
                    setRoomNameDraft(room.name);
                    setIsEditingRoomName(true);
                  }}
                  className={`inline-flex items-center gap-1.5 max-w-full ${
                    isHost ? 'hover:opacity-85 cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <h1 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                    {room.name}
                  </h1>
                  {isHost && <Pencil className="w-3.5 h-3.5 text-white/55 shrink-0" />}
                </button>
              )}

              <div className="flex items-center lg:justify-center gap-1.5 text-[11px] text-white/65 mt-0.5 flex-wrap">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    connectionStatus === 'connected'
                      ? 'bg-emerald-400 animate-pulse'
                      : connectionStatus === 'idle'
                        ? 'bg-sky-400'
                        : 'bg-amber-400 animate-pulse'
                  }`}
                />
                <span className="font-semibold text-white/90">
                  {connectionStatus === 'connected'
                    ? 'Sinkron Siap'
                    : connectionStatus === 'idle'
                      ? 'Mode Lokal'
                      : 'Menyambung...'}
                </span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="font-mono-tabular font-semibold tracking-wider text-white/80 hover:text-white cursor-pointer"
                  title="Salin kode ruang"
                >
                  {formatTwinRoomCode(room.code)}
                </button>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{safeParticipants.length} Orang</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleOpenReceipt}
                aria-label="Cetak Struk Momen Twin"
                title="Cetak Struk Momen"
                className="w-10 h-10 rounded-full nocty-tier2-glass flex items-center justify-center text-white active:scale-95 transition-transform shrink-0 cursor-pointer"
              >
                <Receipt className="w-4 h-4" strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={() => setActiveSheet('settings')}
                aria-label="Pengaturan Ruang"
                className="w-10 h-10 rounded-full nocty-tier2-glass flex items-center justify-center text-white active:scale-95 transition-transform shrink-0 cursor-pointer"
              >
                <MoreHorizontal className="w-5 h-5" strokeWidth={2} />
              </button>
            </div>
          </div>

          {/* 2. Presence Members Strip (Live Avatars + Status Badges) */}
          {(() => {
            const bpm = estimateTrackTempoBpm(activeTrack, moodSessionProfile?.tempoBpm);
            const beatDurationMs = Math.max(460, Math.min(860, Math.round(60000 / bpm)));
            const roomIsPlaying = room.isPlaying || isPlaying;
            return (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <p className="text-[11px] font-medium text-white/65 truncate">{statusSubtitle}</p>
                  <button
                    type="button"
                    onClick={() =>
                      setMyPresenceStatus(myPresenceStatus === 'listening' ? 'chill' : 'listening')
                    }
                    className="nocty-tier2-glass px-2.5 py-1 rounded-full text-[10.5px] font-semibold text-white/85 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${PRESENCE_META[myPresenceStatus].dotClass}`} />
                    <span>{PRESENCE_META[myPresenceStatus].label}</span>
                  </button>
                </div>

                <div
                  data-no-swipe="true"
                  className="flex items-center gap-3 overflow-x-auto no-scrollbar snap-x py-1 px-0.5"
                >
                  {safeParticipants.map((p) => {
                    const grad = getAvatarGradient(p.avatarSeed || p.name);
                    const isMe = p.id === clientId;
                    const isOnline = isMe
                      ? connectionStatus !== 'reconnecting'
                      : p.isOnline !== false;
                    const presence: TwinPresenceStatus = isMe
                      ? myPresenceStatus
                      : p.presenceStatus || (isOnline ? 'listening' : 'hidden');
                    const presenceInfo = PRESENCE_META[presence];
                    const isHeartTapActive = Boolean(activeHeartTapByParticipantId[p.id]);
                    return (
                      <div
                        key={p.id}
                        className="flex flex-col items-center gap-1 shrink-0 snap-start min-w-[60px]"
                      >
                        <div className="relative flex items-center justify-center">
                          {isHeartTapActive ? (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute -inset-1 rounded-full border-2 border-rose-400/90 shadow-[0_0_16px_rgba(244,63,94,0.6)] animate-twin-heart-ring"
                            />
                          ) : roomIsPlaying && isOnline && presence !== 'hidden' ? (
                            <span
                              aria-hidden="true"
                              style={{ '--twin-tempo-ms': `${beatDurationMs}ms` } as React.CSSProperties}
                              className="pointer-events-none absolute -inset-1 rounded-full border border-white/45 animate-twin-tempo-ring"
                            />
                          ) : null}

                          <div
                            className={`on-artwork relative z-10 w-11 h-11 rounded-full overflow-hidden bg-gradient-to-br ${grad} flex items-center justify-center text-xs font-bold text-white shadow-md ring-2 transition-all duration-300 ${
                              !isOnline
                                ? 'opacity-65 ring-zinc-400/60'
                                : isHeartTapActive
                                  ? 'ring-rose-400 scale-[1.06]'
                                  : isMe
                                    ? 'ring-white'
                                    : 'ring-white/25'
                            }`}
                          >
                            {p.avatarUrl ? (
                              <img
                                src={p.avatarUrl}
                                alt={p.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              getInitials(p.name)
                            )}
                          </div>

                          {p.isHost && (
                            <span
                              title="Host Ruang"
                              className="on-artwork absolute -top-1 -right-1 z-20 w-5 h-5 rounded-full bg-amber-400 text-[#0B0B0D] flex items-center justify-center shadow ring-2 ring-[#0B0B0D]"
                            >
                              <Crown className="w-3 h-3" strokeWidth={2.4} />
                            </span>
                          )}

                          <span
                            title={presenceInfo.label}
                            className={`on-artwork absolute -bottom-0.5 -left-0.5 z-20 w-3 h-3 rounded-full ring-2 ring-[#0B0B0D] ${presenceInfo.dotClass}`}
                          />

                          {isHeartTapActive && (
                            <span
                              aria-hidden="true"
                              className="on-artwork absolute -bottom-1 -right-1 z-20 w-5 h-5 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-md ring-2 ring-[#0B0B0D] animate-bounce"
                            >
                              <Heart className="w-2.5 h-2.5 fill-white" strokeWidth={2.4} />
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-medium text-white/95 truncate max-w-[66px]">
                          {isMe ? 'Kamu' : p.name}
                        </span>
                        <span className="text-[9.5px] text-white/55 truncate max-w-[68px] -mt-0.5">
                          {presenceInfo.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* 3. Interactive Airbuds-Style Card Stack (Musik | Lirik | Momen Foto) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Tumpukan Kartu Ruang Twin"
                className="inline-flex items-center gap-1.5"
              >
                {(
                  [
                    { id: 'music', label: 'Musik' },
                    { id: 'lyrics', label: 'Lirik' },
                    { id: 'picture', label: `Momen Foto${pictureMoments.length > 0 ? ` (${pictureMoments.length})` : ''}` },
                  ] as const
                ).map((tab) => {
                  const active = activeCardTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        triggerHaptic(8);
                        setActiveCardTab(tab.id);
                      }}
                      className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? 'bg-white text-[#0B0B0D] shadow-sm'
                          : 'nocty-tier2-glass text-white/75 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={isUploadingPicture}
                onClick={() => {
                  triggerHaptic(8);
                  pictureInputRef.current?.click();
                }}
                className="nocty-tier2-glass min-h-[36px] px-3 rounded-full text-[11.5px] font-semibold text-white inline-flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer shrink-0"
              >
                {isUploadingPicture ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="w-3.5 h-3.5" strokeWidth={2} />
                )}
                <span>Foto</span>
              </button>
            </div>

            {activeCardTab === 'music' && (
              <ClearGlossyMediaCard
                track={activeTrack}
                isPlaying={room.isPlaying || isPlaying}
                currentTime={activeTime}
                duration={activeDuration}
                isShuffled={isShuffled}
                loopMode={loopMode}
                onTogglePlayPause={syncTogglePlayPause}
                onPrev={canControlPlayback ? playPrev : undefined}
                onNext={canControlPlayback ? playNextInRoom : undefined}
                onToggleShuffle={canControlPlayback ? toggleShuffle : undefined}
                onCycleLoop={canControlPlayback ? cycleLoopMode : undefined}
                onSeek={canControlPlayback ? syncSeekTo : undefined}
                onOpenTrack={() => setIsZenMode(true)}
                subtitleBadge={connectionStatus === 'connected' ? 'Sinkron Live' : 'Sinkron'}
              />
            )}

            {activeCardTab === 'lyrics' && (
              <div className="nocty-tier2-glass rounded-[28px] p-4 sm:p-5 min-h-[158px] max-h-[210px] overflow-y-auto nocty-scroll-container flex flex-col justify-center">
                {activeTrackLyrics.length > 0 ? (
                  <div className="space-y-2 text-center py-1">
                    {activeTrackLyrics
                      .slice(
                        Math.max(0, activeLyricIndex - 1),
                        Math.max(4, activeLyricIndex + 3)
                      )
                      .map((line, idx) => {
                        const actualIdx = Math.max(0, activeLyricIndex - 1) + idx;
                        const isCurrent = actualIdx === activeLyricIndex;
                        return (
                          <p
                            key={`${actualIdx}-${line.time}`}
                            className={`transition-all duration-300 leading-snug ${
                              isCurrent
                                ? 'text-base sm:text-lg font-bold text-white scale-[1.02]'
                                : 'text-xs sm:text-sm text-white/55'
                            }`}
                          >
                            {line.text || '...'}
                          </p>
                        );
                      })}
                  </div>
                ) : (
                  <div className="text-center space-y-1.5 py-4">
                    <p className="text-sm font-semibold text-white">
                      {activeTrack ? activeTrack.title : 'Belum ada lagu aktif'}
                    </p>
                    <p className="text-xs text-white/60">
                      Lirik sinkron untuk lagu ini belum tersedia di antrean ruang.
                    </p>
                  </div>
                )}
              </div>
            )}

            {activeCardTab === 'picture' && (
              <div className="nocty-tier2-glass rounded-[28px] p-3.5 sm:p-4">
                {pictureMoments.length > 0 ? (
                  <div className="flex items-center gap-3.5">
                    <img
                      src={pictureMoments[0].mediaUrl}
                      alt={pictureMoments[0].text || 'Momen Foto Twin'}
                      referrerPolicy="no-referrer"
                      className="w-28 h-28 sm:w-32 sm:h-32 rounded-[20px] object-cover shrink-0 shadow-lg border border-white/15"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-semibold text-white">
                        Dari {pictureMoments[0].senderName}
                      </span>
                      <p className="text-sm font-semibold text-white line-clamp-2">
                        {pictureMoments[0].text || 'Momen dengar malam ini ✨'}
                      </p>
                      <p className="font-mono-tabular text-[11px] text-white/60">
                        {formatClockTime(pictureMoments[0].createdAt)} · {pictureMoments.length} foto di ruang
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="py-5 text-center space-y-2.5">
                    <p className="text-xs text-white/70">
                      Belum ada momen foto di ruang ini. Bagikan suasana malammu!
                    </p>
                    <button
                      type="button"
                      disabled={isUploadingPicture}
                      onClick={() => pictureInputRef.current?.click()}
                      className="min-h-[40px] px-4 rounded-full bg-white text-[#0B0B0D] text-xs font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>Unggah Momen Foto</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 4. Quick Room Actions: Berikutnya | Tambah Lagu | Permintaan | Undang */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setActiveSheet('queue');
              }}
              className="nocty-tier2-glass min-h-[44px] px-3 rounded-2xl text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform whitespace-nowrap cursor-pointer"
            >
              <ListMusic className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
              <span>Berikutnya</span>
              {safeQueue.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-white text-[#0B0B0D] font-mono-tabular text-[10px] font-bold leading-none">
                  {safeQueue.length}
                </span>
              )}
            </button>

            <button
              type="button"
              disabled={!canRequestTracks}
              onClick={() => {
                triggerHaptic(10);
                setActiveSheet('add');
              }}
              className="nocty-tier2-glass min-h-[44px] px-3 rounded-2xl disabled:opacity-45 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
              <span>Tambah Lagu</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setActiveSheet('requests');
              }}
              className="nocty-tier2-glass relative min-h-[44px] px-3 rounded-2xl text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform whitespace-nowrap cursor-pointer"
            >
              <BellDot className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
              <span>Permintaan</span>
              {pendingCount > 0 && (
                <span className="on-artwork px-1.5 py-0.5 rounded-full bg-rose-500 text-white font-mono-tabular text-[10px] font-bold leading-none shadow-sm">
                  {pendingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setActiveSheet('invite');
              }}
              className="min-h-[44px] px-3 rounded-2xl bg-white text-[#0B0B0D] hover:bg-white/90 text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform whitespace-nowrap shadow-md cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" strokeWidth={2.1} />
              <span>Undang</span>
            </button>
          </div>

          {/* 5. Real-Time Glass Chat Feed + Floating Reaction Bar */}
          <section className="nocty-tier2-glass rounded-[26px] overflow-hidden flex flex-col">
            <div className="px-4 pt-3 pb-2 flex items-center justify-between gap-2 border-b border-white/[0.08]">
              <span className="text-[11px] font-bold uppercase tracking-wider text-white/60">
                Obrolan &amp; Momen Ruang
              </span>
              <span className="text-[11px] text-white/50 truncate">
                Ketuk 2x untuk ❤️ · <span className="font-mono-tabular">{safeMessages.length}</span>
              </span>
            </div>

            <div
              ref={chatScrollRef}
              onDoubleClick={() => {
                triggerHaptic(12);
                sendTapPulse('2764-fe0f');
              }}
              className="nocty-scroll-container min-h-[190px] max-h-[34dvh] sm:max-h-[38dvh] overflow-y-auto px-4 py-3 space-y-2.5 select-none sm:select-text"
            >
              {safeMessages.length === 0 ? (
                <div className="h-[150px] flex items-center justify-center text-center px-4">
                  <p className="text-xs text-white/55 leading-relaxed">
                    Belum ada obrolan. Kirim reaksi di bawah atau tulis pesan untuk temanmu.
                  </p>
                </div>
              ) : (
                safeMessages.map((msg) => {
                  if (msg.type === 'system') {
                    return (
                      <div key={msg.id} className="flex justify-center">
                        <span className="nocty-tier2-glass px-3 py-1 rounded-full text-[11px] text-white/70 text-center">
                          {msg.text}
                        </span>
                      </div>
                    );
                  }

                  const isMine = msg.senderId === clientId;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      {!isMine && (
                        <span className="text-[10px] font-semibold text-white/60 px-1.5 mb-0.5">
                          {msg.senderName}
                        </span>
                      )}
                      <div
                        className={`nocty-tier2-glass max-w-[82%] rounded-2xl px-3.5 py-2 text-xs sm:text-sm leading-relaxed ${
                          isMine
                            ? 'bg-white/[0.22] border-white/30 text-white rounded-br-sm font-medium'
                            : 'text-white rounded-bl-sm'
                        }`}
                      >
                        {msg.type === 'picture' && msg.mediaUrl && (
                          <img
                            src={msg.mediaUrl}
                            alt={msg.text || 'Momen Foto'}
                            referrerPolicy="no-referrer"
                            className="w-48 max-w-full rounded-xl object-cover mb-1.5 border border-white/15"
                          />
                        )}
                        {msg.text && <p className="break-words">{msg.text}</p>}
                        <span className="block text-[9px] mt-1 font-mono-tabular text-white/55 text-right">
                          {formatClockTime(msg.createdAt)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Bottom One-Tap Floating Reactions (🔥😭❤️🎧✨) + Composer */}
            <div className="p-3 pt-2.5 space-y-2.5 border-t border-white/[0.08]">
              <div className="flex items-center justify-between gap-1.5">
                {TWIN_REACTION_EMOJIS.map((em) => (
                  <button
                    key={em.unified}
                    type="button"
                    onClick={() => sendTapPulse(em.unified)}
                    aria-label={`Kirim reaksi ${em.label}`}
                    className="nocty-tier2-glass flex-1 min-h-[44px] rounded-full flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
                  >
                    <AppleEmoji unified={em.unified} size={18} alt={em.label} />
                  </button>
                ))}
              </div>

              <form
                onSubmit={handleSendChat}
                className="nocty-tier2-glass flex items-center gap-1.5 p-1.5 rounded-full"
              >
                <button
                  type="button"
                  disabled={isUploadingPicture}
                  onClick={() => {
                    triggerHaptic(8);
                    pictureInputRef.current?.click();
                  }}
                  aria-label="Kirim momen foto"
                  className="w-9 h-9 rounded-full bg-white/[0.12] hover:bg-white/[0.20] text-white flex items-center justify-center active:scale-95 transition-transform shrink-0 cursor-pointer"
                >
                  {isUploadingPicture ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ImagePlus className="w-4 h-4" strokeWidth={2} />
                  )}
                </button>
                <input
                  type="text"
                  maxLength={280}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Tulis pesan atau keterangan foto..."
                  aria-label="Tulis pesan obrolan ruang"
                  className="flex-1 min-w-0 h-9 px-2 bg-transparent text-sm text-white placeholder-white/45 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim()}
                  aria-label="Kirim pesan"
                  className="w-9 h-9 rounded-full bg-white text-[#0B0B0D] disabled:opacity-40 flex items-center justify-center active:scale-95 transition-transform shrink-0 cursor-pointer"
                >
                  <Send className="w-4 h-4" strokeWidth={2.1} />
                </button>
              </form>
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SHEET: ANTREAN RUANG ("Berikutnya" & "Permintaan")                    */}
      {/* ===================================================================== */}
      {room &&
        sheetTransition.shouldRender &&
        (renderedSheet === 'queue' || renderedSheet === 'requests') && (
          <div
            className={`fixed inset-0 z-[76] bg-black/65 backdrop-blur-md flex items-end sm:items-center justify-center p-2.5 sm:p-4 ${sheetTransition.backdropClass}`}
            onClick={() => setActiveSheet('none')}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={`tahoe-modal-glass w-full max-w-lg max-h-[80dvh] flex flex-col rounded-[24px] p-4 sm:p-6 overflow-hidden ${sheetTransition.panelClass}`}
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] shrink-0">
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    {renderedSheet === 'requests' ? 'Permintaan Lagu Masuk' : 'Antrean Ruang'}
                  </h2>
                  <p className="text-xs text-white/55">
                    {room.queue.length} lagu berikutnya
                    {room.pendingRequests.length > 0
                      ? ` · ${room.pendingRequests.length} permintaan menunggu`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSheet('none')}
                  aria-label="Tutup antrean ruang"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="nocty-scroll-container flex-1 min-h-0 overflow-y-auto pt-3 space-y-4">
                {safePendingRequests.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                      Permintaan Lagu ({safePendingRequests.length})
                    </p>
                    {safePendingRequests.map((req) => (
                      <div
                        key={req.id}
                        className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-rose-500/10 border border-rose-400/25"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CoverArt
                            src={req.track.coverUrl}
                            alt={req.track.title}
                            sizeHint="xs"
                            className="w-10 h-10 shrink-0"
                            roundedClass="rounded-lg"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {req.track.title}
                            </p>
                            <p className="text-[11px] text-white/60 truncate">
                              Diusulkan oleh {req.requestedByName}
                            </p>
                          </div>
                        </div>

                        {isHost ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => approveQueueRequest(req.id)}
                              aria-label={`Setujui ${req.track.title}`}
                              className="on-artwork px-2.5 py-1.5 rounded-full bg-emerald-400 text-[#0B0B0D] text-[11px] font-bold"
                            >
                              Setujui
                            </button>
                            <button
                              type="button"
                              onClick={() => rejectQueueRequest(req.id)}
                              aria-label={`Tolak ${req.track.title}`}
                              className="px-2.5 py-1.5 rounded-full bg-white/10 text-white/80 text-[11px] font-medium"
                            >
                              Tolak
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10.5px] font-medium text-amber-300 shrink-0">
                            Menunggu Host
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  renderedSheet === 'requests' && (
                    <div className="py-6 text-center space-y-2">
                      <p className="text-xs text-white/55">
                        Belum ada permintaan lagu yang menunggu persetujuan.
                      </p>
                      {canRequestTracks && (
                        <button
                          type="button"
                          onClick={() => setActiveSheet('add')}
                          className="px-4 py-2 rounded-full bg-white text-[#0B0B0D] text-xs font-semibold"
                        >
                          + Usulkan Lagu
                        </button>
                      )}
                    </div>
                  )
                )}

                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-white/50">
                    Berikutnya
                  </p>
                  {safeQueue.length === 0 ? (
                    <div className="py-6 text-center space-y-2">
                      <p className="text-xs text-white/55">Antrean ruang masih kosong.</p>
                      {canRequestTracks && (
                        <button
                          type="button"
                          onClick={() => setActiveSheet('add')}
                          className="px-4 py-2 rounded-full bg-white text-[#0B0B0D] text-xs font-semibold"
                        >
                          + Tambah Lagu ke Ruang
                        </button>
                      )}
                    </div>
                  ) : (
                    safeQueue.map((item, idx) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-white/[0.05] border border-white/[0.08]"
                      >
                        <button
                          type="button"
                          disabled={!canControlPlayback}
                          onClick={() => {
                            syncPlayTrack(item.track, 0);
                            if (isHost) removeQueueItem(item.id);
                            setActiveSheet('none');
                          }}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                        >
                          <span className="font-mono-tabular text-[11px] text-white/45 w-4 text-center shrink-0">
                            {idx + 1}
                          </span>
                          <CoverArt
                            src={item.track.coverUrl}
                            alt={item.track.title}
                            sizeHint="xs"
                            className="w-10 h-10 shrink-0"
                            roundedClass="rounded-lg"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {item.track.title}
                            </p>
                            <p className="text-[11px] text-white/60 truncate">
                              {item.track.artist} · oleh {item.requestedByName}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono-tabular text-[11px] text-white/50">
                            {formatDuration(item.track.duration)}
                          </span>
                          {isHost && (
                            <button
                              type="button"
                              onClick={() => removeQueueItem(item.id)}
                              aria-label="Hapus dari antrean"
                              className="w-7 h-7 rounded-full bg-white/10 hover:bg-rose-500/30 flex items-center justify-center text-white/75"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

      {/* ===================================================================== */}
      {/* SHEET: TAMBAH / USULKAN LAGU                                          */}
      {/* ===================================================================== */}
      {room && sheetTransition.shouldRender && renderedSheet === 'add' && (
        <div
          className={`fixed inset-0 z-[76] bg-black/65 backdrop-blur-md flex items-end sm:items-center justify-center p-2.5 sm:p-4 ${sheetTransition.backdropClass}`}
          onClick={() => setActiveSheet('none')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`tahoe-modal-glass w-full max-w-lg max-h-[80dvh] flex flex-col rounded-[24px] p-4 sm:p-6 overflow-hidden ${sheetTransition.panelClass}`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] shrink-0">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  {isHost || room.settings.autoApproveRequests
                    ? 'Tambah Lagu ke Ruang'
                    : 'Usulkan Lagu ke Host'}
                </h2>
                <p className="text-xs text-white/55">
                  Cari lagu untuk diputar bersama di {room.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Tutup pencarian lagu"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="pt-3 pb-2 shrink-0">
              <div className="relative">
                <Search className="w-4 h-4 text-white/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  autoFocus
                  value={addSearchQuery}
                  onChange={(e) => setAddSearchQuery(e.target.value)}
                  placeholder="Cari judul lagu atau artis..."
                  className="w-full h-10 sm:h-11 pl-10 pr-4 rounded-2xl bg-black/25 border border-white/[0.12] text-sm text-white placeholder-white/40 focus:outline-none focus:border-white/35"
                />
              </div>
            </div>

            <div className="nocty-scroll-container flex-1 min-h-0 overflow-y-auto space-y-1.5">
              {isSearchingAdd ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs text-white/60">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Mencari lagu...</span>
                </div>
              ) : (
                safeArray(addSearchQuery.trim() ? addSearchResults : quickTrackSuggestions).map((track) => (
                  <div
                    key={track.id}
                    className="flex items-center justify-between gap-2.5 p-2 rounded-2xl hover:bg-white/[0.06] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <CoverArt
                        src={track.coverUrl}
                        alt={track.title}
                        sizeHint="xs"
                        className="w-11 h-11 shrink-0"
                        roundedClass="rounded-xl"
                      />
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-white truncate">
                          {track.title}
                        </p>
                        <p className="text-[11px] text-white/60 truncate">
                          {track.artist} · {formatDuration(track.duration)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {canControlPlayback && (
                        <button
                          type="button"
                          onClick={() => {
                            syncPlayTrack(track, 0);
                            setActiveSheet('none');
                          }}
                          aria-label={`Putar langsung ${track.title}`}
                          className="w-8 h-8 rounded-full bg-white/12 hover:bg-white/22 flex items-center justify-center text-white"
                        >
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => addTrackToRoom(track)}
                        className="px-3 py-1.5 rounded-full bg-white text-[#0B0B0D] text-xs font-semibold active:scale-95 transition-transform"
                      >
                        {isHost || room.settings.autoApproveRequests ? '+ Antrean' : '+ Usulkan'}
                      </button>
                    </div>
                  </div>
                ))
              )}

              {addSearchQuery.trim() && !isSearchingAdd && addSearchResults.length === 0 && (
                <p className="py-10 text-center text-xs text-white/55">
                  Tidak ada lagu ditemukan untuk &ldquo;{addSearchQuery}&rdquo;.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SHEET: UNDANG TEMAN (QR CODE + SALIN KODE RUANG)                      */}
      {/* ===================================================================== */}
      {room && sheetTransition.shouldRender && renderedSheet === 'invite' && (
        <div
          className={`fixed inset-0 z-[76] bg-black/65 backdrop-blur-md flex items-end sm:items-center justify-center p-2.5 sm:p-4 ${sheetTransition.backdropClass}`}
          onClick={() => setActiveSheet('none')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`tahoe-modal-glass w-full max-w-md max-h-[82dvh] flex flex-col rounded-[24px] p-4 sm:p-6 overflow-hidden ${sheetTransition.panelClass}`}
          >
            <div className="flex items-center justify-between pb-2.5 shrink-0">
              <div>
                <h2 className="font-display text-base font-bold text-white">Undang ke Ruang</h2>
                <p className="text-xs text-white/55">
                  Minta teman scan QR atau masukkan kode 8 karakter ini
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Tutup undangan"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="nocty-scroll-container flex-1 min-h-0 overflow-y-auto space-y-3">
              <div className="rounded-2xl bg-black/30 border border-white/[0.10] py-3 px-4 text-center">
                <p className="text-[10px] font-bold uppercase tracking-widest text-white/50">
                  Kode Ruang Nocty Twin
                </p>
                <p className="font-mono-tabular text-2xl sm:text-3xl font-extrabold tracking-[0.18em] text-white mt-0.5">
                  {formatTwinRoomCode(room.code)}
                </p>
              </div>

              <div className="flex justify-center">
                <div className="on-artwork w-40 h-40 sm:w-44 sm:h-44 rounded-2xl bg-white p-2.5 sm:p-3 flex items-center justify-center shadow-xl border border-black/10">
                  {qrSvgData ? (
                    <svg
                      viewBox={qrSvgData.viewBox}
                      role="img"
                      aria-label={`QR Code Ruang ${room.code}`}
                      shapeRendering="crispEdges"
                      className="w-full h-full"
                    >
                      <rect width="100%" height="100%" fill="#FFFFFF" />
                      <path d={qrSvgData.pathD} fill="#0B0B0D" />
                    </svg>
                  ) : (
                    <Loader2 className="w-6 h-6 text-[#0B0B0D] animate-spin" />
                  )}
                </div>
              </div>

              <div className="space-y-2 pt-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyInviteLink}
                  className={`w-full min-h-[46px] rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.96] ${
                    copiedLink
                      ? 'on-artwork bg-emerald-400 text-[#0B0B0D]'
                      : 'bg-white text-[#0B0B0D] hover:bg-white/90'
                  }`}
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-4 h-4" strokeWidth={2.4} />
                      <span>Tautan Disalin!</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="w-4 h-4" strokeWidth={2.1} />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className={`min-h-[44px] rounded-full border text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.96] ${
                      copiedInvite
                        ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300'
                        : 'bg-white/12 hover:bg-white/18 border-white/[0.16] text-white'
                    }`}
                  >
                    {copiedInvite ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-400" strokeWidth={2.2} />
                        <span>Kode Disalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" strokeWidth={2} />
                        <span>Salin Kode</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleShareInviteLink}
                    className="min-h-[44px] rounded-full bg-white/12 hover:bg-white/18 border border-white/[0.16] text-sm font-semibold text-white inline-flex items-center justify-center gap-1.5 active:scale-[0.96] transition-transform"
                  >
                    <Share2 className="w-4 h-4" strokeWidth={2} />
                    <span>Bagikan</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SHEET: PENGATURAN RUANG                                               */}
      {/* ===================================================================== */}
      {room && sheetTransition.shouldRender && renderedSheet === 'settings' && (
        <div
          className={`fixed inset-0 z-[76] bg-black/65 backdrop-blur-md flex items-end sm:items-center justify-center p-2.5 sm:p-4 ${sheetTransition.backdropClass}`}
          onClick={() => setActiveSheet('none')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`tahoe-modal-glass w-full max-w-lg max-h-[80dvh] flex flex-col rounded-[24px] p-4 sm:p-6 overflow-hidden ${sheetTransition.panelClass}`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] shrink-0">
              <div>
                <h2 className="font-display text-base font-bold text-white">Pengaturan Ruang</h2>
                <p className="text-xs text-white/55">
                  {isHost ? 'Kontrol Host & manajemen peserta' : `Host: ${hostParticipant?.name || 'Host'}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Tutup pengaturan ruang"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="nocty-scroll-container flex-1 min-h-0 overflow-y-auto pt-3.5 space-y-4">
              {isHost && (
                <>
                  <div className="space-y-2">
                    <label
                      htmlFor="twin-settings-room-name"
                      className="text-xs font-semibold text-white/80 block"
                    >
                      Ubah Nama Ruang
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="twin-settings-room-name"
                        type="text"
                        maxLength={40}
                        value={settingsNameDraft}
                        onChange={(e) => setSettingsNameDraft(e.target.value)}
                        className="flex-1 h-10 px-3.5 rounded-xl bg-black/25 border border-white/[0.12] text-sm text-white focus:outline-none focus:border-white/35"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          renameRoom(settingsNameDraft);
                          pushToast('Nama ruang diperbarui', 'success');
                        }}
                        className="h-10 px-4 rounded-xl bg-white text-[#0B0B0D] text-xs font-semibold shrink-0"
                      >
                        Simpan
                      </button>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white/[0.05] border border-white/[0.10] divide-y divide-white/[0.08]">
                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-medium text-white">
                          Tampilkan di Ruang Aktif
                        </p>
                        <p className="text-[11px] text-white/55">
                          Pengguna lain bisa menemukan ruang ini secara publik
                        </p>
                      </div>
                      <AppleSwitch
                        checked={room.settings.isPublic}
                        onToggle={() =>
                          updateRoomSettings({ isPublic: !room.settings.isPublic })
                        }
                        label="Tampilkan di Ruang Aktif"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-medium text-white">
                          Semua boleh mengatur musik
                        </p>
                        <p className="text-[11px] text-white/55">
                          Anggota bisa play, jeda, skip, dan menggeser durasi
                        </p>
                      </div>
                      <AppleSwitch
                        checked={room.settings.allowAllPlayback}
                        onToggle={() =>
                          updateRoomSettings({
                            allowAllPlayback: !room.settings.allowAllPlayback,
                          })
                        }
                        label="Semua boleh mengatur musik"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-medium text-white">
                          Anggota boleh mengusulkan lagu
                        </p>
                        <p className="text-[11px] text-white/55">
                          Izinkan peserta mengirim usulan lagu ke antrean
                        </p>
                      </div>
                      <AppleSwitch
                        checked={room.settings.allowMemberRequests}
                        onToggle={() =>
                          updateRoomSettings({
                            allowMemberRequests: !room.settings.allowMemberRequests,
                          })
                        }
                        label="Anggota boleh mengusulkan lagu"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-medium text-white">
                          Usulan masuk otomatis
                        </p>
                        <p className="text-[11px] text-white/55">
                          Tambahkan lagu usulan langsung tanpa persetujuan Host
                        </p>
                      </div>
                      <AppleSwitch
                        checked={room.settings.autoApproveRequests}
                        onToggle={() =>
                          updateRoomSettings({
                            autoApproveRequests: !room.settings.autoApproveRequests,
                          })
                        }
                        label="Usulan masuk otomatis"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white/80 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>Peserta Ruang ({room.participants.length})</span>
                  </span>
                </div>

                <div className="rounded-2xl bg-white/[0.05] border border-white/[0.10] divide-y divide-white/[0.08]">
                  {safeParticipants.map((p) => {
                    const grad = getAvatarGradient(p.avatarSeed || p.name);
                    const isMe = p.id === clientId;
                    const isOnline = isMe
                      ? connectionStatus !== 'reconnecting'
                      : p.isOnline !== false;
                    return (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative shrink-0">
                            <div
                              className={`on-artwork w-8 h-8 rounded-full bg-gradient-to-br ${grad} flex items-center justify-center text-[11px] font-bold text-white ${
                                isOnline ? '' : 'opacity-65'
                              }`}
                            >
                              {getInitials(p.name)}
                            </div>
                            <span
                              className={`on-artwork absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-[#141417] ${
                                isOnline ? 'bg-emerald-400' : 'bg-zinc-400'
                              }`}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {p.name}
                              {isMe ? ' (Kamu)' : ''}
                            </p>
                            <p className="text-[10px] text-white/50">
                              {p.isHost ? 'Host Ruang' : 'Pendengar'}
                            </p>
                          </div>
                        </div>

                        {isHost && !isMe && (
                          <button
                            type="button"
                            onClick={() => kickParticipant(p.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-[11px] font-semibold text-rose-300 shrink-0"
                          >
                            <UserMinus className="w-3 h-3" />
                            <span>Keluarkan</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {isHost && (
                <button
                  type="button"
                  onClick={regenerateRoomCode}
                  className="w-full min-h-[44px] px-4 rounded-2xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.12] flex items-center justify-between text-xs sm:text-sm font-medium text-white transition-colors"
                >
                  <span>Ganti kode ruang ({formatTwinRoomCode(room.code)})</span>
                  <RefreshCw className="w-4 h-4 text-white/70" strokeWidth={2} />
                </button>
              )}

              <div className="space-y-2 pt-1">
                {isHost && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet('none');
                      endRoom();
                    }}
                    className="w-full min-h-[46px] rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-sm font-semibold text-rose-400 transition-colors"
                  >
                    Akhiri ruang
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setActiveSheet('none');
                    leaveRoom();
                  }}
                  className="w-full min-h-[46px] rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-sm font-semibold text-rose-400 transition-colors"
                >
                  Keluar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: CAMERA QR CODE SCANNER                                         */}
      {/* ===================================================================== */}
      {sheetTransition.shouldRender && renderedSheet === 'scanner' && (
        <div
          className={`fixed inset-0 z-[78] bg-black/65 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 ${sheetTransition.backdropClass}`}
          onClick={() => setActiveSheet('none')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`tahoe-modal-glass w-full max-w-sm max-h-[80dvh] flex flex-col rounded-[24px] p-4 sm:p-6 space-y-3.5 overflow-hidden ${sheetTransition.panelClass}`}
          >
            <div className="flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-white" />
                <h2 className="font-display text-base font-bold text-white">Scan QR Code Ruang</h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Tutup pemindai QR"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative aspect-square w-full max-h-[46dvh] mx-auto rounded-2xl overflow-hidden bg-black border border-white/15 flex items-center justify-center">
              {scannerError ? (
                <p className="text-xs text-white/75 text-center px-5 leading-relaxed">
                  {scannerError}
                </p>
              ) : (
                <>
                  <video
                    ref={scannerVideoRef}
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-10 rounded-2xl border-2 border-white/75 shadow-[0_0_0_9999px_rgba(0,0,0,0.4)]" />
                </>
              )}
              <canvas ref={scannerCanvasRef} className="hidden" />
            </div>

            <p className="text-[11px] text-white/55 text-center shrink-0">
              Arahkan kamera ke QR Code undangan Nocty Twin milik temanmu.
            </p>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: CETAK STRUK MOMEN TWIN (9:16 RECEIPT EXPORT)                   */}
      {/* ===================================================================== */}
      {room && sheetTransition.shouldRender && renderedSheet === 'receipt' && (
        <div
          className={`fixed inset-0 z-[78] bg-black/65 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 ${sheetTransition.backdropClass}`}
          onClick={() => setActiveSheet('none')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`tahoe-modal-glass w-full max-w-sm max-h-[80dvh] flex flex-col rounded-[24px] p-4 sm:p-6 space-y-3 shadow-2xl overflow-hidden ${sheetTransition.panelClass}`}
          >
            <div className="flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Struk Momen Twin (9:16)
                </h3>
                <p className="text-xs text-white/55">Siap dibagikan ke Story</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                aria-label="Tutup preview struk"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="nocty-scroll-container flex-1 min-h-0 overflow-y-auto space-y-3 py-0.5">
              <div className="flex flex-wrap gap-1.5 justify-center">
                {TWIN_BADGES.map((option) => {
                  const meta = TWIN_BADGE_META[option];
                  const active = receiptBadge === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => {
                        setReceiptBadge(option);
                        void generateReceiptPoster(option);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors ${
                        active
                          ? 'bg-white text-[#0B0B0D]'
                          : 'bg-white/[0.08] text-white/80 hover:bg-white/[0.14]'
                      }`}
                    >
                      <AppleEmoji unified={meta.unified} size={13} />
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mx-auto w-[168px] sm:w-[196px] aspect-[9/16] rounded-2xl overflow-hidden bg-black/50 border border-white/[0.12] flex items-center justify-center shadow-2xl">
                {isRenderingReceipt || !receiptDataUrl ? (
                  <Loader2 className="w-6 h-6 text-white/75 animate-spin" />
                ) : (
                  <img
                    src={receiptDataUrl}
                    alt="Nocty Twin Music Receipt"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            </div>

            <div className="space-y-2 shrink-0 pt-1">
              <button
                type="button"
                disabled={isRenderingReceipt || !receiptBlob}
                onClick={handleShareReceipt}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 rounded-full bg-white text-[#0B0B0D] hover:bg-white/90 disabled:opacity-45 text-sm font-semibold transition-colors"
              >
                <Share2 className="w-4 h-4" strokeWidth={2} />
                <span>Bagikan ke Story</span>
              </button>

              <button
                type="button"
                disabled={isRenderingReceipt || !receiptBlob}
                onClick={handleDownloadReceipt}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 rounded-full bg-white/10 hover:bg-white/15 border border-white/[0.12] disabled:opacity-45 text-sm font-medium text-white transition-colors"
              >
                <Download className="w-4 h-4" strokeWidth={1.9} />
                <span>Download PNG</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
