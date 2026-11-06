import { PlayerState } from '@flip7/shared';

export type TableDensity = 'stretched' | 'relaxed' | 'compact';
export type TableDevice = 'phone' | 'tablet' | 'desktop';

export function tableDevice(width: number): TableDevice {
  return width < 768 ? 'phone' : width < 1200 ? 'tablet' : 'desktop';
}

export function tableColumns(device: TableDevice, density: TableDensity, count: number, availableHeight = 0): number {
  const limit = device === 'phone' ? (density === 'compact' ? 2 : 1)
    : device === 'tablet' ? ({ stretched: 1, relaxed: 2, compact: 3 }[density])
    : ({ stretched: 2, relaxed: 3, compact: 4 }[density]);
  // Two phone players can each have a full row when both mats fit onscreen.
  if (device === 'phone' && count === 2 && availableHeight >= 148 * 2 + 8) return 1;
  return Math.max(1, Math.min(count, limit));
}

export function tableSpan(index: number, count: number, columns: number): number {
  const rowSize = Math.min(columns, count - Math.floor(index / columns) * columns);
  return 12 / Math.max(1, rowSize);
}

export function orderTablePlayers(players: PlayerState[], ownId: string | null, ownFirst: boolean): PlayerState[] {
  const own = ownFirst ? players.find(p => p.id === ownId) : null;
  return own ? [own, ...players.filter(p => p.id !== own.id)] : players;
}
