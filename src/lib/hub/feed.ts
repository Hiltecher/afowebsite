// Paddock Talk: everything that is public in the Motorhome, as posts by the paddock's made-up press. One event, one post; answers go under it.
// Pure, and only from public data: the same data always gives the same feed. Words that were really said are never touched, only put in.
import type { Kind } from './desk';
import type { Hub } from './engine';
import { ordinal } from './press';
import { ECHO, LINES, SERIOUS, STAKE, type Line, type News, type OutletId } from './outlets';

type All = ReturnType<Hub['open_']>;
export type Source = Pick<All, 'quotes' | 'calls' | 'settled' | 'rumours' | 'open' | 'since' | 'past'>;
export type Older = ReturnType<Hub['older']>;
/** The feed with a page of old posts behind it. */
export const withOlder = <T extends Source>(p: T, o: Older): T => ({ ...p, since: o.since, quotes: [...p.quotes, ...o.quotes], past: { settled: [...p.past.settled, ...o.past.settled], rumours: [...p.past.rumours, ...o.past.rumours], moves: [...p.past.moves, ...o.past.moves], chiefs: [...p.past.chiefs, ...o.past.chiefs] } });
type League = 'L1' | 'L2';
type Quote = All['quotes'][number];
export type Show = 'drivers' | 'bosses' | 'moves' | 'calls';
export type Answered = { id: string; key: string; name: string; team?: string; text: string; at?: number; /** Which question it answers, if it had one of its own. */ q?: string };
export type Post = {
  id: string; at: number; /** The newest thing in it, which is where it stands in the feed. */ last: number; outlet: OutletId; text: string; leagues: League[]; show: Show;
  /** The driver it is about, and who else. */ key?: string; about?: string; teams: string[];
  body: { is: 'quote'; q: Quote } | { is: 'call'; c: All['calls'][number] } | { is: 'rumour'; r: All['rumours'][number] } | { is: 'open'; o: All['open'][number] } | { is: 'move'; m: All['past']['moves'][number] } | { is: 'chief'; c: All['past']['chiefs'][number] };
  replies: Answered[]; echo?: { outlet: OutletId; text: string };
};
type Slots = Record<string, string | undefined>;

const hash = (t: string) => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
const up = (t?: string) => t && t.charAt(0).toUpperCase() + t.slice(1);
export const leagueName = (l: string) => (l === 'L2' ? 'League 2' : 'League 1');
const dayName = (d: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.parse(`${d}T12:00:00Z`));
const fits = (t: string, s: Slots) => [...t.matchAll(/\{(\w+)\}/g)].every(([, k]) => s[k] !== undefined);
/** A boss we only know by his team is "the team boss" next to the team's name, and "the boss of Red" anywhere else. */
const fill = (t: string, s: Slots) => (s.of && !t.includes('{team}') ? t.replace('{name}', s.of).replace('{Name}', up(s.of)!) : t).replace(/\{(\w+)\}/g, (_m, k: string) => s[k] ?? '');
/** The lines that may be used: only League 2 for its own outlet, only what can be filled in, and only those that were there on the day. */
function pool(lines: Line[], s: Slots, leagues: League[], at: number, serious = false) {
  const l2 = leagues.length > 0 && leagues.every((l) => l === 'L2'), day = new Date(at).toISOString().slice(0, 10);
  return lines.filter((l) => (l.by !== 'proving' || l2) && !(serious && l.by === 'wheelnut') && (!l.since || l.since <= day) && fits(l.say, s));
}
const unnamed = (q: Quote) => !!q.boss && q.name === `The ${q.team} boss`;

function story(q: Quote): { outlet: OutletId; text: string } {
  const name = unnamed(q) ? 'the team boss' : q.name, about = q.about?.name;
  const s: Slots = { name, Name: up(name), ...(unnamed(q) ? { of: `the boss of ${q.team}` } : {}), ...(q.boss && !unnamed(q) ? { boss: name, Boss: name } : {}), about, About: up(about), team: q.team || undefined, track: q.track || undefined, league: leagueName(q.league), ...(q.broken ? { day: dayName(q.broken) } : {}), ...(q.target ? { place: ordinal(q.target), Place: up(ordinal(q.target)) } : {}) };
  const kind = q.kind as Kind, serious = SERIOUS.includes(kind), leagues = [q.league], rest: Kind[] = q.boss ? ['boss'] : [q.track ? 'after' : 'word', 'word'];
  if (q.plain) { const l = (kind === 'broken' ? ['broken' as const] : q.boss ? ['boss' as const] : ['quiet' as const, 'word' as const]).flatMap((k) => pool(LINES[k], s, leagues, q.at)).find((l) => l.by === 'ccb')!; return { outlet: 'ccb', text: fill(l.say, s) }; }
  for (const k of [kind, ...rest]) { const l = pool(LINES[k] ?? [], s, leagues, q.at, serious); if (l.length) { const x = l[((q.turn ?? hash(q.id)) + (q.league === 'L2' ? 2 : 0)) % l.length]; /* two winners on one night: two different lines */ return { outlet: x.by, text: fill(x.say, s) }; } }
  return { outlet: 'ccb', text: 'A question from the press, and an answer.' };
}
/** These have no turn of their own, so it comes from their name, or from the day they happened. */
function report(id: string, kind: News, s: Slots, leagues: League[], at: number, turn = hash(id)) { const l = pool(LINES[kind], s, leagues, at), x = l[turn % l.length]; return { outlet: x.by, text: fill(x.say, s) }; }
function second(id: string, kind: keyof typeof ECHO, not: OutletId, at: number, serious = false, turn = hash(`${id}+`)): Post['echo'] { const l = pool(ECHO[kind], {}, [], at, serious).filter((x) => x.by !== not); if (!l.length) return undefined; const x = l[turn % l.length]; return { outlet: x.by, text: x.say }; }
const some_ = <T,>(l: (T | null | undefined)[]) => [...new Set(l.filter((x): x is T => !!x))];

/** Works with what an older bot sends as well: the site and the bot are never put live in the same second. */
export function feed(p: Source): Post[] {
  const out: Post[] = [], here = new Set(p.quotes.map((q) => q.id));
  // ---------- What was said ----------
  for (const q of p.quotes) {
    if (q.from && here.has(q.from)) continue; // it stands under what it answers
    const replies: Answered[] = [...(q.reply && q.about ? [{ id: `${q.id}:reply`, key: q.about.key, name: q.about.name, text: q.reply, ...(q.replyAt ? { at: q.replyAt } : {}) }] : []), ...p.quotes.filter((x) => x.from === q.id).map((x) => ({ id: x.id, key: x.key, name: x.name, team: x.team, text: x.text, at: x.at, q: x.q }))].sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
    const id = `q-${q.id}`, s = story(q), echo = q.kind === 'win' && !q.boss && !q.plain ? second(id, 'win', s.outlet, q.at) : undefined;
    out.push({ id, at: q.at, last: Math.max(q.at, q.broken ? Date.parse(`${q.broken}T12:00:00Z`) : 0, ...replies.map((r) => r.at ?? 0)), ...s, leagues: [q.league], show: q.boss ? 'bosses' : 'drivers', ...(q.boss ? {} : { key: q.key }), ...(q.about ? { about: q.about.key } : {}), teams: some_([q.team, ...replies.map((r) => r.team)]), body: { is: 'quote', q }, replies, ...(echo ? { echo } : {}) });
  }
  // ---------- Call-outs ----------
  for (const c of new Map([...p.past.settled, ...p.settled, ...p.calls].map((c) => [c.id, c])).values()) {
    if (c.void || !c.at || (c.state !== 'on' && c.state !== 'done')) continue;
    const id = `c-${c.id}`, on = c.state === 'on', won = c.winner === c.b.key ? [c.b, c.a] : [c.a, c.b], [a, b] = on ? [c.a, c.b] : won, kind: News = on ? 'call-on' : !c.winner ? 'call-level' : c.belt === 'took' ? 'belt-took' : c.belt === 'kept' ? 'belt-kept' : 'call-won';
    const s = { a: a.name, b: b.name, track: c.track || 'the next round', league: leagueName(c.league) }, x = report(id, kind, s, [c.league], c.at), held = on && [c.a.key, c.b.key].includes(c.holds ?? '');
    const echo = kind.startsWith('belt') ? second(id, 'belt', x.outlet, c.at, SERIOUS.includes(kind)) : on && hash(id) % 2 ? second(id, 'call-on', x.outlet, c.at) : undefined;
    out.push({ id, at: c.at, last: c.at, outlet: x.outlet, text: x.text + (held ? fill(STAKE, s) : ''), leagues: [c.league], show: 'calls', key: a.key, about: b.key, teams: some_([a.team, b.team]), body: { is: 'call', c }, replies: [], ...(echo ? { echo } : {}) });
  }
  // ---------- Rumours, offers and moves ----------
  const next = (w?: string | boolean) => (w === 'next' || w === true ? ' for next season' : '');
  const rumours = [...new Map([...p.past.rumours, ...p.rumours].map((r) => [r.id, r])).values()];
  for (const r of rumours) {
    const id = `r-${r.id}`, kind: News = r.state === 'done' ? 'rumour-done' : r.state === 'denied' ? (r.talked ? 'rumour-ended' : 'rumour-denied') : r.state === 'cold' ? 'rumour-cold' : r.state === 'talks' ? 'rumour-talks' : 'rumour', leagues = some_([r.league, r.home]);
    // A rumour that goes cold isn't news, so it stays where it was.
    out.push({ id, at: r.at, last: r.state === 'cold' ? r.at : Math.max(r.at, r.at2 ?? 0), ...report(id, kind, { name: r.name, team: r.team, next: next(r.when) }, leagues, r.at), leagues, show: 'moves', key: r.key, teams: some_([r.team, r.from]), body: { is: 'rumour', r }, replies: [] });
  }
  for (const o of p.open) { const id = `o-${o.key}`, leagues = some_([o.league]); out.push({ id, at: o.at, last: o.at, ...report(id, 'open', { name: o.name, next: next(o.when) }, leagues, o.at), leagues, show: 'moves', key: o.key, teams: some_([o.team]), body: { is: 'open', o }, replies: [] }); }
  for (const m of p.past.moves) {
    if (m.kind === 'in' && rumours.some((r) => r.state === 'done' && r.key === m.key && r.team === m.team)) continue; // the rumour tells it already
    const id = `m-${m.id}`, turn = Math.floor(m.at / 86_400_000) * 2 + m.turn, kind: News = m.kind === 'out' ? 'parted' : m.kind === 'stays' ? 'deal-stays' : m.next ? 'ahead' : m.old ? 'moved' : 'signed', x = report(id, kind, { name: m.name, team: m.team, old: m.old }, [m.league], m.at, turn);
    const echo = (kind === 'signed' || kind === 'moved') && turn % 3 === 0 ? second(id, 'signed', x.outlet, m.at, false, turn / 3) : undefined;
    out.push({ id, at: m.at, last: m.at, ...x, leagues: [m.league], show: 'moves', key: m.key, teams: some_([m.team, m.old]), body: { is: 'move', m }, replies: [], ...(echo ? { echo } : {}) });
  }
  for (const c of p.past.chiefs) { const id = `b-${c.team.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${c.date}`; out.push({ id, at: c.at, last: c.at, ...report(id, c.back ? 'chief-back' : c.old ? 'chief-after' : 'chief', { name: c.name, team: c.team, old: c.old }, [c.league], c.at), leagues: [c.league], show: 'bosses', ...(c.key ? { key: c.key } : {}), teams: [c.team], body: { is: 'chief', c }, replies: [] }); }
  return out.sort((a, b) => b.last - a.last || (a.id < b.id ? -1 : 1));
}

export type Filter = { league?: League; show?: Show; team?: string; who?: string };
export const matches = (p: Post, f: Filter) => (!f.league || p.leagues.includes(f.league)) && (!f.show || p.show === f.show) && (!f.team || p.teams.includes(f.team)) && (!f.who || [p.key, p.about, ...p.replies.map((r) => r.key)].includes(f.who));
