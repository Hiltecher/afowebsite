// The news desk: what sort of story a quote is. The bot works this out, because only it knows which question was asked. What the outlets write
// around it is made up in the browser (outlets.ts, feed.ts), from nothing but what is public.
import { BACK, BOSS_SITUATIONS } from './owners';
import { SITUATIONS } from './questions';

const DRIVER = {
  call: 'belt-took belt-kept call-won', beaten: 'belt-lost call-lost', belt: 'belt-idle', win: 'first-win win-again win pole-win', podium: 'first-podium podium-run podium',
  points: 'fourth first-points sprint-good points run', up: 'climb best sprint-up charge',
  // Nothing went well, or somebody else did better. No jokes, and no word about how it went.
  quiet: 'dnf dnf-again drop slid eleventh outside no-points sprint-down pole-lost old-behind mate-behind mate-score-down unsigned back-broken',
  about: 'one-two mate-double mate-ahead mate-score-up rival-front rival-behind above chased jump', leader: 'leads leads-close', champion: 'champion', linked: 'rumour',
  future: 'signed back-ahead back-own', next: 'next break', joined: 'new-team settling back-joined back-signed back-rookie', stays: 'back-stays', left: 'back-dropped', top: 'back-new back-back',
  ran: 'back-handed back-stood back-after', heard: 'back-soft back-hard back-backed back-pushed', solo: 'solo', verdict: 'verdict', day: 'day', after: 'finale opener first-race both reserve back season old-ahead',
} as const;
const BOSS = {
  'boss-new': 'took returned first', 'boss-signed': 'signed ahead stays', 'boss-left': 'released gone', 'boss-about': 'ex-good ex-bad ex-high ex-low cold warm linked leaving open safe keep',
  'team-good': 'win podium double', quiet: 'out dry', boss: 'drives even above below break style looking target',
} as const;
/** `word` and `boss`: anything. The last four come from what a boss's answer binds him to. */
export type Kind = keyof typeof DRIVER | keyof typeof BOSS | 'word' | 'promise' | 'broken' | 'looking' | 'target';
const turned = (m: Record<string, string>) => new Map(Object.entries(m).flatMap(([k, ids]) => ids.split(' ').map((id) => [id, k as Kind] as const)));
const driver = turned(DRIVER), boss = turned(BOSS);

type Marks = { on?: string; boss?: boolean; track?: string; about?: unknown; safe?: boolean; target?: number; looking?: boolean };
/** The sort of story, by the question that was asked and by what a boss promised. Not whether he kept it: that comes later, and is no reason to write it differently. */
export function kindOf(q: Marks): Kind {
  if (q.boss) { if (q.safe) return 'promise'; if (q.target) return 'target'; if (q.looking) return 'looking'; }
  const k = (q.boss ? boss : driver).get((q.on ?? '').replace(/-\d+$/, ''));
  if (!k) return q.boss ? 'boss' : q.track ? 'after' : 'word';
  return !q.about && /^(about|call|beaten|solo|day|boss-about|boss-signed|boss-left)$/.test(k) ? (q.boss ? 'boss' : q.track ? 'after' : 'word') : k;
}

// Answers from before the question was written down: found again by its words.
type Shape = { id: string; /** The question itself, with its number. */ on: string; is: RegExp; solid: number; answers: string[] };
const quoted = (p: string) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A line with gaps as a pattern. The same gap twice has to hold the same words. */
const pattern = (t: string) => { const had = new Set<string>(); return new RegExp(`^${t.split(/(\{\w+\})/).map((p) => { const k = /^\{(\w+)\}$/.exec(p)?.[1]; if (!k) return quoted(p); if (had.has(k)) return `\\k<${k}>`; had.add(k); return `(?<${k}>.*?)`; }).join('')}$`, 's'); };
const shape = (id: string, i: number, t: string, answers: string[]): Shape => ({ id, on: i ? `${id}-${i + 1}` : id, is: pattern(t), solid: t.split(/\{\w+\}/).join('').length, answers });
let shapes: { driver: Shape[]; boss: Shape[] } | undefined;
const all = () => (shapes ??= {
  driver: [...SITUATIONS.flatMap((s) => s.lines.map(([ask, ...a], i) => shape(s.id, i, ask, a))), ...Object.entries(BACK).flatMap(([k, b]) => b.lines.map(([ask, ...a], i) => shape(`back-${k}`, i, ask, a)))],
  boss: BOSS_SITUATIONS.flatMap((s) => s.lines.map(([ask, ...a], i) => shape(s.id, i, ask, a))),
});
/** Which question this was, with its number. The wording that explains most of it wins. */
export const guess = (q: string, isBoss = false): string | undefined => all()[isBoss ? 'boss' : 'driver'].filter((s) => s.is.test(q)).sort((a, b) => b.solid - a.solid)[0]?.on;
const find = (on: string, isBoss = false) => all()[isBoss ? 'boss' : 'driver'].find((s) => s.on === on);
/** Which of the four answers it was, from 0, or -1 for somebody's own words, and what the gaps in the question and in that answer were filled with: who, which team, where. */
export function heard(on: string, q: string, text: string, isBoss = false): { pick: number; gaps: Record<string, string> } {
  const s = find(on, isBoss), pick = s ? s.answers.findIndex((a) => pattern(a).test(text)) : -1, g: Record<string, string> = { ...(pick < 0 ? {} : pattern(s!.answers[pick]).exec(text)?.groups ?? {}), ...(s?.is.exec(q)?.groups ?? {}) };
  if (!g.place && g.Place) g.place = g.Place.toLowerCase();
  return { pick, gaps: g };
}
