// What a personality is good for. Somebody who leans far enough to one side gets the press that goes with it, and then a personal sponsor:
// showmen get the loud brands and Loose Wheelnut, sportsmen the ones that sell trust, and CCB News. In the middle there is nothing.
// The brands are made up by the league, and most are named after one of its drivers (picked by Mano, 28 December 2026). Pure: engine.ts keeps the papers, this only knows the rules.
import type { Finish, RoundFacts } from './grid';
import { ahead, finish } from './grid';
import { shift, type Answer, type Question, type Tone } from './press';
import { hash } from './words';

export type Side = 'show' | 'sport';
/** `tier`: how big they are. Everybody starts with one of the small ones. `what`: what they sell. `of`: the driver it is named after, who never gets an offer from them. */
export type Brand = { id: string; name: string; side: Side; what: string; tier: 1 | 2 | 3; bg: string; of?: string };
export const BRANDS: Brand[] = [
  { id: 'dunk', name: 'Dunk Energy Drinks', side: 'show', what: 'Energy drinks', tier: 3, bg: '#0b0b0b', of: 'walter-dunk' },
  { id: 'sesli', name: 'Sesli Streetwear', side: 'show', what: 'Streetwear', tier: 2, bg: '#e9e4d8', of: 'murat-goodman' },
  { id: 'xiong', name: 'Xiong Gaming', side: 'show', what: 'Gaming gear', tier: 2, bg: '#16092b', of: 'david-xiong' },
  { id: 'grossi', name: 'Grossi Parfums', side: 'show', what: 'Fragrance', tier: 3, bg: '#120d0c', of: 'gabriele-grossi' },
  { id: 'simsek', name: 'Simsek Sneakers', side: 'show', what: 'Sneakers', tier: 1, bg: '#ff5a1f', of: 'arda-simsek' },
  { id: 'ordonez', name: 'Ordoñez Hot Sauce', side: 'show', what: 'Hot sauce', tier: 1, bg: '#d31a12', of: 'jacob-ordonez' },
  { id: 'badu', name: 'Badu Headphones', side: 'show', what: 'Headphones', tier: 1, bg: '#1d2bff', of: 'kowandoh-badu' },
  { id: 'aiello', name: 'Aiello Jewellery', side: 'show', what: 'Jewellery', tier: 3, bg: '#0a0a0a', of: 'cash-aiello' },
  { id: 'biarro', name: 'Biarro Eyewear', side: 'show', what: 'Sunglasses', tier: 2, bg: '#0c5c66' },
  { id: 'slicks', name: 'Slicks Hair Wax', side: 'show', what: 'Hair wax', tier: 1, bg: '#ffd9e4' },
  { id: 'nicholls', name: 'Nicholls Watchmakers', side: 'sport', what: 'Watches', tier: 3, bg: '#0b1a33', of: 'frederick-nicholls' },
  { id: 'littleton', name: 'Littleton Tailors', side: 'sport', what: 'Tailors', tier: 2, bg: '#23262b', of: 'beckham-littleton' },
  { id: 'vandoorn', name: 'Van Doorn Luggage', side: 'sport', what: 'Luggage', tier: 2, bg: '#b4622b', of: 'mike-van-doorn' },
  { id: 'arevalo', name: 'Arevalo Mineral Water', side: 'sport', what: 'Mineral water', tier: 1, bg: '#e9f5fb', of: 'angel-arevalo' },
  { id: 'mano', name: 'Mano Airlines', side: 'sport', what: 'Airline', tier: 3, bg: '#0d2a5c', of: 'mano-manikandan' },
  { id: 'prentic', name: 'Prentić Gymwear', side: 'sport', what: 'Gymwear', tier: 2, bg: '#f4f4f1', of: 'petar-prentic' },
  { id: 'syldatk', name: 'Syldatk Tools', side: 'sport', what: 'Tools', tier: 1, bg: '#ffc60a', of: 'piotr-syldatk' },
  { id: 'bozzon', name: 'Bozzon Coffee', side: 'sport', what: 'Coffee', tier: 1, bg: '#2b1710', of: 'riccardo-bozzon' },
  { id: 'caldermere', name: 'Caldermere Private Bank', side: 'sport', what: 'Private bank', tier: 3, bg: '#4a0f1f' },
  { id: 'somnell', name: 'Somnell Mattresses', side: 'sport', what: 'Mattresses', tier: 1, bg: '#1e1b4b' },
];
export const brand = (id?: string) => BRANDS.find((b) => b.id === id);

/** How far from the middle each step is, on the same scale as the labels, and where a sponsor has seen enough. */
export const STEP = { press: 15, deal: 45, leave: 15 };
const far = (v: number, side: Side) => (side === 'show' ? v : -v);
/** The steps on both sides, and which of them somebody is on. */
export const LADDER: Record<Side, { at: number; title: string; text: string }[]> = {
  show: [{ at: STEP.press, title: 'One-on-one with Loose Wheelnut', text: 'Before the race. The loudest driver in the league gets it, and whoever you talk about gets asked to answer.' }, { at: STEP.deal, title: 'A loud sponsor', text: 'Their logo in your photos and on your page. Big targets: hit one and a bigger brand calls, miss it and they drop you in public.' }],
  sport: [{ at: STEP.press, title: 'CCB News ask for your verdict', text: 'When two drivers are up against each other, they want to know who you would back.' }, { at: STEP.deal, title: 'A prestige sponsor', text: 'Their logo in your photos and on your page. Steady targets over a few rounds, and they forgive you one.' }],
};
export const has = (v: number, side: Side, at: number) => far(v, side) >= at;
/** How many of the strongest answers it takes from here. */
export function away(v: number, side: Side, at: number): number { let n = 0; for (let x = v; far(x, side) < at && n < 20; n++) x = shift(x, side === 'show' ? 2 : -2); return n; }
/** What an answer brings or costs, in a few words. `signed`: he has a sponsor on this side. */
export function brings(v: number, tone: Tone, signed?: Side): string {
  const to = shift(v, tone); for (const side of ['show', 'sport'] as const) for (const [i, s] of [...LADDER[side]].entries()) if (!has(v, side, s.at) && has(to, side, s.at)) return i ? (signed ? '' : 'Unlocks a sponsor') : side === 'show' ? 'Unlocks the one-on-one' : 'Unlocks the verdict';
  return signed && has(v, signed, STEP.leave) && !has(to, signed, STEP.leave) ? 'Costs you your sponsor' : '';
}

// ---------- Targets ----------
/** `count`: how many races it is about, and `need`: in how many he has to do it. Rounds he didn't start don't count, for or against him. */
export type Target = { kind: 'beat' | 'top' | 'finish'; rival?: string; n?: number; count: number; need: number; /** From this round on. */ from: number; /** Where, if it is one race. */ track?: string };
const TEN = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const NUM = ['no', 'one', 'two', 'three', 'four', 'five'];
/** As in "Target: ...". `name`: whom he has to beat. `over`: it is behind him, so nothing is next any more. */
export function goal(t: Target, name = '', over = false): string {
  if (over && t.count > 1) return t.kind === 'finish' ? (t.need < t.count ? `finish ${NUM[t.need]} of ${NUM[t.count]} races` : `finish ${NUM[t.count]} races in a row`) : `finish ${t.n === 3 ? 'on the podium' : `in the top ${t.n! <= 10 ? TEN[t.n!] : t.n}`} in ${NUM[t.need]} of ${NUM[t.count]} races`;
  const at = t.track ? ` at ${t.track}` : ' in the next race', races = t.need < t.count ? `in ${NUM[t.need]} of the next ${NUM[t.count]} races` : t.count > 1 ? `in the next ${NUM[t.count]} races` : at.trim();
  if (t.kind === 'beat') return `finish ahead of ${name}${at}`;
  if (t.kind === 'finish') return t.count > 1 ? (t.need < t.count ? `finish ${NUM[t.need]} of the next ${NUM[t.count]} races` : `finish the next ${NUM[t.count]} races`) : `finish the race${at}`;
  return `${t.n === 1 ? 'win' : t.n === 3 ? 'finish on the podium' : `finish in the top ${t.n! <= 10 ? TEN[t.n!] : t.n}`} ${races}`;
}
/** How it went so far. A showman's one race doesn't count when he didn't finish it: nobody loses a deal over a disconnect. */
export function judge(t: Target, key: string, side: Side, rounds: RoundFacts[]): { done: number; good: number; is?: 'hit' | 'miss' } {
  let done = 0, good = 0;
  for (const r of rounds.filter((r) => r.final && r.round >= t.from).sort((a, b) => a.round - b.round)) {
    const f = finish(r, key); if (f === undefined || done >= t.count || (side === 'show' && f === 'DNF')) continue;
    if (t.kind === 'beat') { const w = ahead(r, key, t.rival!); if (w === undefined || w === null) continue; done++; if (w === key) good++; continue; }
    done++; if (typeof f === 'number' && (t.kind === 'finish' || f <= t.n!)) good++;
  }
  return { done, good, ...(good >= t.need ? { is: 'hit' as const } : done - good > t.count - t.need ? { is: 'miss' as const } : {}) };
}
/** What a brand asks for: something he can do, and not something he does every week. `finishes`: this season's. `which`: 0 or 1, so that two brands never ask for the same. */
export function targetFor(side: Side, which: number, x: { from: number; left: number; track?: string; finishes: Finish[]; rival?: string }): Target {
  const l = x.finishes.filter((f): f is number => typeof f === 'number').sort((a, b) => a - b), mid = l.length ? l[Math.floor((l.length - 1) / 2)] : 10, steps = [1, 3, 5, 8, 10, 12, 15];
  if (side === 'show') return which % 2 === 0 && x.rival ? { kind: 'beat', rival: x.rival, count: 1, need: 1, from: x.from, ...(x.track ? { track: x.track } : {}) } : { kind: 'top', n: steps.filter((n) => n < Math.max(2, mid)).at(-1)!, count: 1, need: 1, from: x.from, ...(x.track ? { track: x.track } : {}) };
  const count = Math.max(1, Math.min(3, x.left)), one = count === 1 && x.track ? { track: x.track } : {};
  return which % 2 === 0 ? { kind: 'finish', count, need: count, from: x.from, ...one } : { kind: 'top', n: steps.find((n) => n > 1 && n >= mid) ?? 15, count, need: Math.max(1, count - 1), from: x.from, ...one };
}
/** Two brands for somebody new, or the next one up. `taken`: those with somebody in his league already. */
export function callers(key: string, side: Side, tier: number, taken: string[], seed: string, n: number): Brand[] {
  const free = BRANDS.filter((b) => b.side === side && b.tier === tier && b.of !== key && !taken.includes(b.id)); return free.map((b) => ({ b, h: hash(`${seed}:${b.id}`) })).sort((a, b) => a.h - b.h).slice(0, n).map((x) => x.b);
}

// ---------- Before the race ----------
const four = (l: string[]): Answer[] => l.map((text, i) => ({ text, tone: ([-2, -1, 1, 2] as Tone[])[i] }));
const SOLO: [ask: string, ...answers: string[]][] = [
  ["You've got {name} to deal with at {track}. How does that end?", 'We both want the same thing, and I hope we give each other room.', "{name} is quick, so I'll need a good weekend.", 'I think I have the pace to beat {name}.', "I'm finishing ahead of {name} at {track}, and you can print that."],
  ["Give me one reason why {name} should be worried about you at {track}.", "I'd rather talk about my own race. {name} has earned every point.", "We've found some pace in practice. We'll see if it's enough.", "I know where {name} loses time, and I plan to use it.", "I'm going to be in front of {name} at the flag. That's the reason."],
  ["Everybody in the paddock is talking about {name}. What about you?", '{name} deserves it, to be fair.', "I'm happy to go to {track} without the attention.", 'They might be talking about somebody else after {track}.', "I'll beat {name} at {track}, and then we can talk about me."],
];
const fill = (t: string, x: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_m, k: string) => x[k] ?? '');
/** Loose Wheelnut's question before a race. The boldest answer is a prediction, and it gets checked. */
export function soloAsk(rival: { key: string; name: string }, track: string, seed: string): Question {
  const i = hash(seed) % SOLO.length, [ask, ...a] = SOLO[i].map((t) => fill(t, { name: rival.name, track })); return { id: i ? `solo-${i + 1}` : 'solo', text: ask, rival: rival.key, answers: four(a).map((x, k) => (k === 3 ? { ...x, does: 'beat' as const } : x)) };
}
/** CCB News, to somebody whose word counts. `a` started it. `front` is ahead in the championship. */
export function verdictAsk(p: { a: string; b: string; front: string; back: string; claim: boolean; belt: boolean }, track: string): Question {
  return { id: 'verdict', text: p.claim ? `${p.a} says they will finish ahead of ${p.b} at ${track}. Who would you back?` : `${p.a} and ${p.b} race each other ${p.belt ? 'for the belt ' : ''}at ${track}. Who would you back?`, answers: four([`They are both good enough. If I had to choose, I'd say ${p.front}, but not by much.`, `I think ${p.back} might surprise a few people there.`, `${p.front}, and I don't expect it to be close.`, `Either of them, as long as they're fighting for second. I plan to be in front of both.`]) };
}
