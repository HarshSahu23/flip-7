// /server/src/rooms/game-room.ts
import crypto from 'node:crypto';
import { Flip7GameEngine, PublicRoomState } from '@flip7/shared';

export class GameRoom {
  public readonly roomId: string;
  public readonly mode: 'ONLINE_PRIVATE' | 'ONLINE_MATCHMAKING';
  public lastActivityAt: number = Date.now();
  public allDisconnectedAt: number | null = null;

  private engine: Flip7GameEngine;
  private playerEmails = new Map<string, string | null>();
  private hasPersistedGameOver = false;

  constructor(options: {
    roomId: string;
    mode: 'ONLINE_PRIVATE' | 'ONLINE_MATCHMAKING';
    targetPoints: number;
    maxPlayers: number;
    hostPlayerId: string;
  }) {
    this.roomId = options.roomId;
    this.mode = options.mode;

    // Use crypto.randomInt for authoritative server-side Fisher-Yates shuffle
    this.engine = new Flip7GameEngine(
      {
        roomId: options.roomId,
        mode: options.mode,
        targetPoints: options.targetPoints,
        maxPlayers: options.maxPlayers,
        hostPlayerId: options.hostPlayerId,
      },
      (maxExclusive) => crypto.randomInt(0, maxExclusive)
    );
  }

  public touch(): void {
    this.lastActivityAt = Date.now();
  }

  public getPublicState(): PublicRoomState {
    return this.engine.getPublicState();
  }

  public getPlayerEmails(): Map<string, string | null> {
    return this.playerEmails;
  }

  public isGameOverPersisted(): boolean {
    return this.hasPersistedGameOver;
  }

  public markGameOverPersisted(): void {
    this.hasPersistedGameOver = true;
  }

  public hasPlayer(userId: string): boolean {
    return this.engine.getPublicState().players.some((p) => p.id === userId);
  }

  public addOrReconnectPlayer(player: {
    id: string;
    displayName: string;
    isGuest: boolean;
    email?: string | null;
  }): boolean {
    this.touch();
    this.allDisconnectedAt = null;
    if (player.email !== undefined) {
      this.playerEmails.set(player.id, player.email);
    }
    return this.engine.addPlayer({
      id: player.id,
      displayName: player.displayName,
      isGuest: player.isGuest,
    });
  }

  public handlePlayerDisconnect(userId: string): void {
    this.touch();
    this.engine.setPlayerConnected(userId, false);
    const state = this.engine.getPublicState();
    const anyConnected = state.players.some((p) => p.isConnected);
    if (!anyConnected) {
      this.allDisconnectedAt = Date.now();
    }
  }

  public removePlayer(userId: string): void {
    this.touch();
    this.engine.removePlayer(userId);
    const state = this.engine.getPublicState();
    const anyConnected = state.players.some((p) => p.isConnected);
    if (!anyConnected) {
      this.allDisconnectedAt = Date.now();
    }
  }

  public startGame(requesterUserId: string): { ok: boolean; error?: string; state: PublicRoomState } {
    this.touch();
    const current = this.engine.getPublicState();
    if (current.hostPlayerId !== requesterUserId && this.mode === 'ONLINE_PRIVATE') {
      return { ok: false, error: 'Only the room host can start the match.', state: current };
    }
    if (current.players.length < 2) {
      return { ok: false, error: 'At least 2 players are required to start.', state: current };
    }
    this.hasPersistedGameOver = false;
    const state = this.engine.startRound(false);
    return { ok: true, state };
  }

  public startMatchmakingGame(): PublicRoomState {
    this.touch();
    this.hasPersistedGameOver = false;
    return this.engine.startRound(false);
  }

  /**
   * Enforces strict Turn Ownership: rejects any hit call where userId !== currentTurnPlayerId
   */
  public hit(userId: string): { ok: boolean; error?: string; state: PublicRoomState } {
    this.touch();
    const current = this.engine.getPublicState();
    if (current.currentTurnPlayerId !== userId) {
      return {
        ok: false,
        error: 'Not your turn to flip a card.',
        state: current,
      };
    }
    const nextState = this.engine.hit(userId);
    return { ok: true, state: nextState };
  }

  /**
   * Enforces strict Turn Ownership: rejects any bank call where userId !== currentTurnPlayerId
   */
  public bank(userId: string): { ok: boolean; error?: string; state: PublicRoomState } {
    this.touch();
    const current = this.engine.getPublicState();
    if (current.currentTurnPlayerId !== userId) {
      return {
        ok: false,
        error: 'Not your turn to bank points.',
        state: current,
      };
    }
    if (!this.engine.canActivePlayerBank()) {
      return {
        ok: false,
        error: 'You must have at least 1 card in front of you during normal turns to bank.',
        state: current,
      };
    }
    const nextState = this.engine.bank(userId);
    return { ok: true, state: nextState };
  }

  public selectTarget(
    userId: string,
    targetPlayerId: string
  ): { ok: boolean; error?: string; state: PublicRoomState } {
    this.touch();
    const current = this.engine.getPublicState();
    if (
      current.status !== 'AWAITING_ACTION_TARGET' ||
      !current.pendingInterrupt ||
      current.pendingInterrupt.sourcePlayerId !== userId
    ) {
      return {
        ok: false,
        error: 'You do not have a pending action card to target.',
        state: current,
      };
    }
    const nextState = this.engine.selectActionTarget(targetPlayerId, userId);
    return { ok: true, state: nextState };
  }

  public startNextRound(userId: string): { ok: boolean; error?: string; state: PublicRoomState } {
    this.touch();
    const current = this.engine.getPublicState();
    if (current.status !== 'ROUND_SUMMARY') {
      return { ok: false, error: 'Round is not in summary state.', state: current };
    }
    if (!this.hasPlayer(userId)) {
      return { ok: false, error: 'Not a member of this room.', state: current };
    }
    const nextState = this.engine.startRound(true);
    return { ok: true, state: nextState };
  }

  public restartMatch(userId: string): { ok: boolean; error?: string; state: PublicRoomState } {
    this.touch();
    const current = this.engine.getPublicState();
    if (current.status !== 'GAME_OVER') {
      return { ok: false, error: 'Match is not over yet.', state: current };
    }
    if (!this.hasPlayer(userId)) {
      return { ok: false, error: 'Not a member of this room.', state: current };
    }
    this.hasPersistedGameOver = false;
    const nextState = this.engine.restartMatch();
    return { ok: true, state: nextState };
  }
}
