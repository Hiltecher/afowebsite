// The news desk: what sort of story a quote is. The bot works this out, because only it knows which question was asked. What the outlets write
// around it is made up in the browser (outlets.ts, feed.ts), from nothing but what is public.
import { BACK, BOSS_SITUATIONS } from './owners';
import { SITUATIONS } from './questions';

const DRIVER = {
  call: 'belt-took belt-kept call-won', beaten: 'belt-lost call-lost', belt: 'belt-idle', win: 'first-win win-again win pole-win', podium: 'first-podium podium-run podium',
  points: 'fourth first-points sprint-good points run', up: 'climb best sprint-up charge',
  // Nothing went well, or somebody else did better. No jokes, and no word about how it went.
  quiet: 'dnf dnf-again drop slid eleventh outside no-points sprint-down pole-lost old-behind mate-behind mate-score-down unsigned back-broken',
  about: 'one-two mate-double mate-ahead mate-score-up rival-front rival-behind above chased', leader: 'leads leads-close', champion: 'champion', linked: 'rumour',
  future: 'signed back-ahead', next: 'next break', joined: 'new-team settling back-joined back-signed back-rookie', stays: 'back-stays', left: 'back-dropped', top: 'back-new back-back',
  ran: 'back-handed back-stood back-after', heard: 'back-soft back-hard back-backed back-pushed', after: 'finale opener first-race both reserve back season old-ahead',
} as const;
const BOSS = {
  'boss-new': 'took returned first', 'boss-signed': 'signed ahead stays', 'boss-left': 'released gone', 'boss-about': 'ex-good ex-bad ex-high ex-low cold warm linked open safe keep',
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
  return !q.about && /^(about|call|beaten|boss-about|boss-signed|boss-left)$/.test(k) ? (q.boss ? 'boss' : q.track ? 'after' : 'word') : k;
}

// Answers from before the question was written down: found again by its words.
type Shape = { id: string; is: RegExp; solid: number };
const shape = (id: string, t: string): Shape => { const parts = t.split(/\{\w+\}/); return { id, is: new RegExp(`^${parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.*?)')}$`, 's'), solid: parts.join('').length }; };
let shapes: { driver: Shape[]; boss: Shape[] } | undefined;
const all = () => (shapes ??= {
  driver: [...SITUATIONS.flatMap((s) => s.lines.map((l) => shape(s.id, l[0]))), ...Object.entries(BACK).flatMap(([k, b]) => b.lines.map((l) => shape(`back-${k}`, l[0])))],
  boss: BOSS_SITUATIONS.flatMap((s) => s.lines.map((l) => shape(s.id, l[0]))),
});
/** Which question this was. The wording that explains most of it wins. */
export const guess = (q: string, isBoss = false): string | undefined => all()[isBoss ? 'boss' : 'driver'].filter((s) => s.is.test(q)).sort((a, b) => b.solid - a.solid)[0]?.id;
