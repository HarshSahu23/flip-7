// /client/src/app/core/sessions/offline-pass-and-play-session.service.ts
import { Injectable, computed, signal } from '@angular/core';
import { Flip7GameEngine, PublicRoomState, RoundHistoryEntry } from '@flip7/shared';
import { GameSessionAdapter } from './game-session.adapter';

const OFFLINE_HISTORY_STORAGE_KEY = 'flip7_offline_match_history_v1';

export interface OfflineMatchArchiveEntry {
  id: string;
  completedAt: number;
  targetPoints: number;
  winnerName: string;
  rounds: RoundHistoryEntry[];
}

@Injectable({ providedIn: 'root' })
export class OfflinePassAndPlaySessionService extends GameSessionAdapter {
  private engine: Flip7GameEngine | null = null;
  private readonly _roomState = signal<PublicRoomState | null>(null);

  public readonly roomState = this._roomState.asReadonly();

  /**
   * In Offline Pass-and-Play mode, `myPlayerId` dynamically tracks `currentTurnPlayerId`
   * so whichever player is currently at the laptop can click Hit, Bank, or choose action targets.
   */
  public readonly myPlayerId = computed(() => {
    const state = this._roomState();
    return state?.currentTurnPlayerId ?? null;
  });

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

    this.engine = new Flip7GameEngine({
      roomId: 'LOCAL',
      mode: 'OFFLINE',
      targetPoints: config.targetScore,
      maxPlayers: initialPlayers.length,
      hostPlayerId: initialPlayers[0]?.id || 'local_p_1',
      initialPlayers,
    });

    const startedState = this.engine.startRound(false);
    this._roomState.set(startedState);
  }

  public override hit(): void {
    if (!this.engine) return;
    const nextState = this.engine.hit();
    this._roomState.set(nextState);
    this.checkArchiveMatch(nextState);
  }

  public override bank(): void {
    if (!this.engine) return;
    const nextState = this.engine.bank();
    this._roomState.set(nextState);
    this.checkArchiveMatch(nextState);
  }

  public override selectActionTarget(targetPlayerId: string): void {
    if (!this.engine) return;
    const nextState = this.engine.selectActionTarget(targetPlayerId);
    this._roomState.set(nextState);
    this.checkArchiveMatch(nextState);
  }

  public override startNextRound(): void {
    if (!this.engine) return;
    const nextState = this.engine.startRound(true);
    this._roomState.set(nextState);
  }

  public override restartMatch(): void {
    if (!this.engine) return;
    const nextState = this.engine.restartMatch();
    this._roomState.set(nextState);
  }

  public override leaveSession(): void {
    this.engine = null;
    this._roomState.set(null);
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
