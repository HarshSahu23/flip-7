import test from 'node:test';
import assert from 'node:assert/strict';
import { Flip7GameEngine, MAX_OFFLINE_PLAYERS, MAX_ONLINE_PLAYERS, createOfficialDeck, deckCountForPlayers, calculateOddsMatrixFromCounts } from '../dist/index.js';

function options(mode, maxPlayers) {
  return { roomId: 'capacity', mode, targetPoints: 200, maxPlayers, hostPlayerId: 'p0' };
}

for (const [mode, max] of [['OFFLINE', MAX_OFFLINE_PLAYERS], ['ONLINE_PRIVATE', MAX_ONLINE_PLAYERS], ['ONLINE_MATCHMAKING', MAX_ONLINE_PLAYERS]]) {
  test(`${mode} accepts ${max} players and rejects invalid capacity`, () => {
    for (const value of [1, max + 1, 2.5, NaN]) assert.throws(() => new Flip7GameEngine(options(mode, value)), RangeError);
    const engine = new Flip7GameEngine(options(mode, max));
    for (let i = 0; i < max; i++) assert.equal(engine.addPlayer({ id: `p${i}`, displayName: `Player ${i}`, isGuest: true }), true);
    assert.equal(engine.addPlayer({ id: 'overflow', displayName: 'Overflow', isGuest: true }), false);
  });
}

test('retains the full 255-seat opening deal for presentation', () => {
  const initialPlayers = Array.from({ length: 255 }, (_, i) => ({ id: `p${i}`, displayName: `Player ${i}` }));
  const engine = new Flip7GameEngine({ ...options('OFFLINE', 255), initialPlayers }, () => 0);
  const number = createOfficialDeck().find(c => c.key === 'NUM_1');
  engine.getInternalState().drawPile = initialPlayers.map((_, i) => ({ ...number, id: `opening-${i}` }));
  const state = engine.startRound();
  assert.equal(state.players.filter(p => p.roundCards.length === 1).length, 255);
  assert.equal(state.actionFeed.filter(e => e.draw).length, 255);
  assert.ok(state.actionFeed.some(e => e.type === 'DEAL' && !e.card));
});

test('does not fabricate new cards when the entire deck is on player mats', () => {
  const engine = new Flip7GameEngine({ ...options('OFFLINE', 255), initialPlayers: ['a', 'b'].map(id => ({ id, displayName: id })) }, max => max - 1);
  const state = engine.getInternalState();
  state.status = 'IN_PROGRESS';
  state.activePlayerIndex = 1;
  state.drawPile = [];
  state.discardPile = [];
  state.players[0].roundCards = createOfficialDeck();
  const drawn = engine.hit('b');
  const cards = drawn.players.flatMap(p => p.roundCards);
  assert.equal(cards.length, 94);
  assert.equal(drawn.drawPileCount, 0);
  assert.equal(engine.canActivePlayerHit(), false);
});

for (const [players, decks] of [[0, 1], [18, 1], [19, 2], [36, 2], [37, 3], [63, 4], [255, 15]]) {
  test(`${players} players use ${decks} decks with unique physical cards`, () => {
    assert.equal(deckCountForPlayers(players), decks);
    const engine = new Flip7GameEngine({ ...options('OFFLINE', 255),
      initialPlayers: Array.from({ length: players }, (_, i) => ({ id: `p${i}`, displayName: `P${i}` })),
    });
    const state = engine.getPublicState();
    const cards = engine.getInternalState().drawPile;
    assert.equal(cards.length, 94 * decks);
    assert.equal(new Set(cards.map(c => c.id)).size, cards.length);
    assert.equal(state.remainingDeckCounts.NUM_12, 12 * decks);
    const odds = calculateOddsMatrixFromCounts(state.remainingDeckCounts, state.drawPileCount, null, decks);
    assert.equal(odds.stats.find(stat => stat.key === 'NUM_12').totalInDeck, 12 * decks);
    assert.equal(odds.stats.find(stat => stat.key === 'ACT_FREEZE').totalInDeck, 3 * decks);
    assert.ok(odds.stats.every(stat => stat.revealedCount === 0));
  });
}

test('lobby deck count follows seated players, including departures and restarts', () => {
  const engine = new Flip7GameEngine(options('OFFLINE', 36));
  for (let i = 0; i < 19; i++) engine.addPlayer({ id: `p${i}`, displayName: `P${i}`, isGuest: true });
  assert.equal(engine.getPublicState().drawPileCount, 188);
  engine.removePlayer('p18');
  assert.equal(engine.getPublicState().drawPileCount, 94);
  engine.addPlayer({ id: 'p18', displayName: 'P18', isGuest: true });
  engine.restartMatch();
  const s = engine.getInternalState();
  const cards = [...s.drawPile, ...s.discardPile, ...s.players.flatMap(p => p.roundCards),
    ...(s.pendingInterrupt ? [s.pendingInterrupt.actionCard] : [])];
  assert.equal(new Set(cards.map(c => c.id)).size, 188);
});
