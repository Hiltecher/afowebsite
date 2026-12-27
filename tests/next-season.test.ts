import { expect, test } from 'vitest';
import { contracts, moveLine, moves, nextLineups, SEASON } from '../src/lib/contracts';

test('next season: every team is there once, with two race seats, signed or open', () => {
  const all = nextLineups(); expect(new Set(all.map((t) => t.team)).size).toBe(all.length);
  for (const t of all) { expect(t.mains.length + t.open).toBe(2); expect(new Set([...t.mains, ...t.reserves]).size).toBe(t.mains.length + t.reserves.length); }
});
test('a deal that already runs past this season counts as signed for the next one', () => {
  const signed = new Set(nextLineups().flatMap((t) => [...t.mains, ...t.reserves]));
  for (const c of contracts.filter((c) => c.status === 'active' && !c.rounds?.length && c.role !== 'loan' && c.role !== 'one-off' && (c.until ?? SEASON) > SEASON)) expect(signed).toContain(c.driver);
});
test('every move reads as one plain line', () => {
  for (const m of moves().filter((m) => m.kind !== 'rumour')) { const { tag, text } = moveLine(m); expect(tag).toBeTruthy(); expect(text).not.toMatch(/undefined|null|  /); }
});
