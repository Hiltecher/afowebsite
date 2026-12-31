// What the Race Centre remembers about a race: who started where, and who has really stopped.
// The server doesn't send a starting order, and its pit counter goes up for every visit, so both are worked out from what was seen.
// One rule all through: if it wasn't seen for certain, it isn't known, and nothing is shown.
import type { Car } from './feed';

/** Real stops, laps done when the last one ended (0 = the start), and the server's own count. null = not known. */
export type Made = [stops: number | null, lap: number | null, visits: number];
export type Note = { key: string; /** When it began, by our clock. */ born: number; grid: Record<string, number> | null; made: Record<string, Made>; laps: Record<string, number> };
/** A car in the pits. own: it began the race there. watched: seen on the live socket from the way in. */
type Visit = { own: boolean; watched: boolean; heard: number; still: number; stood: boolean; tyre?: string };

const STILL = 0.0002; // of a lap: about a metre
const APART = 2000, STOOD = 2000, SILENCE = 10_000;

export class Memory {
  /** Kept by the hub, so a nap or a restart in the middle of a race loses nothing. */
  note: Note | null = null;
  private visits = new Map<string, Visit>();
  private tyres = new Map<string, string>();
  private away = new Set<string>();
  private was = new Map<string, number>(); // where each car stood in the last picture
  private wasAt = 0;
  private heard = 0;

  /** The same track and session name, but a new race. */
  again() { this.note = null; }
  /** Changes when there is something new worth keeping. */
  sig() { const n = this.note; return n ? JSON.stringify([n.key, n.grid, n.made]) : ''; }

  /** A picture of the whole race. places: how far round the lap each car is, if this feed says so. live: from the socket. */
  see(key: string, born: number, cars: Car[], places: Map<string, number> | null, now: number, live: boolean) {
    const on = cars.filter((c) => c.on);
    let n = this.note;
    if (n) {
      // Laps going down for most of them, or a much later start, is the next race under the same name.
      const laps = n.laps, lead = Math.max(0, ...Object.values(laps)), same = on.filter((c) => c.name in laps), fell = same.filter((c) => c.laps < laps[c.name]).length;
      if (n.key !== key || fell * 2 > same.length || (lead && on.length && on.every((c) => !c.laps)) || born > n.born + (lead ? 90_000 : 600_000)) n = null;
      else n.born = lead ? Math.min(n.born, born) : born;
    }
    if (!n) { n = this.note = { key, born, grid: null, made: {}, laps: {} }; this.visits.clear(); this.tyres.clear(); this.away.clear(); this.was.clear(); }
    if (now - this.heard > SILENCE) { // Away for a while. The server's count says who went to the pits meanwhile.
      this.visits.clear(); this.tyres.clear(); this.was.clear();
      for (const c of on) { const m = n.made[c.name]; if (m && m[2] !== c.stops) m[0] = m[1] = null; }
    }
    this.heard = now;
    for (const c of on) {
      let m = n.made[c.name];
      const first = !m;
      if (!m) m = n.made[c.name] = c.pit || c.stops ? [null, null, c.stops] : [0, 0, 0];
      if (this.away.delete(c.name)) { m[0] = m[1] = null; this.visits.delete(c.name); this.tyres.delete(c.name); } // left and came back
      m[2] = c.stops; n.laps[c.name] = c.laps;
      if (c.done) { this.visits.delete(c.name); continue; } // pits after the flag aren't a stop
      const v = this.visits.get(c.name);
      if (c.pit) { if (!v) this.visits.set(c.name, { own: false, watched: live && !first && this.tyres.has(c.name), heard: now, still: 0, stood: false, tyre: this.tyres.get(c.name) }); continue; }
      if (v) {
        this.visits.delete(c.name);
        if (v.own) { /* he hasn't been out yet, so it isn't a stop */ }
        else if (v.stood || (v.tyre && c.tyre && v.tyre !== c.tyre)) { if (m[0] !== null) m[0]++; m[1] = c.laps; }
        else if (!(v.watched && now - v.heard < SILENCE)) m[0] = m[1] = null; // it may have stopped, or driven straight through
      }
      this.tyres.set(c.name, c.tyre);
    }
    for (const c of cars) if (!c.on && n.made[c.name]) this.away.add(c.name);
    if (places) this.start(n, on, places, now);
    for (const c of cars) {
      const m = n.made[c.name], at = n.grid?.[c.name];
      delete c.grid; delete c.made; delete c.age;
      if (at) c.grid = at;
      if (m && m[0] !== null) c.made = m[0];
      if (m && m[1] !== null && c.on && !c.pit && c.laps >= m[1]) c.age = c.laps - m[1];
    }
  }

  /** One car, several times a second, from the socket: does it stand still in the pits, or drive straight through? */
  car(c: Car, kmh: number, now: number) {
    if (now - this.heard <= SILENCE) this.heard = now; // after a gap, the next picture sorts out what was missed first
    if (!c.pit || c.done || !this.note?.made[c.name]) return;
    let v = this.visits.get(c.name);
    if (!v) this.visits.set(c.name, (v = { own: false, watched: this.tyres.has(c.name), heard: now, still: 0, stood: false, tyre: this.tyres.get(c.name) }));
    if (now - v.heard > 2000) { v.watched = false; v.still = 0; }
    v.heard = now;
    if (kmh > 3) v.still = 0; else if (now - (v.still ||= now) >= STOOD) v.stood = true;
  }

  /**
   * The starting order is read off the grid itself: no laps done, and every car standing where it stood in the picture before. That holds
   * for a reversed grid and for a penalty too. A car still loading has no place yet, so there is no order until it has.
   */
  private start(n: Note, on: Car[], places: Map<string, number>, now: number) {
    const cars = on.filter((c) => !c.pit).map((c) => ({ c, s: places.get(c.name) ?? 0 }));
    if (on.some((c) => c.laps > 0) || (this.was.size && now - this.wasAt < APART)) return;
    const was = this.was; this.was = new Map(cars.map(({ c, s }) => [c.name, s])); this.wasAt = now;
    const moved = cars.some(({ c, s }) => was.has(c.name) && Math.abs(was.get(c.name)! - s) > STILL);
    if (!was.size || moved || cars.length < 2) return; // moving: they're off, and the last order stands
    // The grid is just behind the line, or astride it.
    if (!cars.every(({ c, s }) => was.has(c.name) && s !== 0 && (s > 0.8 || s < 0.1))) { n.grid = null; return; }
    const row = cars.map(({ c, s }) => ({ name: c.name, at: s > 0.5 ? s - 1 : s })).sort((a, b) => b.at - a.at), level = (i: number) => !!row[i] && !!row[i + 1] && row[i].at - row[i + 1].at < STILL / 2;
    n.grid = Object.fromEntries(row.flatMap((r, i) => (level(i) || level(i - 1) ? [] : [[r.name, i + 1]])));
    this.visits.clear();
    for (const c of on) { n.made[c.name] = [0, 0, c.stops]; if (c.pit) this.visits.set(c.name, { own: true, watched: true, heard: now, still: 0, stood: false }); }
  }
}
