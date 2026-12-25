// Every race a driver or team has done, season by season, for the results grids on their pages.
// Built from the race log (Seasons 1 to 4 archives plus this season's Results tabs).
import { canon } from './elo';
import { canonTeam } from './rivalries';
import { getArchive, getLeague1, getLeague2, getSeasonShape, getTeamRaceLog, teamColor, type TeamRace } from './sheet';
import { SEASON, driverContracts, races as calendar, teamName, teamSheet } from './contracts';
import { inForce, roleOn, samePerson, type Contract } from './contract-rules';
import type { LineupsDoc } from './lineup-rules';
import lineupData from '../data/lineups.json';

type League = 'L1' | 'L2';
/** A finishing position, DNF, null for a race they missed, 'next' for one still to come. */
export type Mark = number | 'DNF' | null | 'next';
export type Cell = { mark: Mark; label: string; href?: string };
export type RoundGroup = { code: string; cells: Cell[]; round?: number };
/** One car a driver raced in a season: a cell per race, null where they were with another team, or not signed yet. */
export type Line = { name: string; color: string; cells: (Cell | null)[]; href?: string; img?: string; pts?: number };
export type SeasonRow = { season: number; league: League; teams: { name: string; color: string }[]; pos?: number; pts?: number; rounds: RoundGroup[]; lines: Line[] };
export type Totals = { seasons: number; races: number; wins: number; podiums: number; top10: number; points: number; best: number | null; bestCount: number; first: string | null; last: string | null };

const CODES: Record<string, string> = { Bahrain: 'BHR', AU: 'AUS', US: 'USA', TR: 'TUR', CA: 'CAN', GB: 'UK', FR: 'FRA', JP: 'JPN', NL: 'NED', ES: 'SPA', DE: 'GER', IT: 'ITA', MY: 'MAL', BH: 'BHR', HU: 'HUN', AT: 'AUT', KW: 'KUW' };
/** A short name for a race: "TUR1" is TUR, "R4 🇨🇦 SPRINT 1" is CAN, "Silverstone" is SIL. */
export function code(track: string) {
  const flag = [...track].map((c) => c.codePointAt(0)! - 0x1f1e6).filter((n) => n >= 0 && n < 26).map((n) => String.fromCharCode(65 + n)).join('');
  if (flag) return CODES[flag] ?? flag;
  const head = /^([A-Z]{2,})(?:\d|-F)?\**$/.exec(track.trim());
  return head ? head[1] : CODES[track.trim()] ?? track.trim().slice(0, 3).toUpperCase();
}

/** One season of one league as round groups, with `pick` saying how a race went. Rounds still to come are added for this season. */
export function lay(log: TeamRace[], season: number, league: League, pick: (r: TeamRace) => Mark, shape: { round: number; track: string; races: number }[] = []): RoundGroup[] {
  const out: (Omit<RoundGroup, 'round'> & { round: number | null })[] = [];
  for (const r of log.filter((x) => x.season === season && x.league === league)) {
    const last = out[out.length - 1], cell: Cell = { mark: pick(r), label: r.label, ...(season === SEASON && r.round ? { href: `/results/${r.round}` } : {}) };
    if (last && r.round !== null && last.round === r.round) last.cells.push(cell); else out.push({ round: r.round, code: code(r.track), cells: [cell] });
  }
  if (season === SEASON) for (const s of shape) if (!out.some((g) => g.round === s.round)) out.push({ round: s.round, code: code(s.track), cells: Array.from({ length: s.races }, () => ({ mark: 'next' as const, label: `Round ${s.round} ${s.track}` })) });
  return out.map(({ code: c, cells, round }) => ({ code: c, cells, ...(round === null ? {} : { round }) }));
}

const raced = (m: Mark): m is number | 'DNF' => m !== null && m !== 'next';
export const say = (m: Mark) => (m === null ? 'did not start' : m === 'next' ? 'still to come' : m === 'DNF' ? 'did not finish' : `finished ${m}`);
/** "Round 6 Silverstone" in Season 5 reads as "Silverstone, Season 5". */
const place = (r: TeamRace) => `${r.label.replace(/^Round \d+ /, '').replace(/ (R\d|S\d|Final)$/, '')}, Season ${r.season}`;
export function tally(marks: Mark[], points: number, seasons: number, races: TeamRace[]): Totals {
  const pos = marks.filter((m): m is number => typeof m === 'number');
  return {
    seasons, points, races: marks.filter(raced).length, wins: pos.filter((p) => p === 1).length, podiums: pos.filter((p) => p <= 3).length, top10: pos.filter((p) => p <= 10).length,
    best: pos.length ? Math.min(...pos) : null, bestCount: pos.filter((p) => p === Math.min(...pos)).length, first: races.length ? place(races[0]) : null, last: races.length ? place(races[races.length - 1]) : null,
  };
}
/** Both leagues race the same rounds, so put them back in calendar order. */
const inOrder = (races: TeamRace[]) => [...races].sort((a, b) => a.season - b.season || (a.round ?? a.race) - (b.round ?? b.race) || a.race - b.race);
const round1 = (n: number) => Math.round(n * 10) / 10;

type Pts = { name: string; rounds?: { round: number; pts: number | null }[] };
/**
 * The Results tab gives each driver one team for the whole season, so someone who changed teams, or stood in for a round, shows under
 * their latest one. The constructors table has the right split: where a driver's points are exactly what their team is over and
 * another team is under in a round, they drove for the other team that round.
 */
export function settle(log: TeamRace[], league: League, drivers: Pts[], teams: Pts[]): TeamRace[] {
  const moved = new Map<string, string>(), at = (x: Pts, round: number) => x.rounds?.find((r) => r.round === round)?.pts ?? 0;
  const mine = log.filter((r) => r.season === SEASON && r.league === league);
  for (const round of new Set(mine.map((r) => r.round!))) {
    const ran = new Map(mine.filter((r) => r.round === round).flatMap((r) => Object.entries(r.drivers).map(([k, x]) => [k, canonTeam(x.team)] as const)));
    const got = drivers.map((x) => ({ key: canon(x.name), pts: at(x, round) })).filter((x) => x.pts > 0 && ran.has(x.key));
    const off = teams.map((t) => ({ name: t.name, by: at(t, round) - got.filter((x) => ran.get(x.key) === canonTeam(t.name)).reduce((n, x) => n + x.pts, 0) })).filter((t) => Math.abs(t.by) > 0.01);
    for (const over of off.filter((t) => t.by < 0)) {
      const under = off.filter((t) => Math.abs(t.by + over.by) < 0.01), who = got.filter((x) => ran.get(x.key) === canonTeam(over.name) && Math.abs(x.pts + over.by) < 0.01);
      if (under.length === 1 && who.length === 1) moved.set(`${round}/${who[0].key}`, under[0].name);
    }
  }
  return log.map((r) => (r.season !== SEASON || r.league !== league ? r
    : { ...r, drivers: Object.fromEntries(Object.entries(r.drivers).map(([k, x]) => [k, { ...x, team: moved.get(`${r.round}/${k}`) ?? x.team }])) }));
}

// ---------- Which team a driver was with ----------
const same = (a: string, b: string) => canonTeam(teamName(a)) === canonTeam(teamName(b));
const dayOf = (round: number) => calendar.find((r) => r.round === round)?.date ?? '';
/** A one-off or short loan that covers this round. */
const roundDeal = (deals: Contract[], league: League, round: number) => deals.find((c) => c.league === league && c.status !== 'rumoured' && c.rounds?.includes(round) && c.signed <= dayOf(round) && !(c.status === 'ended' && c.ended && c.ended <= dayOf(round)));
/** Contracts in force on race day, a main seat first. */
const standing = (deals: Contract[], league: League, round: number) => { const day = dayOf(round); return deals.filter((c) => c.league === league && !c.rounds?.length && inForce(c, day, calendar, SEASON)).sort((a, b) => Number(roleOn(b, day) === 'main') - Number(roleOn(a, day) === 'main')); };
const lineupTeam = (doc: LineupsDoc, name: string, league: League, round: number) => Object.entries(doc.rounds[String(round)]?.[league]?.teams ?? {}).find(([, e]) => e.drivers.some((d) => samePerson({ driver: d.name }, { driver: name })))?.[0];

/**
 * The team a driver raced for in a round this season. The Results tab has one team per driver for the whole season, so once someone
 * moves, their earlier races read as the new team's too. A declared lineup or a one-off says who the car belonged to. Otherwise the
 * sheet stands, unless their deal with that team was only signed after the race.
 */
export function racedFor(name: string, league: League, round: number, sheet: string, deals: Contract[], doc: LineupsDoc): string {
  const sure = lineupTeam(doc, name, league, round) ?? roundDeal(deals, league, round)?.team;
  if (sure) return teamName(sure);
  const held = standing(deals, league, round);
  return held.length && !held.some((c) => same(c.team, sheet)) && deals.some((c) => c.league === league && same(c.team, sheet) && c.signed > dayOf(round)) ? teamName(held[0].team) : sheet;
}

/** A driver's season as a line per team, in the order they drove for them. A race they missed goes to the team they were with. */
export function byTeam(name: string, season: number, league: League, rounds: RoundGroup[], raced: (string | null)[], deals: Contract[], doc: LineupsDoc, team = ''): Line[] {
  const flat = rounds.flatMap((g) => g.cells.map((cell) => ({ cell, round: g.round ?? 0 }))), drove = raced.filter((t): t is string => !!t), now = season === SEASON, lines = new Map<string, Line>();
  const known = (t: string) => drove.some((x) => same(x, t));
  const where = flat.map(({ cell, round }, i) => {
    if (raced[i]) return raced[i];
    const before = raced.slice(0, i).filter(Boolean).pop() ?? null;
    if (!now) return before ?? drove[0] ?? null;
    const short = roundDeal(deals, league, round), deal = (short && (cell.mark === 'next' || known(short.team)) ? short : undefined) ?? standing(deals, league, round).find((c) => roleOn(c, dayOf(round)) === 'main' || known(c.team));
    if (cell.mark === 'next') return deal?.gardeningLeave?.includes(round) ? null : lineupTeam(doc, name, league, round) ?? deal?.team ?? null;
    return deal?.team ?? before ?? (deals.some((c) => c.league === league && c.signed > dayOf(round)) ? null : drove[0] ?? null);
  }).map((t) => t && canonTeam(teamName(t)));
  // No contract and no race on record: the team the sheet has them at.
  if (team && !where.some(Boolean)) where.fill(canonTeam(teamName(team)));
  for (const t of where) if (t && !lines.has(t)) lines.set(t, { name: t, color: teamColor(t), cells: flat.map(({ cell }, i) => (where[i] === t ? cell : null)) });
  return [...lines.values()];
}

let sources: Promise<{ log: TeamRace[]; archive: NonNullable<Awaited<ReturnType<typeof getArchive>>>; shape: Awaited<ReturnType<typeof getSeasonShape>> } | null> | undefined;
const load = () => (sources ??= (async () => {
  const [raw, archive, shape, l1, l2] = await Promise.all([getTeamRaceLog(), getArchive(), getSeasonShape(), getLeague1(), getLeague2()]);
  if (!raw || !archive) return null;
  let log = raw;
  if (l1) log = settle(log, 'L1', l1.drivers, l1.teams);
  if (l2) log = settle(log, 'L2', l2.drivers, l2.teams);
  const deals = new Map<string, Contract[]>(), of = (name: string) => deals.get(name) ?? (deals.set(name, driverContracts(name)), deals.get(name)!);
  log = log.map((r) => (r.season !== SEASON || !r.round ? r : { ...r, drivers: Object.fromEntries(Object.entries(r.drivers).map(([k, x]) => [k, { ...x, team: racedFor(x.name, r.league, r.round!, x.team, of(x.name), lineupData as unknown as LineupsDoc) }])) }));
  return { log, archive, shape };
})());

/** Every season a driver has raced, newest first, and their career totals. */
export async function driverCareer(d: { name: string; team?: string; entries: { league: League; pos: number; pts: number }[]; status?: string }) {
  const src = await load();
  if (!src) return null;
  const key = canon(d.name), mine = (r: TeamRace) => r.drivers[key], rows: SeasonRow[] = [];
  const races = inOrder(src.log.filter(mine));
  for (let season = SEASON; season >= 1; season--) for (const league of ['L1', 'L2'] as const) {
    const here = races.filter((r) => r.season === season && r.league === league), entry = season === SEASON ? d.entries.find((e) => e.league === league) : undefined;
    if (!here.length && !(entry && d.status !== 'Reserve')) continue;
    const old = src.archive.drivers.filter((x) => x.season === season && canon(x.name) === key);
    const teams = [...new Set(here.map((r) => canonTeam(mine(r).team)).filter(Boolean))].map((name) => ({ name, color: teamColor(name) }));
    const raced: (string | null)[] = [], rounds = lay(src.log, season, league, (r) => { raced.push(mine(r)?.team || null); return mine(r)?.pos ?? null; }, src.shape);
    rows.push({
      season, league, teams, rounds, lines: byTeam(d.name, season, league, rounds, raced, driverContracts(d.name), lineupData as unknown as LineupsDoc, d.team),
      pos: entry ? entry.pos : old.length ? Math.min(...old.map((x) => x.pos)) : undefined, pts: round1(entry ? entry.pts : old.reduce((n, x) => n + x.pts, 0)),
    });
  }
  return { rows, totals: tally(races.map((r) => mine(r).pos), round1(rows.reduce((n, r) => n + (r.pts ?? 0), 0)), new Set(races.map((r) => r.season)).size, races) };
}

/** `cells`: what the driver did in this team's car. Empty where somebody else had it, a DNS only for a main driver who missed a race. */
export type CarRow = { name: string; key: string; rounds: RoundGroup[]; races: number; cells: (Cell | null)[] };
/** Is the driver this team's main driver in a round this season? `ahead`: a race to come, so leave and the lineup count too. */
function seated(name: string, team: string, league: League, round: number, ahead: boolean): boolean {
  const d = standing(driverContracts(name), league, round).find((c) => roleOn(c, dayOf(round)) === 'main'), named = ahead ? lineupTeam(lineupData as unknown as LineupsDoc, name, league, round) : undefined;
  return named ? same(named, team) : !!d && same(d.team, team) && !(ahead && d.gardeningLeave?.includes(round));
}
/** Every season a team has raced, newest first, with a line per driver. Counts every car, so one race can give two podiums. */
export async function teamCareer(team: { name: string; league: League; seasons: { pts: number }[]; pts?: number }) {
  const src = await load();
  if (!src) return null;
  const name = canonTeam(team.name), cars = (r: TeamRace) => Object.entries(r.drivers).filter(([, x]) => canonTeam(x.team) === name);
  const races = inOrder(src.log.filter((r) => cars(r).length > 0)), seasons: { season: number; league: League; drivers: CarRow[] }[] = [];
  for (let season = SEASON; season >= 1; season--) for (const league of ['L1', 'L2'] as const) {
    const here = races.filter((r) => r.season === season && r.league === league), who = new Map<string, { name: string; races: number }>();
    here.forEach((r) => cars(r).forEach(([k, x]) => who.set(k, { name: x.name, races: (who.get(k)?.races ?? 0) + 1 })));
    // Main drivers who haven't raced for the team yet still have a line this season.
    if (season === SEASON && league === team.league) for (const { c } of teamSheet(team.name).mains) if (c.league === league && !who.has(canon(c.driver))) who.set(canon(c.driver), { name: c.driver, races: 0 });
    if (!who.size) continue;
    seasons.push({ season, league, drivers: [...who].sort((a, b) => b[1].races - a[1].races).map(([key, x]) => {
      const run: (string | null)[] = [], rounds = lay(src.log, season, league, (r) => { const c = r.drivers[key]; run.push(c ? canonTeam(c.team) : null); return c && canonTeam(c.team) === name ? c.pos : null; }, src.shape);
      const cells = rounds.flatMap((g) => g.cells.map((cell) => ({ cell, round: g.round ?? 0 }))).map(({ cell, round }, i) => (run[i] ? run[i] === name : season === SEASON && seated(x.name, team.name, league, round, cell.mark === 'next')) ? cell : null);
      return { key, ...x, rounds, cells };
    }) });
  }
  const t = tally(races.flatMap((r) => cars(r).map(([, x]) => x.pos)), round1(team.seasons.reduce((n, s) => n + s.pts, team.pts ?? 0)), new Set(races.map((r) => r.season)).size, races);
  return { seasons, totals: { ...t, races: races.length } };
}

/** A shade of the team colour for the big number or logo behind a helmet. */
export const ghost = (hex: string, textOn: 'ink' | 'white') => `color-mix(in srgb, ${hex} ${textOn === 'ink' ? 90 : 88}%, ${textOn === 'ink' ? '#000' : '#fff'})`;
/** Longest word in a name, for sizing it to its column. */
export const longest = (name: string) => Math.max(4, ...name.split(/[\s-]+/).map((w) => w.length));
const NAMES = new Intl.DisplayNames(['en'], { type: 'region' });
/** The country a flag emoji stands for. */
export function country(flag: string): string | null {
  const cp = [...flag].map((c) => c.codePointAt(0)!);
  if (cp.some((c) => c > 0xe0000)) return ({ gbeng: 'England', gbsct: 'Scotland', gbwls: 'Wales' } as Record<string, string>)[cp.filter((c) => c > 0xe0020 && c < 0xe007f).map((c) => String.fromCharCode(c - 0xe0000)).join('')] ?? null;
  const code = cp.map((c) => c - 0x1f1e6).filter((n) => n >= 0 && n < 26).map((n) => String.fromCharCode(65 + n)).join('');
  return code.length === 2 ? NAMES.of(code) ?? null : null;
}
