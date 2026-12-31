// The background of a story: where somebody stood in the championship, how he finished and how long his contract runs, at the moment it happened.
// The bot works it out once and keeps it with the story, so an old post never changes. Nothing in here that isn't on the site already. Pure.
import { ahead, finish, type Finish, type Grid, type League, type RoundFacts } from './grid';

/** A name and how many points he is away. */
type Gap = [name: string, points: number];
export type DriverFacts = {
  is: 'driver'; season: number; name: string; team?: string; league: League; reserve?: true;
  /** The round it is about. */ place?: Finish; /** It had two sprints, and that was the better one. */ two?: true; before?: Finish;
  /** The championship. `lead`: whoever leads it, or for the leader himself whoever is second. */ pos?: number; pts?: number; lead?: Gap; up?: Gap;
  wins?: number; pods?: number; starts?: number; /** How the last three rounds went, the oldest first, if he finished them all. */ form?: number[]; /** His best result of the season. */ best?: [place: number, track: string];
  mate?: [name: string, place: Finish]; duel?: [me: number, them: number];
  left?: number; next?: [track: string, date: string]; /** The last season of his contract, and his team for next season. */ until?: number; future?: string;
};
export type TeamFacts = {
  is: 'team'; season: number; team: string; league: League; pos?: number; pts?: number; lead?: Gap; up?: Gap; down?: Gap; drivers?: string[]; /** How they finished in the round it is about. */ got?: [name: string, place: Finish][]; two?: true;
  /** Who has signed for next season's race seats. */ signed?: string[]; /** Who scored the points, if nobody else drove for them and neither of the two drove for anybody else. */ split?: [name: string, points: number][]; left?: number; next?: [track: string, date: string];
};
export type PairFacts = { is: 'pair'; season: number; a: DriverFacts; b: DriverFacts; /** Rounds each of them finished ahead of the other. */ duel: [number, number] };
/** Goes up when the facts of old stories have to be worked out again. */
export const FACTS = 3;
export type Facts = { driver?: DriverFacts; team?: TeamFacts; /** The driver a boss was asked about. */ about?: DriverFacts; pair?: PairFacts };

/** The rounds of a league that are over. `at`: the day it happened. If a round has been raced since, what the table says now wasn't true then. */
const raced = (g: Grid, l: League) => g.rounds.filter((r) => r.league === l && r.races.length).sort((a, b) => a.round - b.round);
const fresh = (g: Grid, l: League, at?: string) => { const last = raced(g, l).at(-1), day = last && g.races.find((r) => r.round === last.round)?.date; return !at || !day || at >= day; };
/** Nobody came, went or signed since that day, so what the contracts say now was true then. */
const still = (g: Grid, of: (m: NonNullable<Grid['moves']>[number]) => boolean, at?: string) => !at || !(g.moves ?? []).some((m) => m.date > at && of(m));
const later = (g: Grid, l: League) => { const last = raced(g, l).at(-1)?.round ?? 0, all = g.races.filter((r) => r.round > last).sort((a, b) => a.round - b.round); return { left: all.length, ...(all[0]?.track ? { next: [all[0].track, all[0].date] as [string, string] } : {}) }; };
const beat = (rounds: RoundFacts[], a: string, b: string): [number, number] => { const n: [number, number] = [0, 0]; for (const r of rounds) { const w = ahead(r, a, b); if (w === a) n[0]++; else if (w === b) n[1]++; } return n; };

const form = (p: Finish[]) => { const l = p.slice(-3).filter((x): x is number => x !== 'DNF'); return l.length === 3 ? { form: l } : {}; };
/** Who scored what for a team. Only when it adds up, so nobody gets somebody else's points. */
function split(g: Grid, l: League, team: string, pts: number): { split?: [string, number][] } {
  const drove = new Map<string, Set<string>>(); for (const r of raced(g, l)) for (const x of r.races) for (const [k, t] of Object.entries(x.team)) drove.set(k, (drove.get(k) ?? new Set()).add(t));
  const own = [...drove].filter(([, t]) => t.has(team)), all = own.map(([k]) => [g.racers.find((r) => r.key === k)?.name ?? k, g.table[l].find((x) => x.key === k)?.pts ?? 0] as [string, number]).sort((a, b) => b[1] - a[1]);
  return own.length === 2 && own.every(([, t]) => t.size === 1) && Math.abs(all[0][1] + all[1][1] - pts) < .01 ? { split: all } : {};
}
export function driverFacts(g: Grid, key: string, league?: League, round?: number, at?: string): DriverFacts | undefined {
  const who = g.racers.find((r) => r.key === key); if (!who) return undefined;
  const l = league ?? who.seats[0]?.league ?? 'L1', seat = who.seats.find((s) => s.league === l) ?? who.seats[0], all = raced(g, l), name = (k: string) => g.racers.find((r) => r.key === k)?.name ?? k, r = round === undefined ? undefined : all.find((x) => x.round === round), last = r && all.filter((x) => x.round < r.round).at(-1);
  const t = g.table[l] ?? [], i = t.findIndex((x) => x.key === key), me = t[i], places = all.map((x) => finish(x, key)).filter((p): p is Finish => p !== undefined), every = all.flatMap((x) => x.races.map((y) => y.place[key])).filter((p): p is number => typeof p === 'number');
  const team = r?.races.map((x) => x.team[key]).find(Boolean) ?? seat?.team, mate = r && team ? [...new Set(r.races.flatMap((x) => Object.keys(x.team).filter((k) => k !== key && x.team[k] === team)))][0] : undefined, theirs = r && mate ? finish(r, mate) : undefined, both = mate ? beat(all.filter((x) => x.races.some((y) => y.team[key] === team && y.team[mate] === team)), key, mate) : undefined;
  const top = all.flatMap((x) => { const p = finish(x, key); return typeof p === 'number' && x.track ? [[p, x.track] as [number, string]] : []; }).sort((a, b) => a[0] - b[0])[0];
  return {
    is: 'driver', season: g.season, name: who.name, ...(team ? { team } : {}), league: l, ...(seat && seat.role !== 'main' ? { reserve: true as const } : {}), ...(r && finish(r, key) !== undefined ? { place: finish(r, key), ...(r.races.length > 1 ? { two: true as const } : {}) } : {}), ...(last && finish(last, key) !== undefined ? { before: finish(last, key) } : {}),
    ...(me && fresh(g, l, at) ? { pos: i + 1, pts: me.pts, ...(i ? { lead: [name(t[0].key), t[0].pts - me.pts] as Gap, up: [name(t[i - 1].key), t[i - 1].pts - me.pts] as Gap } : t[1] ? { lead: [name(t[1].key), me.pts - t[1].pts] as Gap } : {}), wins: every.filter((p) => p === 1).length, pods: every.filter((p) => p <= 3).length, starts: places.length, ...form(places), ...(top ? { best: top } : {}), ...later(g, l) } : {}),
    ...(mate && theirs !== undefined ? { mate: [name(mate), theirs] as [string, Finish] } : {}), ...(both && both[0] + both[1] ? { duel: both } : {}), ...(still(g, (m) => m.key === key, at) ? { ...(who.until ? { until: who.until } : {}), ...(who.next ? { future: who.next } : {}) } : {}),
  };
}
export function teamFacts(g: Grid, team: string, round?: number, at?: string): TeamFacts | undefined {
  const l = g.teams.find((t) => t.name === team)?.league; if (!l) return undefined;
  const w = g.works?.[l] ?? [], i = w.findIndex((x) => x.name === team), me = w[i], r = round === undefined ? undefined : raced(g, l).find((x) => x.round === round), name = (k: string) => g.racers.find((x) => x.key === k)?.name ?? k;
  const got = r ? [...new Set(r.races.flatMap((x) => Object.keys(x.team).filter((k) => x.team[k] === team)))].flatMap((k) => { const p = finish(r, k); return p === undefined ? [] : [[name(k), p] as [string, Finish]]; }).sort((a, b) => (a[1] === 'DNF' ? 99 : a[1]) - (b[1] === 'DNF' ? 99 : b[1])) : [];
  return {
    is: 'team', season: g.season, team, league: l, ...(me && fresh(g, l, at) ? { pos: i + 1, pts: me.pts, ...(i ? { lead: [w[0].name, w[0].pts - me.pts] as Gap, up: [w[i - 1].name, w[i - 1].pts - me.pts] as Gap } : {}), ...(w[i + 1] ? { down: [w[i + 1].name, me.pts - w[i + 1].pts] as Gap } : {}), ...split(g, l, team, me.pts), ...later(g, l) } : {}),
    ...(still(g, (m) => m.team === team, at) ? { drivers: g.racers.filter((x) => x.seats.some((s) => s.team === team && s.role === 'main')).map((x) => x.name), signed: g.racers.filter((x) => x.next === team && x.nextMain).map((x) => x.name) } : {}), ...(got.length ? { got, ...(r!.races.length > 1 ? { two: true as const } : {}) } : {}),
  };
}
export function pairFacts(g: Grid, a: string, b: string, l: League, round?: number, at?: string): PairFacts | undefined {
  const x = driverFacts(g, a, l, round, at), y = driverFacts(g, b, l, round, at); return x && y ? { is: 'pair', season: g.season, a: x, b: y, duel: beat(raced(g, l), a, b) } : undefined;
}
