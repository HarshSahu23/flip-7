import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOfficialDeck, Flip7GameEngine } from '@flip7/shared';
import { TablePresentation, TABLE_TIMING } from './table-presentation';

function game(keys: string[]) {
  const engine = new Flip7GameEngine({
    roomId: 'test', mode: 'OFFLINE', targetPoints: 200, maxPlayers: 3, hostPlayerId: 'a',
    initialPlayers: ['a', 'b', 'c'].map((id) => ({ id, displayName: id })),
  }, () => 0);
  const deck = createOfficialDeck();
  engine.getInternalState().drawPile = keys.map((key) => {
    const index = deck.findIndex((c) => c.key === key);
    if (index < 0) throw new Error(`Missing card: ${key}`);
    return deck.splice(index, 1)[0];
  });
  return engine;
}

describe('table presentation timing', () => {
  let table: TablePresentation;
  beforeEach(() => { vi.useFakeTimers(); table = new TablePresentation(); });
  afterEach(() => { table.dispose(); vi.useRealTimers(); });

  it('reveals opening cards in dealer order, then slides them into each hand', () => {
    const engine = game(['NUM_1', 'NUM_2', 'NUM_3']);
    table.update(engine.startRound());
    expect(table.reveal()?.actorId).toBe('b');
    expect(table.state()?.players.every((p) => p.roundCards.length === 0)).toBe(true);
    vi.advanceTimersByTime(TABLE_TIMING.flip - 1);
    expect(table.state()?.players[1].roundCards).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(table.state()?.players[1].roundCards).toHaveLength(1);
    expect(table.state()?.players[2].roundCards).toHaveLength(0);
    vi.advanceTimersByTime(TABLE_TIMING.hand + TABLE_TIMING.beat);
    expect(table.reveal()?.actorId).toBe('c');
    vi.runAllTimers();
    expect(table.state()?.status).toBe('IN_PROGRESS');
    expect(table.busy()).toBe(false);
    expect(table.state()?.players.every((p) => p.roundCards.length === 1)).toBe(true);
  });

  it('holds the action dialog until the center reveal and hand animation finish', () => {
    const engine = game(['NUM_1', 'NUM_2', 'NUM_3', 'ACT_FREEZE']);
    table.update(engine.startRound()); vi.runAllTimers();
    table.update(engine.hit('b'));
    expect(table.busy()).toBe(true);
    expect(table.state()?.pendingInterrupt).toBeNull();
    vi.advanceTimersByTime(TABLE_TIMING.flip);
    expect(table.state()?.activeCard?.key).toBe('ACT_FREEZE');
    expect(table.state()?.pendingInterrupt).toBeNull();
    vi.runAllTimers();
    expect(table.state()?.pendingInterrupt?.actionType).toBe('FREEZE');
    expect(table.busy()).toBe(false);
  });

  it('keeps the busting card visible before advancing or showing the summary', () => {
    const engine = game(['NUM_1', 'NUM_2', 'NUM_3', 'NUM_3']);
    table.update(engine.startRound()); vi.runAllTimers();
    table.update(engine.bank('b'));
    table.update(engine.bank('c'));
    table.update(engine.hit('a'));
    expect(table.reveal()?.type).toBe('BUST');
    expect(table.state()?.players[0].status).toBe('ACTIVE');
    vi.advanceTimersByTime(TABLE_TIMING.flip);
    expect(table.state()?.players[0].status).toBe('BUSTED');
    expect(table.state()?.players[0].roundCards).toHaveLength(2);
    vi.advanceTimersByTime(TABLE_TIMING.hand + TABLE_TIMING.bust + TABLE_TIMING.settle - 1);
    expect(table.busy()).toBe(true);
    expect(table.state()?.status).not.toBe('ROUND_SUMMARY');
    vi.advanceTimersByTime(1);
    expect(table.state()?.status).toBe('ROUND_SUMMARY');
    expect(table.reveal()).toBeNull();
    expect(table.busy()).toBe(false);
  });

  it('does not restart the deal when round history changes', () => {
    const events: string[] = [];
    table = new TablePresentation(() => false, undefined, (event) => events.push(event.type));
    const engine = game(['NUM_1', 'NUM_2', 'NUM_3']);
    table.update(engine.startRound()); vi.runAllTimers();
    table.update(engine.bank('b')); table.update(engine.bank('c')); table.update(engine.bank('a'));
    expect(table.state()?.roundHistory).toHaveLength(1);
    expect(table.state()?.status).toBe('ROUND_SUMMARY');
    expect(table.reveal()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    expect(events.slice(-2)).toEqual(['BANK', 'ROUND_END']);
  });

  it('serializes incoming packets without dropping a draw or showing a future hand', () => {
    const engine = game(['NUM_1', 'NUM_2', 'NUM_3', 'NUM_4', 'NUM_5']);
    table.update(engine.startRound()); vi.runAllTimers();
    table.update(engine.hit('b')); table.update(engine.hit('c'));
    expect(table.reveal()?.card?.key).toBe('NUM_4');
    vi.advanceTimersByTime(TABLE_TIMING.flip + TABLE_TIMING.hand + TABLE_TIMING.beat);
    expect(table.reveal()?.card?.key).toBe('NUM_5');
    expect(table.state()?.players[2].roundCards).toHaveLength(1);
    vi.runAllTimers();
    expect(table.state()?.players[2].roundCards).toHaveLength(2);
    expect(table.state()?.currentTurnPlayerId).toBe('a');
  });

  it('animates resumed opening deals after a Freeze without replaying the action card', () => {
    const engine = game(['ACT_FREEZE', 'NUM_2', 'NUM_3']);
    table.update(engine.startRound()); vi.runAllTimers();
    table.update(engine.selectActionTarget('c', 'b'));
    expect(table.reveal()?.card?.key).toBe('NUM_2');
    expect(table.state()?.players[0].roundCards).toHaveLength(0);
    vi.runAllTimers();
    expect(table.state()?.players[2].status).toBe('FROZEN');
    expect(table.state()?.players[0].roundCards).toHaveLength(1);
  });

  it('hydrates an ongoing match on reconnect without replaying its old feed', () => {
    const engine = game(['NUM_1', 'NUM_2', 'NUM_3', 'NUM_4']);
    engine.startRound();
    const current = engine.hit('b');
    table.update(current);
    expect(table.state()).toBe(current);
    expect(table.busy()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancels old animations when leaving or changing rounds', () => {
    const engine = game(['NUM_1', 'NUM_2', 'NUM_3']);
    table.update(engine.startRound());
    table.update(null);
    vi.runAllTimers();
    expect(table.state()).toBeNull();
    expect(table.reveal()).toBeNull();
    expect(table.busy()).toBe(false);
  });

  it('does not impose animation delays for reduced motion', () => {
    table = new TablePresentation(() => true);
    const engine = game(['NUM_1', 'NUM_2', 'NUM_3']);
    table.update(engine.startRound());
    expect(table.state()?.status).toBe('IN_PROGRESS');
    expect(table.busy()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('waits for a cold card image before starting its reveal', async () => {
    let ready!: () => void;
    const loaded = new Promise<void>((resolve) => { ready = resolve; });
    table = new TablePresentation(() => false, () => loaded);
    table.update(game(['NUM_1', 'NUM_2', 'NUM_3']).startRound());
    expect(table.busy()).toBe(true);
    expect(table.reveal()).toBeNull();
    vi.advanceTimersByTime(2000);
    expect(table.state()?.players.every((p) => p.roundCards.length === 0)).toBe(true);
    ready(); await loaded;
    expect(table.reveal()?.card?.key).toBe('NUM_1');
    await vi.runAllTimersAsync();
    expect(table.busy()).toBe(false);
  });

  it('ignores a late image-load callback after leaving the table', async () => {
    let ready!: () => void;
    const loaded = new Promise<void>((resolve) => { ready = resolve; });
    table = new TablePresentation(() => false, () => loaded);
    table.update(game(['NUM_1', 'NUM_2', 'NUM_3']).startRound());
    table.update(null);
    ready(); await loaded;
    expect(table.state()).toBeNull();
    expect(table.reveal()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('shows the duplicate and shield together before discarding only those two cards', () => {
    const engine = game(['ACT_SECOND_CHANCE', 'NUM_2', 'NUM_3', 'NUM_4', 'NUM_5', 'NUM_6', 'NUM_4']);
    table.update(engine.startRound()); vi.runAllTimers();
    table.update(engine.hit('b')); vi.runAllTimers();
    table.update(engine.hit('c')); vi.runAllTimers();
    table.update(engine.hit('a')); vi.runAllTimers();
    const originalNumberId = table.state()!.players[1].numberCards[0].id;
    table.update(engine.hit('b'));
    vi.advanceTimersByTime(TABLE_TIMING.flip);
    const exit = table.secondChanceExit()!;
    expect(exit.playerId).toBe('b');
    expect(exit.cardIds).toHaveLength(2);
    expect(exit.cardIds).not.toContain(originalNumberId);
    expect(table.state()!.players[1].roundCards).toHaveLength(3);
    expect(table.state()!.players[1].hasSecondChance).toBe(true);
    vi.advanceTimersByTime(TABLE_TIMING.hand + TABLE_TIMING.save - 1);
    expect(table.busy()).toBe(true);
    expect(table.secondChanceExit()).not.toBeNull();
    vi.runAllTimers();
    expect(table.secondChanceExit()).toBeNull();
    expect(table.state()!.players[1].roundCards.map(c => c.id)).toEqual([originalNumberId]);
    expect(table.state()!.players[1].hasSecondChance).toBe(false);
    expect(table.state()!.currentTurnPlayerId).toBe('c');
  });
});
