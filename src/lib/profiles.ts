// Driver and team profiles, built from the live workbooks at build time.
// Team logos come from src/assets/logos (see src/lib/logos.ts).
import { garage } from './garage';
import season from '../data/season5.json';
import bios from '../data/teamBios.json';
import { teamLogo, type TeamLogo } from './logos';
import { canon as person } from './elo';
import { aliases as nameAliases, contracts, races, SEASON, teamName, today } from './contracts';
import { inForce, roleOn, samePerson } from './contract-rules';
import { isProvisional } from './season';
import signups from '../data/drivers.json';
import { flagOf } from './driver-rules';
import {
  getDriverRoster, getTeamRoster, getEloTable, getLeague1, getLeague2, getChampions, getEntries, getTeamRecords, getTeamHistory, getArchive, type TeamSeason,
  teamColors as colors, teamColor, norm, slug, type RoundPts,
} from './sheet';

export type SeasonEntry = { league: 'L1' | 'L2'; pos: number; pts: number; team?: string; rounds: RoundPts[] };
/** A run of consecutive seasons with one team. `team` is the current name where the team was renamed. */
export type Stint = { team: string; teamId?: string; seasons: number[]; best: number | null; current: boolean };
export type DriverProfile = {
  id: string; name: string; number: string; flag: string; team: string; teamId: string; league: 'L1' | 'L2';
  status: string; rookie: boolean; notes: string; color: string; textOn: 'ink' | 'white';
  titles: number; wins: number; podiums: number; starts: number; dnfs: number;
  rating?: number; peak?: number; rank?: number; first?: string;
  entries: SeasonEntry[];
  /** Teams driven for, oldest first, from the Season 1-4 archives plus this season. */
  career: Stint[];
  /** Position/points in the driver's home league this season, if on the table. */
  pos?: number; pts?: number;
};
export type TeamProfile = {
  id: string; name: string; league: 'L1' | 'L2'; principal: string; flag: string; color: string; textOn: 'ink' | 'white';
  logo?: TeamLogo; races: number; seasons: TeamSeason[]; bio: string[] | null; intro: string; now: string | null;
  titles: number; wins: number; podiums: number; pos?: number; pts?: number; rounds: RoundPts[]; drivers: DriverProfile[];
};

/** Readable text colour on a given background hex. */
export function textOn(hex: string): 'ink' | 'white' {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 140 ? 'ink' : 'white';
}


/** A team needs more than this many races on record before it gets its own written story (src/data/teamBios.json). */
export const MIN_BIO_RACES = 8;

/** Has the driver made a race start this season (a position or DNF in the Results tab)? */
export const hasStarted = (d: DriverProfile) => d.entries.some((e) => e.rounds.some((r) => r.ran));

/**
 * A team's public line-up. Once two of its drivers have started a race, drivers who haven't started
 * are left out until they do. Before that (or with fewer than two starters) everyone on the roster shows.
 */
export function lineup(drivers: DriverProfile[]) {
  const started = drivers.filter(hasStarted);
  return started.length >= 2 ? started : drivers;
}

/** One sentence for teams without a written story, built from their constructors finishes. */
function teamIntro(name: string, seasons: TeamSeason[]) {
  if (seasons.length === 0) return `${name} are new to AFO in Season 5.`;
  const best = seasons.reduce((a, b) => (b.pos < a.pos ? b : a));
  const first = seasons[0];
  return seasons.length === 1
    ? `${name} first raced in Season ${first.season}, finishing ${ordinal(first.pos)} of ${first.of} in the constructors' championship.`
    : `${name} first raced in Season ${first.season} and have contested ${seasons.length} seasons before this one. Their best constructors finish is ${ordinal(best.pos)}, in Season ${best.season}.`;
}

/** Live Season 5 line: where the team sits now, and how that compares with their previous season. */
function liveLine(pos: number | undefined, field: number, pts: number | undefined, done: number, seasons: TeamSeason[]) {
  if (!pos || done === 0) return null;
  const last = seasons[seasons.length - 1];
  const vs = !last ? '' : last.season === 4
    ? (pos < last.pos ? `, up from ${ordinal(last.pos)} last season` : pos > last.pos ? `, down from ${ordinal(last.pos)} last season` : `, the same as last season`)
    : `. They last raced in Season ${last.season}, finishing ${ordinal(last.pos)}`;
  return `After round ${done} of Season 5 they sit ${ordinal(pos)}${field ? ` of ${field}` : ''} with ${pts ?? 0} points${vs}.${isProvisional(done) ? ' These standings are provisional.' : ''}`;
}

/**
 * Where a driver is now. The sheet's roster is typed by hand; approved moves (src/data/contracts.json) are quicker, so they win.
 * Someone whose contract with a team has ended is off that team: on to the team they've signed for since, or a free agent.
 */
const deals = (name: string) => contracts.filter((c) => c.status !== 'rumoured' && samePerson(c, { driver: name }, nameAliases));
const live = (c: (typeof contracts)[number]) => inForce(c, today(), races, SEASON);
export function hasLeft(name: string, team: string) {
  const here = deals(name).filter((c) => teamName(c.team) === team);
  return here.some((c) => c.status === 'ended' && c.role !== 'one-off') && !here.some(live);
}
/** Anyone who has had a contract this season. */
export const isDriver = (name: string) => deals(name).length > 0;
const seatOf = (name: string) => deals(name).filter((c) => live(c) && !c.rounds?.length).sort((a, b) => Number(roleOn(b, today()) === 'main') - Number(roleOn(a, today()) === 'main'))[0];

let cached: Promise<{ drivers: DriverProfile[]; teams: TeamProfile[] } | null> | undefined;
export function getProfiles() {
  return (cached ??= build());
}

async function build() {
  const [sheetRoster, teamRoster, elo, l1, l2, champs, entries, teamRecords, history, archive] = await Promise.all([
    getDriverRoster(), getTeamRoster(), getEloTable(), getLeague1(), getLeague2(), getChampions(), getEntries(), getTeamRecords(), getTeamHistory(), getArchive(),
  ]);
  if (!sheetRoster || !teamRoster) return null;
  const moved = new Set<string>(); // numbers belong to a team's cars, so they don't follow a driver to a new team
  const roster = sheetRoster.map((r) => {
    if (!r.team || !hasLeft(r.name, r.team)) return r;
    moved.add(norm(r.name));
    const next = seatOf(r.name);
    return next ? { ...r, team: teamName(next.team), league: next.league, status: roleOn(next, today()) === 'main' ? 'Race Driver' : 'Reserve' } : { ...r, team: '', status: 'Free agent' };
  });
  // Signed since the sheet was last typed up.
  for (const c of contracts) {
    if (c.status === 'rumoured' || c.rounds?.length || !live(c) || roster.some((r) => samePerson(c, { driver: r.name }, nameAliases))) continue;
    if (teamRoster.some((t) => t.name === teamName(c.team))) roster.push({ ...sheetRoster[0], name: c.driver, team: teamName(c.team), league: c.league, status: roleOn(c, today()) === 'main' ? 'Race Driver' : 'Reserve', number: '', guid: '', notes: '' });
  }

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

  // Past team names resolve to the team they became (teamAliases), so a renamed team is one stint.
  const aliasMap = (season as any).teamAliases as Record<string, string[]> | undefined ?? {};
  const canon = new Map<string, string>();
  for (const t of teamRoster) { canon.set(norm(t.name), t.name); (aliasMap[t.name] ?? []).forEach((a) => canon.set(norm(a), t.name)); }
  for (const [t, as] of Object.entries(aliasMap)) { canon.set(norm(t), t); as.forEach((a) => canon.set(norm(a), t)); }
  const teamIds = new Set(teamRoster.map((t) => slug(t.name)));
  const careerFor = (name: string, now: string): Stint[] => {
    const rows = (archive?.drivers ?? []).filter((d) => person(d.name) === person(name) && d.team).sort((a, b) => a.season - b.season);
    const seasons: { season: number; team: string; pos: number | null }[] = rows.map((d) => ({ season: d.season, team: canon.get(norm(d.team)) ?? d.team, pos: d.pos }));
    if (now) seasons.push({ season: 5, team: canon.get(norm(now)) ?? now, pos: null });
    const out: Stint[] = [];
    for (const x of seasons) {
      const last = out[out.length - 1];
      if (last && norm(last.team) === norm(x.team)) {
        last.seasons.push(x.season);
        if (x.pos !== null) last.best = last.best === null ? x.pos : Math.min(last.best, x.pos);
      } else out.push({ team: x.team, teamId: teamIds.has(slug(x.team)) ? slug(x.team) : undefined, seasons: [x.season], best: x.pos, current: false });
    }
    if (now && out.length) out[out.length - 1].current = true;
    return out;
  };

  // No number on the sheet, but the team has a car with their name on it: a season car first, else a one-off livery.
  const ownCar = (r: { name: string; team: string; league: string }) => garage.cars.filter((c) => c.driver && norm(c.driver) === norm(r.name) && c.league === r.league && norm(c.team) === norm(r.team)).sort((a, b) => Number(a.kind === 'special') - Number(b.kind === 'special'))[0];
  const colorFor = (team: string) => (team ? colors[team] ?? teamColor(team) : '#3a3a3a');
  const seen = new Set<string>();
  const driverList: DriverProfile[] = [];
  for (const r of roster) {
    const id = slug(r.name);
    if (seen.has(id)) continue;
    seen.add(id);
    const e = eloBy.get(norm(r.name)) ?? (elo ?? []).find((x) => person(x.name) === person(r.name)); // older seasons spell a few names differently
    const ent = (r.guid && entryByGuid.get(r.guid)) || entryByName.get(norm(r.name));
    const signup = signups.drivers.find((d) => norm(d.name) === norm(r.name)); // for a flag the entry list doesn't have
    const own = entriesFor(r.name);
    const home = own.find((x) => x.league === r.league) ?? own[0];
    const color = colorFor(r.team);
    driverList.push({
      id, name: r.name, number: (moved.has(norm(r.name)) ? '' : ent?.number || r.number) || ownCar(r)?.number || '', flag: ent?.flag || (signup ? flagOf(signup.nation) : ''),
      team: r.team, teamId: slug(r.team), league: r.league, status: r.status,
      rookie: /rookie/i.test(r.notes), notes: r.notes.replace(/rookie/i, '').replace(/^[,;\s]+|[,;\s]+$/g, ''),
      color, textOn: textOn(color),
      titles: driverTitles.get(norm(r.name)) ?? 0,
      wins: e?.wins ?? 0, podiums: e?.podiums ?? 0, starts: e?.races ?? 0, dnfs: e?.dnfs ?? 0,
      rating: e?.rating, peak: e?.peak, rank: e?.rank, first: e?.first,
      entries: own, career: careerFor(r.name, r.team), pos: home?.pos, pts: home?.pts,
    });
  }

  // Past names the league has confirmed belong to the same team (teamAliases in season5.json).
  const aliases = ((season as any).teamAliases ?? {}) as Record<string, string[]>;
  const names = (team: string) => [...new Set([norm(team), ...(aliases[team] ?? []).map(norm)])];
  const teamList: TeamProfile[] = teamRoster.map((t) => {
    const standing = (t.league === 'L1' ? l1 : l2)?.teams.find((s) => norm(s.name) === norm(t.name));
    const color = colorFor(t.name);
    const et = entryTeam.get(norm(t.name));
    const raceIds = new Set<string>();
    names(t.name).forEach((k) => history?.races.get(k)?.forEach((r) => raceIds.add(r)));
    const seasons = names(t.name).flatMap((k) => history?.seasons.get(k) ?? []).sort((a, b) => a.season - b.season);
    const done = (standing?.rounds ?? []).filter((r) => r.pts !== null).length;
    const field = (t.league === 'L1' ? l1 : l2)?.teams.length ?? 0;
    return {
      races: raceIds.size, seasons,
      bio: raceIds.size > MIN_BIO_RACES ? ((bios as Record<string, string[]>)[t.name] ?? null) : null,
      intro: teamIntro(t.name, seasons),
      now: liveLine(standing?.pos, field, standing?.pts, done, seasons),
      id: slug(t.name), name: t.name, league: t.league, principal: t.principal || et?.principal || '', flag: et?.flag ?? '',
      color, textOn: textOn(color), logo: teamLogo(t.name),
      titles: names(t.name).reduce((n, k) => n + (teamTitles.get(k) ?? 0), 0),
      wins: names(t.name).reduce((n, k) => n + (teamRecords?.get(k)?.wins ?? 0), 0),
      podiums: names(t.name).reduce((n, k) => n + (teamRecords?.get(k)?.podiums ?? 0), 0),
      pos: standing?.pos, pts: standing?.pts, rounds: standing?.rounds ?? [],
      drivers: lineup(driverList.filter((d) => (d.team === t.name && d.league === t.league) || (d.entries.some((x) => x.league === t.league && x.team === t.name) && !hasLeft(d.name, t.name)))),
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
