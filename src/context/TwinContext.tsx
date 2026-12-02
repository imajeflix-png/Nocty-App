import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  SupabaseTwinMessageRow,
  SupabaseTwinRoomRow,
  supabase,
} from '../lib/supabase';
import type { Track } from '../types/music';
import {
  normalizeTwinRoomCode,
  type TwinChatMessage,
  type TwinParticipant,
  type TwinPresenceStatus,
  type TwinPublicRoomSummary,
  type TwinQueueItem,
  type TwinRoomSettings,
  type TwinRoomState,
} from '../types/twin';
import { triggerHaptic } from '../utils/haptics';
import { safeArray, safeJsonParse, safeStringArray } from '../utils/safeArray';
import { useAuth } from './AuthContext';
import { usePlayer } from './PlayerContext';
import { useSettings } from './SettingsContext';

const CLIENT_ID_STORAGE_KEY = 'nocty_twin_client_id_v1';
const USERNAME_STORAGE_KEY = 'nocty_twin_username_v1';
const ACTIVE_ROOM_STORAGE_KEY = 'nocty_twin_active_room_v1';
const LOCAL_ROOMS_CACHE_KEY = 'nocty_twin_rooms_cache_v1';
const TWIN_MEMORIES_STORAGE_KEY = 'nocty_twin_memories_v1';
const TWIN_FRIENDS_STORAGE_KEY = 'nocty_twin_friends_v1';
const TWIN_PRESENCE_STORAGE_KEY = 'nocty_twin_presence_v1';
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_LOCAL_MESSAGES = 80;

export interface TwinFriendMemory {
  id: string;
  senderName: string;
  text: string;
  roomName: string;
  trackTitle?: string;
  createdAt: number;
}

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
  myPresenceStatus: TwinPresenceStatus;
  setMyPresenceStatus: (status: TwinPresenceStatus) => void;
  friendMemories: TwinFriendMemory[];
  uniqueTwinFriendsCount: number;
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
  sendPictureMoment: (file: File, caption?: string) => Promise<{ error?: string }>;
  sendTapPulse: (unified?: string) => void;
}

const TwinContext = createContext<TwinContextValue | null>(null);

function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function generateTwinRoomCode(existingCodes?: Set<string>): string {
  for (let attempt = 0; attempt < 30; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
    }
    if (!existingCodes || !existingCodes.has(code)) return code;
  }
  return String(Math.floor(100000 + Math.random() * 899999));
}

function sanitizeRoomState(raw: TwinRoomState): TwinRoomState {
  return {
    ...raw,
    participants: safeArray<TwinParticipant>(raw.participants),
    queue: safeArray<TwinQueueItem>(raw.queue),
    pendingRequests: safeArray<TwinQueueItem>(raw.pendingRequests),
    messages: safeArray<TwinChatMessage>(raw.messages),
    settings: {
      isPublic: Boolean(raw.settings?.isPublic ?? true),
      allowAllPlayback: Boolean(raw.settings?.allowAllPlayback ?? false),
      allowMemberRequests: Boolean(raw.settings?.allowMemberRequests ?? true),
      autoApproveRequests: Boolean(raw.settings?.autoApproveRequests ?? false),
    },
  };
}

function loadCachedRooms(): Record<string, TwinRoomState> {
  try {
    const raw = localStorage.getItem(LOCAL_ROOMS_CACHE_KEY);
    const parsed = safeJsonParse<Record<string, TwinRoomState>>(raw, {});
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const sanitized: Record<string, TwinRoomState> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v === 'object') {
        sanitized[k] = sanitizeRoomState(v);
      }
    }
    return sanitized;
  } catch {
    return {};
  }
}

function saveCachedRoom(room: TwinRoomState): void {
  try {
    const map = loadCachedRooms();
    map[room.code] = sanitizeRoomState(room);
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
      const host = safeArray(r.participants).find((p) => p.id === r.hostId);
      return {
        code: r.code,
        name: r.name,
        hostName: host?.name || 'Host',
        participantCount: safeArray(r.participants).length,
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

function loadSavedPresenceStatus(): TwinPresenceStatus {
  try {
    const raw = localStorage.getItem(TWIN_PRESENCE_STORAGE_KEY);
    if (raw === 'listening' || raw === 'chill' || raw === 'dnd' || raw === 'hidden') {
      return raw;
    }
  } catch {
    // Ignore storage error
  }
  return 'listening';
}

function loadSavedTwinMemories(): TwinFriendMemory[] {
  try {
    const raw = localStorage.getItem(TWIN_MEMORIES_STORAGE_KEY);
    return safeArray<TwinFriendMemory>(safeJsonParse(raw, [])).slice(0, 20);
  } catch {
    return [];
  }
}

function loadSavedTwinFriends(): string[] {
  try {
    const raw = localStorage.getItem(TWIN_FRIENDS_STORAGE_KEY);
    return safeStringArray(safeJsonParse(raw, []));
  } catch {
    return [];
  }
}

function mapSupabaseMessageToChat(row: SupabaseTwinMessageRow): TwinChatMessage {
  const createdMs = row.created_at ? Date.parse(row.created_at) : Date.now();
  const type =
    row.message_type === 'picture' || row.message_type === 'system' || row.message_type === 'pulse'
      ? row.message_type
      : 'chat';
  return {
    id: row.id,
    senderId: row.user_id || 'system',
    senderName: row.sender_name || 'Teman Nocty',
    text: row.content || '',
    type,
    createdAt: Number.isFinite(createdMs) ? createdMs : Date.now(),
    mediaUrl: row.media_url || undefined,
    trackData: (row.track_data as Track | null) || null,
  };
}

export const TwinProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile, uploadMediaToNoctyBucket } = useAuth();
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

  const [fallbackClientId] = useState<string>(() => getOrCreateClientId());
  const clientId = user?.id || fallbackClientId;

  const [userName, setUserNameState] = useState<string>(() => loadSavedUserName());
  const effectiveUserName = profile?.display_name || userName;
  const effectiveAvatarUrl = profile?.avatar_url || undefined;

  const [room, setRoom] = useState<TwinRoomState | null>(null);
  const [myPresenceStatus, setMyPresenceStatusState] = useState<TwinPresenceStatus>(() =>
    loadSavedPresenceStatus()
  );
  const [friendMemories, setFriendMemories] = useState<TwinFriendMemory[]>(() =>
    loadSavedTwinMemories()
  );
  const [knownFriendNames, setKnownFriendNames] = useState<string[]>(() =>
    loadSavedTwinFriends()
  );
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

  const channelRef = useRef<RealtimeChannel | null>(null);
  const createRoomTimerRef = useRef<number | null>(null);
  const isCreatingRoomRef = useRef<boolean>(false);
  const activeRoomCodeRef = useRef<string | null>(null);
  const remoteSyncCooldownUntilRef = useRef<number>(0);
  const lastRemoteTrackIdRef = useRef<string | null>(null);
  const lastPulseToastAtRef = useRef<number>(0);

  const userNameRef = useRef(effectiveUserName);
  userNameRef.current = effectiveUserName;
  const avatarUrlRef = useRef(effectiveAvatarUrl);
  avatarUrlRef.current = effectiveAvatarUrl;
  const presenceRef = useRef(myPresenceStatus);
  presenceRef.current = myPresenceStatus;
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

  useEffect(() => {
    if (profile?.display_name) {
      setUserNameState(profile.display_name);
    }
  }, [profile?.display_name]);

  const setUserName = useCallback((name: string) => {
    const trimmed = name.slice(0, 28);
    setUserNameState(trimmed);
    try {
      localStorage.setItem(USERNAME_STORAGE_KEY, trimmed);
    } catch {
      // Ignore storage error
    }
  }, []);

  const commitRoomState = useCallback(
    (rawRoom: TwinRoomState) => {
      const nextRoom = sanitizeRoomState(rawRoom);
      activeRoomCodeRef.current = nextRoom.code;
      try {
        sessionStorage.setItem(ACTIVE_ROOM_STORAGE_KEY, nextRoom.code);
      } catch {
        // Ignore sessionStorage error
      }
      saveCachedRoom(nextRoom);
      setRoom(nextRoom);

      const peerNames = nextRoom.participants
        .filter((p) => p.id !== clientId && p.name.trim())
        .map((p) => p.name.trim());
      if (peerNames.length > 0) {
        setKnownFriendNames((prev) => {
          const merged = Array.from(new Set([...prev, ...peerNames])).slice(0, 50);
          try {
            localStorage.setItem(TWIN_FRIENDS_STORAGE_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
          return merged;
        });
      }

      const peerChats = nextRoom.messages.filter(
        (m) => m.type === 'chat' && m.senderId !== clientId && m.senderId !== 'system'
      );
      if (peerChats.length > 0) {
        setFriendMemories((prev) => {
          const map = new Map<string, TwinFriendMemory>();
          for (const item of prev) map.set(item.id, item);
          for (const m of peerChats) {
            map.set(m.id, {
              id: m.id,
              senderName: m.senderName,
              text: m.text,
              roomName: nextRoom.name,
              trackTitle: nextRoom.currentTrack?.title,
              createdAt: m.createdAt,
            });
          }
          const sorted = Array.from(map.values())
            .sort((a, b) => b.createdAt - a.createdAt)
            .slice(0, 20);
          try {
            localStorage.setItem(TWIN_MEMORIES_STORAGE_KEY, JSON.stringify(sorted));
          } catch {
            // ignore
          }
          return sorted;
        });
      }
    },
    [clientId]
  );

  const updateLocalRoom = useCallback((updater: (prev: TwinRoomState) => TwinRoomState) => {
    setRoom((prev) => {
      if (!prev) return prev;
      const next = sanitizeRoomState(updater(prev));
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
    (incomingTrack: Track | null, incomingIsPlaying: boolean, incomingPosSec: number, updatedAt: number) => {
      if (!incomingTrack) return;
      registerTracks([incomingTrack]);

      const elapsedSinceUpdate = incomingIsPlaying
        ? Math.max(0, (Date.now() - updatedAt) / 1000)
        : 0;
      const targetPos = Math.max(
        0,
        incomingTrack.duration > 0
          ? Math.min(incomingTrack.duration, incomingPosSec + elapsedSinceUpdate)
          : incomingPosSec + elapsedSinceUpdate
      );

      const localTrackId = currentTrackRef.current?.id || null;
      const localPlaying = isPlayingRef.current;
      const localTime = currentTimeRef.current;

      const trackChanged = localTrackId !== incomingTrack.id;
      const playStateChanged = localPlaying !== incomingIsPlaying;
      const driftSec = Math.abs(localTime - targetPos);

      if (trackChanged) {
        remoteSyncCooldownUntilRef.current = Date.now() + 1600;
        lastRemoteTrackIdRef.current = incomingTrack.id;
        playTrackAtTime(incomingTrack, targetPos);
        if (!incomingIsPlaying) {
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

  const unsubscribeRealtimeChannel = useCallback(async () => {
    const existing = channelRef.current;
    channelRef.current = null;
    if (existing) {
      try {
        await supabase.removeChannel(existing);
      } catch {
        // Ignore cleanup failure
      }
    }
  }, []);

  const subscribeToRoomChannel = useCallback(
    (roomCode: string, hostIdHint?: string) => {
      void unsubscribeRealtimeChannel();
      setConnectionStatus('connecting');

      const channel = supabase.channel(`twin:${roomCode}`, {
        config: {
          presence: { key: clientId },
        },
      });
      channelRef.current = channel;

      channel
        .on('presence', { event: 'sync' }, () => {
          const state = channel.presenceState<Record<string, unknown>>();
          const now = Date.now();
          const activeMembers: TwinParticipant[] = [];
          for (const [key, presences] of Object.entries(state)) {
            const meta = (safeArray<Record<string, unknown>>(presences)[0] || {}) as Record<
              string,
              unknown
            >;
            const name =
              typeof meta.name === 'string' && meta.name.trim()
                ? meta.name.trim()
                : 'Teman Nocty';
            activeMembers.push({
              id: key,
              name,
              avatarSeed: name,
              avatarUrl: typeof meta.avatarUrl === 'string' ? meta.avatarUrl : undefined,
              isHost: key === (roomRef.current?.hostId || hostIdHint),
              joinedAt: typeof meta.joinedAt === 'number' ? meta.joinedAt : now,
              isOnline: true,
              lastSeenAt: now,
              presenceStatus:
                (meta.presenceStatus as TwinPresenceStatus) || 'listening',
            });
          }

          if (activeMembers.length > 0) {
            updateLocalRoom((prev) => ({
              ...prev,
              participants: activeMembers,
            }));
          }
        })
        .on('broadcast', { event: 'playback:sync' }, ({ payload }) => {
          if (!payload || payload.senderId === clientId) return;
          const track = (payload.track as Track | null) || null;
          const nextPlaying = Boolean(payload.isPlaying);
          const posSec = Number(payload.positionSec || 0);
          const updatedAt = Number(payload.updatedAt || Date.now());

          updateLocalRoom((prev) => ({
            ...prev,
            currentTrack: track ?? prev.currentTrack,
            isPlaying: nextPlaying,
            positionSec: posSec,
            positionUpdatedAt: updatedAt,
          }));

          if (Date.now() >= remoteSyncCooldownUntilRef.current && track) {
            applyRemoteRoomPlayback(track, nextPlaying, posSec, updatedAt);
          }
        })
        .on('broadcast', { event: 'reaction' }, ({ payload }) => {
          if (!payload || payload.senderId === clientId) return;
          const unified = String(payload.unified || '2764-fe0f');
          const senderName = String(payload.senderName || 'Twin');
          const senderId = String(payload.senderId || '');
          spawnFloatingPulse(unified, senderName);
          if (senderId) markParticipantHeartTap(senderId);
          if (twinNotificationsRef.current) {
            triggerHaptic(24);
            const now = Date.now();
            if (now - lastPulseToastAtRef.current > 3500) {
              lastPulseToastAtRef.current = now;
              pushToast(`${senderName} mengirim reaksi di Twin!`, 'info');
            }
          }
        })
        .on('broadcast', { event: 'room:meta' }, ({ payload }) => {
          if (!payload || payload.senderId === clientId) return;
          if (payload.ended) {
            void unsubscribeRealtimeChannel();
            activeRoomCodeRef.current = null;
            removeCachedRoom(roomCode);
            setRoom(null);
            setConnectionStatus('idle');
            pushToast('Sesi Nocty Twin diakhiri Host', 'info');
            return;
          }
          updateLocalRoom((prev) => ({
            ...prev,
            name: typeof payload.name === 'string' ? payload.name : prev.name,
            settings: payload.settings ? { ...prev.settings, ...payload.settings } : prev.settings,
            queue: Array.isArray(payload.queue) ? payload.queue : prev.queue,
          }));
        })
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'twin_messages',
            filter: `room_code=eq.${roomCode}`,
          },
          (payload) => {
            const row = payload.new as SupabaseTwinMessageRow | undefined;
            if (!row) return;
            const mapped = mapSupabaseMessageToChat(row);
            updateLocalRoom((prev) => {
              const exists = prev.messages.some(
                (m) =>
                  m.id === mapped.id ||
                  (m.senderId === mapped.senderId &&
                    m.text === mapped.text &&
                    m.mediaUrl === mapped.mediaUrl &&
                    Math.abs(m.createdAt - mapped.createdAt) < 4000)
              );
              if (exists) return prev;
              return {
                ...prev,
                messages: [...prev.messages.slice(-(MAX_LOCAL_MESSAGES - 1)), mapped],
              };
            });
          }
        )
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            setConnectionStatus('connected');
            await channel.track({
              id: clientId,
              name: userNameRef.current.trim() || 'Pendengar Nocty',
              avatarUrl: avatarUrlRef.current,
              presenceStatus: presenceRef.current,
              joinedAt: Date.now(),
            });
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            setConnectionStatus('reconnecting');
          }
        });
    },
    [
      applyRemoteRoomPlayback,
      clientId,
      markParticipantHeartTap,
      pushToast,
      spawnFloatingPulse,
      unsubscribeRealtimeChannel,
      updateLocalRoom,
    ]
  );

  const broadcastPlaybackToRoom = useCallback(
    async (roomCode: string, track: Track | null, nextPlaying: boolean, positionSec: number) => {
      const updatedAt = Date.now();
      if (channelRef.current) {
        void channelRef.current.send({
          type: 'broadcast',
          event: 'playback:sync',
          payload: {
            senderId: clientId,
            track,
            isPlaying: nextPlaying,
            positionSec,
            updatedAt,
          },
        });
      }
      if (user) {
        void supabase
          .from('twin_rooms')
          .update({
            current_track: track,
            is_playing: nextPlaying,
            position_sec: Math.round(positionSec),
          })
          .eq('room_code', roomCode);
      }
    },
    [clientId, user]
  );

  const refreshPublicRooms = useCallback(async () => {
    setIsLoadingPublicRooms(true);
    const cached = getCachedPublicRoomSummaries();
    try {
      const { data, error } = await supabase
        .from('twin_rooms')
        .select('*')
        .eq('is_public', true)
        .order('created_at', { ascending: false })
        .limit(12);

      if (error || !Array.isArray(data)) {
        setPublicRooms(cached);
        return;
      }

      const remote: TwinPublicRoomSummary[] = (data as SupabaseTwinRoomRow[]).map((row) => ({
        code: row.room_code,
        name: row.name || `Ruang ${row.room_code}`,
        hostName: 'Host Nocty',
        participantCount: 1,
        currentTrackTitle: (row.current_track as Track | null)?.title,
        currentTrackArtist: (row.current_track as Track | null)?.artist,
        currentTrackCover: (row.current_track as Track | null)?.coverUrl,
      }));
      const seen = new Set(remote.map((r) => r.code));
      setPublicRooms([...remote, ...cached.filter((c) => !seen.has(c.code))]);
    } catch {
      setPublicRooms(cached);
    } finally {
      setIsLoadingPublicRooms(false);
    }
  }, []);

  const joinRoom = useCallback(
    async (code: string, customUserName?: string) => {
      const normalized = normalizeTwinRoomCode(code);
      if (normalized.length < 4) {
        pushToast('Masukkan kode ruang 6 karakter yang valid', 'info');
        return;
      }
      if (customUserName && customUserName.trim()) {
        setUserName(customUserName.trim());
      }
      const effectiveName = (customUserName || userNameRef.current).trim() || 'Teman Nocty';

      let targetRoom: TwinRoomState | null = loadCachedRooms()[normalized] || null;

      try {
        const [{ data: remoteRoom }, { data: remoteMessages }] = await Promise.all([
          supabase
            .from('twin_rooms')
            .select('*')
            .eq('room_code', normalized)
            .maybeSingle(),
          supabase
            .from('twin_messages')
            .select('*')
            .eq('room_code', normalized)
            .order('created_at', { ascending: true })
            .limit(80),
        ]);

        if (remoteRoom) {
          const row = remoteRoom as SupabaseTwinRoomRow;
          const mappedMessages = safeArray<SupabaseTwinMessageRow>(remoteMessages).map(
            mapSupabaseMessageToChat
          );
          const createdMs = row.created_at ? Date.parse(row.created_at) : Date.now();
          const now = Date.now();
          targetRoom = {
            code: row.room_code,
            name: row.name || `Ruang ${row.room_code}`,
            hostId: row.host_id || clientId,
            createdAt: Number.isFinite(createdMs) ? createdMs : now,
            participants: [
              {
                id: clientId,
                name: effectiveName,
                avatarSeed: effectiveName,
                avatarUrl: avatarUrlRef.current,
                isHost: row.host_id === clientId,
                joinedAt: now,
                isOnline: true,
                lastSeenAt: now,
                presenceStatus: presenceRef.current,
              },
            ],
            currentTrack: (row.current_track as Track | null) || null,
            isPlaying: Boolean(row.is_playing),
            positionSec: Number(row.position_sec || 0),
            positionUpdatedAt: now,
            queue: [],
            pendingRequests: [],
            messages: mappedMessages,
            settings: {
              isPublic: Boolean(row.is_public),
              allowAllPlayback: false,
              allowMemberRequests: true,
              autoApproveRequests: false,
            },
          };
        }
      } catch {
        // Fallback to cached room below
      }

      if (!targetRoom) {
        pushToast(`Ruang ${normalized} tidak ditemukan`, 'info');
        return;
      }

      const now = Date.now();
      const existing = targetRoom.participants.find((p) => p.id === clientId);
      const nextParticipants = existing
        ? targetRoom.participants.map((p) =>
            p.id === clientId
              ? {
                  ...p,
                  name: effectiveName,
                  avatarSeed: effectiveName,
                  avatarUrl: avatarUrlRef.current,
                  isOnline: true,
                  lastSeenAt: now,
                }
              : p
          )
        : [
            ...targetRoom.participants,
            {
              id: clientId,
              name: effectiveName,
              avatarSeed: effectiveName,
              avatarUrl: avatarUrlRef.current,
              isHost: targetRoom.hostId === clientId,
              joinedAt: now,
              isOnline: true,
              lastSeenAt: now,
              presenceStatus: presenceRef.current,
            },
          ];

      const hydratedRoom: TwinRoomState = {
        ...targetRoom,
        participants: nextParticipants,
      };
      commitRoomState(hydratedRoom);
      subscribeToRoomChannel(hydratedRoom.code, hydratedRoom.hostId);

      if (hydratedRoom.currentTrack && hydratedRoom.hostId !== clientId) {
        applyRemoteRoomPlayback(
          hydratedRoom.currentTrack,
          hydratedRoom.isPlaying,
          hydratedRoom.positionSec,
          hydratedRoom.positionUpdatedAt
        );
      }
    },
    [applyRemoteRoomPlayback, clientId, commitRoomState, pushToast, setUserName, subscribeToRoomChannel]
  );

  // Auto-join from ?twin=CODE URL or restore session room after reload
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlCode = normalizeTwinRoomCode(params.get('twin') || '');
      if (urlCode) {
        setPendingJoinCode(urlCode);
        setIsTwinModalOpen(true);
        void joinRoom(urlCode);
        return;
      }

      const savedRoomCode = normalizeTwinRoomCode(
        sessionStorage.getItem(ACTIVE_ROOM_STORAGE_KEY) || ''
      );
      if (savedRoomCode) {
        activeRoomCodeRef.current = savedRoomCode;
        void joinRoom(savedRoomCode);
      }
    } catch {
      // Ignore URL/sessionStorage errors
    }
  }, [joinRoom, setIsTwinModalOpen]);

  useEffect(() => {
    return () => {
      if (createRoomTimerRef.current !== null) window.clearTimeout(createRoomTimerRef.current);
      Object.values(heartTapTimersRef.current).forEach((timerId) => window.clearTimeout(timerId));
      heartTapTimersRef.current = {};
      void unsubscribeRealtimeChannel();
    };
  }, [unsubscribeRealtimeChannel]);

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
        currentTrack,
        isPlaying,
        positionSec: currentTimeRef.current,
        positionUpdatedAt: Date.now(),
      }));
      void broadcastPlaybackToRoom(
        activeRoom.code,
        currentTrack,
        isPlaying,
        currentTimeRef.current
      );
    }
  }, [broadcastPlaybackToRoom, clientId, currentTrack, isPlaying, updateLocalRoom]);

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
      const initialPlaying = Boolean(isPlayingRef.current && initialTrack);
      const initialPos = currentTimeRef.current;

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
            avatarUrl: avatarUrlRef.current,
            isHost: true,
            joinedAt: now,
            isOnline: true,
            lastSeenAt: now,
            presenceStatus: presenceRef.current,
          },
        ],
        currentTrack: initialTrack,
        isPlaying: initialPlaying,
        positionSec: initialPos,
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

      if (createRoomTimerRef.current !== null) {
        window.clearTimeout(createRoomTimerRef.current);
      }

      createRoomTimerRef.current = window.setTimeout(async () => {
        createRoomTimerRef.current = null;
        isCreatingRoomRef.current = false;
        setIsCreatingRoom(false);
        commitRoomState(createdRoom);
        subscribeToRoomChannel(code, clientId);
        pushToast(`${resolvedRoomName} siap (${code})`, 'success');

        if (user) {
          await supabase.from('twin_rooms').upsert(
            {
              room_code: code,
              host_id: user.id,
              name: resolvedRoomName,
              is_public: isPublic,
              current_track: initialTrack,
              is_playing: initialPlaying,
              position_sec: Math.round(initialPos),
            },
            { onConflict: 'room_code' }
          );
          await supabase.from('twin_messages').insert({
            room_code: code,
            user_id: user.id,
            sender_name: 'Nocty Twin',
            message_type: 'system',
            content: `${cleanName} membuka ${resolvedRoomName}`,
          });
        }
      }, 120);
    },
    [clientId, commitRoomState, pushToast, subscribeToRoomChannel, user]
  );

  const leaveRoom = useCallback(() => {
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
    void unsubscribeRealtimeChannel();
    setRoom(null);
    setConnectionStatus('idle');
    pushToast('Kamu keluar dari ruang Nocty Twin', 'info');
  }, [clientId, pushToast, unsubscribeRealtimeChannel]);

  const endRoom = useCallback(() => {
    const prevCode = activeRoomCodeRef.current;
    activeRoomCodeRef.current = null;
    if (prevCode) removeCachedRoom(prevCode);
    try {
      sessionStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
    } catch {
      // ignore
    }
    if (channelRef.current) {
      void channelRef.current.send({
        type: 'broadcast',
        event: 'room:meta',
        payload: { senderId: clientId, ended: true },
      });
    }
    if (user && prevCode) {
      void supabase.from('twin_rooms').delete().eq('room_code', prevCode).eq('host_id', user.id);
    }
    void unsubscribeRealtimeChannel();
    setRoom(null);
    setConnectionStatus('idle');
    pushToast('Ruang Nocty Twin diakhiri', 'info');
  }, [clientId, pushToast, unsubscribeRealtimeChannel, user]);

  const renameRoom = useCallback(
    (name: string) => {
      const cleaned = name.trim().slice(0, 40);
      if (!cleaned) return;
      updateLocalRoom((prev) => ({
        ...prev,
        name: cleaned,
      }));
      const code = roomRef.current?.code;
      if (channelRef.current) {
        void channelRef.current.send({
          type: 'broadcast',
          event: 'room:meta',
          payload: { senderId: clientId, name: cleaned },
        });
      }
      if (user && code) {
        void supabase.from('twin_rooms').update({ name: cleaned }).eq('room_code', code);
      }
    },
    [clientId, updateLocalRoom, user]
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
      const code = roomRef.current?.code;
      if (channelRef.current) {
        void channelRef.current.send({
          type: 'broadcast',
          event: 'room:meta',
          payload: { senderId: clientId, settings: patch },
        });
      }
      if (user && code && typeof patch.isPublic === 'boolean') {
        void supabase
          .from('twin_rooms')
          .update({ is_public: patch.isPublic })
          .eq('room_code', code);
      }
    },
    [clientId, updateLocalRoom, user]
  );

  const kickParticipant = useCallback(
    (targetId: string) => {
      updateLocalRoom((prev) => ({
        ...prev,
        participants: prev.participants.filter((p) => p.id !== targetId),
      }));
    },
    [updateLocalRoom]
  );

  const regenerateRoomCode = useCallback(() => {
    const newCode = generateTwinRoomCode();
    updateLocalRoom((prev) => ({
      ...prev,
      code: newCode,
    }));
    pushToast(`Kode ruang diperbarui: ${newCode}`, 'success');
  }, [pushToast, updateLocalRoom]);

  const addTrackToRoom = useCallback(
    (track: Track) => {
      registerTracks([track]);
      const active = roomRef.current;
      const canAutoAdd = Boolean(active && (active.hostId === clientId || active.settings.autoApproveRequests));
      updateLocalRoom((prev) => {
        const requesterName =
          prev.participants.find((p) => p.id === clientId)?.name || userNameRef.current || 'Pendengar';
        const item: TwinQueueItem = {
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
          };
        }
        return {
          ...prev,
          pendingRequests: [...prev.pendingRequests, item],
        };
      });
      if (!active?.currentTrack && canAutoAdd) {
        playTrackAtTime(track, 0);
        if (active) {
          void broadcastPlaybackToRoom(active.code, track, true, 0);
        }
      }
      pushToast(
        canAutoAdd
          ? `"${track.title}" ditambahkan ke antrean ruang`
          : `Usulan "${track.title}" dikirim ke Host`,
        'success'
      );
    },
    [broadcastPlaybackToRoom, clientId, playTrackAtTime, pushToast, registerTracks, updateLocalRoom]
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
        };
      });
    },
    [updateLocalRoom]
  );

  const rejectQueueRequest = useCallback(
    (itemId: string) => {
      updateLocalRoom((prev) => ({
        ...prev,
        pendingRequests: prev.pendingRequests.filter((i) => i.id !== itemId),
      }));
    },
    [updateLocalRoom]
  );

  const removeQueueItem = useCallback(
    (itemId: string) => {
      updateLocalRoom((prev) => ({
        ...prev,
        queue: prev.queue.filter((i) => i.id !== itemId),
      }));
    },
    [updateLocalRoom]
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
      void broadcastPlaybackToRoom(active.code, nextTrack, true, 0);
      return;
    }
    playNext();
  }, [broadcastPlaybackToRoom, clientId, playNext, playTrackAtTime, pushToast, updateLocalRoom]);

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
    void broadcastPlaybackToRoom(
      active.code,
      currentTrackRef.current || active.currentTrack,
      nextPlaying,
      currentTimeRef.current
    );
  }, [broadcastPlaybackToRoom, clientId, pushToast, togglePlayPause, updateLocalRoom]);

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
      void broadcastPlaybackToRoom(
        active.code,
        currentTrackRef.current || active.currentTrack,
        isPlayingRef.current,
        seconds
      );
    },
    [broadcastPlaybackToRoom, clientId, pushToast, seekTo, updateLocalRoom]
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
      void broadcastPlaybackToRoom(active.code, track, true, positionSec);
    },
    [broadcastPlaybackToRoom, clientId, playTrackAtTime, pushToast, registerTracks, updateLocalRoom]
  );

  const sendChatMessage = useCallback(
    (text: string) => {
      const cleaned = text.trim().slice(0, 280);
      const active = roomRef.current;
      if (!cleaned || !active) return;

      const senderName = userNameRef.current.trim() || 'Kamu';
      const msgId = makeLocalId('msg');
      updateLocalRoom((prev) => ({
        ...prev,
        messages: [
          ...prev.messages.slice(-(MAX_LOCAL_MESSAGES - 1)),
          {
            id: msgId,
            senderId: clientId,
            senderName,
            text: cleaned,
            type: 'chat',
            createdAt: Date.now(),
          },
        ],
      }));

      if (user) {
        void supabase.from('twin_messages').insert({
          room_code: active.code,
          user_id: user.id,
          sender_name: senderName,
          message_type: 'chat',
          content: cleaned,
          track_data: active.currentTrack || currentTrackRef.current,
        });
      }
    },
    [clientId, updateLocalRoom, user]
  );

  const sendPictureMoment = useCallback(
    async (file: File, caption?: string): Promise<{ error?: string }> => {
      const active = roomRef.current;
      if (!active) return { error: 'Masuk ke ruang Twin terlebih dahulu' };
      const ext = file.type.includes('png') ? 'png' : file.type.includes('webp') ? 'webp' : 'jpg';
      const storagePath = `twin/${active.code}/${Date.now()}_${clientId}.${ext}`;
      const uploadRes = await uploadMediaToNoctyBucket(storagePath, file, 'image');
      if (uploadRes.error || !uploadRes.url) {
        return { error: uploadRes.error || 'Gagal mengunggah foto momen' };
      }

      const senderName = userNameRef.current.trim() || 'Kamu';
      const cleanCaption = (caption || 'Momen saat mendengarkan').trim().slice(0, 140);
      const trackSnapshot = active.currentTrack || currentTrackRef.current;

      updateLocalRoom((prev) => ({
        ...prev,
        messages: [
          ...prev.messages.slice(-(MAX_LOCAL_MESSAGES - 1)),
          {
            id: makeLocalId('pic'),
            senderId: clientId,
            senderName,
            text: cleanCaption,
            type: 'picture',
            createdAt: Date.now(),
            mediaUrl: uploadRes.url,
            trackData: trackSnapshot,
          },
        ],
      }));

      if (user) {
        void supabase.from('twin_messages').insert({
          room_code: active.code,
          user_id: user.id,
          sender_name: senderName,
          message_type: 'picture',
          content: cleanCaption,
          media_url: uploadRes.url,
          track_data: trackSnapshot,
        });
      }

      return {};
    },
    [clientId, updateLocalRoom, uploadMediaToNoctyBucket, user]
  );

  const sendTapPulse = useCallback(
    (unified = '2764-fe0f') => {
      triggerHaptic(18);
      const senderName = userNameRef.current || 'Kamu';
      spawnFloatingPulse(unified, senderName);
      markParticipantHeartTap(clientId);
      if (channelRef.current) {
        void channelRef.current.send({
          type: 'broadcast',
          event: 'reaction',
          payload: {
            senderId: clientId,
            senderName,
            unified,
            timestamp: Date.now(),
          },
        });
      }
    },
    [clientId, markParticipantHeartTap, spawnFloatingPulse]
  );

  const setMyPresenceStatus = useCallback(
    (status: TwinPresenceStatus) => {
      setMyPresenceStatusState(status);
      try {
        localStorage.setItem(TWIN_PRESENCE_STORAGE_KEY, status);
      } catch {
        // ignore
      }
      updateLocalRoom((prev) => ({
        ...prev,
        participants: prev.participants.map((p) =>
          p.id === clientId ? { ...p, presenceStatus: status, lastSeenAt: Date.now() } : p
        ),
      }));
      if (channelRef.current) {
        void channelRef.current.track({
          id: clientId,
          name: userNameRef.current.trim() || 'Pendengar Nocty',
          avatarUrl: avatarUrlRef.current,
          presenceStatus: status,
          joinedAt: Date.now(),
        });
      }
    },
    [clientId, updateLocalRoom]
  );

  const uniqueTwinFriendsCount = useMemo(() => {
    const names = new Set<string>(knownFriendNames);
    if (room) {
      for (const p of room.participants) {
        if (p.id !== clientId && p.name.trim()) names.add(p.name.trim());
      }
    }
    return names.size;
  }, [clientId, knownFriendNames, room]);

  const value = useMemo<TwinContextValue>(
    () => ({
      clientId,
      userName: effectiveUserName,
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
      myPresenceStatus,
      setMyPresenceStatus,
      friendMemories,
      uniqueTwinFriendsCount,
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
      effectiveUserName,
      endRoom,
      floatingPulses,
      friendMemories,
      isCreatingRoom,
      isHost,
      isLoadingPublicRooms,
      joinRoom,
      kickParticipant,
      leaveRoom,
      myPresenceStatus,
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
      sendPictureMoment,
      sendTapPulse,
      setMyPresenceStatus,
      setUserName,
      syncPlayTrack,
      syncSeekTo,
      syncTogglePlayPause,
      uniqueTwinFriendsCount,
      updateRoomSettings,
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
