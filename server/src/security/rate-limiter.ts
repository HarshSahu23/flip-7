// /server/src/security/rate-limiter.ts
import { Socket } from 'socket.io';

/**
 * Per-Socket Rate Limiter (Anti-DoS):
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
