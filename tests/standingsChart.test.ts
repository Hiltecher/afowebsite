import { describe, expect, it } from 'vitest';
import { cumulative, dodge } from '../src/lib/standingsChart';

const team = (name: string, pos: number, pts: (number | null)[]) => ({
  name, pos, color: '#000000', rounds: pts.map((p, i) => ({ round: i + 1, track: `T${i + 1}`, pts: p })),
});

describe('cumulative', () => {
  const chart = cumulative([
    team('B', 2, [10, 5, null, null]),
    team('A', 1, [8, 18.5, null, null]),
  ]);
  it('keeps only raced rounds and starts every line at zero', () => {
    expect(chart.rounds).toEqual([{ round: 1, track: 'T1' }, { round: 2, track: 'T2' }]);
    expect(chart.series.map((s) => s.totals)).toEqual([[0, 8, 26.5], [0, 10, 15]]);
  });
  it('orders teams by position and reports the highest total', () => {
    expect(chart.series.map((s) => s.name)).toEqual(['A', 'B']);
    expect(chart.max).toBe(26.5);
  });
  it('treats a round with no points for one team as zero once anyone has raced it', () => {
    expect(cumulative([team('A', 1, [5, null]), team('B', 2, [null, 3])]).series.map((s) => s.totals)).toEqual([[0, 5, 5], [0, 0, 3]]);
  });
});

describe('dodge', () => {
  it('spreads close labels apart, keeping their order', () => {
    const out = dodge([0.5, 0.51, 0.52], 0.05);
    expect(out[1] - out[0]).toBeCloseTo(0.05);
    expect(out[2] - out[1]).toBeCloseTo(0.05);
    expect(out[0]).toBe(0.5);
  });
  it('stays inside the chart, pushing up from the bottom edge', () => {
    const out = dodge([0.99, 1, 1], 0.05);
    expect(Math.max(...out)).toBe(1);
    expect(out[0]).toBeCloseTo(0.9);
  });
  it('leaves well-separated labels alone and keeps the original index order', () => {
    expect(dodge([0.8, 0.1, 0.5], 0.05)).toEqual([0.8, 0.1, 0.5]);
  });
});
