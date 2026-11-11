import test from 'node:test';
import assert from 'node:assert/strict';
import { Flip7GameEngine, createOfficialDeck } from '../dist/index.js';

function game(keys) {
  const engine = new Flip7GameEngine({ roomId: 'rules', mode: 'OFFLINE', targetPoints: 200,
    maxPlayers: 3, hostPlayerId: 'a', initialPlayers: ['a', 'b', 'c'].map(id => ({ id, displayName: id })),
  }, max => max - 1);
  const deck = createOfficialDeck();
  const state = engine.getInternalState();
  state.status = 'IN_PROGRESS';
  state.drawPile = keys.map(key => {
    const index = deck.findIndex(card => card.key === key);
    assert.notEqual(index, -1, key);
    return deck.splice(index, 1)[0];
  });
  return engine;
}

test('Second Chance is usable immediately and every action counts as one of the three draws', () => {
  const engine = game(['NUM_8', 'ACT_FLIP_THREE', 'ACT_SECOND_CHANCE', 'NUM_8', 'NUM_2', 'NUM_3']);
  engine.hit('a');
  engine.hit('b');
  engine.selectActionTarget('a', 'b');
  let s = engine.advanceFlipThree();
  assert.equal(s.players[0].hasSecondChance, true);
  assert.equal(s.flipThreeActive.remainingDraws, 2);
  s = engine.advanceFlipThree();
  assert.equal(s.players[0].hasSecondChance, false);
  assert.equal(s.players[0].status, 'ACTIVE');
  assert.equal(s.flipThreeActive.remainingDraws, 1);
  s = engine.advanceFlipThree();
  assert.equal(s.flipThreeActive, null);
  assert.equal(s.drawPileCount, 1);
  assert.deepEqual(s.players[0].numberCards.map(c => c.numberValue), [8, 2]);
});

test('Freeze and nested Flip Three wait until all three cards have been revealed', () => {
  const engine = game(['ACT_FLIP_THREE', 'ACT_FREEZE', 'ACT_FLIP_THREE', 'NUM_3']);
  engine.hit('a');
  engine.selectActionTarget('b', 'a');
  for (const remaining of [2, 1]) {
    const s = engine.advanceFlipThree();
    assert.equal(s.pendingInterrupt, null);
    assert.equal(s.flipThreeActive.remainingDraws, remaining);
  }
  let s = engine.advanceFlipThree();
  assert.equal(s.pendingInterrupt.actionType, 'FREEZE');
  assert.equal(s.players[1].numberCards[0].numberValue, 3);
  s = engine.selectActionTarget('a', 'b');
  assert.equal(s.players[0].status, 'FROZEN');
  assert.equal(s.pendingInterrupt.actionType, 'FLIP_THREE');
});

test('a bust cancels actions revealed during its own Flip Three and leaves those cards on the mat', () => {
  const engine = game(['NUM_8', 'ACT_FLIP_THREE', 'ACT_FREEZE', 'NUM_8', 'NUM_2']);
  engine.hit('a'); engine.hit('b'); engine.selectActionTarget('a', 'b');
  engine.advanceFlipThree();
  const s = engine.advanceFlipThree();
  assert.equal(s.players[0].status, 'BUSTED');
  assert.equal(s.pendingInterrupt, null);
  assert.equal(s.flipThreeActive, null);
  assert.equal(s.drawPileCount, 1);
  assert.equal(s.discardPileCount, 0);
  assert.ok(s.players[0].roundCards.some(c => c.actionType === 'FREEZE'));
});

test('a nested target bust does not cancel actions from an earlier completed sequence', () => {
  const engine = game(['ACT_FLIP_THREE', 'ACT_FLIP_THREE', 'ACT_FREEZE', 'NUM_3', 'NUM_8', 'NUM_8', 'NUM_2']);
  engine.hit('a'); engine.selectActionTarget('b', 'a');
  engine.advanceFlipThree(); engine.advanceFlipThree(); engine.advanceFlipThree();
  engine.selectActionTarget('c', 'b');
  engine.advanceFlipThree();
  const s = engine.advanceFlipThree();
  assert.equal(s.players[2].status, 'BUSTED');
  assert.equal(s.pendingInterrupt.actionType, 'FREEZE');
  assert.equal(s.pendingInterrupt.sourcePlayerId, 'b');
});

test('the drawer chooses who receives an extra Second Chance, then finishes the forced draws', () => {
  const engine = game(['ACT_SECOND_CHANCE', 'ACT_FLIP_THREE', 'NUM_2', 'ACT_SECOND_CHANCE', 'NUM_3']);
  engine.hit('a'); engine.hit('b'); engine.selectActionTarget('a', 'b');
  engine.advanceFlipThree();
  let s = engine.advanceFlipThree();
  assert.equal(s.pendingInterrupt.actionType, 'SECOND_CHANCE');
  assert.equal(s.flipThreeActive.remainingDraws, 1);
  s = engine.selectActionTarget('c', 'a');
  assert.equal(s.players[2].hasSecondChance, true);
  assert.equal(s.flipThreeActive.remainingDraws, 1);
  s = engine.advanceFlipThree();
  assert.equal(s.flipThreeActive, null);
  assert.deepEqual(s.players[0].numberCards.map(c => c.numberValue), [2, 3]);
});

test('queued actions are cancelled if their original drawer busts in a nested sequence', () => {
  const engine = game(['ACT_FLIP_THREE', 'ACT_FLIP_THREE', 'ACT_FREEZE', 'NUM_8', 'NUM_8', 'NUM_2']);
  engine.hit('a'); engine.selectActionTarget('b', 'a');
  engine.advanceFlipThree(); engine.advanceFlipThree(); engine.advanceFlipThree();
  engine.selectActionTarget('b', 'b');
  const s = engine.advanceFlipThree();
  assert.equal(s.players[1].status, 'BUSTED');
  assert.equal(s.pendingInterrupt, null);
  assert.ok(s.players[1].roundCards.some(c => c.actionType === 'FREEZE'));
});

for (const count of [3, 18, 19, 37]) {
  test(`conserves every physical card throughout a ${count}-player match`, () => {
    let seed = 72;
    const random = max => { seed = (1664525 * seed + 1013904223) >>> 0; return seed % max; };
    const engine = new Flip7GameEngine({ roomId: 'conservation', mode: 'OFFLINE', targetPoints: 200,
      maxPlayers: count, hostPlayerId: 'p0', initialPlayers: Array.from({ length: count }, (_, i) => ({ id: `p${i}`, displayName: `P${i}` })),
    }, random);
    engine.startRound();
    for (let step = 0; step < 5000; step++) {
      const s = engine.getInternalState();
      const cards = [...s.drawPile, ...s.discardPile,
        ...(['ROUND_SUMMARY', 'GAME_OVER'].includes(s.status) ? [] : s.players.flatMap(p => p.roundCards)),
        ...(s.pendingInterrupt ? [s.pendingInterrupt.actionCard, ...(s.pendingInterrupt.remainingQueuedActions || []).map(a => a.card)] : []),
        ...(s.flipThreeQueue ? [...s.flipThreeQueue.queuedActions, ...s.flipThreeQueue.remainingQueuedActions].map(a => a.card) : []),
      ];
      assert.equal(cards.length, 94 * Math.ceil(count / 18), `card count at step ${step}`);
      assert.equal(new Set(cards.map(c => c.id)).size, cards.length, `unique cards at step ${step}`);
      if (s.status === 'GAME_OVER') return;
      if (s.status === 'ROUND_SUMMARY') engine.startRound(true);
      else if (s.pendingInterrupt) engine.selectActionTarget(s.pendingInterrupt.eligibleTargetIds[random(s.pendingInterrupt.eligibleTargetIds.length)]);
      else if (s.flipThreeQueue) engine.advanceFlipThree();
      else if (engine.canActivePlayerHit() && random(4) !== 0) engine.hit();
      else engine.bank();
    }
    assert.fail('match did not finish');
  });
}

test('next round preserves the remaining deck order and rotates the dealer left', () => {
  const engine = game(['NUM_1', 'NUM_2', 'NUM_3', 'NUM_4', 'NUM_5', 'NUM_6', 'NUM_7']);
  const initial = engine.getInternalState().drawPile.map(c => c.id);
  engine.hit('a'); engine.hit('b'); engine.hit('c');
  engine.bank('a'); engine.bank('b'); engine.bank('c');
  assert.deepEqual(engine.getInternalState().drawPile.map(c => c.id), initial.slice(3));
  const s = engine.startRound(true);
  assert.equal(s.dealerIndex, 1);
  assert.equal(s.currentTurnPlayerId, 'c');
  assert.equal(s.lastReshuffleRound, undefined);
  assert.deepEqual(s.players.map(p => p.numberCards[0].numberValue), [5, 6, 4]);
  assert.equal(s.discardPileCount, 3);
  assert.deepEqual(engine.getInternalState().drawPile.map(c => c.id), initial.slice(6));
});

test('a mid-round reshuffle recycles only discards, retaining busted, frozen, and active mats', () => {
  const engine = game(['NUM_8', 'NUM_8', 'ACT_FREEZE', 'NUM_1', 'NUM_2']);
  engine.hit('a'); engine.hit('b'); engine.hit('c'); engine.selectActionTarget('b', 'c');
  // Make a bust while keeping another player active.
  const state = engine.getInternalState();
  state.drawPile.unshift({ ...createOfficialDeck().find(c => c.key === 'NUM_8'), id: 'duplicate-8' });
  engine.hit('a');
  const held = state.players.map(p => p.roundCards.map(c => c.id));
  const discarded = state.drawPile.splice(0);
  state.discardPile.push(...discarded);
  const s = engine.hit('c');
  assert.equal(s.players[0].status, 'BUSTED');
  assert.equal(s.players[1].status, 'FROZEN');
  assert.deepEqual(s.players.slice(0, 2).map(p => p.roundCards.map(c => c.id)), held.slice(0, 2));
  assert.ok(discarded.some(c => c.id === s.activeCard.id));
  assert.equal(s.discardPileCount, 0);
  assert.equal(s.drawPileCount, discarded.length - 1);
  assert.equal(s.lastReshuffleRound, s.roundNumber);
});

test('round-start reshuffles record the new round and restarting clears that marker', () => {
  const engine = game(['NUM_1', 'NUM_2', 'NUM_3']);
  engine.hit('a'); engine.hit('b'); engine.hit('c');
  engine.bank('a'); engine.bank('b'); engine.bank('c');
  const s = engine.startRound(true);
  assert.equal(s.lastReshuffleRound, 2);
  assert.equal(s.discardPileCount, 0);
  assert.equal(engine.restartMatch().lastReshuffleRound, undefined);
});
