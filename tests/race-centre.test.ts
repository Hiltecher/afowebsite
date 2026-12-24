import { describe, expect, it } from 'vitest';
import { Feed, leanUntil, split } from '../src/lib/racecentre/feed';
import { gapText, lapTime, clock } from '../src/lib/racecentre/board';
import { simulate } from '../src/lib/racecentre/sim';

const GUID = '76561190000000001';
const driver = (id: number, name: string, pos: number, laps: number, spline: number, more = {}) => ({ CarInfo: { CarID: id, DriverName: name, DriverGUID: GUID, TeamName: 'T', RaceNumber: id, Tyres: 'S', CarModel: 'm' }, TotalNumLaps: laps, Position: pos, NormalisedSplinePos: spline, Ping: 60, Cars: { m: { BestLap: 75238e6, LastLap: 75236e6, CurrentLapSplits: { 0: { SplitIndex: 0, SplitTime: 31806e6, IsDriversBest: true, IsBest: false } } } }, ...more });
const full = (type: number, on: any[], off: any[] = [], more = {}) => JSON.stringify({ EventType: 200, Message: { SessionStartTime: 't' + type, BestLap: 74648e6, TrackInfo: { name: 'Indianapolis' }, ChatMessages: [{ Message: 'secret' }],
  SessionInfo: { ServerName: 'AFO - Round 7 @ Indianapolis', Track: 'aa_ims', TrackConfig: 'f1', Name: 'x', Type: type, Laps: 20, Time: 0, ElapsedMilliseconds: 1000, AmbientTemp: 26, RoadTemp: 61, ...more },
  ConnectedDrivers: { Drivers: Object.fromEntries(on.map((d, i) => [GUID + i, d])) }, DisconnectedDrivers: { Drivers: Object.fromEntries(off.map((d, i) => [GUID + 'x' + i, d])) } } });
const car = (id: number, spline: number, pos: number, more = {}) => JSON.stringify({ EventType: 53, Message: { CarID: id, Pos: { X: spline * 1000, Y: 0, Z: 0 }, Velocity: { X: 50, Y: 0, Z: 0 }, Gear: 5, NormalisedSplinePos: spline, RacePosition: pos, IsInPits: false, NumPits: 1, HasCompletedSession: false, ...more } });

describe('Race Centre feed', () => {
  it('keeps what the page needs, and never a Steam ID, chat or ping', () => {
    const f = new Feed();
    expect(f.take(full(3, [driver(1, 'Ann', 1, 4, 0.5)], [driver(1, 'Bob', 2, 3, 0)]), 0)).toBe('session');
    expect(f.session).toMatchObject({ round: 7, kind: 'race', track: 'Indianapolis', laps: 20, live: true, best: 74648, air: 26, road: 61 });
    expect(f.session!.cars.map((c) => [c.name, c.on, c.last, c.now])).toEqual([['Ann', true, 75236, [{ ms: 31806, best: 1 }]], ['Bob', false, 75236, [{ ms: 31806, best: 1 }]]]);
    f.take(car(1, 0.51, 1), 200);
    expect(JSON.stringify([f.session, f.cars()])).not.toMatch(/7656|secret|Ping/i);
  });
  // A driver's sectors, written like the server does: [seconds, 'best' | 'own' | '', cuts]. own: their best sectors, in seconds.
  type Mark = [number, string?, number?];
  const marks = (at: Record<number, Mark>) => Object.fromEntries(Object.entries(at).map(([i, [t, m, cuts]]) => [i, { SplitIndex: Number(i), SplitTime: t * 1e9, Cuts: cuts ?? 0, IsDriversBest: !!m, IsBest: m === 'best' }]));
  const lap = (now: Record<number, Mark>, own: Record<number, Mark> = {}, lapped: Record<number, Mark> = {}) => ({ Cars: { m: { BestLap: 75e9, LastLap: 75e9, CurrentLapSplits: marks(now), BestSplits: marks(own), BestLapSplits: marks(lapped) } } });
  // The same drivers through both feeds: the live socket and the official page.
  const both = (on: any[], off: any[] = []) => {
    const a = new Feed(), b = new Feed(); a.take(full(1, on, off), 0);
    b.board({ ServerName: 'x', Track: 't', Type: 1, ElapsedMilliseconds: 0, ConnectedDrivers: on, DisconnectedDrivers: off }, 0);
    expect(b.session!.lite).toBe(true); expect(b.session!.cars).toEqual(a.session!.cars); expect(b.session!.secs).toBe(a.session!.secs);
    return { secs: a.session!.secs, best: Object.fromEntries(a.session!.cars.map((c) => [c.name, c.now.map((x) => (x.ms ? x.best : null))])), feed: b };
  };
  it('colours the sectors on both feeds, and keeps the last lap up until a new one starts', () => {
    const r = both([driver(1, 'Ann', 1, 4, 0.1, lap({ 0: [31, 'best'], 1: [22, 'own'], 2: [20] })), driver(2, 'Bob', 2, 4, 0.5, lap({ 0: [32] })), driver(3, 'Cat', 3, 0, 0, lap({}))]);
    expect(r.best).toEqual({ Ann: [2, 1, 0], Bob: [0], Cat: [] });
  });
  it('shows a sector in purple for one driver only', () => {
    // Bob beat Ann, Cat (who has left) had beaten both in sector two, and Dan went quicker than Bob a lap ago.
    const on = [driver(1, 'Ann', 1, 4, 0.1, lap({ 0: [31, 'best'], 1: [22, 'best'] })), driver(2, 'Bob', 2, 4, 0.5, lap({ 0: [30.5, 'best'], 1: [21, 'best'], 2: [20, 'best'] })), driver(4, 'Dan', 3, 4, 0.5, lap({ 0: [33] }, { 2: [19.9, 'best'] }))];
    expect(both(on, [driver(3, 'Cat', 0, 4, 0, lap({ 1: [20.9, 'best'] }))]).best).toEqual({ Ann: [1, 1], Bob: [2, 1, 1], Dan: [0], Cat: [null, 2] });
  });
  it('does not call a sector with a cut an improvement, or let one take the purple', () => {
    const r = both([driver(1, 'Ann', 1, 4, 0.1, lap({ 0: [28, '', 2] }, { 0: [28, 'best', 2] })), driver(2, 'Bob', 2, 4, 0.5, lap({ 0: [31, 'best'] }))]);
    expect(r.best).toEqual({ Ann: [0], Bob: [2] });
  });
  it('copes with missing sectors, and tracks with two or four', () => {
    expect(both([driver(1, 'Ann', 1, 4, 0.1, lap({ 1: [22, 'own'] })), driver(2, 'Bob', 2, 4, 0.1, { Cars: { m: { CurrentLapSplits: null } } }), driver(3, 'Cat', 3, 4, 0.1, { Cars: null })])).toMatchObject({ secs: undefined, best: { Ann: [null, 1], Bob: [], Cat: [] } });
    const two = { 0: [31], 1: [22] } as Record<number, Mark>, five = { ...two, 2: [20], 3: [10], 4: [5] } as Record<number, Mark>;
    expect(both([driver(1, 'Ann', 1, 4, 0.1, lap({}, {}, two))]).secs).toBe(2); expect(both([driver(1, 'Ann', 1, 4, 0.1, lap(five, {}, five))])).toMatchObject({ secs: 4, best: { Ann: [0, 0, 0, 0] } });
  });
  it('keeps the sectors between full pages of the official feed', () => {
    const { feed } = both([driver(1, 'Ann', 1, 4, 0.1, lap({ 0: [31, 'best'] }))]);
    feed.basic({ ConnectedDrivers: [{ DriverName: 'Ann', Position: 1, NumLaps: 4 }] }, 2000); expect(feed.session!.cars[0].now).toEqual([{ ms: 31000, best: 2 }]);
  });
  it('ignores chat, rubbish and cars it does not know', () => {
    const f = new Feed();
    expect([f.take('{"EventType":57,"Message":{}}', 0), f.take('nope', 0), f.take('{"EventType":53,', 0), f.take(car(9, 0.1, 1), 0)]).toEqual([null, null, null, null]);
  });
  // Ann laps in 100 s, two seconds ahead of Bob. The grid starts behind the line, and Cat is a lap down.
  const race = (joinAt: number, until: number) => {
    const f = new Feed(), at = { 1: (t: number) => t / 100 - 0.02, 2: (t: number) => (t - 2) / 100 - 0.02, 3: (t: number) => t / 100 - 1.3 } as Record<number, (t: number) => number>;
    const server = (p: number) => Math.max(0, Math.floor(p)), s = (p: number) => ((p % 1) + 1) % 1;
    for (let t = joinAt; t <= until; t += 0.25) {
      if (Math.round((t - joinAt) * 4) % 20 === 0) f.take(full(3, [driver(1, 'Ann', 1, server(at[1](t)), s(at[1](t))), driver(2, 'Bob', 2, server(at[2](t)), s(at[2](t))), driver(3, 'Cat', 3, server(at[3](t)), s(at[3](t)))]), t * 1000);
      for (const id of [1, 2, 3]) f.take(car(id, s(at[id](t)), id), t * 1000);
    }
    return f.cars().map((d) => [d[7], d[8]]);
  };
  it('times the gaps from the cars themselves, and counts laps down', () => {
    const [ann, bob, cat] = race(150, 290);
    expect(ann).toEqual([null, null]); expect(bob[0]).toBeGreaterThan(1950); expect(bob[0]).toBeLessThan(2050); expect(bob[1]).toBe(bob[0]); expect(cat[1]).toBe(-1);
  });
  it('puts right a car it first saw on the line', () => {
    for (const join of [201.75, 202, 202.25, 203.75, 204, 204.25]) { const [, bob] = race(join, join + 60); expect(Math.abs(bob[0]! - 2000)).toBeLessThan(60); }
  });
  it('keeps the finished race when the server moves on, and clears the cars', () => {
    const f = new Feed(); f.take(full(3, [driver(1, 'Ann', 1, 20, 0.1)]), 0); f.take(car(1, 0.2, 1), 100); f.take(full(1, [driver(1, 'Ann', 1, 0, 0.1)]), 5000);
    expect(f.last).toMatchObject({ kind: 'race', live: false }); expect(f.last!.cars[0].laps).toBe(20); expect(f.cars()).toEqual([]);
  });
  it('draws the track from cars on the road, not in the pits', () => {
    const f = new Feed(); f.take(full(1, [driver(1, 'Ann', 1, 0, 0)]), 0);
    for (let i = 0; i < 200; i++) f.take(car(1, (i + 0.5) / 200, 1, { IsInPits: i < 150 }), i * 100);
    expect(f.outline()).toBeNull();
    for (let i = 0; i < 200; i++) f.take(car(1, (i + 0.5) / 200, 1), 30_000 + i * 100);
    expect(f.outline()).toHaveLength(200);
  });
  it('has the Indianapolis outline before anyone has driven it', () => {
    const f = new Feed(); f.take(full(1, [], [driver(1, 'Ann', 1, 9, 0)], { TrackConfig: 'afo_f1' }), 0);
    expect(f.session!.live).toBe(false); expect(f.session!.cars).toHaveLength(1); expect(f.outline()!.length).toBeGreaterThan(60);
  });
  it('runs the demo through the same code', () => {
    const f = new Feed(); simulate(f, Array.from({ length: 12 }, (_, i) => ({ name: `D${i}`, team: 'T', number: String(i + 1) })), true);
    const cars = f.cars(); expect(cars).toHaveLength(10); expect(cars.slice(1).every((c) => c[7] !== null && c[7] >= 0)).toBe(true); expect(f.outline()!.length).toBeGreaterThan(150);
    const seen = f.session!.cars.flatMap((c) => c.now.map((x, i) => `${i}${x.best}`)); // every colour turns up, and purple once a sector at most
    for (const k of ['0', '1', '2']) { expect(seen.some((x) => x[1] === k)).toBe(true); expect(seen.filter((x) => x === `${k}2`).length).toBeLessThan(2); }
  });
  it('saves the free allowance for the races', () => {
    const q = Date.UTC(2027, 0, 9, 19), h = 3_600_000, heavy = 1_100_000, races = [q];
    expect(leanUntil(q - 5 * h, 900_000, races)).toBeNull(); // under half: carry on
    expect(leanUntil(q - 5 * h, heavy, races)).toBe(q - 600_000);
    expect(leanUntil(q - 300_000, heavy, races)).toBeNull(); expect(leanUntil(q + h, 1_900_000, races)).toBeNull(); // never once it's race time
    expect(leanUntil(q - 48 * h, heavy, races)).toBeNull(); expect(leanUntil(q - 48 * h, 1_850_000, races)).toBe(Date.UTC(2027, 0, 8)); // other days: only near the limit
  });
  it('writes times the way timing screens do', () => {
    expect([lapTime(75236), lapTime(31806), lapTime(null), gapText(412), gapText(12345), gapText(-1), gapText(-3), gapText(null), clock(5_393_000)]).toEqual(['1:15.236', '31.806', '', '+0.412', '+12.3', '1 lap', '3 laps', '', '1:29:53']);
  });
  describe('official feed', () => {
    const page = (type: number, on: any[], more = {}) => ({ ServerName: 'AFO - Round 7 @ Indianapolis', Track: 'aa_ims', TrackConfig: 'f1', Name: 'x', Type: type, Laps: 20, Time: 0, ElapsedMilliseconds: 60_000, AmbientTemp: 26, RoadTemp: 61, CurrentSessionIndex: 0, ConnectedDrivers: on, DisconnectedDrivers: null, ...more });
    const short = (...d: [string, number, number, string, object?][]) => ({ ConnectedDrivers: d.map(([DriverName, Position, NumLaps, Split, more]) => ({ DriverName, DriverGUID: GUID, TeamName: 'T', RaceNumber: Position, Tyres: 'M', Position, IsInPits: false, NumPits: 0, Split, NumLaps, BestLap: (75000 + Position) * 1e6, LastLap: 76000e6, ...more })) });
    const begin = (type = 3) => { const f = new Feed((r) => (r === 7 ? 'Indianapolis' : undefined)); f.board(page(type, [driver(1, 'Ann', 1, 4, 0.5), driver(2, 'Bob', 2, 4, 0.4), driver(3, 'Cat', 3, 3, 0.4)]), 1_000_000); return f; };
    it('reads gaps however the server writes them', () => {
      expect(['0s', '2.345s', '1m2.3s', '850ms', '00:02.345', '01:02.345', '1 lap', '3 laps', '', 'x'].map(split)).toEqual([0, 2345, 62300, 850, 2345, 62345, -1, -3, null, null]);
    });
    it('builds the order, adds the gaps up, and lets no Steam ID through', () => {
      const f = begin(); expect(f.session).toMatchObject({ round: 7, track: 'Indianapolis', kind: 'race', lite: true, live: true });
      expect(f.basic(short(['Bob', 1, 6, '0s'], ['Ann', 2, 6, '1.5s'], ['Cat', 3, 5, '1 lap']), 1_002_000)).toBe(false);
      expect(f.session!.cars.map((c) => [c.name, c.gap])).toEqual([['Bob', [null, null]], ['Ann', [1500, 1500]], ['Cat', [-1, -1]]]);
      expect(f.session).toMatchObject({ best: 75001, elapsed: 62_000 }); expect(JSON.stringify(f.session)).not.toMatch(/7656|Ping/i);
    });
    it('asks for the full page when somebody comes, goes, or the session starts again', () => {
      const f = begin(), all = [['Ann', 1, 6, '0s'], ['Bob', 2, 6, '1s'], ['Cat', 3, 6, '1s']] as [string, number, number, string][];
      expect(f.basic(short(...all), 0)).toBe(false); expect(f.basic(short(all[0], all[1]), 0)).toBe(true); expect(f.session!.cars.find((c) => c.name === 'Cat')!.on).toBe(false);
      expect(f.basic(short(all[0], all[1], ['Dan', 3, 0, '']), 0)).toBe(true); expect(f.basic(short(['Ann', 1, 0, ''], ['Bob', 2, 0, '']), 0)).toBe(true);
      expect(f.basic({ ConnectedDrivers: null }, 0)).toBe(true); expect(f.session!.live).toBe(false);
    });
    it('marks the finish, keeps the race afterwards, and holds the clock steady', () => {
      const f = begin(); f.board(page(3, [driver(1, 'Ann', 1, 5, 0.5)]), 1_020_000); expect(f.session!.elapsed).toBe(80_000); // the server still said 60 s
      f.basic(short(['Ann', 1, 20, '0s'], ['Bob', 2, 19, '1 lap']), 1_030_000); expect(f.session!.cars.map((c) => c.done)).toEqual([true, false]);
      f.board(page(1, []), 1_040_000); expect(f.last).toMatchObject({ kind: 'race', live: false }); expect(f.last!.cars[0].laps).toBe(20);
    });
    it('carries on from the live socket without losing the race', () => {
      const f = new Feed(); f.take(full(3, [driver(1, 'Ann', 1, 5, 0.5), driver(2, 'Bob', 2, 5, 0.4)]), 0); f.take(car(1, 0.51, 1), 100);
      expect(f.basic(short(['Ann', 1, 5, '0s']), 1000)).toBe(true); f.board(page(3, [driver(1, 'Ann', 1, 5, 0.6), driver(2, 'Bob', 2, 5, 0.5)]), 2000);
      expect(f.session).toMatchObject({ lite: true, kind: 'race' }); expect(f.last).toBeNull();
      f.take(full(3, [driver(1, 'Ann', 1, 6, 0.1), driver(2, 'Bob', 2, 6, 0)]), 3000); expect(f.session!.lite).toBeUndefined(); expect(f.last).toBeNull();
    });
    it('needs the full page first', () => { expect(new Feed().basic(short(['Ann', 1, 0, '']), 0)).toBe(true); });
  });
});
