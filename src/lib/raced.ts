// Which team a driver raced for in a round this season. The Results tab has one team per driver for the whole season, so somebody who changed
// teams, or stood in for a night, reads as one of them all along. Used by the driver and team pages and by the Motorhome, so that they agree.
// Pure: the bot runs it too.
import { inForce, roleOn, samePerson, type Contract, type Race } from './contract-rules';

type League = 'L1' | 'L2';
type Pts = { key: string; rounds: Map<number, number> };
/**
 * The constructors table has the right split: where a driver's points are exactly what their team is over and another team is under in a round,
 * they drove for the other team that round. `ran`: who started that round, and the team the sheet gives them. Keys of the answer: "round/driver".
 */
export function byPoints(rounds: number[], ran: (round: number) => Map<string, string>, drivers: Pts[], teams: Pts[]): Map<string, string> {
  const moved = new Map<string, string>();
  for (const round of rounds) {
    const who = ran(round), got = drivers.map((x) => ({ key: x.key, pts: x.rounds.get(round) ?? 0 })).filter((x) => x.pts > 0 && who.has(x.key));
    const off = teams.map((t) => ({ name: t.key, by: (t.rounds.get(round) ?? 0) - got.filter((x) => who.get(x.key) === t.key).reduce((n, x) => n + x.pts, 0) })).filter((t) => Math.abs(t.by) > 0.01);
    for (const over of off.filter((t) => t.by < 0)) {
      const under = off.filter((t) => Math.abs(t.by + over.by) < 0.01), him = got.filter((x) => who.get(x.key) === over.name && Math.abs(x.pts + over.by) < 0.01);
      if (under.length === 1 && him.length === 1) moved.set(`${round}/${him[0].key}`, under[0].name);
    }
  }
  return moved;
}

type Lineups = { rounds: Record<string, Partial<Record<League, { teams: Record<string, { drivers: { name: string }[] }> }>> | undefined> };
export type About = { races: Race[]; season: number; /** One name for a team, whatever it is written as. */ team: (t: string) => string };
export const dayOf = (races: Race[], round: number) => races.find((r) => r.round === round)?.date ?? '';
export const lineupTeam = (doc: Lineups | null | undefined, name: string, league: League, round: number) => Object.entries(doc?.rounds[String(round)]?.[league]?.teams ?? {}).find(([, e]) => e.drivers.some((d) => samePerson({ driver: d.name }, { driver: name })))?.[0];
/** A one-off or short loan that covers this round. */
export const roundDeal = (deals: Contract[], league: League, round: number, x: About) => { const day = dayOf(x.races, round); return deals.find((c) => c.league === league && c.status !== 'rumoured' && c.rounds?.includes(round) && c.signed <= day && !(c.status === 'ended' && c.ended && c.ended <= day)); };
/** Contracts in force on race day, a main seat first. */
export const standing = (deals: Contract[], league: League, round: number, x: About) => { const day = dayOf(x.races, round); return deals.filter((c) => c.league === league && !c.rounds?.length && inForce(c, day, x.races, x.season)).sort((a, b) => Number(roleOn(b, day) === 'main') - Number(roleOn(a, day) === 'main')); };
/** Who somebody drives for in one league right now: a reserve in League 1 can have a seat somewhere else in League 2. The lineup says so first, then a one-off, a loan, a main seat and a reserve's. */
export function teamIn(name: string, league: League, round: number, deals: Contract[], doc: Lineups | null | undefined, x: About): string | undefined {
  const held = standing(deals, league, round, x);
  return lineupTeam(doc, name, league, round) ?? roundDeal(deals, league, round, x)?.team ?? (held.find((c) => roleOn(c, dayOf(x.races, round)) === 'loan') ?? held[0])?.team;
}
/**
 * A declared lineup or a one-off says who the car belonged to. Otherwise the sheet stands (put right by the points, if they said something),
 * unless their deal with that team was only signed after the race.
 */
export function racedFor(name: string, league: League, round: number, sheet: string, deals: Contract[], doc: Lineups | null | undefined, x: About): string {
  const sure = lineupTeam(doc, name, league, round) ?? roundDeal(deals, league, round, x)?.team; if (sure) return x.team(sure);
  const held = standing(deals, league, round, x), same = (t: string) => x.team(t) === x.team(sheet);
  return held.length && !held.some((c) => same(c.team)) && deals.some((c) => c.league === league && same(c.team) && c.signed > dayOf(x.races, round)) ? x.team(held[0].team) : sheet;
}
