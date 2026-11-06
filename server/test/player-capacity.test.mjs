import test from 'node:test';
import assert from 'node:assert/strict';
import { CreateRoomSchema, QueueJoinSchema } from '../dist/validation/schemas.js';

for (const [label, schema] of [['private rooms', CreateRoomSchema], ['matchmaking', QueueJoinSchema]]) {
  test(`${label} allows 2–63 players`, () => {
    for (const maxPlayers of [2, 8, 32, 63]) assert.equal(schema.safeParse({ targetPoints: 200, maxPlayers }).success, true);
    for (const maxPlayers of [1, 64, 255, 2.5]) assert.equal(schema.safeParse({ targetPoints: 200, maxPlayers }).success, false);
  });
}
