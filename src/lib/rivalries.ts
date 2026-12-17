// Team rivalries: the pairings listed in src/data/rivalries.json, scored from every race on record.
// Teams are matched under their current name; old names resolve through teamAliases in season5.json.
import season from '../data/season5.json';
import list from '../data/rivalries.json';
import {
  getTeamRaceLog, getTeamHistory, getTeamRecords, getTeamRoster, getChampions, getLeague1, getLeague2,
  teamColor, norm, slug, type TeamRace, type TeamSeason,
} from './sheet';
import { teamLogo, type TeamLogo } from './logos';
import { textOn, ordinal } from './profiles';

type Result = number | 'DNF';
export type Meeting = {
  season: number; race: number; round: number | null; track: string; session: string; label: string; league: 'L1' | 'L2';
  a: Result; b: Result; winner: 'a' | 'b' | null;
};
export type Score = {
  meetings: Meeting[]; a: number; b: number; level: number;
  /** Who won the most recent decided meetings in a row, and how many. */
  streak: { side: 'a' | 'b'; n: number } | null;
  longest: { a: number; b: number };
  /** Biggest winning gap in places where both cars were classified. */
  biggest: { a: Meeting | null; b: Meeting | null };
  /** The last five meetings, oldest first: who finished ahead, null for level. */
  form: ('a' | 'b' | null)[];
};
export type Duel = { a: { name: string; id: string }; b: { name: string; id: string }; aheadA: number; aheadB: number; races: number };

const aliases = (season as any).teamAliases as Record<string, string[]>;
const canonMap = new Map<string, string>();
for (const [k, v] of Object.entries(aliases)) for (const n of [k, ...v]) canonMap.set(norm(n), k);
export const canonTeam = (n: string) => canonMap.get(norm(n)) ?? n.trim();

/** The race log with every team under its current name (a renamed team keeps its best car per race). */
export function canonLog(log: TeamRace[], canon: (n: string) => string = canonTeam): TeamRace[] {
  return log.map((r) => {
    const results: TeamRace['results'] = {};
    for (const [t, v] of Object.entries(r.results)) {
      const k = canon(t), cur = results[k];
      results[k] = cur === undefined || cur === 'DNF' ? v : v === 'DNF' ? cur : Math.min(cur, v);
    }
    const drivers: TeamRace['drivers'] = {};
    for (const [k, d] of Object.entries(r.drivers ?? {})) drivers[k] = { ...d, team: canon(d.team) };
    return { ...r, results, drivers };
  });
}

const beats = (x: Result, y: Result) => x !== 'DNF' && (y === 'DNF' || x < y);

/** Head-to-head over every race both teams started, in log order. A race where both retired counts as level. */
export function scoreRivalry(log: TeamRace[], a: string, b: string): Score {
  const meetings: Meeting[] = [];
  for (const r of log) {
    const ra = r.results[a], rb = r.results[b];
    if (ra === undefined || rb === undefined) continue;
    const winner = beats(ra, rb) ? 'a' : beats(rb, ra) ? 'b' : null;
    meetings.push({ season: r.season, race: r.race, round: r.round, track: r.track, session: r.session, label: r.label, league: r.league, a: ra, b: rb, winner });
  }
  const longest = { a: 0, b: 0 };
  let run: { side: 'a' | 'b'; n: number } | null = null;
  const biggest: Score['biggest'] = { a: null, b: null };
  const gap = (m: Meeting) => (typeof m.a === 'number' && typeof m.b === 'number' ? Math.abs(m.a - m.b) : -1);
  for (const m of meetings) {
    if (!m.winner) continue;
    run = run?.side === m.winner ? { side: m.winner, n: run.n + 1 } : { side: m.winner, n: 1 };
    longest[m.winner] = Math.max(longest[m.winner], run.n);
    const best = biggest[m.winner];
    if (gap(m) > 0 && (!best || gap(m) > gap(best))) biggest[m.winner] = m;
  }
  return {
    meetings,
    a: meetings.filter((m) => m.winner === 'a').length,
    b: meetings.filter((m) => m.winner === 'b').length,
    level: meetings.filter((m) => !m.winner).length,
    streak: run, longest, biggest,
    form: meetings.slice(-5).map((m) => m.winner),
  };
}

/**
 * Driver against driver across the two teams: every race where a driver of A and a driver of B both started.
 * The most-met pairings first, at least `min` races each, at most `top`.
 */
export function duels(log: TeamRace[], a: string, b: string, min = 3, top = 3): Duel[] {
  const pairs = new Map<string, Duel>();
  for (const r of log) {
    const all = Object.values(r.drivers ?? {});
    const da = all.filter((d) => d.team === a), db = all.filter((d) => d.team === b);
    for (const x of da) for (const y of db) {
      const key = `${norm(x.name)}|${norm(y.name)}`;
      const d = pairs.get(key) ?? { a: { name: x.name, id: slug(x.name) }, b: { name: y.name, id: slug(y.name) }, aheadA: 0, aheadB: 0, races: 0 };
      d.races++;
      if (beats(x.pos, y.pos)) d.aheadA++; else if (beats(y.pos, x.pos)) d.aheadB++;
      pairs.set(key, d);
    }
  }
  return [...pairs.values()].filter((d) => d.races >= min).sort((x, y) => y.races - x.races || Math.abs(x.aheadA - x.aheadB) - Math.abs(y.aheadA - y.aheadB)).slice(0, top);
}

export type Tier = 'front' | 'midfield' | 'across' | 'paper';
export const TIERS: { key: Tier; title: string; blurb: string }[] = [
  { key: 'front', title: 'Front of the grid', blurb: 'Rivalries where at least one team is in the top three this season.' },
  { key: 'midfield', title: 'The midfield', blurb: 'Fights further down the order, often for points that decide everything.' },
  { key: 'across', title: 'Across the leagues', blurb: 'Teams in different leagues, or one that has left the grid, for now.' },
  { key: 'paper', title: 'Closest on paper', blurb: 'No feud and no headlines, just two teams the results keep putting side by side.' },
];
/** Front: same league with the higher team in the top three. Across: not in the same league this season. */
export function tierOf(status: Rivalry['status'], best: number | null): Tier {
  if (status !== 'active') return 'across';
  return best !== null && best <= 3 ? 'front' : 'midfield';
}

export type Side = {
  name: string; id: string; href: string; color: string; textOn: 'ink' | 'white'; logo?: TeamLogo;
  titles: number; wins: number; podiums: number; league: 'L1' | 'L2' | null;
};
export type SeasonRow = { season: number; a: { pos: number; pts: number; of: number } | null; b: { pos: number; pts: number; of: number } | null; winner: 'a' | 'b' | null; live: boolean };
export type Rivalry = {
  id: string; title: string; tagline: string; story: string[];
  a: Side; b: Side; score: Score; seasons: SeasonRow[]; duels: Duel[];
  status: 'active' | 'split' | 'dormant'; tier: Tier;
  /** The higher-placed team's constructors position this season (null before any results). */
  best: number | null;
  next: { round: number; track: string; date: string } | null;
  /** One generated sentence on where the rivalry stands this season, rebuilt from the sheet every build. */
  now: string | null;
  /** Slugs of hand-picked Pit Wall articles (rivalries.json `news`). */
  news: string[];
};
type Entry = { id: string; teams: [string, string]; title: string; tagline: string; story: string[]; tier?: Tier; kind?: 'paper'; news?: string[] };

/** How the paddock writes each team's name, beyond its current and former names. */
const NICKNAMES: Record<string, string[]> = {
  'Vega Sport GP': ['vega sport', 'vegasport', 'vega-sport'],
  'KV Group': ['kv'],
  'Kuiper-Darkstar Racing': ['kdr', 'kuiper darkstar'],
  '888 Vauxhall': ['triple 8', 'vauxhall'],
  'SKY CLAN eSPORTS': ['sky clan', 'skyclan'],
  'Maryland Simsport': ['maryland'],
  'Aeron Maserati CF': ['aeron'],
  'Banked GP': ['banked'],
  'Camber Powerhouse': ['camber'],
  'Inforward Racing': ['inforward'],
  'FOX eSports': ['fox esports', 'fox'],
};
const termsFor = (team: string) => [...new Set([team, ...(aliases[team] ?? []), ...(NICKNAMES[team] ?? [])].map((t) => t.toLowerCase().replace(/-/g, ' ')))];
const mentions = (text: string, team: string) =>
  termsFor(team).some((t) => new RegExp(`(^|[^a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(text));

export type NewsItem = { slug: string; title: string; date: string; text: string };
/**
 * Pit Wall articles for a rivalry: any that names both teams, plus the slugs listed in rivalries.json
 * (for image-only posts such as the newspaper editions). Newest first.
 */
export function relatedNews(posts: NewsItem[], a: string, b: string, extra: string[] = []) {
  return posts.filter((p) => {
    if (extra.includes(p.slug)) return true;
    const text = `${p.title} ${p.text}`.toLowerCase().replace(/-/g, ' ');
    return mentions(text, a) && mentions(text, b);
  }).sort((x, y) => y.date.localeCompare(x.date));
}

/** A rivalry as seen from one of its teams: who that team is up against and how it stands. */
export function perspective(r: Rivalry, teamId: string) {
  const mine = r.a.id === teamId ? 'a' : 'b';
  const other = mine === 'a' ? 'b' : 'a';
  const us = r.score[mine], them = r.score[other];
  const verdict = r.score.meetings.length === 0 ? 'Yet to meet' : us > them ? `Leads ${us}–${them}` : us < them ? `Trails ${us}–${them}` : `Level ${us}–${them}`;
  return { opponent: r[other], verdict, mine };
}

/**
 * Each rivalry that met in a Season 5 round (for the home page): every race that round with both teams'
 * best finishes, who finished ahead, and the season's head-to-head so far.
 */
export function roundResults(rivalries: Rivalry[], round: number) {
  return rivalries.flatMap((r) => {
    const season = r.score.meetings.filter((m) => m.season === 5 && (m.round ?? 0) <= round);
    const ms = season.filter((m) => m.round === round);
    if (!ms.length) return [];
    const races = ms.map((m) => ({ race: /SPRINT\s*(\d)/i.exec(m.session)?.[1] ? `Sprint ${/SPRINT\s*(\d)/i.exec(m.session)![1]}` : 'Feature', a: m.a, b: m.b, winner: m.winner }));
    const a = ms.filter((m) => m.winner === 'a').length, b = ms.filter((m) => m.winner === 'b').length;
    const sa = season.filter((m) => m.winner === 'a').length, sb = season.filter((m) => m.winner === 'b').length;
    return [{ r, track: ms[0].track, races, a, b, season: { a: sa, b: sb } }];
  });
}

let cached: Promise<Rivalry[] | null> | undefined;
export const getRivalries = () => (cached ??= build());

async function build(): Promise<Rivalry[] | null> {
  const [rawLog, history, records, roster, champs, l1, l2] = await Promise.all([
    getTeamRaceLog(), getTeamHistory(), getTeamRecords(), getTeamRoster(), getChampions(), getLeague1(), getLeague2(),
  ]);
  if (!rawLog || !history) return null;
  const log = canonLog(rawLog);
  const namesOf = (team: string) => [...new Set([norm(team), ...(aliases[team] ?? []).map(norm)])];
  const rosterBy = new Map((roster ?? []).map((t) => [norm(t.name), t]));
  const titleCount = (team: string) => namesOf(team).reduce((n, k) => n + (champs ?? []).filter((c) => c.team && norm(c.team) === k).length, 0);
  const seasonsOf = (team: string): TeamSeason[] => namesOf(team).flatMap((k) => history.seasons.get(k) ?? []).sort((x, y) => x.season - y.season);
  const { getNextRace } = await import('./season'); // loaded here: season.ts reads the sheet on import
  const { race: nextRace, finished } = getNextRace();

  const live = (team: string) => {
    for (const [league, data] of [['L1', l1], ['L2', l2]] as const) {
      const all = data?.teams ?? [];
      const row = all.find((t) => namesOf(team).includes(norm(t.name)));
      const done = (row?.rounds ?? []).some((r) => r.pts !== null);
      const round = Math.max(0, ...(row?.rounds ?? []).filter((r) => r.pts !== null).map((r) => r.round));
      if (row && done) return { league, pos: row.pos, pts: row.pts, of: all.length, round };
    }
    return null;
  };

  const side = (team: string): Side => {
    const color = teamColor(team);
    const onRoster = rosterBy.get(norm(team));
    const constructorsTitles = seasonsOf(team).filter((s) => s.pos === 1).length;
    return {
      name: team, id: slug(team), href: onRoster ? `/teams/${slug(team)}` : `/history/teams/${slug(team)}`,
      color, textOn: textOn(color), logo: teamLogo(team),
      titles: Math.max(constructorsTitles, titleCount(team)),
      wins: namesOf(team).reduce((n, k) => n + (records?.get(k)?.wins ?? 0), 0),
      podiums: namesOf(team).reduce((n, k) => n + (records?.get(k)?.podiums ?? 0), 0),
      league: onRoster?.league ?? null,
    };
  };

  return (list as Entry[]).map((e) => {
    const [A, B] = e.teams.map(canonTeam);
    const a = side(A), b = side(B);
    const sa = new Map(seasonsOf(A).map((s) => [s.season, s])), sb = new Map(seasonsOf(B).map((s) => [s.season, s]));
    const seasons: SeasonRow[] = [...sa.keys()].filter((s) => sb.has(s)).sort((x, y) => x - y)
      .map((s) => {
        const x = sa.get(s)!, y = sb.get(s)!;
        return { season: s, a: { pos: x.pos, pts: x.pts, of: x.of }, b: { pos: y.pos, pts: y.pts, of: y.of }, winner: x.pos < y.pos ? 'a' : y.pos < x.pos ? 'b' : null, live: false };
      });
    const la = live(A), lb = live(B);
    if (la && lb && la.league === lb.league) {
      seasons.push({ season: 5, a: la, b: lb, winner: la.pos < lb.pos ? 'a' : lb.pos < la.pos ? 'b' : null, live: true });
    }
    const status = a.league && b.league ? (a.league === b.league ? 'active' : 'split') : 'dormant';
    const best = status === 'active' && la && lb ? Math.min(la.pos, lb.pos) : la || lb ? Math.min(la?.pos ?? 99, lb?.pos ?? 99) : null;
    return {
      id: e.id, title: e.title, tagline: e.tagline, story: e.story, a, b,
      score: scoreRivalry(log, A, B), seasons, duels: duels(log, A, B), status,
      tier: e.tier ?? (e.kind === 'paper' ? 'paper' : tierOf(status, best)), best, news: e.news ?? [],
      now: whereItStands(a.name, b.name, la, lb, scoreRivalry(log, A, B).meetings.filter((m) => m.season === 5)),
      next: status === 'active' && !finished ? { round: nextRace.round, track: nextRace.track, date: nextRace.date } : null,
    };
  });
}

type Standing = { league: 'L1' | 'L2'; pos: number; pts: number; round: number } | null;
const leagueName = (l: 'L1' | 'L2') => (l === 'L1' ? 'League 1' : 'League 2');
const pts = (n: number) => `${n} point${n === 1 ? '' : 's'}`;

/**
 * "After round 6, Inforward Racing are 1st on 130 points and Vega Sport GP 2nd on 81. Inforward Racing lead this season's meetings 6–3."
 * Null before either team has a result this season.
 */
export function whereItStands(a: string, b: string, la: Standing, lb: Standing, meetings: Pick<Meeting, 'winner'>[]): string | null {
  if (!la && !lb) return null;
  const round = Math.max(la?.round ?? 0, lb?.round ?? 0);
  let line: string;
  if (la && lb && la.league === lb.league) {
    line = `After round ${round}, ${a} are ${ordinal(la.pos)} on ${pts(la.pts)} and ${b} ${ordinal(lb.pos)} on ${la.pts === lb.pts ? 'the same' : lb.pts}.`;
  } else {
    const part = (t: string, s: Standing) => (s ? `${t} are ${ordinal(s.pos)} in ${leagueName(s.league)} on ${pts(s.pts)}` : `${t} are not racing this season`);
    line = `After round ${round}, ${part(a, la)}, and ${part(b, lb)}.`;
  }
  const x = meetings.filter((m) => m.winner === 'a').length, y = meetings.filter((m) => m.winner === 'b').length;
  if (meetings.length) {
    line += x === y ? ` This season's meetings are level at ${x} each.` : ` ${x > y ? a : b} lead this season's meetings ${Math.max(x, y)}–${Math.min(x, y)}.`;
  }
  return line;
}
