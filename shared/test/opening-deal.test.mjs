import test from 'node:test';
import assert from 'node:assert/strict';
import { Flip7GameEngine, createOfficialDeck } from '../dist/index.js';

function game(keys) {
  const engine = new Flip7GameEngine({
    roomId: 'test', mode: 'OFFLINE', targetPoints: 200, maxPlayers: 3,
    hostPlayerId: 'a', initialPlayers: ['a', 'b', 'c'].map(id => ({ id, displayName: id })),
  }, () => 0);
  const deck = createOfficialDeck();
  engine.getInternalState().drawPile = keys.map(key => {
    const index = deck.findIndex(card => card.key === key);
    assert.notEqual(index, -1);
    return deck.splice(index, 1)[0];
  });
  return engine;
}

test('automatically deals clockwise from the dealer’s left and rotates the dealer', () => {
  const engine = game(['NUM_1', 'NUM_2', 'NUM_3']);
  let state = engine.startRound();
  assert.equal(state.dealerIndex, 0);
  assert.equal(state.status, 'IN_PROGRESS');
  assert.equal(state.currentTurnPlayerId, 'b');
  assert.deepEqual(state.players.map(p => p.roundCards[0].numberValue), [3, 1, 2]);
  engine.getInternalState().drawPile = createOfficialDeck().filter(c => ['NUM_4', 'NUM_5', 'NUM_6'].includes(c.key)).slice(0, 3);
  state = engine.startRound(true);
  assert.equal(state.dealerIndex, 1);
  assert.equal(state.currentTurnPlayerId, 'c');
  assert.deepEqual(state.actionFeed.filter(e => e.type === 'DEAL' && e.card).slice(0, 3).map(e => e.actorId), ['b', 'a', 'c']);
});

test('opening freeze pauses for the choice, then skips the frozen player', () => {
  const engine = game(['ACT_FREEZE', 'NUM_2', 'NUM_3']);
  let state = engine.startRound();
  assert.equal(state.status, 'AWAITING_ACTION_TARGET');
  assert.equal(state.currentTurnPlayerId, 'b');
  state = engine.selectActionTarget('c', 'b');
  assert.equal(state.status, 'IN_PROGRESS');
  assert.equal(state.players[2].status, 'FROZEN');
  assert.equal(state.players[0].numberCards[0].numberValue, 2);
  assert.equal(state.currentTurnPlayerId, 'b');
});

test('opening Flip Three resolves before dealing resumes and handles a later duplicate', () => {
  const engine = game(['ACT_FLIP_THREE', 'NUM_2', 'NUM_3', 'NUM_4', 'NUM_2', 'NUM_5']);
  let state = engine.startRound();
  assert.equal(state.status, 'AWAITING_ACTION_TARGET');
  state = engine.selectActionTarget('c', 'b');
  assert.equal(state.players[2].status, 'BUSTED');
  assert.equal(state.players[0].numberCards[0].numberValue, 5);
  assert.equal(state.status, 'IN_PROGRESS');
  assert.equal(state.currentTurnPlayerId, 'b');
});
