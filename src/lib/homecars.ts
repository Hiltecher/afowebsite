// The car each driver on the home page races, as a picture. Season standings always have one; an all-time list includes people without a car this season.
import { shot, teamCars, type Car, type View } from './garage';
import { carOf } from './helmets';
import { getProfiles } from './profiles';
import { norm } from './sheet';

/** A white car with no team on it, for drivers who have no car this season. */
export const PLAIN = '/cars/plain/side.webp';
const drawn = (team: string, league: string) => teamCars(team).filter((c) => c.league === league && c.shots && c.kind !== 'special');
/** A team's own car, for its garage. */
export const teamShot = (team: string, league: 'L1' | 'L2', v: View) => shot(drawn(team, league)[0], v);

/** The driver's own car at that team, else one of the team's. */
export async function driverShot(name: string, team: string, league: 'L1' | 'L2', v: View): Promise<string | undefined> {
  const d = (await getProfiles())?.drivers.find((x) => norm(x.name) === norm(name)), number = d && norm(d.team) === norm(team) ? d.number : '';
  const own: Car | undefined = carOf({ name, team, league, number });
  return shot(own?.shots ? own : drawn(team, league)[0], v);
}
/** Side on, for the all-time list: the car they race this season, or the plain one. */
export async function sideShot(name: string): Promise<string> {
  const d = (await getProfiles())?.drivers.find((x) => norm(x.name) === norm(name));
  return (d?.team && d.entries.length > 0 && (await driverShot(name, d.team, d.league, 'side'))) || PLAIN;
}
