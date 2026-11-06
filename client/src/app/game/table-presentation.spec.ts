import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOfficialDeck, Flip7GameEngine, PublicRoomState, ROUND_END_HOLD_MS } from '@flip7/shared';
import { TablePresentation, TABLE_TIMING, CARD_PREPARE_TIMEOUT_MS } from './table-presentation';

function createGame(keys: string[], mode: PublicRoomState['mode']) {
  const engine = new Flip7GameEngine({
    roomId: 'test', mode, targetPoints: 200, maxPlayers: 3, hostPlayerId: 'a',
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

describe.each(['OFFLINE', 'ONLINE_PRIVATE'] as const)('%s table presentation timing', (mode) => {
  const game = (keys: string[]) => createGame(keys, mode);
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
    expect(table.busy()).toBe(true);
    vi.advanceTimersByTime(ROUND_END_HOLD_MS);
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
    expect(table.busy()).toBe(true);
    vi.advanceTimersByTime(ROUND_END_HOLD_MS);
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
    vi.advanceTimersByTime(CARD_PREPARE_TIMEOUT_MS - 1);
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
  it.each([false, true])('holds a completed banked round for reading with reduced motion %s', (reduced) => {
    table = new TablePresentation(() => reduced);
    const engine = game(['NUM_1', 'NUM_2', 'NUM_3']);
    table.update(engine.startRound()); vi.runAllTimers();
    table.update(engine.bank('b')); table.update(engine.bank('c')); table.update(engine.bank('a'));
    expect(table.state()?.players.every(p => p.status === 'BANKED')).toBe(true);
    expect(table.busy()).toBe(true);
    vi.advanceTimersByTime(ROUND_END_HOLD_MS - 1);
    expect(table.busy()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(table.busy()).toBe(false);
  });

  it.each([false, true])('shows all seven number cards before the jackpot summary with reduced motion %s', (reduced) => {
    table = new TablePresentation(() => reduced);
    const engine = game(['NUM_1', 'NUM_2', 'NUM_3', 'NUM_4', 'NUM_5', 'NUM_6', 'NUM_7', 'NUM_8', 'NUM_9']);
    table.update(engine.startRound()); vi.runAllTimers();
    table.update(engine.hit('b')); vi.runAllTimers();
    table.update(engine.bank('c')); table.update(engine.bank('a'));
    for (let draw = 0; draw < 4; draw++) { table.update(engine.hit('b')); vi.runAllTimers(); }
    table.update(engine.hit('b'));
    if (!reduced) vi.advanceTimersByTime(TABLE_TIMING.flip + TABLE_TIMING.hand + TABLE_TIMING.beat);
    expect(table.state()?.players[1].numberCards).toHaveLength(7);
    expect(table.state()?.players[1].status).toBe('FLIP_7_WINNER');
    expect(table.busy()).toBe(true);
    vi.advanceTimersByTime(ROUND_END_HOLD_MS);
    expect(table.busy()).toBe(false);
  });

  it('continues forced draws when a card image never becomes ready', async () => {
    const engine = game(['NUM_1', 'NUM_2', 'NUM_3', 'ACT_FLIP_THREE', 'NUM_4', 'NUM_5', 'NUM_6']);
    table.update(engine.startRound()); vi.runAllTimers();
    table.update(engine.hit('b')); vi.runAllTimers();
    table.update(engine.selectActionTarget('c', 'b'));
    table.dispose();
    table = new TablePresentation(() => false, () => new Promise<void>(() => { /* Simulate an image request that never settles. */ }));
    table.update(engine.getPublicState());
    for (let draw = 0; draw < 3; draw++) table.update(engine.advanceFlipThree());
    await vi.runAllTimersAsync();
    expect(table.state()?.players[2].numberCards).toHaveLength(4);
    expect(table.state()?.flipThreeActive).toBeNull();
    expect(table.busy()).toBe(false);
  });

  it('finishes a maximum-size opening deal before the online turn deadline', () => {
    const count = mode === 'OFFLINE' ? 255 : 63;
    const initialPlayers = Array.from({ length: count }, (_, i) => ({ id: `p${i}`, displayName: `Player ${i}` }));
    const engine = new Flip7GameEngine({ roomId: 'large', mode, maxPlayers: count,
      targetPoints: 200, hostPlayerId: 'p0', initialPlayers }, () => 0);
    const number = createOfficialDeck().find(card => card.key === 'NUM_1')!;
    engine.getInternalState().drawPile = initialPlayers.map((_, i) => ({ ...number, id: `opening-${i}` }));
    table.update(engine.startRound());
    vi.advanceTimersByTime(10_000);
    expect(table.busy()).toBe(false);
    expect(table.state()?.players.every(player => player.roundCards.length === 1)).toBe(true);
  });

});
