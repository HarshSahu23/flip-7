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
  assert.equal(state.flipThreeActive.remainingDraws, 3);
  assert.equal(state.players[2].roundCards[0].actionType, 'FLIP_THREE');
  state = engine.hit('c');
  assert.equal(state.flipThreeActive.remainingDraws, 2);
  state = engine.hit('c');
  state = engine.hit('c');
  assert.equal(state.players[2].status, 'BUSTED');
  assert.equal(state.players[0].numberCards[0].numberValue, 5);
  assert.equal(state.status, 'IN_PROGRESS');
  assert.equal(state.currentTurnPlayerId, 'b');
});

test('draw events preserve the face-up hand at each reveal and exclude target resolution', () => {
  const engine = game(['ACT_FREEZE', 'NUM_2', 'NUM_3']);
  let state = engine.startRound();
  const freeze = state.actionFeed.find(e => e.card?.key === 'ACT_FREEZE');
  assert.equal(freeze.draw.initialDeal, true);
  assert.equal(freeze.draw.player.id, 'b');
  assert.equal(freeze.draw.player.roundCards.length, 0);
  state = engine.selectActionTarget('c', 'b');
  const resolved = state.actionFeed.find(e => e.targetId === 'c');
  assert.equal(resolved.draw, undefined);
  const dealt = state.actionFeed.find(e => e.type === 'DEAL' && e.card);
  assert.equal(dealt.draw.player.roundCards.length, 1);
  engine.bank('b');
  assert.equal(dealt.draw.player.status, 'ACTIVE');
});


test('completed rounds recycle each physical card only once', () => {
  const engine = game(['NUM_1', 'NUM_2', 'NUM_3', 'NUM_4', 'NUM_5', 'NUM_6']);
  engine.startRound();
  engine.bank('b'); engine.bank('c');
  const summary = engine.bank('a');
  assert.equal(summary.discardPileCount, 3);
  const next = engine.startRound(true);
  assert.equal(next.discardPileCount, 3);
  const cards = [...engine.getInternalState().discardPile, ...next.players.flatMap(p => p.roundCards)];
  assert.equal(cards.length, 6);
  assert.equal(new Set(cards.map(c => c.id)).size, 6);
});
