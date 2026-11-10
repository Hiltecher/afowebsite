// Driver and team profiles, built from the live workbooks at build time.
// Only team logos are hand-supplied (src/data/teams.json, matched by name slug).
import teams from '../data/teams.json';
import season from '../data/season5.json';
import {
  getDriverRoster, getTeamRoster, getEloTable, getLeague1, getLeague2, getChampions, getEntries, getTeamRecords,
  teamColors as colors, teamColor, norm, slug, type RoundPts,
} from './sheet';

export type SeasonEntry = { league: 'L1' | 'L2'; pos: number; pts: number; team?: string; rounds: RoundPts[] };
export type DriverProfile = {
  id: string; name: string; number: string; flag: string; team: string; teamId: string; league: 'L1' | 'L2';
  status: string; rookie: boolean; notes: string; color: string; textOn: 'ink' | 'white';
  titles: number; wins: number; podiums: number; starts: number; dnfs: number;
  rating?: number; peak?: number; rank?: number; first?: string;
  entries: SeasonEntry[];
  /** Position/points in the driver's home league this season, if on the table. */
  pos?: number; pts?: number;
};
export type TeamProfile = {
  id: string; name: string; league: 'L1' | 'L2'; principal: string; flag: string; color: string; textOn: 'ink' | 'white';
  logo?: string; titles: number; wins: number; podiums: number; pos?: number; pts?: number; rounds: RoundPts[]; drivers: DriverProfile[];
};

/** Readable text colour on a given background hex. */
export function textOn(hex: string): 'ink' | 'white' {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 140 ? 'ink' : 'white';
}

const logos = new Map((teams as any[]).map((t) => [slug(t.name), t.logo as string]));

let cached: Promise<{ drivers: DriverProfile[]; teams: TeamProfile[] } | null> | undefined;
export function getProfiles() {
  return (cached ??= build());
}

async function build() {
  const [roster, teamRoster, elo, l1, l2, champs, entries, teamRecords] = await Promise.all([
    getDriverRoster(), getTeamRoster(), getEloTable(), getLeague1(), getLeague2(), getChampions(), getEntries(), getTeamRecords(),
  ]);
  if (!roster || !teamRoster) return null;

  const eloBy = new Map((elo ?? []).map((e) => [norm(e.name), e]));
  const entryByGuid = new Map((entries?.drivers ?? []).filter((e) => e.guid).map((e) => [e.guid, e]));
  const entryByName = new Map((entries?.drivers ?? []).map((e) => [norm(e.name), e]));
  const entryTeam = new Map((entries?.teams ?? []).map((t) => [norm(t.name), t]));
  const driverTitles = new Map<string, number>();
  const teamTitles = new Map<string, number>();
  champs?.forEach((c) => {
    driverTitles.set(norm(c.name), (driverTitles.get(norm(c.name)) ?? 0) + 1);
    if (c.team) teamTitles.set(norm(c.team), (teamTitles.get(norm(c.team)) ?? 0) + 1);
  });

  const entriesFor = (name: string): SeasonEntry[] =>
    ([['L1', l1], ['L2', l2]] as const).flatMap(([league, data]) => {
      const r = data?.drivers.find((d) => norm(d.name) === norm(name));
      return r ? [{ league, pos: r.pos, pts: r.pts, team: r.team, rounds: r.rounds ?? [] }] : [];
    });

  const colorFor = (team: string) => colors[team] ?? teamColor(team);
  const seen = new Set<string>();
  const driverList: DriverProfile[] = [];
  for (const r of roster) {
    const id = slug(r.name);
    if (seen.has(id)) continue;
    seen.add(id);
    const e = eloBy.get(norm(r.name));
    const ent = (r.guid && entryByGuid.get(r.guid)) || entryByName.get(norm(r.name));
    const own = entriesFor(r.name);
    const home = own.find((x) => x.league === r.league) ?? own[0];
    const color = colorFor(r.team);
    driverList.push({
      id, name: r.name, number: ent?.number || r.number || '', flag: ent?.flag ?? '',
      team: r.team, teamId: slug(r.team), league: r.league, status: r.status,
      rookie: /rookie/i.test(r.notes), notes: r.notes.replace(/rookie/i, '').replace(/^[,;\s]+|[,;\s]+$/g, ''),
      color, textOn: textOn(color),
      titles: driverTitles.get(norm(r.name)) ?? 0,
      wins: e?.wins ?? 0, podiums: e?.podiums ?? 0, starts: e?.races ?? 0, dnfs: e?.dnfs ?? 0,
      rating: e?.rating, peak: e?.peak, rank: e?.rank, first: e?.first,
      entries: own, pos: home?.pos, pts: home?.pts,
    });
  }

  // Past names the league has confirmed belong to the same team (teamAliases in season5.json).
  const aliases = ((season as any).teamAliases ?? {}) as Record<string, string[]>;
  const names = (team: string) => [norm(team), ...(aliases[team] ?? []).map(norm)];
  const teamList: TeamProfile[] = teamRoster.map((t) => {
    const standing = (t.league === 'L1' ? l1 : l2)?.teams.find((s) => norm(s.name) === norm(t.name));
    const color = colorFor(t.name);
    const et = entryTeam.get(norm(t.name));
    return {
      id: slug(t.name), name: t.name, league: t.league, principal: t.principal || et?.principal || '', flag: et?.flag ?? '',
      color, textOn: textOn(color), logo: logos.get(slug(t.name)),
      titles: names(t.name).reduce((n, k) => n + (teamTitles.get(k) ?? 0), 0),
      wins: names(t.name).reduce((n, k) => n + (teamRecords?.get(k)?.wins ?? 0), 0),
      podiums: names(t.name).reduce((n, k) => n + (teamRecords?.get(k)?.podiums ?? 0), 0),
      pos: standing?.pos, pts: standing?.pts, rounds: standing?.rounds ?? [],
      drivers: driverList.filter((d) => (d.team === t.name && d.league === t.league) || d.entries.some((x) => x.league === t.league && x.team === t.name)),
    };
  });
  const colorOf = new Map(teamList.map((t) => [t.name, t.color]));
  driverList.forEach((d) => { d.color = colorOf.get(d.team) ?? d.color; d.textOn = textOn(d.color); });

  return { drivers: driverList, teams: teamList };
}

/**
 * Teammate comparison over the rounds BOTH drivers started this season (blank in Results = did not start).
 * Null when they never raced the same round, e.g. a driver on the roster who isn't racing.
 */
export function headToHead(a: SeasonEntry, b: SeasonEntry) {
  let aPts = 0, bPts = 0, ahead = 0, behind = 0, level = 0;
  a.rounds.forEach((r, i) => {
    const o = b.rounds[i];
    if (!r.ran || !o?.ran || r.pts === null || o.pts === null) return;
    aPts += r.pts; bPts += o.pts;
    if (r.pts > o.pts) ahead++; else if (r.pts < o.pts) behind++; else level++;
  });
  const played = ahead + behind + level;
  return played > 0 ? { aPts, bPts, ahead, behind, level, played } : null;
}

export const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10 < 4 ? n % 10 : 0]}`;
