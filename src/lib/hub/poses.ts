// How somebody stands in the photo that goes with a post, by what the story is. Pure: the same post always gets the same photo.
import type { Post } from './feed';

export type Look = 'win' | 'calm' | 'bold' | 'quiet' | 'rival' | 'signed' | 'gone' | 'waiting';
const STANDS: Record<Look, string[]> = {
  win: ['fist', 'one', 'thumb'], calm: ['relaxed', 'thumb', 'hips', 'gloves'], bold: ['crossed', 'hips', 'one'],
  // A bad evening, a lost seat: nobody cheers, and nobody gives a thumbs up.
  quiet: ['gloves', 'relaxed', 'crossed'], rival: ['crossed', 'hips', 'relaxed'], signed: ['thumb', 'crossed', 'hips', 'gloves', 'relaxed'], gone: ['shadow'], waiting: ['aside', 'gloves', 'relaxed'],
};
const NARROW = ['crossed', 'gloves', 'relaxed', 'hips']; // arms in: these fit beside the words
const GOOD = ['win', 'podium', 'points', 'up', 'champion', 'leader', 'call', 'belt'], BAD = ['quiet', 'beaten', 'left', 'broken'];
const hash = (t: string) => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };

export function lookOf(q: { kind?: string; tone?: number }): Look {
  const k = q.kind ?? '', t = q.tone ?? 0;
  return BAD.includes(k) ? 'quiet' : GOOD.includes(k) ? (['win', 'podium', 'champion', 'call'].includes(k) ? 'win' : t > 0 ? 'bold' : 'calm') : k === 'joined' || k === 'stays' ? 'signed' : k === 'about' || k === 'solo' ? 'rival' : t > 0 ? 'bold' : 'calm';
}
/** `narrow`: there is only room for him with his arms in. `can`: the sides his helmet has been drawn from. */
export function stand(look: Look, seed: string, o: { narrow?: boolean; can?: (pose: string) => boolean } = {}): string {
  const l = STANDS[look].filter((p) => !o.narrow || NARROW.includes(p)), can = l.filter((p) => o.can?.(p) ?? true), all = can.length ? can : ['relaxed', 'hips'];
  return all[hash(seed) % all.length];
}
/** The posts that get a wide photo: the big news. The others have him beside his words. */
export const wide = (p: Post) => p.body.is === 'quote' && !p.body.q.boss && ['win', 'podium', 'champion', 'leader', 'up', 'joined', 'belt', 'call', 'solo'].includes(p.body.q.kind ?? '');
