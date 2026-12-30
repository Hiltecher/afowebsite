// Turns the Emperor server's live messages into the small, public-safe picture the Race Centre shows.
// Two ways in, one picture out:
//   take()            the server's own live socket: the whole session every few seconds (type 200), every car several times a second (type 53).
//   board(), basic()  the server's official web API (wiki.emperorservers.com, Web API): no positions on track, so no map, speed or gear.
// Steam IDs, chat, admin flags and pings are in there too: only the fields named below ever leave this file.
// Used by the bot's live hub (contracts-bot/src/live.ts) and, with made-up messages, by the demo (sim.ts).

import lines from '../../data/track-lines.json';
import { Memory } from './note';
import { follow, type Quali } from './quali';

export type Kind = 'practice' | 'qualifying' | 'race' | 'other';
/** One sector of the lap in hand, in track order. best: 2 = fastest of anyone, 1 = the driver's own best, 0 = neither. ms 0 = the server has no time for it. */
export type Sector = { ms: number; best: 0 | 1 | 2 };
export type Car = {
  id: number; name: string; team: string; no: number | null; tyre: string;
  pos: number; laps: number; best: number | null; last: number | null; now: Sector[];
  pit: boolean; stops: number; done: boolean; on: boolean;
  /** From the official feed only: ms to the car ahead and to the leader, or whole laps down (negative). */
  gap?: [number | null, number | null];
  /** Top speed on the driver's best lap, km/h. */
  top?: number;
  /** Races only, and only when known for certain (note.ts): starting place, real stops, laps since the last one. */
  grid?: number; made?: number; age?: number;
};
export type Session = {
  key: string; round: number | null; name: string; kind: Kind; track: string;
  laps: number; mins: number; elapsed: number; air: number; road: number; best: number | null;
  live: boolean; cars: Car[]; at: number;
  /** How many sectors the track has, once somebody has finished a lap. */
  secs?: number;
  /** From the official feed: no map, speed or gear, and sectors only as fresh as the last full page. */
  lite?: boolean;
};
/**
 * One car, now: id, x, z, position, km/h, gear, in the pits, ms to the car ahead, ms to the leader (or whole laps down, negative).
 * Outside a race, on a lap that can be compared: ms up (negative) or down on the driver's own best lap at the same point of the track.
 */
export type Dot = [number, number, number, number, number, number, 0 | 1, number | null, number | null, number?];
export type Point = [number, number];

const KINDS: Record<number, Kind> = { 1: 'practice', 2: 'qualifying', 3: 'race' };
const ms = (ns: unknown) => (typeof ns === 'number' && ns > 0 ? Math.round(ns / 1e6) : null);
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
const text = (x: unknown) => String(x ?? '').trim().slice(0, 60);
export const BINS = 200; // points around the lap

type Raw = Record<string, any>;
const splits = (x: unknown) => Object.values((x ?? {}) as Record<string, Raw>).filter((s) => s && [0, 1, 2, 3].includes(s.SplitIndex) && ms(s.SplitTime));
/** The fastest time anyone has done in each sector. Sectors with a cut only count if the server itself called them the fastest. */
function quickest(drivers: Raw[]): number[] {
  const out: number[] = [];
  for (const car of drivers.flatMap((d) => Object.values((d.Cars ?? {}) as Record<string, Raw>))) {
    for (const s of [...splits(car?.BestSplits).filter((x) => !num(x.Cuts)), ...splits(car?.CurrentLapSplits).filter((x) => x.IsBest)]) out[s.SplitIndex] = Math.min(out[s.SplitIndex] ?? Infinity, ms(s.SplitTime)!);
  }
  return out;
}
/** The server marks a sector when it is set and never takes it back, so one that has been beaten since goes down to the driver's own best. */
function sectors(car: Raw, quick: number[]): Sector[] {
  const out: Sector[] = [];
  for (const s of splits(car.CurrentLapSplits)) { const t = ms(s.SplitTime)!; out[s.SplitIndex] = { ms: t, best: s.IsBest ? (t <= quick[s.SplitIndex] ? 2 : 1) : s.IsDriversBest ? 1 : 0 }; }
  return Array.from(out, (x) => x ?? { ms: 0, best: 0 });
}
function toCar(d: Raw, on: boolean, id: number, quick: number[]): Car | null {
  const info = d.CarInfo ?? {}, name = text(info.DriverName);
  if (!name || info.IsSpectator) return null;
  const car: Raw = d.Cars?.[info.CarModel] ?? Object.values(d.Cars ?? {})[0] ?? {};
  return {
    id, name, team: text(info.TeamName), no: num(info.RaceNumber) || null, tyre: text(info.Tyres).slice(0, 4),
    pos: Math.max(0, num(d.Position)), laps: num(d.TotalNumLaps), best: ms(car.BestLap), last: ms(car.LastLap), now: sectors(car, quick),
    pit: !!d.IsInPits, stops: num(d.NumPits), done: !!d.HasCompletedSession, on, ...(car.TopSpeedBestLap > 50 && car.TopSpeedBestLap < 500 && ms(car.BestLap) && { top: Math.round(car.TopSpeedBestLap) }),
  };
}

/** A gap as the server writes it: "2.345s", "1m2.3s", "00:02.345", "1 lap", "3 laps". Laps come back negative. */
export function split(t: unknown): number | null {
  const s = String(t ?? '').trim(), laps = /^(\d+) laps?$/.exec(s);
  if (laps) return -Number(laps[1]);
  const c = /^(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)$/.exec(s);
  if (c) return Math.round((Number(c[1] ?? 0) * 3600 + Number(c[2]) * 60 + Number(c[3])) * 1000);
  const g = /^(?:(\d+)h)?(?:(\d+)m(?!s))?(?:(\d+(?:\.\d+)?)(ms|s))?$/.exec(s);
  if (!s || !g) return null;
  return Math.round(Number(g[1] ?? 0) * 3_600_000 + Number(g[2] ?? 0) * 60_000 + Number(g[3] ?? 0) * (g[4] === 'ms' ? 1 : 1000));
}
/** "ks_red_bull_ring" as a person would write it, for a track the calendar doesn't know. */
const plain = (t: string) => t.replace(/^(ks|aa|rt|acu|fn|csp)_/i, '').replace(/[_-]+/g, ' ').replace(/\b[a-z]/g, (x) => x.toUpperCase());

/** seen: [progress, time], oldest first. clean: this lap began at the line, out of the pits, and nothing has been missed. from: when it began. */
type Track = { name: string; lap: number; spline: number; off: number; seen: [number, number][]; heard: number; clean: boolean; from: number };
const KEEP = 200_000;
/** One lap as it was driven: its time, and the time at each point of the track. */
type Trace = { ms: number; at: number[] };
/** How far our own watch may be from the server's lap time, and the biggest difference worth showing. */
const TRUE = 250, FAR = 10_000;

export class Feed {
  session: Session | null = null;
  /** The last race or qualifying that has ended, so its order stays up afterwards. */
  last: Session | null = null;
  private dots = new Map<number, Dot>();
  private runs = new Map<number, Track>();
  line: (Point | null)[] = Array(BINS).fill(null);
  lineKey = '';
  /** Goes up when the drawn track has changed enough to send again. */
  lineAt = 0;

  /** Qualifying, kept as it ended. */
  quali: Quali | null = null;
  /** The race's starting order and stops. */
  memory = new Memory();
  /** Each driver's best lap, and the lap just done, for as long as we saw them driven. */
  private bests = new Map<string, Trace>();
  private done = new Map<string, Trace>();
  /** When the last whole picture and the last message of any kind came. */
  private pictured = 0;
  private clock = 0;

  /** Official feed: when the session began, by our clock, and the names last seen on track. */
  private began = 0;
  /** What the calendar calls the track in that round. */
  constructor(private place: (round: number) => string | undefined = () => undefined) {}

  /** The official feed's full page (leaderboard.json). It may only be asked for now and then; basic() keeps it fresh in between. */
  board(j: Raw, now: number) {
    if (!j || typeof j !== 'object' || !('Track' in j)) return;
    const was = this.session;
    this.full({ SessionInfo: j, ConnectedDrivers: { Drivers: j.ConnectedDrivers ?? [] }, DisconnectedDrivers: { Drivers: j.DisconnectedDrivers ?? [] } }, now, false);
    const s = this.session!;
    s.lite = true; s.track = (s.round && this.place(s.round)) || plain(text(j.Track));
    // The server's own clock only moves every so often, so the earliest start it has implied is the right one.
    const start = now - s.elapsed;
    this.began = was?.key === s.key && was.lite && Math.abs(start - this.began) < 60_000 ? Math.min(this.began, start) : start;
    for (const c of s.cars) { const old = was?.key === s.key ? was.cars.find((x) => x.name === c.name) : undefined; if (old) { c.gap = old.gap; c.team ||= old.team; } }
    this.tick(now);
  }

  /** The official feed's short page (basic.json). Returns true when the full page is needed too: somebody came or went, or a new session began. */
  basic(j: Raw, now: number): boolean {
    const s = this.session, list = (Array.isArray(j?.ConnectedDrivers) ? j.ConnectedDrivers : []) as Raw[];
    if (!s?.lite) return true; // nothing yet, or it came from the socket: start from the full page
    const race = s.kind === 'race', here = new Set<string>();
    let ask = false, fell = 0, lead: number | null = 0;
    for (const d of list.filter((x) => text(x.DriverName)).sort((a, b) => (num(a.Position) || 999) - (num(b.Position) || 999))) {
      const name = text(d.DriverName); here.add(name);
      let c = s.cars.find((x) => x.name === name);
      if (!c) { ask = true; c = { id: -1, name, team: '', no: null, tyre: '', pos: 0, laps: 0, best: null, last: null, now: [], pit: false, stops: 0, done: false, on: true }; s.cars.push(c); }
      if (!c.on) ask = true;
      const laps = num(d.NumLaps); if (laps < c.laps) fell++;
      const ahead = here.size === 1 ? null : split(d.Split);
      // The gap to the leader is every gap in front added up, until somebody is a lap down.
      if (here.size > 1) lead = ahead === null || lead === null ? null : ahead < 0 ? Math.min(0, lead) + ahead : lead < 0 ? lead : lead + ahead;
      if (ms(d.BestLap) !== c.best) delete c.top; // that was another lap's: the next full page has the new one
      Object.assign(c, { on: true, team: text(d.TeamName) || c.team, no: num(d.RaceNumber) || c.no, tyre: text(d.Tyres).slice(0, 4) || c.tyre, pos: num(d.Position), laps, best: ms(d.BestLap), last: ms(d.LastLap), pit: !!d.IsInPits, stops: num(d.NumPits), gap: race ? [ahead, here.size === 1 ? null : lead] : undefined });
      if (race && s.laps > 0 && laps >= s.laps) c.done = true;
    }
    for (const c of s.cars) if (c.on && !here.has(c.name)) { c.on = false; ask = true; }
    s.cars.sort((a, b) => (a.pos || 999) - (b.pos || 999) || Number(b.on) - Number(a.on));
    s.live = here.size > 0;
    this.tick(now);
    this.quali = follow(this.quali, s, now);
    if (race) this.memory.see(s.key, now - s.elapsed, s.cars, null, now, false);
    return ask || (fell > 0 && fell * 2 >= here.size);
  }
  private tick(now: number) {
    const s = this.session!; s.at = now; s.elapsed = Math.max(0, now - this.began);
    s.best = s.cars.reduce<number | null>((b, c) => (c.best && (!b || c.best < b) ? c.best : b), null);
  }

  /** Takes one message as it came. Returns what it was, or null if it is nothing we use. */
  take(raw: string, now: number): 'session' | 'car' | null {
    // Most messages are car updates; skip the big parse for chat and the rest.
    if (!raw.startsWith('{"EventType":53,') && !raw.startsWith('{"EventType":200,') && !/^\{\s*"EventType"\s*:\s*(53|200)\b/.test(raw)) return null;
    let m: Raw;
    try { m = JSON.parse(raw); } catch { return null; }
    this.clock = now;
    if (m.EventType === 200 && m.Message?.SessionInfo) { this.full(m.Message, now); return 'session'; }
    if (m.EventType === 53 && m.Message) return this.car(m.Message, now) ? 'car' : null;
    return null;
  }

  private full(m: Raw, now: number, live = true) {
    const s: Raw = m.SessionInfo, on = Object.values((m.ConnectedDrivers?.Drivers ?? {}) as Record<string, Raw>), off = Object.values((m.DisconnectedDrivers?.Drivers ?? {}) as Record<string, Raw>);
    const quick = quickest([...on, ...off]), secs = Math.max(0, ...[...on, ...off].flatMap((d) => Object.values((d.Cars ?? {}) as Record<string, Raw>)).map((c) => splits(c?.BestLapSplits).length));
    const cars = on.flatMap((d) => toCar(d, true, num(d.CarInfo?.CarID), quick) ?? []), names = new Set(cars.map((c) => c.name));
    // Drivers who left still belong in the order. They have no car on track, so they get ids of their own.
    off.forEach((d, i) => { const c = toCar(d, false, -1 - i, quick); if (c && !names.has(c.name) && (c.laps > 0 || c.best)) { names.add(c.name); cars.push(c); } });
    cars.sort((a, b) => (a.pos || 999) - (b.pos || 999) || Number(b.on) - Number(a.on));
    const track = [text(s.Track), text(s.TrackConfig)].filter(Boolean).join('/'), key = [text(s.ServerName), num(s.CurrentSessionIndex), num(s.Type), track].join('|');
    const was = this.session;
    if (was && was.key !== key) {
      if ((was.kind === 'race' || was.kind === 'qualifying') && was.cars.some((c) => c.laps > 0)) this.last = { ...was, live: false, cars: was.cars.map((c) => ({ ...c, on: false, pit: false })) };
      this.dots.clear(); this.runs.clear(); this.bests.clear(); this.done.clear();
    } else if (was) {
      // The same session run again from the start: the old gaps mean nothing now.
      const fell = cars.filter((c) => c.on && c.laps < (was.cars.find((x) => x.name === c.name)?.laps ?? 0)).length;
      if (fell * 2 > cars.filter((c) => c.on).length) { this.runs.clear(); this.bests.clear(); this.done.clear(); }
    }
    if (this.lineKey !== track) { this.lineKey = track; this.line = Array(BINS).fill(null); this.lineAt++; }
    this.session = {
      key, round: Number(/round\s*(\d{1,2})/i.exec(String(s.ServerName ?? ''))?.[1] ?? 0) || null, name: text(s.Name), kind: KINDS[num(s.Type)] ?? 'other',
      track: text(m.TrackInfo?.name) || text(s.Track), laps: num(s.Laps), mins: num(s.Time), elapsed: Math.max(0, num(s.ElapsedMilliseconds)),
      air: num(s.AmbientTemp), road: num(s.RoadTemp), best: ms(m.BestLap), live: cars.some((c) => c.on), cars, at: now, ...(secs > 1 && { secs }),
    };
    this.quali = follow(this.quali, this.session, now);
    this.settle(on); this.pictured = now;
    if (this.session.kind === 'race') this.memory.see(key, now - this.session.elapsed, cars, new Map(on.map((d) => [text(d.CarInfo?.DriverName), num(d.NormalisedSplinePos)])), now, live);
    else for (const c of cars) this.confirm(c);
    const here = new Set(cars.filter((c) => c.on).map((c) => c.id));
    for (const id of this.dots.keys()) if (!here.has(id)) { this.dots.delete(id); this.runs.delete(id); }
  }

  /** A lap is only compared with if the server says it is the driver's best, and our own watch agrees with its time. */
  private confirm(c: Car) {
    if (!c.on || c.best === this.bests.get(c.name)?.ms) return;
    const t = this.done.get(c.name);
    if (t && c.best && c.best === c.last && Math.abs(t.ms - c.best) <= TRUE) this.bests.set(c.name, { ms: c.best, at: t.at }); else this.bests.delete(c.name);
  }

  /**
   * A car first seen right on the line can be counted a lap out. The grid also starts behind the line, so every count may differ from
   * the server's by the same amount. Whoever differs from the rest, twice running and away from the line, is put right.
   */
  private settle(drivers: Raw[]) {
    const diffs = drivers.flatMap((d) => {
      const id = num(d.CarInfo?.CarID), run = this.runs.get(id), s = num(d.NormalisedSplinePos);
      return run && s > 0.06 && s < 0.94 && run.spline > 0.03 && run.spline < 0.97 ? [{ run, by: Math.round(run.lap + run.spline - num(d.TotalNumLaps) - s) }] : [];
    });
    if (diffs.length < 2) return;
    const votes = new Map<number, number>();
    for (const x of diffs) votes.set(x.by, (votes.get(x.by) ?? 0) + 1);
    const usual = [...votes].sort((a, b) => b[1] - a[1] || Math.abs(a[0]) - Math.abs(b[0]))[0][0];
    for (const { run, by } of diffs) {
      if (by === usual) { run.off = 0; continue; }
      if (++run.off < 2) continue;
      run.lap += usual - by; run.off = 0; for (const p of run.seen) p[0] += usual - by;
    }
  }

  private car(m: Raw, now: number): boolean {
    const id = num(m.CarID), x = num(m.Pos?.X), z = num(m.Pos?.Z), known = this.session?.cars.find((c) => c.on && c.id === id);
    if (!known) return false;
    const v = m.Velocity ?? {}, kmh = Math.round(Math.hypot(num(v.X), num(v.Y), num(v.Z)) * 3.6), spline = num(m.NormalisedSplinePos);
    // How far they have driven, in laps. Counted from the car's own movement, so nothing jumps when the server adds a lap late.
    let run = this.runs.get(id);
    const step = run && run.name === known.name ? spline - run.spline : null, over = step !== null && step < -0.5;
    if (!run || step === null) this.runs.set(id, (run = { name: known.name, lap: known.laps, spline, off: 0, seen: [], heard: now, clean: false, from: 0 }));
    else { if (over) run.lap++; else if (step > 0.5) run.lap--; run.spline = spline; }
    const at = run.lap + spline, tail = run.seen[run.seen.length - 1];
    if (!tail || (at > tail[0] && (over || now - tail[1] >= 200))) { run.seen.push([at, now]); if (now - run.seen[0][1] > KEEP) run.seen.splice(0, 50); }
    if (m.IsInPits || now - run.heard > 2000 || (step !== null && !over && Math.abs(step) > 0.1)) run.clean = false;
    else if (over && this.session!.kind !== 'race') { const t = run.clean ? this.trace(id, run.lap - 1) : null; if (t) this.done.set(run.name, t); else this.done.delete(run.name); run.clean = true; run.from = now; }
    run.heard = now;
    known.pit = !!m.IsInPits; known.stops = num(m.NumPits); if (num(m.RacePosition)) known.pos = num(m.RacePosition); known.done = !!m.HasCompletedSession;
    if (this.session!.kind === 'race') this.memory.car(known, kmh, now);
    this.dots.set(id, [id, Math.round(x * 10) / 10, Math.round(z * 10) / 10, known.pos, kmh, num(m.Gear), known.pit ? 1 : 0, null, null]);
    if (!known.pit && kmh > 40) this.draw(Math.min(BINS - 1, Math.floor(spline * BINS)), x, z);
    return true;
  }

  /** The track draws itself from the cars. A car that is off the road barely moves a line that is already there. */
  private draw(bin: number, x: number, z: number) {
    const p = this.line[bin];
    if (!p) { this.line[bin] = [Math.round(x), Math.round(z)]; this.lineAt++; return; }
    if (Math.hypot(p[0] - x, p[1] - z) < 25) { p[0] += (x - p[0]) * 0.05; p[1] += (z - p[1]) * 0.05; }
  }

  /** When this car passed that point, by the clock. */
  private when(id: number, at: number): number | null {
    const s = this.runs.get(id)?.seen;
    if (!s?.length || at < s[0][0] || at > s[s.length - 1][0]) return null;
    let lo = 0, hi = s.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (s[mid][0] <= at) lo = mid; else hi = mid; }
    const [a, b] = [s[lo], s[hi]], span = b[0] - a[0];
    return span > 0 ? a[1] + ((at - a[0]) / span) * (b[1] - a[1]) : a[1];
  }

  /** The lap just driven, as the time at each point of it. */
  private trace(id: number, lap: number): Trace | null {
    const t = Array.from({ length: BINS + 1 }, (_, i) => this.when(id, lap + i / BINS));
    return t.every((x) => x !== null) ? { ms: t[BINS]! - t[0]!, at: t.map((x) => x! - t[0]!) } : null;
  }

  /**
   * Up or down on the driver's own best lap, at this point of the track. The server sends deltas too (DeltaToSelf, DeltaToBest), but what
   * their sign means isn't written down anywhere, so this is timed from the car itself. Nothing on out laps, in the pits, or when the
   * best lap was driven before we were listening.
   */
  private delta(id: number): number | null {
    const run = this.runs.get(id), best = run && this.bests.get(run.name), from = run && run.clean ? this.when(id, run.lap) : null;
    // Just over the line the server may not have counted the lap yet, so wait for its next picture.
    if (!run || !best || from === null || this.pictured - run.from < 1000 || this.clock - run.heard > 3000) return null;
    const p = run.spline * BINS, i = Math.min(BINS - 1, Math.floor(p)), by = run.heard - from - (best.at[i] + (best.at[i + 1] - best.at[i]) * (p - i));
    return Math.abs(by) < FAR ? Math.round(by / 10) * 10 : null;
  }

  /** Every car on track now. In a race the gaps are real time: how long ago the car ahead was where you are. */
  cars(): Dot[] {
    const out = [...this.dots.values()].map((d) => [...d] as Dot).sort((a, b) => (a[3] || 999) - (b[3] || 999));
    if (this.session?.kind !== 'race') { for (const d of out) { const by = d[6] ? null : this.delta(d[0]); if (by !== null) d[9] = by; } return out; }
    out.forEach((d, i) => {
      if (!i) return;
      const mine = this.runs.get(d[0])?.seen, end = mine?.[mine.length - 1];
      if (!end) return;
      const gap = (o: Dot): number | null => {
        const theirs = this.runs.get(o[0])?.seen, far = theirs?.[theirs.length - 1];
        if (!far) return null;
        const down = Math.floor(far[0] - end[0]);
        if (down >= 1) return -down;
        const t = this.when(o[0], end[0]);
        return t === null ? null : Math.max(0, Math.round(end[1] - t));
      };
      d[7] = gap(out[i - 1]); d[8] = gap(out[0]);
    });
    return out;
  }

  /** The drawn track, once most of a lap is known. Until then the outline we keep for it, if there is one. */
  outline(): Point[] | null {
    const p = this.line.filter((x): x is Point => !!x);
    return p.length >= BINS * 0.6 ? p.map(([x, z]) => [Math.round(x), Math.round(z)]) : ((lines as unknown as Record<string, Point[]>)[this.lineKey] ?? null);
  }
}

export type Update =
  | { t: 'session'; league: 'L1' | 'L2'; session: Session | null; last: Session | null; line: Point[] | null; quali?: Quali | null }
  | { t: 'cars'; league: 'L1' | 'L2'; cars: Dot[] }
  | { t: 'down'; league: 'L1' | 'L2' };

/** Cloudflare's free plan allows 100,000 a day, and counts 20 live messages as one. The day turns over at midnight UTC. */
export const DAILY = 100_000, PER = 20;
/**
 * Should the hub leave the sockets shut and use the official feed for now? On a race day, once half the day's allowance has gone before
 * qualifying, it does so until ten minutes before qualifying, and never after that. On any other day only when it nears the limit.
 */
export function leanUntil(now: number, messages: number, races: number[]): number | null {
  const used = messages / PER, day = 86_400_000, midnight = (Math.floor(now / day) + 1) * day;
  const quali = races.find((q) => Math.floor(q / day) === Math.floor(now / day));
  if (quali !== undefined) return now < quali - 600_000 && used > DAILY * 0.5 ? quali - 600_000 : null;
  return used > DAILY * 0.9 ? midnight : null;
}
