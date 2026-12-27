// Which helmet picture goes with which driver. A driver's own helmet comes from their car's skin (src/data/garage.json);
// everyone else gets one in their team's colour (public/helmets/plain-<team>).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { teamSheet } from './contracts';
import { canon } from './elo';
import { garage, type Car } from './garage';
import { norm, slug } from './sheet';
import { isDriver } from './profiles';

export type Helmet = { left: string; right: string; small: string; /** Looking at the camera. Not every helmet has been drawn from there. */ front?: string; /** For the one in front on a poster of two rivals: from the front, plain helmets too. */ lead?: string; /** From behind, with the edge of the visor showing. */ back?: string; own: boolean };
// Browsers keep helmets for a week (public/_headers). Raise this when the team-colour ones are redrawn under the same names.
const DRAWN = 2;
const plain = (team: string) => {
  const base = team && existsSync(join(process.cwd(), 'public/helmets', `plain-${slug(team)}-l.webp`)) ? `/helmets/plain-${slug(team)}` : '/helmets/plain';
  const at = (x: string) => `${base}-${x}.webp?v=${DRAWN}`;
  return { left: at('l'), right: at('r'), small: at('s'), lead: at('f'), back: at('b'), own: false };
};
type Who = { name?: string; team: string; league: string; number: string };
const theirs = (c: Car, d: { team: string; league: string }) => c.league === d.league && norm(c.team) === norm(d.team);
const names = (c: Car, d: Who) => !!c.driver && !!d.name && norm(c.driver) === norm(d.name);
const byNumber = (d: Who, cars: Car[]) => (d.number ? cars.find((c) => c.kind !== 'special' && c.number !== '' && theirs(c, d) && Number(c.number) === Number(d.number)) : undefined);
/** Helmets added by hand, for drivers whose car in the Garage has none. A helmet that comes in with a livery takes over. */
const BY_HAND: Record<string, string> = { 'jaap-wagenvoort': 'jaap-wagenvoort-9c67710a', 'arda-simsek': 'arda-simsek-42dde298' };
const byHand = (name = ''): string[] | undefined => { const f = BY_HAND[slug(name)]; return f ? ['l', 'r', 's'].map((x) => `/helmets/${f}-${x}.webp`) : undefined; };

/** Cars whose skin names this driver: season cars before one-off liveries, newest first. */
const named = (d: Who, cars: Car[]) => cars.filter((c) => names(c, d)).sort((a, b) => Number(a.kind === 'special') - Number(b.kind === 'special') || b.updated.localeCompare(a.updated));

/** The car a driver races for their team: the one whose skin names them, else the one with their number. Most reserves have neither. */
export function carOf(d: Who, cars: Car[] = garage.cars): Car | undefined {
  const mine = named(d, cars).filter((c) => theirs(c, d));
  return mine.find((c) => c.kind !== 'special') ?? byNumber(d, cars) ?? mine[0];
}
/** The helmet from a driver's car at their team now. If they haven't sent one in there, the last one they had at another team; if there is none, the team's plain one. */
export function helmetOf(d: Who, cars: Car[] = garage.cars): Helmet {
  const mine = named(d, cars).filter((c) => c.helmet), numbered = byNumber(d, cars);
  // A number only decides when the skin names nobody we know: team-mates can share a car.
  const h = (mine.find((c) => theirs(c, d)) ?? (numbered?.helmet && !(numbered.driver && isDriver(numbered.driver)) ? numbered : undefined) ?? mine[0])?.helmet ?? byHand(d.name);
  if (!h) return plain(d.team);
  const from = (x: string) => { const f = h[0].replace(/-l\.webp$/, `-${x}.webp`); return f !== h[0] && existsSync(join(process.cwd(), 'public', f)) ? f : undefined; }, front = h[3] ?? from('f'), back = h[4] ?? from('b');
  return { left: h[0], right: h[1], small: h[2] ?? h[0], ...(front ? { front, lead: front } : {}), ...(back ? { back } : {}), own: true };
}

type Kit<D> = { d: D; h: Helmet };
/** The two drivers a team is shown with: under contract as its main drivers now. Where there are more, or fewer, those with their own helmet and a race behind them come first. */
export function pairOf<D extends Omit<Who, 'league' | 'team'> & { status: string; pos?: number }>(team: { name: string; league: string; drivers: D[] }, started: (d: D) => boolean, mains = teamSheet(team.name).mains.filter((m) => m.c.league === team.league).map((m) => canon(m.c.driver))): Kit<D>[] {
  return team.drivers.map((d) => ({ d, h: helmetOf({ ...d, league: team.league, team: team.name }) }))
    .map((x) => ({ x, n: (mains.includes(canon(x.d.name ?? '')) ? 8 : 0) + (x.h.own ? 3 : 0) + (started(x.d) ? 2 : 0) + (x.d.status !== 'Reserve' ? 1 : 0) }))
    .sort((a, b) => b.n - a.n || (a.x.d.pos ?? 99) - (b.x.d.pos ?? 99)).slice(0, 2).map(({ x }) => x);
}
/** Surname with its particles: "van 't Land", "Zeilinger". */
export const surname = (name: string) => /(?:^|\s)((?:(?:van't|van|von|de|da|di|del|der|'t)\s+)*\S+)\s*$/i.exec(name)?.[1] ?? name;
