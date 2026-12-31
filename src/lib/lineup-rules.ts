// Lineup rules for /lineup. Pure functions, shared by the bot and (later) the website.
// Rulebook: 3.1 (two drivers per round), 3.7 (Sparks Law), 3.9 (racing in both leagues), 5.x (race and qualifying bans).
import { inForce, inLeagueTwo, leagueOneRounds, norm, roleOn, samePerson, type Contract, type League, type Race, type Rules, type Start } from './contract-rules';

export type LineupDriver = { name: string; discordId?: string };
export type Entry = { drivers: LineupDriver[]; by: string; at: string; late?: boolean; approvedBy?: string };
export type BanKind = 'race' | 'quali' | 'half-quali' | 'season';
export type Ban = LineupDriver & { league: League; round: number; kind: BanKind; by: string };
/** A season ban (5.4) covers both leagues, from its round on. Every other penalty is for one league and round. */
export const banApplies = (b: Ban, league: League, round: number) => (b.kind === 'season' ? round >= b.round : b.round === round && b.league === league);
/** board: the forum post (or message) that always shows the current lineups. */
export type LeagueRound = { board?: { channel: string; message: string }; teams: Record<string, Entry> };
export type LineupsDoc = { season: number; rounds: Record<string, Partial<Record<League, LeagueRound>>>; bans: Ban[]; [k: string]: unknown };

export const BAN_LABEL: Record<BanKind, string> = { race: 'race ban', season: 'season ban', quali: 'qualifying ban', 'half-quali': 'half qualifying ban' };
const asPerson = (d: LineupDriver) => ({ driver: d.name, discordId: d.discordId });
const leagueName = (l: League) => (l === 'L1' ? 'League 1' : 'League 2');

/** UTC time of a London wall-clock time, in GMT or BST. */
export function londonTime(date: string, hhmm: string): Date {
  const guess = new Date(`${date}T${hhmm}:00Z`);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(guess).map((x) => [x.type, x.value]));
  const shown = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`);
  return new Date(guess.getTime() - (shown - guess.getTime()));
}

/** Contracts that let a driver race for a team in a round. */
export function available(contracts: Contract[], team: string, race: Race, races: Race[], season: number) {
  return contracts.filter((c) => c.team === team && inForce(c, race.date, races, season) && (!c.rounds?.length || c.rounds.includes(race.round)));
}

/** Find a team's contract from an autocomplete value (contract id) or a typed name. */
export function pick(list: Contract[], value: string, aliases: Record<string, string[]>): Contract | Contract[] {
  const byId = list.find((c) => c.id === value);
  if (byId) return byId;
  const exact = list.filter((c) => samePerson(c, { driver: value }, aliases));
  const found = exact.length ? exact : list.filter((c) => norm(value) && norm(c.driver).split(' ').some((w) => w === norm(value)));
  const people = found.filter((c, i) => found.findIndex((x) => samePerson(x, c, aliases)) === i);
  return people.length === 1 ? people[0] : people;
}

export type LineupInput = {
  team: string; league: League; race: Race; drivers: LineupDriver[];
  contracts: Contract[]; doc: LineupsDoc; rules: Rules; races: Race[]; season: number; aliases: Record<string, string[]>;
  /** undefined: skip the 5-round limit; null: results unreadable. */
  starts?: Start[] | null;
};

/** Errors block a lineup. Notes are shown with it. */
export function checkLineup(x: LineupInput): { ok: boolean; errors: string[]; notes: string[] } {
  const errors: string[] = [], notes: string[] = [];
  const { race, league, aliases } = x;
  const same = (a: LineupDriver, b: LineupDriver) => samePerson(asPerson(a), asPerson(b), aliases);
  if (x.drivers.length > 2) errors.push('A team can enter two drivers at most (3.1).');
  if (x.drivers.length === 2 && same(x.drivers[0], x.drivers[1])) errors.push(`${x.drivers[0].name} is in the lineup twice.`);

  const squad = available(x.contracts, x.team, race, x.races, x.season);
  for (const d of x.drivers) {
    const who = asPerson(d);
    const c = squad.find((k) => samePerson(k, who, aliases));
    if (!c) { errors.push(`${d.name} has no contract with ${x.team} for Round ${race.round}. Use /sign first.`); continue; }
    const mine = x.contracts.filter((k) => samePerson(k, who, aliases));

    if (mine.some((k) => k.league === league && k.status !== 'rumoured' && k.gardeningLeave?.includes(race.round)))
      errors.push(`${d.name} must sit out Round ${race.round} under Sparks Law (3.7).`);
    if (league === 'L2' && mine.some((k) => k.league === 'L1' && inForce(k, race.date, x.races, x.season) && roleOn(k, race.date) === 'main'))
      errors.push(`${d.name} is a League 1 main driver, so he can't race in League 2 (3.9.2).`);

    for (const b of x.doc.bans.filter((k) => banApplies(k, league, race.round) && same(k, d))) {
      if (b.kind === 'season') errors.push(`${d.name} is banned for the rest of the season (5.4).`);
      else if (b.kind === 'race') errors.push(`${d.name} has a race ban for Round ${race.round}.`);
      else notes.push(`${d.name} has a ${BAN_LABEL[b.kind]} this round.`);
    }

    for (const l of ['L1', 'L2'] as League[]) {
      for (const [team, e] of Object.entries(x.doc.rounds[race.round]?.[l]?.teams ?? {})) {
        if ((team === x.team && l === league) || !e.drivers.some((k) => same(k, d))) continue;
        if (l === league) errors.push(`${d.name} is already in ${team}'s lineup for this round.`);
        else notes.push(`${d.name} is also racing in ${leagueName(l)} this round, for ${team}.`);
      }
    }

    if (x.starts !== undefined && league === 'L1' && roleOn(c, race.date) !== 'main') {
      if (x.starts === null) notes.push(`The results couldn't be read, so ${d.name}'s ${x.rules.leagueOneCap}-round League 1 limit wasn't checked (3.9.3).`);
      else if (inLeagueTwo(who, x.starts, x.contracts, race.date, x.races, x.season, aliases)) {
        const used = leagueOneRounds(who, x.starts, x.contracts, x.races, x.season, aliases).filter((r) => r !== race.round);
        if (used.length >= x.rules.leagueOneCap) errors.push(`${d.name} races in League 2 and has used all ${x.rules.leagueOneCap} of his League 1 rounds (R${used.join(', R')}) (3.9.3).`);
        else notes.push(`${d.name}: this is League 1 round ${used.length + 1} of ${x.rules.leagueOneCap} (3.9.3).`);
      }
    }
  }
  return { ok: !errors.length, errors, notes };
}
