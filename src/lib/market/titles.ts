// Who wins the season: plays out the rounds still to come, many times. Pure. Used for the market's title prices; a title calculator can use it as it is.
import { drawOrder, random, type Outs, type Random, type Runs } from './pricing';

export type Scale = { feature: number[]; sprint: number[] };
export type Racer = { key: string; team: string; pts: number; wins: number; score: number; /** How often they turn up, 0 to 1. */ starts: number };
export type SeasonInput = {
  racers: Racer[];
  /** Points each team has now. */
  teams: Record<string, number>;
  /** Races each team has won so far. */
  teamWins?: Record<string, number>;
  /** Races still to come, in order: 'feature' or 'sprint' for each. */
  races: (keyof Scale)[];
  scale: Scale; front: number; outs: Outs; n: number; seed: number;
  /** Runs already made for the first of these races, so that both agree on who won them. */
  first?: Runs[];
  /** How far a driver's true pace may be from what we think, for the whole of a run. */
  doubt?: number;
};
/** Winner of each run, as an index into `drivers` and `teams`. */
export type SeasonRuns = { drivers: string[]; teams: string[]; n: number; driver: Uint8Array; team: Uint8Array };
/** Found by replaying mini-seasons (tests/market-pricing.test.ts): without it, leaders were backed too heavily. */
export const DOUBT = 0.3;

const normal = (r: Random) => Math.sqrt(-2 * Math.log(r() || 1e-12)) * Math.cos(2 * Math.PI * r());

export function playSeason(x: SeasonInput): SeasonRuns {
  const m = x.racers.length, teams = [...new Set([...Object.keys(x.teams), ...x.racers.map((d) => d.team)])], r = random(x.seed), doubt = x.doubt ?? DOUBT;
  const teamOf = x.racers.map((d) => teams.indexOf(d.team)), driver = new Uint8Array(x.n), team = new Uint8Array(x.n);
  const pts = new Float64Array(m), tp = new Float64Array(teams.length), pull = new Float64Array(m), sharp = new Float64Array(m), here = new Float64Array(m), hereSharp = new Float64Array(m), who = new Uint8Array(m), keys = new Float64Array(m), order = new Uint8Array(m);
  const firsts = (x.first ?? []).map((f) => ({ f, at: x.racers.map((d) => f.drivers.indexOf(d.key)) }));
  // Level on points, most wins takes it: each win adds a sliver far smaller than half a point. A power of two, so that equal sums stay equal.
  const WIN = 2 ** -12, table = x.races.map((k) => x.scale[k]);
  for (let run = 0; run < x.n; run++) {
    for (let i = 0; i < m; i++) { pts[i] = x.racers[i].pts + WIN * x.racers[i].wins; const s = x.racers[i].score + doubt * normal(r); pull[i] = Math.exp(s); sharp[i] = Math.exp(s * x.front); }
    for (let t = 0; t < teams.length; t++) tp[t] = (x.teams[teams[t]] ?? 0) + WIN * (x.teamWins?.[teams[t]] ?? 0);
    for (let k = 0; k < table.length; k++) {
      const add = (i: number, place: number) => { const p = table[k][place] ?? 0; pts[i] += p + (place === 1 ? WIN : 0); tp[teamOf[i]] += p + (place === 1 ? WIN : 0); };
      const known = firsts[k];
      if (known) {
        const { f, at } = known, size = f.drivers.length;
        for (let i = 0; i < m; i++) if (at[i] >= 0) { const place = f.place[run * size + at[i]]; if (place <= size - f.outs[run]) add(i, place); }
        continue;
      }
      let c = 0;
      for (let i = 0; i < m; i++) if (r() < x.racers[i].starts) { here[c] = pull[i]; hereSharp[c] = sharp[i]; who[c++] = i; }
      drawOrder(here, hereSharp, c, r, keys, order);
      // Points only go to finishers. The share that retires is spread over the back of the field, as in the race runs.
      const finish = c - Math.round(c * x.outs.rate * 2 * r());
      for (let q = 0; q < finish; q++) add(who[order[q]], q + 1);
    }
    driver[run] = top(pts, r); team[run] = top(tp, r);
  }
  return { drivers: x.racers.map((d) => d.key), teams, n: x.n, driver, team };
}
/** The highest. Level on wins as well has no rule, so those runs are shared out evenly. */
function top(v: Float64Array, r: Random) { let a = 0, same = 1; for (let i = 1; i < v.length; i++) { if (v[i] > v[a]) { a = i; same = 1; } else if (v[i] === v[a] && r() < 1 / ++same) a = i; } return a; }
/** Who has won the season: most points, then most race wins. More than one name back means they are level on both, and somebody has to decide. */
export function champions<T extends { pts: number; wins: number }>(table: T[]): T[] {
  const pts = Math.max(...table.map((x) => x.pts)), level = table.filter((x) => x.pts === pts), wins = Math.max(...level.map((x) => x.wins));
  return level.filter((x) => x.wins === wins);
}
/** Share of runs each name won. */
export function shares(names: string[], winners: Uint8Array): Map<string, number> {
  const c = new Array<number>(names.length).fill(0);
  for (const w of winners) c[w]++;
  return new Map(names.map((k, i) => [k, c[i] / winners.length]));
}
