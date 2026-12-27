// Small things everybody who writes for the paddock's press needs: names, numbers and dates the way a paper would put them.
import type { Finish } from './grid';

export const leagueName = (l: string) => (l === 'L2' ? 'League 2' : 'League 1');
export const hash = (t: string) => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
export const up = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export const date = (d: string, day = false) => new Intl.DateTimeFormat('en-GB', { ...(day ? { weekday: 'long' } : {}), day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.parse(`${d}T12:00:00Z`)).replace(',', '');
export const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);
/** Surname with its particles, for the second time somebody is named. */
export const surname = (name: string) => { const s = /(?:^|\s)((?:(?:van't|van|von|de|da|di|del|der|'t)\s+)*\S+)\s*$/i.exec(name)?.[1] ?? name; return s.replace(/\W/g, '').length < 3 ? name : s; };
export const own = (n: string) => (/s$/i.test(n) ? `${n}'` : `${n}'s`);
export const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
export const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
export const num = (n: number) => WORDS[n] ?? (n === .5 ? 'half a point' : String(n));
export const many = (n: number, one: string) => `${num(n)} ${one}${n === 1 ? '' : 's'}`;
export const pts = (n: number) => (n === .5 ? 'half a point' : `${n} point${n === 1 ? '' : 's'}`);
/** In words up to tenth, as a paper would. */
export const th = (n: number) => (n <= 10 ? ORD[n] : `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`);
export const did = (p: Finish) => (p === 'DNF' ? 'did not finish' : p === 1 ? 'won' : `finished ${th(p)}`);
export const and = (l: string[]) => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
