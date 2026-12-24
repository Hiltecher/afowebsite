// What the driver pages add to the career record: form, best tracks, the rating line and the head to head file. Read from the sheet at build time.
import rivalries from '../../data/rivalries.json';
import { getRaces } from '../careers';
import { aliases, leagueName, SEASON } from '../contracts';
import { canon } from '../elo';
import { getHistory } from '../history';
import { helmetOf } from '../helmets';
import { person } from '../people';
import { getProfiles, textOn, type DriverProfile } from '../profiles';
import { canonTeam } from '../rivalries';
import { getEloTable, slug, teamColor } from '../sheet';
import { bestTracks, form, ratingSteps, runs, strays, when, where, type Form, type Run, type Step, type Track } from './form';
import type { Book, Person } from './duel';

/** The colours a driver's page uses: their team's, or their league's while they have none. */
export const colorsOf = (d: DriverProfile) => { const color = d.team ? d.color : d.league === 'L1' ? '#ff0000' : '#00ffb7'; return { color, on: d.team ? d.textOn : ('ink' as const) }; };

let ratings: Promise<Map<string, Step[]> | null> | undefined;
/** Rating before and after every race. Null unless the replay ends on the ELO tab's own ratings. */
const getRatings = () => (ratings ??= (async () => {
  const [src, elo] = await Promise.all([getRaces(), getEloTable()]);
  if (!src || !elo) return null;
  const steps = ratingSteps(src.raw), off = strays(steps, elo);
  if (off.length) console.warn(`[drivers] rating lines left out: the replay does not match the sheet for ${off.length} driver(s), e.g. ${off.slice(0, 3).map((d) => d.name).join(', ')}`);
  return off.length ? null : steps;
})());

export type DriverStory = { runs: Run[]; form: Form | null; tracks: Track[]; steps: Step[] };
export async function driverStory(name: string): Promise<DriverStory | null> {
  const [src, all] = await Promise.all([getRaces(), getRatings()]);
  if (!src) return null;
  const mine = runs(src.log, person(name)), latest = Math.max(0, ...src.log.filter((r) => r.season === SEASON).map((r) => r.round ?? 0));
  // Someone the ELO tab still has under two names has two ratings, so no single line.
  const keys = [...(all?.keys() ?? [])].filter((k) => person(k) === person(name));
  return { runs: mine, form: form(mine, SEASON, latest), tracks: bestTracks(mine), steps: keys.length === 1 ? all!.get(keys[0])! : [] };
}

let book: Promise<Book> | undefined;
/** Everyone on the grid or on record, and every race with its finishing order. Served as /drivers/results.json. */
export const getBook = () => (book ??= build());
async function build(): Promise<Book> {
  const [src, profiles, elo, history] = await Promise.all([getRaces(), getProfiles(), getEloTable(), getHistory()]);
  const log = src?.log ?? [], people = new Map<string, Person>(), rating = new Map((elo ?? []).map((e) => [canon(e.name), e.rating])), legends = new Set((history?.drivers ?? []).filter((d) => d.legend).map((d) => d.id));
  const starts = new Map<string, number>(), last = new Map<string, { name: string; team: string; season: number }>();
  for (const r of log) for (const [k, d] of Object.entries(r.drivers)) { starts.set(k, (starts.get(k) ?? 0) + 1); last.set(k, { name: d.name, team: canonTeam(d.team), season: r.season }); }
  for (const d of profiles?.drivers ?? []) {
    const k = person(d.name), { color, on } = colorsOf(d), pts: Person['pts'] = {};
    if (people.has(k)) continue;
    for (const e of d.entries) if (e.rounds.some((r) => r.ran)) pts[e.league] = e.rounds.map((r) => (r.ran ? r.pts : null));
    people.set(k, { id: d.id, name: d.name, sub: d.team || `Free agent, ${leagueName(d.league)}`, team: d.team, color, ink: on === 'ink', helmet: helmetOf(d).small, page: `/drivers/${d.id}`, elo: d.rating, races: starts.get(k) ?? 0, ...(Object.keys(pts).length ? { pts } : {}) });
  }
  for (const [k, x] of last) {
    if (people.has(k)) continue;
    const id = slug(x.name), color = teamColor(x.team);
    people.set(k, { id, name: x.name, sub: `${x.team ? `${x.team}, ` : ''}Season ${x.season}`, team: '', color, ink: textOn(color) === 'ink', helmet: helmetOf({ name: x.name, team: x.team, league: 'L1', number: '' }).small, page: legends.has(id) ? `/history/drivers/${id}` : undefined, elo: rating.get(k), races: starts.get(k)! });
  }
  const order = [...people].sort((a, b) => a[1].name.localeCompare(b[1].name)), at = new Map(order.map(([k], i) => [k, i]));
  return {
    season: SEASON, people: order.map(([, p]) => p),
    races: log.map((r) => ({ s: r.season, l: r.league, n: where(r), w: when(r), ...(r.season === SEASON && r.round ? { u: `/results/${r.round}` } : {}), f: Object.entries(r.drivers).flatMap(([k, d]) => [at.get(k)!, d.pos === 'DNF' ? 0 : d.pos]) })),
    rivals: rivalries.map((r) => [canonTeam(r.teams[0]), canonTeam(r.teams[1]), r.id, r.title]),
    also: Object.fromEntries(Object.entries(aliases).flatMap(([name, old]) => { const p = people.get(person(name)); return p ? old.map((o) => [slug(o), p.id]).filter(([o, id]) => o !== id) : []; })),
  };
}
