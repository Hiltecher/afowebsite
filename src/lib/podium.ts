// Who stood where: the helmet a driver raced in, and what a podium meant for them ("First win", "5th win").
import { canon } from './elo';
import { canonTeam } from './rivalries';
import { helmetOf } from './helmets';
import { getProfiles, ordinal, type DriverProfile } from './profiles';
import { getTeamRaceLog, slug, type TeamRace } from './sheet';

/** The driver's own helmet when they still race for the team they had on the day; otherwise that team's colours. */
export async function faces() {
  const byId = new Map<string, DriverProfile>((await getProfiles())?.drivers.map((d) => [d.id, d]) ?? []);
  return {
    has: (name: string) => byId.has(slug(name)),
    face: (name: string, team: string, league: 'L1' | 'L2') => {
      const d = byId.get(slug(name)), same = d && slug(d.team) === slug(team) && d.league === league;
      return helmetOf(same ? d : { team, league, number: '' }).small;
    },
  };
}

/** Races in the order they were run: season, then round, then League 1 before League 2, then sprint 1 before sprint 2. */
export const running = (log: TeamRace[]) => log.map((r, i) => ({ r, i })).sort((a, b) =>
  a.r.season - b.r.season || (a.r.season >= 5 ? (a.r.round ?? 0) - (b.r.round ?? 0) || a.r.league.localeCompare(b.r.league) : 0) || a.i - b.i).map((x) => x.r);

export type Feats = Record<string, string[]>;
/** For one race, what each podium was: keyed by canon(driver name). Wins and podiums are counted across every season and both leagues. */
export function feats(log: TeamRace[], at: { season: number; league: string; round: number; session: string }): Feats {
  const order = running(log), here = order.findIndex((r) => r.season === at.season && r.league === at.league && r.round === at.round && r.session === at.session), out: Feats = {};
  if (here < 0) return out;
  const upTo = order.slice(0, here + 1);
  for (const [key, d] of Object.entries(order[here].drivers)) {
    if (d.pos === 'DNF' || d.pos > 3) continue;
    const mine = upTo.map((r) => r.drivers[key]?.pos).filter((p): p is number => typeof p === 'number');
    const wins = mine.filter((p) => p === 1).length, podiums = mine.filter((p) => p <= 3).length, said: string[] = [];
    if (d.pos === 1) said.push(wins === 1 ? 'First win' : `${ordinal(wins)} win`);
    if (podiums === 1 && d.pos !== 1) said.push('First podium');
    const team = canonTeam(d.team);
    if (d.pos === 1 && team && upTo.filter((r) => Object.values(r.drivers).some((x) => x.pos === 1 && canonTeam(x.team) === team)).length === 1) said.push("Team's first win");
    out[key] = said;
  }
  return out;
}
let cached: ReturnType<typeof getTeamRaceLog> | undefined;
export const raceLog = () => (cached ??= getTeamRaceLog());
export { canon };
