// Which picture of the driver in his race suit goes with whom (public/drivers, drawn by scripts/cars/driver).
// The suit is the one from the team's own skins, or one painted in the team's colours where they made none.
// A new livery brings its own (src/scripts/suit.ts draws it on the upload page), kept with its car in src/data/garage.json.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { canon } from './elo';
import { garage, type Car } from './garage';
import type { Helmet } from './helmets';
import { HELMET_SIZE, POSES, POSE_NAMES } from './poses';
import { norm, slug } from './sheet';

export { HELMET_SIZE, POSES };

/** Suits with the driver's own name on them, and the team they are for. */
const OWN: Record<string, string> = { 'frederick-nicholls': 'SKY CLAN eSPORTS', 'mason-clark': 'SKY CLAN eSPORTS' };
/** A driver keeps one pose, picked by his name, so his page doesn't change with every build. A helmet nobody has drawn from the front gets a pose that looks away. */
export function poseOf(name: string, front = true, mood = 0): string {
  let h = 2166136261;
  for (const c of canon(name)) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  // Most drivers wear a helmet that hasn't been drawn from the front, so those who can look at the camera do so more often.
  // Once a driver has shown what he is like in the press pen (src/lib/hub), his pose says so too.
  const all = Math.abs(mood) < 15 ? Object.keys(POSES) : mood > 0 ? ['one', 'crossed', 'fist', 'hips'] : ['thumb', 'relaxed', 'gloves'];
  const can = all.flatMap((p) => (POSES[p].head !== 'front' ? [p] : front ? [p, p, p] : []));
  return can[(h >>> 0) % can.length];
}
/** The suit that came in with a livery: the one from the car whose skin names this driver, else the newest from his team's season cars. A one-off livery never changes the suit.
 *  A team in OWN has suits with a driver's name on them, so there only the driver himself wears a new one. */
export function newSuit(d: { name: string; team: string; league: string }, cars: Car[] = garage.cars): string[] | undefined {
  const all = cars.filter((c) => c.suit?.length === POSE_NAMES.length && c.kind !== 'special' && c.league === d.league && norm(c.team) === norm(d.team)).sort((a, b) => b.updated.localeCompare(a.updated));
  const personal = Object.values(OWN).some((t) => norm(t) === norm(d.team));
  return (all.find((c) => c.driver && norm(c.driver) === norm(d.name)) ?? (personal ? undefined : all.find((c) => c.kind === 'season')))?.suit;
}
const drawnHere = (f: string) => existsSync(join(process.cwd(), 'public', f));
/** A suit approved with a livery comes first, then the pictures in public/drivers. */
export function suitOf(d: { name: string; team: string; league: string }, pose: string, has = drawnHere, cars: Car[] = garage.cars): string {
  const sent = d.team ? newSuit(d, cars)?.[POSE_NAMES.indexOf(pose)] : undefined;
  if (sent) return sent;
  const mine = slug(d.name), at = (f: string) => `/drivers/${f}-${pose}.webp`;
  const tries = [...(OWN[mine] && norm(OWN[mine]) === norm(d.team) ? [mine] : []), ...(d.team ? [`team-${slug(d.team)}`] : [])];
  return tries.map(at).find(has) ?? at(d.league === 'L2' ? 'afo-l2' : 'afo-l1');
}

/** Two rivals on one poster: one square on in front, one behind him with his back turned, looking over his shoulder.
 *  A helmet nobody has drawn from behind goes on a body that is turned less, so his neck stays natural. */
export function rivalOf(d: { name: string; team: string; league: string }, h: Helmet): { front: [string, string]; back: [string, string]; aside: boolean } {
  return { front: [suitOf(d, 'lead'), h.lead ?? h.left], back: h.back ? [suitOf(d, 'shadow'), h.back] : [suitOf(d, 'aside'), h.right], aside: !h.back };
}
