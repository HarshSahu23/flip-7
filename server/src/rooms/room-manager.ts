// /server/src/rooms/room-manager.ts
import crypto from 'node:crypto';
import { GameRoom } from './game-room.js';

// Unambiguous uppercase alphanumeric alphabet (excludes 0, O, 1, I)
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export class RoomManager {
  public readonly maxActiveRooms: number;
  private rooms = new Map<string, GameRoom>();
  private gcTimer: ReturnType<typeof setInterval> | null = null;
  private onAutoStateUpdate: ((room: GameRoom, state: import('@flip7/shared').PublicRoomState) => void) | null = null;

  constructor(
    maxActiveRooms = Number(process.env['MAX_ACTIVE_ROOMS'] || 100),
    onAutoStateUpdate?: (room: GameRoom, state: import('@flip7/shared').PublicRoomState) => void
  ) {
    this.maxActiveRooms = maxActiveRooms;
    this.onAutoStateUpdate = onAutoStateUpdate ?? null;
    this.startGarbageCollector();
  }

  public setAutoStateUpdateListener(
    listener: (room: GameRoom, state: import('@flip7/shared').PublicRoomState) => void
  ): void {
    this.onAutoStateUpdate = listener;
    for (const room of this.rooms.values()) room.setAutoStateUpdateListener(listener);
  }

  public canCreateRoom(): boolean {
    return this.rooms.size < this.maxActiveRooms;
  }

  public getActiveRoomCount(): number {
    return this.rooms.size;
  }

  public getRoom(roomId: string): GameRoom | undefined {
    return this.rooms.get(roomId.toUpperCase());
  }

  public findRoomsByUserId(userId: string): GameRoom[] {
    const found: GameRoom[] = [];
    for (const room of this.rooms.values()) {
      if (room.hasPlayer(userId)) {
        found.push(room);
      }
    }
    return found;
  }

  public createRoom(options: {
    mode: 'ONLINE_PRIVATE' | 'ONLINE_MATCHMAKING';
    targetPoints: number;
    maxPlayers: number;
    hostPlayerId: string;
  }): GameRoom | null {
    if (!this.canCreateRoom()) {
      return null;
    }

    const roomId = this.generateUniqueRoomCode();
    const room = new GameRoom({
      roomId,
      mode: options.mode,
      targetPoints: options.targetPoints,
      maxPlayers: options.maxPlayers,
      hostPlayerId: options.hostPlayerId,
      onAutoStateUpdate: this.onAutoStateUpdate ?? undefined,
    });

    this.rooms.set(roomId, room);
    return room;
  }

  public deleteRoom(roomId: string): void {
    const key = roomId.toUpperCase();
    const existing = this.rooms.get(key);
    if (existing) {
      existing.dispose();
      this.rooms.delete(key);
    }
  }

  private generateUniqueRoomCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        const idx = crypto.randomInt(0, ROOM_CODE_ALPHABET.length);
        code += ROOM_CODE_ALPHABET[idx];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new Error('Failed to generate unique room code');
  }

  /**
   * Idle Garbage Collection:
   * Runs every 60,000ms (1 minute).
   * Destroys any room where:
   * - Date.now() - room.lastActivityAt > 15 minutes (15 * 60 * 1000)
   * - Or all players have been disconnected for > 3 minutes (3 * 60 * 1000)
   * - Or waiting room has 0 players
   */
  private startGarbageCollector(): void {
    this.gcTimer = setInterval(() => {
      const now = Date.now();
      const IDLE_LIMIT_MS = 15 * 60 * 1000;
      const DISCONNECT_LIMIT_MS = 3 * 60 * 1000;

      for (const [roomId, room] of this.rooms.entries()) {
        const state = room.getPublicState();
        if (state.players.length === 0) {
          room.dispose();
          this.rooms.delete(roomId);
          continue;
        }
        if (now - room.lastActivityAt > IDLE_LIMIT_MS) {
          room.dispose();
          this.rooms.delete(roomId);
          continue;
        }
        if (room.allDisconnectedAt !== null && now - room.allDisconnectedAt > DISCONNECT_LIMIT_MS) {
          room.dispose();
          this.rooms.delete(roomId);
        }
      }
    }, 60_000);

    if (this.gcTimer.unref) {
      this.gcTimer.unref();
    }
  }
}
