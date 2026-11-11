import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AUTO_DEAL_INTERVAL_MS, Flip7GameEngine, createOfficialDeck } from '@flip7/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ActiveSessionCoordinatorService } from './active-session-coordinator.service';
import { OfflineGameSessionService } from './offline-game-session.service';
import { OnlineSocketSessionService } from './online-socket-session.service';

const startRound = Flip7GameEngine.prototype.startRound;
const botsConfig = { playerCount: 2, targetScore: 200, difficulty: 'medium' } as const;

function deal(...keys: string[]): void {
  vi.spyOn(Flip7GameEngine.prototype, 'startRound').mockImplementation(function (
    this: Flip7GameEngine, incrementRound?: boolean,
  ) {
    if (!incrementRound) {
      const deck = createOfficialDeck();
      this.getInternalState().drawPile = keys.map(key => deck.splice(deck.findIndex(card => card.key === key), 1)[0]);
    }
    return startRound.call(this, incrementRound);
  });
}

describe('offline bot games', () => {
  let session: OfflineGameSessionService;

  beforeEach(() => {
    vi.useFakeTimers();
    let random = 0;
    vi.spyOn(Math, 'random').mockImplementation(() => (++random % 1000) / 10_000);
    session = new OfflineGameSessionService();
  });

  afterEach(() => {
    session.leaveSession();
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('seats one human and up to 63 bots', () => {
    session.startBotsMatch({ ...botsConfig, playerCount: 65 });
    const players = session.roomState()!.players;
    expect(players).toHaveLength(64);
    expect(session.myPlayerId()).toBe(players[0].id);
    expect(players[63].displayName).toBe('Bot 63');
    expect(new Set(players.map(player => player.id)).size).toBe(64);
  });

  it('waits for presentation and leaves human controls with the human seat', () => {
    deal('NUM_1', 'NUM_2');
    session.startBotsMatch(botsConfig);
    const opening = session.roomState()!;
    const [human, bot] = opening.players;
    expect(opening.currentTurnPlayerId).toBe(bot.id);
    expect(session.myPlayerId()).toBe(human.id);

    session.hit();
    session.bank();
    vi.runOnlyPendingTimers();
    expect(session.roomState()).toBe(opening);

    session.setBotsPresentationReady(true);
    session.setBotsPresentationReady(false);
    vi.runOnlyPendingTimers();
    expect(session.roomState()).toBe(opening);

    session.setBotsPresentationReady(true);
    vi.runOnlyPendingTimers();
    expect(session.roomState()?.players[1].status).toBe('BANKED');
    expect(session.roomState()?.currentTurnPlayerId).toBe(human.id);
    session.bank();
    expect(session.roomState()?.status).toBe('ROUND_SUMMARY');
    session.setBotsPresentationReady(true);
    vi.runOnlyPendingTimers();
    expect(session.roomState()?.status).toBe('ROUND_SUMMARY');
    session.startNextRound();
    expect(session.roomState()?.roundNumber).toBe(2);
    expect(session.botDifficulty()).toBe('medium');
  });

  it('lets a bot resolve its opening action and prevents the human from taking over', () => {
    deal('ACT_FREEZE', 'NUM_2');
    session.startBotsMatch(botsConfig);
    const interrupt = session.roomState()!.pendingInterrupt!;
    const humanId = session.myPlayerId()!;
    expect(interrupt.sourcePlayerId).not.toBe(humanId);
    session.selectActionTarget(humanId);
    expect(session.roomState()?.pendingInterrupt).toBe(interrupt);

    session.setBotsPresentationReady(true);
    vi.runOnlyPendingTimers();
    const state = session.roomState()!;
    expect(state.pendingInterrupt).toBeNull();
    expect(state.actionFeed).toEqual(expect.arrayContaining([
      expect.objectContaining({ actorId: interrupt.sourcePlayerId, targetId: expect.any(String) }),
    ]));
  });

  it('automatically deals forced cards, then waits to present a nested bot target choice', () => {
    deal('NUM_1', 'ACT_FLIP_THREE', 'NUM_2', 'ACT_FREEZE', 'NUM_3');
    session.startBotsMatch(botsConfig);
    const [human, bot] = session.roomState()!.players;
    expect(session.roomState()?.pendingInterrupt?.sourcePlayerId).toBe(human.id);
    session.selectActionTarget(bot.id);
    expect(session.roomState()?.flipThreeActive?.remainingDraws).toBe(3);

    vi.advanceTimersByTime(AUTO_DEAL_INTERVAL_MS - 1);
    expect(session.roomState()?.flipThreeActive?.remainingDraws).toBe(3);
    vi.advanceTimersByTime(1);
    expect(session.roomState()?.flipThreeActive?.remainingDraws).toBe(2);
    vi.advanceTimersByTime(AUTO_DEAL_INTERVAL_MS * 2);
    const interrupted = session.roomState()!;
    expect(interrupted.pendingInterrupt?.sourcePlayerId).toBe(bot.id);
    vi.runOnlyPendingTimers();
    expect(session.roomState()).toBe(interrupted);

    session.setBotsPresentationReady(true);
    vi.runOnlyPendingTimers();
    expect(session.roomState()?.pendingInterrupt).toBeNull();
  });

  it('retains the same seats and difficulty when a completed bot match is restarted', () => {
    deal('NUM_1', 'NUM_2');
    session.startBotsMatch({ ...botsConfig, targetScore: 1 });
    session.setBotsPresentationReady(true);
    vi.runOnlyPendingTimers();
    session.bank();
    expect(session.roomState()?.status).toBe('GAME_OVER');
    session.restartMatch();
    const restarted = session.roomState()!;
    expect(restarted.players.map(player => [player.displayName, player.totalScore])).toEqual([['You', 0], ['Bot 1', 0]]);
    expect(session.botDifficulty()).toBe('medium');
    vi.runOnlyPendingTimers();
    expect(session.roomState()).toBe(restarted);
  });

  it('cancels bot timers when switching to pass and play or online', () => {
    deal('NUM_1', 'NUM_2');
    const connect = vi.fn();
    TestBed.configureTestingModule({ providers: [
      { provide: OfflineGameSessionService, useValue: session },
      { provide: OnlineSocketSessionService, useValue: { roomState: signal(null), myPlayerId: signal(null), connect } },
    ] });
    const coordinator = TestBed.inject(ActiveSessionCoordinatorService);
    coordinator.activateOfflineBots(botsConfig);
    coordinator.setOfflineBotsPresentationReady(true);
    coordinator.activateOfflineMode({
      players: ['Alice', 'Bob'].map(name => ({ name, color: '#1d3557', avatarSeed: name })),
      targetScore: 200,
    });
    const passAndPlay = coordinator.roomState()!;
    expect(coordinator.botDifficulty()).toBeNull();
    expect(coordinator.myPlayerId()).toBe(passAndPlay.currentTurnPlayerId);
    vi.runOnlyPendingTimers();
    expect(coordinator.roomState()).toBe(passAndPlay);

    coordinator.activateOfflineBots(botsConfig);
    coordinator.setOfflineBotsPresentationReady(true);
    coordinator.activateOnlineMode();
    vi.runOnlyPendingTimers();
    expect(connect).toHaveBeenCalledOnce();
    expect(session.roomState()).toBeNull();
    expect(coordinator.botDifficulty()).toBeNull();
  });
});
