// What the stream's starting grid needs to draw any driver: his suit, helmet and car, and his team's colours. Build time only.
import sync from '../../data/server-sync.json';
import { garage, shot, type Car } from '../garage';
import { helmetOf, type Helmet } from '../helmets';
import { getLiveMap } from '../livemap';
import { teamLogo } from '../logos';
import { getNextRace } from '../season';
import { getImage } from 'astro:assets';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import lineups from '../../data/lineups.json';
import { getProfiles } from '../profiles';
import { norm } from '../sheet';
import { suitOf } from '../suits';
import { LEFT, onBlack, RIGHT, type GridData } from './grid';

const lids = (h: Helmet) => ({ left: h.left, right: h.right, ...(h.front ? { front: h.front } : {}) });
const poses = [...new Set([...LEFT, ...RIGHT])];
const filmed = () => { const at = join(process.cwd(), 'public/overlay/move'); return existsSync(at) ? readdirSync(at).filter((f) => f.endsWith('.webm')).map((f) => f.slice(0, -5)) : []; };
export async function gridData(): Promise<GridData> {
  const live = await getLiveMap(), drivers = (await getProfiles())?.drivers ?? [], names = Object.entries(sync.teams as Record<string, string>), { race } = getNextRace();
  const suits = (name: string, team: string, league: string) => Object.fromEntries(poses.map((p) => [p, suitOf({ name, team, league }, p)]));
  const teams: GridData['teams'] = {};
  for (const [k, t] of Object.entries(live.teams)) {
    const cars = garage.cars.filter((c) => norm(c.team) === norm(t.name)), league = cars[0]?.league ?? 'L1', rounds = (c: Car) => Object.entries(garage.rounds).flatMap(([r, x]) => (x.specials?.includes(c.id) ? [Number(r)] : []));
    const logo = teamLogo(t.name), src = logo && (await getImage({ src: logo.src, width: 256, format: 'webp', quality: 88 })).src;
    teams[k] = { ...t, say: onBlack(t.color), logo: src || undefined, suit: suits('', t.name, league), lid: lids(helmetOf({ name: '', number: '', team: t.name, league })), cars: cars.filter((c) => shot(c, 'top') && c.kind !== 'reserve').map((c) => ({ no: c.number, top: shot(c, 'top')!, toRight: shot(c, 'left'), who: c.driver ? norm(c.driver) : '', ...(c.kind === 'special' ? { rounds: rounds(c) } : {}) })) };
  }
  for (const [server, ours] of names) { const t = teams[norm(ours)] ?? Object.values(teams).find((x) => norm(x.name) === norm(ours)); if (t) teams[norm(server)] ??= t; }
  const out: GridData['drivers'] = {};
  for (const d of drivers) {
    const h = helmetOf(d), own = suits(d.name, d.team, d.league), plain = teams[norm(d.team)]?.suit;
    out[norm(d.name)] = { name: d.name, no: d.number, ...(h.own ? { lid: lids(h) } : {}), ...(plain && own.crossed !== plain.crossed ? { suit: own, at: norm(d.team) } : {}) };
  }
  for (const [k, d] of Object.entries(live.drivers)) out[k] ??= out[norm(d.name)];
  // Somebody for every car, to look at when nobody is racing: the round's lineups, and otherwise who drives there.
  const entered = (l: 'L1' | 'L2', team: string) => Object.entries(((lineups as any).rounds?.[String(race.round)]?.[l]?.teams ?? {}) as Record<string, { drivers: { name: string }[] }>).find(([t]) => teams[norm(t)]?.name === team)?.[1].drivers.map((d) => d.name);
  const field = (l: 'L1' | 'L2') => [...new Set(garage.cars.filter((c) => c.league === l && c.kind === 'season').map((c) => teams[norm(c.team)]?.name))].filter((t): t is string => !!t)
    .flatMap((team) => (entered(l, team) ?? drivers.filter((d) => live.drivers[norm(d.name)]?.in[l]?.team === team).map((d) => d.name)).slice(0, 2).map((name) => ({ name, team })));
  return { teams, drivers: out, demo: { L1: field('L1'), L2: field('L2') }, round: race.round, track: race.track, films: filmed() };
}
