// Which helmet picture goes with which driver. A driver's own helmet comes from their car's skin (src/data/garage.json);
// everyone else gets one in their team's colour (public/helmets/plain-<team>).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { garage, type Car } from './garage';
import { norm, slug } from './sheet';
import { seatOf } from './profiles';

export type Helmet = { left: string; right: string; small: string; own: boolean };
// Browsers keep helmets for a week (public/_headers). Raise this when the team-colour ones are redrawn under the same names.
const DRAWN = 2;
const plain = (team: string) => {
  const base = team && existsSync(join(process.cwd(), 'public/helmets', `plain-${slug(team)}-l.webp`)) ? `/helmets/plain-${slug(team)}` : '/helmets/plain';
  return { left: `${base}-l.webp?v=${DRAWN}`, right: `${base}-r.webp?v=${DRAWN}`, small: `${base}-s.webp?v=${DRAWN}`, own: false };
};
type Who = { name?: string; team: string; league: string; number: string };
const theirs = (c: Car, d: { team: string; league: string }) => c.kind !== 'special' && c.league === d.league && norm(c.team) === norm(d.team);
/** The car a driver races: the one whose skin names them, else the one with their number. Drivers with neither (most reserves) have no car of their own. */
export function carOf(d: Who, cars: Car[] = garage.cars): Car | undefined {
  const named = d.name ? cars.find((c) => c.driver && theirs(c, d) && norm(c.driver) === norm(d.name!)) : undefined;
  if (named) return named;
  if (!d.number) return undefined;
  return cars.find((c) => c.number !== '' && theirs(c, d) && Number(c.number) === Number(d.number));
}
/** The skin names someone else who still drives for the team, so the helmet is theirs even when this driver has the same number. */
const someoneElses = (c: Car, d: Who) => !!c.driver && norm(c.driver) !== norm(d.name ?? '') && norm(seatOf(c.driver)?.team ?? '') === norm(c.team);
export function helmetOf(d: Who, cars: Car[] = garage.cars): Helmet {
  const car = carOf(d, cars), h = car && !someoneElses(car, d) ? car.helmet : undefined;
  return h ? { left: h[0], right: h[1], small: h[2] ?? h[0], own: true } : plain(d.team);
}
