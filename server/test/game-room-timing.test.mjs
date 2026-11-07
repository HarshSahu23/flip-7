import test from 'node:test';
import assert from 'node:assert/strict';
import { AUTO_DEAL_INTERVAL_MS, createOfficialDeck } from '../../shared/dist/index.js';
import { GameRoom } from '../dist/rooms/game-room.js';

function roomWithDeck(keys, updates) {
  const room = new GameRoom({ roomId: 'timing', mode: 'ONLINE_PRIVATE',
    targetPoints: 200, maxPlayers: 3, hostPlayerId: 'a',
    onAutoStateUpdate: (_room, state) => updates.push(state),
  });
  for (const id of ['a', 'b', 'c']) room.addOrReconnectPlayer({ id, displayName: id, isGuest: true });
  room.engine.randomIndexFn = () => 0;
  const deck = createOfficialDeck();
  room.engine.getInternalState().drawPile = keys.map(key => {
    const index = deck.findIndex(card => card.key === key);
    assert.notEqual(index, -1);
    return deck.splice(index, 1)[0];
  });
  room.startGame('a');
  return room;
}

test('opening Flip Three automatically deals one card per interval', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const updates = [];
  const room = roomWithDeck(['ACT_FLIP_THREE', 'NUM_2', 'NUM_3', 'NUM_4', 'NUM_5', 'NUM_6'], updates);
  t.after(() => room.dispose());
  const selected = room.selectTarget('b', 'c');
  assert.equal(selected.state.flipThreeActive.remainingDraws, 3);
  assert.equal(selected.state.players[2].roundCards[0].actionType, 'FLIP_THREE');
  assert.equal(updates.length, 0);
  t.mock.timers.tick(AUTO_DEAL_INTERVAL_MS - 1);
  assert.equal(updates.length, 0);
  t.mock.timers.tick(1);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].players[2].numberCards.length, 1);
  assert.equal(updates[0].flipThreeActive.remainingDraws, 2);
  t.mock.timers.tick(AUTO_DEAL_INTERVAL_MS);
  assert.equal(updates.length, 2);
  assert.equal(updates[1].players[2].numberCards.length, 2);
  t.mock.timers.tick(AUTO_DEAL_INTERVAL_MS);
  assert.equal(updates.length, 3);
  assert.equal(updates[2].flipThreeActive, null);
});

test('a forced bust cancels the remaining automatic draws', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const updates = [];
  const room = roomWithDeck(['NUM_5', 'NUM_2', 'NUM_3', 'ACT_FLIP_THREE', 'NUM_2', 'NUM_9', 'NUM_10'], updates);
  t.after(() => room.dispose());
  room.hit('b');
  room.selectTarget('b', 'c');
  t.mock.timers.tick(AUTO_DEAL_INTERVAL_MS);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].players[2].status, 'BUSTED');
  assert.equal(updates[0].drawPileCount, 2);
  assert.equal(updates[0].flipThreeActive, null);
  t.mock.timers.tick(5000);
  assert.equal(updates.length, 1);
  assert.equal(room.getPublicState().drawPileCount, 2);
});

for (const targetId of ['b', 'c']) {
  test(`normal-turn Flip Three completes when targeting ${targetId === 'b' ? 'yourself' : 'another player'}`, t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const updates = [];
    const room = roomWithDeck(['NUM_1', 'NUM_2', 'NUM_3', 'ACT_FLIP_THREE', 'NUM_4', 'NUM_5', 'NUM_6'], updates);
    t.after(() => room.dispose());
    room.hit('b');
    const selected = room.selectTarget('b', targetId);
    assert.equal(selected.ok, true);
    assert.equal(room.hit(targetId).ok, false, 'manual input cannot race the forced sequence');
    for (let remaining = 2; remaining >= 0; remaining--) {
      t.mock.timers.tick(AUTO_DEAL_INTERVAL_MS);
      assert.equal(updates.at(-1).flipThreeActive?.remainingDraws ?? 0, remaining);
    }
    assert.equal(updates.length, 3);
    assert.equal(room.getPublicState().players.find(p => p.id === targetId).numberCards.length, 4);
    assert.equal(room.getPublicState().currentTurnPlayerId, 'c');
    assert.equal(room.getPublicState().status, 'IN_PROGRESS');
  });
}

test('queued Freeze then Flip Three resumes automatic dealing after each target choice', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const updates = [];
  const room = roomWithDeck(['NUM_1', 'NUM_2', 'NUM_3', 'ACT_FLIP_THREE', 'ACT_FREEZE', 'ACT_FLIP_THREE', 'NUM_4', 'NUM_5', 'NUM_6', 'NUM_7'], updates);
  t.after(() => room.dispose());
  room.hit('b'); room.selectTarget('b', 'c');
  for (let i = 0; i < 3; i++) t.mock.timers.tick(AUTO_DEAL_INTERVAL_MS);
  assert.equal(room.getPublicState().pendingInterrupt.actionType, 'FREEZE');
  t.mock.timers.tick(AUTO_DEAL_INTERVAL_MS * 2);
  assert.equal(updates.length, 3, 'waits for target choice');
  room.selectTarget('c', 'a');
  assert.equal(room.getPublicState().pendingInterrupt.actionType, 'FLIP_THREE');
  room.selectTarget('c', 'b');
  for (let i = 0; i < 3; i++) t.mock.timers.tick(AUTO_DEAL_INTERVAL_MS);
  assert.equal(updates.length, 6);
  assert.equal(room.getPublicState().flipThreeActive, null);
  assert.equal(room.getPublicState().pendingInterrupt, null);
  assert.equal(room.getPublicState().players[1].numberCards.length, 4);
});

test('forced dealing uses the queued recipient even if normal turn ownership changed', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const updates = [];
  const room = roomWithDeck(['NUM_1', 'NUM_2', 'NUM_3', 'ACT_FLIP_THREE', 'NUM_4', 'NUM_5', 'NUM_6'], updates);
  t.after(() => room.dispose());
  room.hit('b'); room.selectTarget('b', 'c');
  room.engine.getInternalState().activePlayerIndex = 0;
  for (let i = 0; i < 3; i++) t.mock.timers.tick(AUTO_DEAL_INTERVAL_MS);
  assert.equal(updates.length, 3);
  assert.equal(room.getPublicState().players[2].numberCards.length, 4);
  assert.equal(room.getPublicState().flipThreeActive, null);
});

test('an automatic target choice starts Flip Three without another client command', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const updates = [];
  const room = roomWithDeck(['ACT_FLIP_THREE', 'NUM_2', 'NUM_3', 'NUM_4', 'NUM_5', 'NUM_6'], updates);
  t.after(() => room.dispose());
  t.mock.timers.tick(30_000);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].flipThreeActive.remainingDraws, 3);
  for (let i = 0; i < 3; i++) t.mock.timers.tick(AUTO_DEAL_INTERVAL_MS);
  assert.equal(updates.length, 4);
  assert.equal(room.getPublicState().flipThreeActive, null);
  assert.equal(room.getPublicState().status, 'IN_PROGRESS');
});
