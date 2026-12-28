// Who is who: drivers, seats, teams, rounds and results, put together from the contracts, the signups and the workbook. Pure, so the bot, the demo
// and the tests all build it the same way.
import { endedBy, heldIn, inForce, roleOn, samePerson, type Contract, type Race, type Role } from '../contract-rules';
import { racedFor } from '../raced';
import { findKey, isIn, keyOf, LEAGUES, type League, type SheetData } from '../market/data';
export { LEAGUES, type League };

export type Seat = { team: string; league: League; role: Role };
export type Racer = { key: string; name: string; /** His Discord account. Without one he can't sign in. */ id?: string; seats: Seat[]; /** Every deal made this season, so a rumour can be seen to come true. In the order they were recorded. */ deals: { team: string }[]; /** Where he is under contract for next season, if anywhere. */ next?: string; /** Next season he has a race seat, not a reserve's. */ nextMain?: true; /** The last season of the contract he drives under now. */ until?: number; /** Teams he left, this season or after the last one, the newest first. */ was?: string[]; /** The day he joined his team, if that was after the season began. */ since?: string };
export type Finish = number | 'DNF';
export type RoundFacts = { league: League; round: number; track: string; races: { place: Record<string, Finish>; team: Record<string, string> }[]; /** Stewards' decisions are in and nothing should change any more. */ final: boolean };
/** A driver who came to a team, stayed or went. `next`: it is about next season. `team`: the team let him go, he didn't ask for it. */
export type Transfer = { key: string; team: string; kind: 'in' | 'stays' | 'out'; date: string; next?: true; by?: 'team'; /** For a reason nobody should be asked about. */ hush?: true; /** He had a race seat, not a reserve's. */ main?: true; /** He was there already: a new deal, not a new team. */ again?: true };
/** A contract that was offered and isn't official yet. */
export type Pending = { key: string; team: string; league: League; role: Role; /** The bot's proposal it stands for. */ ref: string; next?: true; /** He drives for them already. */ stays?: true; /** Where he would come from on loan. */ from?: string; /** The races it is for, if it isn't for longer. */ tracks?: string[]; /** He said yes, and an administrator has to approve it. */ agreed?: true };
/** Somebody who took over a team. `key`: him as a driver, if he is one. */
export type Reign = { team: string; key?: string; name: string; since: string; until?: string; after?: string; back?: boolean };
export type Grid = {
  season: number; racers: Racer[]; teams: { name: string; league: League; bosses: string[] }[]; races: (Race & { lock: Record<League, number> })[];
  rounds: RoundFacts[]; table: Record<League, { key: string; pts: number }[]>;
  /** Contracts that were offered and aren't official yet. */ pending?: Pending[]; /** The last year's transfers, and the constructors' championship. */ moves?: Transfer[]; reigns?: Reign[]; makers?: Record<League, string[]>; /** The same with points. */ works?: Record<League, { name: string; pts: number }[]>;
};
/** Goes up when gridFrom puts something new in. What was kept from before is read again before anything is built on it. */
export const SHAPE = '3';
export type GridInput = {
  season: number; today: string; races: Race[]; lock: (r: Race, l: League) => number; teams: { name: string; league: League }[]; show: (team: string) => string; bosses: Record<string, string[]> | null;
  contracts: Contract[]; aliases: Record<string, string[]>; signups: { name: string; discordId: string }[]; sheet: SheetData | null; final: (r: Race) => boolean; /** src/data/bosses.json, and what teams were called before. */ changes?: Omit<Reign, 'key'>[]; oldNames?: Record<string, string[]>; /** Proposals the driver has said yes to. */ agreed?: Set<string>; /** src/data/lineups.json: who was in which car, once a team has said so. */ lineups?: Parameters<typeof racedFor>[5];
};
const ORDER: Record<Role, number> = { main: 0, loan: 1, reserve: 2, 'one-off': 3 };

const HUSH = /medical|health|personal|left (the )?server|withdr/i;
export function gridFrom(x: GridInput): Grid {
  const left: { r: Racer; team: string; date: string }[] = [];
  const known = new Map<string, string>();
  for (const l of x.sheet ? LEAGUES : []) { for (const d of x.sheet![l].drivers) known.set(d.key, d.name); for (const r of x.sheet![l].rounds) for (const y of r.races) for (const c of y.cars) known.set(c.key, c.name); }
  const racers = new Map<string, Racer>(), who = (name: string, id?: string) => {
    const same = [...racers.values()].find((r) => (id && r.id === id) || samePerson({ driver: r.name, discordId: r.id }, { driver: name, discordId: id }, x.aliases));
    if (same) { same.id ??= id; return same; }
    const key = findKey(name, known, x.aliases), had = racers.get(key); if (had) { had.id ??= id; return had; }
    const r: Racer = { key, name, ...(id ? { id } : {}), seats: [], deals: [] }; racers.set(key, r); return r;
  };
  const moves: Transfer[] = [], recent = (d?: string) => !!d && d <= x.today && Date.parse(x.today) - Date.parse(d) <= 400 * 86_400_000, whole = x.contracts.filter((c) => c.status !== 'rumoured' && !c.rounds?.length && (c.role === 'main' || c.role === 'reserve'));
  const signed = new Map(x.signups.map((s) => [keyOf(s.name), s.discordId]));
  for (const c of x.contracts.filter((c) => c.status !== 'rumoured')) {
    const r = who(c.driver, c.discordId ?? signed.get(keyOf(c.driver))), team = x.show(c.team);
    r.deals.push({ team });
    if (whole.includes(c)) {
      const next = (c.fromSeason ?? x.season) > x.season, same = whole.filter((o) => o !== c && o.status === 'active' && o.team === c.team && samePerson(o, c, x.aliases));
      if (c.status === 'active' && recent(c.signed)) moves.push({ key: r.key, team, kind: next && same.length ? 'stays' : 'in', date: c.signed, ...(next ? { next: true as const } : {}), ...(c.role === 'main' ? { main: true as const } : {}), ...(!next && whole.some((o) => o !== c && o.team === c.team && samePerson(o, c, x.aliases) && o.signed <= c.signed && (o.status === 'active' || (!!o.ended && Math.abs(Date.parse(o.ended) - Date.parse(c.signed)) < 7 * 86_400_000))) ? { again: true as const } : {}) });
      if (c.status === 'ended' && recent(c.ended) && !same.length) moves.push({ key: r.key, team, kind: 'out', date: c.ended!, ...(endedBy(c) === 'team' ? { by: 'team' as const } : {}), ...(HUSH.test(c.endReason ?? '') ? { hush: true as const } : {}), ...(c.role === 'main' ? { main: true as const } : {}) });
      if (c.status === 'ended' && c.ended && c.ended > (x.races[0]?.date ?? '') && !same.length) left.push({ r, team, date: c.ended });
    }
    if (heldIn(c, x.season + 1, x.season)) { r.next = team; if (c.role === 'main') r.nextMain = true; else delete r.nextMain; }
    if (inForce(c, x.today, x.races, x.season) && c.role === 'main' && c.signed > (x.races[0]?.date ?? '')) r.since = c.signed;
    if (inForce(c, x.today, x.races, x.season) && whole.includes(c) && c.until) r.until = Math.max(r.until ?? 0, c.until);
    if (inForce(c, x.today, x.races, x.season)) r.seats.push({ team, league: c.league, role: roleOn(c, x.today) });
  }
  for (const s of x.signups) who(s.name, s.discordId);
  const pending = x.contracts.filter((c) => c.status === 'rumoured' && c.proposal).map((c): Pending => ({
    key: who(c.driver, c.discordId ?? signed.get(keyOf(c.driver))).key, team: x.show(c.team), league: c.league, role: c.role, ref: c.proposal!, ...((c.fromSeason ?? x.season) > x.season ? { next: true as const } : {}),
    ...(!c.rounds?.length && whole.some((o) => o.team === c.team && o.status === 'active' && samePerson(o, c, x.aliases)) ? { stays: true as const } : {}), ...(c.loanFrom ? { from: x.show(c.loanFrom) } : {}),
    ...(c.rounds?.length ? { tracks: c.rounds.map((n) => x.races.find((r) => r.round === n)?.track).filter((t): t is string => !!t) } : {}), ...(x.agreed?.has(c.proposal!) ? { agreed: true as const } : {}),
  }));
  // Where they came from: whoever they left this season, and before that the team they finished last season with.
  const now = new Map<string, string>(); for (const t of x.teams) for (const n of [t.name, x.show(t.name), ...(x.oldNames?.[x.show(t.name)] ?? [])]) now.set(n.toLowerCase().trim(), x.show(t.name));
  for (const r of racers.values()) {
    const old = x.sheet?.before?.[r.key], all = [...left.filter((l) => l.r === r).sort((a, b) => b.date.localeCompare(a.date)).map((l) => l.team), ...(old && now.has(old.toLowerCase().trim()) ? [now.get(old.toLowerCase().trim())!] : [])];
    const was = [...new Set(all)].filter((t) => now.has(t.toLowerCase()) && !r.seats.some((s) => s.team === t)); if (was.length) r.was = was;
  }
  // The team he drove for that night, by the same rule as on his own page.
  const mine = new Map<string, Contract[]>(), dealsOf = (name: string) => mine.get(name) ?? (mine.set(name, x.contracts.filter((c) => samePerson({ driver: c.driver }, { driver: name }, x.aliases))), mine.get(name)!), about = { races: x.races, season: x.season, team: x.show };
  const drove = (l: League, round: number, c: { key: string; name: string; team: string }) => x.show(racedFor(c.name, l, round, x.sheet![l].moved?.[`${round}/${c.key}`] ?? c.team, dealsOf(c.name), x.lineups, about));
  const reigns = (x.changes ?? []).map((c): Reign => { const r = [...racers.values()].find((r) => samePerson({ driver: r.name }, { driver: c.name }, x.aliases)); return { ...c, team: x.show(c.team), ...(r ? { key: r.key } : {}) }; });
  for (const r of racers.values()) r.seats.sort((a, b) => ORDER[a.role] - ORDER[b.role] || a.league.localeCompare(b.league));
  return {
    season: x.season, racers: [...racers.values()], teams: x.teams.map((t) => ({ name: x.show(t.name), league: t.league, bosses: x.bosses?.[t.name] ?? [] })),
    races: x.races.map((r) => ({ ...r, lock: { L1: x.lock(r, 'L1'), L2: x.lock(r, 'L2') } })),
    rounds: x.sheet ? LEAGUES.flatMap((l) => x.sheet![l].rounds.filter((r) => r.races.length && r.races.every(isIn)).map((r) => ({
      league: l, round: r.round, track: r.track, final: x.races.some((y) => y.round === r.round && x.final(y)),
      races: r.races.map((y) => ({ place: Object.fromEntries(y.cars.map((c) => [c.key, c.place])), team: Object.fromEntries(y.cars.map((c) => [c.key, drove(l, r.round, c)])) })) }))) : [],
    ...(x.sheet ? { works: { L1: x.sheet.L1.teams.map((t) => ({ name: x.show(t.name), pts: t.pts })), L2: x.sheet.L2.teams.map((t) => ({ name: x.show(t.name), pts: t.pts })) } } : {}),
    pending, moves, reigns, makers: { L1: x.sheet?.L1.teams.map((t) => x.show(t.name)) ?? [], L2: x.sheet?.L2.teams.map((t) => x.show(t.name)) ?? [] },
    table: { L1: x.sheet?.L1.drivers.map((d) => ({ key: d.key, pts: d.pts })) ?? [], L2: x.sheet?.L2.drivers.map((d) => ({ key: d.key, pts: d.pts })) ?? [] },
  };
}

/** Who finished ahead over a round. Two sprints: more races ahead, then the better single finish. Null: level. Undefined: one of them didn't start. */
export function ahead(r: Pick<RoundFacts, 'races'>, a: string, b: string): string | null | undefined {
  const n = (p: Finish) => (p === 'DNF' ? Infinity : p), both = r.races.filter((x) => x.place[a] !== undefined && x.place[b] !== undefined);
  if (!both.length) return undefined;
  let score = 0; for (const x of both) score += Math.sign(n(x.place[b]) - n(x.place[a])) || 0; // both out: Infinity - Infinity, which counts for nobody
  if (score) return score > 0 ? a : b;
  const best = (k: string) => Math.min(...both.map((x) => n(x.place[k]))), [x, y] = [best(a), best(b)];
  return x === y ? null : x < y ? a : b;
}
/** Best finish of a round, or DNF. Undefined: didn't start. */
export function finish(r: Pick<RoundFacts, 'races'>, k: string): Finish | undefined {
  const all = r.races.map((x) => x.place[k]).filter((p): p is Finish => p !== undefined), n = all.filter((p): p is number => p !== 'DNF');
  return n.length ? Math.min(...n) : all.length ? 'DNF' : undefined;
}
