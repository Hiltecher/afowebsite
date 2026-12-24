// How good Paddock Market's prices are, measured on every race on record. For each race the weights are chosen from the races before it only.
import { describe, expect, it } from 'vitest';
import fixture from './fixtures/elo-races.json';
import { aheadChance, fit, GRID, FRONTS, MIN_RACES, misfit, outsRate, podiumChances, random, scoresOf, simulate, study, winChances } from '../src/lib/market/pricing';
import { playSeason, shares } from '../src/lib/market/titles';
import type { EloRace } from '../src/lib/elo';

const races = fixture as unknown as EloRace[], { known } = study(races), tests = known.slice(MIN_RACES).map((k, i) => ({ k, w: fit(known.slice(0, MIN_RACES + i)) }));
type Call = [said: number, came: boolean];
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
const loss = (l: Call[]) => mean(l.map(([p, y]) => -Math.log(Math.max(1e-9, y ? p : 1 - p))));
/** [said %, happened %, how many] for each band. */
const bands = (l: Call[], edges: number[]) => edges.slice(0, -1).map((lo, i) => l.filter(([p]) => p >= lo && p < edges[i + 1])).filter((q) => q.length).map((q) => [Math.round(100 * mean(q.map(([p]) => p))), Math.round(100 * mean(q.map(([, y]) => +y))), q.length]);
const near = (got: number[][], want: number[][], by = 1) => { expect(got.length).toBe(want.length); got.forEach((g, i) => { expect(Math.abs(g[0] - want[i][0])).toBeLessThanOrEqual(by); expect(Math.abs(g[1] - want[i][1])).toBeLessThanOrEqual(by); }); };

describe('prices on past races', () => {
  it('finishing ahead: says 55, 65, 75, 85, 93 and 54, 65, 77, 84, 96 happen', () => {
    const l: Call[] = [];
    for (const { k, w } of tests) { const s = scoresOf(w, k); for (let a = 0; a < s.length; a++) for (let b = a + 1; b < s.length; b++) if (k.place[a] !== k.place[b]) { const p = aheadChance(s[a], s[b]), y = k.place[a] < k.place[b]; l.push(p < 0.5 ? [1 - p, !y] : [p, y]); } }
    near(bands(l, [0.5, 0.6, 0.7, 0.8, 0.9, 1.01]), [[55, 54], [65, 65], [75, 77], [85, 84], [93, 96]]); expect(loss(l)).toBeCloseTo(0.587, 2);
  });
  it('winner: matches the first study (2.02), and drawing the front more sharply is better still (1.86)', () => {
    const at = (sharp: boolean) => mean(tests.map(({ k, w }) => misfit(k, scoresOf(w, k).map((x) => x * (sharp ? w.front : 1)), 1)));
    expect(at(false)).toBeCloseTo(2.02, 2); expect(at(true)).toBeLessThan(1.88); expect(mean(tests.map(({ k }) => Math.log(k.field.length)))).toBeCloseTo(2.707, 2);
    const l = tests.flatMap(({ k, w }) => { const first = Math.min(...k.place); return winChances(scoresOf(w, k), w.front).map((p, i): Call => [p, k.place[i] === first]); });
    near(bands(l, [0, 0.03, 0.06, 0.12, 0.2, 0.35, 1.01]), [[1, 0], [4, 4], [8, 8], [15, 16], [25, 41], [44, 44]], 2);
  });
  it('podium: well ahead of guessing, and honest across the range', () => {
    const l: Call[] = [], base: Call[] = [];
    for (const { k, w } of tests) podiumChances(scoresOf(w, k), w.front).forEach((p, i) => { l.push([p, k.place[i] <= 3]); base.push([3 / k.field.length, k.place[i] <= 3]); });
    expect(loss(l)).toBeLessThan(0.39); expect(loss(base)).toBeGreaterThan(0.48); near(bands(l, [0, 0.1, 0.2, 0.4, 0.6, 1.01]), [[5, 3], [14, 19], [28, 31], [47, 43], [77, 71]], 3);
  });
  it('the simulated races agree with the exact sums, and with the results head to head', () => {
    const { k, w } = tests[26], s = scoresOf(w, k), n = 20_000, m = s.length, r = simulate(k.field, s, w.front, { rate: 0.12, tight: 8 }, n, random(1)), win = winChances(s, w.front), pod = podiumChances(s, w.front);
    for (let i = 0; i < m; i++) { let a = 0, b = 0; for (let q = 0; q < n; q++) { if (r.place[q * m + i] === 1) a++; if (r.place[q * m + i] <= 3) b++; } expect(Math.abs(a / n - win[i])).toBeLessThan(0.012); expect(Math.abs(b / n - pod[i])).toBeLessThan(0.015); }
    expect(mean([...r.outs]) / m).toBeCloseTo(0.12, 1); expect(pod.reduce((a, b) => a + b, 0)).toBeCloseTo(3, 6);
    const l: Call[] = [];
    for (const [j, t] of tests.entries()) { const s = scoresOf(t.w, t.k), m = s.length, r = simulate(t.k.field, s, t.w.front, { rate: 0.12, tight: 8 }, 2000, random(j)); for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) if (t.k.place[a] !== t.k.place[b]) { let c = 0; for (let q = 0; q < 2000; q++) if (r.place[q * m + a] < r.place[q * m + b]) c++; const p = c / 2000, y = t.k.place[a] < t.k.place[b]; l.push(p < 0.5 ? [1 - p, !y] : [p, y]); } }
    near(bands(l, [0.5, 0.6, 0.7, 0.8, 0.9, 1.01]), [[55, 53], [65, 63], [75, 73], [85, 81], [94, 92]], 3); expect(loss(l)).toBeLessThan(0.595);
  });
  it('yes or no: retirements beat counting past races, a new winner beats its usual share', () => {
    const rec = races.filter((_, i) => i <= 30 || i >= 46), outs = (r: EloRace) => Object.values(r.results).filter((x) => x === 'DNF').length; // Season 4's sheet has no retirements
    const l: Call[] = [], base: Call[] = [];
    for (let i = 8; i < rec.length; i++) { const n = Object.keys(rec[i].results).length, r = simulate(Object.keys(rec[i].results), Array(n).fill(0), 1, outsRate(rec.slice(Math.max(0, i - 12), i)), 4000, random(i)); for (const t of [2, 3, 4]) { l.push([mean([...r.outs].map((x) => +(x >= t))), outs(rec[i]) >= t]); base.push([(rec.slice(0, i).filter((x) => outs(x) >= t).length + 1) / (i + 2), outs(rec[i]) >= t]); } }
    expect(loss(l)).toBeLessThan(0.51); expect(loss(base)).toBeGreaterThan(0.58);
    const first = (k: (typeof known)[number]) => k.field[k.place.indexOf(Math.min(...k.place))], nw: Call[] = [], nb: Call[] = []; let seen = 0;
    tests.forEach(({ k, w }, i) => { const at = MIN_RACES + i, lately = new Set(known.slice(at - 8, at).map(first)), p = winChances(scoresOf(w, k), w.front).reduce((t, x, d) => t + (lately.has(k.field[d]) ? 0 : x), 0), y = !lately.has(first(k)); nw.push([p, y]); nb.push([(seen + 1) / (i + 2), y]); seen += +y; });
    expect(loss(nw)).toBeLessThan(0.52); expect(loss(nb)).toBeGreaterThan(0.65);
  });
  it('season titles: the leader of a ten-race season wins it about as often as said', () => {
    const F = [0, 25, 18, 15, 12, 10, 8, 6, 4, 2, 1], L = 10, said: number[] = [], came: number[] = [], miss: number[] = [];
    for (let s = MIN_RACES - 6; s + L <= 46; s += 2) for (const done of [3, 5, 7]) {
      const at = s + done, w = fit(known.slice(0, Math.max(at, MIN_RACES))), now = study(races.slice(0, at)).now, pts = new Map<string, number>(), st = new Map<string, number>();
      const add = (r: EloRace) => Object.entries(r.results).forEach(([d, v]) => { pts.set(d, (pts.get(d) ?? 0) + (v === 'DNF' ? 0 : F[v] ?? 0)); st.set(d, (st.get(d) ?? 0) + 1); }), top = () => [...pts].sort((a, b) => b[1] - a[1])[0][0];
      races.slice(s, at).forEach(add); const racers = [...pts].map(([d, p]) => ({ key: d, team: d, pts: p, wins: 0, score: w.a * now.get(d)!.elo + w.b * now.get(d)!.form, starts: Math.min(1, (st.get(d)! + 0.5) / (done + 1)) })), lead = top();
      const r = playSeason({ racers, teams: {}, races: Array(L - done).fill('feature'), scale: { feature: F, sprint: F }, front: w.front, outs: { rate: 0.1, tight: 8 }, n: 1500, seed: at }), sh = shares(r.drivers, r.driver);
      races.slice(at, s + L).forEach(add); said.push(sh.get(lead)!); came.push(+(top() === lead)); miss.push(-Math.log(Math.max(0.002, sh.get(top()) ?? 0)));
    }
    expect(Math.abs(mean(said) - mean(came))).toBeLessThan(0.08); expect(mean(miss)).toBeLessThan(0.65);
  }, 20_000);
  it('weights stay on the grid whatever happens, and a new driver is average', () => {
    const daft = study(races.map((r, i) => (i % 2 ? r : { ...r, results: Object.fromEntries(Object.keys(r.results).reverse().map((d, k) => [d, k + 1])) }))).known, w = fit(daft);
    expect(GRID.some((g) => g.a === w.a && g.b === w.b)).toBe(true); expect(FRONTS).toContain(w.front); expect(fit(known.slice(0, 5))).toMatchObject({ front: 1.5 });
  });
});
