// /server/src/security/rate-limiter.ts
import { Request, Response, NextFunction } from 'express';
import { Socket } from 'socket.io';

export function extractClientIp(headers: Record<string, string | string[] | undefined>, fallbackIp?: string): string {
  const cfIp = headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) {
    return cfIp.trim();
  }
  const xff = headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return fallbackIp || 'unknown';
}

/**
 * Per-IP HTTP Rate Limiter (Anti-DoS for REST API routes).
 */
export class HttpIpRateLimiter {
  private hitsByIp = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number = 60,
    private readonly windowMs: number = 60_000
  ) {}

  public middleware = (req: Request, res: Response, next: NextFunction): void => {
    const ip = extractClientIp(req.headers, req.ip);
    const now = Date.now();
    const windowStart = now - this.windowMs;
    const prev = this.hitsByIp.get(ip) || [];
    const recent = prev.filter((ts) => ts > windowStart);

    if (recent.length >= this.maxRequests) {
      const retryAfterSec = Math.ceil(this.windowMs / 1000);
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Too many requests from this IP. Please wait a moment and try again.',
      });
      return;
    }

    recent.push(now);
    this.hitsByIp.set(ip, recent);

    if (this.hitsByIp.size > 2000) {
      for (const [key, list] of this.hitsByIp) {
        if (list.every((ts) => ts <= windowStart)) {
          this.hitsByIp.delete(key);
        }
      }
    }

    next();
  };
}

/**
 * Per-IP Socket Handshake & Concurrent Connection Guard (Anti-DoS).
 * Caps handshake bursts and concurrent open sockets per IP while still allowing
 * family/friends on the same home Wi-Fi (up to maxConcurrentPerIp) to play together.
 */
export class SocketConnectionLimiter {
  private handshakesByIp = new Map<string, number[]>();
  private activeSocketsByIp = new Map<string, Set<string>>();

  constructor(
    private readonly maxHandshakesPerMinute: number = 25,
    private readonly maxConcurrentPerIp: number = 12
  ) {}

  public checkHandshake(socket: Socket): { allowed: boolean; reason?: string } {
    const ip = extractClientIp(
      socket.handshake.headers as Record<string, string | string[] | undefined>,
      socket.handshake.address
    );
    const now = Date.now();
    const windowStart = now - 60_000;
    const prev = this.handshakesByIp.get(ip) || [];
    const recent = prev.filter((ts) => ts > windowStart);

    if (recent.length >= this.maxHandshakesPerMinute) {
      return { allowed: false, reason: 'RATE_LIMITED_HANDSHAKE' };
    }

    const activeSet = this.activeSocketsByIp.get(ip) || new Set<string>();
    if (activeSet.size >= this.maxConcurrentPerIp) {
      return { allowed: false, reason: 'TOO_MANY_CONCURRENT_CONNECTIONS' };
    }

    recent.push(now);
    this.handshakesByIp.set(ip, recent);
    activeSet.add(socket.id);
    this.activeSocketsByIp.set(ip, activeSet);
    socket.data.clientIp = ip;

    return { allowed: true };
  }

  public releaseSocket(socket: Socket): void {
    const ip = (socket.data.clientIp as string) || extractClientIp(
      socket.handshake.headers as Record<string, string | string[] | undefined>,
      socket.handshake.address
    );
    const set = this.activeSocketsByIp.get(ip);
    if (set) {
      set.delete(socket.id);
      if (set.size === 0) {
        this.activeSocketsByIp.delete(ip);
      }
    }
  }
}

/**
 * Per-Socket Event Rate Limiter (Anti-DoS):
 * - > 8 events within 1 second: drop event & emit warning
 * - > 25 events within 1 second: disconnect socket immediately
 */
export class SocketRateLimiter {
  private timestampsBySocket = new Map<string, number[]>();

  public checkAllowed(socket: Socket): boolean {
    const now = Date.now();
    const windowStart = now - 1000;
    const prev = this.timestampsBySocket.get(socket.id) || [];
    const recent = prev.filter((ts) => ts > windowStart);
    recent.push(now);
    this.timestampsBySocket.set(socket.id, recent);

    if (recent.length > 25) {
      socket.emit('server:error', {
        code: 'RATE_LIMIT_DISCONNECT',
        message: 'Excessive event rate detected (>25/sec). Disconnecting.',
      });
      socket.disconnect(true);
      this.timestampsBySocket.delete(socket.id);
      return false;
    }

    if (recent.length > 8) {
      socket.emit('server:error', {
        code: 'RATE_LIMIT_WARNING',
        message: 'You are sending actions too quickly. Please slow down.',
      });
      return false;
    }

    return true;
  }

  public removeSocket(socketId: string): void {
    this.timestampsBySocket.delete(socketId);
  }
}

