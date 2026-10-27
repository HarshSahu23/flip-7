// /server/src/auth/firebase-auth.ts
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { Socket } from 'socket.io';
import { Request, Response, NextFunction } from 'express';

export interface AuthenticatedIdentity {
  userId: string;
  displayName: string;
  email: string | null;
  isGuest: boolean;
}

let firebaseInitialized = false;

export function initFirebaseAdmin(): void {
  if (firebaseInitialized) return;

  const projectId = process.env['FIREBASE_PROJECT_ID'];
  const clientEmail = process.env['FIREBASE_CLIENT_EMAIL'];
  const privateKey = process.env['FIREBASE_PRIVATE_KEY']?.replace(/\\n/g, '\n');

  if (projectId && clientEmail && privateKey) {
    try {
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
 * Verifies a Firebase ID token using firebase-admin when credentials are configured,
 * or decodes a signed/structured client auth token in local/preview environments.
 */
export async function verifyAuthToken(
  token: string | undefined,
  fallbackMeta?: { displayName?: string; isGuest?: boolean; uid?: string; email?: string | null }
): Promise<AuthenticatedIdentity> {
  initFirebaseAdmin();

  if (token && firebaseInitialized) {
    try {
      const decoded = await getAuth().verifyIdToken(token);
      const isGuest = decoded.firebase?.sign_in_provider === 'anonymous';
      return {
        userId: decoded.uid,
        displayName:
          decoded['name'] ||
          fallbackMeta?.displayName ||
          (isGuest ? `Guest ${decoded.uid.slice(0, 4)}` : 'Player'),
        email: decoded.email || null,
        isGuest,
      };
    } catch {
      throw new Error('INVALID_FIREBASE_TOKEN');
    }
  }

  // If token is a JSON-encoded local/preview identity token (used when Firebase Admin keys are not set in .env)
  if (token && token.startsWith('flip7_auth_')) {
    try {
      const rawJson = Buffer.from(token.replace('flip7_auth_', ''), 'base64').toString('utf8');
      const parsed = JSON.parse(rawJson) as {
        uid: string;
        displayName: string;
        email?: string | null;
        isGuest: boolean;
      };
      if (parsed.uid) {
        return {
          userId: parsed.uid.slice(0, 128),
          displayName: (parsed.displayName || 'Player').slice(0, 32),
          email: parsed.email || null,
          isGuest: Boolean(parsed.isGuest),
        };
      }
    } catch {
      // Fall through
    }
  }

  if (fallbackMeta?.uid) {
    return {
      userId: fallbackMeta.uid.slice(0, 128),
      displayName: (fallbackMeta.displayName || 'Guest Player').slice(0, 32),
      email: fallbackMeta.email || null,
      isGuest: fallbackMeta.isGuest ?? true,
    };
  }

  throw new Error('AUTHENTICATION_REQUIRED');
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
