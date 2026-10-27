import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { attachRealtimeGameServer } from '../../server/src/app-server';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const httpServer = createServer(app);
const angularApp = new AngularNodeAppEngine();

// Attach the authoritative Flip 7 Socket.io + REST backend
const { io } = attachRealtimeGameServer(httpServer, app);

// Ensure Socket.io polling requests are handled inside Express middleware during ng serve SSR
app.use((req, res, next) => {
  if (req.url.startsWith('/socket.io')) {
    (
      io.engine as unknown as {
        handleRequest: (req: unknown, res: unknown) => void;
      }
    ).handleRequest(req, res);
    return;
  }
  next();
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  })
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next()
    )
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = Number(process.env['PORT'] || 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Flip 7 Full-Stack Server listening on http://0.0.0.0:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
