// Which helmet picture goes with which driver. A driver's own helmet comes from their car's skin (src/data/garage.json);
// everyone else gets one in their team's colour (public/helmets/plain-<team>).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { garage, type Car } from './garage';
import { norm, slug } from './sheet';
import { isDriver } from './profiles';

export type Helmet = { left: string; right: string; small: string; own: boolean };
// Browsers keep helmets for a week (public/_headers). Raise this when the team-colour ones are redrawn under the same names.
const DRAWN = 2;
const plain = (team: string) => {
  const base = team && existsSync(join(process.cwd(), 'public/helmets', `plain-${slug(team)}-l.webp`)) ? `/helmets/plain-${slug(team)}` : '/helmets/plain';
  return { left: `${base}-l.webp?v=${DRAWN}`, right: `${base}-r.webp?v=${DRAWN}`, small: `${base}-s.webp?v=${DRAWN}`, own: false };
};
type Who = { name?: string; team: string; league: string; number: string };
const theirs = (c: Car, d: { team: string; league: string }) => c.league === d.league && norm(c.team) === norm(d.team);
const names = (c: Car, d: Who) => !!c.driver && !!d.name && norm(c.driver) === norm(d.name);
const byNumber = (d: Who, cars: Car[]) => (d.number ? cars.find((c) => c.kind !== 'special' && c.number !== '' && theirs(c, d) && Number(c.number) === Number(d.number)) : undefined);
/** Cars whose skin names this driver: their team's season car first, then its one-off liveries, then cars from other teams they have driven for. */
const named = (d: Who, cars: Car[]) => cars.filter((c) => names(c, d)).sort((a, b) => Number(theirs(b, d)) - Number(theirs(a, d)) || Number(a.kind === 'special') - Number(b.kind === 'special'));

/** The car a driver races for their team: the one whose skin names them, else the one with their number. Most reserves have neither. */
export function carOf(d: Who, cars: Car[] = garage.cars): Car | undefined {
  const mine = named(d, cars).filter((c) => theirs(c, d));
  return mine.find((c) => c.kind !== 'special') ?? byNumber(d, cars) ?? mine[0];
}
/** A helmet belongs to the driver, so it goes with them when they change teams or drive a one-off. A car's number only decides when its skin names nobody we know. */
export function helmetOf(d: Who, cars: Car[] = garage.cars): Helmet {
  const own = named(d, cars).find((c) => c.helmet), car = own ?? byNumber(d, cars);
  const h = car && (own || !car.driver || !isDriver(car.driver)) ? car.helmet : undefined;
  return h ? { left: h[0], right: h[1], small: h[2] ?? h[0], own: true } : plain(d.team);
}
