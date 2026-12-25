// Contracts and transfers for the website, from src/data/contracts.json (written by the Joao Contracts bot).
// Rules shared with the bot are in ./contract-rules.
import data from '../data/contracts.json';
import season from '../data/season5.json';
import { londonDate } from './racelights';
import { inForce, isOldNews, roleOn, samePerson, norm, type Contract, type Race, type Role } from './contract-rules';

export type { Contract, Role } from './contract-rules';

export const SEASON: number = data.season;
export const aliases = data.aliases as Record<string, string[]>;
export const contracts = (data.contracts as Contract[]).filter((c, _, all) => !isOldNews(c, all, aliases));
export const races: Race[] = (season.calendar as any[]).filter((c) => c.type === 'race').map((c) => ({ round: c.round, date: c.date, track: c.track }));

const display = (season as any).displayNames as Record<string, string>;
export const teamName = (t: string) => display[t] ?? t;
export const teamColor = (t: string) => (season.teamColors as Record<string, string>)[teamName(t)] ?? (season.teamColors as Record<string, string>)[t] ?? '#777777';

export const today = () => londonDate(new Date());
/** The next round not yet raced (by date). */
export const nextRace = (date = today()) => races.find((r) => r.date >= date) ?? null;

export const leagueName = (l: string) => (l === 'L1' ? 'League 1' : 'League 2');
export const roleLabel = (r: Role) => (r === 'one-off' ? 'One-off' : r === 'loan' ? 'Loan' : r === 'main' ? 'Main driver' : 'Reserve');

/** True for a contract that starts in a later season. */
export const isFuture = (c: Contract) => c.status !== 'rumoured' && (c.fromSeason ?? SEASON) > SEASON;

/** The current-season contract a future one carries on from (same driver, same team): that makes it an extension. */
export function extends_(f: Contract) {
  if (!isFuture(f)) return undefined;
  return contracts.find((c) => c !== f && c.team === f.team && c.status !== 'rumoured' && !c.rounds?.length
    && (c.fromSeason ?? SEASON) <= SEASON && (c.until ?? SEASON) < (f.fromSeason ?? SEASON) && samePerson(c, f, aliases));
}

/** The extension signed for a current contract, if any. */
export const extensionOf = (c: Contract) => contracts.find((f) => f !== c && extends_(f) === c);

export function termLabel(c: Contract, ext?: Contract) {
  if (ext) return `End of Season ${ext.until ?? ext.fromSeason}`;
  if (c.rounds?.length) {
    const rs = c.rounds.map((n) => races.find((r) => r.round === n));
    return rs.map((r, i) => (r ? `R${r.round} ${r.track}` : `Round ${c.rounds![i]}`)).join(', ');
  }
  if ((c.fromSeason ?? SEASON) > SEASON) return c.until === c.fromSeason ? `Season ${c.fromSeason}` : `Seasons ${c.fromSeason}-${c.until}`;
  return `End of Season ${c.until ?? SEASON}`;
}

const fmt = (ymd: string) => new Date(ymd + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const shortDate = fmt;

export type Move = {
  date: string;
  kind: 'signed' | 'released' | 'promoted' | 'demoted' | 'rumour';
  contract: Contract;
  text: string;
};

/** Every signing, release, role change and rumour, newest first. */
export function moves(): Move[] {
  const out: Move[] = [];
  for (const c of contracts) {
    const who = c.driver, team = teamName(c.team);
    if (c.status === 'rumoured') {
      out.push({ date: c.signed, kind: 'rumour', contract: c, text: `${who} linked with ${team}` });
      continue;
    }
    const ahead = (c.fromSeason ?? SEASON) > SEASON ? ` for Season ${c.fromSeason}` : '';
    if (extends_(c)) {
      const to = c.until && c.until !== c.fromSeason ? `the end of Season ${c.until}` : `Season ${c.fromSeason}`;
      out.push({ date: c.signed, kind: 'signed', contract: c, text: `${team} extend ${who}'s contract to ${to}` });
      continue;
    }
    const as = c.role === 'loan' ? `on loan from ${teamName(c.loanFrom ?? '')}` : c.role === 'one-off' ? `as a one-off for ${termLabel(c)}` : `as ${c.role === 'main' ? 'a main driver' : 'a reserve'}`;
    out.push({ date: c.signed, kind: 'signed', contract: c, text: `${team} sign ${who} ${as}${ahead}` });
    for (const m of c.moves ?? []) {
      out.push({ date: m.date, kind: m.role === 'main' ? 'promoted' : 'demoted', contract: c, text: `${team} move ${who} to ${m.role === 'main' ? 'a main seat' : 'reserve'}` });
    }
    if (c.status === 'ended' && c.ended && !c.rounds?.length) {
      out.push({ date: c.ended, kind: 'released', contract: c, text: `${who} leaves ${team}${c.endReason ? `: ${c.endReason.charAt(0).toLowerCase()}${c.endReason.slice(1)}` : ''}` });
    }
  }
  return out.sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
}

/** Contracts in force today (and rumoured ones, flagged), for one team. Short one-offs/loans only while still to come. */
export function teamSheet(team: string, date = today()) {
  const mine = contracts.filter((c) => c.team === team || teamName(c.team) === team);
  const live = mine.filter((c) => inForce(c, date, races, SEASON));
  const withRole = live.map((c) => ({ c, role: roleOn(c, date), ext: extensionOf(c) }));
  return {
    mains: withRole.filter((x) => x.role === 'main'),
    reserves: withRole.filter((x) => x.role === 'reserve'),
    short: withRole.filter((x) => x.role === 'one-off' || x.role === 'loan'),
    rumoured: mine.filter((c) => c.status === 'rumoured'),
    /** Signed for a later season and not an extension of a current deal here: new arrivals. */
    future: mine.filter((c) => isFuture(c) && !extends_(c)),
  };
}

/** All of a driver's contracts this season, newest first, matched by name (with aliases). */
export function driverContracts(name: string) {
  return contracts
    .filter((c) => samePerson(c, { driver: name }, aliases))
    .sort((a, b) => (a.signed < b.signed ? 1 : -1));
}

/** Drivers serving Sparks Law gardening leave at the next round. */
export function onLeave(date = today()) {
  const next = nextRace(date);
  if (!next) return [];
  return contracts.filter((c) => c.status !== 'ended' && c.gardeningLeave?.includes(next.round)).map((c) => ({ c, race: next }));
}

/** Teams with at least one contract, in league order, using the bot's team list order where possible. */
export function teamsWithContracts() {
  const seen = new Map<string, 'L1' | 'L2'>();
  const out = ((season as any).withdrawnTeams ?? []) as string[];
  for (const c of contracts) if (!seen.has(c.team) && !out.includes(c.team)) seen.set(c.team, c.league);
  return [...seen.entries()].map(([name, league]) => ({ name, league })).sort((a, b) => (a.league === b.league ? norm(a.name) < norm(b.name) ? -1 : 1 : a.league < b.league ? -1 : 1));
}

/**
 * The transfer market: drivers who raced this season with no contract now, deals running out at the end of this season
 * (with no extension), and everything already signed for next season.
 */
export function market(roster: { name: string; team?: string; league?: string }[], date = today()) {
  const live = contracts.filter((c) => inForce(c, date, races, SEASON));
  const freeAgents = roster.filter((d) => !live.some((c) => samePerson(c, { driver: d.name }, aliases)) && !contracts.some((c) => isFuture(c) && samePerson(c, { driver: d.name }, aliases)));
  const expiring = live.filter((c) => !c.rounds?.length && c.role !== 'loan' && c.role !== 'one-off' && (c.until ?? SEASON) === SEASON && !extensionOf(c))
    .sort((a, b) => (a.league === b.league ? teamName(a.team).localeCompare(teamName(b.team)) : a.league < b.league ? -1 : 1));
  const signedNext = contracts.filter(isFuture).map((c) => ({ c, ext: !!extends_(c) }));
  return { freeAgents, expiring, signedNext };
}

export const updated = data.updated;
export const sourceNote = data.source;
