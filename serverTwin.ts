import type { Express } from 'express';
import type { Server as HttpServer } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import type { Track } from './src/types/music.ts';
import {
  normalizeTwinRoomCode,
  type TwinChatMessage,
  type TwinClientEvent,
  type TwinParticipant,
  type TwinPublicRoomSummary,
  type TwinQueueItem,
  type TwinRoomSettings,
  type TwinRoomState,
  type TwinServerEvent,
} from './src/types/twin.ts';

interface InternalRoom {
  state: TwinRoomState;
  sockets: Map<string, Set<WebSocket>>;
  disconnectTimers: Map<string, ReturnType<typeof setTimeout>>;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
}

interface SocketMeta {
  clientId: string | null;
  roomCode: string | null;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_MESSAGES = 80;
const EMPTY_ROOM_TTL_MS = 10 * 60 * 1000;
const OFFLINE_GRACE_MS = 18 * 1000;

function generateUniqueRoomCode(rooms: Map<string, InternalRoom>): string {
  for (let attempt = 0; attempt < 40; attempt++) {
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    const code = `NCTY${suffix}`;
    if (!rooms.has(code)) return code;
  }
  return `NCTY${String(Math.floor(1000 + Math.random() * 9000))}`;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function sanitizeName(raw: unknown, fallback: string, maxLen = 32): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, maxLen);
  return cleaned || fallback;
}

function sanitizeTrack(raw: unknown): Track | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Partial<Track>;
  if (typeof t.id !== 'string' || !t.id.trim()) return null;
  return {
    id: t.id.slice(0, 120),
    videoId: typeof t.videoId === 'string' ? t.videoId.slice(0, 64) : undefined,
    title: sanitizeName(t.title, 'Lagu Nocty', 140),
    rawTitle: typeof t.rawTitle === 'string' ? t.rawTitle.slice(0, 140) : undefined,
    channelName: typeof t.channelName === 'string' ? t.channelName.slice(0, 100) : undefined,
    artist: sanitizeName(t.artist, 'Artis', 100),
    album: typeof t.album === 'string' ? t.album.slice(0, 100) : undefined,
    duration: Number.isFinite(t.duration) && (t.duration as number) >= 0 ? (t.duration as number) : 0,
    coverUrl: typeof t.coverUrl === 'string' ? t.coverUrl.slice(0, 512) : '',
    audioUrl: typeof t.audioUrl === 'string' ? t.audioUrl.slice(0, 1024) : undefined,
    fallbackAudioUrls: Array.isArray(t.fallbackAudioUrls)
      ? t.fallbackAudioUrls.filter((u): u is string => typeof u === 'string').slice(0, 4)
      : undefined,
    sourceType: t.sourceType === 'local' ? 'online' : t.sourceType === 'preview' ? 'preview' : 'online',
    isPreview: Boolean(t.isPreview),
    lyrics: Array.isArray(t.lyrics) ? t.lyrics.slice(0, 160) : [],
    plainLyrics: typeof t.plainLyrics === 'string' ? t.plainLyrics.slice(0, 6000) : undefined,
    lyricsStatus: t.lyricsStatus,
    createdAt: typeof t.createdAt === 'number' ? t.createdAt : Date.now(),
  };
}

function sendJson(ws: WebSocket, payload: TwinServerEvent): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Ignore transient send errors on closing sockets
  }
}

function computeLivePosition(state: TwinRoomState): number {
  if (!state.isPlaying) return Math.max(0, state.positionSec);
  const elapsed = Math.max(0, (Date.now() - state.positionUpdatedAt) / 1000);
  const pos = state.positionSec + elapsed;
  if (state.currentTrack && state.currentTrack.duration > 0) {
    return Math.min(state.currentTrack.duration, pos);
  }
  return pos;
}

export function attachNoctyTwinServer(server: HttpServer, app: Express): void {
  const rooms = new Map<string, InternalRoom>();
  const socketMeta = new WeakMap<WebSocket, SocketMeta>();

  const wss = new WebSocketServer({ server, path: '/ws/twin' });

  const appendMessage = (room: InternalRoom, msg: TwinChatMessage) => {
    room.state.messages = [...room.state.messages.slice(-(MAX_MESSAGES - 1)), msg];
  };

  const broadcastRoomState = (room: InternalRoom) => {
    const snapshot: TwinRoomState = {
      ...room.state,
      positionSec: computeLivePosition(room.state),
      positionUpdatedAt: Date.now(),
    };
    room.state.positionSec = snapshot.positionSec;
    room.state.positionUpdatedAt = snapshot.positionUpdatedAt;

    const payload: TwinServerEvent = { type: 'room:state', room: snapshot };
    for (const conns of room.sockets.values()) {
      for (const ws of conns) {
        sendJson(ws, payload);
      }
    }
  };

  const broadcastRoomClosed = (
    room: InternalRoom,
    reason: 'ended' | 'kicked' | 'not_found',
    message: string,
    targetClientId?: string
  ) => {
    const payload: TwinServerEvent = {
      type: 'room:closed',
      code: room.state.code,
      reason,
      message,
    };
    if (targetClientId) {
      const conns = room.sockets.get(targetClientId);
      if (conns) {
        for (const ws of conns) {
          sendJson(ws, payload);
          const meta = socketMeta.get(ws);
          if (meta) meta.roomCode = null;
        }
      }
      return;
    }
    for (const conns of room.sockets.values()) {
      for (const ws of conns) {
        sendJson(ws, payload);
        const meta = socketMeta.get(ws);
        if (meta) meta.roomCode = null;
      }
    }
  };

  const scheduleCleanupIfEmpty = (room: InternalRoom) => {
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }
    if (room.state.participants.length === 0) {
      room.cleanupTimer = setTimeout(() => {
        const current = rooms.get(room.state.code);
        if (current && current.state.participants.length === 0) {
          rooms.delete(room.state.code);
        }
      }, EMPTY_ROOM_TTL_MS);
    }
  };

  const clearDisconnectTimer = (room: InternalRoom, clientId: string) => {
    const timer = room.disconnectTimers.get(clientId);
    if (timer) {
      clearTimeout(timer);
      room.disconnectTimers.delete(clientId);
    }
  };

  const finalizeParticipantDeparture = (room: InternalRoom, clientId: string) => {
    clearDisconnectTimer(room, clientId);
    const departing = room.state.participants.find((p) => p.id === clientId);
    if (!departing) return;

    room.state.participants = room.state.participants.filter((p) => p.id !== clientId);
    appendMessage(room, {
      id: makeId('sys'),
      senderId: 'system',
      senderName: 'Nocty Twin',
      text: `${departing.name} keluar dari ruang`,
      type: 'system',
      createdAt: Date.now(),
    });

    // Promote next online participant if host left
    if (room.state.hostId === clientId && room.state.participants.length > 0) {
      const nextHost =
        room.state.participants.find((p) => p.isOnline !== false) || room.state.participants[0];
      nextHost.isHost = true;
      room.state.hostId = nextHost.id;
      appendMessage(room, {
        id: makeId('sys'),
        senderId: 'system',
        senderName: 'Nocty Twin',
        text: `${nextHost.name} kini menjadi Host ruang`,
        type: 'system',
        createdAt: Date.now(),
      });
    }

    if (room.state.participants.length === 0) {
      scheduleCleanupIfEmpty(room);
    } else {
      broadcastRoomState(room);
    }
  };

  const removeClientFromCurrentRoom = (ws: WebSocket, clientId: string, explicitLeave = false) => {
    const meta = socketMeta.get(ws);
    if (!meta?.roomCode) return;
    const room = rooms.get(meta.roomCode);
    meta.roomCode = null;
    if (!room) return;

    const conns = room.sockets.get(clientId);
    if (conns) {
      conns.delete(ws);
      if (conns.size === 0) {
        room.sockets.delete(clientId);
      }
    }

    if (explicitLeave) {
      const remainingConns = room.sockets.get(clientId);
      if (remainingConns) {
        for (const s of remainingConns) {
          const m = socketMeta.get(s);
          if (m) m.roomCode = null;
        }
        room.sockets.delete(clientId);
      }
      finalizeParticipantDeparture(room, clientId);
      return;
    }

    // Unexpected socket close: mark offline first so peers see green -> gray dot, then evict after grace window
    if (!room.sockets.has(clientId)) {
      const target = room.state.participants.find((p) => p.id === clientId);
      if (!target) return;
      target.isOnline = false;
      target.lastSeenAt = Date.now();
      broadcastRoomState(room);

      clearDisconnectTimer(room, clientId);
      const roomCode = room.state.code;
      const timer = setTimeout(() => {
        const activeRoom = rooms.get(roomCode);
        if (!activeRoom) return;
        activeRoom.disconnectTimers.delete(clientId);
        if (!activeRoom.sockets.has(clientId)) {
          finalizeParticipantDeparture(activeRoom, clientId);
        }
      }, OFFLINE_GRACE_MS);
      room.disconnectTimers.set(clientId, timer);
    }
  };

  // Public rooms directory endpoint
  app.get('/api/twin/rooms', (_req, res) => {
    const list: TwinPublicRoomSummary[] = [];
    for (const room of rooms.values()) {
      if (!room.state.settings.isPublic || room.state.participants.length === 0) continue;
      const host = room.state.participants.find((p) => p.id === room.state.hostId);
      list.push({
        code: room.state.code,
        name: room.state.name,
        hostName: host?.name || 'Host',
        participantCount: room.state.participants.length,
        currentTrackTitle: room.state.currentTrack?.title,
        currentTrackArtist: room.state.currentTrack?.artist,
        currentTrackCover: room.state.currentTrack?.coverUrl,
      });
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ rooms: list.slice(0, 20) });
  });

  wss.on('connection', (ws: WebSocket) => {
    socketMeta.set(ws, { clientId: null, roomCode: null });

    ws.on('message', (rawData) => {
      let msg: TwinClientEvent;
      try {
        msg = JSON.parse(rawData.toString()) as TwinClientEvent;
      } catch {
        sendJson(ws, { type: 'error', code: 'BAD_JSON', message: 'Format pesan tidak valid.' });
        return;
      }

      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

      if (msg.type === 'ping') {
        sendJson(ws, { type: 'pong', serverTime: Date.now() });
        return;
      }

      const clientId = typeof msg.clientId === 'string' ? msg.clientId.trim().slice(0, 80) : '';
      if (!clientId) {
        sendJson(ws, { type: 'error', code: 'NO_CLIENT', message: 'ID peserta tidak valid.' });
        return;
      }

      const meta = socketMeta.get(ws) || { clientId: null, roomCode: null };
      meta.clientId = clientId;
      socketMeta.set(ws, meta);

      if (msg.type === 'room:create') {
        if (meta.roomCode) {
          removeClientFromCurrentRoom(ws, clientId, true);
        }

        const userName = sanitizeName(msg.userName, 'Pendengar Nocty', 28);
        const roomName = sanitizeName(msg.roomName, `Ruang ${userName}`, 40);
        const code = generateUniqueRoomCode(rooms);
        const initialTrack = sanitizeTrack(msg.initialTrack);
        const now = Date.now();

        const host: TwinParticipant = {
          id: clientId,
          name: userName,
          avatarSeed: userName,
          isHost: true,
          joinedAt: now,
          isOnline: true,
          lastSeenAt: now,
        };

        const state: TwinRoomState = {
          code,
          name: roomName,
          hostId: clientId,
          createdAt: now,
          participants: [host],
          currentTrack: initialTrack,
          isPlaying: Boolean(msg.isPlaying && initialTrack),
          positionSec: Number.isFinite(msg.positionSec) ? Math.max(0, msg.positionSec as number) : 0,
          positionUpdatedAt: now,
          queue: [],
          pendingRequests: [],
          messages: [
            {
              id: makeId('sys'),
              senderId: 'system',
              senderName: 'Nocty Twin',
              text: `${userName} membuka ${roomName}`,
              type: 'system',
              createdAt: now,
            },
          ],
          settings: {
            isPublic: msg.isPublic !== false,
            allowAllPlayback: false,
            allowMemberRequests: true,
            autoApproveRequests: false,
          },
        };

        const room: InternalRoom = {
          state,
          sockets: new Map([[clientId, new Set([ws])]]),
          disconnectTimers: new Map(),
          cleanupTimer: null,
        };
        rooms.set(code, room);
        meta.roomCode = code;
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'room:join') {
        const code = normalizeTwinRoomCode(msg.code || '');
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, {
            type: 'room:closed',
            code,
            reason: 'not_found',
            message: `Ruang dengan kode "${code}" tidak ditemukan atau sudah berakhir.`,
          });
          return;
        }

        if (meta.roomCode && meta.roomCode !== code) {
          removeClientFromCurrentRoom(ws, clientId, true);
        }

        if (room.cleanupTimer) {
          clearTimeout(room.cleanupTimer);
          room.cleanupTimer = null;
        }

        const userName = sanitizeName(msg.userName, 'Teman Nocty', 28);
        let conns = room.sockets.get(clientId);
        if (!conns) {
          conns = new Set();
          room.sockets.set(clientId, conns);
        }
        conns.add(ws);
        meta.roomCode = code;

        clearDisconnectTimer(room, clientId);
        const existing = room.state.participants.find((p) => p.id === clientId);
        const now = Date.now();
        if (existing) {
          existing.name = userName;
          existing.avatarSeed = userName;
          existing.isOnline = true;
          existing.lastSeenAt = now;
        } else {
          room.state.participants.push({
            id: clientId,
            name: userName,
            avatarSeed: userName,
            isHost: room.state.hostId === clientId,
            joinedAt: now,
            isOnline: true,
            lastSeenAt: now,
          });
          appendMessage(room, {
            id: makeId('sys'),
            senderId: 'system',
            senderName: 'Nocty Twin',
            text: `${userName} bergabung ke ruang`,
            type: 'system',
            createdAt: now,
          });
        }

        broadcastRoomState(room);
        return;
      }

      const room = meta.roomCode ? rooms.get(meta.roomCode) : undefined;
      if (!room) {
        sendJson(ws, {
          type: 'error',
          code: 'NOT_IN_ROOM',
          message: 'Kamu sedang tidak terhubung ke ruang Nocty Twin.',
        });
        return;
      }

      const isHost = room.state.hostId === clientId;
      const participant = room.state.participants.find((p) => p.id === clientId);

      switch (msg.type) {
        case 'room:leave': {
          removeClientFromCurrentRoom(ws, clientId, true);
          break;
        }

        case 'room:end': {
          if (!isHost) {
            sendJson(ws, { type: 'error', code: 'FORBIDDEN', message: 'Hanya Host yang dapat mengakhiri ruang.' });
            return;
          }
          broadcastRoomClosed(room, 'ended', 'Host mengakhiri ruang Dengar Bersama.');
          for (const timer of room.disconnectTimers.values()) {
            clearTimeout(timer);
          }
          room.disconnectTimers.clear();
          if (room.cleanupTimer) clearTimeout(room.cleanupTimer);
          rooms.delete(room.state.code);
          break;
        }

        case 'room:rename': {
          if (!isHost) return;
          const nextName = sanitizeName(msg.name, room.state.name, 40);
          if (nextName === room.state.name) return;
          room.state.name = nextName;
          appendMessage(room, {
            id: makeId('sys'),
            senderId: 'system',
            senderName: 'Nocty Twin',
            text: `Nama ruang diubah menjadi "${nextName}"`,
            type: 'system',
            createdAt: Date.now(),
          });
          broadcastRoomState(room);
          break;
        }

        case 'room:update-settings': {
          if (!isHost) return;
          const s = msg.settings || {};
          const nextSettings: TwinRoomSettings = {
            isPublic: typeof s.isPublic === 'boolean' ? s.isPublic : room.state.settings.isPublic,
            allowAllPlayback:
              typeof s.allowAllPlayback === 'boolean'
                ? s.allowAllPlayback
                : room.state.settings.allowAllPlayback,
            allowMemberRequests:
              typeof s.allowMemberRequests === 'boolean'
                ? s.allowMemberRequests
                : room.state.settings.allowMemberRequests,
            autoApproveRequests:
              typeof s.autoApproveRequests === 'boolean'
                ? s.autoApproveRequests
                : room.state.settings.autoApproveRequests,
          };
          room.state.settings = nextSettings;
          broadcastRoomState(room);
          break;
        }

        case 'room:kick': {
          if (!isHost) return;
          const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
          if (!targetId || targetId === clientId) return;
          const target = room.state.participants.find((p) => p.id === targetId);
          if (!target) return;

          broadcastRoomClosed(room, 'kicked', 'Kamu dikeluarkan oleh Host dari ruang.', targetId);
          clearDisconnectTimer(room, targetId);
          room.sockets.delete(targetId);
          room.state.participants = room.state.participants.filter((p) => p.id !== targetId);
          appendMessage(room, {
            id: makeId('sys'),
            senderId: 'system',
            senderName: 'Nocty Twin',
            text: `${target.name} dikeluarkan dari ruang`,
            type: 'system',
            createdAt: Date.now(),
          });
          broadcastRoomState(room);
          break;
        }

        case 'room:regenerate-code': {
          if (!isHost) return;
          const oldCode = room.state.code;
          const newCode = generateUniqueRoomCode(rooms);
          rooms.delete(oldCode);
          room.state.code = newCode;
          rooms.set(newCode, room);

          for (const conns of room.sockets.values()) {
            for (const s of conns) {
              const m = socketMeta.get(s);
              if (m) m.roomCode = newCode;
            }
          }

          appendMessage(room, {
            id: makeId('sys'),
            senderId: 'system',
            senderName: 'Nocty Twin',
            text: `Host memperbarui kode ruang menjadi ${newCode}`,
            type: 'system',
            createdAt: Date.now(),
          });
          broadcastRoomState(room);
          break;
        }

        case 'playback:sync': {
          if (!isHost && !room.state.settings.allowAllPlayback) {
            sendJson(ws, {
              type: 'error',
              code: 'FORBIDDEN',
              message: 'Hanya Host yang dapat mengatur musik saat ini.',
            });
            return;
          }
          const incomingTrack = sanitizeTrack(msg.track);
          if (incomingTrack) {
            room.state.currentTrack = incomingTrack;
          }
          room.state.isPlaying = Boolean(msg.isPlaying);
          room.state.positionSec = Number.isFinite(msg.positionSec)
            ? Math.max(0, msg.positionSec)
            : 0;
          room.state.positionUpdatedAt = Date.now();
          broadcastRoomState(room);
          break;
        }

        case 'queue:add': {
          const track = sanitizeTrack(msg.track);
          if (!track) return;
          if (!isHost && !room.state.settings.allowMemberRequests) {
            sendJson(ws, {
              type: 'error',
              code: 'FORBIDDEN',
              message: 'Host menonaktifkan usulan lagu dari anggota.',
            });
            return;
          }

          const item: TwinQueueItem = {
            id: makeId('q'),
            track,
            requestedById: clientId,
            requestedByName: participant?.name || 'Anggota',
            addedAt: Date.now(),
          };

          if (isHost || room.state.settings.autoApproveRequests) {
            if (!room.state.currentTrack) {
              room.state.currentTrack = track;
              room.state.isPlaying = true;
              room.state.positionSec = 0;
              room.state.positionUpdatedAt = Date.now();
            } else {
              room.state.queue = [...room.state.queue, item];
            }
            appendMessage(room, {
              id: makeId('sys'),
              senderId: 'system',
              senderName: 'Nocty Twin',
              text: `${item.requestedByName} menambahkan "${track.title}" ke antrean`,
              type: 'system',
              createdAt: Date.now(),
            });
          } else {
            room.state.pendingRequests = [...room.state.pendingRequests, item];
            appendMessage(room, {
              id: makeId('sys'),
              senderId: 'system',
              senderName: 'Nocty Twin',
              text: `${item.requestedByName} mengusulkan "${track.title}"`,
              type: 'system',
              createdAt: Date.now(),
            });
          }

          broadcastRoomState(room);
          break;
        }

        case 'queue:approve': {
          if (!isHost) return;
          const idx = room.state.pendingRequests.findIndex((item) => item.id === msg.itemId);
          if (idx === -1) return;
          const [approved] = room.state.pendingRequests.splice(idx, 1);
          if (!room.state.currentTrack) {
            room.state.currentTrack = approved.track;
            room.state.isPlaying = true;
            room.state.positionSec = 0;
            room.state.positionUpdatedAt = Date.now();
          } else {
            room.state.queue = [...room.state.queue, approved];
          }
          appendMessage(room, {
            id: makeId('sys'),
            senderId: 'system',
            senderName: 'Nocty Twin',
            text: `Usulan "${approved.track.title}" disetujui masuk antrean`,
            type: 'system',
            createdAt: Date.now(),
          });
          broadcastRoomState(room);
          break;
        }

        case 'queue:reject': {
          if (!isHost) return;
          const beforeLen = room.state.pendingRequests.length;
          room.state.pendingRequests = room.state.pendingRequests.filter(
            (item) => item.id !== msg.itemId
          );
          if (room.state.pendingRequests.length !== beforeLen) {
            broadcastRoomState(room);
          }
          break;
        }

        case 'queue:play-next': {
          if (!isHost && !room.state.settings.allowAllPlayback) return;
          if (room.state.queue.length === 0) return;
          const [nextItem, ...rest] = room.state.queue;
          room.state.queue = rest;
          room.state.currentTrack = nextItem.track;
          room.state.isPlaying = true;
          room.state.positionSec = 0;
          room.state.positionUpdatedAt = Date.now();
          broadcastRoomState(room);
          break;
        }

        case 'queue:remove': {
          if (!isHost) return;
          room.state.queue = room.state.queue.filter((item) => item.id !== msg.itemId);
          broadcastRoomState(room);
          break;
        }

        case 'chat:send': {
          const text = sanitizeName(msg.text, '', 280);
          if (!text) return;
          appendMessage(room, {
            id: makeId('msg'),
            senderId: clientId,
            senderName: participant?.name || 'Teman',
            text,
            type: 'chat',
            createdAt: Date.now(),
          });
          broadcastRoomState(room);
          break;
        }

        case 'pulse:send': {
          const unified = typeof msg.unified === 'string' ? msg.unified.slice(0, 24) : '2764-fe0f';
          const senderName = participant?.name || 'Teman';
          const pulseEvent: TwinServerEvent = {
            type: 'pulse:broadcast',
            senderId: clientId,
            senderName,
            unified,
            timestamp: Date.now(),
          };
          for (const [pid, conns] of room.sockets.entries()) {
            if (pid === clientId) continue;
            for (const s of conns) {
              sendJson(s, pulseEvent);
            }
          }
          break;
        }

        case 'presence:update': {
          if (!participant) return;
          const valid =
            msg.status === 'listening' ||
            msg.status === 'chill' ||
            msg.status === 'dnd' ||
            msg.status === 'hidden'
              ? msg.status
              : 'listening';
          participant.presenceStatus = valid;
          participant.lastSeenAt = Date.now();
          broadcastRoomState(room);
          break;
        }
      }
    });

    ws.on('close', () => {
      const m = socketMeta.get(ws);
      if (m?.clientId && m?.roomCode) {
        removeClientFromCurrentRoom(ws, m.clientId, false);
      }
    });
  });
}
