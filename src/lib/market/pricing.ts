// Paddock Market prices: how likely each finishing order is, from ELO plus recent form. No AI, only arithmetic. Pure, shared by the bot, the site and tests.
//
// Plackett-Luce: every driver has a strength, score = a x ELO + b x form. The winner is drawn in proportion to exp(score), then second place from
// who is left, and so on. a and b are chosen again after every race, by which pair would have explained all the races before it best.
// The front of the field turned out to be more predictable than the rest of it: priced alike, favourites given 27% won 47% of the time. So the
// first three places are drawn with every score multiplied by `front`, chosen the same way. tests/market-pricing.test.ts has the figures.
import { replay, type EloRace } from '../elo';

export type Weights = { a: number; b: number; /** How much sharper the first three places are. */ front: number };
/** One past race with what was known going into it. */
export type Known = { race: EloRace; field: string[]; elo: number[]; form: number[]; place: number[] };
export type Driver = { elo: number; form: number; races: number };

const OUT = 999, LAST = 5, DECAY = 0.7;
/** The weights that may be chosen. A grid, so a strange run of results can only ever move prices so far. */
export const GRID = [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5].flatMap((a) => [0, 0.5, 1, 1.5, 2, 3].map((b) => ({ a, b })));
export const FRONTS = [1, 1.25, 1.5, 1.75, 2, 2.5], FRONT = 3;
/** Used until there are enough races to choose from. */
export const START: Weights = { a: 0.5, b: 1, front: 1.5 }, MIN_RACES = 20;

/** Average share of the field beaten in the last five races, -1 to 1. Newer races count more, and little history pulls it to 0. */
export function formOf(marks: number[]): number {
  const h = marks.slice(-LAST);
  let top = 0, bottom = 1;
  h.forEach((m, i) => { const w = DECAY ** (h.length - 1 - i); top += w * m; bottom += w; });
  return top / bottom;
}

/** Every race with the ratings and form going into it, and where everyone stands now. */
export function study(races: EloRace[]): { known: Known[]; now: Map<string, Driver> } {
  const marks = new Map<string, number[]>(), known: Known[] = [];
  const end = replay(races, (race, before) => {
    const field = Object.keys(race.results), place = field.map((d) => (race.results[d] === 'DNF' ? OUT : (race.results[d] as number)));
    known.push({ race, field, place, elo: field.map((d) => (before.get(d)! - 1500) / 100), form: field.map((d) => formOf(marks.get(d) ?? [])) });
    field.forEach((d, i) => {
      let beat = 0;
      place.forEach((p, k) => { if (k !== i) beat += place[i] < p ? 1 : place[i] === p ? 0.5 : 0; });
      marks.set(d, [...(marks.get(d) ?? []), (beat / (field.length - 1)) * 2 - 1]);
    });
  });
  return { known, now: new Map([...end].map(([d, x]) => [d, { elo: (x.rating - 1500) / 100, form: formOf(marks.get(d)!), races: x.races }])) };
}

type Two = Pick<Weights, 'a' | 'b'>;
export const score = (w: Two, d?: Pick<Driver, 'elo' | 'form'>) => (d ? w.a * d.elo + w.b * d.form : 0); // a new driver is average
export const scoresOf = (w: Two, k: Known) => k.elo.map((e, i) => w.a * e + w.b * k.form[i]);

/** How badly these scores explain a race's first `places` finishers (lower is better). Retirements only count as behind the finishers. */
export function misfit(k: Known, scores: number[], places = Infinity): number {
  const s = scores.map(Math.exp), order = k.place.map((p, i) => ({ p, i })).filter((x) => x.p < OUT).sort((x, y) => x.p - y.p).slice(0, places);
  let left = s.reduce((t, x) => t + x, 0), out = 0;
  for (const { i } of order) { out -= Math.log(s[i] / left); left = Math.max(1e-12, left - s[i]); }
  return out;
}
const lowest = <T>(list: T[], cost: (x: T) => number) => { let best = list[0], low = Infinity; for (const x of list) { const c = cost(x); if (c < low) { low = c; best = x; } } return best; };
/** The weights that explain these races best. */
export function fit(known: Known[]): Weights {
  if (known.length < MIN_RACES) return START;
  const sum = (f: (k: Known) => number) => known.reduce((t, k) => t + f(k), 0);
  const w = lowest(GRID, (g) => sum((k) => misfit(k, scoresOf(g, k))));
  // (front - 1) squared keeps it near 1 unless the results insist.
  return { ...w, front: lowest(FRONTS, (f) => (f - 1) ** 2 + sum((k) => misfit(k, scoresOf(w, k).map((x) => x * f), FRONT))) };
}

export function winChances(scores: number[], front = 1): number[] {
  const e = scores.map((x) => Math.exp(x * front)), t = e.reduce((x, y) => x + y, 0);
  return e.map((x) => x / t);
}
/** Chance of each driver finishing in the first three. */
export function podiumChances(scores: number[], front = 1): number[] {
  if (scores.length <= FRONT) return scores.map(() => 1);
  const p = winChances(scores, front), out = [...p];
  for (let i = 0; i < p.length; i++) for (let j = 0; j < p.length; j++) {
    if (j === i) continue;
    const two = p[i] * (p[j] / (1 - p[i]));
    out[j] += two;
    for (let k = 0; k < p.length; k++) if (k !== i && k !== j) out[k] += two * (p[k] / (1 - p[i] - p[j]));
  }
  return out.map((x) => Math.min(1, x));
}
/** Chance that the first finishes ahead of the second, front or no front. */
export const aheadChance = (a: number, b: number) => 1 / (1 + Math.exp(b - a));

// ---------- Retirements ----------
// The results only say who retired, not why, and nothing before a race says who will. So this is the usual share of the field, not a model.
export type Outs = { rate: number; tight: number };
/** The usual share of starters who retire: this season's races, leaning on what is normal for the league (12%) while there are few. */
export function outsRate(races: Pick<EloRace, 'results'>[], usual = 0.12, weight = 60): Outs {
  let out = usual * weight, all = weight;
  for (const r of races) for (const p of Object.values(r.results)) { all++; if (p === 'DNF') out++; }
  return { rate: out / all, tight: 8 };
}

// ---------- Simulated races ----------
export type Random = () => number;
export function random(seed: number): Random {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** How many of `n` retire, drawn so that some races are carnage and some are clean (a beta-binomial). */
function drawOuts(n: number, o: Outs, r: Random) {
  let hot = o.rate * o.tight, cold = (1 - o.rate) * o.tight, out = 0;
  for (let i = 0; i < n; i++) { if (r() < hot / (hot + cold)) { out++; hot++; } else cold++; }
  return out;
}
/** Many runs of one race. place[run * drivers + i] is where driver i came (1 is first); the last `outs[run]` places retired. */
export type Runs = { drivers: string[]; n: number; place: Uint8Array; outs: Uint8Array };

/**
 * Order of one race into `order`. The first three are picked one at a time with the sharper pulls; the rest by the smallest of -log(u) / strength,
 * which is the same draw as picking them one at a time.
 */
export function drawOrder(pull: Float64Array, sharp: Float64Array, n: number, r: Random, keys: Float64Array, order: Uint8Array) {
  const left = keys; // borrowed: 1 while a driver is still to be placed
  let total = 0, done = 0;
  for (let i = 0; i < n; i++) { left[i] = 1; total += sharp[i]; }
  const a = Math.min(FRONT, n), taken = [-1, -1, -1];
  for (; done < a; done++) {
    let u = r() * total, pick = -1;
    for (let i = 0; i < n; i++) if (left[i]) { pick = i; u -= sharp[i]; if (u < 0) break; }
    left[pick] = 0; total = Math.max(1e-300, total - sharp[pick]); taken[done] = pick; order[done] = pick;
  }
  let c = 0;
  for (let i = 0; i < n; i++) {
    if (i === taken[0] || i === taken[1] || i === taken[2]) continue;
    const k = -Math.log(r() || 1e-12) / pull[i];
    let j = c++;
    while (j > 0 && keys[j - 1] > k) { keys[j] = keys[j - 1]; order[a + j] = order[a + j - 1]; j--; }
    keys[j] = k; order[a + j] = i;
  }
}
export function simulate(drivers: string[], scores: number[], front: number, outs: Outs, n: number, r: Random): Runs {
  const m = drivers.length, place = new Uint8Array(n * m), gone = new Uint8Array(n);
  const pull = Float64Array.from(scores, Math.exp), sharp = Float64Array.from(scores, (s) => Math.exp(s * front)), keys = new Float64Array(m), order = new Uint8Array(m);
  for (let run = 0; run < n; run++) {
    drawOrder(pull, sharp, m, r, keys, order);
    for (let k = 0; k < m; k++) place[run * m + order[k]] = k + 1;
    gone[run] = Math.min(m - 1, drawOuts(m, outs, r));
  }
  return { drivers, n, place, outs: gone };
}
