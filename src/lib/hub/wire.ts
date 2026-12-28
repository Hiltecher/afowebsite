// The writing of the press: a headline with what was said or what happened, and the facts around it, from facts.ts. Rules and nothing else.
//
// A headline never says more than the answer does (headline.ts), and somebody's own words are quoted under it, never summed up. The rest is results,
// standings and contracts as they were on the day. CCB News tells the whole story, the others one or two things, and Loose Wheelnut
// has an opinion about them instead (wheelnut.ts).
import type { Kind } from './desk';
import type { DriverFacts, Facts, PairFacts, TeamFacts } from './facts';
import type { Finish, Pending } from './grid';
import { BEAT, LEAD, type News, type OutletId } from './outlets';
import { bossTake, callTake, chiefTake, claimTake, dealTake, driverTake, duckTake, moveTake, openTake, rumourTake, shotTake, soloTake } from './wheelnut';
import { and, date, dayOf, did, hash, leagueName, many, num, own, pts, surname, th, up } from './words';

type League = 'L1' | 'L2';
/** `take`: what Loose Wheelnut thinks of it, for under somebody else's story. */
export type Told = { outlet: OutletId; text: string; take?: string };
type Line = string | false | undefined | 0 | null;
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
  return `Team mate ${m} ${did(p)}${n && all > 1 ? `. ${n[0] === n[1] ? `The two are level this season, with each ahead ${n[0] === 1 ? 'once' : n[0] === 2 ? 'twice' : `${num(n[0])} times`}` : n[0] > n[1] ? `${who} has finished ahead in ${n[0] === all ? (all === 2 ? 'the two rounds' : `all ${many(all, 'round')}`) : `${num(n[0])} of the ${many(all, 'round')}`} they have both raced` : `${surname(m)} has finished ahead in ${n[1] === all ? (all === 2 ? 'the two rounds' : `all ${many(all, 'round')}`) : `${num(n[1])} of the ${many(all, 'round')}`} they have both raced`}` : ''}.`;
};
const accord = (d: DriverFacts, who: string, v = 0): Line => {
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
const some = (l: Line[], n: number) => l.filter((x): x is string => !!x).slice(0, n).map(up).join(' ');
const post = (by: OutletId, head: string, body: string) => `${LEAD[by]}${up(head)}${body ? `\n\n${body}` : ''}`;
/** A stat board: Purple Sector's own way of telling it. */
function board(d?: DriverFacts, t?: TeamFacts, track?: string): string | undefined {
  const at = track ? ` after ${track}` : '', x = d ?? t; if (!x?.pos || !x.pts) return undefined;
  if (d) return `${d.name}'s season${at}:\n\n${[d.wins && `🏆 ${d.wins} win${d.wins === 1 ? '' : 's'}`, d.pods && `🍾 ${d.pods} podium${d.pods === 1 ? '' : 's'}`, `📈 ${up(th(d.pos!))} in the ${leagueName(d.league)} championship`, `🔢 ${pts(d.pts!)}`].filter(Boolean).join('\n')}`;
  return `${own(t!.team)} season${at}:\n\n📈 ${up(th(t!.pos!))} in the ${leagueName(t!.league)} Constructors' Championship\n🔢 ${pts(t!.pts!)}${t!.up?.[1] ? `\n🎯 ${pts(t!.up[1])} behind ${t!.up[0]}` : t!.pos === 1 && t!.down?.[1] ? `\n🎯 ${pts(t!.down[1])} ahead of ${t!.down[0]}` : ''}`;
}
/** Loose Wheelnut's own post: the opinion, and why. Under another story it is one paragraph. */
const rant = (t: string): Told => ({ outlet: 'wheelnut', text: t.replace('|', '\n\n') });
const under = (t?: string): Pick<Told, 'take'> => (t ? { take: t.replace('|', ' ') } : {});
/** Whose turn it is, of those who have something to say about it. */
function turnOf(kind: Kind | News, leagues: League[], turn: number, o: { nut?: string; board?: string } = {}): OutletId {
  const l2 = leagues.length > 0 && leagues.every((l) => l === 'L2'), all = (BEAT[kind] ?? BEAT.word).filter((b) => (b !== 'proving' || l2) && (b !== 'wheelnut' || o.nut) && (b !== 'purple' || o.board));
  return all[turn % all.length];
}
const pick = <T,>(l: T[], turn: number) => l[turn % l.length];

export type Said = {
  id: string; key: string; name: string; league: League; track?: string | null; q: string; text: string; at: number; kind?: string; turn?: number; on?: string; /** What the answer comes down to (headline.ts), if it was a ready-made one. */ line?: string; tone?: number; /** What it was about. */ topic?: string; f?: Facts;
  about?: { name: string } | null; team?: string | null; boss?: boolean; broken?: string; target?: number; plain?: true; pair?: { name: string }[];
};
const DRIVING: Partial<Record<Kind, (keyof typeof PARTS)[]>> = {
  win: ['race', 'table', 'next'], podium: ['race', 'table', 'next'], points: ['race', 'table', 'next'], up: ['race', 'table', 'next'], quiet: ['race', 'low', 'next'], after: ['race', 'table', 'next'], call: ['race', 'table', 'next'], beaten: ['race', 'low', 'next'], belt: ['table', 'next'],
  about: ['up', 'race', 'next'], leader: ['table', 'tally', 'next'], champion: ['tally', 'race'], linked: ['deal', 'table'], future: ['deal', 'table'], next: ['next', 'table'], joined: ['deal', 'low', 'next'], stays: ['deal', 'low'], left: ['low'], top: ['low', 'next'], ran: ['low', 'next'], heard: ['low', 'next'], word: ['low', 'next'],
};
type How = { track: string; v: number; on?: 'race' | 'him'; soft: boolean; left: boolean };
const PARTS = {
  race: (d: DriverFacts, who: string, h: How) => race(d, h.track, h.on ? 'They' : who, h.on ? 0 : h.v, h.soft), table: (d: DriverFacts, who: string, h: How) => table(d, who, h), up: (d: DriverFacts, who: string, h: How) => table(d, who, { ...h, up: true }), low: (d: DriverFacts, who: string, h: How) => table(d, who, { ...h, low: true }),
  tally: (d: DriverFacts, who: string, h: How) => tally(d, h.on ? 'They' : who), next: (d: DriverFacts, _who: string, h: How) => ahead(d, h.v), deal: (d: DriverFacts, who: string, h: How) => accord(d, who, h.v), mate: (d: DriverFacts, who: string) => pair(d, who),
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
  if (kind === 'solo' && q.about) return rant(soloTake(facts.pair, { a: q.name, b: q.about.name, track: d?.next?.[0] ?? '' }, turn));
  if (kind === 'verdict' && q.pair) { const [A, B] = q.pair.map((x) => x.name), p = facts.pair && versus(facts.pair, leagueName(q.league), surname(A), surname(B)), at = facts.pair?.a.next?.[0]; return { outlet: 'ccb', text: post('ccb', `${who} has been asked who will finish ahead when ${A} races ${B}${at ? ` at ${at}` : ''}.`, some([p?.apart, p?.form, facts.pair && ahead(facts.pair.a, seed)], 3)) }; }
  if (kind === 'day' && q.about) { const B = q.about, b = facts.about, s = surname(B.name); return { outlet: 'ccb', text: post('ccb', `${B.name} is the driver of the day${track ? ` at ${track}` : ''}, chosen by ${who}.`, some([b && race(b, track, s), b && table(b, s, { low: true, v: seed >>> 3, on: b.place !== undefined ? 'race' : undefined }), b && ahead(b, seed)], 3)), ...under(b?.place === 1 ? driverTake('win', b, { name: B.name, track }, seed >>> 4) : undefined) }; }
  const nut = q.boss ? t && bossTake(kind, t, { team: q.team!, tone: q.line ? q.tone : undefined, aim: q.target }, seed >>> 4) : driverTake(kind, d, { name: q.name, about: q.about?.name, track, tone: q.line ? q.tone : undefined }, seed >>> 4);
  const stats = q.boss ? board(undefined, t, track) : board(d, undefined, track), by = turnOf(kind, [q.league], turn, { nut, board: stats });
  if (by === 'wheelnut') return rant(nut!);
  if (by === 'purple') return { outlet: by, text: `${LEAD.purple}${stats}`, ...under(nut) };
  const start = by === 'silly' || by === 'proving' ? q.name : who;
  // The team is in the headline already, so it isn't named twice.
  const line = q.line && q.team && start.includes(q.team) ? q.line.split(q.team).join('the team') : q.line;
  const head = line ? `${start} ${line[0] === '+' ? line.slice(1) : `says ${line}`}.`
    : q.topic ? `${start} ${pick(['has spoken about', 'has been asked about'], seed)} ${q.topic}.`
    : `${start} has spoken to the press${track ? ` after the race at ${track}` : ''}.`;
  let body: Line[] = [];
  if (q.boss) {
    if (t) { const a = facts.about, an = a && surname(a.name), about = a && an ? [accord(a, a.name, seed >>> 3), table(a, an, { low: true, v: seed >>> 4 })] : [];
      body = kind === 'boss-new' ? [works(t), line_(t)] : kind === 'boss-signed' ? [...about, works(t)] : kind === 'boss-left' ? [works(t), seats(t)] : kind === 'boss-about' || kind === 'promise' ? about : kind === 'team-good' || kind === 'quiet' ? [cars(t, track), works(t), ahead(t, seed)] : kind === 'looking' ? [seats(t), works(t)] : kind === 'target' ? [works(t, true), ahead(t, seed)] : base === 'even' ? [cars(t, track), works(t)] : [works(t, by === 'ccb'), ahead(t, seed)]; }
  } else if (d) {
    const all: readonly (keyof typeof PARTS)[] = /^mate-|^one-two/.test(base) ? (['race', 'mate', kind === 'quiet' ? 'low' : 'table'] as const) : base === 'unsigned' ? (['low', 'next'] as const) : base === 'signed' ? (['low', 'next'] as const) : DRIVING[kind] ?? DRIVING.word!;
    // Two answers after one race: the shorter stories don't all open with the same result.
    const parts = LONG[by] < 3 && seed % 2 && d.pts && !all.includes('mate') && /^(points|after|podium|about)$/.test(kind) ? all.filter((p) => p !== 'race') : all;
    const v = seed >>> 3; let on: How['on'];
    for (const p of parts) { const x = PARTS[p](d, last, { track, v, on, soft: kind === 'quiet', left: by === 'ccb' || kind === 'leader' }); if (!x) continue; body.push(x); on = p === 'race' ? 'race' : p === 'mate' || p === 'next' ? undefined : 'him'; }
  }
  // Surnames start a sentence, and after that it is "they".
  return { outlet: by, text: post(by, head, some(body, LONG[by])), ...under(nut) };
}

// ---------- What nobody said ----------
/** Where two drivers stand, and who has been ahead of whom. `a` and `b` are how they are called. */
function versus(x: PairFacts | undefined, L: string, a: string, b: string): Record<'ended' | 'apart' | 'form', Line> {
  const pos = x?.a.pos && x.b.pos && x.a.pts !== undefined && x.b.pts !== undefined ? x : undefined, gap = pos ? Math.abs(pos.a.pts! - pos.b.pts!) : 0, [hi, lo] = pos && pos.b.pos! < pos.a.pos! ? [pos.b, pos.a] : [pos?.a, pos?.b], n = x?.duel, all = n ? n[0] + n[1] : 0;
  return {
    apart: hi && lo && !!hi.pts && (!lo.pts ? `${surname(hi.name)} is ${th(hi.pos!)} in the ${L} championship on ${pts(hi.pts)}, and ${surname(lo.name)} is still waiting for a first point.` : `${surname(hi.name)} is ${th(hi.pos!)} in the ${L} championship on ${pts(hi.pts)}, with ${surname(lo.name)} ${th(lo.pos!)}${gap ? `, ${pts(gap)} behind` : ' and level on points'}.`),
    form: !!n && all > 0 && (n[0] === n[1] ? `They have each finished ahead of the other ${n[0] === 1 ? 'once' : n[0] === 2 ? 'twice' : `${num(n[0])} times`} this season.` : `${n[0] > n[1] ? a : b} has finished ahead in ${all === 1 ? 'the only round' : n[0] === all || n[1] === all ? (all === 2 ? 'both rounds' : `all ${many(all, 'round')}`) : `${num(Math.max(...n))} of the ${many(all, 'round')}`} they have both raced this season.`),
    ended: x?.a.place !== undefined && x.b.place !== undefined && x.a.place !== 'DNF' && `${a} ${did(x.a.place)}${x.a.two ? ' in the better of their two sprints' : ''} and ${b} ${did(x.b.place)}.`,
  };
}
export type Match = { id: string; /** Which one it was, in the order they came. */ turn?: number; a: { name: string; team?: string | null }; b: { name: string; team?: string | null }; track: string; league: League; f?: Facts; kind: 'call-on' | 'call-won' | 'call-level' | 'belt-took' | 'belt-kept'; held?: boolean; /** Nobody called anybody: `a` earned it by being the best sportsman at this track. */ shot?: string };
/** A call-out. `a` is who asked for it, and afterwards who won it. */
export function match(c: Match): Told {
  const L = leagueName(c.league), on = c.kind === 'call-on', p = c.f?.pair, turn = c.turn ?? hash(c.id), swap = p && p.a.name !== c.a.name, x: PairFacts | undefined = p && (swap ? { ...p, a: p.b, b: p.a, duel: [p.duel[1], p.duel[0]] } : p), at = c.track || 'the next round', a = surname(c.a.name), b = surname(c.b.name);
  const pos = x?.a.pos && x.b.pos && x.a.pts !== undefined && x.b.pts !== undefined ? x : undefined, belt = `the ${L} belt`;
  const nut = on && c.shot ? shotTake(x, { a, b, track: c.track, league: L, at: c.shot }, turn) : callTake(c.kind, x, { a: c.a.name, b: c.b.name, track: c.track, league: L, held: !!c.held }, turn + Math.floor(turn / 5));
  const stats = on && pos ? `${c.a.name} v ${c.b.name} at ${at}:\n\n${[pos.a, pos.b].map((d) => `🏎️ ${surname(d.name)}: ${th(d.pos!)}, ${pts(d.pts!)}`).join('\n')}${pos.duel[0] + pos.duel[1] ? `\n🏁 Rounds ahead of the other: ${a} ${pos.duel[0]}, ${b} ${pos.duel[1]}` : ''}` : undefined;
  const by = turnOf(on && c.shot ? 'shot' : c.kind, [c.league], turn, { nut, board: stats }), stake = c.held ? `${up(belt)} is on the line.` : undefined;
  if (by === 'wheelnut') return rant(nut!);
  if (by === 'purple') return { outlet: by, text: `${LEAD.purple}${stats}${c.held ? `\n👑 ${stake}` : ''}`, ...under(nut) };
  const { apart, form, ended } = versus(x, L, a, b);
  const team = (s: Match['a']) => (by === 'ccb' && s.team ? `${own(s.team)} ${s.name}` : s.name);
  const how = c.shot ? `in the race at ${at}` : `in their call-out at ${at}`;
  const head = on && c.shot ? `${team(c.a)} has earned a belt challenge, and ${team(c.b)} will have to defend ${belt} at ${at}.` : on ? `${team(c.b)} has accepted a call-out from ${team(c.a)} for ${c.track ? `the race at ${c.track}` : at}.` : c.kind === 'call-won' ? `${team(c.a)} has won their call-out with ${team(c.b)} at ${at}.` : c.kind === 'call-level' ? c.shot ? `The race for ${belt} between ${team(c.a)} and ${team(c.b)} at ${at} has ended level.` : `The call-out between ${team(c.a)} and ${team(c.b)} at ${at} has ended level.` : c.kind === 'belt-took' ? `${team(c.a)} has won ${belt} by beating ${team(c.b)} ${how}.` : `${team(c.a)} has kept ${belt} by beating ${team(c.b)} ${how}.`;
  const body = on ? [c.shot ? `${a} was the best placed sportsman at ${c.shot}, which earns them a race for the belt.` : stake ?? (by === 'ccb' && `Whoever finishes ahead wins the call-out.`), apart, form] : [ended, apart, form];
  return { outlet: by, text: post(by, head, some(body, LONG[by])), ...under(nut) };
}
const when = (n: boolean, f?: Facts) => (n ? ` for ${f?.driver || f?.team ? `Season ${(f.driver ?? f.team)!.season + 1}` : 'next season'}` : '');
export type Talk = { id: string; turn?: number; name: string; team: string; next: boolean; state: string; talked?: boolean; leagues: League[]; f?: Facts };
export function rumour(r: Talk): Told {
  const by = turnOf('rumour', r.leagues, r.turn ?? hash(r.id)), w = when(r.next, r.f), d = r.f?.driver, t = r.f?.team, last = surname(r.name), V = hash(r.id) >>> 3;
  const [head, more] = r.state === 'done' ? [`${r.name} has signed with ${r.team}${w}, after the two were linked with each other.`] : r.state === 'denied' ? (r.talked ? [`Talks between ${r.name} and ${r.team}${w} have ended without an agreement.`] : [`${r.team} say there is nothing in the reports linking them with ${r.name}${w}.`]) : r.state === 'talks' ? [`${r.name} is in talks with ${r.team} over a seat${w}.`, 'No agreement has been reached yet.'] : r.state === 'cold' ? [`${r.name} was linked with a seat at ${r.team}${w}.`, 'There has been no further news since.'] : [`${r.name} has been linked with a seat at ${r.team}${w}.`, `${r.team} have not responded yet.`];
  return { outlet: by, text: post(by, head, some([more, r.state !== 'done' && d && accord(d, last, V), d && table(d, last, { low: true, v: V }), by === 'ccb' && t && works(t)], LONG[by])), ...under(rumourTake(r.state, d, t, { name: r.name, team: r.team, next: r.next }, r.turn ?? V)) };
}
export type Offered = Pick<Pending, 'role' | 'stays' | 'tracks'> & { id: string; turn: number; name: string; team: string; from: string | null; state: string; agreed?: boolean; next: boolean; also: string[]; leagues: League[]; f?: Facts };
/** What is left to do once the driver has said yes. The press never mention who has to approve it, and "medical" is only ever something in the diary. */
const CLOSE = ['The final paperwork is being completed, and it could be official within hours.', 'Both sides have agreed the terms, and only the signatures are still to come.', 'The lawyers are going through the last details, so an announcement could come at any moment.'];
/** A contract that isn't official yet: offered, agreed with the driver, off, or done. Never who said no. */
export function deal(o: Offered): Told {
  const by = turnOf('deal', o.leagues, o.turn), d = o.f?.driver, t = o.f?.team, V = hash(o.id) >>> 3, w = when(o.next, o.f), N = o.name, T = o.team, last = surname(N), at = o.tracks?.length ? and(o.tracks) : '', loan = o.role === 'loan', once = o.role === 'one-off', spare = o.role === 'reserve';
  const lent = `on loan${o.from && o.from !== T ? ` from ${o.from}` : ''}${at ? ` for ${at}` : ''}`, job = spare ? ' as a reserve driver' : '', race = `for ${T}${at ? ` at ${at}` : ''}`;
  const head = o.state === 'offered' ? (once ? `${T} have asked ${N} to race for them${at ? ` at ${at}` : ''}.` : loan ? `${T} want to sign ${N} ${lent}.` : o.stays ? pick([`${T} have offered ${N} a new contract${w}.`, `${T} want to keep ${N}${w} and have offered a new contract.`], V) : pick([`${T} have offered ${N} a contract${job}${w}.`, `${N} has an offer from ${T}${spare ? ' to be a reserve driver' : ''}${w}.`], V))
    : o.state === 'agreed' ? (once ? `${N} has agreed to race ${race}.` : loan ? `${N} has agreed to join ${T} ${lent}.` : o.stays ? pick([`${N} has agreed a new contract with ${T}${w}.`, `${N} is set to stay with ${T}${w}.`], V) : pick([`${N} is close to joining ${T}${job}${w}.`, `${N} has agreed to join ${T}${job}${w}.`], V))
    : o.state === 'done' ? (once ? `${N} will race ${race}.` : `${N} has joined ${T} ${lent}.`)
    : once ? `${N} will not be racing ${race}.` : o.agreed ? (o.stays ? `The new contract between ${N} and ${T}${w} is not going ahead.` : `${own(N)} move to ${T}${w} is not going ahead.`) : o.stays ? `Talks between ${T} and ${N} about a new contract${w} have ended without an agreement.` : `Talks between ${N} and ${T}${w} have ended without an agreement.`;
  const more = o.state === 'offered' ? pick(['There has been no answer yet.', 'The decision is now with the driver.'], V >>> 1) : o.state === 'agreed' ? pick([...CLOSE, ...(o.stays ? [] : ['A seat fitting is booked, and it should be announced soon after that.', ...(once ? [] : ['The medical is all that is left before it can be announced.', 'The medical and a seat fitting are still to come before it is announced.'])])], V >>> 1) : undefined;
  const his = !once && !!d && accord(d, last, V), rest = o.state === 'done' ? [t && works(t)] : [o.also.length > 0 && `${up(and(o.also))} ${o.also.length > 1 ? 'have both made an offer' : 'have made an offer'} as well.`, his, d && table(d, last, { low: true, v: V, on: his ? 'him' : undefined }), by === 'ccb' && t && works(t)];
  return { outlet: by, text: post(by, head, some([more, ...rest], LONG[by])), ...under(dealTake(o.state, d, t, { name: N, team: T, kind: once ? 'once' : loan ? 'loan' : o.stays ? 'stays' : 'seat' }, o.turn)) };
}
export type Ducked = { id: string; turn: number; who: { name: string; team?: string | null }; by: { name: string }; track: string; league: League; /** Turned down, or else never answered. */ said: boolean; /** The belt was at stake. */ belt: boolean; f?: Facts };
/** A showman who didn't take a call-out. A sportsman can walk away without a story. */
export function duck(c: Ducked): Told {
  const by = turnOf('duck', [c.league], c.turn), L = leagueName(c.league), at = c.track ? ` for ${c.track}` : '', a = surname(c.by.name), b = surname(c.who.name), v = versus(c.f?.pair, L, a, b), N = by === 'ccb' && c.who.team ? `${c.who.team} driver ${c.who.name}` : c.who.name;
  return { outlet: by, text: post(by, c.said ? `${N} has turned down a call-out from ${c.by.name}${at}.` : `${N} never answered a call-out from ${c.by.name}${at}.`, some([c.belt && `The ${L} belt would have been on the line.`, v.apart, v.form], LONG[by])), ...under(duckTake(c.f?.pair, { a, b, track: c.track, belt: c.belt }, c.turn)) };
}
export type Claimed = { id: string; turn?: number; name: string; about: { name: string }; where: string; kept: boolean; league: League; pf?: Facts };
/** What somebody said would happen, after it did or didn't. */
export function claim(c: Claimed): Told {
  const by = turnOf('claim', [c.league], c.turn ?? hash(c.id)), a = surname(c.name), b = surname(c.about.name), v = versus(c.pf?.pair, leagueName(c.league), a, b), at = c.where ? ` at ${c.where}` : '';
  return { outlet: by, text: post(by, c.kept ? `${c.name} said they would finish ahead of ${c.about.name}${at}, and they did.` : `${c.name} had said they would finish ahead of ${c.about.name}${at}, but ${b} came out in front.`, some([v.ended, v.apart, v.form], LONG[by])), ...under(claimTake(c.kept, { a, b, track: c.where }, c.turn ?? hash(c.id))) };
}
export function open(o: { id: string; name: string; next: boolean; leagues: League[]; f?: Facts }): Told {
  const by = turnOf('open', o.leagues, hash(o.id)), d = o.f?.driver, last = surname(o.name), V = hash(o.id) >>> 3;
  return { outlet: by, text: post(by, `${o.name} is open to offers${when(o.next, o.f) || ' from other teams'}.`, some([d && accord(d, last, V), d && table(d, last, { low: true, v: V }), d && tally(d, 'They')], LONG[by])), ...under(openTake(d, o.name, V)) };
}
export type Move = { id: string; name: string; team: string; old?: string; kind: 'signed' | 'moved' | 'ahead' | 'deal-stays' | 'parted'; next?: boolean; league: League; turn: number; f?: Facts };
export function move(m: Move): Told {
  const by = turnOf(m.kind, [m.league], m.turn), d = m.f?.driver, t = m.f?.team, last = surname(m.name), contract = d?.team === m.team && d.until ? (d.until > d.season ? `The contract runs until the end of Season ${d.until}.` : 'The contract runs until the end of the season.') : undefined;
  const head = m.kind === 'parted' ? `${m.name} and ${m.team} have gone their separate ways.` : m.kind === 'moved' ? `${m.name} has joined ${m.team} from ${m.old}.` : m.kind === 'ahead' ? `${m.name} will drive for ${m.team} next season.` : m.kind === 'deal-stays' ? (m.next ? `${m.name} has signed a new deal to stay with ${m.team} next season.` : `${m.name} has signed a new deal with ${m.team}.`) : by === 'ccb' ? `${m.team} have signed ${m.name} to race in ${leagueName(m.league)}.` : `${m.name} has signed with ${m.team}.`;
  const body = m.kind === 'parted' ? [d && table(d, last, { low: true }), t && line_(t, m.name), by === 'ccb' && t && works(t)] : m.kind === 'ahead' ? [d?.team && d.team !== m.team && `${last} races for ${d.team} this season.`, d && table(d, last, { low: true }), t && works(t)] : [!m.next && contract, t && !m.next && line_(t, m.name), t && works(t), m.next && d && table(d, last, { low: true })];
  return { outlet: by, text: post(by, head, some(body, LONG[by])), ...under(moveTake(m.kind, d, t, m, m.turn)) };
}
export function chief(c: { id: string; name: string; team: string; old?: string; back?: boolean; league: League; f?: Facts }): Told {
  const kind: News = c.back ? 'chief-back' : c.old ? 'chief-after' : 'chief', by = turnOf(kind, [c.league], hash(c.id)), t = c.f?.team;
  const head = c.back ? `${c.name} is back in charge at ${c.team}${c.old ? `, taking over from ${c.old}` : ''}.` : c.old ? `${c.name} has taken over from ${c.old} as team boss of ${c.team}.` : `${c.name} is the new team boss of ${c.team}.`;
  return { outlet: by, text: post(by, head, some([t && works(t), t && line_(t), t && ahead(t)], LONG[by])), ...under(t && chiefTake(t, hash(c.id) >>> 3)) };
}
