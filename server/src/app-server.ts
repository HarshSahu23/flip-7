// /server/src/app-server.ts
import type { Server as HttpServer } from 'node:http';
import express, { Express, Request } from 'express';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import {
  ClientToServerEvents,
  ServerToClientEvents,
  PublicRoomState,
} from '@flip7/shared';
import {
  AuthenticatedIdentity,
  expressAuthMiddleware,
  getPublicFirebaseWebConfig,
  socketAuthMiddleware,
} from './auth/firebase-auth.js';
import {
  CreateRoomSchema,
  JoinRoomSchema,
  QueueJoinSchema,
  RoomActionSchema,
  TargetActionSchema,
} from './validation/schemas.js';
import {
  HttpIpRateLimiter,
  SocketConnectionLimiter,
  SocketRateLimiter,
} from './security/rate-limiter.js';
import { RoomManager } from './rooms/room-manager.js';
import { MatchmakingQueueManager } from './matchmaking/queue-manager.js';
import { PostgresRepository } from './db/repository.js';
import { GameRoom } from './rooms/game-room.js';

export interface AttachedGameBackend {
  io: SocketIOServer<ClientToServerEvents, ServerToClientEvents>;
  roomManager: RoomManager;
  queueManager: MatchmakingQueueManager;
  repository: PostgresRepository;
}

/**
 * Attaches Flip 7 REST API routes and Socket.io real-time server to an Express + HttpServer instance.
 */
export function attachRealtimeGameServer(
  httpServer: HttpServer,
  app: Express
): AttachedGameBackend {
  const allowedOriginsEnv = process.env['ALLOWED_ORIGINS'];
  const allowedOrigins = allowedOriginsEnv
    ? allowedOriginsEnv.split(',').map((o) => o.trim())
    : true;

  const apiRateLimiter = new HttpIpRateLimiter(60, 60_000);
  const authRateLimiter = new HttpIpRateLimiter(20, 60_000);

  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  app.use('/api', cors({ origin: allowedOrigins, credentials: true }));
  app.use('/api', express.json({ limit: '16kb' }));
  app.use('/api', apiRateLimiter.middleware);

  const repository = new PostgresRepository();
  const roomManager = new RoomManager(Number(process.env['MAX_ACTIVE_ROOMS'] || 100));
  const rateLimiter = new SocketRateLimiter();
  const connectionLimiter = new SocketConnectionLimiter(25, 12);
  const connectionReleases = new WeakMap<object, () => void>();

  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    path: '/socket.io',
    maxHttpBufferSize: 16 * 1024, // 16KB max packet size to prevent memory DoS
  });

  const queueManager = new MatchmakingQueueManager(io, roomManager);

  // REST API: Healthcheck & Capacity
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      activeRooms: roomManager.getActiveRoomCount(),
      maxActiveRooms: roomManager.maxActiveRooms,
    });
  });

  // REST API: On-Demand Firebase Web Bootstrap (Fetched only when user clicks Guest or Google Sign-In)
  app.get('/api/auth/config', authRateLimiter.middleware, (_req, res) => {
    const firebase = getPublicFirebaseWebConfig();
    res.json({
      googleAuthEnabled: firebase !== null,
      firebase,
    });
  });

  // REST API: Resolve Scoped Player Identity for Verified Token (Prevents leaking raw Firebase localId)
  app.get('/api/auth/session', authRateLimiter.middleware, expressAuthMiddleware, (req, res) => {
    const user = (req as Request & { user?: AuthenticatedIdentity }).user;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    res.json({
      uid: user.userId,
      displayName: user.displayName,
      isGuest: user.isGuest,
    });
  });

  // REST API: Authenticated User Lifetime Stats & Past Matches (PII-sanitized)
  app.get('/api/players/me/history', expressAuthMiddleware, async (req, res) => {
    const user = (req as Request & { user?: AuthenticatedIdentity }).user;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const history = await repository.getPlayerHistory(
      user.userId,
      user.displayName,
      null // Never echo raw email back over the wire
    );
    if (history.profile) {
      history.profile.email = null;
    }
    res.json(history);
  });

  // Socket.io Connection DoS Guard + Authentication Middleware
  io.use((socket, next) => {
    const check = connectionLimiter.checkHandshake(socket);
    if (!check.allowed) {
      next(new Error(check.reason || 'RATE_LIMITED'));
      return;
    }
    // Middleware failures do not emit a Socket.IO disconnect event. The
    // transport can also close while asynchronous authentication is pending.
    const release = () => {
      connectionLimiter.releaseSocket(socket);
      socket.conn.off('close', release);
      connectionReleases.delete(socket);
    };
    connectionReleases.set(socket, release);
    socket.conn.once('close', release);
    next();
  });
  io.use((socket, next) => {
    void socketAuthMiddleware(socket, (err) => {
      if (err) connectionReleases.get(socket)?.();
      next(err);
    });
  });

  const checkAndPersistGameOver = (room: GameRoom, state: PublicRoomState): void => {
    if (state.status === 'GAME_OVER' && !room.isGameOverPersisted()) {
      room.markGameOverPersisted();
      void repository.recordCompletedMatch(state, room.getPlayerEmails());
    }
  };

  roomManager.setAutoStateUpdateListener((room, state) => {
    checkAndPersistGameOver(room, state);
    io.to(room.roomId).emit('room:state_updated', state);
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId as string;
    const defaultName = (socket.data.displayName as string) || 'Player';
    const isGuest = Boolean(socket.data.isGuest);
    const email = (socket.data.email as string | null) || null;

    // Auto-rejoin any active room the player was already in
    const existingRooms = roomManager.findRoomsByUserId(userId);
    for (const room of existingRooms) {
      room.addOrReconnectPlayer({
        id: userId,
        displayName: defaultName,
        isGuest,
        email,
      });
      socket.join(room.roomId);
      io.to(room.roomId).emit('room:state_updated', room.getPublicState());
    }

    // Create Private Room
    socket.on('room:create', (rawPayload, callback) => {
      if (!rateLimiter.checkAllowed(socket)) return;

      const parsed = CreateRoomSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const msg = 'Invalid room configuration parameters.';
        socket.emit('server:error', { code: 'VALIDATION_ERROR', message: msg });
        callback?.({ ok: false, error: msg });
        return;
      }

      if (!roomManager.canCreateRoom()) {
        const msg = 'Server is at maximum capacity (100 active rooms). Please try again shortly.';
        socket.emit('server:error', { code: 'SERVER_AT_CAPACITY', message: msg });
        callback?.({ ok: false, error: msg });
        return;
      }

      queueManager.leaveQueue(userId);

      const displayName = parsed.data.displayName || defaultName;
      socket.data.displayName = displayName;

      const room = roomManager.createRoom({
        mode: 'ONLINE_PRIVATE',
        targetPoints: parsed.data.targetPoints,
        maxPlayers: parsed.data.maxPlayers,
        hostPlayerId: userId,
      });

      if (!room) {
        const msg = 'Server is at capacity.';
        callback?.({ ok: false, error: msg });
        return;
      }

      room.addOrReconnectPlayer({
        id: userId,
        displayName,
        isGuest,
        email,
      });

      socket.join(room.roomId);
      const pubState = room.getPublicState();
      io.to(room.roomId).emit('room:state_updated', pubState);
      callback?.({ ok: true, roomId: room.roomId });
    });

    // Join Private Room by 6-Character Code
    socket.on('room:join', (rawPayload, callback) => {
      if (!rateLimiter.checkAllowed(socket)) return;

      const parsed = JoinRoomSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const msg = 'Invalid 6-character room code.';
        socket.emit('server:error', { code: 'VALIDATION_ERROR', message: msg });
        callback?.({ ok: false, error: msg });
        return;
      }

      const room = roomManager.getRoom(parsed.data.roomId);
      if (!room) {
        const msg = `Room "${parsed.data.roomId}" was not found or has expired.`;
        socket.emit('server:error', { code: 'ROOM_NOT_FOUND', message: msg });
        callback?.({ ok: false, error: msg });
        return;
      }

      queueManager.leaveQueue(userId);

      const displayName = parsed.data.displayName || defaultName;
      socket.data.displayName = displayName;

      const joined = room.addOrReconnectPlayer({
        id: userId,
        displayName,
        isGuest,
        email,
      });

      if (!joined) {
        const msg = 'Unable to join room (room is full or match is already in progress).';
        socket.emit('server:error', { code: 'ROOM_JOIN_REJECTED', message: msg });
        callback?.({ ok: false, error: msg });
        return;
      }

      socket.join(room.roomId);
      const pubState = room.getPublicState();
      io.to(room.roomId).emit('room:state_updated', pubState);
      callback?.({ ok: true, roomId: room.roomId });
    });

    // Leave Room
    socket.on('room:leave', (rawPayload) => {
      if (!rateLimiter.checkAllowed(socket)) return;

      const parsed = RoomActionSchema.safeParse(rawPayload);
      if (!parsed.success) return;

      const room = roomManager.getRoom(parsed.data.roomId);
      if (!room) return;

      socket.leave(room.roomId);
      room.removePlayer(userId);
      const state = room.getPublicState();
      if (state.players.length === 0) {
        roomManager.deleteRoom(room.roomId);
      } else {
        io.to(room.roomId).emit('room:state_updated', state);
      }
    });

    // Host Starts Private Room Match
    socket.on('room:start', (rawPayload) => {
      if (!rateLimiter.checkAllowed(socket)) return;

      const parsed = RoomActionSchema.safeParse(rawPayload);
      if (!parsed.success) return;

      const room = roomManager.getRoom(parsed.data.roomId);
      if (!room) return;

      const res = room.startGame(userId);
      if (!res.ok && res.error) {
        socket.emit('server:error', { code: 'START_ERROR', message: res.error });
        return;
      }
      io.to(room.roomId).emit('room:state_updated', res.state);
    });

    // Player Hit / Flip Card
    socket.on('game:hit', (rawPayload) => {
      if (!rateLimiter.checkAllowed(socket)) return;

      const parsed = RoomActionSchema.safeParse(rawPayload);
      if (!parsed.success) return;

      const room = roomManager.getRoom(parsed.data.roomId);
      if (!room) return;

      const res = room.hit(userId);
      if (!res.ok && res.error) {
        socket.emit('server:error', { code: 'INVALID_TURN', message: res.error });
        return;
      }

      checkAndPersistGameOver(room, res.state);
      io.to(room.roomId).emit('room:state_updated', res.state);
    });

    // Player Bank / Stay
    socket.on('game:bank', (rawPayload) => {
      if (!rateLimiter.checkAllowed(socket)) return;

      const parsed = RoomActionSchema.safeParse(rawPayload);
      if (!parsed.success) return;

      const room = roomManager.getRoom(parsed.data.roomId);
      if (!room) return;

      const res = room.bank(userId);
      if (!res.ok && res.error) {
        socket.emit('server:error', { code: 'INVALID_TURN', message: res.error });
        return;
      }

      checkAndPersistGameOver(room, res.state);
      io.to(room.roomId).emit('room:state_updated', res.state);
    });

    // Select Target for Action Card (Freeze, Flip Three, Pass Second Chance)
    socket.on('game:select_target', (rawPayload) => {
      if (!rateLimiter.checkAllowed(socket)) return;

      const parsed = TargetActionSchema.safeParse(rawPayload);
      if (!parsed.success) {
        socket.emit('server:error', {
          code: 'VALIDATION_ERROR',
          message: 'Invalid action target payload.',
        });
        return;
      }

      const room = roomManager.getRoom(parsed.data.roomId);
      if (!room) return;

      const res = room.selectTarget(userId, parsed.data.targetPlayerId);
      if (!res.ok && res.error) {
        socket.emit('server:error', { code: 'INVALID_ACTION_TARGET', message: res.error });
        return;
      }

      checkAndPersistGameOver(room, res.state);
      io.to(room.roomId).emit('room:state_updated', res.state);
    });

    // Advance to Next Round from Round Summary
    socket.on('game:next_round', (rawPayload) => {
      if (!rateLimiter.checkAllowed(socket)) return;

      const parsed = RoomActionSchema.safeParse(rawPayload);
      if (!parsed.success) return;

      const room = roomManager.getRoom(parsed.data.roomId);
      if (!room) return;

      const res = room.startNextRound(userId);
      if (!res.ok && res.error) {
        socket.emit('server:error', { code: 'ROUND_ERROR', message: res.error });
        return;
      }

      io.to(room.roomId).emit('room:state_updated', res.state);
    });

    // Restart Match after Game Over
    socket.on('game:restart', (rawPayload) => {
      if (!rateLimiter.checkAllowed(socket)) return;

      const parsed = RoomActionSchema.safeParse(rawPayload);
      if (!parsed.success) return;

      const room = roomManager.getRoom(parsed.data.roomId);
      if (!room) return;

      const res = room.restartMatch(userId);
      if (!res.ok && res.error) {
        socket.emit('server:error', { code: 'RESTART_ERROR', message: res.error });
        return;
      }

      io.to(room.roomId).emit('room:state_updated', res.state);
    });

    // Join Matchmaking Queue
    socket.on('queue:join', (rawPayload) => {
      if (!rateLimiter.checkAllowed(socket)) return;

      const parsed = QueueJoinSchema.safeParse(rawPayload);
      if (!parsed.success) {
        socket.emit('server:error', {
          code: 'VALIDATION_ERROR',
          message: 'Invalid matchmaking queue parameters.',
        });
        return;
      }

      const displayName = parsed.data.displayName || (socket.data.displayName as string) || defaultName;
      socket.data.displayName = displayName;

      queueManager.joinQueue(socket, {
        userId,
        displayName,
        isGuest,
        email,
        targetPoints: parsed.data.targetPoints,
        maxPlayers: parsed.data.maxPlayers,
      });
    });

    // Leave Matchmaking Queue
    socket.on('queue:leave', () => {
      if (!rateLimiter.checkAllowed(socket)) return;
      queueManager.leaveQueue(userId);
    });

    socket.on('disconnect', () => {
      connectionReleases.get(socket)?.();
      rateLimiter.removeSocket(socket.id);
      queueManager.handleSocketDisconnect(socket.id, userId);

      const userRooms = roomManager.findRoomsByUserId(userId);
      for (const room of userRooms) {
        room.handlePlayerDisconnect(userId);
        io.to(room.roomId).emit('room:state_updated', room.getPublicState());
      }
    });
  });

  return {
    io,
    roomManager,
    queueManager,
    repository,
  };
}
