// /client/src/app/core/sessions/online-socket-session.service.ts
import { Injectable, computed, inject, signal } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import {
  ClientToServerEvents,
  PublicRoomState,
  QueueStatusUpdatePayload,
  ServerToClientEvents,
} from '@flip7/shared';
import { GameSessionAdapter } from './game-session.adapter';
import { AuthService } from '../auth/auth.service';
import { RuntimeConfigService } from '../config/runtime-config.service';

@Injectable({ providedIn: 'root' })
export class OnlineSocketSessionService extends GameSessionAdapter {
  private authService = inject(AuthService);
  private runtimeConfig = inject(RuntimeConfigService);

  private socket: Socket<ServerToClientEvents, ClientToServerEvents> | null = null;

  private readonly _roomState = signal<PublicRoomState | null>(null);
  private readonly _queueStatus = signal<QueueStatusUpdatePayload | null>(null);
  private readonly _isConnected = signal<boolean>(false);
  private readonly _serverError = signal<string | null>(null);

  public readonly roomState = this._roomState.asReadonly();
  public readonly queueStatus = this._queueStatus.asReadonly();
  public readonly isConnected = this._isConnected.asReadonly();
  public readonly serverError = this._serverError.asReadonly();

  /**
   * In Online mode, `myPlayerId` is strictly the authenticated user's UID.
   */
  public readonly myPlayerId = computed(() => {
    return this.authService.currentUser()?.uid ?? null;
  });

  public connect(): void {
    if (typeof window === 'undefined') return;
    const user = this.authService.currentUser();
    if (!user) return;

    if (this.socket?.active) {
      return;
    }

    this.disconnectSocketOnly();

    const endpoint = this.runtimeConfig.serverEndpoint() || window.location.origin;

    this.socket = io(endpoint, {
      path: '/socket.io',
      transports: ['polling', 'websocket'],
      auth: (callback) => {
        void this.authService.getIdToken().then((token) => callback({
          token,
          displayName: this.authService.currentUser()?.displayName,
        })).catch(() => callback({}));
      },
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    this.socket.on('connect', () => {
      this._isConnected.set(true);
      this._serverError.set(null);
    });

    this.socket.on('disconnect', () => {
      this._isConnected.set(false);
    });

    this.socket.on('connect_error', (err) => {
      this._isConnected.set(false);
      this._serverError.set(`Connection error: ${err.message}`);
    });

    this.socket.on('room:state_updated', (state: PublicRoomState) => {
      this._roomState.set(state);
      this._queueStatus.set(null);
    });

    this.socket.on('queue:status_update', (status: QueueStatusUpdatePayload) => {
      this._queueStatus.set(status);
    });

    this.socket.on('queue:match_found', () => {
      this._queueStatus.set(null);
    });

    this.socket.on('server:error', (payload) => {
      this._serverError.set(payload.message);
    });
  }

  public clearError(): void {
    this._serverError.set(null);
  }

  public createPrivateRoom(
    targetPoints: number,
    maxPlayers: number
  ): Promise<{ ok: boolean; roomId?: string; error?: string }> {
    this.connect();
    const user = this.authService.currentUser();
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Socket not initialized' });
        return;
      }
      this.socket.emit(
        'room:create',
        {
          targetPoints: String(targetPoints) as '100' | '150' | '200' | '300',
          maxPlayers,
          displayName: user?.displayName,
        },
        (res) => {
          if (!res.ok && res.error) {
            this._serverError.set(res.error);
          }
          resolve(res);
        }
      );
    });
  }

  public joinPrivateRoom(
    roomId: string
  ): Promise<{ ok: boolean; roomId?: string; error?: string }> {
    this.connect();
    const user = this.authService.currentUser();
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Socket not initialized' });
        return;
      }
      this.socket.emit(
        'room:join',
        {
          roomId: roomId.trim().toUpperCase(),
          displayName: user?.displayName,
        },
        (res) => {
          if (!res.ok && res.error) {
            this._serverError.set(res.error);
          }
          resolve(res);
        }
      );
    });
  }

  public startPrivateRoomMatch(): void {
    const roomId = this._roomState()?.roomId;
    if (!this.socket || !roomId) return;
    this.socket.emit('room:start', { roomId });
  }

  public joinMatchmakingQueue(targetPoints: number, maxPlayers: number): void {
    this.connect();
    const user = this.authService.currentUser();
    if (!this.socket) return;

    this._serverError.set(null);
    this._queueStatus.set({
      bucketKey: `${targetPoints}_${maxPlayers}`,
      targetPoints,
      maxPlayers,
      currentCount: 1,
      requiredCount: maxPlayers,
    });

    this.socket.emit('queue:join', {
      targetPoints: String(targetPoints) as '100' | '150' | '200' | '300',
      maxPlayers,
      displayName: user?.displayName,
    });
  }

  public leaveMatchmakingQueue(): void {
    this._queueStatus.set(null);
    if (!this.socket) return;
    this.socket.emit('queue:leave');
  }

  public override hit(): void {
    const state = this._roomState();
    if (!this.socket || !state) return;
    if (state.currentTurnPlayerId !== this.myPlayerId()) return;
    this.socket.emit('game:hit', { roomId: state.roomId });
  }

  public override bank(): void {
    const state = this._roomState();
    if (!this.socket || !state) return;
    if (state.currentTurnPlayerId !== this.myPlayerId()) return;
    this.socket.emit('game:bank', { roomId: state.roomId });
  }

  public override selectActionTarget(targetPlayerId: string): void {
    const state = this._roomState();
    if (!this.socket || !state) return;
    if (state.pendingInterrupt?.sourcePlayerId !== this.myPlayerId()) return;
    this.socket.emit('game:select_target', {
      roomId: state.roomId,
      targetPlayerId,
    });
  }

  public override startNextRound(): void {
    const state = this._roomState();
    if (!this.socket || !state) return;
    this.socket.emit('game:next_round', { roomId: state.roomId });
  }

  public override restartMatch(): void {
    const state = this._roomState();
    if (!this.socket || !state) return;
    this.socket.emit('game:restart', { roomId: state.roomId });
  }

  public override leaveSession(): void {
    const state = this._roomState();
    if (this.socket && state) {
      this.socket.emit('room:leave', { roomId: state.roomId });
    }
    this._roomState.set(null);
    this._queueStatus.set(null);
  }

  public disconnectSocketOnly(): void {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    this._isConnected.set(false);
  }
}
