// Adds Seasons 1 to 4 and the ELO tab to the made-up workbook, in the real tabs' layout. The finishing orders are the ones in
// elo-races.json; which season, circuit and team they went with is made up, so don't read anything into them.
import { readFileSync } from 'node:fs';
import { canon, replay } from '../../src/lib/elo.ts';
const read = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const { contracts } = read('../../src/data/contracts.json'), { teamColors } = read('../../src/data/season5.json');
const HEADS = [
  'GER,ITA1,ITA2,UK,SPA,JPN', 'GER1,GER2,TUR1,TUR2,MAL1,MAL2,AUS1,AUS2,NED1,NED2,HUN1,HUN2', 'AUS1,AUS2,UK1,UK2,NED1,NED2,HUN1,HUN2,AUT1,AUT2,BHR1,BHR2,ITA1,ITA2',
  'R1 🇦🇺 FEATURE,R2 🇺🇸 SPRINT 1,R2 🇺🇸 SPRINT 2,R3 🇹🇷 FEATURE,R4 🇨🇦 SPRINT 1,R4 🇨🇦 SPRINT 2,R5 🇬🇧 FEATURE,R6 🇫🇷 FEATURE,R7 🇯🇵 SPRINT 1,R7 🇯🇵 SPRINT 2,R8 🇳🇱 FEATURE,R9 🇪🇸 SPRINT 1,R9 🇪🇸 SPRINT 2,R10 🇩🇪 FEATURE',
].map((h) => h.split(','));
const POINTS = [20, 16, 13, 11, 9, 7, 5, 3, 2, 1], RETIRED = ['Pasquale Fabozzi', 'Mackenzie Thompson'];

export function withPast(book) {
  const races = read('elo-races.json').filter((r) => r.round === null), full = new Map(contracts.map((c) => [canon(c.driver), c.driver])), TEAMS = Object.keys(teamColors);
  const nameOf = (k) => full.get(k) ?? k.replace(/(^| )[a-z]/g, (c) => c.toUpperCase()), all = [], seen = {};
  let at = 0;
  const count = (k, team, season, p) => { const s = (seen[k] ??= { races: 0, wins: 0, podiums: 0, dnfs: 0, first: season, team }); s.races++; s.wins += p === 1; s.podiums += p <= 3; s.dnfs += p === 'DNF'; s.last = season; s.team = team; };
  HEADS.forEach((head, i) => {
    const season = i + 1, mine = races.slice(at, (at += head.length)), rows = {}, teams = {};
    mine.forEach((r, c) => Object.entries(r.results).forEach(([k, p]) => { (rows[k] ??= { pts: 0, cells: [] }).cells[c] = p; rows[k].pts += POINTS[p - 1] ?? 0; }));
    // Drivers keep a team for two seasons, then most move on.
    const teamOf = (k) => TEAMS[([...k].reduce((n, c) => n + c.charCodeAt(0), 0) + Math.floor(i / 2) * 5) % 12];
    const order = Object.entries(rows).sort((a, b) => b[1].pts - a[1].pts);
    for (const [k, x] of order) teams[teamOf(k)] = (teams[teamOf(k)] ?? 0) + x.pts;
    book[`s${season}Drivers`] = [`POS,CAR#,DRIVER,TEAM,POINTS,DIF,${head}`, ...order.map(([k, x], n) => `${n + 1},,${nameOf(k)},${teamOf(k)},${x.pts},${order[0][1].pts - x.pts},${head.map((_, c) => (x.cells[c] === 'DNF' ? 'OUT' : x.cells[c] ?? '--'))}`)].join('\n');
    book[`s${season}Teams`] = ['POS,TEAM,POINTS', ...Object.entries(teams).sort((a, b) => b[1] - a[1]).map(([t, p], n) => `${n + 1},${t},${p}`)].join('\n');
    for (const r of mine) { all.push(r); for (const [k, p] of Object.entries(r.results)) count(k, teamOf(k), season, p); }
  });
  // This season from the Results tabs, round by round, League 1 first.
  const now = [];
  for (const [L, league] of [['l1', 'L1'], ['l2', 'L2']]) {
    const [head, , ...body] = book[`${L}Results`].split('\n').map((l) => l.split(','));
    let round = 0;
    head.slice(2).forEach((h, c) => {
      round = +(/^R(\d+)/.exec(h)?.[1] ?? round); const results = {};
      for (const row of body) if (row[c + 2]) results[canon(row[0])] = row[c + 2] === 'DNF' ? 'DNF' : +row[c + 2];
      if (Object.keys(results).length) now.push({ round, league, results, team: Object.fromEntries(body.map((r) => [canon(r[0]), r[1]])) });
    });
  }
  now.sort((a, b) => a.round - b.round);
  for (const r of now) { all.push(r); for (const [k, p] of Object.entries(r.results)) count(k, r.team[k], 5, p); }
  const peak = {}; all.forEach((_, i) => replay(all.slice(0, i + 1)).forEach((v, k) => { peak[k] = Math.max(peak[k] ?? 1500, v.rating); }));
  book.elo = ['RANK,DRIVER,LAST TEAM,STATUS,RATING,PEAK,RACES,WINS,PODIUMS,DNFS,FIRST SEASON,LAST SEASON', ...[...replay(all)].sort((a, b) => b[1].rating - a[1].rating).map(([k, v], i) => {
    const s = seen[k]; return `${i + 1},${nameOf(k)},${s.team},${s.last === 5 ? 'Active (S5)' : `Last raced S${s.last}`},${v.rating.toFixed(1)},${peak[k].toFixed(1)},${s.races},${s.wins},${s.podiums},${s.dnfs},Season ${s.first},Season ${s.last}`;
  })].join('\n');
  // Two who have left their team but are still on the roster, as happens on the real one.
  book.driverRoster += RETIRED.map((n) => { const c = contracts.find((x) => x.driver === n && x.status === 'ended'); return `\n${n},,${c.league},${c.team},,Race Driver,`; }).join('');
  return book;
}
