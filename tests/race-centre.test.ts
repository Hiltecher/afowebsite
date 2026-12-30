import { describe, expect, it } from 'vitest';
import { Feed, leanUntil, split, type Car, type Session } from '../src/lib/racecentre/feed';
import { byText, cut107, gapText, lapTime, clock, order, places } from '../src/lib/racecentre/board';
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

  describe('up or down on the own best lap', () => {
    // One driver, heard ten times a second, with a picture every three seconds. prog says how far he has driven, in laps.
    type Say = { best?: number; last?: number; pit?: boolean; type?: number; name?: string; id?: number; silent?: [number, number] };
    const drive = (f: Feed, prog: (t: number) => number, from: number, to: number, say: (t: number) => Say = () => ({})) => {
      const out: (number | undefined)[] = [];
      for (let i = Math.round(from * 10); i <= to * 10; i++) {
        const t = i / 10, x = say(t), p = prog(t), s = ((p % 1) + 1) % 1, id = x.id ?? 1;
        if (x.silent && t > x.silent[0] && t < x.silent[1]) { out.push(undefined); continue; }
        if (i % 30 === 0) f.take(full(x.type ?? 2, [driver(id, x.name ?? 'Ann', 1, Math.floor(p), s, { IsInPits: !!x.pit, DeltaToSelf: 811, DeltaToBest: 834, Cars: { m: { BestLap: (x.best ?? 0) * 1e9, LastLap: (x.last ?? 0) * 1e9 } } })]), t * 1000);
        f.take(car(id, s, 1, { IsInPits: !!x.pit }), t * 1000); out.push(f.cars()[0]?.[9]);
      }
      return (t: number) => out[Math.round((t - from) * 10)];
    };
    // Out of the pits at 0, over the line at 20 s. Then a lap of 80 s, and one that goes a second quicker at a steady rate.
    const prog = (t: number) => (t < 20 ? 0.8 + t / 100 : t < 100 ? 1 + (t - 20) / 80 : 2 + (t - 100) / 79), say = (t: number): Say => ({ pit: t < 5, ...(t >= 101 && { best: 80, last: 80 }) });
    it('times it from the car, against the lap the server calls his best', () => {
      const at = drive(new Feed(), prog, 0, 170, say);
      expect([at(3), at(15), at(60), at(99)]).toEqual([undefined, undefined, undefined, undefined]); // in the pits, on the out lap, and with no best lap yet
      expect(at(100.5)).toBeUndefined(); expect(at(139.5)).toBeGreaterThan(-560); expect(at(139.5)).toBeLessThan(-440); expect(at(169)).toBeLessThan(-800); expect(byText(at(139.5)!)).toBe('−0.5');
    });
    it('is a plus when he is slower, and stops when the lap is thrown away', () => {
      const slow = (t: number) => (t < 100 ? prog(t) : 2 + (t - 100) / 84), at = drive(new Feed(), slow, 0, 150, say); expect(at(142)).toBeGreaterThan(1900); expect(at(142)).toBeLessThan(2100);
      const crawl = (t: number) => (t < 100 ? prog(t) : 2 + (t - 100) / 160), off = drive(new Feed(), crawl, 0, 150, say); expect(off(115)).toBeGreaterThan(5000); expect(off(140)).toBeUndefined();
    });
    it('says nothing against a best lap it did not see', () => {
      expect(drive(new Feed(), prog, 60, 170, say)(140)).toBeUndefined(); // began listening halfway round it
      expect(drive(new Feed(), prog, 0, 170, (t) => ({ ...say(t), best: 78.2, last: 80 }))(140)).toBeUndefined(); // his best is an older lap
      expect(drive(new Feed(), prog, 0, 170, (t) => ({ ...say(t), best: 79.9, last: 80 }))(140)).toBeUndefined(); // even one that was nearly the same
      expect(drive(new Feed(), prog, 0, 170, (t) => ({ ...say(t), ...(t >= 101 && { best: 81, last: 81 }) }))(140)).toBeUndefined(); // our watch and the server's differ
      expect(drive(new Feed(), prog, 0, 170, (t) => ({ ...say(t), silent: [50, 53] }))(140)).toBeUndefined(); // part of it was missed
    });
    it('says nothing in the pits, after a gap, in a race, or in the next session', () => {
      const f = new Feed(), at = drive(f, prog, 0, 170, (t) => ({ ...say(t), pit: t < 5 || t > 130 })); expect(at(129)).toBeDefined(); expect(at(131)).toBeUndefined();
      expect(drive(new Feed(), prog, 0, 170, (t) => ({ ...say(t), pit: t < 5 || (t > 130 && t < 140) }))(150)).toBeUndefined(); // the rest of a lap that went through the pits
      expect(drive(new Feed(), prog, 0, 170, (t) => ({ ...say(t), silent: [120, 123] }))(140)).toBeUndefined();
      expect(drive(new Feed(), prog, 0, 170, (t) => ({ ...say(t), type: 3 }))(140)).toBeUndefined();
      const g = new Feed(); drive(g, prog, 0, 140, say); expect(g.cars()[0][9]).toBeDefined(); expect(drive(g, prog, 140.1, 200, (t) => ({ ...say(t), type: 1 }))(195)).toBeUndefined();
      expect(drive(new Feed(), prog, 0, 185, (t) => ({ ...say(t), ...(t > 179.5 && { best: 79, last: 79 }) }))(179.5)).toBeUndefined(); // over the line, and the server hasn't counted the lap yet
    });
    it('keeps his best lap when he leaves and comes back in another car slot', () => {
      const two = (t: number) => (t < 180 ? prog(t) : t < 200 ? 2.8 + (t - 180) / 100 : 3 + (t - 200) / 80), f = new Feed(), who = (t: number): Say => ({ ...say(t), best: t < 101 ? 0 : 80, last: t < 101 ? 0 : 80, id: t < 180 ? 1 : 5, pit: t < 5 || (t >= 180 && t < 190) });
      const at = drive(f, two, 0, 250, who); expect(at(195)).toBeUndefined(); expect(Math.abs(at(240)!)).toBeLessThan(60);
      // Somebody else in his old slot isn't measured against his lap.
      const h = new Feed(); drive(h, prog, 0, 140, say); expect(drive(h, prog, 140.1, 170, (t) => ({ ...say(t), name: 'Bob' }))(168)).toBeUndefined();
    });
  });

  describe('starting order and stops', () => {
    type Who = { n: string; s: number; laps?: number; pit?: boolean; stops?: number; tyre?: string; done?: boolean };
    const D = (w: Who, i: number) => ({ ...driver(i + 1, w.n, i + 1, w.laps ?? 0, w.s, { IsInPits: !!w.pit, NumPits: w.stops ?? 0, HasCompletedSession: !!w.done }), CarInfo: { CarID: i + 1, DriverName: w.n, CarModel: 'm', Tyres: w.tyre ?? 'S' } });
    const pic = (f: Feed, t: number, on: Who[], off: Who[] = [], start = 0) => f.take(full(3, on.map(D), off.map(D), { ElapsedMilliseconds: t - start }), t);
    const see = (f: Feed, k: 'grid' | 'made' | 'age') => Object.fromEntries(f.session!.cars.map((c) => [c.name, c[k]]));
    const GRID: Who[] = [{ n: 'Ann', s: 0.996 }, { n: 'Bob', s: 0.998 }, { n: 'Cat', s: 0.994 }, { n: 'Dan', s: 0.001 }]; // Dan's slot is over the line
    const at = (laps: number, s = 0.5, more: Partial<Record<string, Partial<Who>>> = {}): Who[] => GRID.map((g) => ({ ...g, laps, s, ...more[g.n] }));
    const begin = (f = new Feed(), start = 0) => { pic(f, start + 1000, GRID, [], start); pic(f, start + 4000, GRID, [], start); pic(f, start + 7000, at(0, 0.1), [], start); return f; };
    const ORDER = { Dan: 1, Bob: 2, Ann: 3, Cat: 4 };
    /** From the socket: Ann in the pits from a to b, standing still from c for d ms. */
    const visit = (f: Feed, a: number, b: number, c = 0, d = 0) => { for (let t = a; t <= b; t += 250) f.take(car(1, 0.99, 1, { IsInPits: true, Velocity: { X: t >= c && t < c + d ? 0 : 20 } }), t); };

    it('reads the starting order off the grid, whatever order the server gives', () => {
      const f = begin(); expect(see(f, 'grid')).toEqual(ORDER); pic(f, 200_000, at(2)); expect(see(f, 'grid')).toEqual(ORDER); expect(see(f, 'made')).toEqual({ Ann: 0, Bob: 0, Cat: 0, Dan: 0 }); expect(see(f, 'age')).toEqual({ Ann: 2, Bob: 2, Cat: 2, Dan: 2 });
    });
    it('needs to see the cars standing still, twice', () => {
      const none = { Ann: undefined, Bob: undefined, Cat: undefined, Dan: undefined };
      const once = new Feed(); pic(once, 1000, GRID); pic(once, 4000, at(0, 0.1)); expect(see(once, 'grid')).toEqual(none);
      const soon = new Feed(); pic(soon, 1000, GRID); pic(soon, 1500, GRID); pic(soon, 4000, at(0, 0.1)); expect(see(soon, 'grid')).toEqual(none);
      const mid = new Feed(); pic(mid, 600_000, at(7)); pic(mid, 603_000, at(7)); expect(see(mid, 'grid')).toEqual(none); // the page opened on lap 8, and they happen not to move
      const load = new Feed(), late = [...GRID.slice(0, 3), { n: 'Dan', s: 0 }]; pic(load, 1000, late); pic(load, 4000, late); expect(see(load, 'grid')).toEqual(none); // Dan is still loading
      pic(load, 7000, GRID); pic(load, 10_000, GRID); expect(see(load, 'grid')).toEqual(ORDER);
    });
    it('leaves out a pit lane start, a late arrival, and two cars side by side', () => {
      const f = new Feed(), g = GRID.map((w) => (w.n === 'Bob' ? { ...w, pit: true, s: 0.97 } : w)); pic(f, 1000, g); pic(f, 4000, g); pic(f, 7000, at(0, 0.2)); pic(f, 100_000, [...at(1), { n: 'Eve', s: 0.2, laps: 0 }]);
      expect(see(f, 'grid')).toEqual({ Dan: 1, Bob: undefined, Ann: 2, Cat: 3, Eve: undefined }); expect(see(f, 'made').Bob).toBe(0); // leaving the pits at the start isn't a stop
      const p = new Feed(), box = GRID.map((w) => (w.n === 'Ann' ? { ...w, pit: true } : w)); pic(p, 1000, box); pic(p, 4000, box); visit(p, 4250, 40_000, 0, 30_000); pic(p, 41_000, at(0, 0.2, { Ann: { stops: 1 } })); expect(see(p, 'made').Ann).toBe(0); // nor is waiting there for the lights
      const h = new Feed(), two = GRID.map((w) => (w.n === 'Ann' ? { ...w, s: 0.99802 } : w)); pic(h, 1000, two); pic(h, 4000, two); expect(see(h, 'grid')).toEqual({ Dan: 1, Ann: undefined, Bob: undefined, Cat: 4 });
    });
    it('starts afresh for a second race under the same name, even a reversed one', () => {
      const f = begin(); pic(f, 1_500_000, at(20)); const back: Who[] = [{ n: 'Ann', s: 0.998 }, { n: 'Bob', s: 0.996 }, { n: 'Cat', s: 0.999 }, { n: 'Dan', s: 0.994 }];
      pic(f, 1_600_000, back, [], 1_600_000); expect(see(f, 'grid').Dan).toBeUndefined(); pic(f, 1_603_000, back, [], 1_600_000); expect(see(f, 'grid')).toEqual({ Cat: 1, Ann: 2, Bob: 3, Dan: 4 });
      // If the changeover was missed altogether, the later start gives it away.
      const g = begin(); pic(g, 300_000, at(3)); pic(g, 2_000_000, at(4), [], 1_600_000); expect(see(g, 'grid').Dan).toBeUndefined();
    });
    it('remembers across a restart of the hub, and only for the same race', () => {
      const f = begin(); pic(f, 99_000, at(1)); visit(f, 100_000, 120_000, 105_000, 5000); pic(f, 122_000, at(2, 0.1, { Ann: { stops: 1 } })); const note = JSON.parse(JSON.stringify(f.memory.note));
      const g = new Feed(); g.memory.note = structuredClone(note); pic(g, 400_000, at(5, 0.5, { Ann: { stops: 1 }, Cat: { stops: 1 } })); // Cat went in while nobody was listening
      expect(see(g, 'grid')).toEqual(ORDER); expect(see(g, 'made')).toEqual({ Ann: 1, Bob: 0, Cat: undefined, Dan: 0 }); expect(see(g, 'age')).toEqual({ Ann: 3, Bob: 5, Cat: undefined, Dan: 5 });
      const h = new Feed(); h.memory.note = structuredClone(note); pic(h, 900_000_000, at(5), [], 899_600_000); expect(see(h, 'grid').Dan).toBeUndefined(); // another day
      const early = begin(), i = new Feed(); i.memory.note = structuredClone(early.memory.note); pic(i, 30_000, at(0, 0.4)); pic(i, 33_000, at(0, 0.45)); expect(see(i, 'grid')).toEqual(ORDER); // a restart on lap one
    });
    it('counts a stop only when the car stands still in the pits', () => {
      const f = begin(); pic(f, 100_000, at(1)); visit(f, 101_000, 125_000, 110_000, 3000); pic(f, 118_000, at(1, 0.99, { Ann: { pit: true } })); expect(see(f, 'age').Ann).toBeUndefined();
      pic(f, 126_000, at(2, 0.05, { Ann: { stops: 1 } })); expect([see(f, 'made').Ann, see(f, 'age').Ann]).toEqual([1, 0]); pic(f, 300_000, at(4, 0.05, { Ann: { stops: 1 } })); expect([see(f, 'made').Ann, see(f, 'age').Ann]).toEqual([1, 2]);
      const g = begin(); pic(g, 100_000, at(1)); visit(g, 101_000, 125_000); pic(g, 126_000, at(2, 0.05, { Ann: { stops: 1 } })); expect([see(g, 'made').Ann, see(g, 'age').Ann]).toEqual([0, 2]); // straight through
      const h = begin(); pic(h, 100_000, at(1)); visit(h, 101_000, 125_000, 110_000, 1000); pic(h, 126_000, at(2)); expect(see(h, 'made').Ann).toBe(0); // a moment's hold-up
    });
    it('does not guess when it came in late', () => {
      const f = new Feed(); pic(f, 600_000, at(7, 0.5, { Bob: { stops: 2 }, Cat: { pit: true } })); expect(see(f, 'made')).toEqual({ Ann: 0, Bob: undefined, Cat: undefined, Dan: 0 });
      pic(f, 603_000, at(7, 0.55, { Bob: { stops: 2 }, Cat: { stops: 1 } })); expect(see(f, 'age')).toEqual({ Ann: 7, Bob: undefined, Cat: undefined, Dan: 7 });
      visit(f, 604_000, 620_000, 606_000, 5000); pic(f, 622_000, at(8, 0.1, { Ann: { stops: 1 }, Bob: { stops: 2 } })); expect(see(f, 'made').Ann).toBe(1);
    });
    it('forgets the tyres of a driver who leaves and comes back, not his start', () => {
      const f = begin(); pic(f, 300_000, at(3)); pic(f, 310_000, at(3).slice(1), at(3).slice(0, 1)); pic(f, 340_000, at(4, 0.5, { Ann: { laps: 3 } }));
      expect(f.session!.cars.find((c) => c.name === 'Ann')).toMatchObject({ grid: 3, on: true }); expect([see(f, 'made').Ann, see(f, 'age').Ann]).toEqual([undefined, undefined]);
    });
    it('takes no notice of the pits after the flag', () => {
      const f = begin(), end = { Ann: { done: true, stops: 0 } }; pic(f, 1_500_000, at(20, 0.01, end)); f.take(car(1, 0.02, 1, { HasCompletedSession: true }), 1_500_100);
      for (let t = 1_501_000; t < 1_510_000; t += 250) f.take(car(1, 0.9, 1, { IsInPits: true, HasCompletedSession: true, Velocity: { X: 0 } }), t); pic(f, 1_512_000, at(20, 0.9, { Ann: { done: true, stops: 1 } })); expect(see(f, 'made').Ann).toBe(0);
      pic(f, 1_514_000, at(20, 0.05, { Ann: { done: true, stops: 1 } })); expect(see(f, 'made').Ann).toBe(0);
      const g = begin(); pic(g, 1_400_000, at(19)); pic(g, 1_404_000, at(19, 0.99, { Ann: { pit: true } })); visit(g, 1_404_250, 1_407_750, 1_404_250, 3000); pic(g, 1_408_000, at(20, 0.01, { Ann: { done: true } })); expect(see(g, 'made').Ann).toBe(0); // took the flag in the pit lane
    });
    it('sorts out a gap at the next picture, even if a car is heard first', () => {
      const f = begin(); pic(f, 100_000, at(1)); f.take(car(4, 0.5, 4), 160_000); pic(f, 161_000, at(2, 0.5, { Bob: { stops: 1 } })); expect([see(f, 'made').Ann, see(f, 'made').Bob]).toEqual([0, undefined]);
    });
    it('shows places only once a lap is done, and only for drivers still in it', () => {
      const f = begin(), c = (n: string) => f.session!.cars.find((x) => x.name === n) as Car; expect(places(f.session!, c('Dan'), 4)).toBeNull();
      pic(f, 200_000, at(2, 0.5, { Cat: { laps: 1 } }).slice(0, 3), at(1).slice(3)); // Cat a lap down, Dan out
      expect([places(f.session!, c('Ann'), 1), places(f.session!, c('Bob'), 2), places(f.session!, c('Cat'), 3), places(f.session!, c('Dan'), 4)]).toEqual([2, 0, 1, null]);
      pic(f, 1_500_000, at(20, 0.1, { Ann: { done: true }, Bob: { done: true } })); f.take(full(1, [driver(1, 'Ann', 1, 0, 0.1)]), 1_600_000); // the race is over: finishers keep theirs
      const l = f.last!; expect(['Ann', 'Cat'].map((n) => places(l, l.cars.find((x) => x.name === n)!, 1))).toEqual([2, null]);
    });
    it('works from the official feed too, where only a change of tyre proves a stop', () => {
      const f = new Feed(), page = (t: number, on: Who[]) => f.board({ ServerName: 'AFO - Round 7', Track: 't', Type: 3, Laps: 20, ElapsedMilliseconds: t, ConnectedDrivers: on.map(D) }, t);
      const quick = (t: number, on: Who[]) => f.basic({ ConnectedDrivers: on.map((w, i) => ({ DriverName: w.n, Position: i + 1, NumLaps: w.laps ?? 0, IsInPits: !!w.pit, NumPits: w.stops ?? 0, Tyres: w.tyre ?? 'S' })) }, t);
      page(2000, GRID); for (let t = 4000; t < 32_000; t += 2000) quick(t, GRID); expect(see(f, 'grid').Dan).toBeUndefined(); page(32_000, GRID); expect(see(f, 'grid')).toEqual(ORDER);
      for (let t = 34_000; t < 100_000; t += 2000) quick(t, at(1)); for (let t = 100_000; t < 120_000; t += 2000) quick(t, at(1, 0, { Ann: { pit: true }, Bob: { pit: true } }));
      quick(120_000, at(2, 0, { Ann: { stops: 1, tyre: 'H' }, Bob: { stops: 1 } })); expect(see(f, 'made')).toEqual({ Ann: 1, Bob: undefined, Cat: 0, Dan: 0 }); expect(see(f, 'age')).toEqual({ Ann: 0, Bob: undefined, Cat: 2, Dan: 2 }); expect(see(f, 'grid')).toEqual(ORDER);
      quick(122_000, at(0)); expect(see(f, 'grid').Dan).toBeUndefined(); // the next race
    });
    it('has a new top speed only with a new best lap', () => {
      const T = (kmh: number) => ({ ...driver(1, 'Ann', 1, 4, 0.5), Cars: { m: { BestLap: 75e9, LastLap: 76e9, TopSpeedBestLap: kmh, TopSpeedThisLap: 310 } } }), f = new Feed(), top = () => f.session!.cars[0].top;
      f.board({ ServerName: 'x', Track: 't', Type: 1, ConnectedDrivers: [T(293.6)] }, 0); expect(top()).toBe(294);
      f.basic({ ConnectedDrivers: [{ DriverName: 'Ann', Position: 1, NumLaps: 5, BestLap: 75e9 }] }, 2000); expect(top()).toBe(294); f.basic({ ConnectedDrivers: [{ DriverName: 'Ann', Position: 1, NumLaps: 6, BestLap: 74e9 }] }, 4000); expect(top()).toBeUndefined();
      f.board({ ServerName: 'x', Track: 't', Type: 1, ConnectedDrivers: [T(0)] }, 6000); expect(top()).toBeUndefined();
    });
    it('sends no names or Steam IDs beyond the running order, and little extra', () => {
      const f = begin(); pic(f, 200_000, at(2)); const { cars } = f.session!, bare = cars.map(({ grid, made, age, top, ...c }) => c);
      expect(JSON.stringify([f.session, f.memory.note])).not.toMatch(/7656|secret|Ping/i); expect((JSON.stringify(cars).length - JSON.stringify(bare).length) / cars.length).toBeLessThan(45);
    });
  });
  describe('the 107% rule', () => {
    // [name, best lap in ms, still on the server]. The order they are given in is the server's.
    const timed = (kind: Session['kind'], ...cars: [string, number | null, boolean?][]) => ({ kind, live: cars.some((c) => c[2] !== false), cars: cars.map(([name, best, on = true], i) => ({ name, best, on, pos: on ? i + 1 : 0 })) }) as unknown as Session;
    const sides = (s: Session) => { const cut = cut107(s), names = order(s).map((c) => c.name); return cut && [names.slice(0, cut.inside).join(' '), names.slice(cut.inside).join(' ')]; };
    it('is the fastest lap times 1.07, and a lap right on it is in', () => {
      expect(cut107(timed('qualifying', ['Ann', 80_000], ['Bob', 85_600], ['Cat', 85_601]))).toEqual({ ms: 85_600, inside: 2 });
      expect(cut107(timed('practice', ['Ann', 75_001], ['Bob', 80_251], ['Cat', 80_252]))).toEqual({ ms: 80_251, inside: 2 }); // 80251.07
      for (let ms = 60_000; ms < 160_000; ms += 100) expect(cut107(timed('practice', ['Ann', ms]))!.ms).toBe((ms / 100) * 107);
    });
    it('puts the slow and those with no time below the line, wherever the server has them', () => {
      expect(sides(timed('qualifying', ['Eve', null], ['Dan', 88_000], ['Bob', 81_000], ['Ann', 80_000]))).toEqual(['Ann Bob', 'Dan Eve']);
      expect(sides(timed('practice', ['Eve', null], ['Bob', 81_000], ['Ann', 80_000, false], ['Dan', 88_000, false]))).toEqual(['Ann Bob', 'Dan Eve']); // whoever left still counts
      expect(sides(timed('practice', ['Ann', 80_000], ['Bob', 81_000]))).toEqual(['Ann Bob', '']);
    });
    it('moves with the fastest lap', () => {
      expect(sides(timed('qualifying', ['Bob', 85_000], ['Ann', null]))).toEqual(['Bob', 'Ann']); expect(sides(timed('qualifying', ['Bob', 85_000], ['Ann', 79_000]))).toEqual(['Ann', 'Bob']);
    });
    it('stays on a finished qualifying, and is never there without a time or in a race', () => {
      const f = new Feed(); f.take(full(2, [driver(1, 'Ann', 1, 4, 0.5), driver(2, 'Bob', 2, 4, 0.5, { Cars: { m: { BestLap: 90e9 } } })]), 0); f.take(full(3, [driver(1, 'Ann', 1, 4, 0.5)]), 1000);
      expect(sides(f.last!)).toEqual(['Ann', 'Bob']); expect(cut107(f.session!)).toBeNull();
      expect(cut107(timed('practice', ['Ann', null]))).toBeNull(); expect(cut107(timed('qualifying'))).toBeNull(); expect(cut107(timed('other', ['Ann', 80_000]))).toBeNull();
      expect(cut107({ ...timed('race', ['Ann', 80_000], ['Bob', 90_000]), live: false })).toBeNull();
    });
    it('has drivers on both sides in the demo', () => {
      const who = Array.from({ length: 9 }, (_, i) => ({ name: `D${i}`, team: 'T', number: String(i + 1) }));
      for (const kind of ['practice', 'qualifying'] as const) { const f = new Feed(); simulate(f, who, kind); expect(cut107(f.session!)!.inside).toBe(6); expect(order(f.session!)[8].best).toBeNull(); }
    });
  });
  it('has every new figure in the demo', () => {
    const who = Array.from({ length: 14 }, (_, i) => ({ name: `D${i}`, team: 'T', number: String(i + 1) })), r = new Feed(), q = new Feed(); simulate(r, who, 'race'); simulate(q, who, 'qualifying');
    const c = r.session!.cars; expect(c.map((x) => x.grid).sort((a, b) => a! - b!)).toEqual(who.map((_, i) => i + 1)); expect(new Set(c.map((x) => x.made))).toEqual(new Set([0, 1])); expect(c.every((x) => !x.top || (x.top > 280 && x.top < 300))).toBe(true);
    const by = q.cars().map((d) => d[9]).filter((x) => x !== undefined) as number[]; expect(by.length).toBeGreaterThan(5); expect(by.every((x) => Math.abs(x) < 3000)).toBe(true); expect(r.cars().every((d) => d.length === 9)).toBe(true);
  });
  it('writes the gap to a tenth, with a sign', () => { expect([-312, 280, 40, -40, 1250].map(byText)).toEqual(['−0.3', '+0.3', '0.0', '0.0', '+1.3']); });
});

describe('the grid from qualifying', () => {
  const who = (id: number, name: string, best: number | null, more = {}) => driver(id, name, id, best ? 3 : 0, 0.5, { Cars: { m: { BestLap: (best ?? 0) * 1e6 } }, ...more });
  const say = (f: Feed, type: number, on: any[], t: number, off: any[] = [], elapsed = t) => f.take(full(type, on, off, { ElapsedMilliseconds: elapsed }), t);
  const grid = (f: Feed) => f.quali!.order.map((e) => [e.name, e.best]);
  const Q = [who(1, 'Ann', 75000), who(2, 'Bob', 74500), who(3, 'Cat', null)];
  it('follows qualifying, then stands still whatever the race does', () => {
    const f = new Feed(); say(f, 1, Q, 1000); expect(f.quali).toBeNull();
    say(f, 2, Q, 2000); expect(grid(f)).toEqual([['Bob', 74500], ['Ann', 75000], ['Cat', null]]); expect(f.quali).toMatchObject({ round: 7, open: true });
    say(f, 2, [who(1, 'Ann', 74100), Q[1], Q[2]], 60_000); const end = grid(f); expect(end[0]).toEqual(['Ann', 74100]);
    say(f, 3, [who(3, 'Cat', 70000), who(2, 'Bob', null), who(1, 'Ann', null)], 61_000, [], 0); expect(f.quali!.open).toBe(false); expect(grid(f)).toEqual(end);
    const at = f.quali!.at; say(f, 3, [who(3, 'Cat', 69000)], 900_000, [], 840_000); say(f, 1, Q, 2_000_000, [], 0); expect(grid(f)).toEqual(end); expect(f.quali!.at).toBe(at);
  });
  it('keeps a driver who left, and his time if the server forgets it', () => {
    const f = new Feed(); say(f, 2, Q, 1000); say(f, 2, [who(1, 'Ann', null), Q[2]], 2000); expect(grid(f)).toEqual([['Bob', 74500], ['Ann', 75000], ['Cat', null]]);
    say(f, 2, [Q[0]], 3000, [who(2, 'Bob', 74500)]); expect(grid(f).map((g) => g[0])).toEqual(['Bob', 'Ann', 'Cat'].slice(0, 2));
  });
  it('a new qualifying only takes over once somebody has a time', () => {
    const f = new Feed(); say(f, 2, Q, 1000); say(f, 3, Q, 900_000, [], 0); const old = grid(f), blank = Q.map((_, i) => who(i + 1, ['Ann', 'Bob', 'Cat'][i], null));
    say(f, 2, blank, 5_000_000, [], 0); expect(grid(f)).toEqual(old); say(f, 2, [blank[0], who(2, 'Bob', 80000), blank[2]], 5_060_000, [], 60_000); expect(grid(f)).toEqual([['Bob', 80000], ['Ann', null], ['Cat', null]]);
  });
  it('works the same on the official feed', () => {
    const f = new Feed(), page = (type: number, on: any[]) => ({ ServerName: 'Round 7', Track: 't', Type: type, ElapsedMilliseconds: 0, ConnectedDrivers: on, DisconnectedDrivers: [] });
    f.board(page(2, Q), 0); f.basic({ ConnectedDrivers: [{ DriverName: 'Ann', Position: 1, BestLap: 74000e6, NumLaps: 4 }, { DriverName: 'Bob', Position: 2, BestLap: 74500e6, NumLaps: 4 }] }, 5000); expect(grid(f).slice(0, 2)).toEqual([['Ann', 74000], ['Bob', 74500]]);
    f.board(page(3, [who(2, 'Bob', null), who(1, 'Ann', null)]), 9000); expect(f.quali!.open).toBe(false); expect(grid(f).slice(0, 2)).toEqual([['Ann', 74000], ['Bob', 74500]]);
  });
});
