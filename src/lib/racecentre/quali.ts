// The result of qualifying, for the starting grid on the stream (/overlay/grid).
// It follows qualifying while that is on, and stands still from the moment the server moves on to anything else. Nothing the race does
// (its own grid, a reversed second race, somebody leaving) can change it. Only a new qualifying with a time in it takes its place.
import type { Car, Session } from './feed';

export type Entry = { name: string; team: string; no: number | null; best: number | null };
export type Quali = { key: string; round: number | null; track: string; /** When it began, by our clock. */ born: number; /** Still running. */ open: boolean; /** Last change. */ at: number; order: Entry[] };

/** A much later start under the same name is qualifying run again. */
const AGAIN = 120_000;
const row = (c: Car, old?: Entry): Entry => ({ name: c.name, team: c.team || old?.team || '', no: c.no ?? old?.no ?? null, best: c.best ?? old?.best ?? null });

export function follow(q: Quali | null, s: Session, now: number): Quali | null {
  if (s.kind !== 'qualifying') return q?.open ? { ...q, open: false, at: now } : q;
  const born = now - s.elapsed, same = !!q && q.key === s.key && q.round === s.round && born < q.born + AGAIN;
  // Between sessions the server can go blank for a moment. Until somebody has a time, what we have stands.
  if (!same && !s.cars.some((c) => c.best)) return q;
  const was = new Map(same ? q!.order.map((e) => [e.name, e]) : []), place = new Map(s.cars.map((c, i) => [c.name, c.pos || 900 + i]));
  const order = [...s.cars.filter((c) => c.on || c.best || was.has(c.name)).map((c) => row(c, was.get(c.name))), ...[...was.values()].filter((e) => e.best && !s.cars.some((c) => c.name === e.name))]
    .sort((a, b) => (a.best ?? Infinity) - (b.best ?? Infinity) || 0 || (place.get(a.name) ?? 999) - (place.get(b.name) ?? 999));
  const next: Quali = { key: s.key, round: s.round, track: s.track, born: same ? Math.min(q!.born, born) : born, open: true, at: now, order };
  // The time it changed only moves when something did, so nothing is saved or sent for nothing.
  return same && q!.open && sigOf(q) === sigOf(next) ? { ...next, at: q!.at } : next;
}
export const sigOf = (q: Quali | null) => (q ? JSON.stringify([q.key, q.round, q.open, q.order]) : '');
