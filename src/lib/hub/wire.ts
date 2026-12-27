// The writing of the press: a headline with what was said or what happened, and the facts around it, from facts.ts. Rules and nothing else.
//
// A headline never says more than the answer does (headline.ts), and somebody's own words are quoted under it, never summed up. The rest is results,
// standings and contracts as they were on the day. CCB News tells the whole story, the others one or two things, and Loose Wheelnut none at all.
import type { Kind } from './desk';
import type { DriverFacts, Facts, PairFacts, TeamFacts } from './facts';
import type { Finish } from './grid';
import { BEAT, LEAD, NUT, type News, type OutletId } from './outlets';

type League = 'L1' | 'L2';
export type Told = { outlet: OutletId; text: string };
type Line = string | false | undefined | 0 | null;
export const leagueName = (l: string) => (l === 'L2' ? 'League 2' : 'League 1');
export const hash = (t: string) => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
const up = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const date = (d: string, day = false) => new Intl.DateTimeFormat('en-GB', { ...(day ? { weekday: 'long' } : {}), day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.parse(`${d}T12:00:00Z`)).replace(',', '');
const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);
/** Surname with its particles, for the second time somebody is named. */
export const surname = (name: string) => { const s = /(?:^|\s)((?:(?:van't|van|von|de|da|di|del|der|'t)\s+)*\S+)\s*$/i.exec(name)?.[1] ?? name; return s.replace(/\W/g, '').length < 3 ? name : s; };
const own = (n: string) => (/s$/i.test(n) ? `${n}'` : `${n}'s`);
const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const num = (n: number) => WORDS[n] ?? (n === .5 ? 'half a point' : String(n)), many = (n: number, one: string) => `${num(n)} ${one}${n === 1 ? '' : 's'}`, pts = (n: number) => (n === .5 ? 'half a point' : `${n} point${n === 1 ? '' : 's'}`);
/** In words up to tenth, as a paper would. */
export const th = (n: number) => (n <= 10 ? ORD[n] : `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`);
const did = (p: Finish) => (p === 'DNF' ? 'did not finish' : p === 1 ? 'won' : `finished ${th(p)}`);
const and = (l: string[]) => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

// ---------- Drivers ----------
/** `soft`: a round that didn't go well, so nothing about how much better the last one was. `v` picks the wording. */
const race = (d: DriverFacts, track: string, who: string, v = 0, soft = false): Line => {
  if (d.place === undefined || !track) return;
  if (d.place === 'DNF') return `${who} ${v % 2 ? 'was speaking after not finishing' : 'did not finish'} the race at ${track}${!soft && typeof d.before === 'number' ? `, after ${/^(8|11|18)$/.test(String(d.before)) ? 'an' : 'a'} ${th(d.before)}-place finish in the previous round` : ''}.`;
  const p = d.place, b = d.before, best = d.two;
  const more = p === 1 && d.wins ? (d.wins === 1 ? ', their first win of the season' : `, their ${th(d.wins)} win of the season`) : p <= 3 && d.pods ? (d.pods === 1 ? ', their first podium of the season' : `, their ${th(d.pods)} podium of the season`) : typeof b !== 'number' || b < p ? '' : b === p ? ', the same result as in the previous round' : `, up from ${th(b)} in the previous round`;
  const how = best ? (p === 1 ? ['won a sprint', 'winning a sprint'] : [`finished ${th(p)} in the better of their two sprints`, `finishing ${th(p)} in the better of their two sprints`]) : p === 1 ? ['won the race', 'winning the race'] : [`finished ${th(p)}`, `finishing ${th(p)}`];
  return v % 2 ? `${who} was speaking after ${how[1]} at ${track}${more}.` : `${who} ${how[0]} at ${track}${more}.`;
};
const togo = (n?: number) => (n ? `, with ${many(n, 'round')} remaining` : '');
/** `on`: the sentence before it was about him as well. `left`: with how much of the season there is to go. */
const table = (d: DriverFacts, who: string, o: { up?: boolean; low?: boolean; on?: 'race' | 'him'; v?: number; left?: boolean } = {}): Line => {
  if (!d.pos || !d.pts) return;
  const c = `the ${leagueName(d.league)} championship`, v = o.v ?? 0, end = o.left ? togo(d.left) : '', level = !!d.lead && !d.lead[1];
  if (d.pos === 1) { const x = level ? `level on points with ${d.lead![0]} at the top of ${c}, on ${d.pts}` : `${c} on ${pts(d.pts)}${d.lead ? `, ${num(d.lead[1])} ahead of ${d.lead[0]}` : ''}`; return level ? `${o.on ? 'They are' : `${who} is`} ${x}${end}.` : `${o.on ? 'They lead' : `${who} leads`} ${x}${end}.`; }
  const gap = o.low ? undefined : o.up || d.pos > 6 ? (d.up && d.up[1] <= 30 ? d.up : undefined) : d.lead;
  const rest = `${gap ? (gap[1] ? `, ${num(gap[1])} behind ${gap === d.lead ? 'leader ' : ''}${gap[0]}` : `, level with ${gap[0]}`) : ''}${end}`;
  if (o.on === 'race' && v % 3 !== 1) return v % 3 ? `They are now ${th(d.pos)} in ${c} on ${pts(d.pts)}${rest}.` : `The result leaves them ${th(d.pos)} in ${c} on ${pts(d.pts)}${rest}.`;
  return v % 2 ? `${o.on ? 'They sit' : `${who} sits`} ${th(d.pos)} in ${c} with ${pts(d.pts)}${rest}.` : `${o.on ? 'They are' : `${who} is`} ${th(d.pos)} in ${c} on ${pts(d.pts)}${rest}.`;
};
const tally = (d: DriverFacts, who: string): Line => { const x = [d.wins && many(d.wins, 'win'), d.pods && d.pods !== d.wins && (d.pods === 1 ? 'one podium' : `${num(d.pods)} podiums`)].filter(Boolean) as string[]; return !!d.starts && d.starts > 1 && x.length > 0 && `${who} ${who === 'They' ? 'have' : 'has'} ${and(x)} from ${many(d.starts, 'round')} this season.`; };
const pair = (d: DriverFacts, who: string): Line => {
  if (!d.mate) return; const [m, p] = d.mate, n = d.duel, all = n ? n[0] + n[1] : 0;
  return `Team mate ${m} ${did(p)}${n && all > 1 ? `. ${n[0] === n[1] ? `The two are level this season, with each ahead ${n[0] === 1 ? 'once' : n[0] === 2 ? 'twice' : `${num(n[0])} times`}` : n[0] > n[1] ? `${who} has finished ahead in ${num(n[0])} of the ${many(all, 'round')} they have both raced` : `${surname(m)} has finished ahead in ${num(n[1])} of the ${many(all, 'round')} they have both raced`}` : ''}.`;
};
const deal = (d: DriverFacts, who: string, v = 0): Line => {
  if (d.future) return d.future === d.team ? `${who} has already signed to stay with ${d.team} for Season ${d.season + 1}.` : `${who} has already signed with ${d.future} for Season ${d.season + 1}.`;
  if (!d.team || !d.until) return; const job = d.reserve ? ['has a reserve driver contract', 'is under contract as a reserve'] : ['has a contract', 'is under contract'];
  return d.until > d.season ? `${who} ${job[v % 2]} with ${d.team} until the end of Season ${d.until}.` : `${own(who)} contract with ${d.team} ${v % 2 ? 'expires' : 'runs out'} at the end of the season.`;
};
const ahead = (d?: { next?: [string, string]; league: League }, v = 0): Line => d?.next && [`The next round is at ${d.next[0]} on ${date(d.next[1], true)}.`, `${d.next[0]} hosts the next round on ${date(d.next[1], true)}.`, `${leagueName(d.league)} returns at ${d.next[0]} on ${date(d.next[1], true)}.`][v % 3];

// ---------- Teams ----------
const works = (t: TeamFacts, left = false): Line => {
  if (!t.pos || !t.pts) return; const who = t.team, c = `the ${leagueName(t.league)} Constructors' Championship`, end = left ? togo(t.left) : '';
  return t.pos === 1 ? `${who} lead ${c} on ${pts(t.pts)}${t.down ? `, ${num(t.down[1])} ahead of ${t.down[0]}` : ''}${end}.` : `${who} are ${th(t.pos)} in ${c} on ${pts(t.pts)}${t.up && t.up[1] <= 60 ? (t.up[1] ? `, ${num(t.up[1])} behind ${t.up[0]}` : `, level with ${t.up[0]}`) : ''}${end}.`;
};
const cars = (t: TeamFacts, track: string): Line => !!t.got?.length && !!track && (t.got.length > 1 && t.got.every(([, p]) => p === 'DNF') ? `Neither ${t.got[0][0]} nor ${t.got[1][0]} finished the race at ${track}.` : `${t.two ? `Across the two sprints at ${track}, their best results were ${and(t.got.slice(0, 2).map(([n, p]) => (p === 'DNF' ? `no finish for ${n}` : `${th(p)} for ${n}`)))}` : `At ${track}, ${and(t.got.slice(0, 2).map(([n, p]) => `${n} ${did(p)}`))}`}.`);
const seats = (t: TeamFacts): Line => t.signed && (t.signed.length > 1 ? `${and(t.signed)} are signed for Season ${t.season + 1}.` : t.signed.length ? `${t.signed[0]} is their only driver signed for Season ${t.season + 1} so far.` : `They have not announced a driver for Season ${t.season + 1} yet.`);
const line_ = (t: TeamFacts, not?: string): Line => { const l = (t.drivers ?? []).filter((n) => n !== not); return l.length > 0 && l.length < 3 && (not ? l.length === 1 && `${l[0]} drives the team's other car.` : `${and(l)} ${l.length > 1 ? 'drive' : 'drives'} for the team this season.`); };

// ---------- Putting it together ----------
/** How many of the facts an outlet uses. */
const LONG: Record<OutletId, number> = { ccb: 3, sports: 2, proving: 2, silly: 2, purple: 0, wheelnut: 0 };
const some = (l: Line[], n: number) => l.filter((x): x is string => !!x).slice(0, n).join(' ');
const post = (by: OutletId, head: string, body: string) => `${LEAD[by]}${head}${body ? `\n\n${body}` : ''}`;
/** A stat board: Purple Sector's own way of telling it. */
function board(d?: DriverFacts, t?: TeamFacts, track?: string): string | undefined {
  const at = track ? ` after ${track}` : '', x = d ?? t; if (!x?.pos || !x.pts) return undefined;
  if (d) return `${d.name}'s season${at}:\n\n${[d.wins && `🏆 ${d.wins} win${d.wins === 1 ? '' : 's'}`, d.pods && `🍾 ${d.pods} podium${d.pods === 1 ? '' : 's'}`, `📈 ${up(th(d.pos!))} in the ${leagueName(d.league)} championship`, `🔢 ${pts(d.pts!)}`].filter(Boolean).join('\n')}`;
  return `${own(t!.team)} season${at}:\n\n📈 ${up(th(t!.pos!))} in the ${leagueName(t!.league)} Constructors' Championship\n🔢 ${pts(t!.pts!)}${t!.up?.[1] ? `\n🎯 ${pts(t!.up[1])} behind ${t!.up[0]}` : t!.pos === 1 && t!.down?.[1] ? `\n🎯 ${pts(t!.down[1])} ahead of ${t!.down[0]}` : ''}`;
}
const fits = (t: string, s: Record<string, string | undefined>) => [...t.matchAll(/\{(\w+)\}/g)].every(([, k]) => s[k]);
const put = (t: string, s: Record<string, string | undefined>) => t.replace(/\{(\w+)\}/g, (_m, k: string) => s[k] ?? '');
/** Whose turn it is, of those who have something to say about it. */
function turnOf(kind: Kind | News, leagues: League[], turn: number, o: { nut?: string[]; board?: string } = {}): OutletId {
  const l2 = leagues.length > 0 && leagues.every((l) => l === 'L2'), all = (BEAT[kind] ?? BEAT.word).filter((b) => (b !== 'proving' || l2) && (b !== 'wheelnut' || o.nut?.length) && (b !== 'purple' || o.board));
  return all[turn % all.length];
}
const pick = <T,>(l: T[], turn: number) => l[turn % l.length];

export type Said = {
  id: string; key: string; name: string; league: League; track?: string | null; q: string; text: string; at: number; kind?: string; turn?: number; on?: string; /** What the answer comes down to (headline.ts), if it was a ready-made one. */ line?: string; /** What it was about. */ topic?: string; f?: Facts;
  about?: { name: string } | null; team?: string | null; boss?: boolean; broken?: string; target?: number; plain?: true;
};
const DRIVING: Partial<Record<Kind, (keyof typeof PARTS)[]>> = {
  win: ['race', 'table', 'next'], podium: ['race', 'table', 'next'], points: ['race', 'table', 'next'], up: ['race', 'table', 'next'], quiet: ['race', 'low', 'next'], after: ['race', 'table', 'next'], call: ['race', 'table', 'next'], beaten: ['race', 'low', 'next'], belt: ['table', 'next'],
  about: ['up', 'race', 'next'], leader: ['table', 'tally', 'next'], champion: ['tally', 'race'], linked: ['deal', 'table'], future: ['deal', 'table'], next: ['next', 'table'], joined: ['deal', 'low', 'next'], stays: ['deal', 'low'], left: ['low'], top: ['low', 'next'], ran: ['low', 'next'], heard: ['low', 'next'], word: ['low', 'next'],
};
type How = { track: string; v: number; on?: 'race' | 'him'; soft: boolean; left: boolean };
const PARTS = {
  race: (d: DriverFacts, who: string, h: How) => race(d, h.track, h.on ? 'They' : who, h.on ? 0 : h.v, h.soft), table: (d: DriverFacts, who: string, h: How) => table(d, who, h), up: (d: DriverFacts, who: string, h: How) => table(d, who, { ...h, up: true }), low: (d: DriverFacts, who: string, h: How) => table(d, who, { ...h, low: true }),
  tally: (d: DriverFacts, who: string, h: How) => tally(d, h.on ? 'They' : who), next: (d: DriverFacts, _who: string, h: How) => ahead(d, h.v), deal: (d: DriverFacts, who: string, h: How) => deal(d, who, h.v), mate: (d: DriverFacts, who: string) => pair(d, who),
};
/** Somebody spoke. */
export function spoke(q: Said): Told {
  const base = (q.on ?? '').replace(/-\d+$/, ''), kind = (q.kind ?? 'word') as Kind, track = q.track ?? '', unnamed = !!q.boss && q.name === `The ${q.team} boss`, turn = (q.turn ?? hash(q.id)) + (q.league === 'L2' ? 2 : 0), seed = hash(q.id);
  const who = q.boss ? (unnamed ? q.name : `${q.team} boss ${q.name}`) : q.team && !q.f?.driver?.reserve ? `${q.team} driver ${q.name}` : q.name, last = unnamed ? '' : surname(q.name);
  if (q.plain && kind !== 'broken') return { outlet: 'ccb', text: `${q.name} spoke to the press${track ? ` after ${track}` : ''}.` };
  const facts = q.f ?? {}, d = facts.driver, t = facts.team;
  if (kind === 'broken' && q.team && q.about) {
    const head = `${q.team} have let ${q.about.name} go. ${unnamed ? 'The team boss' : `Team boss ${q.name}`} had spoken about ${own(surname(q.about.name))} future on ${date(dayOf(q.at))}.`;
    return { outlet: 'ccb', text: post('ccb', head, `The change was confirmed on ${date(q.broken!)}.`) };
  }
  const nut = (NUT[kind] ?? []).filter((x) => fits(x, { name: q.name, about: q.about?.name, track })), stats = q.boss ? board(undefined, t, track) : board(d, undefined, track);
  const by = turnOf(kind, [q.league], turn, { nut: q.boss ? [] : nut, board: stats });
  if (by === 'wheelnut') return { outlet: by, text: put(pick(nut, Math.floor(turn / 3)), { name: q.name, about: q.about?.name, track }) };
  if (by === 'purple') return { outlet: by, text: `${LEAD.purple}${stats}` };
  const start = by === 'silly' || by === 'proving' ? q.name : who;
  // The team is in the headline already, so it isn't named twice.
  const line = q.line && q.team && start.includes(q.team) ? q.line.split(q.team).join('the team') : q.line;
  const head = line ? `${start} ${line[0] === '+' ? line.slice(1) : `says ${line}`}.`
    : q.topic ? `${start} ${pick(['has spoken about', 'has been asked about'], seed)} ${q.topic}.`
    : `${start} has spoken to the press${track ? ` after the race at ${track}` : ''}.`;
  let body: Line[] = [];
  if (q.boss) {
    if (t) { const a = facts.about, an = a && surname(a.name), about = a && an ? [deal(a, a.name, seed >>> 3), table(a, an, { low: true, v: seed >>> 4 })] : [];
      body = kind === 'boss-new' ? [works(t), line_(t)] : kind === 'boss-signed' ? [...about, works(t)] : kind === 'boss-left' ? [works(t), seats(t)] : kind === 'boss-about' || kind === 'promise' ? about : kind === 'team-good' || kind === 'quiet' ? [cars(t, track), works(t), ahead(t, seed)] : kind === 'looking' ? [seats(t), works(t)] : kind === 'target' ? [works(t, true), ahead(t, seed)] : base === 'even' ? [cars(t, track), works(t)] : [works(t, by === 'ccb'), ahead(t, seed)]; }
  } else if (d) {
    const all: readonly (keyof typeof PARTS)[] = /^mate-|^one-two/.test(base) ? (['race', 'mate', kind === 'quiet' ? 'low' : 'table'] as const) : base === 'unsigned' ? (['low', 'next'] as const) : base === 'signed' ? (['low', 'next'] as const) : DRIVING[kind] ?? DRIVING.word!;
    // Two answers after one race: the shorter stories don't all open with the same result.
    const parts = LONG[by] < 3 && seed % 2 && d.pts && !all.includes('mate') && /^(points|after|podium|about)$/.test(kind) ? all.filter((p) => p !== 'race') : all;
    const v = seed >>> 3; let on: How['on'];
    for (const p of parts) { const x = PARTS[p](d, last, { track, v, on, soft: kind === 'quiet', left: by === 'ccb' || kind === 'leader' }); if (!x) continue; body.push(x); on = p === 'race' ? 'race' : p === 'mate' || p === 'next' ? undefined : 'him'; }
  }
  // Surnames start a sentence, and after that it is "they".
  return { outlet: by, text: post(by, head, some(body, LONG[by])) };
}

// ---------- What nobody said ----------
export type Match = { id: string; /** Which one it was, in the order they came. */ turn?: number; a: { name: string; team?: string | null }; b: { name: string; team?: string | null }; track: string; league: League; f?: Facts; kind: 'call-on' | 'call-won' | 'call-level' | 'belt-took' | 'belt-kept'; held?: boolean };
/** A call-out. `a` is who asked for it, and afterwards who won it. */
export function match(c: Match): Told {
  const L = leagueName(c.league), on = c.kind === 'call-on', p = c.f?.pair, turn = c.turn ?? hash(c.id), swap = p && p.a.name !== c.a.name, x: PairFacts | undefined = p && (swap ? { ...p, a: p.b, b: p.a, duel: [p.duel[1], p.duel[0]] } : p), at = c.track || 'the next round', a = surname(c.a.name), b = surname(c.b.name);
  const pos = x?.a.pos && x.b.pos && x.a.pts !== undefined && x.b.pts !== undefined ? x : undefined, belt = `the ${L} belt`;
  const nut = (NUT[c.kind] ?? []).filter((t) => fits(t, { name: c.a.name, about: c.b.name, track: c.track }));
  const stats = on && pos ? `${c.a.name} v ${c.b.name} at ${at}:\n\n${[pos.a, pos.b].map((d) => `🏎️ ${surname(d.name)}: ${th(d.pos!)}, ${pts(d.pts!)}`).join('\n')}${pos.duel[0] + pos.duel[1] ? `\n🏁 Rounds ahead of the other: ${a} ${pos.duel[0]}, ${b} ${pos.duel[1]}` : ''}` : undefined;
  const by = turnOf(c.kind, [c.league], turn, { nut, board: stats }), stake = c.held ? `${up(belt)} is on the line.` : undefined;
  if (by === 'wheelnut') return { outlet: by, text: `${put(pick(nut, Math.floor(turn / 3)), { name: c.a.name, about: c.b.name, track: c.track })}${c.held ? `\n\nand ${belt} is on the line. THE BELT` : ''}` };
  if (by === 'purple') return { outlet: by, text: `${LEAD.purple}${stats}${c.held ? `\n👑 ${stake}` : ''}` };
  const gap = pos ? Math.abs(pos.a.pts! - pos.b.pts!) : 0, [hi, lo] = pos && pos.b.pos! < pos.a.pos! ? [pos.b, pos.a] : [pos?.a, pos?.b];
  const apart: Line = hi && lo && !!hi.pts && `${surname(hi.name)} is ${th(hi.pos!)} in the ${L} championship on ${pts(hi.pts)}, with ${surname(lo.name)} ${th(lo.pos!)}${gap ? `, ${pts(gap)} behind` : ' and level on points'}.`;
  const n = x?.duel, all = n ? n[0] + n[1] : 0, form: Line = !!n && all > 0 && (n[0] === n[1] ? `They have each finished ahead of the other ${n[0] === 1 ? 'once' : n[0] === 2 ? 'twice' : `${num(n[0])} times`} this season.` : `${n[0] > n[1] ? a : b} has finished ahead in ${all === 1 ? 'the only round' : n[0] === all || n[1] === all ? (all === 2 ? 'both rounds' : `all ${many(all, 'round')}`) : `${num(Math.max(...n))} of the ${many(all, 'round')}`} they have both raced this season.`);
  const ended: Line = x?.a.place !== undefined && x.b.place !== undefined && x.a.place !== 'DNF' && `${a} ${did(x.a.place)}${x.a.two ? ' in the better of their two sprints' : ''} and ${b} ${did(x.b.place)}.`;
  const team = (s: Match['a']) => (by === 'ccb' && s.team ? `${own(s.team)} ${s.name}` : s.name);
  const head = on ? `${team(c.b)} has accepted a call-out from ${team(c.a)} for ${c.track ? `the race at ${c.track}` : at}.` : c.kind === 'call-won' ? `${team(c.a)} has won their call-out with ${team(c.b)} at ${at}.` : c.kind === 'call-level' ? `The call-out between ${team(c.a)} and ${team(c.b)} at ${at} has ended level.` : c.kind === 'belt-took' ? `${team(c.a)} has won ${belt} by beating ${team(c.b)} in their call-out at ${at}.` : `${team(c.a)} has kept ${belt} by beating ${team(c.b)} in their call-out at ${at}.`;
  const body = on ? [stake ?? (by === 'ccb' && `Whoever finishes ahead wins the call-out.`), apart, form] : [ended, apart, form];
  return { outlet: by, text: post(by, head, some(body, LONG[by])) };
}
const when = (n: boolean, f?: Facts) => (n ? ` for ${f?.driver || f?.team ? `Season ${(f.driver ?? f.team)!.season + 1}` : 'next season'}` : '');
export type Talk = { id: string; turn?: number; name: string; team: string; next: boolean; state: string; talked?: boolean; leagues: League[]; f?: Facts };
export function rumour(r: Talk): Told {
  const by = turnOf('rumour', r.leagues, r.turn ?? hash(r.id)), w = when(r.next, r.f), d = r.f?.driver, t = r.f?.team, last = surname(r.name), V = hash(r.id) >>> 3;
  const [head, more] = r.state === 'done' ? [`${r.name} has signed with ${r.team}${w}, after the two were linked with each other.`] : r.state === 'denied' ? (r.talked ? [`Talks between ${r.name} and ${r.team}${w} have ended without an agreement.`] : [`${r.team} say there is nothing in the reports linking them with ${r.name}${w}.`]) : r.state === 'talks' ? [`${r.name} is in talks with ${r.team} over a seat${w}.`, 'No agreement has been reached yet.'] : r.state === 'cold' ? [`${r.name} was linked with a seat at ${r.team}${w}.`, 'There has been no further news since.'] : [`${r.name} has been linked with a seat at ${r.team}${w}.`, `${r.team} have not responded yet.`];
  return { outlet: by, text: post(by, head, some([more, r.state !== 'done' && d && deal(d, last, V), d && table(d, last, { low: true, v: V }), by === 'ccb' && t && works(t)], LONG[by])) };
}
export function open(o: { id: string; name: string; next: boolean; leagues: League[]; f?: Facts }): Told {
  const by = turnOf('open', o.leagues, hash(o.id)), d = o.f?.driver, last = surname(o.name), V = hash(o.id) >>> 3;
  return { outlet: by, text: post(by, `${o.name} is open to offers${when(o.next, o.f) || ' from other teams'}.`, some([d && deal(d, last, V), d && table(d, last, { low: true, v: V }), d && tally(d, 'They')], LONG[by])) };
}
export type Move = { id: string; name: string; team: string; old?: string; kind: 'signed' | 'moved' | 'ahead' | 'deal-stays' | 'parted'; next?: boolean; league: League; turn: number; f?: Facts };
export function move(m: Move): Told {
  const by = turnOf(m.kind, [m.league], m.turn), d = m.f?.driver, t = m.f?.team, last = surname(m.name), contract = d?.team === m.team && d.until ? (d.until > d.season ? `The contract runs until the end of Season ${d.until}.` : 'The contract runs until the end of the season.') : undefined;
  const head = m.kind === 'parted' ? `${m.name} and ${m.team} have gone their separate ways.` : m.kind === 'moved' ? `${m.name} has joined ${m.team} from ${m.old}.` : m.kind === 'ahead' ? `${m.name} will drive for ${m.team} next season.` : m.kind === 'deal-stays' ? (m.next ? `${m.name} has signed a new deal to stay with ${m.team} next season.` : `${m.name} has signed a new deal with ${m.team}.`) : by === 'ccb' ? `${m.team} have signed ${m.name} to race in ${leagueName(m.league)}.` : `${m.name} has signed with ${m.team}.`;
  const body = m.kind === 'parted' ? [d && table(d, last, { low: true }), t && line_(t, m.name), by === 'ccb' && t && works(t)] : m.kind === 'ahead' ? [d?.team && d.team !== m.team && `${last} races for ${d.team} this season.`, d && table(d, last, { low: true }), t && works(t)] : [!m.next && contract, t && !m.next && line_(t, m.name), t && works(t), m.next && d && table(d, last, { low: true })];
  return { outlet: by, text: post(by, head, some(body, LONG[by])) };
}
export function chief(c: { id: string; name: string; team: string; old?: string; back?: boolean; league: League; f?: Facts }): Told {
  const kind: News = c.back ? 'chief-back' : c.old ? 'chief-after' : 'chief', by = turnOf(kind, [c.league], hash(c.id)), t = c.f?.team;
  const head = c.back ? `${c.name} is back in charge at ${c.team}${c.old ? `, taking over from ${c.old}` : ''}.` : c.old ? `${c.name} has taken over from ${c.old} as team boss of ${c.team}.` : `${c.name} is the new team boss of ${c.team}.`;
  return { outlet: by, text: post(by, head, some([t && works(t), t && line_(t), t && ahead(t)], LONG[by])) };
}
