// /shared/src/events/socket.events.ts
import { PublicRoomState } from '../models/game.models.js';

export interface CreateRoomPayload {
  targetPoints: '100' | '150' | '200' | '300' | number;
  maxPlayers: number;
  displayName?: string;
}

export interface JoinRoomPayload {
  roomId: string;
  displayName?: string;
}

export interface TargetActionPayload {
  roomId: string;
  targetPlayerId: string;
}

export interface RoomActionPayload {
  roomId: string;
}

export interface QueueJoinPayload {
  targetPoints: '100' | '150' | '200' | '300' | number;
  maxPlayers: number;
  displayName?: string;
}

export interface QueueStatusUpdatePayload {
  bucketKey: string;
  targetPoints: number;
  maxPlayers: number;
  currentCount: number;
  requiredCount: number;
}

export interface QueueMatchFoundPayload {
  roomId: string;
}

export interface ServerErrorPayload {
  code: string;
  message: string;
}

export interface ClientToServerEvents {
  'room:create': (
    payload: CreateRoomPayload,
    callback?: (res: { ok: boolean; roomId?: string; error?: string }) => void
  ) => void;
  'room:join': (
    payload: JoinRoomPayload,
    callback?: (res: { ok: boolean; roomId?: string; error?: string }) => void
  ) => void;
  'room:leave': (payload: RoomActionPayload) => void;
  'room:start': (payload: RoomActionPayload) => void;
  'game:hit': (payload: RoomActionPayload) => void;
  'game:bank': (payload: RoomActionPayload) => void;
  'game:select_target': (payload: TargetActionPayload) => void;
  'game:next_round': (payload: RoomActionPayload) => void;
  'game:restart': (payload: RoomActionPayload) => void;
  'queue:join': (payload: QueueJoinPayload) => void;
  'queue:leave': () => void;
}

export interface ServerToClientEvents {
  'room:state_updated': (state: PublicRoomState) => void;
  'queue:status_update': (status: QueueStatusUpdatePayload) => void;
  'queue:match_found': (data: QueueMatchFoundPayload) => void;
  'server:error': (error: ServerErrorPayload) => void;
}
