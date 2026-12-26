// A made-up session for looking at the Race Centre when nobody is racing (?demo=race, qualifying, practice, official, empty; not on afoleague.uk).
// It speaks the race server's own message format, so the demo goes through the same code as the real thing. The track is Indianapolis.
import type { Feed, Kind } from './feed';

const LINE = '-369/219 -369/189 -369/157 -370/121 -370/90 -370/58 -370/28 -370/-4 -370/-35 -371/-67 -371/-98 -371/-130 -371/-162 -371/-194 -371/-226 -371/-258 -371/-299 -371/-333 -367/-362 -347/-399 -312/-419 -270/-445 -253/-487 -252/-513 -249/-540 -233/-580 -200/-621 -152/-647 -108/-647 -68/-608 -59/-566 -60/-515 -74/-465 -99/-430 -145/-396 -185/-373 -221/-336 -224/-310 -216/-286 -190/-270 -162/-263 -110/-262 -60/-258 -27/-245 -17/-197 -19/-150 -22/-98 -24/-53 -26/-2 -28/48 -30/99 -32/152 -33/207 -33/255 -21/300 15/335 60/352 120/372 190/405 250/455 287/515 300/560 300/598 285/652 264/694 235/732 196/762 150/780 110/790 60/795 6/797 -48/796 -95/795 -149/790 -189/779 -229/759 -273/727 -311/684 -333/646 -350/602 -362/545 -366/502 -369/444 -369/396 -370/355 -370/310 -370/280 -369/249'.split(' ').map((p) => p.split('/').map(Number) as [number, number]);
const at = (s: number): [number, number] => { const f = (((s % 1) + 1) % 1) * LINE.length, i = Math.floor(f), a = LINE[i], b = LINE[(i + 1) % LINE.length], t = f - i; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
type Splits = Record<number, { SplitIndex: number; SplitTime: number; Cuts: number; IsDriversBest: boolean; IsBest: boolean }>;
type Who = { name: string; team: string; number: string };
const ENDS = [0.42, 0.75, 1]; // where each sector ends
const TYRES = ['S', 'M', 'H'];

export function simulate(feed: Feed, who: Who[], what: boolean | Kind, seed = 7) {
  let r = seed; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const kind = what === true ? 'race' : what || 'practice', race = kind === 'race';
  const LAPS = 24, LAP = 75, PAST = race ? 640_000 : 300_000; // how much has happened before the page opens
  // A race begins on the grid, a little out of pace order, so that places change hands.
  const slots = who.map((_, i) => i + rnd() * 5).map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  // Outside a race two drivers are off the pace, for the 107% line, and one hasn't left the pits.
  const cars = who.map((w, i) => { const back = race ? 0 : who.length - i, idle = back === 1, pace = (LAP + 0.2 + i * 0.06 + rnd() * 0.5) * (back === 2 || back === 3 ? 1.08 : 1); return {
    w, i, pace, prog: race ? -0.002 * (slots.indexOf(i) + 1) : idle ? -0.02 : rnd() * 3, best: Infinity, last: 0, tyre: TYRES[Math.floor(rnd() * 3)], stops: 0, pitUntil: idle ? Infinity : 0, stopLap: race ? 2 + Math.floor(rnd() * 11) : 2 + (i % 3), out: false, quits: race && i > who.length - 3, over: 0, top: 0, fast: 0, now: {} as Splits, own: {} as Splits }; });
  // Sectors, marked the way the server marks them: when they are set, and never taken back. The last lap's stay until the next first one.
  const top: number[] = [];
  const sector = (c: (typeof cars)[number], k: number, lap: number) => {
    const part = (j: number) => c.pace * 1000 * (ENDS[j] - (ENDS[j - 1] ?? 0)) + ((c.i * 791 + lap * 547 + j * 613) % 400) - 200 - lap * 25, cut = (c.i * 5 + lap * 3 + k) % 23 === 0;
    const t = Math.round(k < 2 ? part(k) : c.last - (c.now[0]?.SplitTime ?? 0) / 1e6 - (c.now[1]?.SplitTime ?? 0) / 1e6), mine = !cut && t > 0 && t * 1e6 < (c.own[k]?.SplitTime ?? Infinity), all = mine && t < (top[k] ?? Infinity);
    if (!k) c.now = {};
    c.now[k] = { SplitIndex: k, SplitTime: t * 1e6, Cuts: cut ? 1 : 0, IsDriversBest: mine, IsBest: all };
    if (mine) c.own[k] = c.now[k];
    if (all) top[k] = t;
  };
  const order = () => [...cars].sort((a, b) => Number(a.out) - Number(b.out) || (race ? b.prog - a.prog : (a.best - b.best || 0)));
  const t0 = Date.now(), dash = (x: number) => (Number.isFinite(x) ? x * 1e6 : 0);
  const full = (now: number) => {
    const list = order(), best = Math.min(...cars.map((c) => c.best)), laps = (c: (typeof cars)[number]) => Math.max(0, Math.floor(c.prog));
    const drv = (c: (typeof cars)[number]) => ({ CarInfo: { CarID: c.i, DriverName: c.w.name, TeamName: c.w.team, RaceNumber: Number(c.w.number) || 0, Tyres: c.tyre, CarModel: 'm' }, TotalNumLaps: laps(c), NormalisedSplinePos: ((c.prog % 1) + 1) % 1, Position: list.indexOf(c) + 1, IsInPits: c.pitUntil > now, NumPits: c.stops, HasCompletedSession: false,
      Cars: { m: { BestLap: dash(c.best), LastLap: dash(c.last), TopSpeedBestLap: c.top, CurrentLapSplits: c.now, BestSplits: c.own, BestLapSplits: c.now } } });
    feed.take(JSON.stringify({ EventType: 200, Message: { SessionStartTime: 'demo', BestLap: dash(best), TrackInfo: { name: 'Indianapolis' },
      SessionInfo: { ServerName: 'Demo, Round 7', Track: 'demo', TrackConfig: '', Name: kind, Type: { practice: 1, qualifying: 2, race: 3, other: 0 }[kind], Laps: race ? LAPS : 0, Time: race ? 0 : kind === 'qualifying' ? 15 : 120, ElapsedMilliseconds: now - t0 + (race ? 660_000 : kind === 'qualifying' ? 420_000 : 1_800_000), AmbientTemp: 26, RoadTemp: 34, CurrentSessionIndex: 0 },
      ConnectedDrivers: { Drivers: Object.fromEntries(cars.filter((c) => !c.out).map((c) => [c.i, drv(c)])) }, DisconnectedDrivers: { Drivers: Object.fromEntries(cars.filter((c) => c.out).map((c) => [c.i, drv(c)])) } } }), now);
  };
  let was = t0;
  const step = (now: number) => {
    const dt = (now - was) / 1000; was = now;
    const list = order();
    for (const c of cars) {
      if (c.out) continue;
      const s = ((c.prog % 1) + 1) % 1, bend = 0.72 + 0.5 * Math.abs(Math.sin(s * 19)), from = c.prog, before = Math.floor(from), pitting = c.pitUntil > now;
      c.prog += (dt / c.pace) * (pitting ? 0 : (bend / 1.038) * (1 + Math.sin(now / 9000 + c.i * 2) * 0.012));
      // One stop each in the race. Outside it, some come in, wait, and go out again.
      if (!pitting && s > 0.96 && (race ? c.stops === 0 && before >= c.stopLap : c.i % 3 === 2 && before >= c.stopLap)) { c.stops++; c.pitUntil = now + (race ? 14_000 : 40_000); if (race) c.tyre = 'H'; else c.stopLap = before + 4; }
      if (c.quits && c.prog > 6.4 + (c.i % 2)) c.out = true;
      const [x, z] = at(c.prog), v = pitting ? 0 : (80 + 430 * (bend - 0.72)) / 3.6;
      c.fast = Math.max(c.fast, v * 3.6);
      if (Math.floor(c.prog) > before) {
        const t = Math.round(now - ((c.prog - Math.floor(c.prog)) / (c.prog - from)) * dt * 1000); // when it crossed the line
        if (c.over) { c.last = t - c.over; if (c.last < c.best) { c.best = c.last; c.top = c.fast + c.i % 5; } }
        c.over = t; c.fast = 0;
      }
      const lap = Math.floor(c.prog), done = (p: number) => ENDS.filter((e) => p >= e).length;
      if (lap > before) sector(c, 2, before); else if (done(c.prog - lap) > done(s)) sector(c, done(s), lap);
      feed.take(JSON.stringify({ EventType: 53, Message: { CarID: c.i, Pos: { X: x, Z: z }, Velocity: { X: v, Y: 0, Z: 0 }, Gear: pitting ? 2 : Math.min(8, 2 + Math.round(v / 14)), NormalisedSplinePos: ((c.prog % 1) + 1) % 1, RacePosition: list.indexOf(c) + 1, IsInPits: pitting, NumPits: c.stops, HasCompletedSession: false } }), now);
    }
  };
  // The session so far goes through first, so the start, the stops, the gaps and the track are all there to begin with.
  was = t0 - PAST; full(was - 6000); full(was - 3000);
  for (let t = was + 500, i = 1; t < t0 - 200_000; t += 500, i++) { step(t); if (i % 10 === 0) full(t); }
  for (let t = Math.max(was, t0 - 200_000) + 250, i = 1; t <= t0; t += 250, i++) { step(t); if (i % 20 === 0) full(t); }
  full(t0);
  let n = 0;
  return () => { const now = Date.now(); step(now); if (++n % 20 === 0) full(now); };
}
