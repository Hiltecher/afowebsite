// League history built from the archived seasons 1 to 4 plus this season's records: season summaries,
// every team that has raced (former ones included) and the drivers and teams who count as legends.
import season from '../data/season5.json';
import text from '../data/legends.json';
import {
  getArchive, getChampions, getEloTable, getTeamRecords, getTeamHistory, getTeamRoster,
  norm, slug, type DriverSeason, type TeamRow,
} from './sheet';
import { ordinal } from './profiles';

/**
 * What makes a legend. Kept as numbers so the bar is easy to move.
 *  - Driver: won a drivers' championship, or 5+ race wins, or 10+ podiums.
 *  - Team: won a constructors' championship, or 5+ race wins, or finished top three in 2+ seasons.
 */
export const LEGEND = { driver: { titles: 1, wins: 5, podiums: 10 }, team: { titles: 1, wins: 5, top3: 2 } };

export const driverLegendReasons = (s: { titles: number; wins: number; podiums: number }) => [
  ...(s.titles >= LEGEND.driver.titles ? [s.titles === 1 ? 'Drivers’ champion' : `${s.titles}× drivers’ champion`] : []),
  ...(s.wins >= LEGEND.driver.wins ? [`${s.wins} race wins`] : []),
  ...(s.podiums >= LEGEND.driver.podiums ? [`${s.podiums} podiums`] : []),
];
export const teamLegendReasons = (s: { titles: number; wins: number; top3: number }) => [
  ...(s.titles >= LEGEND.team.titles ? [s.titles === 1 ? 'Constructors’ champion' : `${s.titles}× constructors’ champion`] : []),
  ...(s.wins >= LEGEND.team.wins ? [`${s.wins} race wins`] : []),
  ...(s.top3 >= LEGEND.team.top3 ? [`${s.top3} top-three finishes`] : []),
];

export type HistTeam = {
  id: string; name: string; former: boolean; seasons: TeamRow[]; titles: number; top3: number;
  wins: number; podiums: number; races: number; legend: boolean; why: string[];
  drivers: { season: number; name: string; pos: number; pts: number }[]; story: string[];
};
export type HistDriver = {
  id: string; name: string; titles: number; wins: number; podiums: number; races: number;
  rating: number; peak: number; seasons: DriverSeason[]; legend: boolean; why: string[]; story: string[];
};
export type SeasonSummary = {
  season: number; driverCount: number; teamCount: number;
  drivers: DriverSeason[]; teams: TeamRow[]; // top three of each
};

const stories = text as { teams: Record<string, string[]>; drivers: Record<string, string[]> };
const aliases = (season as any).teamAliases as Record<string, string[]>;
const canon = new Map<string, string>();
for (const [k, v] of Object.entries(aliases)) for (const n of [k, ...v]) canon.set(norm(n), k);
const canonOf = (n: string) => canon.get(norm(n)) ?? n.trim();

let cached: Promise<{ seasons: SeasonSummary[]; teams: HistTeam[]; drivers: HistDriver[] } | null> | undefined;
export const getHistory = () => (cached ??= build());

async function build() {
  const [arch, champs, elo, records, hist, roster] = await Promise.all([
    getArchive(), getChampions(), getEloTable(), getTeamRecords(), getTeamHistory(), getTeamRoster(),
  ]);
  if (!arch) return null;
  const racing = new Set((roster ?? []).map((t) => norm(t.name)));

  const seasons: SeasonSummary[] = [...new Set(arch.teams.map((t) => t.season))].sort((a, b) => a - b).map((s) => {
    const d = arch.drivers.filter((x) => x.season === s), t = arch.teams.filter((x) => x.season === s);
    return { season: s, driverCount: d.length, teamCount: t.length, drivers: d.filter((x) => x.pos <= 3).sort((a, b) => a.pos - b.pos), teams: t.filter((x) => x.pos <= 3).sort((a, b) => a.pos - b.pos) };
  });

  // Teams: group every name a team has raced under.
  const groups = new Map<string, { rows: TeamRow[]; keys: Set<string> }>();
  for (const row of [...arch.teams].sort((a, b) => a.season - b.season)) {
    const key = norm(canonOf(row.name));
    const g = groups.get(key) ?? { rows: [], keys: new Set<string>([key]) };
    g.rows.push(row); g.keys.add(norm(row.name));
    (aliases[canonOf(row.name)] ?? []).forEach((a) => g.keys.add(norm(a)));
    groups.set(key, g);
  }
  const teams: HistTeam[] = [...groups.entries()].map(([key, g]) => {
    const name = canonOf(g.rows[g.rows.length - 1].name);
    const titles = g.rows.filter((r) => r.pos === 1).length;
    const top3 = g.rows.filter((r) => r.pos <= 3).length;
    let wins = 0, podiums = 0;
    const races = new Set<string>();
    g.keys.forEach((k) => { wins += records?.get(k)?.wins ?? 0; podiums += records?.get(k)?.podiums ?? 0; hist?.races.get(k)?.forEach((r) => races.add(r)); });
    const why = teamLegendReasons({ titles, wins, top3 });
    const drivers = arch.drivers.filter((d) => norm(canonOf(d.team)) === key).sort((a, b) => a.season - b.season || b.pts - a.pts)
      .reduce<HistTeam['drivers']>((acc, d) => acc.filter((x) => x.season === d.season).length < 2 ? [...acc, { season: d.season, name: d.name, pos: d.pos, pts: d.pts }] : acc, []);
    const auto = [`${name} contested ${g.rows.length} season${g.rows.length === 1 ? '' : 's'} (${g.rows.map((r) => `Season ${r.season}: ${ordinal(r.pos)}`).join(', ')}), with ${wins} race win${wins === 1 ? '' : 's'} and ${podiums} podium${podiums === 1 ? '' : 's'} from ${races.size} races.`];
    return { id: slug(name), name, former: !racing.has(key), seasons: g.rows, titles, top3, wins, podiums, races: races.size, legend: why.length > 0, why, drivers, story: stories.teams[name] ?? auto };
  }).sort((a, b) => a.seasons[0].season - b.seasons[0].season || a.name.localeCompare(b.name));

  // Drivers: the ELO table is the all-time list; archive rows are matched by name.
  const titleCount = new Map<string, number>();
  champs?.forEach((c) => titleCount.set(norm(c.name), (titleCount.get(norm(c.name)) ?? 0) + 1));
  const drivers: HistDriver[] = (elo ?? []).map((e) => {
    const titles = titleCount.get(norm(e.name)) ?? 0;
    const why = driverLegendReasons({ titles, wins: e.wins, podiums: e.podiums });
    const rows = arch.drivers.filter((d) => norm(d.name) === norm(e.name)).sort((a, b) => a.season - b.season);
    const auto = [`${e.name} has ${e.wins} race win${e.wins === 1 ? '' : 's'} and ${e.podiums} podium${e.podiums === 1 ? '' : 's'} from ${e.races} races${titles ? `, and ${titles === 1 ? 'a drivers’ title' : `${titles} drivers’ titles`}` : ''}.`];
    return { id: slug(e.name), name: e.name, titles, wins: e.wins, podiums: e.podiums, races: e.races, rating: e.rating, peak: e.peak, seasons: rows, legend: why.length > 0, why, story: stories.drivers[e.name] ?? auto };
  });
  return { seasons, teams, drivers };
}
