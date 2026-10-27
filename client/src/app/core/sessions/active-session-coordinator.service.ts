// /client/src/app/core/sessions/active-session-coordinator.service.ts
import { Injectable, computed, inject, signal } from '@angular/core';
import { PublicRoomState } from '@flip7/shared';
import { GameSessionAdapter } from './game-session.adapter';
import { OfflinePassAndPlaySessionService } from './offline-pass-and-play-session.service';
import { OnlineSocketSessionService } from './online-socket-session.service';

export type ActiveSessionKind = 'OFFLINE' | 'ONLINE' | null;

@Injectable({ providedIn: 'root' })
export class ActiveSessionCoordinatorService extends GameSessionAdapter {
  private offlineSession = inject(OfflinePassAndPlaySessionService);
  private onlineSession = inject(OnlineSocketSessionService);

  private readonly _activeKind = signal<ActiveSessionKind>(null);
  public readonly activeKind = this._activeKind.asReadonly();

  private activeDelegate = computed<GameSessionAdapter | null>(() => {
    const kind = this._activeKind();
    if (kind === 'OFFLINE') return this.offlineSession;
    if (kind === 'ONLINE') return this.onlineSession;
    return null;
  });

  public readonly roomState = computed<PublicRoomState | null>(() => {
    const delegate = this.activeDelegate();
    return delegate ? delegate.roomState() : null;
  });

  public readonly myPlayerId = computed<string | null>(() => {
    const delegate = this.activeDelegate();
    return delegate ? delegate.myPlayerId() : null;
  });

  public activateOfflineMode(config: {
    players: { name: string; color: string; avatarSeed: string }[];
    targetScore: number;
  }): void {
    this._activeKind.set('OFFLINE');
    this.offlineSession.startPassAndPlayMatch(config);
  }

  public activateOnlineMode(): void {
    this._activeKind.set('ONLINE');
    this.onlineSession.connect();
  }

  public override hit(): void {
    this.activeDelegate()?.hit();
  }

  public override bank(): void {
    this.activeDelegate()?.bank();
  }

  public override selectActionTarget(targetPlayerId: string): void {
    this.activeDelegate()?.selectActionTarget(targetPlayerId);
  }

  public override startNextRound(): void {
    this.activeDelegate()?.startNextRound();
  }

  public override restartMatch(): void {
    this.activeDelegate()?.restartMatch();
  }

  public override leaveSession(): void {
    this.activeDelegate()?.leaveSession();
    this._activeKind.set(null);
  }
}
