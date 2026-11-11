export const MIN_PLAYERS = 2;
export const MAX_OFFLINE_PLAYERS = 255;
export const MAX_OFFLINE_BOT_PLAYERS = 64;
export const MAX_ONLINE_PLAYERS = 63;

export function maxPlayersForMode(mode: 'OFFLINE' | 'ONLINE_PRIVATE' | 'ONLINE_MATCHMAKING'): number {
  return mode === 'OFFLINE' ? MAX_OFFLINE_PLAYERS : MAX_ONLINE_PLAYERS;
}

export function clampPlayerCount(value: number, maximum: number): number {
  return Math.min(maximum, Math.max(MIN_PLAYERS, Number.isFinite(value) ? Math.trunc(value) : MIN_PLAYERS));
}
