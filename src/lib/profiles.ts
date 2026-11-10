// Driver and team profiles, built from the live workbook at build time.
// Hand-written extras (country, flag, livery, logo, bio) live in src/data/drivers.json
// and teams.json and are matched by name slug; they are optional.
import drivers from '../data/drivers.json';
import teams from '../data/teams.json';
import {
  getDriverRoster, getTeamRoster, getEloTable, getLeague1, getLeague2, getChampions,
  teamColor, teamColors as colors, norm, slug,
} from './sheet';

export type SeasonEntry = { league: 'L1' | 'L2'; pos: number; pts: number; team?: string };
export type DriverProfile = {
  id: string; name: string; number: string; team: string; league: 'L1' | 'L2'; status: string; rookie: boolean; notes: string;
  country?: string; flag?: string; car: string; bio?: string; color: string;
  titles: number; wins: number; podiums: number; starts: number; dnfs: number;
  rating?: number; peak?: number; rank?: number; first?: string;
  entries: SeasonEntry[];
};
export type TeamProfile = {
  id: string; name: string; league: 'L1' | 'L2'; principal: string; color: string; logo?: string; bio?: string;
  titles: number; pos?: number; pts?: number; drivers: DriverProfile[];
};

const extraD = new Map((drivers as any[]).map((d) => [slug(d.name), d]));
const extraT = new Map((teams as any[]).map((t) => [slug(t.name), t]));

let cached: Promise<{ drivers: DriverProfile[]; teams: TeamProfile[] } | null> | undefined;
export function getProfiles() {
  return (cached ??= build());
}

async function build() {
  const [roster, teamRoster, elo, l1, l2, champs] = await Promise.all([
    getDriverRoster(), getTeamRoster(), getEloTable(), getLeague1(), getLeague2(), getChampions(),
  ]);
  if (!roster || !teamRoster) return null;

  const eloBy = new Map((elo ?? []).map((e) => [norm(e.name), e]));
  const driverTitles = new Map<string, number>();
  const teamTitles = new Map<string, number>();
  champs?.forEach((c) => {
    driverTitles.set(norm(c.name), (driverTitles.get(norm(c.name)) ?? 0) + 1);
    if (c.team) teamTitles.set(norm(c.team), (teamTitles.get(norm(c.team)) ?? 0) + 1);
  });

  const entriesFor = (name: string): SeasonEntry[] =>
    ([['L1', l1], ['L2', l2]] as const).flatMap(([league, data]) => {
      const r = data?.drivers.find((d) => norm(d.name) === norm(name));
      return r ? [{ league, pos: r.pos, pts: r.pts, team: r.team }] : [];
    });

  // A driver can appear twice in the roster only if spelled differently; first entry wins.
  const seen = new Set<string>();
  const driverList: DriverProfile[] = [];
  for (const r of roster) {
    const id = slug(r.name);
    if (seen.has(id)) continue;
    seen.add(id);
    const x = extraD.get(id);
    const e = eloBy.get(norm(r.name));
    driverList.push({
      id, name: r.name, number: r.number, team: r.team, league: r.league, status: r.status,
      rookie: /rookie/i.test(r.notes), notes: r.notes.replace(/rookie/i, '').replace(/^[,;\s]+|[,;\s]+$/g, ''),
      country: x?.country, flag: x?.flag, car: x?.car ?? '/splash.png', bio: x?.bio5 as string | undefined,
      color: teamColor(r.team),
      titles: driverTitles.get(norm(r.name)) ?? 0,
      wins: e?.wins ?? 0, podiums: e?.podiums ?? 0, starts: e?.races ?? 0, dnfs: e?.dnfs ?? 0,
      rating: e?.rating, peak: e?.peak, rank: e?.rank, first: e?.first,
      entries: entriesFor(r.name),
    });
  }

  const teamList: TeamProfile[] = teamRoster.map((t) => {
    const x = extraT.get(slug(t.name));
    const standing = (t.league === 'L1' ? l1 : l2)?.teams.find((s) => norm(s.name) === norm(t.name));
    const color = colors[t.name] ?? x?.color ?? teamColor(t.name);
    return {
      id: slug(t.name), name: t.name, league: t.league, principal: t.principal, color, logo: x?.logo, bio: x?.bio5 as string | undefined,
      titles: teamTitles.get(norm(t.name)) ?? 0, pos: standing?.pos, pts: standing?.pts,
      drivers: driverList.filter((d) => (d.team === t.name && d.league === t.league) || d.entries.some((e) => e.league === t.league && e.team === t.name)),
    };
  });
  // Teams take the colour of their own roster entry; recolour drivers to match.
  const colorOf = new Map(teamList.map((t) => [t.name, t.color]));
  driverList.forEach((d) => { d.color = colorOf.get(d.team) ?? d.color; });

  return { drivers: driverList, teams: teamList };
}

export const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10 < 4 ? n % 10 : 0]}`;

/** One factual paragraph per driver, generated from live data. */
export function driverBlurb(d: DriverProfile, season = 5) {
  const parts: string[] = [];
  const lg = d.league === 'L1' ? 'League 1' : 'League 2';
  parts.push(d.status === 'Reserve'
    ? `${d.name} is a reserve driver for ${d.team} in ${lg} this season.`
    : `${d.name} drives ${d.number ? '#' + d.number + ' ' : ''}for ${d.team} in ${lg}${d.rookie ? ' as a Season ' + season + ' rookie' : ''}.`);
  const cur = d.entries.find((e) => e.league === d.league) ?? d.entries[0];
  if (cur) parts.push(cur.pts > 0 ? `They sit ${ordinal(cur.pos)} in the championship on ${cur.pts} points.` : `They are yet to score this season.`);
  if (d.starts > 0) {
    const w = d.wins, p = d.podiums;
    parts.push(`Across ${d.starts} AFO ${d.starts === 1 ? 'start' : 'starts'} they have ${w} ${w === 1 ? 'win' : 'wins'} and ${p} ${p === 1 ? 'podium' : 'podiums'}${d.first ? `, racing since ${d.first.replace(/^S(\d+)$/, 'Season $1')}` : ''}.`);
  } else parts.push(`This is their first season of AFO racing.`);
  if (d.titles > 0) parts.push(`${d.titles === 1 ? 'A' : d.titles + '-time'} drivers' champion.`);
  if (d.rating && d.rank) parts.push(`Their all-time ELO is ${d.rating}, ranked ${ordinal(d.rank)}${d.peak && d.peak > d.rating ? ` (peak ${d.peak})` : ''}.`);
  if (d.notes) parts.push(`${d.notes}.`);
  return parts.join(' ');
}
