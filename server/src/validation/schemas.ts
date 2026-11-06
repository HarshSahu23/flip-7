// /server/src/validation/schemas.ts
import { z } from 'zod';
import { MAX_ONLINE_PLAYERS, MIN_PLAYERS } from '@flip7/shared';

const TargetPointsTransform = z
  .union([
    z.enum(['100', '150', '200', '300']).transform(Number),
    z.literal(100),
    z.literal(150),
    z.literal(200),
    z.literal(300),
  ])
  .transform((val) => Number(val));

export const CreateRoomSchema = z.object({
  targetPoints: TargetPointsTransform,
  maxPlayers: z.number().int().min(MIN_PLAYERS).max(MAX_ONLINE_PLAYERS),
  displayName: z.string().trim().min(1).max(32).optional(),
});

export const JoinRoomSchema = z.object({
  roomId: z
    .string()
    .trim()
    .transform((s) => s.toUpperCase())
    .pipe(z.string().length(6)),
  displayName: z.string().trim().min(1).max(32).optional(),
});

export const RoomActionSchema = z.object({
  roomId: z
    .string()
    .trim()
    .transform((s) => s.toUpperCase())
    .pipe(z.string().length(6)),
});

export const TargetActionSchema = z.object({
  roomId: z
    .string()
    .trim()
    .transform((s) => s.toUpperCase())
    .pipe(z.string().length(6)),
  targetPlayerId: z.string().min(1).max(128),
});

export const QueueJoinSchema = z.object({
  targetPoints: TargetPointsTransform,
  maxPlayers: z.number().int().min(MIN_PLAYERS).max(MAX_ONLINE_PLAYERS),
  displayName: z.string().trim().min(1).max(32).optional(),
});
