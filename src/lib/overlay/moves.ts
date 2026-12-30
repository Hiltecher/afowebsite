// The short films of the drivers looking up (public/overlay/move, made by scripts/cars/driver/films.py). His body and his helmet are apart, so any helmet goes with any suit.
// A film is named after the picture it goes with, so a new suit or helmet has none until it has been filmed, and the still pictures are used instead.
import at from '../../data/overlay-moves.json';

/** Mano's own eight: arms crossed and the head comes up, a turn to the camera with one finger raised, come on with both hands, two thumps on the heart,
 * a fist smacked into the open hand, a hand to the ear, a two-finger salute, pulling a glove tight. A new one at the end changes who does what, and those helmets need filming again. */
export const NAMES = ['arms', 'finger', 'come-on', 'thump', 'clap', 'hear', 'salute', 'glove'] as const;
export type Move = (typeof NAMES)[number];
export type Film = { body: string; lid: string; move: Move };
/** Where the middle of his helmet is in every frame, as shares of the picture, and how large the helmet's film is drawn. */
export const MOVES = at as unknown as { fps: number; w: number; h: number; lid: [number, number]; /** Poses shown from a little further away: how large the helmet is then. */ size?: Partial<Record<Move, number>>; at: Record<Move, [number, number][]> };
/** /helmets/kv-group-7-9de843eb-l.webp and https://files.afoleague.uk/pics/0795d019-1B4itPGcOnuN.webp, by their own names. */
export const lidId = (url: string) => (/([^/]+?)(?:-[lrsfb])?\.webp(?:\?.*)?$/.exec(url)?.[1] ?? '').toLowerCase();
/** /drivers/team-kv-group-crossed.webp is the suit team-kv-group. A suit that came in with a livery is not one of ours. */
export const suitId = (url: string) => /^\/drivers\/(.+)-[a-z]+\.webp$/.exec(url)?.[1] ?? '';
const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)!) >>> 0; return h; };
/** A helmet keeps its movement. The second one is for when the driver beside him has the same: two on screen never move alike. So two films of every helmet are needed. */
export const movesFor = (lid: string): [Move, Move] => { const h = hash(lid), n = NAMES.length, a = h % n; return [NAMES[a], NAMES[(a + 1 + (Math.floor(h / n) % (n - 1))) % n]]; };
