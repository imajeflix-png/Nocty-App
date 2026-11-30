import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Track } from '../types/music';
import {
  normalizeTwinRoomCode,
  type TwinClientEvent,
  type TwinParticipant,
  type TwinPublicRoomSummary,
  type TwinRoomSettings,
  type TwinRoomState,
  type TwinServerEvent,
} from '../types/twin';
import { triggerHaptic } from '../utils/haptics';
import { usePlayer } from './PlayerContext';
import { useSettings } from './SettingsContext';

const CLIENT_ID_STORAGE_KEY = 'nocty_twin_client_id_v1';
const USERNAME_STORAGE_KEY = 'nocty_twin_username_v1';
const ACTIVE_ROOM_STORAGE_KEY = 'nocty_twin_active_room_v1';

export interface TwinFloatingPulse {
  id: number;
  unified: string;
  senderName: string;
  leftPercent: number;
  size: number;
}

export type TwinConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting';

interface TwinContextValue {
  clientId: string;
  userName: string;
  setUserName: (name: string) => void;
  room: TwinRoomState | null;
  connectionStatus: TwinConnectionStatus;
  publicRooms: TwinPublicRoomSummary[];
  isLoadingPublicRooms: boolean;
  refreshPublicRooms: () => Promise<void>;
  isHost: boolean;
  canControlPlayback: boolean;
  canRequestTracks: boolean;
  currentParticipant: TwinParticipant | null;
  floatingPulses: TwinFloatingPulse[];
  activeHeartTapByParticipantId: Record<string, number>;
  pendingJoinCode: string;
  setPendingJoinCode: (code: string) => void;
  createRoom: (roomName?: string, isPublic?: boolean) => void;
  joinRoom: (code: string, customUserName?: string) => void;
  leaveRoom: () => void;
  endRoom: () => void;
  renameRoom: (name: string) => void;
  updateRoomSettings: (patch: Partial<TwinRoomSettings>) => void;
  kickParticipant: (targetId: string) => void;
  regenerateRoomCode: () => void;
  addTrackToRoom: (track: Track) => void;
  approveQueueRequest: (itemId: string) => void;
  rejectQueueRequest: (itemId: string) => void;
  removeQueueItem: (itemId: string) => void;
  playNextInRoom: () => void;
  syncTogglePlayPause: () => void;
  syncSeekTo: (seconds: number) => void;
  syncPlayTrack: (track: Track, positionSec?: number) => void;
  sendChatMessage: (text: string) => void;
  sendTapPulse: (unified?: string) => void;
}

const TwinContext = createContext<TwinContextValue | null>(null);

function getOrCreateClientId(): string {
  try {
    const existing = sessionStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing) return existing;
    const created = `twin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(CLIENT_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return `twin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

function loadSavedUserName(): string {
  try {
    const saved = localStorage.getItem(USERNAME_STORAGE_KEY);
    return saved && saved.trim() ? saved.trim() : 'Pendengar Nocty';
  } catch {
    return 'Pendengar Nocty';
  }
}

function buildTwinWsUrl(): string {
  const envBase = (import.meta.env.VITE_API_BASE || '').trim();
  if (envBase) {
    try {
      const u = new URL(envBase);
      u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
      u.pathname = '/ws/twin';
      u.search = '';
      return u.toString();
    } catch {
      // Fallback to current origin
    }
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/twin`;
}

export const TwinProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    playTrackAtTime,
    togglePlayPause,
    seekTo,
    playNext,
    registerTracks,
    setIsTwinModalOpen,
    pushToast,
  } = usePlayer();
  const { settings } = useSettings();

  const [clientId] = useState<string>(() => getOrCreateClientId());
  const [userName, setUserNameState] = useState<string>(() => loadSavedUserName());
  const [room, setRoom] = useState<TwinRoomState | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<TwinConnectionStatus>('idle');
  const [publicRooms, setPublicRooms] = useState<TwinPublicRoomSummary[]>([]);
  const [isLoadingPublicRooms, setIsLoadingPublicRooms] = useState(false);
  const [floatingPulses, setFloatingPulses] = useState<TwinFloatingPulse[]>([]);
  const [activeHeartTapByParticipantId, setActiveHeartTapByParticipantId] = useState<
    Record<string, number>
  >({});
  const heartTapTimersRef = useRef<Record<string, number>>({});
  const [pendingJoinCode, setPendingJoinCode] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return normalizeTwinRoomCode(params.get('twin') || '');
    } catch {
      return '';
    }
  });

  const wsRef = useRef<WebSocket | null>(null);
  const queuedEventsRef = useRef<TwinClientEvent[]>([]);
  const reconnectTimerRef = useRef<number | null>(null);
  const heartbeatTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const shouldKeepConnectedRef = useRef<boolean>(false);
  const activeRoomCodeRef = useRef<string | null>(null);
  const remoteSyncCooldownUntilRef = useRef<number>(0);
  const lastRemoteTrackIdRef = useRef<string | null>(null);
  const lastRemotePlayingRef = useRef<boolean | null>(null);
  const lastPulseToastAtRef = useRef<number>(0);

  const userNameRef = useRef(userName);
  userNameRef.current = userName;
  const currentTrackRef = useRef(currentTrack);
  currentTrackRef.current = currentTrack;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;
  const roomRef = useRef(room);
  roomRef.current = room;
  const twinNotificationsRef = useRef(settings.twinNotificationsEnabled);
  twinNotificationsRef.current = settings.twinNotificationsEnabled;

  const setUserName = useCallback((name: string) => {
    const trimmed = name.slice(0, 28);
    setUserNameState(trimmed);
    try {
      localStorage.setItem(USERNAME_STORAGE_KEY, trimmed);
    } catch {
      // Ignore storage error
    }
  }, []);

  const spawnFloatingPulse = useCallback((unified: string, senderName = 'Twin') => {
    const id = Date.now() + Math.floor(Math.random() * 10000);
    const leftPercent = 12 + Math.random() * 76;
    const size = 28 + Math.floor(Math.random() * 14);
    setFloatingPulses((prev) => [...prev.slice(-16), { id, unified, senderName, leftPercent, size }]);
    window.setTimeout(() => {
      setFloatingPulses((prev) => prev.filter((p) => p.id !== id));
    }, 2300);
  }, []);

  const markParticipantHeartTap = useCallback((participantId: string) => {
    if (!participantId) return;
    const expiresAt = Date.now() + 2400;
    setActiveHeartTapByParticipantId((prev) => ({
      ...prev,
      [participantId]: expiresAt,
    }));
    const existingTimer = heartTapTimersRef.current[participantId];
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
    }
    heartTapTimersRef.current[participantId] = window.setTimeout(() => {
      setActiveHeartTapByParticipantId((prev) => {
        if (!(participantId in prev)) return prev;
        const next = { ...prev };
        delete next[participantId];
        return next;
      });
      delete heartTapTimersRef.current[participantId];
    }, 2400);
  }, []);

  const applyRemoteRoomPlayback = useCallback(
    (incoming: TwinRoomState) => {
      const targetTrack = incoming.currentTrack;
      if (!targetTrack) return;

      registerTracks([targetTrack]);

      const elapsedSinceUpdate = incoming.isPlaying
        ? Math.max(0, (Date.now() - incoming.positionUpdatedAt) / 1000)
        : 0;
      const targetPos = Math.max(
        0,
        targetTrack.duration > 0
          ? Math.min(targetTrack.duration, incoming.positionSec + elapsedSinceUpdate)
          : incoming.positionSec + elapsedSinceUpdate
      );

      const localTrackId = currentTrackRef.current?.id || null;
      const localPlaying = isPlayingRef.current;
      const localTime = currentTimeRef.current;

      const trackChanged = localTrackId !== targetTrack.id;
      const playStateChanged = localPlaying !== incoming.isPlaying;
      const driftSec = Math.abs(localTime - targetPos);

      if (trackChanged) {
        remoteSyncCooldownUntilRef.current = Date.now() + 1600;
        lastRemoteTrackIdRef.current = targetTrack.id;
        lastRemotePlayingRef.current = incoming.isPlaying;
        playTrackAtTime(targetTrack, targetPos);
        if (!incoming.isPlaying) {
          window.setTimeout(() => {
            if (isPlayingRef.current) {
              remoteSyncCooldownUntilRef.current = Date.now() + 900;
              togglePlayPause();
            }
          }, 350);
        }
        return;
      }

      if (playStateChanged) {
        remoteSyncCooldownUntilRef.current = Date.now() + 1100;
        lastRemotePlayingRef.current = incoming.isPlaying;
        if (driftSec > 1.8) {
          seekTo(targetPos);
        }
        togglePlayPause();
        return;
      }

      if (driftSec > 2.8) {
        remoteSyncCooldownUntilRef.current = Date.now() + 900;
        seekTo(targetPos);
      }
    },
    [playTrackAtTime, registerTracks, seekTo, togglePlayPause]
  );

  const connectWebSocket = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    shouldKeepConnectedRef.current = true;
    setConnectionStatus((prev) => (prev === 'idle' ? 'connecting' : 'reconnecting'));

    const ws = new WebSocket(buildTwinWsUrl());
    wsRef.current = ws;

    ws.onopen = () => {
      reconnectAttemptRef.current = 0;
      setConnectionStatus('connected');

      // Re-join room after reconnect if we had an active room code
      const activeCode = activeRoomCodeRef.current;
      const hasQueuedJoinOrCreate = queuedEventsRef.current.some(
        (ev) => ev.type === 'room:join' || ev.type === 'room:create'
      );
      if (activeCode && !hasQueuedJoinOrCreate) {
        ws.send(
          JSON.stringify({
            type: 'room:join',
            clientId,
            userName: userNameRef.current.trim() || 'Pendengar Nocty',
            code: activeCode,
          } satisfies TwinClientEvent)
        );
      }

      while (queuedEventsRef.current.length > 0 && ws.readyState === WebSocket.OPEN) {
        const nextEv = queuedEventsRef.current.shift();
        if (nextEv) {
          ws.send(JSON.stringify(nextEv));
        }
      }

      if (heartbeatTimerRef.current !== null) {
        window.clearInterval(heartbeatTimerRef.current);
      }
      heartbeatTimerRef.current = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' } satisfies TwinClientEvent));
        }
      }, 20000);
    };

    ws.onmessage = (event) => {
      let data: TwinServerEvent;
      try {
        data = JSON.parse(String(event.data)) as TwinServerEvent;
      } catch {
        return;
      }

      if (data.type === 'room:state') {
        const nextRoom = data.room;
        activeRoomCodeRef.current = nextRoom.code;
        try {
          sessionStorage.setItem(ACTIVE_ROOM_STORAGE_KEY, nextRoom.code);
        } catch {
          // ignore
        }
        setRoom(nextRoom);

        // Apply remote playback only when non-host OR when track/state came from someone else
        const isSelfHost = nextRoom.hostId === clientId;
        const shouldApplyRemote =
          !isSelfHost ||
          nextRoom.settings.allowAllPlayback ||
          lastRemoteTrackIdRef.current !== (nextRoom.currentTrack?.id || null);

        if (shouldApplyRemote && Date.now() >= remoteSyncCooldownUntilRef.current) {
          applyRemoteRoomPlayback(nextRoom);
        } else if (nextRoom.currentTrack) {
          lastRemoteTrackIdRef.current = nextRoom.currentTrack.id;
        }
        return;
      }

      if (data.type === 'room:closed') {
        activeRoomCodeRef.current = null;
        try {
          sessionStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
        } catch {
          // ignore
        }
        setRoom(null);
        pushToast(data.message || 'Sesi Nocty Twin berakhir', 'info');
        return;
      }

      if (data.type === 'pulse:broadcast') {
        spawnFloatingPulse(data.unified, data.senderName);
        markParticipantHeartTap(data.senderId);
        if (twinNotificationsRef.current) {
          triggerHaptic(30);
          const now = Date.now();
          if (now - lastPulseToastAtRef.current > 3500) {
            lastPulseToastAtRef.current = now;
            pushToast(`${data.senderName} mengirim Tap Heart!`, 'info');
          }
        }
        return;
      }

      if (data.type === 'error') {
        pushToast(data.message || 'Terjadi kendala pada ruang Nocty Twin', 'info');
      }
    };

    ws.onclose = () => {
      if (heartbeatTimerRef.current !== null) {
        window.clearInterval(heartbeatTimerRef.current);
        heartbeatTimerRef.current = null;
      }
      wsRef.current = null;

      if (!shouldKeepConnectedRef.current || !activeRoomCodeRef.current) {
        setConnectionStatus('idle');
        return;
      }

      setConnectionStatus('reconnecting');
      const delay = Math.min(8000, 900 * Math.pow(1.6, reconnectAttemptRef.current));
      reconnectAttemptRef.current += 1;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      reconnectTimerRef.current = window.setTimeout(() => {
        connectWebSocket();
      }, delay);
    };
  }, [applyRemoteRoomPlayback, clientId, markParticipantHeartTap, pushToast, spawnFloatingPulse]);

  const sendEvent = useCallback(
    (event: TwinClientEvent) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify(event));
        return;
      }
      queuedEventsRef.current.push(event);
      connectWebSocket();
    },
    [connectWebSocket]
  );

  const refreshPublicRooms = useCallback(async () => {
    setIsLoadingPublicRooms(true);
    try {
      const resp = await fetch('/api/twin/rooms');
      if (!resp.ok) {
        setPublicRooms([]);
        return;
      }
      const data = (await resp.json()) as { rooms?: TwinPublicRoomSummary[] };
      setPublicRooms(Array.isArray(data.rooms) ? data.rooms : []);
    } catch {
      setPublicRooms([]);
    } finally {
      setIsLoadingPublicRooms(false);
    }
  }, []);

  // Auto-join from ?twin=CODE URL or restore session room after reload
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlCode = normalizeTwinRoomCode(params.get('twin') || '');
      if (urlCode) {
        setPendingJoinCode(urlCode);
        setIsTwinModalOpen(true);
        sendEvent({
          type: 'room:join',
          clientId,
          userName: userNameRef.current.trim() || 'Teman Nocty',
          code: urlCode,
        });
        return;
      }

      const savedRoomCode = normalizeTwinRoomCode(
        sessionStorage.getItem(ACTIVE_ROOM_STORAGE_KEY) || ''
      );
      if (savedRoomCode) {
        activeRoomCodeRef.current = savedRoomCode;
        sendEvent({
          type: 'room:join',
          clientId,
          userName: userNameRef.current.trim() || 'Pendengar Nocty',
          code: savedRoomCode,
        });
      }
    } catch {
      // Ignore URL/sessionStorage errors
    }
  }, [clientId, sendEvent, setIsTwinModalOpen]);

  useEffect(() => {
    return () => {
      shouldKeepConnectedRef.current = false;
      if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current);
      if (heartbeatTimerRef.current !== null) window.clearInterval(heartbeatTimerRef.current);
      Object.values(heartTapTimersRef.current).forEach((timerId) => window.clearTimeout(timerId));
      heartTapTimersRef.current = {};
      wsRef.current?.close();
    };
  }, []);

  // Sync local host/authorized playback changes back to room automatically (loop-guarded)
  useEffect(() => {
    const activeRoom = roomRef.current;
    if (!activeRoom) return;
    const isSelfHost = activeRoom.hostId === clientId;
    if (!isSelfHost && !activeRoom.settings.allowAllPlayback) return;
    if (Date.now() < remoteSyncCooldownUntilRef.current) return;

    const localId = currentTrack?.id || null;
    const roomTrackId = activeRoom.currentTrack?.id || null;
    if (localId && (localId !== roomTrackId || isPlaying !== activeRoom.isPlaying)) {
      sendEvent({
        type: 'playback:sync',
        clientId,
        track: currentTrack,
        isPlaying,
        positionSec: currentTimeRef.current,
      });
    }
  }, [clientId, currentTrack, isPlaying, sendEvent]);

  const isHost = Boolean(room && room.hostId === clientId);
  const canControlPlayback = Boolean(room && (isHost || room.settings.allowAllPlayback));
  const canRequestTracks = Boolean(room && (isHost || room.settings.allowMemberRequests));
  const currentParticipant = useMemo(
    () => room?.participants.find((p) => p.id === clientId) || null,
    [clientId, room]
  );

  const createRoom = useCallback(
    (roomName?: string, isPublic = true) => {
      const cleanName = userNameRef.current.trim() || 'Pendengar Nocty';
      remoteSyncCooldownUntilRef.current = Date.now() + 1200;
      sendEvent({
        type: 'room:create',
        clientId,
        userName: cleanName,
        roomName: roomName?.trim() || `Ruang ${cleanName}`,
        initialTrack: currentTrackRef.current,
        isPlaying: isPlayingRef.current,
        positionSec: currentTimeRef.current,
        isPublic,
      });
    },
    [clientId, sendEvent]
  );

  const joinRoom = useCallback(
    (code: string, customUserName?: string) => {
      const normalized = normalizeTwinRoomCode(code);
      if (normalized.length < 4) {
        pushToast('Masukkan kode ruang 8 karakter yang valid', 'info');
        return;
      }
      if (customUserName && customUserName.trim()) {
        setUserName(customUserName.trim());
      }
      const effectiveName = (customUserName || userNameRef.current).trim() || 'Teman Nocty';
      sendEvent({
        type: 'room:join',
        clientId,
        userName: effectiveName,
        code: normalized,
      });
    },
    [clientId, pushToast, sendEvent, setUserName]
  );

  const leaveRoom = useCallback(() => {
    shouldKeepConnectedRef.current = false;
    activeRoomCodeRef.current = null;
    try {
      sessionStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
    } catch {
      // ignore
    }
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'room:leave', clientId } satisfies TwinClientEvent));
      wsRef.current.close();
    }
    setRoom(null);
    setConnectionStatus('idle');
    pushToast('Kamu keluar dari ruang Nocty Twin', 'info');
  }, [clientId, pushToast]);

  const endRoom = useCallback(() => {
    shouldKeepConnectedRef.current = false;
    activeRoomCodeRef.current = null;
    try {
      sessionStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
    } catch {
      // ignore
    }
    sendEvent({ type: 'room:end', clientId });
    setRoom(null);
    setConnectionStatus('idle');
  }, [clientId, sendEvent]);

  const renameRoom = useCallback(
    (name: string) => {
      const cleaned = name.trim();
      if (!cleaned) return;
      sendEvent({ type: 'room:rename', clientId, name: cleaned });
    },
    [clientId, sendEvent]
  );

  const updateRoomSettings = useCallback(
    (patch: Partial<TwinRoomSettings>) => {
      sendEvent({ type: 'room:update-settings', clientId, settings: patch });
    },
    [clientId, sendEvent]
  );

  const kickParticipant = useCallback(
    (targetId: string) => {
      sendEvent({ type: 'room:kick', clientId, targetId });
    },
    [clientId, sendEvent]
  );

  const regenerateRoomCode = useCallback(() => {
    sendEvent({ type: 'room:regenerate-code', clientId });
    pushToast('Kode ruang baru berhasil dibuat', 'success');
  }, [clientId, pushToast, sendEvent]);

  const addTrackToRoom = useCallback(
    (track: Track) => {
      registerTracks([track]);
      sendEvent({ type: 'queue:add', clientId, track });
      if (isHost || roomRef.current?.settings.autoApproveRequests) {
        pushToast(`"${track.title}" ditambahkan ke antrean ruang`, 'success');
      } else {
        pushToast(`Usulan "${track.title}" dikirim ke Host`, 'success');
      }
    },
    [clientId, isHost, pushToast, registerTracks, sendEvent]
  );

  const approveQueueRequest = useCallback(
    (itemId: string) => {
      sendEvent({ type: 'queue:approve', clientId, itemId });
    },
    [clientId, sendEvent]
  );

  const rejectQueueRequest = useCallback(
    (itemId: string) => {
      sendEvent({ type: 'queue:reject', clientId, itemId });
    },
    [clientId, sendEvent]
  );

  const removeQueueItem = useCallback(
    (itemId: string) => {
      sendEvent({ type: 'queue:remove', clientId, itemId });
    },
    [clientId, sendEvent]
  );

  const playNextInRoom = useCallback(() => {
    const active = roomRef.current;
    if (!active) return;
    if (!isHost && !active.settings.allowAllPlayback) {
      pushToast('Hanya Host yang dapat mengganti lagu', 'info');
      return;
    }
    if (active.queue.length > 0) {
      sendEvent({ type: 'queue:play-next', clientId });
      return;
    }
    playNext();
  }, [clientId, isHost, playNext, pushToast, sendEvent]);

  const syncTogglePlayPause = useCallback(() => {
    const active = roomRef.current;
    if (!active) {
      togglePlayPause();
      return;
    }
    if (!isHost && !active.settings.allowAllPlayback) {
      pushToast('Hanya Host yang dapat mengatur pemutaran', 'info');
      return;
    }
    const nextPlaying = !isPlayingRef.current;
    remoteSyncCooldownUntilRef.current = Date.now() + 900;
    togglePlayPause();
    sendEvent({
      type: 'playback:sync',
      clientId,
      track: currentTrackRef.current || active.currentTrack,
      isPlaying: nextPlaying,
      positionSec: currentTimeRef.current,
    });
  }, [clientId, isHost, pushToast, sendEvent, togglePlayPause]);

  const syncSeekTo = useCallback(
    (seconds: number) => {
      const active = roomRef.current;
      if (!active) {
        seekTo(seconds);
        return;
      }
      if (!isHost && !active.settings.allowAllPlayback) {
        pushToast('Hanya Host yang dapat menggeser durasi lagu', 'info');
        return;
      }
      remoteSyncCooldownUntilRef.current = Date.now() + 900;
      seekTo(seconds);
      sendEvent({
        type: 'playback:sync',
        clientId,
        track: currentTrackRef.current || active.currentTrack,
        isPlaying: isPlayingRef.current,
        positionSec: seconds,
      });
    },
    [clientId, isHost, pushToast, seekTo, sendEvent]
  );

  const syncPlayTrack = useCallback(
    (track: Track, positionSec = 0) => {
      const active = roomRef.current;
      registerTracks([track]);
      if (!active) {
        playTrackAtTime(track, positionSec);
        return;
      }
      if (!isHost && !active.settings.allowAllPlayback) {
        pushToast('Hanya Host yang dapat langsung memutar lagu', 'info');
        return;
      }
      remoteSyncCooldownUntilRef.current = Date.now() + 1400;
      playTrackAtTime(track, positionSec);
      sendEvent({
        type: 'playback:sync',
        clientId,
        track,
        isPlaying: true,
        positionSec,
        forceTrackChange: true,
      });
    },
    [clientId, isHost, playTrackAtTime, pushToast, registerTracks, sendEvent]
  );

  const sendChatMessage = useCallback(
    (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      sendEvent({ type: 'chat:send', clientId, text: cleaned });
    },
    [clientId, sendEvent]
  );

  const sendTapPulse = useCallback(
    (unified = '2764-fe0f') => {
      triggerHaptic(18);
      spawnFloatingPulse(unified, userNameRef.current || 'Kamu');
      markParticipantHeartTap(clientId);
      sendEvent({ type: 'pulse:send', clientId, unified });
    },
    [clientId, markParticipantHeartTap, sendEvent, spawnFloatingPulse]
  );

  const value = useMemo<TwinContextValue>(
    () => ({
      clientId,
      userName,
      setUserName,
      room,
      connectionStatus,
      publicRooms,
      isLoadingPublicRooms,
      refreshPublicRooms,
      isHost,
      canControlPlayback,
      canRequestTracks,
      currentParticipant,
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
      sendTapPulse,
    }),
    [
      activeHeartTapByParticipantId,
      addTrackToRoom,
      approveQueueRequest,
      canControlPlayback,
      canRequestTracks,
      clientId,
      connectionStatus,
      createRoom,
      currentParticipant,
      endRoom,
      floatingPulses,
      isHost,
      isLoadingPublicRooms,
      joinRoom,
      kickParticipant,
      leaveRoom,
      pendingJoinCode,
      playNextInRoom,
      publicRooms,
      refreshPublicRooms,
      regenerateRoomCode,
      rejectQueueRequest,
      removeQueueItem,
      renameRoom,
      room,
      sendChatMessage,
      sendTapPulse,
      setUserName,
      syncPlayTrack,
      syncSeekTo,
      syncTogglePlayPause,
      updateRoomSettings,
      userName,
    ]
  );

  return <TwinContext.Provider value={value}>{children}</TwinContext.Provider>;
};

export function useTwin(): TwinContextValue {
  const ctx = useContext(TwinContext);
  if (!ctx) {
    throw new Error('useTwin harus digunakan di dalam TwinProvider');
  }
  return ctx;
}
