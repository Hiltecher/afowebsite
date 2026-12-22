// Which helmet picture goes with which driver. A driver's own helmet comes from their car's skin (src/data/garage.json);
// everyone else gets a plain one in their team's colour (public/helmets/plain-<team>).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { garage, type Car } from './garage';
import { norm, slug } from './sheet';

export type Helmet = { left: string; right: string; small: string; own: boolean };
const plain = (team: string) => {
  const base = team && existsSync(join(process.cwd(), 'public/helmets', `plain-${slug(team)}-l.webp`)) ? `/helmets/plain-${slug(team)}` : '/helmets/plain';
  return { left: `${base}-l.webp`, right: `${base}-r.webp`, small: `${base}-s.webp`, own: false };
};
/** The car a driver races: same team, league and number. Drivers without a number (most reserves) have no car of their own. */
export function carOf(d: { team: string; league: string; number: string }, cars: Car[] = garage.cars): Car | undefined {
  if (!d.number) return undefined;
  return cars.find((c) => c.kind !== 'special' && c.number !== '' && c.league === d.league && norm(c.team) === norm(d.team) && Number(c.number) === Number(d.number));
}
export function helmetOf(d: { team: string; league: string; number: string }, cars: Car[] = garage.cars): Helmet {
  const h = carOf(d, cars)?.helmet;
  return h ? { left: h[0], right: h[1], small: h[2] ?? h[0], own: true } : plain(d.team);
}
