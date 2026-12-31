import { describe, expect, it } from 'vitest';
import { driverRivalries, meetings, pickerData, rivalKey, sentence, type Who } from '../src/lib/driver-rivals';
import type { TeamRace } from '../src/lib/sheet';
const race = (season: number, league: 'L1' | 'L2', order: (string | string[])[], outs: string[] = []): TeamRace => ({ season, race: 1, round: 1, track: 'X', session: '', league, label: `S${season}`, results: {}, drivers: Object.fromEntries([...order.map((n, i) => [n as string, { name: n as string, team: 'T', pos: i + 1 }]), ...outs.map((n) => [n, { name: n, team: 'T', pos: 'DNF' as const }])]) });
const who = (name: string, pos: number, pts: number, league: 'L1' | 'L2' = 'L1', team = name): Who => ({ key: rivalKey(name), name, team, league, pos, pts });
const [A, B, C, D] = [who('ann a', 1, 50), who('bob b', 2, 48), who('cat c', 3, 20), who('dee d', 4, 18)];
const log = [race(4, 'L1', ['bob b', 'ann a']), race(5, 'L1', ['ann a', 'bob b', 'cat c', 'dee d']), race(5, 'L1', ['bob b', 'ann a', 'dee d', 'cat c']), race(5, 'L1', ['ann a', 'bob b', 'cat c'], ['dee d']), race(5, 'L1', ['bob b', 'cat c'], ['ann a', 'dee d']), race(5, 'L2', ['ann a', 'bob b'])];
describe('driver rivalries', () => {
  it('counts only races both started, and nobody wins when both retire', () => { expect(meetings(log, 'ann-a', 'bob-b').map((m) => m.won)).toEqual(['b', 'a', 'b', 'a', 'b', 'a']); expect(meetings(log, 'ann-a', 'dee-d').at(-1)!.won).toBeNull(); expect(meetings(log, 'ann-a', 'nobody')).toEqual([]); });
  it('puts the closest fights first, each driver once, and scores this season in this league', () => { const r = driverRivalries(log, [A, B, C, D], 'L1', 5); expect(r.map((x) => [x.a.name, x.b.name])).toEqual([['ann a', 'bob b'], ['cat c', 'dee d']]); expect(r[0].now).toEqual({ a: 2, b: 2 }); expect(r[0].all).toEqual({ a: 3, b: 3 }); expect(driverRivalries(log, [A, B], 'L2', 5)).toEqual([]); });
  it('says it plainly', () => { expect(sentence(A, B, { a: 2, b: 2 })).toBe('Level at 2 each this season, with 2 points between them in the championship.'); expect(sentence(A, { ...B, pts: 49 }, { a: 3, b: 1 })).toBe('ann a leads this season, with 1 point between them in the championship.'); expect(sentence(A, { ...B, pts: 50 }, { a: 1, b: 3 })).toBe('bob b leads this season, and level on points.'); });
  it('gives the picker names and finishes only', () => { const p = pickerData(log, [A, B]); expect(p.races).toHaveLength(6); expect(p.races[4].p).toEqual({ 0: 0, 1: 1 }); });
});
