// /server/src/auth/firebase-auth.ts
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import type { App as FirebaseAdminApp } from 'firebase-admin/app';
import type { Auth as FirebaseAdminAuth } from 'firebase-admin/auth';
import { Socket } from 'socket.io';
import { Request, Response, NextFunction } from 'express';

const nodeRequire = createRequire(import.meta.url);
const getFirebaseAdminAppModule = () =>
  nodeRequire('firebase-admin/app') as {
    initializeApp: (options?: unknown) => FirebaseAdminApp;
    cert: (serviceAccountPathOrObject: unknown) => unknown;
    getApps: () => FirebaseAdminApp[];
  };
const getFirebaseAdminAuthModule = () =>
  nodeRequire('firebase-admin/auth') as {
    getAuth: () => FirebaseAdminAuth;
  };

export interface AuthenticatedIdentity {
  userId: string;
  displayName: string;
  email: string | null;
  isGuest: boolean;
}

export interface PublicFirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
}

let firebaseInitialized = false;

function getPublicIdSalt(): string {
  return (
    process.env['PUBLIC_ID_SALT'] ||
    process.env['FIREBASE_PROJECT_ID'] ||
    'flip7-default-id-salt'
  );
}

/**
 * Maps a raw Firebase localId / UID into a deterministic, non-reversible
 * opaque player ID (`plr_<20-hex>`) so raw Firebase UIDs are never exposed
 * to other players in WebSocket payloads or REST match history responses.
 */
export function toPublicPlayerId(rawUid: string): string {
  if (rawUid.startsWith('plr_')) {
    return rawUid;
  }
  const digest = crypto
    .createHmac('sha256', getPublicIdSalt())
    .update(rawUid)
    .digest('hex')
    .slice(0, 20);
  return `plr_${digest}`;
}

/**
 * Returns the Firebase Web config from server environment variables
 * so the frontend only fetches it from the backend when signing in.
 */
export function getPublicFirebaseWebConfig(): PublicFirebaseWebConfig | null {
  const apiKey = process.env['FIREBASE_API_KEY']?.trim();
  const projectId = process.env['FIREBASE_PROJECT_ID']?.trim();
  if (!apiKey || !projectId) {
    return null;
  }
  const authDomain =
    process.env['FIREBASE_AUTH_DOMAIN']?.trim() || `${projectId}.firebaseapp.com`;
  return { apiKey, authDomain, projectId };
}

export function initFirebaseAdmin(): void {
  if (firebaseInitialized) return;

  const projectId = process.env['FIREBASE_PROJECT_ID'];
  const clientEmail = process.env['FIREBASE_CLIENT_EMAIL'];
  const privateKey = process.env['FIREBASE_PRIVATE_KEY']?.replace(/\\n/g, '\n');

  if (projectId && clientEmail && privateKey) {
    try {
      const { getApps, initializeApp, cert } = getFirebaseAdminAppModule();
      if (getApps().length === 0) {
        initializeApp({
          credential: cert({
            projectId,
            clientEmail,
            privateKey,
          }),
        });
      }
      firebaseInitialized = true;
    } catch (err) {
      console.warn('Firebase Admin initialization warning:', err);
    }
  }
}

/**
 * Requires a verified Firebase ID token (Anonymous or Google) for every online identity.
 */
export async function verifyAuthToken(
  token: string | undefined,
  fallbackMeta?: { displayName?: string; isGuest?: boolean; uid?: string; email?: string | null }
): Promise<AuthenticatedIdentity> {
  if (!token) throw new Error('AUTHENTICATION_REQUIRED');

  initFirebaseAdmin();
  if (!firebaseInitialized) throw new Error('AUTHENTICATION_UNAVAILABLE');

  try {
    const { getAuth } = getFirebaseAdminAuthModule();
    const decoded = await getAuth().verifyIdToken(token);
    const isGuest = decoded.firebase?.sign_in_provider === 'anonymous';
    const scopedUserId = toPublicPlayerId(decoded.uid);
    return {
      userId: scopedUserId,
      displayName:
        decoded['name'] ||
        fallbackMeta?.displayName ||
        (isGuest ? `Guest ${scopedUserId.slice(4, 8)}` : 'Player'),
      email: decoded.email || null,
      isGuest,
    };
  } catch {
    throw new Error('INVALID_FIREBASE_TOKEN');
  }
}

/**
 * Socket.io authentication middleware
 */
export async function socketAuthMiddleware(
  socket: Socket,
  next: (err?: Error) => void
): Promise<void> {
  try {
    const auth = socket.handshake.auth || {};
    const token = typeof auth['token'] === 'string' ? auth['token'] : undefined;
    const identity = await verifyAuthToken(token, {
      uid: typeof auth['uid'] === 'string' ? auth['uid'] : undefined,
      displayName: typeof auth['displayName'] === 'string' ? auth['displayName'] : undefined,
      isGuest: typeof auth['isGuest'] === 'boolean' ? auth['isGuest'] : true,
      email: typeof auth['email'] === 'string' ? auth['email'] : null,
    });

    socket.data.userId = identity.userId;
    socket.data.displayName = identity.displayName;
    socket.data.email = identity.email;
    socket.data.isGuest = identity.isGuest;
    next();
  } catch (err) {
    next(new Error(err instanceof Error ? err.message : 'UNAUTHORIZED'));
  }
}

/**
 * Express HTTP Bearer token authentication middleware
 */
export async function expressAuthMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
    const identity = await verifyAuthToken(token);
    (req as Request & { user?: AuthenticatedIdentity }).user = identity;
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized' });
  }
}


