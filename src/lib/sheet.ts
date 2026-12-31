// Live data from the AFO "Standings + Library" workbook. Fetched at build time
// via Google's CSV export; every loader returns null on failure so callers can
// fall back to the sample data in season5.json.
import season4 from '../data/season4-teams.json';
import data from '../data/season5.json';
import { canon, type EloRace } from './elo';

const SHEET_ID = '1OW82UbQovJ-DF8Gfc730uNKFx8AicFDFJ4iBG5gQqXE';
const GID = {
  l1Standings: 1285198487,
  l1Constructors: 46154732,
  l1Results: 402206116,
  l2Standings: 990591274,
  l2Constructors: 1993429794,
  l2Results: 2114979326,
  elo: 1503367080,
  driverRoster: 88425858,
  teamRoster: 1195794073,
  points: 1862009447,
  s1Drivers: 322198103, s1Teams: 38874540,
  s2Drivers: 684835433, s2Teams: 396307378,
  s3Drivers: 514850249, s3Teams: 100129077,
  s4Drivers: 1547622109, s4Teams: 720149307,
} as const;
export type Tab = keyof typeof GID;
export const tabUrl = (name: Tab) => `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${GID[name]}`;
/** A tab's CSV as rows, with the league's renames applied. */
export const tabRows = (csv: string) => renameDrivers(renameTeams(parseCsv(csv)));

/** `ran` is true when the driver started at least one race that round (a position or DNF in the Results tab; blank means did not start). */
export type RoundPts = { round: number; track: string; pts: number | null; ran?: boolean };
export type Row = { pos: number; name: string; team?: string; pts: number; color: string; rounds?: RoundPts[] };
export type League = { drivers: Row[]; teams: Row[] };

/**
 * Something went wrong reading the workbook. Always logged. It throws, so the deploy fails and the last
 * good site stays up instead of quietly publishing sample data, when SHEET_STRICT=1 or when the build runs on
 * Cloudflare Pages (which sets CF_PAGES=1), so production is protected even if the variable is never set.
 */
export function fail(what: string, detail?: unknown): null {
  const msg = `[sheet] ${what}${detail ? `: ${detail instanceof Error ? detail.message : detail}` : ''}`;
  console.error(msg);
  const env = globalThis.process?.env; // the market's Worker reads tabs with this file too, and has no process
  if (env?.SHEET_STRICT === '1' || env?.CF_PAGES === '1') throw new Error(msg);
  return null;
}

/** Teams the league has renamed: any cell that is exactly an old name is shown (and matched) under the new one. */
const displayNames = ((data as any).displayNames ?? {}) as Record<string, string>;
export function renameTeams(rows: string[][]): string[][] {
  return rows.map((r) => r.map((c) => displayNames[c.trim()] ?? c));
}

const colors = (data as any).teamColors as Record<string, string>;
export { colors as teamColors };
/** Teams that pulled out mid-season (withdrawnTeams in season5.json). They leave every current list, whatever the sheet still says. */
export const withdrawn = (team?: string) => !!team && ((data as any).withdrawnTeams as string[] ?? []).some((t) => norm(t) === norm(team));
const FALLBACK_COLOR = '#6b7280';
export const teamColor = (team?: string) => (team && colors[team]) || FALLBACK_COLOR;

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const cache = new Map<Tab, Promise<string[][] | null>>();
/** Names the sheet spells wrongly, shown the right way everywhere (driverNames in season5.json: wrong -> right). */
const renameDrivers = (rows: string[][]) => {
  const names = ((data as any).driverNames ?? {}) as Record<string, string>;
  return rows.map((r) => r.map((c) => names[c.trim()] ?? c));
};
function tab(name: Tab) {
  if (!cache.has(name)) {
    cache.set(name, (async () => {
      try {
        const res = await fetch(tabUrl(name));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return tabRows(await res.text());
      } catch (e) {
        return fail(`could not load tab "${name}" (gid ${GID[name]})`, e);
      }
    })());
  }
  return cache.get(name)!;
}

/** Standings-style tab: header row starts with POS, ranked rows have a numeric POS and a TOTAL column. */
export function ranked(rows: string[][]) {
  const h = rows.findIndex((r) => r[0]?.trim() === 'POS');
  if (h < 0) return null;
  const total = rows[h].findIndex((c) => c.trim() === 'TOTAL');
  if (total < 0) return null;
  const body = rows.slice(h + 1).filter((r) => /^\d+$/.test(r[0]?.trim()) && r[1]?.trim());
  return { header: rows[h], body, total, sessions: rows[h + 1] ?? [] };
}

/** Column groups per round from the 'R1 Bahrain' style headers (sprint rounds span two columns). */
export function roundColumns(header: string[], total: number) {
  const out: { round: number; track: string; cols: number[] }[] = [];
  for (let i = 2; i < total; i++) {
    const m = header[i]?.trim().match(/^R(\d+)\s+(.+?)\s*(?:[\u{1F1E6}-\u{1F1FF}]{2})?$/u);
    if (m) out.push({ round: +m[1], track: m[2].trim(), cols: [i] });
    else if (out.length) out[out.length - 1].cols.push(i);
  }
  return out;
}

async function league(standings: Tab, constructors: Tab, results: Tab): Promise<League | null> {
  const [s, c, r] = await Promise.all([tab(standings), tab(constructors), tab(results)]);
  if (!s || !c) return null; // fetch failure already reported by tab()
  const S = ranked(s), C = ranked(c);
  if (!S || !C) return fail(`"${standings}" / "${constructors}" no longer have a POS ... TOTAL header row`);
  if (S.body.length === 0 || C.body.length === 0) return fail(`"${standings}" / "${constructors}" have no ranked rows`);
  const teamOf = new Map<string, string>();
  r?.slice(2).forEach((x) => x[0]?.trim() && teamOf.set(x[0].trim(), x[1]?.trim()));
  const num = (v: string) => Math.round((parseFloat(v) || 0) * 10) / 10; // sprints give half points for tenth, so keep them
  const rc = roundColumns(S.header, S.total);
  // A round counts as raced once any driver has a value in one of its columns.
  const played = new Set(rc.filter((g) => g.cols.some((i) => S.body.some((x) => x[i]?.trim()))).map((g) => g.round));
  // Who actually started which round, from the Results tab (blank = did not start).
  const ran = new Map<string, Set<number>>();
  const RT = r ? resultTable(r) : null;
  RT?.body.forEach((row) => {
    RT.groups.forEach((g) => {
      if (g.cols.some((i) => row[i]?.trim())) {
        const k = norm(row[0]);
        ran.set(k, (ran.get(k) ?? new Set()).add(g.round));
      }
    });
  });
  const rounds = (x: string[], cols: ReturnType<typeof roundColumns>, name?: string): RoundPts[] =>
    cols.map((g) => ({
      round: g.round, track: g.track,
      pts: played.has(g.round) ? g.cols.reduce((t, i) => t + (parseFloat(x[i]) || 0), 0) : null,
      ...(name ? { ran: ran.get(norm(name))?.has(g.round) ?? false } : {}),
    }));
  const rcC = roundColumns(C.header, C.total);
  return {
    drivers: S.body.map((x) => {
      const name = x[1].trim(), team = teamOf.get(name);
      return { pos: +x[0], name, team, pts: num(x[S.total]), color: teamColor(team), rounds: rounds(x, rc, name) };
    }).filter((d) => !withdrawn(d.team) || d.rounds.some((r) => r.ran)), // anyone who actually raced keeps their result
    teams: C.body.map((x) => ({ pos: +x[0], name: x[1].trim(), pts: num(x[C.total]), color: teamColor(x[1].trim()), rounds: rounds(x, rcC) })).filter((t) => !withdrawn(t.name)),
  };
}

export const getLeague1 = () => league('l1Standings', 'l1Constructors', 'l1Results');
export const getLeague2 = () => league('l2Standings', 'l2Constructors', 'l2Results');

/** Last round with any points entered, plus a podium from the last race column of that round. */
export async function getProgress() {
  const [s, r] = await Promise.all([tab('l1Standings'), tab('l1Results')]);
  if (!s) return null;
  const S = ranked(s);
  if (!S) return fail('"l1Standings" has no POS ... TOTAL header row (progress)');
  // Round label columns: "R3 Istanbul ..." marks the first column of that round's span.
  const starts = S.header.map((c, i) => ({ m: c.match(/^R(\d+)\b/), i })).filter((x) => x.m).map((x) => ({ round: +x.m![1], start: x.i }));
  const spans = starts.map((x, k) => ({ round: x.round, cols: range(x.start, (starts[k + 1]?.start ?? S.total)) }));
  const filled = (col: number) => S.body.some((x) => x[col]?.trim());
  const done = spans.filter((sp) => sp.cols.some(filled));
  if (done.length === 0) return { afterRound: 0, podium: null };
  const last = done[done.length - 1];
  const col = [...last.cols].reverse().find(filled)!;

  const header = r && r.findIndex((x) => x[0]?.trim() === 'DRIVER');
  let podium: { pos: number; name: string; team: string }[] | null = null;
  if (r && typeof header === 'number' && header >= 0) {
    // Results tab shares the same column layout as Standings.
    podium = r.slice(header + 2)
      .map((x) => ({ pos: parseInt(x[col]), name: x[0]?.trim(), team: x[1]?.trim() }))
      .filter((x) => x.pos >= 1 && x.pos <= 3 && x.name)
      .sort((a, b) => a.pos - b.pos);
    if (podium.length < 3) podium = null;
  }
  return { afterRound: last.round, podium };
}
const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);

export async function getElo(limit = 6) {
  const t = await tab('elo');
  const h = t?.findIndex((r) => r[0]?.trim() === 'RANK');
  if (!t) return null;
  if (h === undefined || h < 0) return fail('"elo" has no RANK header row');
  const rows = t.slice(h + 1)
    .filter((r) => /^\d+$/.test(r[0]?.trim()) && r[1]?.trim())
    .map((r) => ({ name: r[1].trim(), rating: Math.round(parseFloat(r[4])) }))
    .filter((r) => r.rating > 0);
  return rows.length ? rows.slice(0, limit) : null;
}

/** "Jaap Wagenvoort" -> "J. Wagenvoort" */
export const shortName = (n: string) => {
  const p = n.trim().split(/\s+/);
  return p.length < 2 ? n : `${p[0][0]}. ${p.slice(1).join(' ')}`;
};

/** Rank-1 row of an archived season tab, read by header names (column order differs between seasons). */
async function winner(t: Tab, col: 'DRIVER' | 'TEAM') {
  const rows = await tab(t);
  if (!rows) return null;
  const h = rows.findIndex((r) => r[0]?.trim() === 'POS');
  if (h < 0) return fail(`"${t}" has no POS header row`);
  const i = rows[h].findIndex((c) => c.trim() === col);
  const top = rows.slice(h + 1).find((r) => r[0]?.trim() === '1');
  return i >= 0 && top?.[i]?.trim() ? top[i].trim() : fail(`"${t}" has no ${col} for position 1`);
}

/** Past champions for seasons 1..n, or null if any season could not be read. */
export async function getChampions(n = 4) {
  const out = await Promise.all(
    Array.from({ length: n }, async (_, k) => {
      const s = k + 1;
      const [driver, team] = await Promise.all([winner(`s${s}Drivers` as Tab, 'DRIVER'), winner(`s${s}Teams` as Tab, 'TEAM')]);
      return driver ? { season: s, name: driver, team: team ?? undefined } : null;
    })
  );
  return out.every(Boolean) ? (out as { season: number; name: string; team?: string }[]) : null;
}

/** All-time records from the ELO tab (wins, podiums, races). */
export async function getTrophies(minRaces = 10) {
  const t = await tab('elo');
  if (!t) return null;
  const h = t.findIndex((r) => r[0]?.trim() === 'RANK');
  if (h < 0) return fail('"elo" has no RANK header row (trophies)');
  const col = (n: string) => t[h].findIndex((c) => c.trim() === n);
  const [iN, iR, iW, iP] = ['DRIVER', 'RACES', 'WINS', 'PODIUMS'].map(col);
  if ([iN, iR, iW, iP].some((i) => i < 0)) return fail('"elo" is missing a DRIVER/RACES/WINS/PODIUMS column');
  const d = t.slice(h + 1).filter((r) => /^\d+$/.test(r[0]?.trim()) && r[iN]?.trim())
    .map((r) => ({ name: r[iN].trim(), races: +r[iR] || 0, wins: +r[iW] || 0, podiums: +r[iP] || 0 }));
  if (!d.length) return null;
  const best = <K extends (x: (typeof d)[number]) => number>(f: K, pool = d) => pool.reduce((a, b) => (f(b) > f(a) ? b : a));
  const w = best((x) => x.wins), p = best((x) => x.podiums);
  const eligible = d.filter((x) => x.races >= minRaces);
  const r = eligible.length ? best((x) => x.wins / x.races, eligible) : null;
  return [
    { label: 'Most wins', value: String(w.wins), who: w.name },
    { label: 'Most podiums', value: String(p.podiums), who: p.name },
    ...(r ? [{ label: `Best win rate (${minRaces}+ races)`, value: `${Math.round((r.wins / r.races) * 100)}%`, who: r.name }] : []),
  ];
}

// ---------- Rosters and full ELO table (for driver / team profiles) ----------

/** Lowercase, accent-free, punctuation-free key for matching names across tabs. */
export const norm = (n: string) =>
  n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const slug = (n: string) => norm(n.replace(/ß/g, 'ss')).replace(/ /g, '-');

export type RosterDriver = { guid: string; name: string; league: 'L1' | 'L2'; team: string; number: string; status: string; notes: string };
export type RosterTeam = { name: string; league: 'L1' | 'L2'; principal: string };
export type EloDriver = { rank: number; name: string; lastTeam: string; status: string; rating: number; rawRating: number; peak: number; races: number; wins: number; podiums: number; dnfs: number; first: string; last: string };

export function table(rows: string[][] | null, firstCol: string, name = firstCol) {
  if (!rows) return null; // fetch failure already reported by tab()
  const h = rows.findIndex((r) => r[0]?.trim() === firstCol);
  if (h < 0) return fail(`"${name}" has no "${firstCol}" header row`);
  const head = rows[h].map((c) => c.trim());
  return rows.slice(h + 1).filter((r) => r[0]?.trim()).map((r) => (k: string) => r[head.indexOf(k)]?.trim() ?? '');
}

export async function getDriverRoster(): Promise<RosterDriver[] | null> {
  const t = table(await tab('driverRoster'), 'DRIVER', 'driverRoster');
  if (!t) return null;
  const out = t.map((g) => ({ guid: g('GUID'), name: g('DRIVER'), league: g('LEAGUE') as 'L1' | 'L2', team: g('TEAM'), number: g('CAR #'), status: g('STATUS'), notes: g('NOTES') }))
    .filter((d) => d.name && (d.league === 'L1' || d.league === 'L2') && !withdrawn(d.team));
  return out.length ? out : null;
}

export async function getTeamRoster(): Promise<RosterTeam[] | null> {
  const t = table(await tab('teamRoster'), 'TEAM', 'teamRoster');
  if (!t) return null;
  const out = t.map((g) => ({ name: g('TEAM'), league: g('LEAGUE') as 'L1' | 'L2', principal: g('ENTRANT / PRINCIPAL') }))
    .filter((x) => x.name && (x.league === 'L1' || x.league === 'L2') && !withdrawn(x.name));
  return out.length ? out : null;
}

/** The ELO tab as rows. */
export function eloFromRows(rows: string[][] | null): EloDriver[] | null {
  const t = table(rows, 'RANK', 'elo');
  if (!t) return null;
  const n = (v: string) => parseFloat(v) || 0;
  const out = t.filter((g) => /^\d+$/.test(g('RANK'))).map((g) => ({
    rank: +g('RANK'), name: g('DRIVER'), lastTeam: g('LAST TEAM'), status: g('STATUS'), rating: Math.round(n(g('RATING'))),
    rawRating: n(g('RATING')),
    peak: Math.round(n(g('PEAK'))), races: n(g('RACES')), wins: n(g('WINS')), podiums: n(g('PODIUMS')), dnfs: n(g('DNFS')),
    first: g('FIRST SEASON'), last: g('LAST SEASON'),
  }));
  return out.length ? out : null;
}

export async function getEloTable(): Promise<EloDriver[] | null> {
  return eloFromRows(await tab('elo'));
}

// ---------- Season 5 entry lists (separate workbook): car numbers, flags, team nationality ----------
const ENTRY_SHEET = '1Y8FivjMrGyKsdcXpnfoearUAtoFw2CF16WQkkzLlt0w';
const ENTRY_TABS = [482645064, 64158555]; // League 1 and League 2 entry tabs

/** CSV export URL of every tab the site reads, for the sheet-change check (scripts/sheet-fingerprint.ts). */
export const sheetUrls = () => [
  ...Object.values(GID).map((g) => `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${g}`),
  ...ENTRY_TABS.map((g) => `https://docs.google.com/spreadsheets/d/${ENTRY_SHEET}/export?format=csv&gid=${g}`),
];
export type Entry = { guid: string; name: string; number: string; flag: string };
export type EntryTeam = { name: string; flag: string; principal: string };

async function entryTab(gid: number): Promise<string[][] | null> {
  try {
    const res = await fetch(`https://docs.google.com/spreadsheets/d/${ENTRY_SHEET}/export?format=csv&gid=${gid}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return renameTeams(parseCsv(await res.text()));
  } catch (e) {
    return fail(`could not load entry-list tab (gid ${gid})`, e);
  }
}

let entriesCache: Promise<{ drivers: Entry[]; teams: EntryTeam[] } | null> | undefined;
export function getEntries() {
  return (entriesCache ??= (async () => {
    const tabs = await Promise.all(ENTRY_TABS.map(entryTab));
    if (tabs.every((t) => !t)) return null; // failures already reported
    const drivers: Entry[] = [], teams: EntryTeam[] = [];
    for (const rows of tabs) {
      for (const r of rows ?? []) {
        const label = r[2]?.trim();
        if (label && label.includes('(')) {
          const [name, who] = label.split('\n');
          teams.push({ name: name.trim(), flag: r[1]?.trim() ?? '', principal: (who ?? '').replace(/[()]/g, '').trim() });
        }
        if (/^\d+$/.test(r[3]?.trim() ?? '') && r[5]?.trim()) {
          drivers.push({ number: r[3].trim(), flag: r[4]?.trim() ?? '', name: r[5].trim(), guid: r[6]?.trim() ?? '' });
        }
      }
    }
    if (drivers.length < 10) return fail(`entry list parsed only ${drivers.length} drivers; layout may have changed`);
    return { drivers, teams };
  })());
}

// ---------- Race results (finishing positions per session, with points from the Points tab) ----------
export type ResultRow = { pos: number | null; name: string; team: string; points: number; status: 'classified' | 'dnf'; color: string };
export type SessionResult = { session: string; rows: ResultRow[] };
export type RoundResult = { round: number; track: string; sessions: SessionResult[] };

export const pointsScale = async () => scaleFrom(await tab('points'));
export function scaleFrom(rows: string[][] | null) {
  const t = table(rows, 'POS', 'points');
  if (!t) return null;
  const feature: number[] = [], sprint: number[] = [];
  t.forEach((g) => {
    const p = parseInt(g('POS'));
    if (p >= 1) { feature[p] = parseFloat(g('FEATURE PTS')) || 0; sprint[p] = parseFloat(g('SPRINT PTS')) || 0; }
  });
  return feature.length ? { feature, sprint } : fail('"points" has no scale rows');
}

/** Results-tab layout: header row, round column groups (end where the session row goes blank), driver rows. */
export function resultTable(rows: string[][]) {
  const h = rows.findIndex((r) => r[0]?.trim() === 'DRIVER');
  if (h < 0) return null;
  const sessions = rows[h + 1] ?? [];
  let end = 2;
  while (sessions[end]?.trim()) end++;
  return { sessions, groups: roundColumns(rows[h], end), body: rows.slice(h + 2).filter((r) => r[0]?.trim()) };
}

function resultsFor(rows: string[][], scale: { feature: number[]; sprint: number[] }): RoundResult[] {
  const RT = resultTable(rows);
  if (!RT) { fail('results tab has no DRIVER header row'); return []; }
  const { sessions, groups, body } = RT;
  const out: RoundResult[] = [];
  for (const g of groups) {
    const sess: SessionResult[] = [];
    for (const i of g.cols) {
      const label = sessions[i].trim();
      const seen = new Set<string>();
      const rowsOut: ResultRow[] = [];
      for (const r of body) {
        const raw = r[i]?.trim().toUpperCase();
        const key = norm(r[0]);
        if (!raw || seen.has(key)) continue;
        seen.add(key);
        const team = r[1]?.trim() ?? '';
        const pos = parseInt(raw);
        if (pos >= 1) {
          const scaleFor = label.toUpperCase().startsWith('SPRINT') ? scale.sprint : scale.feature;
          rowsOut.push({ pos, name: r[0].trim(), team, points: scaleFor[pos] ?? 0, status: 'classified', color: teamColor(team) });
        } else if (raw === 'DNF') {
          rowsOut.push({ pos: null, name: r[0].trim(), team, points: 0, status: 'dnf', color: teamColor(team) });
        }
      }
      rowsOut.sort((a, b) => (a.pos ?? 999) - (b.pos ?? 999));
      if (rowsOut.length) sess.push({ session: label, rows: rowsOut });
    }
    if (sess.length) out.push({ round: g.round, track: g.track, sessions: sess });
  }
  return out;
}

/** Results for every round with data, per league. Null if the tabs could not be read. */
export async function getResults(): Promise<{ L1: RoundResult[]; L2: RoundResult[] } | null> {
  const [l1, l2, scale] = await Promise.all([tab('l1Results'), tab('l2Results'), pointsScale()]);
  if (!l1 || !l2 || !scale) return null;
  return { L1: resultsFor(l1, scale), L2: resultsFor(l2, scale) };
}

/** Every round on this season's Results tab with how many races it has, raced or not. */
export async function getSeasonShape(): Promise<{ round: number; track: string; races: number }[]> {
  const t = await tab('l1Results'), RT = t ? resultTable(t) : null;
  return (RT?.groups ?? []).map((g) => ({ round: g.round, track: g.track, races: g.cols.length }));
}

/** Every race on a league's Results tab, raced or not. `scored`: its points are in the standings. `cars` and `won`: what the Results tab has for it so far. */
export type RaceCard = { round: number; track: string; session: string; sprint: boolean; scored: boolean; cars: number; won: boolean };
export function raceCards(results: string[][], standings: string[][]): RaceCard[] | null {
  const RT = resultTable(results), S = ranked(standings);
  if (!RT || !S) return null;
  const pts = roundColumns(S.header, S.total);
  return RT.groups.flatMap((g) => g.cols.map((i, k) => {
    const cells = RT.body.map((r) => r[i]?.trim()).filter(Boolean), col = pts.find((p) => p.round === g.round)?.cols[k], session = RT.sessions[i].trim();
    return { round: g.round, track: g.track, session, sprint: /^SPRINT/i.test(session), scored: col !== undefined && S.body.some((r) => r[col]?.trim()), cars: cells.length, won: cells.some((c) => parseInt(c) === 1) };
  }));
}
export async function getRaceCards(league: 'L1' | 'L2'): Promise<RaceCard[] | null> {
  const [r, s] = await Promise.all(league === 'L1' ? [tab('l1Results'), tab('l1Standings')] : [tab('l2Results'), tab('l2Standings')]);
  return r && s ? raceCards(r, s) : null;
}

// ---------- Records split by league (for the Trophy Room) ----------
export type DriverRecord = { name: string; races: number; wins: number; podiums: number };

/** Starts, wins and podiums per driver from one Results tab (every race column counts, sprints included). */
export function resultCounts(rows: string[][]): Map<string, DriverRecord> {
  const out = new Map<string, DriverRecord>();
  const RT = resultTable(rows);
  RT?.body.forEach((row) => {
    const key = norm(row[0]);
    const rec = out.get(key) ?? { name: row[0].trim(), races: 0, wins: 0, podiums: 0 };
    RT.groups.forEach((g) => g.cols.forEach((i) => {
      const raw = row[i]?.trim().toUpperCase();
      if (!raw) return;
      const pos = parseInt(raw);
      if (pos >= 1 || raw === 'DNF') rec.races++;
      if (pos === 1) rec.wins++;
      if (pos >= 1 && pos <= 3) rec.podiums++;
    }));
    out.set(key, rec);
  });
  return out;
}

/**
 * All-time records overall (the ELO tab, which merges both leagues), for League 2 (the League 2 Results tab,
 * which only exists from Season 5) and for League 1 (overall minus League 2).
 */
export async function getLeagueRecords(): Promise<{ all: DriverRecord[]; L1: DriverRecord[]; L2: DriverRecord[] } | null> {
  const [elo, l2] = await Promise.all([getEloTable(), tab('l2Results')]);
  if (!elo || !l2) return null;
  const l2Counts = resultCounts(l2);
  const all = elo.map((e) => ({ name: e.name, races: e.races, wins: e.wins, podiums: e.podiums }));
  const L1 = all.map((e) => {
    const sub = l2Counts.get(norm(e.name));
    return sub ? { ...e, races: Math.max(0, e.races - sub.races), wins: Math.max(0, e.wins - sub.wins), podiums: Math.max(0, e.podiums - sub.podiums) } : e;
  });
  const L2 = [...l2Counts.values()].filter((r) => r.races > 0);
  return { all, L1, L2 };
}

// ---------- Team records: race wins and podiums by team, all seasons ----------
export type TeamRecord = { wins: number; podiums: number; starts: number };

/** Wins/podiums per team from an archived season's drivers tab (race columns follow the DIF column). */
export function archiveTeamCounts(rows: string[][], into: Map<string, TeamRecord>) {
  const h = rows.findIndex((r) => r[0]?.trim() === 'POS');
  if (h < 0) return;
  const head = rows[h].map((c) => c.trim());
  const teamI = head.indexOf('TEAM'), difI = head.indexOf('DIF');
  if (teamI < 0 || difI < 0) return;
  let last = head.length - 1;
  while (last > difI && !head[last]) last--;
  for (const row of rows.slice(h + 1)) {
    if (!/^\d+$/.test(row[0]?.trim() ?? '') || !row[teamI]?.trim()) continue;
    const key = norm(row[teamI]);
    const rec = into.get(key) ?? { wins: 0, podiums: 0, starts: 0 };
    for (let c = difI + 1; c <= last; c++) {
      const v = row[c]?.trim().toUpperCase();
      const pos = parseInt(v);
      if (pos >= 1 || v === 'OUT') rec.starts++;
      if (pos === 1) rec.wins++;
      if (pos >= 1 && pos <= 3) rec.podiums++;
    }
    into.set(key, rec);
  }
}

/** Wins/podiums per team from a current-season Results tab (team is column B). */
export function resultsTeamCounts(rows: string[][], into: Map<string, TeamRecord>) {
  const RT = resultTable(rows);
  RT?.body.forEach((row) => {
    if (!row[1]?.trim()) return;
    const key = norm(row[1]);
    const rec = into.get(key) ?? { wins: 0, podiums: 0, starts: 0 };
    RT.groups.forEach((g) => g.cols.forEach((i) => {
      const raw = row[i]?.trim().toUpperCase();
      if (!raw) return;
      const pos = parseInt(raw);
      if (pos >= 1 || raw === 'DNF') rec.starts++;
      if (pos === 1) rec.wins++;
      if (pos >= 1 && pos <= 3) rec.podiums++;
    }));
    into.set(key, rec);
  });
}

/**
 * Race wins and podiums per team, keyed by normalised team name: seasons 1 to 4 from the archive tabs
 * plus this season's Results tabs. A podium is counted per finishing car, so one race can give a team two.
 * Teams are matched by name, so a team that was renamed starts a fresh record under its new name.
 */
export async function getTeamRecords(): Promise<Map<string, TeamRecord> | null> {
  const tabs: Tab[] = ['s1Drivers', 's2Drivers', 's3Drivers', 's4Drivers'];
  const [archives, l1, l2] = await Promise.all([Promise.all(tabs.map(tab)), tab('l1Results'), tab('l2Results')]);
  if (archives.every((a) => !a) && !l1 && !l2) return null;
  const out = new Map<string, TeamRecord>();
  archives.forEach((a, i) => { const rows = i === 3 ? perTeam(a) : a; if (rows) archiveTeamCounts(rows, out); });
  if (l1) resultsTeamCounts(l1, out);
  if (l2) resultsTeamCounts(l2, out);
  return out;
}

// ---------- Team history: distinct races contested and constructors finish per season ----------
export type TeamSeason = { season: number; pos: number; of: number; pts: number; top: number };

/**
 * The Season 4 archive gives a driver one team for the whole season. Anyone who raced for more is split into a row per team here, with
 * only the races they did for it. For counting by team only: a driver then has several rows.
 */
export function perTeam(rows: string[][] | null): string[][] | null {
  const h = rows?.findIndex((r) => r[0]?.trim() === 'POS') ?? -1;
  if (!rows || h < 0) return rows;
  const head = rows[h].map((c) => c.trim()), nameI = head.indexOf('DRIVER'), teamI = head.indexOf('TEAM'), first = head.indexOf('DIF') + 1;
  if (nameI < 0 || teamI < 0 || !first) return rows;
  const moved = new Map(Object.entries(season4.drivers as Record<string, Record<string, number[]>>).map(([n, t]) => [canon(n), t]));
  return rows.flatMap((row, i) => {
    const teams = i > h && /^\d+$/.test(row[0]?.trim() ?? '') ? moved.get(canon(row[nameI] ?? '')) : undefined;
    return teams ? Object.entries(teams).map(([team, races]) => row.map((v, c) => (c === teamI ? team : c >= first && !races.includes(c - first + 1) ? '' : v))) : [row];
  });
}

/** Distinct races (columns) in which at least one car of each team started, per archived season. */
export function archiveTeamRaces(rows: string[][], tag: string, into: Map<string, Set<string>>) {
  const h = rows.findIndex((r) => r[0]?.trim() === 'POS');
  if (h < 0) return;
  const head = rows[h].map((c) => c.trim());
  const teamI = head.indexOf('TEAM'), difI = head.indexOf('DIF');
  if (teamI < 0 || difI < 0) return;
  let last = head.length - 1;
  while (last > difI && !head[last]) last--;
  for (const row of rows.slice(h + 1)) {
    if (!/^\d+$/.test(row[0]?.trim() ?? '') || !row[teamI]?.trim()) continue;
    const key = norm(row[teamI]);
    const set = into.get(key) ?? new Set<string>();
    for (let c = difI + 1; c <= last; c++) {
      const v = row[c]?.trim().toUpperCase();
      if (parseInt(v) >= 1 || v === 'OUT') set.add(`${tag}:${c}`);
    }
    into.set(key, set);
  }
}

/** Same for the current season's Results tab (team is column B). */
export function resultsTeamRaces(rows: string[][], tag: string, into: Map<string, Set<string>>) {
  const RT = resultTable(rows);
  RT?.body.forEach((row) => {
    if (!row[1]?.trim()) return;
    const key = norm(row[1]);
    const set = into.get(key) ?? new Set<string>();
    RT.groups.forEach((g) => g.cols.forEach((i) => {
      const raw = row[i]?.trim().toUpperCase();
      if (raw && (parseInt(raw) >= 1 || raw === 'DNF')) set.add(`${tag}:${i}`);
    }));
    into.set(key, set);
  });
}

/** Constructors table of one archived season: finish, points and the champion's points. */
export function archiveTeamSeason(rows: string[][], season: number, into: Map<string, TeamSeason[]>) {
  const h = rows.findIndex((r) => r[0]?.trim() === 'POS');
  if (h < 0) return;
  const head = rows[h].map((c) => c.trim());
  const teamI = head.indexOf('TEAM'), ptsI = head.indexOf('POINTS');
  if (teamI < 0 || ptsI < 0) return;
  const body = rows.slice(h + 1).filter((r) => /^\d+$/.test(r[0]?.trim() ?? '') && r[teamI]?.trim());
  const top = Math.max(0, ...body.map((r) => parseFloat(r[ptsI]) || 0));
  body.forEach((r) => {
    const key = norm(r[teamI]);
    into.set(key, [...(into.get(key) ?? []), { season, pos: +r[0], of: body.length, pts: parseFloat(r[ptsI]) || 0, top }]);
  });
}

/**
 * What each team has done before: races contested (all seasons incl. this one) and constructors finish
 * in seasons 1 to 4, keyed by normalised team name. Null if nothing could be read.
 */
export async function getTeamHistory(): Promise<{ races: Map<string, Set<string>>; seasons: Map<string, TeamSeason[]> } | null> {
  const drivers: Tab[] = ['s1Drivers', 's2Drivers', 's3Drivers', 's4Drivers'];
  const teams: Tab[] = ['s1Teams', 's2Teams', 's3Teams', 's4Teams'];
  const [dr, tm, l1, l2] = await Promise.all([Promise.all(drivers.map(tab)), Promise.all(teams.map(tab)), tab('l1Results'), tab('l2Results')]);
  if (dr.every((x) => !x) && tm.every((x) => !x)) return null;
  const races = new Map<string, Set<string>>(), seasons = new Map<string, TeamSeason[]>();
  dr.forEach((a, i) => { const rows = i === 3 ? perTeam(a) : a; if (rows) archiveTeamRaces(rows, `s${i + 1}`, races); });
  tm.forEach((rows, i) => rows && archiveTeamSeason(rows, i + 1, seasons));
  if (l1) resultsTeamRaces(l1, 's5a', races);
  if (l2) resultsTeamRaces(l2, 's5b', races);
  return { races, seasons };
}

// ---------- Archive: every driver and constructor line from seasons 1 to 4 ----------
export type DriverSeason = { season: number; pos: number; name: string; team: string; pts: number; wins: number; podiums: number; starts: number; races: number };
export type TeamRow = { season: number; pos: number; name: string; pts: number; top: number; of: number };

/** One archived drivers tab: finish, team, points and race-by-race wins/podiums/starts. */
export function archiveDriverSeasons(rows: string[][], season: number): DriverSeason[] {
  const h = rows.findIndex((r) => r[0]?.trim() === 'POS');
  if (h < 0) return [];
  const head = rows[h].map((c) => c.trim());
  const [nameI, teamI, ptsI, difI] = ['DRIVER', 'TEAM', 'POINTS', 'DIF'].map((k) => head.indexOf(k));
  if ([nameI, teamI, ptsI, difI].some((i) => i < 0)) return [];
  let last = head.length - 1;
  while (last > difI && !head[last]) last--;
  const out: DriverSeason[] = [];
  for (const row of rows.slice(h + 1)) {
    if (!/^\d+$/.test(row[0]?.trim() ?? '') || !row[nameI]?.trim()) continue;
    let wins = 0, podiums = 0, starts = 0;
    for (let c = difI + 1; c <= last; c++) {
      const v = row[c]?.trim().toUpperCase();
      const pos = parseInt(v);
      if (pos >= 1 || v === 'OUT') starts++;
      if (pos === 1) wins++;
      if (pos >= 1 && pos <= 3) podiums++;
    }
    out.push({ season, pos: +row[0], name: row[nameI].trim(), team: row[teamI]?.trim() ?? '', pts: parseFloat(row[ptsI]) || 0, wins, podiums, starts, races: last - difI });
  }
  return out;
}

/** One archived constructors tab. */
export function archiveTeamRows(rows: string[][], season: number): TeamRow[] {
  const h = rows.findIndex((r) => r[0]?.trim() === 'POS');
  if (h < 0) return [];
  const head = rows[h].map((c) => c.trim());
  const teamI = head.indexOf('TEAM'), ptsI = head.indexOf('POINTS');
  if (teamI < 0 || ptsI < 0) return [];
  const body = rows.slice(h + 1).filter((r) => /^\d+$/.test(r[0]?.trim() ?? '') && r[teamI]?.trim());
  const top = Math.max(0, ...body.map((r) => parseFloat(r[ptsI]) || 0));
  return body.map((r) => ({ season, pos: +r[0], name: r[teamI].trim(), pts: parseFloat(r[ptsI]) || 0, top, of: body.length }));
}

/** One archived drivers tab as individual races, one per results column: position, 'DNF' (OUT/DNF), and absent for DNS (-- or blank). */
export function archiveRaces(rows: string[][]): EloRace[] {
  const h = rows.findIndex((r) => r[0]?.trim() === 'POS');
  if (h < 0) return [];
  const head = rows[h].map((c) => c.trim());
  const nameI = head.indexOf('DRIVER'), difI = head.indexOf('DIF');
  if (nameI < 0 || difI < 0) return [];
  let last = head.length - 1;
  while (last > difI && !head[last]) last--;
  const races: EloRace[] = Array.from({ length: last - difI }, () => ({ round: null, league: 'L1' as const, results: {} }));
  for (const row of rows.slice(h + 1)) {
    if (!/^\d+$/.test(row[0]?.trim() ?? '') || !row[nameI]?.trim()) continue;
    const name = canon(row[nameI]);
    for (let c = difI + 1; c <= last; c++) {
      const v = (row[c] ?? '').trim().toUpperCase().replace(/\*+$/, '').trim();
      if (v === 'OUT' || v === 'DNF') races[c - difI - 1].results[name] = 'DNF';
      else if (/^\d+$/.test(v)) races[c - difI - 1].results[name] = +v;
    }
  }
  return races;
}

// ---------- Team race log: each team's best-placed car in every race, all seasons ----------
type Pos = number | 'DNF';
/** One race: each team's best-placed car ('DNF' when every car it started retired) and every driver's finish. */
export type TeamRace = {
  season: number; race: number; round: number | null; track: string; session: string; league: 'L1' | 'L2';
  /** Readable name, e.g. "Round 9 Spanish GP S1". */
  label: string;
  results: Record<string, Pos>;
  drivers: Record<string, { name: string; team: string; pos: Pos }>;
};

const better = (a: Pos | undefined, b: Pos) => (a === undefined || a === 'DNF' ? b : b === 'DNF' ? a : Math.min(a, b));

/** Grand Prix names, by the archive's country codes (Seasons 1-3) and by flag letters (Season 4). */
const GP: Record<string, string> = {
  GER: 'German', DE: 'German', UK: 'British', GB: 'British', SPA: 'Spanish', ES: 'Spanish', JPN: 'Japanese', JP: 'Japanese',
  ITA: 'Italian', IT: 'Italian', TUR: 'Turkish', TR: 'Turkish', MAL: 'Malaysian', MY: 'Malaysian', AUS: 'Australian', AU: 'Australian',
  NED: 'Dutch', NL: 'Dutch', HUN: 'Hungarian', HU: 'Hungarian', AUT: 'Austrian', AT: 'Austrian', BHR: 'Bahrain', BH: 'Bahrain',
  KUW: 'Kuwait', KW: 'Kuwait', US: 'United States', CA: 'Canadian', FR: 'French',
};
/** FEATURE has no suffix; SPRINT 1 is S1. */
const sessionTag = (s: string) => { const m = /SPRINT\s*(\d)/i.exec(s); return m ? `S${m[1]}` : ''; };
const flagLetters = (f: string) => [...f].map((c) => c.codePointAt(0)! - 0x1f1e6).filter((n) => n >= 0 && n < 26).map((n) => String.fromCharCode(65 + n)).join('');
const join = (...parts: string[]) => parts.filter(Boolean).join(' ');

/**
 * Readable labels for an archived season's race columns, e.g. "Round 9 Spanish GP S1" or "Round 3 Dutch GP R2".
 * Season 4 headers carry round, flag and session ("R9 🇪🇸 SPRINT 1"). Seasons 1-3 use country codes, where
 * consecutive columns of one country are a doubleheader (NED1, NED2), except Season 1's ITA1/ITA2,
 * which the sheet notes were separate races. Anything unrecognised keeps its raw header.
 */
export function raceLabels(heads: string[], season: number): { round: number | null; label: string; session: string }[] {
  let round = 0, prev = '';
  return heads.map((raw) => {
    const h = raw.trim();
    const s4 = /^R(\d+)\s+(\S+)\s*(.*)$/u.exec(h);
    if (s4) {
      const gp = GP[flagLetters(s4[2])];
      return { round: +s4[1], session: s4[3], label: gp ? join(`Round ${s4[1]}`, `${gp} GP`, sessionTag(s4[3])) : h };
    }
    const m = /^([A-Z]+)(?:(\d)|-(F))?\**$/.exec(h);
    const gp = m && GP[m[1]];
    if (!m || !gp) { prev = ''; return { round: null, session: '', label: h }; }
    const pair = !!m[2] && m[1] === prev && !(season === 1 && m[1] === 'ITA');
    if (!pair) round++;
    prev = m[2] ? m[1] : '';
    const tag = m[3] ? 'Final' : m[2] && !(season === 1 && m[1] === 'ITA') ? `R${m[2]}` : '';
    return { round, session: tag, label: join(`Round ${round}`, `${gp} GP`, tag) };
  });
}

/** One archived drivers tab as races keyed by TEAM (raw team names; callers merge aliases). */
export function archiveTeamResults(rows: string[][], season: number): TeamRace[] {
  const h = rows.findIndex((r) => r[0]?.trim() === 'POS');
  if (h < 0) return [];
  const head = rows[h].map((c) => c.trim());
  const teamI = head.indexOf('TEAM'), difI = head.indexOf('DIF'), nameI = head.indexOf('DRIVER');
  if (teamI < 0 || difI < 0) return [];
  let last = head.length - 1;
  while (last > difI && !head[last]) last--;
  const labels = raceLabels(head.slice(difI + 1, last + 1), season);
  const races: TeamRace[] = labels.map((l, i) => ({
    season, race: i + 1, round: l.round, track: head[difI + 1 + i], session: l.session, label: l.label, league: 'L1' as const, results: {}, drivers: {},
  }));
  for (const row of rows.slice(h + 1)) {
    if (!/^\d+$/.test(row[0]?.trim() ?? '') || !row[teamI]?.trim()) continue;
    const team = row[teamI].trim();
    const name = nameI >= 0 && row[nameI]?.trim() ? canon(row[nameI]) : '';
    for (let c = difI + 1; c <= last; c++) {
      const v = (row[c] ?? '').trim().toUpperCase().replace(/\*+$/, '').trim();
      const race = races[c - difI - 1];
      const pos: Pos | null = v === 'OUT' || v === 'DNF' ? 'DNF' : /^\d+$/.test(v) ? +v : null;
      if (pos === null) continue;
      race.results[team] = better(race.results[team], pos);
      if (name) race.drivers[name] = { name: row[nameI].trim(), team, pos };
    }
  }
  return races.filter((r) => Object.keys(r.results).length > 0);
}

/** Every race on record by team: Seasons 1-4 from the archives, then Season 5 sessions from the Results tabs. */
export async function getTeamRaceLog(): Promise<TeamRace[] | null> {
  const ds: Tab[] = ['s1Drivers', 's2Drivers', 's3Drivers', 's4Drivers'];
  const [archives, results] = await Promise.all([Promise.all(ds.map(tab)), getResults()]);
  if (!results || archives.some((a) => !a)) return null;
  const out: TeamRace[] = archives.flatMap((a, i) => archiveTeamResults((i === 3 ? perTeam(a) : a)!, i + 1));
  for (const league of ['L1', 'L2'] as const) {
    let n = 0;
    for (const r of results[league]) for (const s of r.sessions) {
      const res: TeamRace['results'] = {}, drv: TeamRace['drivers'] = {};
      s.rows.forEach((x) => {
        const pos = x.pos ?? 'DNF';
        if (x.team) res[x.team] = better(res[x.team], pos);
        drv[canon(x.name)] = { name: x.name, team: x.team, pos };
      });
      out.push({ season: 5, race: ++n, round: r.round, track: r.track, session: s.session, league,
        label: join(`Round ${r.round}`, r.track, sessionTag(s.session)), results: res, drivers: drv });
    }
  }
  return out;
}

/** Every race the ELO covers, in order: Seasons 1-4 from the archives, then each Season 5 round (League 1 sessions, then League 2). */
export async function getEloRaces(): Promise<EloRace[] | null> {
  const ds: Tab[] = ['s1Drivers', 's2Drivers', 's3Drivers', 's4Drivers'];
  const [archives, results] = await Promise.all([Promise.all(ds.map(tab)), getResults()]);
  if (!results || archives.some((a) => !a)) return null;
  const races: EloRace[] = archives.flatMap((a) => archiveRaces(a!));
  const asRaces = (rounds: RoundResult[], league: 'L1' | 'L2') => rounds.flatMap((r) => r.sessions.map((s) => ({
    round: r.round, league, results: Object.fromEntries(s.rows.map((x) => [canon(x.name), x.pos ?? 'DNF'])) as EloRace['results'],
  })));
  const l1 = asRaces(results.L1, 'L1'), l2 = asRaces(results.L2, 'L2');
  const rounds = [...new Set([...l1, ...l2].map((r) => r.round as number))].sort((a, b) => a - b);
  for (const round of rounds) races.push(...l1.filter((r) => r.round === round), ...l2.filter((r) => r.round === round));
  return races;
}

export async function getArchive(): Promise<{ drivers: DriverSeason[]; teams: TeamRow[] } | null> {
  const ds: Tab[] = ['s1Drivers', 's2Drivers', 's3Drivers', 's4Drivers'];
  const ts: Tab[] = ['s1Teams', 's2Teams', 's3Teams', 's4Teams'];
  const [d, t] = await Promise.all([Promise.all(ds.map(tab)), Promise.all(ts.map(tab))]);
  const drivers = d.flatMap((rows, i) => (rows ? archiveDriverSeasons(rows, i + 1) : []));
  const teams = t.flatMap((rows, i) => (rows ? archiveTeamRows(rows, i + 1) : []));
  return drivers.length && teams.length ? { drivers, teams } : null;
}
