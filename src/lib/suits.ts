// Which picture of the driver in his race suit goes with whom (public/drivers, drawn by scripts/cars/driver).
// The suit is the one from the team's own skins, or one painted in the team's colours where they made none.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { canon } from './elo';
import type { Helmet } from './helmets';
import { norm, slug } from './sheet';

type Pose = { /** Which picture of the helmet goes on it. */ head: 'left' | 'right' | 'front'; /** How far the head tilts, in degrees. */ tilt: number; /** The middle of the helmet, as shares of the picture's width and height. */ x: number; y: number };
export const POSES: Record<string, Pose> = {
  hips: { head: 'left', tilt: -3, x: 0.5, y: 0.246 },
  crossed: { head: 'front', tilt: 4, x: 0.5, y: 0.246 },
  one: { head: 'front', tilt: -7, x: 0.5, y: 0.246 },
  relaxed: { head: 'right', tilt: 2, x: 0.5, y: 0.246 },
  thumb: { head: 'left', tilt: 5, x: 0.5, y: 0.246 },
  fist: { head: 'front', tilt: 6, x: 0.5, y: 0.246 },
  gloves: { head: 'left', tilt: 4, x: 0.5, y: 0.246 },
};
/** How tall the helmet is on the picture, as a share of its height. */
export const HELMET_SIZE = 0.4259;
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
export function suitOf(d: { name: string; team: string; league: string }, pose: string, has = (f: string) => existsSync(join(process.cwd(), 'public', f))): string {
  const mine = slug(d.name), at = (f: string) => `/drivers/${f}-${pose}.webp`;
  const tries = [...(OWN[mine] && norm(OWN[mine]) === norm(d.team) ? [mine] : []), ...(d.team ? [`team-${slug(d.team)}`] : [])];
  return tries.map(at).find(has) ?? at(d.league === 'L2' ? 'afo-l2' : 'afo-l1');
}

/** Two rivals on one poster: one square on in front, one behind him with his back turned, looking over his shoulder.
 *  A helmet nobody has drawn from behind goes on a body that is turned less, so his neck stays natural. */
export function rivalOf(d: { name: string; team: string; league: string }, h: Helmet): { front: [string, string]; back: [string, string]; aside: boolean } {
  return { front: [suitOf(d, 'lead'), h.lead ?? h.left], back: h.back ? [suitOf(d, 'shadow'), h.back] : [suitOf(d, 'aside'), h.right], aside: !h.back };
}
