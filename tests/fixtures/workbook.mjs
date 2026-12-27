// A made-up season in the workbook's own layout: the drivers and teams are the league's, every result is invented.
import { readFileSync } from 'node:fs';
const read = (f) => JSON.parse(readFileSync(new URL(`../../src/data/${f}`, import.meta.url), 'utf8'));
const { contracts } = read('contracts.json'), { teams } = read('contract-rules.json'), { calendar, withdrawnTeams, displayNames } = read('season5.json');
export const FEATURE = [20, 16, 13, 11, 9, 7, 5, 3, 2, 1], SPRINT = [10, 8, 6.5, 5.5, 4.5, 3.5, 2.5, 1.5, 1, 0.5];
const ROUNDS = calendar.filter((c) => c.type === 'race').map((c) => [c.round, c.track]), cell = (s) => (/[",\n]/.test(String(s)) ? `"${s}"` : s);
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** rounds: how many have been run. sprints: which rounds are two sprints. half: also run the first sprint of the round after. */
export function workbook({ rounds = 6, sprints = [2, 4, 8], half = false, seed = 7, past = false } = {}) {
  const out = { points: ['POS,FEATURE PTS,SPRINT PTS', ...FEATURE.map((p, i) => `${i + 1},${p},${SPRINT[i]}`)].join('\n') }, roster = [];
  const shown = (t) => displayNames[t] ?? t;
  out.teamRoster = ['TEAM,LEAGUE,ENTRANT / PRINCIPAL', ...teams.map((t) => `${shown(t.name)},${t.league},`)].join('\n');
  for (const league of ['L1', 'L2']) {
    const r = random(seed + (league === 'L1' ? 0 : 50)), grid = [];
    for (const t of teams.filter((x) => x.league === league && !withdrawnTeams.includes(x.name))) {
      const names = [...new Set(contracts.filter((c) => shown(c.team) === shown(t.name) && c.league === league && c.status === 'active' && !c.rounds && (c.until ?? 5) >= 5 && !(c.fromSeason > 5)).map((c) => c.driver))];
      names.forEach((name, i) => { roster.push(`,${cell(name)},${league},${shown(t.name)},,${i < 2 ? 'Race Driver' : 'Reserve'},`); grid.push({ name, team: shown(t.name), pace: r() * 2 + (i < 2 ? 1.2 : -1), turns: i < 2 ? 0.92 : 0.12 }); });
    }
    const cols = ROUNDS.flatMap(([n, track]) => (sprints.includes(n) ? [1, 2] : [0]).map((k) => ({ n, track, k, run: n <= rounds || (half && n === rounds + 1 && k === 1) })));
    const cars = {}, res = cols.map((c) => {
      const line = {}, here = grid.filter((d) => { const k = `${c.n}${c.k}${d.team}`; return r() < d.turns && (cars[k] = (cars[k] ?? 0) + 1) <= 2; }).map((d) => ({ d, s: d.pace + r() * 2.2 })).sort((a, b) => b.s - a.s);
      if (c.run) here.forEach((x, i) => { line[x.d.name] = i > here.length - 3 ? 'DNF' : i + 1; });
      return line;
    });
    const pts = (name, i) => (typeof res[i][name] === 'number' ? (cols[i].k ? SPRINT : FEATURE)[res[i][name] - 1] ?? 0 : 0), total = (name) => cols.reduce((t, _, i) => t + pts(name, i), 0);
    const head = cols.map((c) => (c.k === 2 ? '' : `R${c.n} ${c.track}`)).join(), sub = cols.map((c) => (c.k ? `SPRINT ${c.k}` : 'FEATURE')).join(), L = league.toLowerCase();
    out[`${L}Results`] = [`DRIVER,TEAM,${head}`, `,,${sub}`, ...grid.map((d) => `${cell(d.name)},${d.team},${cols.map((_, i) => res[i][d.name] ?? '').join()}`)].join('\n');
    out[`${L}Standings`] = [`POS,DRIVER,${head},TOTAL`, `,,${sub},`, ...grid.map((d) => ({ d, t: total(d.name) })).sort((a, b) => b.t - a.t).map((x, i) => `${i + 1},${cell(x.d.name)},${cols.map((c, k) => (c.run && res[k][x.d.name] !== undefined ? pts(x.d.name, k).toFixed(1) : '')).join()},${x.t.toFixed(1)}`)].join('\n');
    const squads = [...new Set(grid.map((d) => d.team))].map((t) => { const his = grid.filter((d) => d.team === t), by = cols.map((_, i) => his.reduce((n, d) => n + pts(d.name, i), 0)); return { t, by, sum: by.reduce((a, b) => a + b, 0) }; }).sort((a, b) => b.sum - a.sum);
    out[`${L}Constructors`] = [`POS,TEAM,${head},TOTAL`, `,,${sub},`, ...squads.map((x, i) => `${i + 1},${x.t},${cols.map((c, k) => (c.run ? x.by[k].toFixed(1) : '')).join()},${x.sum.toFixed(1)}`)].join('\n');
  }
  // Older seasons, for pages that look back (scripts/demo-sheet.mjs). Made up like the rest.
  if (past) for (const s of [1, 2, 3, 4]) { const r = random(seed + 900 + s), codes = s === 4 ? ['R1 🇦🇺 FEATURE', 'R2 🇪🇸 SPRINT 1', 'R2 🇪🇸 SPRINT 2', 'R3 🇹🇷 FEATURE'] : ['GER', 'SPA', 'JPN', 'HUN'], who = roster.map((x) => x.split(',')).filter((_, i) => (i * 7 + s) % 3 === 0), runs = codes.map(() => who.map((w) => [w[1], r()]).sort((a, b) => b[1] - a[1]).map(([n]) => n)), pts = (n) => runs.reduce((t, x) => t + (FEATURE[x.indexOf(n)] ?? 0), 0); out[`s${s}Drivers`] = [`POS,CAR#,DRIVER,TEAM,POINTS,DIF,${codes.join()}`, ...who.map((w) => ({ w, p: pts(w[1]) })).sort((a, b) => b.p - a.p).map(({ w, p }, i) => `${i + 1},${i + 1},${w[1]},${w[3]},${p},0,${runs.map((x) => x.indexOf(w[1]) + 1).join()}`)].join('\n'); }
  out.driverRoster = ['DRIVER,GUID,LEAGUE,TEAM,CAR #,STATUS,NOTES', ...roster.map((x) => { const [, ...f] = x.split(','); return `${f[0]},,${f.slice(1).join()}`; })].join('\n');
  return out;
}
