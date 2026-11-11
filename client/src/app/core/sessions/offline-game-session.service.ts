import { Injectable, computed, signal } from '@angular/core';
import {
  AUTO_DEAL_INTERVAL_MS,
  BotDifficulty,
  clampPlayerCount,
  chooseBotMove,
  Flip7GameEngine,
  MAX_OFFLINE_BOT_PLAYERS,
  PublicRoomState,
  RoundHistoryEntry,
} from '@flip7/shared';
import { GameSessionAdapter } from './game-session.adapter';

const OFFLINE_HISTORY_STORAGE_KEY = 'flip7_offline_match_history_v1';
const LOCAL_HUMAN_ID = 'local_p_1';
const BOT_THINKING_DELAY_MS = 450;

export interface OfflineBotsConfig {
  playerCount: number;
  targetScore: number;
  difficulty: BotDifficulty;
}

export interface OfflineMatchArchiveEntry {
  id: string;
  completedAt: number;
  targetPoints: number;
  winnerName: string;
  rounds: RoundHistoryEntry[];
}

@Injectable({ providedIn: 'root' })
export class OfflineGameSessionService extends GameSessionAdapter {
  private engine: Flip7GameEngine | null = null;
  private readonly _roomState = signal<PublicRoomState | null>(null);
  private readonly _botDifficulty = signal<BotDifficulty | null>(null);
  private automaticTimer: ReturnType<typeof setTimeout> | null = null;
  private botPresentationReady = false;

  public readonly roomState = this._roomState.asReadonly();
  public readonly botDifficulty = this._botDifficulty.asReadonly();

  public readonly myPlayerId = computed(() => {
    const state = this._roomState();
    if (!state) return null;
    return this.botDifficulty() ? LOCAL_HUMAN_ID : state.currentTurnPlayerId;
  });

  private clearAutomaticTimer(): void {
    if (this.automaticTimer !== null) {
      clearTimeout(this.automaticTimer);
      this.automaticTimer = null;
    }
  }

  private hasForcedDraw(state: PublicRoomState): boolean {
    return state.status === 'IN_PROGRESS' && (state.flipThreeActive?.remainingDraws ?? 0) > 0;
  }

  private publish(state: PublicRoomState): void {
    this.botPresentationReady = false;
    this._roomState.set(state);
    this.checkArchiveMatch(state);
    this.scheduleAutomaticMove(state);
  }

  public setBotsPresentationReady(ready: boolean): void {
    const state = this._roomState();
    if (!state || !this.botDifficulty() || this.botPresentationReady === ready) return;
    this.botPresentationReady = ready;
    // Forced draws keep their own rhythm, independent of voluntary bot decisions.
    if (!this.hasForcedDraw(state)) this.scheduleAutomaticMove(state);
  }

  private scheduleAutomaticMove(state: PublicRoomState): void {
    this.clearAutomaticTimer();
    const engine = this.engine;
    if (!engine) return;

    if (this.hasForcedDraw(state)) {
      this.scheduleMove(engine, state, AUTO_DEAL_INTERVAL_MS, () => engine.advanceFlipThree());
      return;
    }

    const difficulty = this.botDifficulty();
    if (!difficulty || !this.botPresentationReady) return;
    const actorId = state.status === 'AWAITING_ACTION_TARGET' ? state.pendingInterrupt?.sourcePlayerId
      : state.status === 'IN_PROGRESS' ? state.currentTurnPlayerId : null;
    if (!actorId || actorId === LOCAL_HUMAN_ID) return;

    this.scheduleMove(engine, state, BOT_THINKING_DELAY_MS, () => {
      const move = chooseBotMove(engine, actorId, difficulty);
      switch (move?.type) {
        case 'HIT': return engine.hit(actorId);
        case 'BANK': return engine.bank(actorId);
        case 'SELECT_TARGET': return engine.selectActionTarget(move.targetPlayerId, actorId);
        default: return null;
      }
    });
  }

  private scheduleMove(
    engine: Flip7GameEngine,
    state: PublicRoomState,
    delayMs: number,
    move: () => PublicRoomState | null,
  ): void {
    this.automaticTimer = setTimeout(() => {
      this.automaticTimer = null;
      if (this.engine !== engine || this._roomState() !== state) return;
      const nextState = move();
      if (nextState) this.publish(nextState);
    }, delayMs);
  }

  public startPassAndPlayMatch(config: {
    players: { name: string; color: string; avatarSeed: string }[];
    targetScore: number;
  }): void {
    const initialPlayers = config.players.map((p, idx) => ({
      id: `local_p_${idx + 1}`,
      displayName: p.name,
      color: p.color,
      avatarSeed: p.avatarSeed,
      isGuest: true,
    }));
    this.startMatch(initialPlayers, config.targetScore, null);
  }

  public startBotsMatch(config: OfflineBotsConfig): void {
    const playerCount = clampPlayerCount(config.playerCount, MAX_OFFLINE_BOT_PLAYERS);
    const players = [
      { id: LOCAL_HUMAN_ID, displayName: 'You' },
      ...Array.from({ length: playerCount - 1 }, (_, i) => ({
        id: `local_bot_${i + 1}`,
        displayName: `Bot ${i + 1}`,
      })),
    ];
    this.startMatch(players, config.targetScore, config.difficulty);
  }

  private startMatch(
    initialPlayers: { id: string; displayName: string; color?: string; avatarSeed?: string; isGuest?: boolean }[],
    targetScore: number,
    difficulty: BotDifficulty | null,
  ): void {
    this.clearAutomaticTimer();
    this.engine = new Flip7GameEngine({
      roomId: 'LOCAL',
      mode: 'OFFLINE',
      targetPoints: targetScore,
      maxPlayers: initialPlayers.length,
      hostPlayerId: LOCAL_HUMAN_ID,
      initialPlayers,
    });
    this._botDifficulty.set(difficulty);
    this.publish(this.engine.startRound(false));
  }

  public override hit(): void {
    const state = this._roomState();
    const actorId = this.myPlayerId();
    if (!this.engine || !actorId || state?.currentTurnPlayerId !== actorId || state.flipThreeActive ||
      !this.engine.canActivePlayerHit()) return;
    this.publish(this.engine.hit(actorId));
  }

  public override bank(): void {
    const actorId = this.myPlayerId();
    if (!this.engine || !actorId || this._roomState()?.currentTurnPlayerId !== actorId ||
      !this.engine.canActivePlayerBank()) return;
    this.publish(this.engine.bank(actorId));
  }

  public override selectActionTarget(targetPlayerId: string): void {
    const interrupt = this._roomState()?.pendingInterrupt;
    const actorId = this.myPlayerId();
    if (!this.engine || !actorId || interrupt?.sourcePlayerId !== actorId ||
      !interrupt.eligibleTargetIds.includes(targetPlayerId)) return;
    this.publish(this.engine.selectActionTarget(targetPlayerId, actorId));
  }

  public override startNextRound(): void {
    if (!this.engine || this._roomState()?.status !== 'ROUND_SUMMARY') return;
    this.publish(this.engine.startRound(true));
  }

  public override restartMatch(): void {
    if (!this.engine || this._roomState()?.status !== 'GAME_OVER') return;
    this.publish(this.engine.restartMatch());
  }

  public override leaveSession(): void {
    this.clearAutomaticTimer();
    this.engine = null;
    this.botPresentationReady = false;
    this._roomState.set(null);
    this._botDifficulty.set(null);
  }

  public getArchivedOfflineMatches(): OfflineMatchArchiveEntry[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(OFFLINE_HISTORY_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as OfflineMatchArchiveEntry[]) : [];
    } catch {
      return [];
    }
  }

  private checkArchiveMatch(state: PublicRoomState): void {
    if (state.status !== 'GAME_OVER' || typeof window === 'undefined') return;
    const winner = state.players.find((p) => p.id === state.winnerId);
    const entry: OfflineMatchArchiveEntry = {
      id: `offline_${Date.now()}`,
      completedAt: Date.now(),
      targetPoints: state.config.targetPoints,
      winnerName: winner?.displayName || 'Winner',
      rounds: state.roundHistory,
    };
    const existing = this.getArchivedOfflineMatches();
    const updated = [entry, ...existing].slice(0, 20);
    try {
      localStorage.setItem(OFFLINE_HISTORY_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore quota errors
    }
  }
}
