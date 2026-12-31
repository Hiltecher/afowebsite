// Driver rivalries: who is really fighting whom, worked out from the results. No list to keep up: the pairs change by themselves as the season goes.
// A pair counts when both race in the same league now and have met often enough. The closer the score, the finishes and the points, the higher it comes.
import { canon } from './elo';
import type { TeamRace } from './sheet';

type Pos = number | 'DNF';
export type Who = { key: string; name: string; team: string; league: 'L1' | 'L2'; /** His place and points in that league's championship. */ pos: number | null; pts: number };
export type Met = { season: number; league: 'L1' | 'L2'; label: string; a: Pos; b: Pos; won: 'a' | 'b' | null };
export type DriverRivalry = { a: Who; b: Who; met: Met[]; now: { a: number; b: number }; all: { a: number; b: number }; mates: boolean; says: string };

export const rivalKey = (name: string) => canon(name).replace(/ /g, '-');
/** Every race two drivers both started, oldest first. Both out: nobody finished ahead. */
export function meetings(log: TeamRace[], a: string, b: string): Met[] {
  const x = a.replace(/-/g, ' '), y = b.replace(/-/g, ' '), n = (p: Pos) => (p === 'DNF' ? Infinity : p);
  return log.flatMap((r) => { const p = r.drivers[x]?.pos, q = r.drivers[y]?.pos; return p === undefined || q === undefined ? [] : [{ season: r.season, league: r.league, label: r.label, a: p, b: q, won: n(p) < n(q) ? 'a' as const : n(q) < n(p) ? 'b' as const : null }]; });
}
const score = (m: Met[]) => ({ a: m.filter((x) => x.won === 'a').length, b: m.filter((x) => x.won === 'b').length });
const pts = (n: number) => `${n} point${n === 1 ? '' : 's'}`;
/** One plain sentence: who leads this season, and how far apart they are in the championship. */
export function sentence(a: Who, b: Who, now: { a: number; b: number }): string {
  const lead = now.a === now.b ? `Level at ${now.a} each this season` : `${now.a > now.b ? a.name : b.name} leads this season`, d = Math.abs(a.pts - b.pts), near = a.pos !== null && b.pos !== null && a.league === b.league;
  return `${lead}${near ? (d === 0 ? ', and level on points' : `, with ${pts(d)} between them in the championship`) : ''}.`;
}
/** The best few in a league. Nobody appears twice, so it doesn't turn into one driver's page. */
export function driverRivalries(log: TeamRace[], drivers: Who[], league: 'L1' | 'L2', season: number, top = 3, min = 4): DriverRivalry[] {
  const here = drivers.filter((d) => d.league === league), found: { r: DriverRivalry; rank: number }[] = [], this_ = log.filter((r) => r.season === season && r.league === league);
  here.forEach((a, i) => here.slice(i + 1).forEach((b) => {
    const m = meetings(this_, a.key, b.key); if (m.length < min) return;
    const now = score(m), decided = now.a + now.b; if (!decided) return;
    const both = m.filter((x) => typeof x.a === 'number' && typeof x.b === 'number'), gap = both.length ? both.reduce((t, x) => t + Math.abs((x.a as number) - (x.b as number)), 0) / both.length : 12;
    const even = 1 - Math.abs(now.a - now.b) / decided, apart = a.pos !== null && b.pos !== null ? Math.abs(a.pos - b.pos) : 12, front = 1 / (1 + Math.min(a.pos ?? 30, b.pos ?? 30) / 6);
    const [x, y] = (a.pos ?? 99) <= (b.pos ?? 99) ? [a, b] : [b, a], met = meetings(log, x.key, y.key), s = score(meetings(this_, x.key, y.key));
    found.push({ rank: 2 * even - gap / 8 - apart / 8 + Math.min(m.length, 8) / 8 + front, r: { a: x, b: y, met, now: s, all: score(met), mates: a.team === b.team, says: sentence(x, y, s) } });
  }));
  const used = new Set<string>(), out: DriverRivalry[] = [];
  for (const { r } of found.sort((p, q) => q.rank - p.rank || p.r.a.key.localeCompare(q.r.a.key))) { if (out.length >= top) break; if (used.has(r.a.key) || used.has(r.b.key)) continue; used.add(r.a.key).add(r.b.key); out.push(r); }
  return out;
}
/** What the "any two drivers" picker needs: everyone racing now, and every race with their finishes by number. */
export function pickerData(log: TeamRace[], drivers: Who[]) {
  const at = new Map(drivers.map((d, i) => [d.key.replace(/-/g, ' '), i]));
  return { drivers: drivers.map(({ key, name, team, league }) => ({ key, name, team, league })), races: log.map((r) => ({ s: r.season, l: r.league, t: r.label, p: Object.fromEntries(Object.entries(r.drivers).flatMap(([k, d]) => (at.has(k) ? [[at.get(k)!, d.pos === 'DNF' ? 0 : d.pos]] : []))) })).filter((r) => Object.keys(r.p).length > 1) };
}
