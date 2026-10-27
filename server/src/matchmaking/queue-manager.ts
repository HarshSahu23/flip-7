// /server/src/matchmaking/queue-manager.ts
import { Server, Socket } from 'socket.io';
import {
  ClientToServerEvents,
  ServerToClientEvents,
  QueueStatusUpdatePayload,
} from '@flip7/shared';
import { RoomManager } from '../rooms/room-manager.js';

export interface QueuedPlayer {
  userId: string;
  socketId: string;
  displayName: string;
  isGuest: boolean;
  email: string | null;
  joinedAt: number;
}

export class MatchmakingQueueManager {
  private buckets = new Map<string, QueuedPlayer[]>();

  constructor(
    private io: Server<ClientToServerEvents, ServerToClientEvents>,
    private roomManager: RoomManager
  ) {}

  public static getBucketKey(targetPoints: number, maxPlayers: number): string {
    return `${targetPoints}_${maxPlayers}`;
  }

  public joinQueue(
    socket: Socket<ClientToServerEvents, ServerToClientEvents>,
    params: {
      userId: string;
      displayName: string;
      isGuest: boolean;
      email: string | null;
      targetPoints: number;
      maxPlayers: number;
    }
  ): void {
    if (!this.roomManager.canCreateRoom()) {
      socket.emit('server:error', {
        code: 'SERVER_AT_CAPACITY',
        message: 'Server is currently at maximum room capacity (100 rooms). Please try again shortly.',
      });
      return;
    }

    // Remove user from any existing bucket first to prevent duplicates
    this.removeUserFromAllBuckets(params.userId);

    const bucketKey = MatchmakingQueueManager.getBucketKey(params.targetPoints, params.maxPlayers);
    const bucket = this.buckets.get(bucketKey) || [];

    bucket.push({
      userId: params.userId,
      socketId: socket.id,
      displayName: params.displayName,
      isGuest: params.isGuest,
      email: params.email,
      joinedAt: Date.now(),
    });

    this.buckets.set(bucketKey, bucket);

    // Broadcast updated status to everyone waiting in this bucket
    this.broadcastBucketStatus(bucketKey, params.targetPoints, params.maxPlayers);

    // Match Trigger: as soon as bucket.length >= maxPlayers, pop first maxPlayers and launch match
    if (bucket.length >= params.maxPlayers) {
      const matchedPlayers = bucket.splice(0, params.maxPlayers);
      if (bucket.length === 0) {
        this.buckets.delete(bucketKey);
      } else {
        this.broadcastBucketStatus(bucketKey, params.targetPoints, params.maxPlayers);
      }

      const room = this.roomManager.createRoom({
        mode: 'ONLINE_MATCHMAKING',
        targetPoints: params.targetPoints,
        maxPlayers: params.maxPlayers,
        hostPlayerId: matchedPlayers[0].userId,
      });

      if (!room) {
        for (const mp of matchedPlayers) {
          this.io.to(mp.socketId).emit('server:error', {
            code: 'SERVER_AT_CAPACITY',
            message: 'Server reached maximum room capacity.',
          });
        }
        return;
      }

      for (const mp of matchedPlayers) {
        room.addOrReconnectPlayer({
          id: mp.userId,
          displayName: mp.displayName,
          isGuest: mp.isGuest,
          email: mp.email,
        });
        const memberSocket = this.io.sockets.sockets.get(mp.socketId);
        if (memberSocket) {
          memberSocket.join(room.roomId);
        }
      }

      const initialState = room.startMatchmakingGame();

      for (const mp of matchedPlayers) {
        this.io.to(mp.socketId).emit('queue:match_found', { roomId: room.roomId });
      }
      this.io.to(room.roomId).emit('room:state_updated', initialState);
    }
  }

  public leaveQueue(userId: string): void {
    this.removeUserFromAllBuckets(userId);
  }

  public handleSocketDisconnect(socketId: string, userId?: string): void {
    for (const [bucketKey, bucket] of this.buckets.entries()) {
      const idx = bucket.findIndex(
        (p) => p.socketId === socketId || (userId && p.userId === userId)
      );
      if (idx !== -1) {
        bucket.splice(idx, 1);
        const [tpStr, mpStr] = bucketKey.split('_');
        const targetPoints = Number(tpStr);
        const maxPlayers = Number(mpStr);
        if (bucket.length === 0) {
          this.buckets.delete(bucketKey);
        } else {
          this.broadcastBucketStatus(bucketKey, targetPoints, maxPlayers);
        }
      }
    }
  }

  private removeUserFromAllBuckets(userId: string): void {
    for (const [bucketKey, bucket] of this.buckets.entries()) {
      const idx = bucket.findIndex((p) => p.userId === userId);
      if (idx !== -1) {
        bucket.splice(idx, 1);
        const [tpStr, mpStr] = bucketKey.split('_');
        const targetPoints = Number(tpStr);
        const maxPlayers = Number(mpStr);
        if (bucket.length === 0) {
          this.buckets.delete(bucketKey);
        } else {
          this.broadcastBucketStatus(bucketKey, targetPoints, maxPlayers);
        }
      }
    }
  }

  private broadcastBucketStatus(
    bucketKey: string,
    targetPoints: number,
    maxPlayers: number
  ): void {
    const bucket = this.buckets.get(bucketKey) || [];
    const payload: QueueStatusUpdatePayload = {
      bucketKey,
      targetPoints,
      maxPlayers,
      currentCount: bucket.length,
      requiredCount: maxPlayers,
    };

    for (const waiter of bucket) {
      this.io.to(waiter.socketId).emit('queue:status_update', payload);
    }
  }
}
