// The Garage: every car's skin, its picture and where to download it. Data in src/data/garage.json.
import data from '../data/garage.json';
import { norm } from './contract-rules';
import type { Own } from './helmet-file';

export type Car = {
  id: string; league: 'L1' | 'L2'; team: string; number: string;
  /** season: the car they race all year. reserve: a spare car. special: a one-off livery. */
  kind: 'season' | 'reserve' | 'special'; label?: string;
  /** Skin folder name in Assetto Corsa. */
  folder: string; car: string; version: string; size: number; updated: string; image?: string;
  /** Its zip is in the bucket, so it can be downloaded. */
  ready?: boolean;
  /** The helmet its driver wears, facing left and right, a small copy of the left one for tiles, then (since 29 December 2026) from the front and from behind. Missing when the skin keeps the game's stock helmet. */
  helmet?: string[];
  /** Pictures of the car drawn from its skin, one per view in VIEWS order, and the skin version they show. When a new livery couldn't be drawn, the old pictures stay but `drawn` no longer matches. */
  shots?: string[]; drawn?: string;
  /** The driver in this skin's race suit, one picture per pose in POSES order (src/lib/poses.ts). Never on a one-off livery. A skin with no suit of its own keeps the pictures the car had. */
  suit?: string[]; /** The skin version last looked at for a suit. */ suited?: string;
  /** Whose helmet it is, from the skin's own info file (ui_skin.json). Two drivers can share a car's number. */
  driver?: string;
  /** The helmet its driver sent in himself, from the Motorhome. It stays on when a new livery comes in. */
  own?: Own;
};
/** Where the pictures are taken from. right and left: a front corner, one each way. low: the same from the ground. top: from above, nose up. empty: as right, with nobody in the car. New ones go at the end, since cars keep their pictures in this order. */
export const VIEWS = ['right', 'left', 'side', 'front', 'rear', 'top', 'low', 'empty'] as const;
export type View = (typeof VIEWS)[number];
export type GarageDoc = { files: string; pack: string; cars: Car[]; rounds: Record<string, RoundKit> };
export type RoundKit = { track?: { name: string; url: string; note?: string }; specials?: string[] };
export const garage = data as unknown as GarageDoc;

export const fileUrl = (c: Car) => `${garage.files}/skins/${c.version}.zip`;
/** A picture of the car, if it has been drawn. */
export const shot = (c: Car | undefined, v: View) => c?.shots?.[VIEWS.indexOf(v)];
/** The car's pictures show the livery it has now. */
export const isDrawn = (c: Car) => !!c.shots && c.drawn === c.version;
/** The suits in public/drivers were drawn from the skins of this day. Anything newer brings its own. */
const SUITS_DRAWN = '2026-12-26';
/** A new skin nobody has looked at for a race suit yet. */
export const needsSuit = (c: Car) => c.ready === true && c.kind !== 'special' && c.updated > SUITS_DRAWN && c.suited !== c.version;
export const isReady = (c: Car) => c.ready === true;
/** Until the first skins are uploaded, nothing on the site links to the Garage. */
export const isOpen = garage.cars.some(isReady);
export const packUrl = (cars: Car[]) => `${garage.pack}?v=${cars.map((c) => c.version).join('-')}`;
/** Content Manager opens these links itself, downloads the zip and offers to install it. */
export const installUrl = (url: string) => `acmanager://install?url=${encodeURIComponent(url)}`;
export const mb = (bytes: number) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1e6))} MB`);
export const total = (cars: Car[]) => cars.reduce((n, c) => n + c.size, 0);

export const kit = (round: number | undefined, rounds = garage.rounds): RoundKit => rounds[String(round)] ?? {};
/** What a driver needs to see every car in a round: the season and reserve cars, plus that round's specials. */
export function needed(league: 'L1' | 'L2', round?: number, cars = garage.cars): Car[] {
  const extra = kit(round).specials ?? [];
  return cars.filter((c) => c.league === league && (c.kind !== 'special' || extra.includes(c.id)));
}
export const teamCars = (team: string, cars = garage.cars) => cars.filter((c) => norm(c.team) === norm(team));
export const carName = (c: Car) => c.label ?? (c.kind === 'reserve' ? 'Reserve car' : 'Season car');

/** Which of a team's cars each driver takes, in line-up order: their own number if the team has it, otherwise the next free car. A round's specials replace the season cars. */
export function carsFor(team: string, league: 'L1' | 'L2', round: number, numbers: (string | undefined)[], all = garage.cars, rounds = garage.rounds): (Car | undefined)[] {
  const mine = teamCars(team, all).filter((c) => c.league === league);
  const extra = mine.filter((c) => (rounds[String(round)]?.specials ?? []).includes(c.id));
  const season = mine.filter((c) => c.kind === 'season' && !extra.some((x) => x.number === c.number));
  const free = extra.length >= numbers.length ? [...extra] : [...extra, ...season];
  const take = (i: number) => (i < 0 ? undefined : free.splice(i, 1)[0]);
  const out = numbers.map((n) => take(free.findIndex((c) => !!n && Number(c.number) === Number(n) && c.number !== '')));
  return out.map((c) => c ?? take(free.length ? 0 : -1));
}
