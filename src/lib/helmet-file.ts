// A driver's own helmet: which file in a skin it is, which shape it goes on, and whose car it belongs in. Pure: the Motorhome, the upload page and the bot share it.
import { inForce, norm, roleOn, samePerson, type Contract, type Race } from './contract-rules';
import type { Car, GarageDoc } from './garage';

/** The helmet shape the RSS cars use when a skin doesn't name one. */
export const DEFAULT_MODEL = 'rss_formula_modern_1';
/** The two shapes the league's skins use. Everybody has both, so a helmet is only ever put on one of these, or on the shape the car wears already. */
export const SHAPES = [{ model: DEFAULT_MODEL, name: 'RSS' }, { model: 'rh_bell_helmet_driver_19', name: 'Bell' }] as const;
/** What the paint has to be called for the game to put it on that shape. */
export const fileFor = (model: string) => (/^rss/i.test(model) ? 'rss_helmet.dds' : 'helmet_2019.dds');
export const FILES = ['rss_helmet.dds', 'helmet_2019.dds'];
/** Zipped. The largest in the league's skins is 100 MB as it is and a tenth of that zipped. */
export const MAX_HELMET = 40_000_000;

const BLOCK = /\[DRIVER3D_MODEL[^\]]*\]([^[]*)/i, NAME = /^([ \t]*NAME[ \t]*=[ \t]*)(\S+)/im;
/** The file byte for byte as text and back, so that nothing else in it changes. */
export const iniText = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
export const iniBytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);
/** Which shape a skin's ext_config.ini asks for. */
export const modelIn = (ini: string) => NAME.exec(BLOCK.exec(ini.replace(/;.*$/gm, ''))?.[1] ?? '')?.[2] ?? DEFAULT_MODEL;
/** The same ext_config.ini, asking for this shape. Null when it does already. Nothing else in it is touched. */
export function askFor(ini: string, model: string, league: Car['league']): string | null {
  if (modelIn(ini) === model) return null;
  const at = BLOCK.exec(ini);
  if (at && NAME.test(at[1]) && modelIn(ini.slice(0, at.index) + ini.slice(at.index).replace(NAME, `$1${model}`)) === model) return ini.slice(0, at.index) + ini.slice(at.index).replace(NAME, `$1${model}`);
  // As the other skins in that league have it: the shape, and the car's own helmet out of the way.
  const more = `[DRIVER3D_MODEL]\r\nNAME=${model}\r\nPOSITION=0.0,0.0,0.0\r\n\r\n[DRIVER3D_HIDE_OBJECT_0]\r\nNAME=GEO_RSS_HELMET_${league === 'L1' ? '' : '1_'}SUB1\r\n`;
  return at ? `${ini.slice(0, at.index)}${more}\r\n${ini.slice(at.index + at[0].length)}` : `${ini.trimEnd()}${ini.trim() ? '\r\n\r\n' : ''}${more}`;
}

/** What is wrong with a paint file, by its first bytes, or null. The game takes .dds files, and pictures with that ending. */
export function paintProblem(b: Uint8Array): string | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), be = (n: number) => v.getUint32(n, false), le = (n: number) => v.getUint32(n, true);
  let w = 0, h = 0;
  if (b.length > 128 && le(0) === 0x20534444) { h = le(12); w = le(16); }
  else if (b.length > 24 && be(0) === 0x89504e47) { w = be(16); h = be(20); }
  else if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    for (let p = 2; p + 9 < b.length && b[p] === 0xff; p += 2 + v.getUint16(p + 2, false)) if (b[p + 1] >= 0xc0 && b[p + 1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(b[p + 1])) { h = v.getUint16(p + 5, false); w = v.getUint16(p + 7, false); break; }
  } else return "That isn't a helmet file. It's a .dds, .png or .jpg.";
  if (!w || !h) return "That picture can't be read.";
  if (Math.abs(w / h - 2) > 0.1) return `A helmet file is twice as wide as it is tall. This one is ${w} by ${h}, so it looks like a different part of the car.`;
  if (w < 1000) return `This file is only ${w} by ${h}. Use one that is at least 1024 by 512.`;
  return null;
}

/** Somebody's own helmet, kept with the car it is on, so that a later livery can't take it off. */
export type Own = { by: string; /** Its zip in the bucket: helmets/<version>.zip. */ version: string; crc: number; size: number; model: string; since: string };

type Papers = { contracts: Contract[]; aliases: Record<string, string[]> };
/** Who has a race seat at a team now: its main drivers, and anyone it has on loan. Reserves take over a main driver's car as it is. */
export const seatsAt = (team: string, league: string, x: Papers, on: { date: string; races: Race[]; season: number }, show: (t: string) => string = (t) => t) =>
  x.contracts.filter((c) => c.league === league && norm(show(c.team)) === norm(show(team)) && !c.rounds?.length && inForce(c, on.date, on.races, on.season) && ['main', 'loan'].includes(roleOn(c, on.date))).map((c) => c.driver);

/** The cars a driver's helmet could go on, for one seat. One: that is his. More: nobody has said which is his, so he does. Cars that carry a team-mate's name are his team-mate's. */
export function carsOf(name: string, seat: { team: string; league: string }, doc: Pick<GarageDoc, 'cars'>, mates: string[], aliases: Record<string, string[]> = {}): Car[] {
  const same = (a: string, b?: string) => !!b && samePerson({ driver: a }, { driver: b }, aliases), mine = doc.cars.filter((c) => c.ready && c.kind === 'season' && c.league === seat.league && norm(c.team) === norm(seat.team)), named = mine.filter((c) => same(name, c.driver));
  return named.length ? named.slice(0, 1) : mine.filter((c) => !mates.some((m) => !same(name, m) && same(m, c.driver)));
}
