import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOfficialDeck, Flip7GameEngine, PublicRoomState } from '@flip7/shared';
import { App } from './app';
import { GameSessionAdapter } from './core/sessions/game-session.adapter';
import { ActiveSessionCoordinatorService } from './core/sessions/active-session-coordinator.service';
import { RuntimeConfigService } from './core/config/runtime-config.service';
import { AuthService } from './core/auth/auth.service';
import { CardPreloaderService } from './game/card-preloader.service';
import { MotionPreferencesService } from './game/motion-preferences.service';

describe('choosing action targets at the table', () => {
  let app: App;
  let state: ReturnType<typeof signal<PublicRoomState>>;
  let myPlayerId: ReturnType<typeof signal<string>>;
  const selectTarget = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    selectTarget.mockReset();
    const engine = new Flip7GameEngine({ roomId: 'test', mode: 'ONLINE_PRIVATE', targetPoints: 200,
      maxPlayers: 3, hostPlayerId: 'a', initialPlayers: ['a', 'b', 'c'].map(id => ({ id, displayName: id })) }, () => 0);
    const deck = createOfficialDeck();
    engine.getInternalState().drawPile = ['NUM_1', 'NUM_2', 'NUM_3', 'ACT_FREEZE'].map(key => deck.splice(deck.findIndex(c => c.key === key), 1)[0]);
    engine.startRound();
    state = signal(engine.hit('b'));
    myPlayerId = signal('b');
    TestBed.configureTestingModule({ providers: [
      { provide: GameSessionAdapter, useValue: { roomState: state, myPlayerId, selectActionTarget: selectTarget } },
      { provide: ActiveSessionCoordinatorService, useValue: {} },
      { provide: RuntimeConfigService, useValue: {} },
      { provide: AuthService, useValue: {} },
      { provide: CardPreloaderService, useValue: {} },
      { provide: MotionPreferencesService, useValue: { reduced: () => false } },
    ] });
    app = TestBed.runInInjectionContext(() => new App());
    TestBed.tick();
  });
  afterEach(() => { app.ngOnDestroy(); TestBed.resetTestingModule(); vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('applies a desktop selection immediately and blocks a second submission', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })));
    app.onChooseTableTarget('c', new MouseEvent('click'));
    expect(selectTarget).toHaveBeenCalledExactlyOnceWith('c');
    app.onChooseTableTarget('a', new MouseEvent('click'));
    expect(selectTarget).toHaveBeenCalledTimes(1);
  });

  it('requires touch confirmation and lets a player cancel or change the target', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
    app.onChooseTableTarget('c', new MouseEvent('click'));
    expect(selectTarget).not.toHaveBeenCalled();
    expect(app.selectedTargetId()).toBe('c');
    app.selectedTargetId.set(null);
    app.onChooseTableTarget('a', new MouseEvent('click'));
    expect(app.selectedTargetId()).toBe('a');
    app.onSelectActionTarget('a');
    expect(selectTarget).toHaveBeenCalledExactlyOnceWith('a');
    expect(app.selectedTargetId()).toBeNull();
  });

  it('rejects spectators and stale or ineligible targets', () => {
    myPlayerId.set('a');
    app.onSelectActionTarget('c');
    expect(selectTarget).not.toHaveBeenCalled();
    myPlayerId.set('b');
    state.update(s => ({ ...s, pendingInterrupt: { ...s.pendingInterrupt!, eligibleTargetIds: ['b'] } }));
    TestBed.tick();
    app.onSelectActionTarget('c');
    expect(selectTarget).not.toHaveBeenCalled();
  });

  it('reorders only the displayed online mats and obeys the own-hand setting', () => {
    expect(app.displayedPlayers().map(player => player.id)).toEqual(['b', 'a', 'c']);
    expect(app.roomState()?.players.map(player => player.id)).toEqual(['a', 'b', 'c']);
    app.preferences.ownHandFirst.set(false);
    expect(app.displayedPlayers().map(player => player.id)).toEqual(['a', 'b', 'c']);
    state.update(room => ({ ...room, mode: 'OFFLINE' })); TestBed.tick();
    app.preferences.ownHandFirst.set(true);
    expect(app.displayedPlayers().map(player => player.id)).toEqual(['a', 'b', 'c']);
  });
});
