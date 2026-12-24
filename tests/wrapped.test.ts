import { describe, expect, it } from 'vitest';
import type { TeamRace } from '../src/lib/sheet';
import { place, wrap, type Server } from '../src/lib/wrapped';

type Row = [string, string, number | 'DNF'];
const race = (season: number, round: number, label: string, rows: Row[]): TeamRace => ({ season, race: round, round, track: label, session: '', label: `Round ${round} ${label}`, league: 'L1', results: {}, drivers: Object.fromEntries(rows.map(([n, team, pos]) => [n.toLowerCase(), { name: n, team, pos }])) });
const log = [
  race(2, 1, 'German GP', [['Ann', 'A', 1], ['Bob', 'B', 2]]),
  race(4, 1, 'British GP S1', [['Ann', 'A', 3], ['Bob', 'B', 2], ['Cat', 'A', 1], ['Dan', 'B', 4]]),
  race(5, 1, 'Bahrain', [['Ann', 'A', 2], ['Bob', 'B', 1], ['Cat', 'A', 'DNF'], ['Dan', 'B', 3]]),
  race(5, 2, 'Silverstone', [['Ann', 'A', 2], ['Bob', 'B', 3], ['Cat', 'A', 1]]),
];
const server: Server = { poles: 1, fastest: 0, led: 4, laps: 900, mins: 1200, home: 'Miami' };
const all = wrap(log, { points: () => 10, champions: new Map([[4, 'cat']]), server: new Map([['ann', server]]) }), of = (k: string) => all.find((w) => w.key === k)!;

describe('AFO Wrapped', () => {
  it('names the circuit, so a track visited in two seasons counts once', () => {
    expect([place(log[1]), place(log[2]), place(race(4, 9, 'French GP S1', []))]).toEqual(['Donington', 'Bahrain', 'Le Mans']);
  });
  it('counts only the year, not earlier seasons', () => {
    expect(of('ann')).toMatchObject({ races: 3, of: 3, everyRound: true, seasons: [4, 5], wins: 0, podiums: 3, points: 10, best: { pos: 2, count: 2, where: 'Bahrain', beat: 1 } });
    expect(of('dan')).toMatchObject({ races: 2, everyRound: false });
  });
  it('only claims to have finished ahead of drivers who finished', () => {
    expect(wrap([race(5, 1, 'Spa', [['Ann', 'A', 1], ['Bob', 'B', 'DNF'], ['Dan', 'B', 2]])]).find((w) => w.key === 'ann')!.best).toMatchObject({ beat: 1, scalp: 'Dan' });
  });
  it('picks a rival from another team and the team-mate from their own', () => {
    expect(of('ann').rival).toMatchObject({ name: 'Bob', met: 3, close: 3, ahead: 1 });
    expect(of('ann').mate).toMatchObject({ name: 'Cat', races: 3 });
  });
  it('gives a trait that fits: champions first, newcomers and returning drivers apart', () => {
    expect(all.map((w) => [w.name, w.trait.name])).toEqual([['Ann', 'The Old Guard'], ['Bob', 'The Old Guard'], ['Cat', 'The Champion'], ['Dan', 'The Fresh Face']]);
  });
  it('believes the Sheet over the race servers', () => {
    const extra = (to: number, w: string): Map<string, Server> => new Map([['ann', { ...server, charge: { from: 9, to, season: 5, track: 'Bahrain' }, close: { ms: 40, with: w, season: 5, track: 'Bahrain' } }]]);
    const ann = (m: Map<string, Server>) => wrap(log, { server: m }).find((w) => w.key === 'ann')!.server!;
    expect(ann(extra(2, 'Bob'))).toMatchObject({ charge: { to: 2 }, close: { with: 'Bob' } });
    expect(ann(extra(4, 'Cat'))).not.toHaveProperty('charge'); expect(ann(extra(4, 'Cat'))).not.toHaveProperty('close'); // the Sheet has Ann 2nd and Cat out
  });
  it('ranks laps, and leaves them out for drivers the servers have no laps for', () => {
    expect(of('ann').lapsRank).toBe(1); expect(of('bob')).toMatchObject({ server: null, lapsRank: null });
  });
});
