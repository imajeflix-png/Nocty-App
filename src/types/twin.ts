import type { Track } from './music';

export type TwinPresenceStatus = 'listening' | 'chill' | 'dnd' | 'hidden';

export interface TwinParticipant {
  id: string;
  name: string;
  avatarSeed: string;
  avatarUrl?: string;
  isHost: boolean;
  joinedAt: number;
  isOnline?: boolean;
  lastSeenAt?: number;
  presenceStatus?: TwinPresenceStatus;
}

export interface TwinQueueItem {
  id: string;
  track: Track;
  requestedById: string;
  requestedByName: string;
  addedAt: number;
}

export interface TwinChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  type: 'chat' | 'system' | 'pulse' | 'picture';
  createdAt: number;
  emojiUnified?: string;
  mediaUrl?: string;
  trackData?: Track | null;
}

export interface TwinRoomSettings {
  isPublic: boolean;
  allowAllPlayback: boolean;
  allowMemberRequests: boolean;
  autoApproveRequests: boolean;
}

export interface TwinRoomState {
  code: string;
  name: string;
  hostId: string;
  createdAt: number;
  participants: TwinParticipant[];
  currentTrack: Track | null;
  isPlaying: boolean;
  positionSec: number;
  positionUpdatedAt: number;
  queue: TwinQueueItem[];
  pendingRequests: TwinQueueItem[];
  messages: TwinChatMessage[];
  settings: TwinRoomSettings;
}

export interface TwinPublicRoomSummary {
  code: string;
  name: string;
  hostName: string;
  participantCount: number;
  currentTrackTitle?: string;
  currentTrackArtist?: string;
  currentTrackCover?: string;
}

export type TwinClientEvent =
  | {
      type: 'room:create';
      clientId: string;
      userName: string;
      roomName?: string;
      initialTrack?: Track | null;
      isPlaying?: boolean;
      positionSec?: number;
      isPublic?: boolean;
    }
  | {
      type: 'room:join';
      clientId: string;
      userName: string;
      code: string;
    }
  | {
      type: 'room:leave';
      clientId: string;
    }
  | {
      type: 'room:end';
      clientId: string;
    }
  | {
      type: 'room:rename';
      clientId: string;
      name: string;
    }
  | {
      type: 'room:update-settings';
      clientId: string;
      settings: Partial<TwinRoomSettings>;
    }
  | {
      type: 'room:kick';
      clientId: string;
      targetId: string;
    }
  | {
      type: 'room:regenerate-code';
      clientId: string;
    }
  | {
      type: 'playback:sync';
      clientId: string;
      track: Track | null;
      isPlaying: boolean;
      positionSec: number;
      forceTrackChange?: boolean;
    }
  | {
      type: 'queue:add';
      clientId: string;
      track: Track;
    }
  | {
      type: 'queue:approve';
      clientId: string;
      itemId: string;
    }
  | {
      type: 'queue:reject';
      clientId: string;
      itemId: string;
    }
  | {
      type: 'queue:play-next';
      clientId: string;
    }
  | {
      type: 'queue:remove';
      clientId: string;
      itemId: string;
    }
  | {
      type: 'chat:send';
      clientId: string;
      text: string;
    }
  | {
      type: 'pulse:send';
      clientId: string;
      unified: string;
    }
  | {
      type: 'presence:update';
      clientId: string;
      status: TwinPresenceStatus;
    }
  | {
      type: 'ping';
    };

export type TwinServerEvent =
  | {
      type: 'room:state';
      room: TwinRoomState;
    }
  | {
      type: 'room:closed';
      code: string;
      reason: 'ended' | 'kicked' | 'not_found';
      message: string;
    }
  | {
      type: 'pulse:broadcast';
      senderId: string;
      senderName: string;
      unified: string;
      timestamp: number;
    }
  | {
      type: 'error';
      code: string;
      message: string;
    }
  | {
      type: 'pong';
      serverTime: number;
    };

export function normalizeTwinRoomCode(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8);
}

export function formatTwinRoomCode(raw: string): string {
  const clean = normalizeTwinRoomCode(raw);
  if (clean.length <= 4) return clean;
  return `${clean.slice(0, 4)} ${clean.slice(4)}`;
}
