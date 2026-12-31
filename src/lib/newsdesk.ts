// Sorts the news channel into a front page: stories, race-week notices and transfer round-ups, and finds a picture for each story.
import { driverPhoto, photos, teamPhoto, trackPhoto, type Photo } from './photos';
import type { NewsImage, Post } from './news';

export type Kind = 'story' | 'race week' | 'transfers';
export const kindOf = (title: string): Kind => (/^transfer round-?up/i.test(title) ? 'transfers' : /race\s*(week|day)\b/i.test(title) ? 'race week' : 'story');

export type Art = { image?: NewsImage; photo?: Photo };
/** What a story can be about, and the photo that shows it. Looked for in the headline first, then in the text; earliest mention wins. */
const SUBJECTS: [RegExp, () => Photo | undefined][] = [
  ...(['Jaap Wagenvoort', 'Jorge Caro', 'Ryan Hawk', 'Auge Rimkunas', 'Petar Prentic', 'Evan Pardy'].map((n) => [new RegExp(`\\b(${n}|${n.split(' ')[n === 'Jaap Wagenvoort' ? 0 : 1]})\\b`, 'i'), () => driverPhoto(n)] as [RegExp, () => Photo | undefined])),
  [/\binforward\b/i, () => teamPhoto('Inforward Racing')], [/\bbanked\b/i, () => teamPhoto('Banked GP')], [/\bvega\s?sport\b/i, () => teamPhoto('Vega Sport GP')],
  [/\bfox\b/i, () => teamPhoto('FOX eSports')], [/\bmaryland\b/i, () => teamPhoto('Maryland Simsport')], [/\bKV\b/, () => teamPhoto('KV Group')],
  [/\b(888|vauxhall)\b/i, () => teamPhoto('888 Vauxhall')], [/\bnorthstar\b/i, () => teamPhoto('Northstar Racing')], [/\binsideways\b/i, () => teamPhoto('Insideways Racing')], [/\bmantis\b/i, () => teamPhoto('Mantis GP')],
  [/\bbahrain\b/i, () => trackPhoto('Bahrain')], [/\bmiami\b/i, () => photos.miami], [/\b(istanbul|turkey|turkish)\b/i, () => trackPhoto('Istanbul')],
  [/\b(jeddah|saudi)\b/i, () => trackPhoto('Jeddah')], [/\b(sepang|malaysian?)\b/i, () => trackPhoto('Sepang')], [/\b(suzuka|japan(ese)?)\b/i, () => photos.maryland],
  [/\b(zandvoort|dutch)\b/i, () => photos.zandvoort], [/\bdubai\b/i, () => photos.mantis], [/\b(german|n[uü]rburgring)\b/i, () => photos.thrustmaster], [/\b(spanish|valencia)\b/i, () => photos.valencia],
];
export function photoFor(title: string, text = '', taken: Set<Photo['src']> = new Set()): Photo | undefined {
  for (const where of [title, text]) {
    const found = SUBJECTS.map(([re, get]) => ({ at: where.search(re), get })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at);
    for (const f of found) { const p = f.get(); if (p && !taken.has(p.src)) return p; }
  }
  return undefined;
}
/** Posters and newspaper pages are taller than they are wide, so they don't survive being cropped to a wide picture. */
export const isTall = (i?: NewsImage) => !!i && i.width / i.height < 1.2;
export const artFor = (post: Post, taken?: Set<Photo['src']>): Art => (post.images[0] ? { image: post.images[0] } : { photo: photoFor(post.title, post.summary, taken) });
/** For a small card: a wide picture of its own, else a photo of what it is about, else the top of its poster. */
const cardArt = (post: Post, taken: Set<Photo['src']>): Art => {
  if (!isTall(post.images[0])) return artFor(post, taken);
  const photo = photoFor(post.title, post.summary, taken);
  return photo ? { photo } : { image: post.images[0] };
};

/** The front page. No photo is used twice on it. */
export function frontPage(posts: Post[], cards = 6) {
  const taken = new Set<Photo['src']>(), stories = posts.filter((p) => kindOf(p.title) === 'story');
  const dress = (post: Post, pick = cardArt) => { const art = pick(post, taken); if (art.photo) taken.add(art.photo.src); return { post, art }; };
  const [lead, ...rest] = stories;
  return {
    lead: lead ? dress(lead, artFor) : null,
    cards: rest.slice(0, cards).map((p) => dress(p)),
    older: rest.slice(cards),
    notices: posts.filter((p) => kindOf(p.title) === 'race week'),
    transfers: posts.filter((p) => kindOf(p.title) === 'transfers'),
  };
}
