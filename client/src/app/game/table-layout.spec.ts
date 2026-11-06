import { describe, expect, it } from 'vitest';
import { PlayerState } from '@flip7/shared';
import { orderTablePlayers, tableColumns, tableDevice, tableSpan } from './table-layout';

describe('table layout constraints', () => {
  it('classifies folded and unfolded widths', () => {
    expect([390, 767, 768, 1100, 1200, 1920].map(tableDevice)).toEqual(['phone', 'phone', 'tablet', 'tablet', 'desktop', 'desktop']);
  });
  it('respects each device and density maximum', () => {
    expect((['stretched', 'relaxed', 'compact'] as const).map(mode => tableColumns('desktop', mode, 20))).toEqual([2, 3, 4]);
    expect((['stretched', 'relaxed', 'compact'] as const).map(mode => tableColumns('tablet', mode, 20))).toEqual([1, 2, 3]);
    expect(tableColumns('phone', 'relaxed', 10)).toBe(1);
    expect(tableColumns('phone', 'compact', 10)).toBe(2);
  });
  it('gives two phone players full rows only when both fit or relaxed is requested', () => {
    expect(tableColumns('phone', 'compact', 2, 304)).toBe(1);
    expect(tableColumns('phone', 'compact', 2, 303)).toBe(2);
    expect(tableColumns('phone', 'relaxed', 2, 150)).toBe(1);
  });
  it('fills incomplete rows without exceeding their column limits', () => {
    expect(Array.from({ length: 3 }, (_, i) => tableSpan(i, 3, 2))).toEqual([6, 6, 12]);
    expect(Array.from({ length: 7 }, (_, i) => tableSpan(i, 7, 4))).toEqual([3, 3, 3, 3, 4, 4, 4]);
    expect(Array.from({ length: 5 }, (_, i) => tableSpan(i, 5, 3))).toEqual([4, 4, 4, 6, 6]);
  });
  it('puts your mat first without changing room or dealer order', () => {
    const players = ['a', 'b', 'c'].map(id => ({ id })) as PlayerState[];
    expect(orderTablePlayers(players, 'c', true).map(p => p.id)).toEqual(['c', 'a', 'b']);
    expect(players.map(p => p.id)).toEqual(['a', 'b', 'c']);
    expect(orderTablePlayers(players, 'c', false)).toBe(players);
    expect(orderTablePlayers(players, 'spectator', true)).toBe(players);
  });
});
