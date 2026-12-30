// The short films of the drivers looking up (public/overlay/move, made by scripts/cars/driver/films.py). His body and his helmet are apart, so any helmet goes with any suit.
// A film is named after the picture it goes with, so a new suit or helmet has none until it has been filmed, and the still pictures are used instead.
import at from '../../data/overlay-moves.json';

export type Move = 'a' | 'b' | 'c' | 'd';
export type Film = { body: string; lid: string; move: Move };
/** Where the middle of his helmet is in every frame, as shares of the picture, and how large the helmet's film is drawn. */
export const MOVES = at as unknown as { frames: number; fps: number; w: number; h: number; lid: [number, number]; at: Record<Move, [number, number][]> };
/** /helmets/kv-group-7-9de843eb-l.webp and https://files.afoleague.uk/pics/0795d019-1B4itPGcOnuN.webp, by their own names. */
export const lidId = (url: string) => (/([^/]+?)(?:-[lrsfb])?\.webp(?:\?.*)?$/.exec(url)?.[1] ?? '').toLowerCase();
/** /drivers/team-kv-group-crossed.webp is the suit team-kv-group. A suit that came in with a livery is not one of ours. */
export const suitId = (url: string) => /^\/drivers\/(.+)-[a-z]+\.webp$/.exec(url)?.[1] ?? '';
const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)!) >>> 0; return h; };
/** Half of the helmets turn to the camera (a on the left of the screen, b on the right), the others look up from the floor or their gloves (c, d). */
export const moveFor = (lid: string, right: boolean): Move => (hash(lid) % 2 ? (right ? 'b' : 'a') : right ? 'd' : 'c');
