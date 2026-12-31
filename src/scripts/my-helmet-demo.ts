// "Your helmet" in the demo: the real car, a made-up helmet, and pictures that were drawn beforehand. Nothing leaves the browser.
import type { Hub } from '../lib/hub/engine';
import { garage, shot } from '../lib/garage';
import { carsOf, SHAPES } from '../lib/helmet-file';
import type { Mine } from '../../contracts-bot/src/helmets';
import type { Desk } from './my-helmet';

type Pics = { /** The car it was drawn on. */ car: string; helmet: string[]; front: string; right: string };
const blob = async (u: string) => (await fetch(u)).blob(), pause = (ms: number) => new Promise((r) => setTimeout(r, ms)), waiting = new Map<string, NonNullable<Mine['cars'][number]['waiting']>>(), on = new Set<string>();
export function demoDesk(hub: Hub, key: string): Desk {
  const me = hub.racer(key)!; let held: Promise<Pics> | undefined; const pics = () => (held ??= fetch('/motorhome/demo-helmet.json').then((r) => r.json()));
  const id = (c: string) => `${key}:${c}`;
  return {
    async load() {
      const out: Mine = { ok: true, cars: [], none: [] };
      for (const s of me.seats.filter((s) => s.role === 'main' || s.role === 'loan')) {
        const mates = hub.grid.racers.filter((r) => r.seats.some((x) => x.team === s.team && x.league === s.league && (x.role === 'main' || x.role === 'loan'))).map((r) => r.name), cars = carsOf(me.name, s, garage, mates);
        if (!cars.length) out.none.push({ team: s.team, league: s.league });
        for (const c of cars) out.cars.push({ id: c.id, league: c.league, team: c.team, number: c.number, version: c.version, car: c.car, folder: c.folder, size: c.size, key: '', ...(cars.length > 1 ? { unsure: true as const, look: shot(c, 'right') } : {}), ...(on.has(id(c.id)) ? { own: { since: '', helmet: (await pics()).helmet } } : {}), ...(waiting.has(id(c.id)) ? { waiting: waiting.get(id(c.id))! } : {}) });
      }
      return out;
    },
    open: async () => { throw new Error("This is only a demo, so it can't draw your own file. Try it with the made-up helmet. On the real site you see your own."); },
    sample: async () => ({ bytes: new Uint8Array(), model: SHAPES[1].model, sure: true }),
    async draw(c, _l, says) {
      const p = await pics(), car = garage.cars.find((x) => x.id === c.id)!; for (const [t, to] of [['Fetching your car.', 0.5], ['Drawing your helmet.', 0.6], ['Drawing your car.', 1]] as const) { says(t, to); await pause(500); }
      const mine = c.id === p.car, shots: Blob[] = []; for (const [i, u] of [[3, mine ? p.front : shot(car, 'front')], [0, mine ? p.right : shot(car, 'right')]] as const) if (u) shots[i] = await blob(u);
      return { helmet: await Promise.all(p.helmet.map(blob)), ...(shots.length === 4 ? { shots } : { why: 'this car has no pictures yet' }) };
    },
    async send(c) { waiting.set(id(c.id), { state: 'sent', sent: new Date().toISOString(), helmet: (await pics()).helmet }); await pause(600); },
    decide(c, yes) { if (yes) { waiting.delete(id(c.id)); on.add(id(c.id)); } else waiting.set(id(c.id), { ...waiting.get(id(c.id))!, state: 'no', why: 'The sponsor on the back is cut off. Can you move it up a little?' }); },
  };
}
