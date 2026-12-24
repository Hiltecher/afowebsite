// A driver's form, best tracks and rating line, from the race log. Pure: tests/driver-page.test.ts covers it.
// Every sentence is picked by a fixed rule and only says what the results say. "Starts" are the driver's own races, so a missed one never counts.
import { circuit, place } from '../circuits';
import { canon, replay, type EloRace } from '../elo';
import type { Result } from '../score';
import type { TeamRace } from '../sheet';

/** Races in the order they were run. Both leagues race the same evening, League 1 first. Older archives without round numbers keep the sheet's order. */
export function inRaceOrder(log: TeamRace[]): TeamRace[] {
  const loose = new Set(log.filter((r) => r.round === null).map((r) => r.season));
  return log.map((r, i) => ({ r, i, round: loose.has(r.season) ? 0 : r.round! }))
    .sort((a, b) => a.r.season - b.r.season || a.round - b.round || a.r.league.localeCompare(b.r.league) || a.i - b.i).map((x) => x.r);
}

/** One race a driver started. `i` is its place in the ordered log. */
export type Run = { i: number; season: number; league: 'L1' | 'L2'; round: number | null; label: string; session: string; circuit: string | null; pos: Result };
export const runs = (log: TeamRace[], key: string): Run[] => log.flatMap((r, i) => {
  const me = r.drivers[key];
  return me ? [{ i, season: r.season, league: r.league, round: r.round, label: r.label, session: r.session, circuit: circuit(r), pos: me.pos }] : [];
});

type Named = Pick<TeamRace, 'label' | 'season' | 'league' | 'round' | 'session'>;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** "Silverstone", or "German GP" where the record only has the country. */
export const where = (r: Named) => cap(place(r));
/** "Season 4, Round 9, Sprint 2". The league is named from Season 5, the first with two. */
export const when = (r: Named, season = true) => {
  const s = /SPRINT\s*(\d)/i.exec(r.session), d = /^R(\d)$/.exec(r.session);
  return [season ? `Season ${r.season}` : '', r.round ? `Round ${r.round}` : '', s ? `Sprint ${s[1]}` : d ? `Race ${d[1]}` : r.session === 'Final' ? 'Final' : '', r.season >= 5 ? `League ${r.league[1]}` : ''].filter(Boolean).join(', ');
};

const finishes = (rs: Run[]) => rs.map((r) => r.pos).filter((p): p is number => p !== 'DNF');
/** One decimal, the same number the page shows, so a comparison never contradicts what is on screen. */
export const average = (ps: number[]) => (ps.length ? Math.round((ps.reduce((a, b) => a + b, 0) / ps.length) * 10) / 10 : null);
const of = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const atEach = (n: number, all: number) => (n === all ? `at all ${n} starts so far` : `at each of the last ${n} starts`);

export type Form = { now: boolean; last: Run[]; head: string | null; lines: string[] };
export const SHOWN = 5;
/** The last five starts, newest first, and what they add up to. `latest` is the last round run this season. Null for someone who has never started. */
export function form(all: Run[], season: number, latest: number): Form | null {
  const last = all.slice(-SHOWN).reverse(), newest = last[0];
  if (!newest) return null;
  if (newest.season !== season) return { now: false, last, head: null, lines: [`Has not raced in Season ${season}.`] };
  const lines: string[] = [];
  if (newest.round !== null && latest - newest.round >= 2) lines.push(`Last raced in Round ${newest.round}. The season is now ${latest} rounds in.`);
  // The best thing that's true: a run of wins, podiums or top tens, otherwise a count over the last five.
  const run = (top: number) => { let n = 0; for (const r of [...all].reverse()) { if (r.pos === 'DNF' || r.pos > top) break; n++; } return n; };
  const [won, podium, ten] = [1, 3, 10].map(run), within = (top: number) => finishes(last).filter((p) => p <= top).length;
  if (won >= 2) lines.push(`A win ${atEach(won, all.length)}.`);
  else if (podium >= 2) lines.push(`On the podium ${atEach(podium, all.length)}.`);
  else if (ten >= 3) lines.push(`In the top 10 ${atEach(ten, all.length)}.`);
  else if (last.length === SHOWN && within(3)) lines.push(`${of(within(3), 'podium')} in the last ${SHOWN} starts.`);
  else if (last.length === SHOWN && within(10)) lines.push(`${of(within(10), 'top 10')} in the last ${SHOWN} starts.`);
  const out = last.filter((r) => r.pos === 'DNF').length;
  if (out >= 2) lines.push(`${out} DNFs in the last ${of(last.length, 'start')}.`);
  // Five finishes against the five before, only when all ten are from one league: 5th means something else in the other.
  const done = all.filter((r) => r.pos !== 'DNF').slice(-2 * SHOWN);
  let head: string | null = null;
  if (done.length === 2 * SHOWN && new Set(done.map((r) => r.league)).size === 1) {
    const now = average(finishes(done.slice(SHOWN)))!, was = average(finishes(done.slice(0, SHOWN)))!;
    head = was - now >= 1 ? 'Finishing higher than before' : now - was >= 1 ? 'Finishing lower than before' : 'Finishing about the same as before';
    lines.push(`Average finish ${now.toFixed(1)} over the last ${SHOWN} finishes, ${was.toFixed(1)} over the ${SHOWN} before that.`);
  }
  return { now: true, last, head, lines };
}

export type Track = { name: string; league: 'L1' | 'L2'; average: number; usual: number; runs: Run[] };
export const MIN_VISITS = 2, MIN_FINISHES = 2, BETTER_BY = 0.5;
/**
 * Tracks where a driver finishes higher than usual: a finish there on two different race nights (both sprints of one night are one good or bad
 * evening), and an average at least half a place better than over every finish in that league. The leagues are kept apart. Too little to go on, no track.
 */
export function bestTracks(all: Run[], top = 3): Track[] {
  const at = new Map<string, Run[]>();
  for (const r of all) if (r.circuit) at.set(`${r.league} ${r.circuit}`, [...(at.get(`${r.league} ${r.circuit}`) ?? []), r]);
  const usual = { L1: average(finishes(all.filter((r) => r.league === 'L1'))), L2: average(finishes(all.filter((r) => r.league === 'L2'))) };
  return [...at.values()].flatMap((rs) => {
    const ps = finishes(rs), nights = new Set(rs.filter((r) => r.pos !== 'DNF').map((r) => `${r.season}/${r.round}`)).size, avg = average(ps), u = usual[rs[0].league];
    return nights >= MIN_VISITS && ps.length >= MIN_FINISHES && avg !== null && u !== null && u - avg >= BETTER_BY - 1e-9 ? [{ name: cap(rs[0].circuit!), league: rs[0].league, average: avg, usual: u, runs: rs }] : [];
  }).sort((a, b) => a.average - b.average || finishes(b.runs).length - finishes(a.runs).length || a.name.localeCompare(b.name)).slice(0, top);
}

export type Step = { i: number; before: number; after: number };
/** Everyone's rating before and after each of their races, from the same replay as the ELO page. `log` is in race order, with names as the sheet has them. */
export function ratingSteps(log: TeamRace[]): Map<string, Step[]> {
  const out = new Map<string, Step[]>(), races = log.map((r) => ({ round: r.round, league: r.league, results: Object.fromEntries(Object.entries(r.drivers).map(([k, d]) => [canon(k), d.pos])) }) as EloRace), at = new Map(races.map((r, i) => [r, i]));
  const end = replay(races, (race, before) => before.forEach((v, k) => { const mine = out.get(k) ?? [], prev = mine[mine.length - 1]; if (prev) prev.after = v; out.set(k, [...mine, { i: at.get(race)!, before: v, after: v }]); }));
  out.forEach((mine, k) => { mine[mine.length - 1].after = end.get(k)!.rating; });
  return out;
}
/** A rating as shown. The sheet keeps one decimal, so round to that first or the last digit can differ. */
export const rounded = (v: number) => Math.round(Math.round(v * 10) / 10);
/** Ratings that don't end where the sheet's own ELO tab has them. Any at all and the replay isn't shown. */
export const strays = (steps: Map<string, Step[]>, elo: { name: string; rawRating: number }[]) => elo.filter((d) => Math.abs((steps.get(canon(d.name))?.at(-1)?.after ?? Infinity) - d.rawRating) > 0.15);
