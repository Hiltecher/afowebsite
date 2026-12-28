// What a personality is good for. Showmen get the attention: they call people out, jump in on what others say, and get the one-on-one with Loose
// Wheelnut. Sportsmen get the trust: they look around in private, their word counts, and they can walk away. In the middle there is nothing.
// Pure: engine.ts keeps the papers, this only knows the rules and the lines.
import type { Answer, Question, Tone } from './press';
import { hash } from './words';

export type Side = 'show' | 'sport';
/** How far from the middle somebody has to be. The same as where the bar starts to say Sportsman or Showman. */
export const LINE = 15;
export const sideOf = (m: { v: number; shown: boolean }): Side | undefined => (!m.shown ? undefined : m.v >= LINE ? 'show' : m.v <= -LINE ? 'sport' : undefined);
export type Perk = { id: string; title: string; text: string; /** Only while this other part of the site is open. */ needs?: 'market' };
export const PERKS: Record<Side, Perk[]> = {
  show: [
    { id: 'call', title: 'Call people out', text: 'Pick a rival for the next race. If they hold the belt, it is on the line.' },
    { id: 'jump', title: 'Jump in', text: 'Answer anything anybody says in Paddock Talk, even when it has nothing to do with you.' },
    { id: 'solo', title: 'One-on-one with Loose Wheelnut', text: 'He wants to hear from the loudest driver in the league before every race.' },
    { id: 'market', title: 'The Paddock Market', text: 'You can bet your coins on the race weekend.', needs: 'market' },
  ],
  sport: [
    { id: 'shot', title: 'Earn a belt challenge', text: 'Be the best placed sportsman in a race and you can get to race for the belt. The holder can\'t say no.' },
    { id: 'quiet', title: 'Look for a seat in private', text: 'Only team bosses see it, and never your own.' },
    { id: 'word', title: 'Your word counts', text: 'CCB News ask who you would back before a race, and for your driver of the day after it.' },
    { id: 'walk', title: 'Walk away', text: 'Turn a call-out down and nobody writes about it.' },
  ],
};
// ---------- Lines ----------
const line = (text: string, tone: Tone): Answer => ({ text, tone });
/** Somebody has a go at him. The first two let it go, the others hit back. Saying nothing at all lets it go as well. */
export const REPLY: Answer[] = [line("I have a lot of respect for them. Let's keep it on the track.", -2), line("Everyone is entitled to an opinion. I'm focused on my own race.", -1), line("I'll give my answer on track.", 1), line("If they're talking about me, I must be doing something right.", 2), line('They should worry about their own race before they talk about mine.', 2)];
export const SILENCE: Tone = -2;
/** For a showman who joins in with something that wasn't about him. */
export const JUMPS: Answer[] = [line("I'd like to hear them say that again after the next race.", 1), line("I read that twice, and I still don't agree with it.", 1), line("I'm quicker than them, so I don't see why anybody is asking.", 2), line('They can come and find me on track, and then we can talk about it.', 2)];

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

// ---------- After the race ----------
/** CCB News, to a sportsman who raced: who was the driver of the day? `won`: the winner. `up`: somebody who finished far above where he stands. `near`: whoever was next to him. */
export function dayAsk(x: { track: string; won?: { key: string; name: string }; up?: { key: string; name: string }; near?: { key: string; name: string } }): Question | undefined {
  const l: Answer[] = [], had = new Set<string>(), add = (w: { key: string; name: string } | undefined, text: string, tone: Tone) => { if (w && !had.has(w.key)) { had.add(w.key); l.push({ text, tone, who: w.key }); } };
  add(x.up, `${x.up?.name}. That was a great result, and I hope people noticed.`, -2); add(x.won, `${x.won?.name}. Winning a race in this league is never easy.`, -2); add(x.near, `${x.near?.name}. We were close to each other at the end, and I enjoyed that.`, -1);
  if (l.length < 2) return undefined; l.push(line('Me. I was really happy with my race.', 2)); return { id: 'day', text: `Who was your driver of the day at ${x.track}?`, answers: l };
}
