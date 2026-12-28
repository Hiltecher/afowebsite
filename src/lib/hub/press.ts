// The press pen: what a driver is asked after a round, what he can answer, and what his answers say about him.
// Rules and written lines only. A question is picked because something in the results makes it a fair one to ask, and it never claims more than the
// results show: they don't say why somebody retired or whose fault it was, so neither do we.
//
// The questions themselves are in questions.ts.
//
// Every answer has a tone from -2 (a true sportsman) to 2 (a full showman). A driver may put an answer in his own words, but it keeps the tone he picked.
import { BONDS, SITUATIONS, type Situation, type Topic } from './questions';

export type Tone = -2 | -1 | 0 | 1 | 2;
export type Answer = { text: string; tone: Tone; /** What it does to how he gets on with his team, -2 to 2. */ bond?: number; /** A boss's answer that has a consequence of its own (owners.ts), and the place he is aiming for. */ does?: 'safe' | 'look' | 'full' | 'target' | /** A driver's own prediction: he finishes ahead of the rival in the question. */ 'beat'; place?: number; /** The driver he picks with it. */ who?: string };
export type Question = { id: string; text: string; /** The driver the question is about, by key. He gets a chance to reply. */ rival?: string; answers: Answer[]; /** For the boss it is about, not for others who run the team. */ own?: true };
const four = (a: string, b: string, c: string, d: string): Answer[] => [{ text: a, tone: -2 }, { text: b, tone: -1 }, { text: c, tone: 1 }, { text: d, tone: 2 }];

/** What the results say about one driver's round. */
export type Story = {
  track: string; next?: string; place: number | 'DNF'; /** His finish in the round before, if he raced it. */ before?: number | 'DNF';
  wins: number; podiums: number; /** Rounds in a row with a top ten, this one included. */ run: number; points: number; rounds: number; left: number;
  mate?: { key: string; name: string; ahead: boolean }; call?: { key: string; name: string; won: boolean | null; belt?: 'took' | 'kept' | 'lost' };
  /** The driver one place ahead of him in the championship. */ above?: { key: string; name: string; gap: number }; leads?: boolean;
  /** The driver one place behind him. */ below?: { key: string; name: string; gap: number };
  /** Which round of the season this was. */ round?: number; /** Places in the two sprints. */ sprint?: [number | 'DNF', number | 'DNF'];
  /** His best of three rounds or more. */ best?: boolean; /** His first top ten of the season, and not in his first race. */ firstPoints?: boolean; /** Rounds in a row won, or on the podium, this one included. */ winRun?: number; podiumRun?: number;
  team?: string; /** His first race of the season for this team, after racing for another. */ newTeam?: string; /** Where he and his team mate finished. */ teamBest?: [number, number]; /** Rounds he and his team mate finished ahead of each other in this team. */ duel?: { me: number; them: number };
  /** Next to him at the flag, and not for the first time this season. ahead: he was in front. */ near?: { key: string; name: string; ahead: boolean };
  /** Holds the belt. */ belt?: boolean; /** Rounds he sat out just before this one. */ missed?: number; /** Raced as a reserve or a one-off. */ reserve?: boolean; /** Raced in the other league that night too. */ both?: boolean;
  /** The team he is linked with in public. */ rumour?: string; /** His team for next season. */ future?: string; /** Nothing signed for next season. */ free?: boolean; /** Days until the next round. */ wait?: number;
  /** A team he left that raced that night too: did he finish ahead of both its cars, or behind both? */ old?: { team: string; ahead: boolean }; /** Races he has done for a team he joined this season. */ since?: number;
  /** Where he started. Nothing fills this in yet: the workbook has no grid. */ start?: number;
};
const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth'];
export const ordinal = (n: number) => ORD[n] ?? (n > 20 && n < 30 ? `twenty-${ORD[n - 20]}` : undefined) ?? `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

const fill = (t: string, s: Story, who?: { name: string }, team?: string) => t.replace(/\{(\w+)\}/g, (_m, k: string) => {
  const at = (x?: number | 'DNF') => (typeof x === 'number' ? ordinal(x) : ''), up = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  return ({ track: s.track, next: s.next, name: who?.name, team, run: String(s.run), place: at(s.place), Place: up(at(s.place)), before: at(s.before), Before: up(at(s.before)), start: at(s.start) } as Record<string, string | undefined>)[k] ?? '';
});
type Fair = { of: Situation; topic: Topic; big: boolean; /** Every way to ask about it, in the order they were written. */ asks: Question[] };
/** Everything his round makes fair to ask about, the biggest story first. The first wording of a situation has its name as its id, the others a number after it. */
export function fair(s: Story): Fair[] {
  return SITUATIONS.filter((x) => x.when(s)).map((x) => { const who = x.who?.(s), team = x.team?.(s), bond = s.team && (x.id !== 'signed' || s.future === s.team) ? BONDS[x.id] : undefined; return { of: x, topic: x.topic, big: !!x.big, asks: x.lines.map(([ask, ...a], i) => ({ id: i ? `${x.id}-${i + 1}` : x.id, text: fill(ask, s, who, team), answers: four(...(a.map((t) => fill(t, s, who, team)) as [string, string, string, string])).map((x, k) => (bond?.[k] ? { ...x, bond: bond[k] } : x)), ...(who ? { rival: who.key } : {}) })) }; });
}
const hash = (t: string) => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
/**
 * His questions. Big news comes first, or else how his race went; after that something different, so that it isn't the same talk every week.
 * `used`: what he has been asked before, the newest first. Nothing comes back until he has had everything his round allows, and then the oldest does.
 * `seed`: who and which round, so that two drivers with the same story don't get the same question, and the answer never changes from one look to the next.
 */
export const questions = (s: Story, used: string[] = [], n = 2, seed = ''): Question[] => pickFrom(fair(s), used, n, seed);
export function pickFrom<T extends string>(from: { topic: T; big: boolean; asks: Question[] }[], used: string[], n: number, seed: string): Question[] {
  const all = from.map((f) => ({ ...f, asks: f.asks.filter((q) => !used.includes(q.id)) })), out: Question[] = [], had = new Set<T>();
  const pick = (f?: { topic: T; asks: Question[] }) => { if (!f) return false; out.push(f.asks[hash(`${seed}:${f.asks[0].id}`) % f.asks.length]); had.add(f.topic); return true; };
  const left = () => all.filter((f) => f.asks.length && !had.has(f.topic));
  while (out.length < n) {
    const rest = left(), other = rest.filter((f) => !f.big);
    if (!pick(rest.find((f) => f.big) ?? (out.length ? undefined : rest.find((f) => f.topic === 'result')) ?? other[other.length ? hash(`${seed}:${out.length}`) % other.length : 0])) break;
  }
  // He has had everything: the one he was asked longest ago comes back.
  for (const id of [...used].reverse()) { if (out.length >= n) break; const f = from.find((x) => !had.has(x.topic) && x.asks.some((q) => q.id === id)); if (f) pick({ topic: f.topic, asks: f.asks.filter((q) => q.id === id) }); }
  return out;
}
/** What a driver who was named may say back. */
export const REPLIES: Answer[] = four("I have a lot of respect for them. Let's keep it on the track.", "Everyone is entitled to an opinion. I'm focused on my own race.", "I'll give my answer on track.", "If they're talking about me, I must be doing something right.");
/** What goes with a call-out, and with taking one. */
export const CHALLENGE: Answer[] = four("I have a lot of respect for you. Let's have a good, clean fight.", "I think we're closely matched. Let's find out.", "I believe I'm quicker than you, and I'd like to show it.", "I'm going to beat you, and I want people to know it beforehand.");
export const ACCEPT: Answer[] = four('Thanks for asking. May the best driver win.', 'Sounds good. See you out there.', "Happy to. I don't plan on losing.", 'You should have picked somebody else.');

/** One number from -100 (sportsman) to 100 (showman). What he said last counts most, so a driver can change. */
export const shift = (v: number, tone: Tone) => Math.max(-100, Math.min(100, Math.round((v + (tone * 50 - v) * 0.25) * 10) / 10));
export const moodOf = (tones: Tone[]) => tones.reduce(shift, 0);
/** Where the far ends begin. Mild answers stop at 50, so only somebody who means it gets there: five of the strongest in a row. */
export const FAR = 70;
export function label(v: number): string { return v <= -FAR ? 'True sportsman' : v <= -15 ? 'Sportsman' : v < 15 ? 'Straight talker' : v < FAR ? 'Showman' : 'Full showman'; }

/** One line of plain words. No links, no pings, no tricks with invisible characters. */
export function tidy(s: unknown, most: number): string {
  return String(s ?? '').normalize('NFKC').replace(/[\u0000-\u001f\u007f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, ' ').replace(/https?:\S+|\b(?:www\.|discord\.gg)\S+/gi, '').replace(/[<>@#*_`~|\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, most).trim();
}
