// Paddock Talk: everything that is public in the Motorhome, as posts by the paddock's made-up press. One event, one post; answers go under it.
// Pure, and only from public data: the same data always gives the same feed. Words that were really said are never touched, only put in.
import type { Hub } from './engine';
import type { OutletId } from './outlets';
import { chief, claim, deal, duck, match, move, open, rumour, spoke, type Match, type Move, type Told } from './wire';
import { hash, leagueName } from './words';
export { leagueName };

type All = ReturnType<Hub['open_']>;
export type Source = Pick<All, 'quotes' | 'calls' | 'settled' | 'rumours' | 'deals' | 'open' | 'since' | 'past'>;
export type Older = ReturnType<Hub['older']>;
/** The feed with a page of old posts behind it. */
export const withOlder = <T extends Source>(p: T, o: Older): T => ({ ...p, since: o.since, quotes: [...p.quotes, ...o.quotes], past: { settled: [...p.past.settled, ...o.past.settled], rumours: [...p.past.rumours, ...o.past.rumours], deals: [...(p.past.deals ?? []), ...(o.past.deals ?? [])], ducks: [...(p.past.ducks ?? []), ...(o.past.ducks ?? [])], claims: [...(p.past.claims ?? []), ...(o.past.claims ?? [])], moves: [...p.past.moves, ...o.past.moves], chiefs: [...p.past.chiefs, ...o.past.chiefs] } });
type League = 'L1' | 'L2';
type Quote = All['quotes'][number];
export type Show = 'drivers' | 'bosses' | 'moves' | 'calls';
export type Answered = { id: string; key: string; name: string; team?: string; text: string; at?: number; /** Which question it answers, if it had one of its own. */ q?: string; /** A showman who joined in. */ jumped?: true; /** Who it answers, when that isn't whoever the post is about. */ to?: string };
export type Post = {
  id: string; at: number; /** The newest thing in it, which is where it stands in the feed. */ last: number; outlet: OutletId; text: string; leagues: League[]; show: Show;
  /** The driver it is about, and who else. */ key?: string; about?: string; teams: string[];
  body: { is: 'quote'; q: Quote } | { is: 'call'; c: All['calls'][number] } | { is: 'rumour'; r: All['rumours'][number] } | { is: 'deal'; d: All['deals'][number] } | { is: 'duck'; k: All['past']['ducks'][number] } | { is: 'claim'; q: All['past']['claims'][number] } | { is: 'open'; o: All['open'][number] } | { is: 'move'; m: All['past']['moves'][number] } | { is: 'chief'; c: All['past']['chiefs'][number] };
  replies: Answered[]; echo?: { outlet: OutletId; text: string };
};
/** A story, and now and then what Loose Wheelnut thinks of it under it: one in `every`. */
const story = (id: string, { take, ...t }: Told, every: number): Told & Pick<Post, 'echo'> => ({ ...t, ...(take && t.outlet !== 'wheelnut' && hash(`${id}+`) % every === 0 ? { echo: { outlet: 'wheelnut' as const, text: take } } : {}) });
const some_ = <T,>(l: (T | null | undefined)[]) => [...new Set(l.filter((x): x is T => !!x))];

/** Works with what an older bot sends as well: the site and the bot are never put live in the same second. */
export function feed(p: Source): Post[] {
  const out: Post[] = [], here = new Set(p.quotes.map((q) => q.id));
  // ---------- What was said ----------
  for (const q of p.quotes) {
    if (q.from && here.has(q.from)) continue; // it stands under what it answers
    const replies: Answered[] = [...(q.reply && q.about ? [{ id: `${q.id}:reply`, key: q.about.key, name: q.about.name, text: q.reply, ...(q.replyAt ? { at: q.replyAt } : {}) }] : []), ...p.quotes.filter((x) => x.from === q.id).flatMap((x) => [{ id: x.id, key: x.key, name: x.name, team: x.team, text: x.text, at: x.at, q: x.q, ...(x.on === 'jump' ? { jumped: true as const } : {}) }, ...(x.reply && x.about ? [{ id: `${x.id}:reply`, key: x.about.key, name: x.about.name, ...(x.about.key === q.key ? { team: q.team } : {}), text: x.reply, ...(x.replyAt ? { at: x.replyAt } : {}), to: x.name }] : [])])].sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
    const id = `q-${q.id}`, s = story(id, spoke(q), 3);
    out.push({ id, at: q.at, last: Math.max(q.at, q.broken ? Date.parse(`${q.broken}T12:00:00Z`) : 0, ...replies.map((r) => r.at ?? 0)), ...s, leagues: [q.league], show: q.boss ? 'bosses' : 'drivers', ...(q.boss ? {} : { key: q.key }), ...(q.about ? { about: q.about.key } : {}), teams: some_([q.team, ...replies.map((r) => r.team)]), body: { is: 'quote', q }, replies });
  }
  // ---------- Call-outs ----------
  for (const c of new Map([...p.past.settled, ...p.settled, ...p.calls].map((c) => [c.id, c])).values()) {
    if (c.void || !c.at || (c.state !== 'on' && c.state !== 'done')) continue;
    const id = `c-${c.id}`, on = c.state === 'on', won = c.winner === c.b.key ? [c.b, c.a] : [c.a, c.b], [a, b] = on ? [c.a, c.b] : won, kind: Match['kind'] = on ? 'call-on' : !c.winner ? 'call-level' : c.belt === 'took' ? 'belt-took' : c.belt === 'kept' ? 'belt-kept' : 'call-won';
    const x = story(id, match({ id, turn: c.turn, a, b, track: c.track, league: c.league, f: c.f, kind, held: on && [c.a.key, c.b.key].includes(c.holds ?? ''), ...(c.shot ? { shot: c.shot } : {}) }), 2);
    out.push({ id, at: c.at, last: c.at, ...x, leagues: [c.league], show: 'calls', key: a.key, about: b.key, teams: some_([a.team, b.team]), body: { is: 'call', c }, replies: [] });
  }
  // ---------- Rumours, offers and moves ----------
  const rumours = [...new Map([...p.past.rumours, ...p.rumours].map((r) => [r.id, r])).values()];
  for (const r of rumours) {
    const id = `r-${r.id}`, leagues = some_([r.league, r.home]);
    // A rumour that goes cold isn't news, so it stays where it was.
    out.push({ id, at: r.at, last: r.state === 'cold' ? r.at : Math.max(r.at, r.at2 ?? 0), ...story(id, rumour({ id, turn: r.turn, name: r.name, team: r.team, next: r.when === 'next', state: r.state, talked: r.talked, leagues, f: r.f }), 2), leagues, show: 'moves', key: r.key, teams: some_([r.team, r.from]), body: { is: 'rumour', r }, replies: [] });
  }
  for (const d of new Map([...(p.past.deals ?? []), ...(p.deals ?? [])].map((d) => [d.id, d])).values()) {
    if (d.state === 'done' && (d.role === 'main' || d.role === 'reserve')) continue; // the signing tells it now
    const id = `d-${d.id}`, leagues = some_([d.league, d.home]);
    out.push({ id, at: d.at2, last: d.at2, ...story(id, deal({ ...d, id, next: !!d.next, leagues }), 2), leagues, show: 'moves', key: d.key, teams: some_([d.team, d.from]), body: { is: 'deal', d }, replies: [] });
  }
  for (const k of p.past.ducks ?? []) { const id = `y-${k.id}`; out.push({ id, at: k.at, last: k.at, ...story(id, duck({ ...k, id }), 2), leagues: [k.league], show: 'calls', key: k.who.key, about: k.by.key, teams: some_([k.who.team, k.by.team]), body: { is: 'duck', k }, replies: [] }); }
  // What somebody said would happen before a race, once it is over.
  for (const q of p.past.claims ?? []) if (q.about) { const id = `k-${q.id}`; out.push({ id, at: q.at2, last: q.at2, ...story(id, claim({ ...q, id, about: q.about }), 1), leagues: [q.league], show: 'drivers', key: q.key, about: q.about.key, teams: some_([q.team]), body: { is: 'claim', q }, replies: [] }); }
  for (const o of p.open) { const id = `o-${o.key}`, leagues = some_([o.league]); out.push({ id, at: o.at, last: o.at, ...story(id, open({ id, name: o.name, next: o.when === 'next', leagues, f: o.f }), 2), leagues, show: 'moves', key: o.key, teams: some_([o.team]), body: { is: 'open', o }, replies: [] }); }
  for (const m of p.past.moves) {
    if (m.kind === 'in' && rumours.some((r) => r.state === 'done' && r.key === m.key && r.team === m.team)) continue; // the rumour tells it already
    const id = `m-${m.id}`, turn = Math.floor(m.at / 86_400_000) * 2 + m.turn, kind: Move['kind'] = m.kind === 'out' ? 'parted' : m.kind === 'stays' ? 'deal-stays' : m.next ? 'ahead' : m.old ? 'moved' : 'signed', x = story(id, move({ id, name: m.name, team: m.team, old: m.old, kind, next: m.next, league: m.league, turn, f: m.f }), 3);
    out.push({ id, at: m.at, last: m.at, ...x, leagues: [m.league], show: 'moves', key: m.key, teams: some_([m.team, m.old]), body: { is: 'move', m }, replies: [] });
  }
  for (const c of p.past.chiefs) { const id = `b-${c.team.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${c.date}`; out.push({ id, at: c.at, last: c.at, ...story(id, chief({ id, name: c.name, team: c.team, old: c.old, back: c.back, league: c.league, f: c.f }), 2), leagues: [c.league], show: 'bosses', ...(c.key ? { key: c.key } : {}), teams: [c.team], body: { is: 'chief', c }, replies: [] }); }
  return out.sort((a, b) => b.last - a.last || (a.id < b.id ? -1 : 1));
}

export type Filter = { league?: League; show?: Show; team?: string; who?: string };
export const matches = (p: Post, f: Filter) => (!f.league || p.leagues.includes(f.league)) && (!f.show || p.show === f.show) && (!f.team || p.teams.includes(f.team)) && (!f.who || [p.key, p.about, ...p.replies.map((r) => r.key)].includes(f.who));
