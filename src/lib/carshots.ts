// The drawn pictures of each car (public/cars/<car>/<view>.webp), and which car stands for a team or a driver.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { canon } from './elo';
import { garage, teamCars, type Car } from './garage';
import { carOf, pairOf, surname } from './helmets';
import { hasStarted, type TeamProfile } from './profiles';
import { norm } from './sheet';

/** right and left: front corner, nose to that side of the picture. low: the same from the ground. top: from above, nose up. */
export type View = 'left' | 'right' | 'side' | 'front' | 'rear' | 'top' | 'low';
export const SIZE: Record<View, [number, number]> = { left: [1200, 570], right: [1200, 570], side: [1200, 345], front: [1000, 633], rear: [1200, 570], top: [420, 1024], low: [1500, 844] };
export const shot = (c: Car | undefined, v: View) => (c && existsSync(join(process.cwd(), 'public/cars', c.id, `${v}.webp`)) ? `/cars/${c.id}/${v}.webp` : undefined);
const drawn = (c: Car) => !!shot(c, 'top');
const inLeague = (team: { name: string; league: string }) => teamCars(team.name).filter((c) => c.league === team.league && drawn(c));

export type TeamCar = { car: Car; driver?: string; last?: string };
/** A team's two race cars, each with the driver who races it. A driver whose number has no car takes the team's next free one. */
export function raceCars(team: TeamProfile): TeamCar[] {
  const all = inLeague(team), season = all.filter((c) => c.kind === 'season'), who = pairOf(team, hasStarted).map((x) => x.d), used = new Set<string>();
  const first = who.map((d) => { const c = carOf({ ...d, team: team.name, league: team.league }); if (!c || c.kind === 'special' || !drawn(c) || used.has(c.id)) return undefined; used.add(c.id); return c; });
  const out = who.map((d, i) => { const c = first[i] ?? season.find((x) => !used.has(x.id)); if (c) used.add(c.id); return c && { car: c, driver: d.name, last: surname(d.name) }; }).filter((x): x is NonNullable<typeof x> => !!x);
  for (const c of season) if (out.length < 2 && !used.has(c.id)) { used.add(c.id); out.push({ car: c }); }
  return out;
}
export const specials = (team: TeamProfile) => inLeague(team).filter((c) => c.kind === 'special');
/** The car a driver raced, by name and team; failing that, any of that team's race cars. */
export function carFor(name: string, team: string, league: string, number = ''): Car | undefined {
  const c = carOf({ name, team, league, number });
  if (c && drawn(c)) return c;
  const mine = garage.cars.filter((x) => x.league === league && norm(x.team) === norm(team) && drawn(x));
  return mine.find((x) => x.kind === 'season') ?? mine[0];
}
export { canon };
