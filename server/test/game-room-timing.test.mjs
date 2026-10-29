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
  assert.equal(updates.length, 0);
  t.mock.timers.tick(AUTO_DEAL_INTERVAL_MS - 1);
  assert.equal(updates.length, 0);
  t.mock.timers.tick(1);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].players[2].roundCards.length, 1);
  assert.equal(updates[0].flipThreeActive.remainingDraws, 2);
  t.mock.timers.tick(AUTO_DEAL_INTERVAL_MS);
  assert.equal(updates.length, 2);
  assert.equal(updates[1].players[2].roundCards.length, 2);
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
