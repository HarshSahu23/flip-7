// /server/src/index.ts
import { createServer } from 'node:http';
import express from 'express';
import { attachRealtimeGameServer } from './app-server.js';

const app = express();
const httpServer = createServer(app);

attachRealtimeGameServer(httpServer, app);

const port = Number(process.env['PORT'] || 3000);
httpServer.listen(port, '0.0.0.0', () => {
  console.log(`Flip 7 authoritative game server listening on http://0.0.0.0:${port}`);
});
