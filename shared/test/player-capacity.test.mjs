import test from 'node:test';
import assert from 'node:assert/strict';
import { Flip7GameEngine, MAX_OFFLINE_PLAYERS, MAX_ONLINE_PLAYERS, createOfficialDeck } from '../dist/index.js';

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

test('supplemental decks use unique physical card IDs when all cards are held', () => {
  const engine = new Flip7GameEngine({ ...options('OFFLINE', 255), initialPlayers: ['a', 'b'].map(id => ({ id, displayName: id })) }, max => max - 1);
  const state = engine.getInternalState();
  state.status = 'IN_PROGRESS';
  state.activePlayerIndex = 1;
  state.drawPile = [];
  state.discardPile = [];
  state.players[0].roundCards = createOfficialDeck();
  const drawn = engine.hit('b');
  const cards = drawn.players.flatMap(p => p.roundCards);
  assert.equal(cards.length, 95);
  assert.equal(new Set(cards.map(c => c.id)).size, 95);
});
