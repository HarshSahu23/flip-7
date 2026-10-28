import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import express from 'express';
import { io as connect } from 'socket.io-client';
import { attachRealtimeGameServer } from '../dist/app-server.js';

test('rejected authentication does not consume concurrent socket slots', async () => {
  const app = express();
  const server = createServer(app);
  const backend = attachRealtimeGameServer(server, app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const endpoint = `http://127.0.0.1:${server.address().port}`;
  try {
    for (let i = 0; i < 13; i++) {
      const result = await new Promise((resolve) => {
        const socket = connect(endpoint, { transports: ['websocket'], reconnection: false, timeout: 3000 });
        socket.on('connect', () => { socket.disconnect(); resolve('connected'); });
        socket.on('connect_error', (error) => { socket.disconnect(); resolve(error.message); });
      });
      assert.equal(result, 'AUTHENTICATION_REQUIRED');
    }
  } finally {
    await new Promise((resolve) => backend.io.close(resolve));
  }
});
