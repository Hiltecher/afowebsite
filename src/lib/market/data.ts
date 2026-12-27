// What the market knows, read from the workbook's tabs (CSV text in, plain data out). Pure: whoever calls it does the fetching.
import { canon, type EloRace } from '../elo';
import { samePerson } from '../contract-rules';
import { archiveRaces, archiveTeamResults, perTeam, ranked, resultTable, roundColumns, scaleFrom, tabRows, withdrawn, type Tab } from '../sheet';
import { byPoints } from '../raced';
import type { Scale } from './titles';

export type League = 'L1' | 'L2';
export const LEAGUES: League[] = ['L1', 'L2'];
export type Car = { key: string; name: string; team: string; place: number | 'DNF' };
export type SeasonRace = { kind: 'feature' | 'sprint'; cars: Car[] };
export type SeasonRound = { round: number; track: string; races: SeasonRace[] };
/** `moved`: drivers who raced for another team in a round than the sheet gives them, as the points show. By "round/driver". */
export type LeagueData = { moved?: Record<string, string>; rounds: SeasonRound[]; drivers: { key: string; name: string; team: string; pts: number }[]; teams: { name: string; pts: number }[] };
export type SheetData = { history: EloRace[]; scale: Scale; /** The last team each driver raced for in Season 4, under the name it had then. */ before?: Record<string, string> } & Record<League, LeagueData>;

const ARCHIVE: Tab[] = ['s1Drivers', 's2Drivers', 's3Drivers', 's4Drivers'];
/** Every tab the market needs. The archives of past seasons don't change, so they are asked for once a day at most. */
export const OLD_TABS = ARCHIVE;
export const NOW_TABS: Tab[] = ['l1Results', 'l2Results', 'l1Standings', 'l2Standings', 'l1Constructors', 'l2Constructors', 'points'];

/** A driver's key: the same one the ELO uses, with dashes. */
export const keyOf = (name: string) => canon(name).replace(/ /g, '-');

/** Every round on a Results tab, raced or not. A blank cell or DNS is a driver who did not start. Anything else that isn't a position is a retirement. */
export function roundsFrom(rows: string[][]): SeasonRound[] {
  const t = resultTable(rows);
  return (t?.groups ?? []).map((g) => ({
    round: g.round, track: g.track,
    races: g.cols.map((i) => {
      const seen = new Set<string>(), cars: Car[] = [];
      for (const r of t!.body) {
        const raw = r[i]?.trim().toUpperCase().replace(/\*+$/, '').trim(), key = keyOf(r[0]);
        if (!raw || /^(DNS|-+|N\/?A)$/.test(raw) || seen.has(key)) continue;
        seen.add(key);
        cars.push({ key, name: r[0].trim(), team: r[1]?.trim() ?? '', place: /^\d+$/.test(raw) && +raw > 0 ? +raw : 'DNF' });
      }
      return { kind: /^SPRINT/i.test(t!.sessions[i].trim()) ? 'sprint' as const : 'feature' as const, cars };
    }),
  }));
}
/** A race is in the workbook once somebody has won it and at least four drivers have a result. */
export const isIn = (r: SeasonRace) => r.cars.length >= 4 && r.cars.some((c) => c.place === 1);
export const roundIsIn = (r?: SeasonRound) => !!r && r.races.length > 0 && r.races.every(isIn);

const num = (v?: string) => parseFloat(v ?? '') || 0;
function leagueFrom(results: string[][], standings: string[][], teams: string[][]): LeagueData | null {
  const S = ranked(standings), C = ranked(teams), rounds = roundsFrom(results);
  if (!S?.body.length || !C?.body.length || !rounds.length) return null;
  const points = (T: NonNullable<ReturnType<typeof ranked>>, key: (n: string) => string) => T.body.map((r) => ({ key: key(r[1]), rounds: new Map(roundColumns(T.header, T.total).map((g) => [g.round, g.cols.reduce((n, i) => n + num(r[i]), 0)])) }));
  const moved = byPoints(rounds.map((r) => r.round), (round) => new Map(rounds.find((r) => r.round === round)!.races.flatMap((r) => r.cars.map((c) => [c.key, c.team] as const))), points(S, keyOf), points(C, (n) => n.trim()));
  const teamOf = new Map(resultTable(results)!.body.map((r) => [keyOf(r[0]), r[1]?.trim() ?? '']));
  return {
    rounds, moved: Object.fromEntries(moved),
    drivers: S.body.map((r) => ({ key: keyOf(r[1]), name: r[1].trim(), team: teamOf.get(keyOf(r[1])) ?? '', pts: num(r[S.total]) })),
    teams: C.body.map((r) => ({ name: r[1].trim(), pts: num(r[C.total]) })).filter((t) => !withdrawn(t.name)),
  };
}
/** Everything, or null if a tab is missing or no longer looks as expected. `past` false: this season only, for whoever has no use for the archives. */
export function readSheet(csv: Partial<Record<Tab, string>>, past = true): SheetData | null {
  const rows = (t: Tab) => tabRows(csv[t] ?? '');
  if ([...(past ? ARCHIVE : []), ...NOW_TABS].some((t) => !csv[t])) return null;
  const L1 = leagueFrom(rows('l1Results'), rows('l1Standings'), rows('l1Constructors')), L2 = leagueFrom(rows('l2Results'), rows('l2Standings'), rows('l2Constructors'));
  const scale = scaleFrom(rows('points')), old = past ? ARCHIVE.map((t) => archiveRaces(rows(t))) : [];
  if (!L1 || !L2 || !scale || old.some((o) => !o.length)) return null;
  const history = old.flat();
  // In the order the ELO goes: round by round, League 1 first.
  for (const round of [...new Set([...L1.rounds, ...L2.rounds].map((r) => r.round))].sort((a, b) => a - b)) for (const [league, l] of [['L1', L1], ['L2', L2]] as const)
    for (const r of l.rounds.find((x) => x.round === round)?.races ?? []) if (r.cars.length) history.push({ round, league, results: Object.fromEntries(r.cars.map((c) => [canon(c.name), c.place])) });
  const before: Record<string, string> = {}; if (csv.s4Drivers) for (const r of archiveTeamResults(perTeam(rows('s4Drivers')) ?? [], 4)) for (const [k, d] of Object.entries(r.drivers)) before[k.replace(/ /g, '-')] = d.team;
  return { history, scale, L1, L2, ...(Object.keys(before).length ? { before } : {}) };
}

/** Letters to change to turn one word into the other, up to 3. */
function apart(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return Math.min(3, row[b.length]);
}
/**
 * The key a name from a lineup goes by in the workbook, where people are sometimes spelled a little differently ("Chuch" and "Church").
 * Only when exactly one person there fits; otherwise the name keeps its own key.
 */
export function findKey(name: string, known: Map<string, string>, aliases: Record<string, string[]> = {}): string {
  const own = keyOf(name);
  if (known.has(own)) return own;
  const list = [...known];
  const same = list.filter(([, n]) => samePerson({ driver: name }, { driver: n }, aliases));
  if (same.length === 1) return same[0][0];
  if (same.length || own.length < 8) return own;
  const near = list.filter(([k]) => apart(own, k) <= 2);
  return near.length === 1 ? near[0][0] : own;
}
