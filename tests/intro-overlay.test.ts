import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { facts, leaders, measured, season, stake } from '../src/lib/overlay/intro';
import about from '../src/data/track-facts.json';
import calendar from '../src/data/season5.json';
import tracks from '../src/data/track-3d.json';
import world from '../src/data/world.json';
import type { GridData } from '../src/lib/overlay/grid';
import type { TitleLeague } from '../src/lib/title/data';

const data: GridData = { teams: {}, drivers: {}, demo: { L1: [], L2: [] }, round: 3, track: 'C' };
const row = (name: string, pos: number | null, points: number) => ({ name, pos, points, team: 'T', status: 'classified' as const, color: '#000' });
const rounds = [{ round: 1, track: 'A', sessions: [{ session: 'FEATURE', rows: [row('Ann', 1, 20), row('Bob', 2, 16), row('Cat', 3, 14)] }] }, { round: 2, track: 'B', sessions: [{ session: 'SPRINT 1', rows: [row('Bob', 1, 10), row('Ann', 2, 8), row('Dan', null, 0)] }, { session: 'SPRINT 2', rows: [row('Bob', 1, 10), row('Cat', 2, 8), row('Ann', 3, 7)] }] }];
const table = [['Bob', 36], ['Ann', 35], ['Cat', 22]].map(([name, pts], i) => ({ pos: i + 1, name: name as string, pts: pts as number, color: '#000', team: 'T' }));

describe('the race intro for the stream', () => {
  it('names every winner so far and marks tonight', () => {
    const s = season([1, 2, 3, 4].map((round) => ({ round, track: 'ABCD'[round - 1], date: '2027-01-09' })), rounds, data, 3);
    expect(s.map((x) => [x.winners.map((w) => w.name), x.tonight])).toEqual([[['Ann'], false], [['Bob'], false], [[], true], [[], false]]); expect(s[1].winners[0].both).toBe(true);
  });
  it('says who leads what, and who is level, with each driver once', () => {
    const l = leaders(rounds, table, data, 'L1'); expect(l.map((x) => [x.who.name, x.stats.map((n) => [n.label, n.value, n.also])])).toEqual([['Bob', [['Most wins', 2, []], ['Most points in the last two rounds', 36, []]]], ['Ann', [['Most podiums', 3, ['Bob']]]]]);
    expect(leaders([], table, data, 'L1')).toEqual([]);
  });
  it('works out what is at stake, and stays quiet while a round is being typed in or once it is over', () => {
    const e = (name: string, pts: number, wins: number) => ({ key: name.toLowerCase(), name, pts, wins }), t = { races: [{ id: '3a', round: 3, track: 'C', label: '', points: [20, 16] }, { id: '4a', round: 4, track: 'D', label: '', points: [20, 16] }], drivers: [e('Ann', 35, 1), e('Bob', 60.5, 2), e('Cat', 5, 0)], teams: [], seats: {}, cars: 2, teamOf: {}, busy: null } as unknown as TitleLeague;
    const s = stake(t, 3)!; expect([s.pair.map((p) => p.name), s.gap, s.tonight, s.left, s.line]).toEqual([['Bob', 'Ann'], 25.5, 20, 40, '2 drivers can still win']); expect(s.first).toBe('Bob can win the title tonight');
    expect(stake({ ...t, busy: 2 }, 3)).toBeNull(); expect(stake({ ...t, races: [] }, 3)).toBeNull(); expect(stake(undefined, 3)).toBeNull();
  });
  it('only gives facts it has', () => {
    expect(facts({ km: 3.9 }, [{ label: 'Sprint 1', points: [10] }, { label: 'Sprint 2', points: [10] }])).toEqual([['One lap', '3.9 km'], ['Tonight', 'Two sprints'], ['For a win', '10 points each']]); expect(facts(undefined, [])).toEqual([]);
  });
  it('reads the lap, its direction and its hills off the track', () => {
    const square = [[0, 0, 0], [100, 40, 0], [100, 0, 100], [0, 0, 100]]; // east first, then south
    expect(measured({ length: 4012, rise: 40, line: square })).toEqual({ km: 4.012, way: 'Clockwise', hills: 40 }); expect(measured({ length: 4012, rise: 3, line: [...square].reverse() })).toMatchObject({ way: 'Anti-clockwise', hills: 0 }); expect(measured(undefined)).toBeUndefined();
    for (const [name, t] of Object.entries(tracks)) if (typeof t !== 'string') { expect(measured(t)!.way, name).toBe((about as any)[name].way); expect(Math.abs(t.length / 1000 - (about as any)[name].km), name).toBeLessThan(0.15); }
  });
  it('knows where every track of the season is', () => {
    for (const { track } of calendar.calendar) if (track) { const f = (about as any)[track]; expect(f?.at?.length, track).toBe(2); expect((world as any)[f.on], track).toBeTruthy(); }
  });
  // OBS 28 to 30 runs Chrome 103.
  it('keeps to what older versions of OBS can draw', () => {
    for (const f of ['src/styles/overlay-intro.css', 'src/styles/overlay-grid.css', 'src/scripts/overlay/film.ts', 'src/scripts/overlay/gl.ts', 'src/scripts/overlay/globe.ts', 'src/scripts/overlay/track.ts', 'src/scripts/overlay/parts.ts', 'src/components/OverlayMan.astro']) expect(readFileSync(f, 'utf8').replace(/^\/\/.*$/gm, ''), f).not.toMatch(/[\s;{](translate|rotate|scale):|color-mix\(|linear\(\s*0/);
  });
});
