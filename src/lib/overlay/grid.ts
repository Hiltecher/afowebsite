// The starting grid as rows of two, ready to draw. Pure functions, shared by the page (src/scripts/grid-overlay.ts) and the tests.
import type { Quali } from '../racecentre/quali';

type Lid = { left: string; right: string; front?: string };
export type GridTeam = { name: string; color: string; ink: boolean; logo?: string; filter: string; suit: Record<string, string>; lid: Lid; cars: { no: string; top: string; who: string; /** From the side, and from the front with its nose to the right or to the left. */ side?: string; toRight?: string; toLeft?: string; /** A special livery, and the rounds it is for. */ rounds?: number[] }[] };
export type GridData = {
  teams: Record<string, GridTeam>;
  /** suit: only for a driver with a suit of his own, at that team. */
  drivers: Record<string, { name: string; no: string; lid?: Lid; suit?: Record<string, string>; at?: string }>;
  demo: Record<'L1' | 'L2', { name: string; team: string }[]>; round: number; track: string;
};
/** Poses for a driver on the left, who looks to the middle, and on the right. Those who face the camera need a helmet drawn from the front. */
export const LEFT = ['crossed', 'one', 'fist', 'relaxed'], RIGHT = ['crossed', 'one', 'fist', 'hips', 'thumb', 'gloves'];
const HEAD: Record<string, 'left' | 'right' | 'front'> = { crossed: 'front', one: 'front', fist: 'front', relaxed: 'right', hips: 'left', thumb: 'left', gloves: 'left' };
export const key = (n: string) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export type Slot = { pos: number; name: string; team: string; color: string; ink: boolean; logo?: string; filter: string; no: string; pose: string; suit: string; lid: string; /** From above. */ car: string; side: string; /** Three quarters from the front, looking to the middle of the screen. */ nose: string; time: number | null; gap: number | null };

const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)!) >>> 0; return h; };
/** Everyone in qualifying order. Race Control's car is not on the grid. */
export function slots(q: Pick<Quali, 'order' | 'round'>, d: GridData, league: 'L1' | 'L2'): Slot[] {
  const used = new Set<string>(), rows = q.order.map((e) => ({ e, k: key(e.name), t: d.teams[key(e.team)] })).filter((r) => r.t || (r.e.best && !/race control|safety car/i.test(r.e.team)));
  // The cars are shared out per team: whose name is on it, whose number it is, then whichever is left.
  const cars = new Map<string, GridTeam['cars'][number]>();
  for (const t of new Set(rows.map((r) => r.t))) {
    if (!t) continue;
    const special = (no: string) => t.cars.find((c) => c.no === no && q.round !== null && c.rounds?.includes(q.round)), season = t.cars.filter((c) => !c.rounds), mine = rows.filter((r) => r.t === t);
    const give = (pick: (r: (typeof mine)[number]) => (typeof season)[number] | undefined) => { for (const r of mine) { if (cars.has(r.k)) continue; const c = pick(r); if (c) { used.add(c.top); cars.set(r.k, special(c.no) ?? c); } } };
    const free = () => season.filter((c) => !used.has(c.top));
    give((r) => free().find((c) => c.who === r.k)); give((r) => free().find((c) => c.no !== '' && Number(c.no) === Number(r.e.no ?? d.drivers[r.k]?.no ?? NaN))); give(() => free()[0] ?? season[0]);
  }
  const pole = rows[0]?.e.best ?? null;
  return rows.map(({ e, k, t }, i) => {
    const who = d.drivers[k], car = cars.get(k), lid = who?.lid ?? t?.lid ?? { left: '/helmets/plain-l.webp', right: '/helmets/plain-r.webp' }, can = (i % 2 ? RIGHT : LEFT).filter((p) => HEAD[p] !== 'front' || lid.front), pose = can[hash(k) % can.length];
    const suit = (who?.suit && t && who.at === key(t.name) ? who.suit : t?.suit)?.[pose] ?? `/drivers/afo-${league.toLowerCase()}-${pose}.webp`;
    return { pos: i + 1, name: who?.name ?? e.name, team: t?.name ?? e.team, color: t?.color ?? '#3a3a3a', ink: t?.ink ?? false, logo: t?.logo, filter: t?.filter ?? '', no: who?.no ?? '', pose, suit, lid: lid[HEAD[pose]] ?? lid.left, car: car?.top ?? '', side: car?.side ?? '', nose: (i % 2 ? car?.toLeft : car?.toRight) ?? '', time: e.best, gap: i && e.best && pole ? e.best - pole : null };
  });
}
export const rowsOf = <T>(s: T[]): T[][] => Array.from({ length: Math.ceil(s.length / 2) }, (_, i) => s.slice(i * 2, i * 2 + 2));
/** A result this old belongs to another race night. */
export const STALE = 12 * 3600_000;
export const usable = (q: Quali | null | undefined, now: number): q is Quali => !!q && now - q.at < STALE && q.order.some((e) => e.best);
/** A made-up result, to place the overlay with. */
export function pretend(d: GridData, league: 'L1' | 'L2'): Quali {
  const field = [...d.demo[league]].sort((a, b) => hash(a.name + 'q') - hash(b.name + 'q'));
  return { key: 'demo', round: d.round, track: d.track, born: 0, open: false, at: Date.now(), order: field.map((x, i) => ({ ...x, no: null, best: i === field.length - 1 ? null : 71_204 + Math.round(i * 118 + (hash(x.name) % 90)) })) };
}
