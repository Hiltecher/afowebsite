// Which car stands for a team or a driver, among those that have been drawn (see `shots` in src/data/garage.json).
import { shot, teamCars, type Car, type View } from './garage';
import { carOf, pairOf, surname } from './helmets';
import { hasStarted, type TeamProfile } from './profiles';

export { shot, type View };
/** The size each view is saved at. */
export const SIZE: Record<View, [number, number]> = { left: [1200, 570], right: [1200, 570], side: [1200, 345], front: [1000, 633], rear: [1200, 570], top: [420, 1024], low: [1500, 844], empty: [1200, 570] };
const inLeague = (team: { name: string; league: string }) => teamCars(team.name).filter((c) => c.league === team.league && c.shots);

export type TeamCar = { car: Car; driver?: string; last?: string };
/** A team's two race cars, each with the driver who races it. The season livery comes before a reserve one with the same number. A driver whose number has no car takes the team's next free one. */
export function raceCars(team: TeamProfile): TeamCar[] {
  const all = inLeague(team), season = all.filter((c) => c.kind === 'season'), who = pairOf(team, hasStarted).map((x) => x.d), used = new Set<string>();
  const first = who.map((d) => { const own = carOf({ ...d, team: team.name, league: team.league }), c = own?.kind === 'reserve' ? season.find((x) => x.number === own.number) ?? own : own; if (!c || c.kind === 'special' || !c.shots || used.has(c.id)) return undefined; used.add(c.id); return c; });
  const out = who.map((d, i) => { const c = first[i] ?? season.find((x) => !used.has(x.id)); if (c) used.add(c.id); return c && { car: c, driver: d.name, last: surname(d.name) }; }).filter((x): x is NonNullable<typeof x> => !!x);
  for (const c of season) if (out.length < 2 && !used.has(c.id)) { used.add(c.id); out.push({ car: c }); }
  return out;
}
