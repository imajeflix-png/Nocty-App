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
const LOCAL_ROOMS_CACHE_KEY = 'nocty_twin_rooms_cache_v1';
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_LOCAL_MESSAGES = 80;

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
  isCreatingRoom: boolean;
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

function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function generateTwinRoomCode(existingCodes?: Set<string>): string {
  for (let attempt = 0; attempt < 30; attempt++) {
    let suffix = '';
    for (let i = 0; i < 5; i++) {
      suffix += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
    }
    const code = `NCT${suffix}`;
    if (!existingCodes || !existingCodes.has(code)) return code;
  }
  return `NCT${String(Math.floor(10000 + Math.random() * 89999))}`;
}

function loadCachedRooms(): Record<string, TwinRoomState> {
  try {
    const raw = localStorage.getItem(LOCAL_ROOMS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, TwinRoomState>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveCachedRoom(room: TwinRoomState): void {
  try {
    const map = loadCachedRooms();
    map[room.code] = room;
    // Keep cache bounded to 10 most recent rooms
    const entries = Object.entries(map)
      .sort(([, a], [, b]) => (b.createdAt || 0) - (a.createdAt || 0))
      .slice(0, 10);
    localStorage.setItem(LOCAL_ROOMS_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage error
  }
}

function removeCachedRoom(code: string): void {
  try {
    const map = loadCachedRooms();
    if (code in map) {
      delete map[code];
      localStorage.setItem(LOCAL_ROOMS_CACHE_KEY, JSON.stringify(map));
    }
  } catch {
    // Ignore storage error
  }
}

function getCachedPublicRoomSummaries(): TwinPublicRoomSummary[] {
  const map = loadCachedRooms();
  const cutoff = Date.now() - 12 * 60 * 60 * 1000;
  return Object.values(map)
    .filter((r) => r.settings?.isPublic && r.participants.length > 0 && r.positionUpdatedAt > cutoff)
    .map((r) => {
      const host = r.participants.find((p) => p.id === r.hostId);
      return {
        code: r.code,
        name: r.name,
        hostName: host?.name || 'Host',
        participantCount: r.participants.length,
        currentTrackTitle: r.currentTrack?.title,
        currentTrackArtist: r.currentTrack?.artist,
        currentTrackCover: r.currentTrack?.coverUrl,
      };
    });
}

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
  const [isCreatingRoom, setIsCreatingRoom] = useState<boolean>(false);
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
  const createRoomTimerRef = useRef<number | null>(null);
  const isCreatingRoomRef = useRef<boolean>(false);
  const wsEverOpenedRef = useRef<boolean>(false);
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

  const commitRoomState = useCallback((nextRoom: TwinRoomState) => {
    activeRoomCodeRef.current = nextRoom.code;
    try {
      sessionStorage.setItem(ACTIVE_ROOM_STORAGE_KEY, nextRoom.code);
    } catch {
      // Ignore sessionStorage error
    }
    saveCachedRoom(nextRoom);
    setRoom(nextRoom);
  }, []);

  const updateLocalRoom = useCallback(
    (updater: (prev: TwinRoomState) => TwinRoomState) => {
      setRoom((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (next.code !== prev.code) {
          removeCachedRoom(prev.code);
          activeRoomCodeRef.current = next.code;
          try {
            sessionStorage.setItem(ACTIVE_ROOM_STORAGE_KEY, next.code);
          } catch {
            // ignore
          }
        }
        saveCachedRoom(next);
        return next;
      });
    },
    []
  );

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

    let ws: WebSocket;
    try {
      ws = new WebSocket(buildTwinWsUrl());
    } catch {
      wsRef.current = null;
      setConnectionStatus('idle');
      return;
    }
    wsRef.current = ws;

    ws.onopen = () => {
      wsEverOpenedRef.current = true;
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
        if (activeRoomCodeRef.current && activeRoomCodeRef.current !== nextRoom.code) {
          removeCachedRoom(activeRoomCodeRef.current);
        }
        commitRoomState(nextRoom);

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
        const closedCode = data.code || activeRoomCodeRef.current || '';
        // If server doesn't have the room yet while we have a local host room active, preserve local room mode
        if (data.reason === 'not_found' && roomRef.current && roomRef.current.hostId === clientId) {
          return;
        }
        activeRoomCodeRef.current = null;
        if (closedCode) removeCachedRoom(closedCode);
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

      // If WebSocket server is unavailable in static/APK mode, remain cleanly in local room mode after 1 retry
      if (!wsEverOpenedRef.current && reconnectAttemptRef.current >= 1) {
        queuedEventsRef.current = [];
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
  }, [applyRemoteRoomPlayback, clientId, commitRoomState, markParticipantHeartTap, pushToast, spawnFloatingPulse]);

  const sendEvent = useCallback(
    (event: TwinClientEvent) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify(event));
        return true;
      }
      queuedEventsRef.current.push(event);
      connectWebSocket();
      return false;
    },
    [connectWebSocket]
  );

  const refreshPublicRooms = useCallback(async () => {
    setIsLoadingPublicRooms(true);
    const cached = getCachedPublicRoomSummaries();
    try {
      const resp = await fetch('/api/twin/rooms');
      if (!resp.ok) {
        setPublicRooms(cached);
        return;
      }
      const data = (await resp.json()) as { rooms?: TwinPublicRoomSummary[] };
      const remote = Array.isArray(data.rooms) ? data.rooms : [];
      const seen = new Set(remote.map((r) => r.code));
      const merged = [...remote, ...cached.filter((c) => !seen.has(c.code))];
      setPublicRooms(merged);
    } catch {
      setPublicRooms(cached);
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
        const cached = loadCachedRooms()[urlCode];
        if (cached) {
          commitRoomState(cached);
        }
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
        const cached = loadCachedRooms()[savedRoomCode];
        if (cached) {
          commitRoomState(cached);
        }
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
  }, [clientId, commitRoomState, sendEvent, setIsTwinModalOpen]);

  useEffect(() => {
    return () => {
      shouldKeepConnectedRef.current = false;
      if (createRoomTimerRef.current !== null) window.clearTimeout(createRoomTimerRef.current);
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
      updateLocalRoom((prev) => ({
        ...prev,
        currentTrack: currentTrack,
        isPlaying,
        positionSec: currentTimeRef.current,
        positionUpdatedAt: Date.now(),
      }));
      sendEvent({
        type: 'playback:sync',
        clientId,
        track: currentTrack,
        isPlaying,
        positionSec: currentTimeRef.current,
      });
    }
  }, [clientId, currentTrack, isPlaying, sendEvent, updateLocalRoom]);

  const isHost = Boolean(room && room.hostId === clientId);
  const canControlPlayback = Boolean(room && (isHost || room.settings.allowAllPlayback));
  const canRequestTracks = Boolean(room && (isHost || room.settings.allowMemberRequests));
  const currentParticipant = useMemo(
    () => room?.participants.find((p) => p.id === clientId) || null,
    [clientId, room]
  );

  const createRoom = useCallback(
    (roomName?: string, isPublic = true) => {
      if (isCreatingRoomRef.current) return;
      isCreatingRoomRef.current = true;
      setIsCreatingRoom(true);

      const cleanName = userNameRef.current.trim() || 'Pendengar Nocty';
      const resolvedRoomName = (roomName?.trim() || `Ruang ${cleanName}`).slice(0, 40);
      const cached = loadCachedRooms();
      const existingCodes = new Set(Object.keys(cached));
      const code = generateTwinRoomCode(existingCodes);
      const now = Date.now();
      const initialTrack = currentTrackRef.current;

      const createdRoom: TwinRoomState = {
        code,
        name: resolvedRoomName,
        hostId: clientId,
        createdAt: now,
        participants: [
          {
            id: clientId,
            name: cleanName,
            avatarSeed: cleanName,
            isHost: true,
            joinedAt: now,
            isOnline: true,
            lastSeenAt: now,
          },
        ],
        currentTrack: initialTrack,
        isPlaying: Boolean(isPlayingRef.current && initialTrack),
        positionSec: currentTimeRef.current,
        positionUpdatedAt: now,
        queue: [],
        pendingRequests: [],
        messages: [
          {
            id: makeLocalId('sys'),
            senderId: 'system',
            senderName: 'Nocty Twin',
            text: `${cleanName} membuka ${resolvedRoomName}`,
            type: 'system',
            createdAt: now,
          },
        ],
        settings: {
          isPublic,
          allowAllPlayback: false,
          allowMemberRequests: true,
          autoApproveRequests: false,
        },
      };

      remoteSyncCooldownUntilRef.current = now + 1200;
      queuedEventsRef.current = [];
      reconnectAttemptRef.current = 0;

      if (createRoomTimerRef.current !== null) {
        window.clearTimeout(createRoomTimerRef.current);
      }

      createRoomTimerRef.current = window.setTimeout(() => {
        createRoomTimerRef.current = null;
        isCreatingRoomRef.current = false;
        setIsCreatingRoom(false);
        commitRoomState(createdRoom);
        pushToast(`${resolvedRoomName} siap (${code})`, 'success');
        sendEvent({
          type: 'room:create',
          clientId,
          userName: cleanName,
          roomName: resolvedRoomName,
          initialTrack,
          isPlaying: isPlayingRef.current,
          positionSec: currentTimeRef.current,
          isPublic,
        });
      }, 150);
    },
    [clientId, commitRoomState, pushToast, sendEvent]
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

      const cached = loadCachedRooms()[normalized];
      if (cached) {
        const now = Date.now();
        const existing = cached.participants.find((p) => p.id === clientId);
        const nextParticipants = existing
          ? cached.participants.map((p) =>
              p.id === clientId
                ? { ...p, name: effectiveName, avatarSeed: effectiveName, isOnline: true, lastSeenAt: now }
                : p
            )
          : [
              ...cached.participants,
              {
                id: clientId,
                name: effectiveName,
                avatarSeed: effectiveName,
                isHost: cached.hostId === clientId,
                joinedAt: now,
                isOnline: true,
                lastSeenAt: now,
              },
            ];
        const nextMessages = existing
          ? cached.messages
          : [
              ...cached.messages.slice(-(MAX_LOCAL_MESSAGES - 1)),
              {
                id: makeLocalId('sys'),
                senderId: 'system' as const,
                senderName: 'Nocty Twin',
                text: `${effectiveName} bergabung ke ruang`,
                type: 'system' as const,
                createdAt: now,
              },
            ];
        commitRoomState({
          ...cached,
          participants: nextParticipants,
          messages: nextMessages,
        });
      }

      sendEvent({
        type: 'room:join',
        clientId,
        userName: effectiveName,
        code: normalized,
      });
    },
    [clientId, commitRoomState, pushToast, sendEvent, setUserName]
  );

  const leaveRoom = useCallback(() => {
    shouldKeepConnectedRef.current = false;
    const prevCode = activeRoomCodeRef.current;
    activeRoomCodeRef.current = null;
    if (prevCode) {
      const cached = loadCachedRooms()[prevCode];
      if (cached) {
        const remaining = cached.participants.filter((p) => p.id !== clientId);
        if (remaining.length === 0) {
          removeCachedRoom(prevCode);
        } else {
          saveCachedRoom({ ...cached, participants: remaining });
        }
      }
    }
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
    const prevCode = activeRoomCodeRef.current;
    activeRoomCodeRef.current = null;
    if (prevCode) removeCachedRoom(prevCode);
    try {
      sessionStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
    } catch {
      // ignore
    }
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'room:end', clientId } satisfies TwinClientEvent));
    }
    setRoom(null);
    setConnectionStatus('idle');
    pushToast('Ruang Nocty Twin diakhiri', 'info');
  }, [clientId, pushToast]);

  const renameRoom = useCallback(
    (name: string) => {
      const cleaned = name.trim().slice(0, 40);
      if (!cleaned) return;
      updateLocalRoom((prev) => {
        if (prev.name === cleaned) return prev;
        return {
          ...prev,
          name: cleaned,
          messages: [
            ...prev.messages.slice(-(MAX_LOCAL_MESSAGES - 1)),
            {
              id: makeLocalId('sys'),
              senderId: 'system',
              senderName: 'Nocty Twin',
              text: `Nama ruang diubah menjadi "${cleaned}"`,
              type: 'system',
              createdAt: Date.now(),
            },
          ],
        };
      });
      sendEvent({ type: 'room:rename', clientId, name: cleaned });
    },
    [clientId, sendEvent, updateLocalRoom]
  );

  const updateRoomSettings = useCallback(
    (patch: Partial<TwinRoomSettings>) => {
      updateLocalRoom((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ...patch,
        },
      }));
      sendEvent({ type: 'room:update-settings', clientId, settings: patch });
    },
    [clientId, sendEvent, updateLocalRoom]
  );

  const kickParticipant = useCallback(
    (targetId: string) => {
      updateLocalRoom((prev) => {
        const target = prev.participants.find((p) => p.id === targetId);
        if (!target) return prev;
        return {
          ...prev,
          participants: prev.participants.filter((p) => p.id !== targetId),
          messages: [
            ...prev.messages.slice(-(MAX_LOCAL_MESSAGES - 1)),
            {
              id: makeLocalId('sys'),
              senderId: 'system',
              senderName: 'Nocty Twin',
              text: `${target.name} dikeluarkan dari ruang`,
              type: 'system',
              createdAt: Date.now(),
            },
          ],
        };
      });
      sendEvent({ type: 'room:kick', clientId, targetId });
    },
    [clientId, sendEvent, updateLocalRoom]
  );

  const regenerateRoomCode = useCallback(() => {
    const newCode = generateTwinRoomCode();
    updateLocalRoom((prev) => ({
      ...prev,
      code: newCode,
      messages: [
        ...prev.messages.slice(-(MAX_LOCAL_MESSAGES - 1)),
        {
          id: makeLocalId('sys'),
          senderId: 'system',
          senderName: 'Nocty Twin',
          text: `Host memperbarui kode ruang menjadi ${newCode}`,
          type: 'system',
          createdAt: Date.now(),
        },
      ],
    }));
    sendEvent({ type: 'room:regenerate-code', clientId });
    pushToast('Kode ruang baru berhasil dibuat', 'success');
  }, [clientId, pushToast, sendEvent, updateLocalRoom]);

  const addTrackToRoom = useCallback(
    (track: Track) => {
      registerTracks([track]);
      const active = roomRef.current;
      const canAutoAdd = Boolean(active && (active.hostId === clientId || active.settings.autoApproveRequests));
      updateLocalRoom((prev) => {
        const requesterName =
          prev.participants.find((p) => p.id === clientId)?.name || userNameRef.current || 'Pendengar';
        const item = {
          id: makeLocalId('q'),
          track,
          requestedById: clientId,
          requestedByName: requesterName,
          addedAt: Date.now(),
        };
        if (prev.hostId === clientId || prev.settings.autoApproveRequests) {
          const nextTrack = prev.currentTrack ? prev.currentTrack : track;
          const nextQueue = prev.currentTrack ? [...prev.queue, item] : prev.queue;
          return {
            ...prev,
            currentTrack: nextTrack,
            isPlaying: prev.currentTrack ? prev.isPlaying : true,
            queue: nextQueue,
            messages: [
              ...prev.messages.slice(-(MAX_LOCAL_MESSAGES - 1)),
              {
                id: makeLocalId('sys'),
                senderId: 'system',
                senderName: 'Nocty Twin',
                text: `${requesterName} menambahkan "${track.title}" ke antrean`,
                type: 'system',
                createdAt: Date.now(),
              },
            ],
          };
        }
        return {
          ...prev,
          pendingRequests: [...prev.pendingRequests, item],
          messages: [
            ...prev.messages.slice(-(MAX_LOCAL_MESSAGES - 1)),
            {
              id: makeLocalId('sys'),
              senderId: 'system',
              senderName: 'Nocty Twin',
              text: `${requesterName} mengusulkan "${track.title}"`,
              type: 'system',
              createdAt: Date.now(),
            },
          ],
        };
      });
      if (!active?.currentTrack && canAutoAdd) {
        playTrackAtTime(track, 0);
      }
      sendEvent({ type: 'queue:add', clientId, track });
      if (canAutoAdd) {
        pushToast(`"${track.title}" ditambahkan ke antrean ruang`, 'success');
      } else {
        pushToast(`Usulan "${track.title}" dikirim ke Host`, 'success');
      }
    },
    [clientId, playTrackAtTime, pushToast, registerTracks, sendEvent, updateLocalRoom]
  );

  const approveQueueRequest = useCallback(
    (itemId: string) => {
      updateLocalRoom((prev) => {
        const idx = prev.pendingRequests.findIndex((i) => i.id === itemId);
        if (idx === -1) return prev;
        const nextPending = [...prev.pendingRequests];
        const [approved] = nextPending.splice(idx, 1);
        return {
          ...prev,
          pendingRequests: nextPending,
          currentTrack: prev.currentTrack || approved.track,
          queue: prev.currentTrack ? [...prev.queue, approved] : prev.queue,
          messages: [
            ...prev.messages.slice(-(MAX_LOCAL_MESSAGES - 1)),
            {
              id: makeLocalId('sys'),
              senderId: 'system',
              senderName: 'Nocty Twin',
              text: `Usulan "${approved.track.title}" disetujui masuk antrean`,
              type: 'system',
              createdAt: Date.now(),
            },
          ],
        };
      });
      sendEvent({ type: 'queue:approve', clientId, itemId });
    },
    [clientId, sendEvent, updateLocalRoom]
  );

  const rejectQueueRequest = useCallback(
    (itemId: string) => {
      updateLocalRoom((prev) => ({
        ...prev,
        pendingRequests: prev.pendingRequests.filter((i) => i.id !== itemId),
      }));
      sendEvent({ type: 'queue:reject', clientId, itemId });
    },
    [clientId, sendEvent, updateLocalRoom]
  );

  const removeQueueItem = useCallback(
    (itemId: string) => {
      updateLocalRoom((prev) => ({
        ...prev,
        queue: prev.queue.filter((i) => i.id !== itemId),
      }));
      sendEvent({ type: 'queue:remove', clientId, itemId });
    },
    [clientId, sendEvent, updateLocalRoom]
  );

  const playNextInRoom = useCallback(() => {
    const active = roomRef.current;
    if (!active) return;
    if (active.hostId !== clientId && !active.settings.allowAllPlayback) {
      pushToast('Hanya Host yang dapat mengganti lagu', 'info');
      return;
    }
    if (active.queue.length > 0) {
      const nextTrack = active.queue[0].track;
      updateLocalRoom((prev) => {
        if (prev.queue.length === 0) return prev;
        const [first, ...rest] = prev.queue;
        return {
          ...prev,
          queue: rest,
          currentTrack: first.track,
          isPlaying: true,
          positionSec: 0,
          positionUpdatedAt: Date.now(),
        };
      });
      remoteSyncCooldownUntilRef.current = Date.now() + 1200;
      playTrackAtTime(nextTrack, 0);
      sendEvent({ type: 'queue:play-next', clientId });
      return;
    }
    playNext();
  }, [clientId, playNext, playTrackAtTime, pushToast, sendEvent, updateLocalRoom]);

  const syncTogglePlayPause = useCallback(() => {
    const active = roomRef.current;
    if (!active) {
      togglePlayPause();
      return;
    }
    if (active.hostId !== clientId && !active.settings.allowAllPlayback) {
      pushToast('Hanya Host yang dapat mengatur pemutaran', 'info');
      return;
    }
    const nextPlaying = !isPlayingRef.current;
    remoteSyncCooldownUntilRef.current = Date.now() + 900;
    togglePlayPause();
    updateLocalRoom((prev) => ({
      ...prev,
      isPlaying: nextPlaying,
      positionSec: currentTimeRef.current,
      positionUpdatedAt: Date.now(),
    }));
    sendEvent({
      type: 'playback:sync',
      clientId,
      track: currentTrackRef.current || active.currentTrack,
      isPlaying: nextPlaying,
      positionSec: currentTimeRef.current,
    });
  }, [clientId, pushToast, sendEvent, togglePlayPause, updateLocalRoom]);

  const syncSeekTo = useCallback(
    (seconds: number) => {
      const active = roomRef.current;
      if (!active) {
        seekTo(seconds);
        return;
      }
      if (active.hostId !== clientId && !active.settings.allowAllPlayback) {
        pushToast('Hanya Host yang dapat menggeser durasi lagu', 'info');
        return;
      }
      remoteSyncCooldownUntilRef.current = Date.now() + 900;
      seekTo(seconds);
      updateLocalRoom((prev) => ({
        ...prev,
        positionSec: seconds,
        positionUpdatedAt: Date.now(),
      }));
      sendEvent({
        type: 'playback:sync',
        clientId,
        track: currentTrackRef.current || active.currentTrack,
        isPlaying: isPlayingRef.current,
        positionSec: seconds,
      });
    },
    [clientId, pushToast, seekTo, sendEvent, updateLocalRoom]
  );

  const syncPlayTrack = useCallback(
    (track: Track, positionSec = 0) => {
      const active = roomRef.current;
      registerTracks([track]);
      if (!active) {
        playTrackAtTime(track, positionSec);
        return;
      }
      if (active.hostId !== clientId && !active.settings.allowAllPlayback) {
        pushToast('Hanya Host yang dapat langsung memutar lagu', 'info');
        return;
      }
      remoteSyncCooldownUntilRef.current = Date.now() + 1400;
      playTrackAtTime(track, positionSec);
      updateLocalRoom((prev) => ({
        ...prev,
        currentTrack: track,
        isPlaying: true,
        positionSec,
        positionUpdatedAt: Date.now(),
      }));
      sendEvent({
        type: 'playback:sync',
        clientId,
        track,
        isPlaying: true,
        positionSec,
        forceTrackChange: true,
      });
    },
    [clientId, playTrackAtTime, pushToast, registerTracks, sendEvent, updateLocalRoom]
  );

  const sendChatMessage = useCallback(
    (text: string) => {
      const cleaned = text.trim().slice(0, 280);
      if (!cleaned) return;
      const isWsOpen = wsRef.current?.readyState === WebSocket.OPEN;
      if (!isWsOpen) {
        updateLocalRoom((prev) => ({
          ...prev,
          messages: [
            ...prev.messages.slice(-(MAX_LOCAL_MESSAGES - 1)),
            {
              id: makeLocalId('msg'),
              senderId: clientId,
              senderName: userNameRef.current.trim() || 'Kamu',
              text: cleaned,
              type: 'chat',
              createdAt: Date.now(),
            },
          ],
        }));
      }
      sendEvent({ type: 'chat:send', clientId, text: cleaned });
    },
    [clientId, sendEvent, updateLocalRoom]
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
      isCreatingRoom,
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
      isCreatingRoom,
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
