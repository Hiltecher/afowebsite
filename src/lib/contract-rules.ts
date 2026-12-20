// AFO contract rules, shared by the website (src/lib/contracts.ts) and the Joao Contracts bot (contracts-bot/).
// Pure functions only: no Astro, no Node, no Worker APIs, so both sides can import this file.
//
// Rulebook references: 3.1 / 3.1.1 seat limits, 3.7 Sparks Law, 3.9.2 league combinations, 9.1 contract format.
// Tunable values live in src/data/contract-rules.json.

export type Role = 'main' | 'reserve' | 'one-off' | 'loan';
export type League = 'L1' | 'L2';
export type Status = 'active' | 'ended' | 'rumoured';

export type Contract = {
  id: string;
  driver: string;
  discordId?: string;
  team: string;
  league: League;
  role: Role;
  /** Date of the driver's consent (rulebook 3.7.3), YYYY-MM-DD. */
  signed: string;
  /** Contract runs to the end of this season... */
  until?: number;
  /** First season the contract covers, when signed ahead of time (default: the current season). */
  fromSeason?: number;
  /** ...or covers only these rounds of the current season (one-offs and short loans). */
  rounds?: number[];
  clause: string | null;
  status: Status;
  ended?: string;
  endReason?: string;
  /** Rounds the driver may not race under Sparks Law (3.7). */
  gardeningLeave?: number[];
  loanFrom?: string;
  /** Role changes within the same team, oldest first. */
  moves?: { date: string; role: Role }[];
  note?: string;
  approvedBy?: string;
  message?: string;
};

export type Rules = {
  maxMains: number;
  maxReserves: number;
  sparksLaw: { afterRound: number; crossLeague: boolean; teamReleaseCounts: boolean; exempt: Role[] };
  oneOffMaxRounds: number;
  teams: { name: string; league: League }[];
};

export type Race = { round: number; date: string; track?: string };

export const norm = (n: string) =>
  n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/ı/g, 'i').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Same person? Matches on Discord id when both sides have one, otherwise on the normalised name (plus aliases). */
export function samePerson(a: { driver: string; discordId?: string }, b: { driver: string; discordId?: string }, aliases: Record<string, string[]> = {}) {
  if (a.discordId && b.discordId) return a.discordId === b.discordId;
  const names = (n: string) => {
    const k = norm(n);
    const out = new Set([k]);
    for (const [main, alts] of Object.entries(aliases)) {
      const all = [main, ...alts].map(norm);
      if (all.includes(k)) all.forEach((x) => out.add(x));
    }
    return out;
  };
  const A = names(a.driver);
  const B = names(b.driver);
  if ([...B].some((x) => A.has(x))) return true;
  // Discord nicknames carry extras ("Paul Meißner #71 🇩🇪", "Joshi [G*59]"): match when every word of the
  // shorter name (at least two words) appears in the longer one.
  const words = (n: string) => new Set(norm(n).split(' ').filter((w) => w && !/^\d+$/.test(w)));
  const wa = words(a.driver), wb = words(b.driver);
  const [small, big] = wa.size <= wb.size ? [wa, wb] : [wb, wa];
  return small.size >= 2 && [...small].every((w) => big.has(w));
}

/** A display name for a driver from a Discord nickname: drops car numbers, flags, emoji and [tags]. */
export function cleanName(n: string) {
  return n
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/#\s*\d+/g, ' ')
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{FE0F}\u{200D}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The race on or after a date (a signing on race day counts for that day's race). */
export function raceOnOrAfter(date: string, races: Race[]) {
  return [...races].sort((a, b) => a.round - b.round).find((r) => r.date >= date) ?? null;
}

/** Role on a given date, after any promotions or demotions. */
export function roleOn(c: Contract, date: string): Role {
  let role = c.role;
  for (const m of c.moves ?? []) if (m.date <= date) role = m.role;
  return role;
}

/**
 * Is the contract in force on `date`? Ended contracts stop on their end date. Rumoured ones never count.
 * Round contracts stop after their last round's race day.
 */
export function inForce(c: Contract, date: string, races: Race[], season: number) {
  if (c.status === 'rumoured') return false;
  if ((c.fromSeason ?? season) > season) return false;
  if (c.signed > date) return false;
  if (c.status === 'ended' && c.ended && c.ended <= date) return false;
  if (c.rounds?.length) {
    const last = races.find((r) => r.round === Math.max(...c.rounds!));
    return last ? last.date >= date : false;
  }
  return (c.until ?? season) >= season;
}

/** Is the contract held for (some of) a whole future season? Ignores dates: used for signings made ahead of time. */
export function heldIn(c: Contract, target: number, season: number) {
  if (c.status === 'rumoured' || c.rounds?.length) return false;
  if (c.status === 'ended') return false;
  return (c.fromSeason ?? season) <= target && (c.until ?? season) >= target;
}

/** Role a contract ends up with (after every recorded move). */
const lastRole = (c: Contract) => roleOn(c, '9999-12-31');

export type Proposal =
  | { kind: 'sign'; contract: Omit<Contract, 'id' | 'status'> }
  | { kind: 'release'; contractId: string; date: string; reason: string; byTeam: boolean }
  | { kind: 'move'; contractId: string; date: string; role: Role };

export type Verdict = { ok: boolean; errors: string[]; warnings: string[]; gardeningLeave?: number[] };

const roleName = (r: Role) => (r === 'one-off' ? 'one-off driver' : r === 'loan' ? 'loan driver' : `${r} driver`);
const leagueName = (l: League) => (l === 'L1' ? 'League 1' : 'League 2');

/** Seats a team has filled on a date, by role. One-offs and loans don't take a seat. */
export function seats(contracts: Contract[], team: string, date: string, races: Race[], season: number, except?: Contract) {
  const live = contracts.filter((c) => c.team === team && c !== except && (!except || !samePerson(c, except)) && inForce(c, date, races, season));
  return {
    mains: live.filter((c) => roleOn(c, date) === 'main'),
    reserves: live.filter((c) => roleOn(c, date) === 'reserve'),
  };
}

/**
 * Check a proposed signing, release or role change against the contracts already in force.
 * Errors block the proposal. Warnings go to the board with it. `gardeningLeave` is the Sparks Law ban, if any.
 */
export function check(p: Proposal, contracts: Contract[], rules: Rules, races: Race[], season: number, aliases: Record<string, string[]> = {}): Verdict {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (p.kind === 'release' || p.kind === 'move') {
    const c = contracts.find((x) => x.id === p.contractId);
    if (!c) return { ok: false, errors: ['That contract does not exist.'], warnings };
    if (!inForce(c, p.date, races, season)) errors.push(`${c.driver}'s contract with ${c.team} is not in force.`);
    if (p.kind === 'move') {
      if (p.role === 'one-off' || p.role === 'loan') errors.push('A driver can only be moved between main and reserve.');
      if (roleOn(c, p.date) === p.role) errors.push(`${c.driver} is already a ${p.role} driver at ${c.team}.`);
      const s = seats(contracts, c.team, p.date, races, season, c);
      if (p.role === 'main' && s.mains.length >= rules.maxMains)
        errors.push(`${c.team} already have ${s.mains.length} main drivers (${s.mains.map((x) => x.driver).join(', ')}). Move one to reserve first.`);
      if (p.role === 'reserve' && s.reserves.length >= rules.maxReserves)
        errors.push(`${c.team} already have ${s.reserves.length} reserves (${s.reserves.map((x) => x.driver).join(', ')}), the most allowed (3.1.1).`);
    }
    return { ok: errors.length === 0, errors, warnings };
  }

  const n = p.contract;
  const date = n.signed;
  if ((n.fromSeason ?? season) > season) return checkFuture(n, contracts, rules, season, aliases);
  const team = rules.teams.find((t) => t.name === n.team);
  if (!team) errors.push(`"${n.team}" is not a registered team.`);
  else if (team.league !== n.league) errors.push(`${n.team} race in ${leagueName(team.league)}, not ${leagueName(n.league)}.`);

  const short = n.role === 'one-off' || n.role === 'loan';
  if (n.role === 'one-off') {
    if (!n.rounds?.length) errors.push('A one-off needs the round it covers.');
    else if (n.rounds.length > rules.oneOffMaxRounds) errors.push(`A one-off covers ${rules.oneOffMaxRounds} round. For more, sign a reserve or arrange a loan.`);
  }
  if (n.role === 'loan' && !n.loanFrom) errors.push('A loan needs the team the driver is loaned from.');
  for (const r of n.rounds ?? []) {
    const race = races.find((x) => x.round === r);
    if (!race) errors.push(`There is no Round ${r} on the calendar.`);
    else if (race.date < date) errors.push(`Round ${r} has already been run.`);
  }
  if (!n.rounds?.length && (n.until ?? 0) < season) errors.push(`A contract must run to at least the end of Season ${season}.`);

  const mine = contracts.filter((c) => samePerson(c, n, aliases));
  const live = mine.filter((c) => inForce(c, date, races, season));

  // Already at this team.
  const here = live.find((c) => c.team === n.team && !(c.rounds?.length));
  if (here && !short) errors.push((n.until ?? season) > (here.until ?? season)
    ? `${n.driver} is already signed to ${n.team} until the end of Season ${here.until ?? season}. To extend, sign him again with "starts" set to Season ${(here.until ?? season) + 1}.`
    : `${n.driver} is already signed to ${n.team} as a ${roleOn(here, date)} driver. Use /move to change role.`);

  // Under contract elsewhere.
  for (const c of live) {
    if (c.team === n.team) continue;
    const theirs = roleOn(c, date);
    if (c.league === n.league) {
      if (c.rounds?.length) continue; // a one-off or short loan elsewhere doesn't hold the driver
      if (n.role === 'loan' && n.loanFrom === c.team) continue; // loaned out by the team that holds him
      errors.push(n.role === 'one-off'
        ? `${n.driver} is under contract with ${c.team}. To use him, arrange a loan from ${c.team} (/loan).`
        : `${n.driver} is still under contract with ${c.team} (${roleName(theirs)}). ${c.team} must release him first.`);
    } else {
      // 3.9.2: an L2 main may also be an L1 reserve; an L1 main may not race in League 2 at all.
      const l1Role = c.league === 'L1' ? theirs : n.role;
      // Anything else (an L2 main or reserve who is an L1 reserve, one-off or loan driver) is allowed.
      if (l1Role === 'main') errors.push(`${n.driver} cannot be a League 1 main driver and also drive in League 2 (${c.team}).`);
    }
  }

  // Seats.
  if (!short && team) {
    const s = seats(contracts, n.team, date, races, season);
    if (n.role === 'main' && s.mains.length >= rules.maxMains)
      errors.push(`${n.team} already have ${s.mains.length} main drivers (${s.mains.map((x) => x.driver).join(', ')}). Move one to reserve or release one first.`);
    if (n.role === 'reserve' && s.reserves.length >= rules.maxReserves)
      errors.push(`${n.team} already have ${s.reserves.length} reserves (${s.reserves.map((x) => x.driver).join(', ')}), the most allowed (3.1.1).`);
  }

  // Sparks Law (3.7): a mid-season move after leaving a contract at another team.
  let gardeningLeave: number[] | undefined;
  const start = races.find((r) => r.round === rules.sparksLaw.afterRound);
  if (start && date > start.date && !rules.sparksLaw.exempt.includes(n.role)) {
    const broke = mine.find((c) =>
      c.team !== n.team && c.status === 'ended' && !(c.rounds?.length) && c.ended && c.ended > start.date && c.ended <= date
      && (rules.sparksLaw.crossLeague || c.league === n.league)
      && (rules.sparksLaw.teamReleaseCounts || !/terminated by the team|released by the team/i.test(c.endReason ?? '')));
    if (broke) {
      const next = raceOnOrAfter(date, races);
      if (next) {
        gardeningLeave = [next.round];
        warnings.push(`Sparks Law: ${n.driver} left ${broke.team} on ${broke.ended}, so he must sit out Round ${next.round}${next.track ? ` (${next.track})` : ''}.`);
      }
    }
  }

  if (!n.clause) warnings.push('No release clause given: it will be recorded as "Release clause is none" (9.1.2).');
  return { ok: errors.length === 0, errors, warnings, gardeningLeave };
}

/** A signing that starts in a later season (an extension or a pre-contract). Sparks Law doesn't apply across seasons. */
function checkFuture(n: Omit<Contract, 'id' | 'status'>, contracts: Contract[], rules: Rules, season: number, aliases: Record<string, string[]>): Verdict {
  const errors: string[] = [];
  const warnings: string[] = [];
  const from = n.fromSeason!;
  const team = rules.teams.find((t) => t.name === n.team);
  if (!team) errors.push(`"${n.team}" is not a registered team.`);
  else if (team.league !== n.league) errors.push(`${n.team} race in ${leagueName(team.league)}, not ${leagueName(n.league)}.`);
  if (n.role === 'one-off' || n.role === 'loan' || n.rounds?.length) errors.push('One-offs and loans can only be signed for the current season.');
  if ((n.until ?? 0) < from) errors.push(`A contract starting in Season ${from} must run to at least the end of Season ${from}.`);

  for (let s = from; s <= (n.until ?? from); s++) {
    const held = contracts.filter((c) => samePerson(c, n, aliases) && heldIn(c, s, season));
    for (const c of held) {
      if (c.team === n.team) errors.push(`${n.driver} is already signed to ${n.team} for Season ${s}.`);
      else if (c.league === n.league) errors.push(`${n.driver} is already signed to ${c.team} for Season ${s}. ${c.team} must release him first.`);
      else if ((c.league === 'L1' ? lastRole(c) : n.role) === 'main') errors.push(`${n.driver} cannot be a League 1 main driver and also drive in League 2 in Season ${s} (${c.team}).`);
    }
    if (team) {
      const live = contracts.filter((c) => c.team === n.team && heldIn(c, s, season) && !samePerson(c, n, aliases));
      const mains = live.filter((c) => lastRole(c) === 'main'), reserves = live.filter((c) => lastRole(c) === 'reserve');
      if (n.role === 'main' && mains.length >= rules.maxMains)
        errors.push(`${n.team} already have ${mains.length} main drivers signed for Season ${s} (${mains.map((x) => x.driver).join(', ')}).`);
      if (n.role === 'reserve' && reserves.length >= rules.maxReserves)
        errors.push(`${n.team} already have ${reserves.length} reserves signed for Season ${s} (${reserves.map((x) => x.driver).join(', ')}), the most allowed (3.1.1).`);
    }
  }
  if (!n.clause) warnings.push('No release clause given: it will be recorded as "Release clause is none" (9.1.2).');
  return { ok: errors.length === 0, errors: [...new Set(errors)], warnings };
}

/** The rulebook 9.1 sentence for a contract. */
export function formatContract(c: Pick<Contract, 'team' | 'driver' | 'role' | 'until' | 'rounds' | 'clause' | 'loanFrom' | 'league' | 'fromSeason'>, season: number) {
  const from = c.fromSeason ?? season;
  const until = c.until ?? season;
  const term = c.rounds?.length
    ? (c.rounds.length === 1 ? `for Round ${c.rounds[0]}` : `for Rounds ${c.rounds.join(', ')}`)
    : from > season ? (until === from ? `for Season ${from}` : `for Seasons ${from} to ${until}`)
    : until === season ? `for the rest of Season ${season}` : `until the end of Season ${until}`;
  const as = c.role === 'loan' ? `on loan from ${c.loanFrom}` : `as ${c.role === 'one-off' ? 'a one-off driver' : `a ${c.role} driver`}`;
  return `${c.team} signs ${c.driver} ${as} (${leagueName(c.league)}) ${term}. Release clause is ${c.clause?.trim() || 'none'}.`;
}
