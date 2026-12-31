// Paddock Talk: what the made-up press writes around real quotes, that it never touches the words, never says more than everybody may know, and that
// words that were taken down are gone everywhere.
import { beforeEach, describe, expect, it } from 'vitest';
import hubJson from '../src/data/hub.json';
import type { Grid, Pending, Racer, Transfer } from '../src/lib/hub/grid';
import { gridFrom } from '../src/lib/hub/grid';
import { guess, kindOf } from '../src/lib/hub/desk';
import { Hub, type Person, type Settings } from '../src/lib/hub/engine';
import { feed, matches, withOlder } from '../src/lib/hub/feed';
import type { DriverFacts, TeamFacts } from '../src/lib/hub/facts';
import { foul } from '../src/lib/hub/clean';
import { headline } from '../src/lib/hub/headline';
import { BEAT, OUTLETS } from '../src/lib/hub/outlets';
import { bossTake, callTake, chiefTake, claimTake, dealTake, driverTake, moveTake, openTake, rumourTake, soloTake } from '../src/lib/hub/wheelnut';
import { claim, deal, duck, match, spoke } from '../src/lib/hub/wire';
import { dayAsk, PERKS, REPLY, soloAsk, verdictAsk } from '../src/lib/hub/fame';
import { ALL, jumpsFor } from '../src/lib/hub/jumps';
import { BACK, BOSS_SITUATIONS } from '../src/lib/hub/owners';
import { SITUATIONS } from '../src/lib/hub/questions';

const HOUR = 3_600_000, DAY = 86_400_000, NOW = Date.parse('2027-01-11T12:00:00Z'), TRACKS = ['', 'Spa', 'Monza', 'Imola', 'Baku', 'Suzuka'];
let time = NOW, n = 0, papers: Map<string, { kind: string; id: string; body: string }>, hub: Hub;
const man = (key: string, team?: string, more: Partial<Racer> = {}): Racer => ({ key, name: key[0].toUpperCase() + key.slice(1), id: `id-${key}`, seats: team ? [{ team, league: team === 'Green' ? 'L2' : 'L1', role: 'main' }] : [], deals: [], ...more });
const race = (round: number, order: string[]) => ({ league: 'L1' as const, round, track: TRACKS[round], final: true, races: [{ place: Object.fromEntries(order.map((k, i) => [k, i + 1])), team: { ann: 'Red', bob: 'Red', cas: 'Blue', dee: 'Blue' } }] });
const grid = (more: Partial<Grid> = {}): Grid => ({
  season: 5, racers: [man('ann', 'Red'), man('bob', 'Red'), man('cas', 'Blue'), man('dee', 'Blue', { id: 'id-blueboss' }), man('eve'), man('fay', 'Green'), man('gus', 'Green')],
  teams: [{ name: 'Red', league: 'L1', bosses: ['id-red', 'id-red2'] }, { name: 'Blue', league: 'L1', bosses: ['id-blueboss'] }, { name: 'Green', league: 'L2', bosses: ['id-green'] }],
  races: [1, 2, 3, 4, 5].map((round) => { const at = Date.parse('2027-01-10T19:00:00Z') + (round - 3) * 14 * DAY; return { round, track: TRACKS[round], date: new Date(at).toISOString().slice(0, 10), lock: { L1: at, L2: at } }; }) as Grid['races'],
  rounds: [race(1, ['ann', 'cas', 'bob', 'dee']), race(2, ['cas', 'ann', 'dee', 'bob']), race(3, ['ann', 'cas', 'bob', 'dee'])], table: { L1: [], L2: [] }, moves: [], makers: { L1: ['Blue', 'Red'], L2: [] }, ...more,
});
const start = (g = grid()) => { papers = new Map(); hub = open(g); };
const open = (g: Grid) => new Hub({ all: () => [...papers.values()], put: (kind, id, body) => { papers.set(kind + id, { kind, id, body }); }, drop: (kind, id) => { papers.delete(kind + id); } }, { now: () => time, id: () => `x${String(++n).padStart(4, '0')}` }, { ...hubJson, perks: false, mode: 'open', trials: true } as unknown as Settings, g);
const as = (key: string): Person => hub.person({ id: hub.racer(key)!.id!, name: key, admin: false }), boss = (id = 'id-red') => hub.person({ id, name: 'x', admin: false }), admin = (): Person => ({ id: 'id-admin', name: 'x', admin: true, teams: [] });
const doIt = (p: Person, x: any) => { const r = hub.act(p, x); expect(r).toMatchObject({ ok: true }); return r; };
/** Puts a question in front of somebody and has him answer it. Returns the quote's id. */
const says = (key: string, id: string, text: string, x: { rival?: string; track?: string; does?: any; from?: string; reply?: string; q?: string } = {}) => {
  const team = key.startsWith('team:') ? key.slice(5) : undefined, a = { id: `a${++n}`, key, ...(team ? { boss: team } : {}), league: key === 'fay' || team === 'Green' ? 'L2' : 'L1', round: 3, track: x.track ?? 'Imola', until: time + 5 * DAY, done: 0, ...(x.from ? { from: x.from } : {}), ...(x.reply ? { reply: x.reply } : {}), list: [{ id, text: x.q ?? `Question ${id}?`, ...(x.rival ? { rival: x.rival } : {}), answers: [{ text, tone: 1, bond: 1, ...(x.does ? { does: x.does, place: 3 } : {}) }] }] };
  (hub as any).save('ask', a); doIt(team ? boss(team === 'Red' ? 'id-red' : 'id-green') : as(key), { do: 'answer', id: a.id, pick: 0 }); time += 60_000;
  return x.reply ?? (hub as any).list('quote').sort((a: any, b: any) => b.at - a.at)[0].id as string;
};
const quotes = () => (hub as any).list('quote') as any[], posts = () => feed(hub.open_()), post = (id: string) => posts().find((p) => p.id === id)!;
const move = (m: Partial<Transfer>) => { hub.grid = { ...hub.grid, moves: [...(hub.grid.moves ?? []), { key: 'ann', team: 'Red', kind: 'out', date: new Date(time).toISOString().slice(0, 10), main: true, ...m }] }; };
beforeEach(() => { time = NOW; n = 0; start(); });

describe('the outlets', () => {
  // Everything they could write about every answer anybody can give.
  const drv = (x: object = {}): DriverFacts => ({ is: 'driver', season: 5, name: 'Ann Lee', team: 'Red', league: 'L1', place: 3, before: 5, form: [6, 5, 4], best: [2, 'Baku'], pos: 4, pts: 87, lead: ['Dee Fox', 34], up: ['Cas Ray', 1], wins: 1, pods: 3, starts: 6, mate: ['Bob Hill', 9], duel: [4, 2], left: 4, next: ['Spa', '2027-01-16'], until: 5, ...x });
  const crew = (x: object = {}): TeamFacts => ({ is: 'team', season: 5, team: 'Red', league: 'L1', pos: 3, pts: 140, lead: ['Blue', 50], up: ['Blue', 12], down: ['Green', 9], drivers: ['Ann Lee', 'Bob Hill'], got: [['Ann Lee', 3], ['Bob Hill', 'DNF']], signed: [], left: 4, next: ['Spa', '2027-01-16'], ...x });
  const say = (t: string) => t.replace(/\{(\w+)\}/g, (_m, k) => ({ name: 'Bob Hill', other: 'Blue', team: 'KV Group', track: 'Monza', next: 'Spa', said: 'We will see. It is early.', run: '4', place: 'fifth', before: 'ninth', Place: 'Fifth', Before: 'Ninth', old: 'Green', above: 'Blue', below: 'Green' } as any)[k] ?? 'seventh');
  const asks = [...SITUATIONS.flatMap((s) => s.lines.map((l, i) => ({ on: i ? `${s.id}-${i + 1}` : s.id, l, boss: false }))), ...Object.entries(BACK).flatMap(([k, b]) => b.lines.map((l, i) => ({ on: i ? `back-${k}-${i + 1}` : `back-${k}`, l, boss: false }))), ...BOSS_SITUATIONS.flatMap((s) => s.lines.map((l, i) => ({ on: i ? `${s.id}-${i + 1}` : s.id, l, boss: true })))];
  const told = asks.flatMap(({ on, l, boss }, n) => [...l.slice(1).map(say), 'Something of my own.'].map((text, pick) => {
    const q = say(l[0]), rival = l.some((x) => x.includes('{name}')), kind = kindOf({ on, boss, about: rival || undefined, track: 'Monza' }), h = headline({ on, q, text, boss, name: 'Bob Hill', team: 'Red', track: 'Monza', ...(/^target/.test(on) ? { target: 3 } : {}) });
    return { on, kind, pick, h, q, text, own: pick === 4, ...spoke({ ...(pick < 4 ? { tone: [-2, -1, 1, 2][pick] } : { tone: 2 }),  id: `${on}${pick}`, key: 'k', name: boss ? (n % 2 ? 'The Red boss' : 'Joy') : 'Ann Lee', league: n % 3 ? 'L1' : 'L2', track: 'Monza', q, text, at: NOW, kind, turn: n + pick, on, ...h, ...(rival ? { about: { name: 'Bob Hill' } } : {}), team: 'Red', boss, f: boss ? { team: crew(), about: drv({ name: 'Bob Hill' }) } : { driver: drv(kind === 'quiet' ? { place: 'DNF', wins: 0, pods: 0 } : {}) } }) };
  }));
  it('every question has a kind, and every ready-made answer a headline of its own', () => {
    for (const s of SITUATIONS) expect(kindOf({ on: `${s.id}-2`, about: 1, track: 'x' }), s.id).toBe(kindOf({ on: s.id, about: 1, track: 'x' }));
    for (const id of [...SITUATIONS.map((s) => s.id), ...Object.keys(BACK).map((k) => `back-${k}`)]) expect(kindOf({ on: id, about: 1 }), id).not.toBe('word');
    for (const s of BOSS_SITUATIONS) if (!/^(drives|even|above|below|break|style|looking|target)$/.test(s.id)) expect(kindOf({ on: s.id, boss: true, about: 1 }), s.id).not.toBe('boss');
    for (const x of told) { if (x.own) { expect(x.h.line, x.on).toBeUndefined(); expect(x.h.topic, x.on).toBeTruthy(); } else expect(x.h.line, `${x.on} ${x.pick}`).toBeTruthy(); }
  });
  it('they keep to the house rules', () => {
    for (const x of told) {
      expect(x.text, x.on).not.toMatch(/undefined|NaN|[{}]|  | ,|\.\.|[–—]|says says/); expect(x.text, x.on).not.toMatch(/\b(he|him|his|she|her|hers)\b/i); expect(x.text.length, x.on).toBeLessThan(620); expect(OUTLETS[x.outlet]).toBeTruthy();
      if (x.outlet !== 'wheelnut') { expect(x.text, x.on).not.toMatch(/!/); expect(x.text, x.on).toMatch(/^(\p{Extended_Pictographic} \| )?[A-Z]/u); }
      if (x.outlet === 'ccb') expect(x.text, x.on).not.toMatch(/\p{Extended_Pictographic}/u); // the serious one
      if (x.own) expect(x.text, x.on).not.toMatch(/ says /); // somebody's own words are quoted, never summed up
    }
    const head = (on: string, l: string) => expect(l, on).not.toMatch(/\b(admits?|insists?|hits? back|slams?|destroy|humiliat|furious|claims?|blasts?|poor|worst|embarrass)\b/i); for (const x of told) if (x.h.line && !/^\+?.*(hit back)/.test(x.h.line)) head(x.on, x.h.line);
  });
  it('a team mate who was always behind is told in plain numbers', () => {
    const say = (duel: [number, number]) => spoke({ id: 'a', key: 'k', name: 'Ann Lee', league: 'L1', track: 'Monza', q: '?', text: 'Yes.', at: NOW, kind: 'about', turn: 0, on: 'mate-ahead', line: 'they are happy', team: 'Red', f: { driver: drv({ duel }) } }).text;
    expect(say([4, 0])).toMatch(/Lee has finished ahead in all four rounds they have both raced/); expect(say([0, 2])).toMatch(/Hill has finished ahead in the two rounds they have both raced/); expect(say([3, 1])).toMatch(/three of the four rounds/);
  });
  it('CCB News tells more than the others, and a bad evening is told without rubbing it in', () => {
    const f = { driver: drv() }, one = (kind: string, turn: number, x: object = {}) => spoke({ id: 'a', key: 'k', name: 'Ann Lee', league: 'L1', track: 'Monza', q: '?', text: 'Yes.', at: NOW, kind, turn, on: 'win', line: 'they are happy', team: 'Red', f, ...x });
    expect(one('win', 0).text).toBe('Red driver Ann Lee says they are happy.\n\n' + one('win', 0).text.split('\n\n')[1]); expect(one('win', 0).text).toMatch(/third at Monza, their third podium of the season\. .*87 points, 34 behind leader Dee Fox, with four rounds remaining\. .*Spa.*Saturday 16 January\.$/); expect(one('win', 0).text.length).toBeGreaterThan(one('win', 1).text.length);
    expect(one('quiet', 0, { f: { driver: drv({ place: 14, before: 2 }) } }).text).not.toMatch(/second|behind/); expect(one('win', 0, { f: undefined }).text).toBe('Red driver Ann Lee says they are happy.');
    expect(one('win', 2).text).toMatch(/^📊 \| Ann Lee's season after Monza:\n\n🏆 1 win\n🍾 3 podiums\n/); expect(one('win', 2, { f: undefined }).outlet).not.toBe('purple');
  });
  /** What gives a machine away: "that isn't A, that's B", "Big talk. Small points.", and a question that answers itself. */
  const robot = (t: string): string | undefined => {
    const plain = t.replace('|', ' ').replace(/did not finish|not finishing/g, 'retired'), all = plain.split(/(?<=[.?!]) /);
    if (/(n't|\bnot\b|\bnever\b)[^.|?!;]{0,60}(\. |, |; )(it's|that's|it is|that is|this is|they're|they are)\b/i.test(plain)) return 'not A, it is B';
    if (/\b(that's|it's|this is)\b[^.|]{0,45}[.,;] ?(that's|it's|this is)\b/i.test(plain)) return 'that is A, that is B';
    if (/\bnot (just|only|merely|about)\b|\bless about\b|\bmore than just\b|, not (a|an|the|about|because|for|in|on)\b/i.test(plain)) return 'not only A';
    if (all.some((x) => x.split(' ').length < 4)) return 'staccato';
    if (/\?/.test(plain)) return 'a question to itself';
    return undefined;
  };
  it('belt challenges, predictions and one-on-ones are told in good English as well, and nobody takes the belt for the championship', () => {
    const d = (x: Partial<DriverFacts> = {}): DriverFacts => ({ is: 'driver', name: 'Ann Alder', league: 'L1', season: 5, pos: 4, pts: 40, lead: ['Bob Birch', 12], up: ['Cas Cole', 3], left: 4, next: ['Spa', '2027-01-30'], ...x } as DriverFacts), all: string[] = [], put = (x: { text: string; take?: string }) => all.push(x.text.replace(/^\S+ \| /, ''), x.take ?? '');
    const pair = (n: [number, number], p = 30) => ({ is: 'pair' as const, season: 5, a: d({ place: 3 }), b: d({ name: 'Bob Birch', pos: 6, pts: p, place: 7 }), duel: n });
    const a = { name: 'Ann Alder', team: 'Red' }, b = { name: 'Bob Birch', team: 'Blue' }, belts: string[] = [];
    for (let turn = 0; turn < 12; turn++) for (const league of ['L1', 'L2'] as const) for (const x of [pair([2, 1]), pair([1, 3]), pair([0, 0], 2), undefined]) {
      for (const kind of ['call-on', 'call-level', 'belt-took', 'belt-kept'] as const) { const m = match({ id: `m${turn}`, turn, a, b, track: 'Spa', league, kind, held: kind === 'call-on', shot: 'Imola', ...(x ? { f: { pair: x } } : {}) }); belts.push(m.text, m.take ?? ''); put(m); expect(m.text, m.text).not.toMatch(/call-out/); }
      for (const said of [true, false]) for (const belt of [true, false]) put(duck({ id: `y${turn}`, turn, who: b, by: a, track: 'Spa', league, said, belt, ...(x ? { f: { pair: x } } : {}) }));
    }
    for (const t of belts) expect(t, t).not.toMatch(/title/i); for (const p of [...PERKS.show, ...PERKS.sport]) expect(`${p.title} ${p.text}`).not.toMatch(/title/i);
    for (const x of REPLY) { all.push(x.text); expect(foul(x.text)).toBeUndefined(); }
    for (let turn = 0; turn < 12; turn++) for (const kept of [true, false]) { const c = claim({ id: `c${turn}`, turn, name: 'Ann Alder', about: { name: 'Bob Birch' }, where: 'Spa', kept, league: 'L1', pf: { pair: pair([1, 2]) } }); all.push(c.text.replace(/^\S+ \| /, ''), c.take!); }
    for (let turn = 0; turn < 6; turn++) for (const x of [pair([1, 3]), pair([1, 1]), pair([0, 0], 2), undefined]) all.push(soloTake(x, { a: 'Ann Alder', b: 'Bob Birch', track: turn % 2 ? 'Spa' : '' }, turn).replace('|', ' '));
    for (const t of all) if (t) { expect(t, t).not.toMatch(/undefined|NaN|  | ,|\.\.|[–—{}|]|\b(he|him|his|she|her|hers)\b/i); expect(robot(t.replace(/\n+/g, ' ')), t).toBeUndefined(); expect(foul(t), t).toBeUndefined(); }
    expect(new Set(all).size).toBeGreaterThan(60);
    // Everything somebody can be asked before a race has four answers, from calm to loud, and only the boldest one is a prediction.
    for (let i = 0; i < 30; i++) { const q = soloAsk({ key: 'bob', name: 'Bob' }, 'Spa', `s${i}`); expect(q.answers.map((a) => a.tone)).toEqual([-2, -1, 1, 2]); expect(q.answers.map((a) => a.does)).toEqual([undefined, undefined, undefined, 'beat']); for (const a of [q.text, ...q.answers.map((a) => a.text)]) expect(a).not.toMatch(/[{}–—]/); }
    expect(verdictAsk({ a: 'Ann', b: 'Bob', front: 'Ann', back: 'Bob', claim: false, belt: true }, 'Spa').text).toBe('Ann and Bob race each other for the belt at Spa. Who would you back?');
    const who = (key: string) => ({ key, name: key }), q = dayAsk({ track: 'Spa', won: who('Ann'), up: who('Bob'), near: who('Ann') })!; expect(q.answers.map((x) => x.who)).toEqual(['Bob', 'Ann', undefined]); expect(q.answers.at(-1)!.tone).toBe(2); expect(dayAsk({ track: 'Spa', won: who('Ann') })).toBeUndefined();
  });
  it('whoever joins in has something to say that goes with the question, for every question there is', () => {
    const ids = [...SITUATIONS.map((s) => s.id), ...Object.keys(BACK).map((k) => `back-${k}`)], bosses = BOSS_SITUATIONS.map((s) => s.id);
    for (const [list, of, boss] of [[ids, ALL.of, false], [bosses, ALL.ofBoss, true]] as const) for (const id of list) if (!ALL.never.test(id)) expect(of.has(id), `${boss ? 'boss ' : ''}${id}`).toBe(true); else expect(jumpsFor({ id: 'q', on: id, boss, tone: 2 }, 'ann')).toEqual([]);
    const lines = [...Object.values(ALL.driver), ...Object.values(ALL.boss)].flatMap((s) => [...s.loud, ...s.calm, ...s.any]); for (const l of lines) { expect(l, l).toMatch(/^<?[12] [A-Z]/); const x = l.replace(/^<?[12] /, ''); expect(x, x).not.toMatch(/[–—|]|\b(he|him|his|she|her|hers)\b/i); expect(robot(x.replace(/\{\w+\}/g, 'Spa')), x).toBeUndefined(); expect(foul(x), x).toBeUndefined(); }
    for (const [list, boss] of [[[...ids, 'solo', 'verdict', 'day', undefined], false], [[...bosses, undefined], true]] as const) for (const on of list) for (const tone of [-2, -1, 1, 2] as const) for (const own of [false, true]) for (const next of ['Spa', undefined]) for (const race of ['ahead', 'behind', undefined] as const) {
      if (on && ALL.never.test(on)) continue; const l = jumpsFor({ id: 'q1', on, boss, tone, own, track: 'Monza', next, race }, 'ann'); expect(l.length, `${on} ${tone} ${own} ${next}`).toBeGreaterThanOrEqual(2); expect(l.length).toBeLessThanOrEqual(4); expect(new Set(l.map((x) => x.text)).size).toBe(l.length); expect(l.every((x) => x.tone > 0 && !/[{}]/.test(x.text))).toBe(true); expect(jumpsFor({ id: 'q1', on, boss, tone, own, track: 'Monza', next, race }, 'ann')).toEqual(l);
    }
    // Words of his own: nothing that says what he said.
    const s = ALL.driver.win; for (const x of jumpsFor({ id: 'q', on: 'win', tone: 2, own: true, track: 'Monza', next: 'Spa' }, 'ann')) expect([...s.loud, ...s.calm].some((l) => l.endsWith(x.text))).toBe(false);
  });
  it('nobody in the press sounds like a machine', () => {
    expect(robot("That's not ambition, that's a rounding error.")).toBeTruthy(); expect(robot("Fifth isn't bad luck. It's where they are.")).toBeTruthy(); expect(robot('Talks. It is always talks, here and everywhere.')).toBe('staccato');
    const odd: string[] = []; for (const x of told) for (const p of [x.outlet === 'wheelnut' ? '' : x.text.replace(/^\S+ \| /, ''), x.take ?? '']) if (p && x.outlet !== 'purple') { const why = robot(p.replace(/\n+/g, ' ').replace(/\b(Red|KV Group) says?\b/g, 'The team says')); if (why) odd.push(`${why}: ${p}`); }


    expect(odd).toEqual([]);
  });
  it('every way a contract can go is told in good English, and with a straight face', () => {
    const seen = new Set<string>();
    for (const role of ['main', 'reserve', 'loan', 'one-off'] as const) for (const state of ['offered', 'agreed', 'off', 'done']) for (const next of [true, false]) for (const stays of [undefined, true] as const) for (const also of [[], ['Blue'], ['Blue', 'Green']]) for (let i = 0; i < 24; i++) {
      if (state === 'done' && (role === 'main' || role === 'reserve')) continue; if (role === 'one-off' && (next || stays)) continue;
      const x = deal({ id: `d${i}`, turn: i, name: 'Ann Lee', team: 'Red', from: 'Blue', role, state, agreed: state === 'agreed' || (state === 'off' && i % 2 === 0), next, stays, also, leagues: [i % 2 ? 'L2' : 'L1'], ...(role === 'one-off' ? { tracks: ['Spa'] } : {}), f: { driver: drv({ team: 'Blue', pos: 4 + (i % 9) }), team: crew({ pos: 1 + (i % 6) }) } });
      seen.add(x.text.split('\n')[0].replace(/^\S+ \| /, '')); for (const t of [x.text.replace(/^\S+ \| /, ''), x.take ?? '']) if (t) { expect(t, t).not.toMatch(/undefined|NaN|  | ,|\.\.|[–—{}|]|\b(he|him|his|she|her|hers)\b/i); expect(robot(t.replace(/\n+/g, ' ')), t).toBeUndefined(); expect(foul(t), t).toBeUndefined(); expect(t, t).not.toMatch(/approv|board\b/i); if (state !== 'agreed' || stays) expect(t, t).not.toMatch(/medical/); expect(t.length).toBeLessThan(460); }
    }
    expect(seen.size).toBeGreaterThan(30); expect(deal({ id: 'x', turn: 0, name: 'Ann Lee', team: 'Red', from: null, role: 'main', state: 'offered', next: false, also: [], leagues: ['L1'] }).text).toMatch(/^🚨 \| .*offer.*\n\n\S/); expect(dealTake('off', undefined, undefined, { name: 'Ann Lee', team: 'Red', kind: 'seat' }, 0)).toBeUndefined();
  });
  it('Loose Wheelnut has an opinion with a number under it, goes for the front of the field and leaves the rest alone', () => {
    const kinds = Object.keys(BEAT), o = { name: 'Ann Lee', about: 'Bob Hill', track: 'Monza' }, all = (f: (n: number) => string | undefined) => [...new Set([...Array(60).keys()].map(f))].filter((x): x is string => !!x), drivers = (d: DriverFacts, tone?: number) => kinds.flatMap((k) => all((n) => driverTake(k, d, { ...o, tone }, n)));
    const front = [drv(), drv({ pos: 1, lead: ['Dee Fox', 31], place: 1, wins: 4 }), drv({ pos: 1, lead: ['Dee Fox', 9], place: 2, wins: 0 }), drv({ place: 9, until: 6, future: 'Blue' }), drv({ future: 'Red' })], back = drv({ pos: 13, place: 14, pts: 6, duel: [1, 5], mate: ['Bob Hill', 2], wins: 0, pods: 0 });
    const pair = { is: 'pair' as const, season: 5, a: drv(), b: drv({ name: 'Bob Hill', pos: 9, pts: 40 }), duel: [5, 1] as [number, number] }, news = [...['call-on', 'call-won', 'belt-took', 'belt-kept'].flatMap((k) => [true, false].flatMap((held) => all((n) => callTake(k, pair, { a: 'Ann Lee', b: 'Bob Hill', track: 'Monza', league: 'League 1', held }, n)))), ...['open', 'talks', 'done'].flatMap((k) => all((n) => rumourTake(k, drv(), crew(), { name: 'Ann Lee', team: 'Blue', next: true }, n))), ...['signed', 'moved', 'ahead', 'deal-stays'].flatMap((k) => all((n) => moveTake(k, drv(), crew(), { name: 'Ann Lee', team: 'Blue', old: 'Red' }, n))), ...all((n) => openTake(drv(), 'Ann Lee', n)), chiefTake(crew(), 0)!];
    const bosses = kinds.flatMap((k) => [-2, 0, 2].flatMap((tone) => [2, 3, 1].flatMap((aim) => [1, 3, 9].flatMap((pos) => all((n) => bossTake(k, crew({ pos }), { team: 'Red', tone, aim }, n))))));
    const takes = [...front.flatMap((d) => [undefined, -2, 0, 2].flatMap((t) => drivers(d, t))), ...drivers(back), ...news, ...bosses]; expect(new Set(takes).size).toBeGreaterThan(60);
    for (const t of takes) { expect(t.split('|'), t).toHaveLength(2); expect(t, t).not.toMatch(/undefined|NaN|  | ,|[–—{}]|\b(he|him|his|she|her|hers)\b/i); expect(t, t).toMatch(/^[A-Z]/); expect(t.length, t).toBeLessThan(420); expect(robot(t), t).toBeUndefined(); expect(foul(t), t).toBeUndefined(); expect(t, t).not.toMatch(/\b(idiot|stupid driver|useless|rubbish|pathetic|embarrassment|clown|bottle)/i); }
    for (const t of drivers(back)) expect(t, t).not.toMatch(/expected more|quiet rounds|rematch|forget about|asking why/); for (const t of drivers(back, -2)) expect(t, t).not.toMatch(/liked a bit more|kinder/); expect(driverTake('win', drv({ wins: 3 }), { ...o, name: "Martijn van 't Land" }, 0)).toMatch(/^For me van 't Land is/); for (let n = 0; n < 12; n++) expect(callTake('call-on', pair, { a: 'A', b: 'B', track: 'Spa', league: 'League 1', held: false }, n)).not.toBe(callTake('call-on', pair, { a: 'A', b: 'B', track: 'Spa', league: 'League 1', held: false }, n + 1)); expect(drivers(back, 0).some((t) => /higher than 13th/.test(t))).toBe(true);
    for (const d of [...front, back]) expect(driverTake('quiet', { ...d, place: 'DNF' }, o, 0)).toBeUndefined(); // nothing about why a race ended early
    for (const k of ['left', 'broken', 'promise', 'parted', 'boss-left']) { expect(BEAT[k as 'left'], k).not.toContain('wheelnut'); expect(driverTake(k, drv(), o, 0) ?? bossTake(k, crew(), { team: 'Red' }, 0) ?? moveTake(k, drv(), crew(), { name: 'Ann Lee', team: 'Red' }, 0), k).toBeUndefined(); }
    for (const x of told) if (x.own) expect(`${x.text} ${x.take ?? ''}`, x.on).not.toMatch(/saying that in public|big statement|liked a bit more|kinder about|very relaxed answer|confidence from|right to give it/); // somebody's own words aren't judged
    for (const k of ['dnf', 'drop', 'outside', 'unsigned', 'back-broken', 'mate-behind']) expect(kindOf({ on: k, about: 1, track: 'x' })).toBe('quiet'); for (const k of ['belt-lost', 'call-lost']) expect(kindOf({ on: k, about: 1, track: 'x' })).toBe('beaten');
  });
  it('knows which question an older answer belongs to, by its words', () => {
    const say = (t: string) => t.replace(/\{(\w+)\}/g, (_m, k) => ({ name: 'Ann Lee', other: 'Blue Team', team: 'KV Group', track: 'Monza', next: 'Spa', said: 'We will see. It is early.', run: '4', place: 'fifth', before: 'ninth', Place: 'Fifth', Before: 'Ninth', old: 'Red' } as any)[k] ?? 'seventh');
    let same = 0; for (const s of SITUATIONS) for (const l of s.lines) expect(kindOf({ on: guess(say(l[0])), about: 1, track: 'x' }), l[0]).toBe(kindOf({ on: s.id, about: 1, track: 'x' }));
    for (const s of BOSS_SITUATIONS) for (const l of s.lines) { expect(kindOf({ on: guess(say(l[0]), true), boss: true, about: 1 }), l[0]).toBe(kindOf({ on: s.id, boss: true, about: 1 })); same++; } expect(same).toBeGreaterThan(50);
    for (const [k, b] of Object.entries(BACK)) for (const l of b.lines) expect(kindOf({ on: guess(say(l[0])) }), l[0]).toBe(kindOf({ on: `back-${k}` })); expect(guess('What is your favourite colour?')).toBeUndefined();
  });
});

describe('the feed', () => {
  const busy = () => {
    const ids = [says('ann', 'win', 'It was a good night.'), says('bob', 'mate-behind', 'Ann was quicker.', { rival: 'ann' }), says('team:Red', 'style', 'We work hard.'), says('team:Red', 'safe', 'Bob stays with us.', { rival: 'bob', does: 'safe' }), says('fay', 'points', 'Happy with that.'), says('cas', 'dnf', 'We move on.')];
    doIt(as('ann'), { do: 'answer', id: hub.view(as('ann')).driver!.press.find((p) => p.reply)!.id, pick: 0 }); doIt(as('eve'), { do: 'open', level: 'everyone', when: 'next' }); doIt(as('cas'), { do: 'rumour', team: 'Red', when: 'next' }); return ids;
  };
  it('the same data gives the same feed, every quote has exactly one place, and the words are never touched', () => {
    busy(); const back = hub.view(as('ann')).driver!.press.find((p) => p.back)!; doIt(as('ann'), { do: 'answer', id: back.id, pick: 1 }); const p = hub.open_(), f = feed(p); expect(feed(JSON.parse(JSON.stringify(p)))).toEqual(f); expect(new Set(f.map((x) => x.id)).size).toBe(f.length);
    for (const q of p.quotes) { const own = f.filter((x) => x.id === `q-${q.id}`), under = f.flatMap((x) => x.replies).filter((r) => r.id === q.id); expect(own.length + under.length, q.text).toBe(1); if (own.length) expect((own[0].body as any).q).toBe(q); else expect(under[0]).toMatchObject({ text: q.text, q: q.q }); if (q.reply) expect(f.flatMap((x) => x.replies).filter((r) => r.id === `${q.id}:reply`)).toMatchObject([{ text: q.reply, name: q.about!.name }]); }
    expect(f.some((x) => x.body.is === 'quote' && x.body.q.boss && x.replies.some((r) => r.key === 'ann'))).toBe(true); for (const x of f) expect(x.text).not.toMatch(/[{}]|undefined/);
    expect(f.map((x) => x.last)).toEqual([...f.map((x) => x.last)].sort((a, b) => b - a));
  });
  it('another quote, or one that is taken down, changes nothing about the rest', () => {
    const ids: string[] = []; for (let i = 0; i < 12; i++) ids.push(says(i % 2 ? 'ann' : 'cas', 'points', `Answer number ${i}.`)); const look = () => Object.fromEntries(posts().map((p) => [p.id, p.outlet + p.text])), was = look();
    says('bob', 'points', 'One more.'); expect(look()).toMatchObject(was); doIt(admin(), { do: 'takeDown', id: ids[3] }); const { [`q-${ids[3]}`]: _, ...rest } = was; expect(look()).toMatchObject(rest); expect(look()[`q-${ids[3]}`]).toBeUndefined();
    expect(new Set(Object.values(was)).size).toBeGreaterThanOrEqual(6); // they take turns
  });
  it('copes with a bot that has not been updated yet', () => { busy(); const p = hub.open_(), old = { ...p, since: 0, past: { settled: [], rumours: [], moves: [], chiefs: [] }, quotes: p.quotes.map(({ kind: _k, turn: _t, from: _f, ...q }) => q), calls: [{ ...p.calls[0], state: 'on', at: undefined }] } as any; const f = feed(old); expect(f.filter((x) => x.body.is === 'quote')).toHaveLength(p.quotes.length); for (const x of f) expect(x.text).not.toMatch(/undefined|[{}]/); });
  it('answers from before the outlets existed are told just the same', () => {
    const q = SITUATIONS.find((s) => s.id === 'win')!.lines[0][0].replace('{track}', 'Imola'), id = says('ann', 'win', 'It was a good night.', { q }), full = post(`q-${id}`); const old = quotes()[0]; delete old.on; (hub as any).save('quote', old); hub = open(hub.grid); expect(post(`q-${id}`)).toEqual(full); expect(full.text).toMatch(/winning at Imola/);
    // His boss's words, answered in a quote that doesn't say so itself.
    const b = says('team:Red', 'style', 'We work hard, every week.'), a = says('ann', 'back-soft', 'I know.', { q: 'Your team boss said: "We work hard, every week." Do you agree?', track: '' }); const x = quotes().find((q) => q.id === a); delete x.on; (hub as any).save('quote', x); hub = open(hub.grid); expect(post(`q-${b}`).replies).toMatchObject([{ id: a, text: 'I know.' }]); expect(post(`q-${a}`)).toBeUndefined();
  });
  it('League 2 has an outlet of its own, which never shows up in League 1', () => { for (let i = 0; i < 20; i++) { says('ann', 'after', `One ${i}.`); says('fay', 'after', `Two ${i}.`); } const by = (l: 'L1' | 'L2') => posts().filter((p) => matches(p, { league: l })).map((p) => p.outlet); expect(by('L1')).not.toContain('proving'); expect(by('L2')).toContain('proving'); expect(new Set(by('L1')).size).toBeGreaterThanOrEqual(2); });
  it('a promise that was broken keeps its place and its words, and says so', () => {
    const id = says('team:Red', 'safe', 'Ann stays with us.', { rival: 'ann', does: 'safe' }); expect(post(`q-${id}`).text).toMatch(/the future of Ann|Ann stays/); time += 3 * DAY; says('cas', 'points', 'Fine.'); move({ by: 'team' }); hub.tick();
    const p = post(`q-${id}`); expect(p.outlet).toBe('ccb'); expect(p.text).toMatch(/^Red have let Ann go\. The team boss had spoken about Ann's future on 11 January\.\n\nThe change was confirmed on 14 January\.$/); expect((p.body as any).q.text).toBe('Ann stays with us.'); expect(p.last).toBe(Date.parse('2027-01-14T12:00:00Z')); const ask = hub.view(as('ann')).driver!.press.find((x) => /let go/.test(x.q.text))!; doIt(as('ann'), { do: 'answer', id: ask.id, pick: 1 }); expect(post(`q-${id}`).replies.at(-1)).toMatchObject({ name: 'Ann' }); expect(posts().filter((x) => x.body.is === 'quote')).toHaveLength(2);
  });
  it('a boss without a name is "The Red boss", and never a name twice over', () => { for (let i = 0; i < 24; i++) says('team:Red', i % 2 ? 'style' : 'took', `Word ${i}.`); for (const p of posts()) { expect(p.text).toMatch(/The Red boss|^📊/); expect(p.text).not.toMatch(/boss The|Red boss Red/); } });
  it('plain wording has no jokes, and can be undone', () => {
    const id = says('ann', 'after', 'It is what it is.'), was = post(`q-${id}`); expect(hub.act(as('ann'), { do: 'plain', id, yes: true })).toMatchObject({ ok: false }); doIt(admin(), { do: 'plain', id, yes: true }); expect(post(`q-${id}`)).toMatchObject({ outlet: 'ccb', text: 'Ann spoke to the press after Imola.' }); expect(post(`q-${id}`).echo).toBeUndefined(); doIt(admin(), { do: 'plain', id, yes: false }); expect(post(`q-${id}`)).toEqual(was);
    const w = says('ann', 'win', 'Great.'); expect(post(`q-${w}`).echo?.outlet).not.toBe(post(`q-${w}`).outlet); doIt(admin(), { do: 'plain', id: w, yes: true }); expect(post(`q-${w}`).echo).toBeUndefined();
  });
  it('call-outs: accepted, won, with a belt', () => {
    doIt(as('ann'), { do: 'call', league: 'L1', key: 'cas', line: 1 }); expect(posts()).toEqual([]); doIt(as('cas'), { do: 'answerCall', id: hub.view(as('cas')).driver!.calls[0].id, yes: true, line: 1 }); const [on] = posts(); expect(on).toMatchObject({ show: 'calls', key: 'ann', about: 'cas', teams: ['Red', 'Blue'] }); expect(on.text).toMatch(/Ann.*Baku|Baku.*Ann/); expect(on.text).not.toMatch(/belt/);
    hub.grid = { ...hub.grid, rounds: [...hub.grid.rounds, race(4, ['cas', 'ann'])] }; time += 20 * DAY; hub.tick(); const done = posts().find((p) => p.id === on.id)!; expect(done.text).toMatch(/Cas.*belt|belt.*Cas/s); expect(done.key).toBe('cas'); expect(done.last).toBe(time); expect(done.outlet).not.toBe('wheelnut');
    doIt(as('ann'), { do: 'call', league: 'L1', key: 'cas', line: 1 }); doIt(as('cas'), { do: 'answerCall', id: hub.view(as('cas')).driver!.calls.find((c) => c.state === 'asked')!.id, yes: true, line: 1 }); expect(posts().find((p) => (p.body as any).c.state === 'on')!.text).toMatch(/the League 1 belt is (on the line|up for grabs)/i);
  });
  it('talks that ended are never told as a team saying no', () => {
    doIt(as('cas'), { do: 'rumour', team: 'Red', when: 'next' }); const r = posts()[0]; expect(r).toMatchObject({ show: 'moves', key: 'cas' }); doIt(boss(), { do: 'answerRumour', id: hub.open_().rumours[0].id, yes: true }); expect(posts()[0].text).toMatch(/talk/); time += DAY; doIt(as('cas'), { do: 'endTalk', id: hub.view(as('cas')).driver!.talks[0].id }); expect(hub.open_().rumours[0]).toMatchObject({ state: 'denied', talked: true }); expect(posts()[0].text).not.toMatch(/nothing in/); expect(posts()[0].last).toBe(time);
    start(); doIt(as('cas'), { do: 'rumour', team: 'Red', when: 'next' }); doIt(boss(), { do: 'answerRumour', id: hub.open_().rumours[0].id, yes: false }); expect(posts()[0].text).toMatch(/nothing in/);
  });
  it('filters by league, by what it is, by team and by driver', () => {
    busy(); const f = posts(), ids = (x: Parameters<typeof matches>[1]) => f.filter((p) => matches(p, x)); expect(ids({ league: 'L2' }).every((p) => p.leagues.includes('L2'))).toBe(true); expect(ids({ league: 'L2' })).toHaveLength(1); expect(ids({ show: 'bosses' }).every((p) => p.body.is === 'quote' && p.body.q.boss)).toBe(true); expect(ids({ show: 'moves' })).toHaveLength(2);
    expect(ids({ team: 'Green' }).map((p) => p.key)).toEqual(['fay']); expect(ids({ who: 'bob' }).length).toBe(2); expect(ids({}).length).toBe(f.length); expect(ids({ team: 'Blue' }).some((p) => p.body.is === 'rumour')).toBe(true);
  });
});

describe('who came and went', () => {
  const ids = () => hub.open_().past.moves.map((m) => `${m.kind}:${m.key}:${m.team}`);
  it('leaving one team and joining another is one post, and a rumour that came true tells it alone', () => {
    move({ key: 'ann', kind: 'out' }); move({ key: 'ann', kind: 'in', team: 'Blue' });
    hub.grid = { ...hub.grid, racers: hub.grid.racers.map((r) => (r.key === 'ann' ? { ...r, seats: [{ team: 'Blue', league: 'L1', role: 'main' }] } : r)) }; expect(ids()).toEqual(['in:ann:Blue']); expect(posts()).toHaveLength(1); expect(posts()[0].text).toMatch(/Red/); expect(posts()[0].text).toMatch(/Blue/);
    const p = hub.open_(); expect(feed({ ...p, rumours: [{ id: 'z', key: 'ann', name: 'Ann', from: 'Red', team: 'Blue', league: 'L1', when: 'now', at: time, state: 'done' }] } as any).map((x) => x.body.is)).toEqual(['rumour']);
  });
  const CLOSE = /paperwork|signatures|lawyers|seat fitting|medical/;
  const table = (...p: Partial<Pending>[]) => { hub.grid = { ...hub.grid, pending: p.map((x) => ({ key: 'cas', team: 'Red', league: 'L1', role: 'main', ref: 'p1', ...x })) }; hub.tick(); }, deals = () => posts().filter((p) => p.body.is === 'deal');
  it('a contract is news from the offer on, moves up when the driver says yes, and makes way for the signing', () => {
    table({}); expect(deals()).toHaveLength(1); expect(deals()[0]).toMatchObject({ key: 'cas', show: 'moves', at: time, teams: ['Red', 'Blue'] }); expect(deals()[0].text).toMatch(/offer/); const { id } = deals()[0];
    time += 5 * HOUR; table({ agreed: true }); expect(deals()).toHaveLength(1); expect(deals()[0]).toMatchObject({ id, at: time }); expect(deals()[0].text).toMatch(/close to joining|has agreed to join/); expect(deals()[0].text).toMatch(CLOSE); expect(deals()[0].text).not.toMatch(/league (has|board)|approv|administrator/i);
    time += HOUR; table({}); expect(deals()[0].text, 'the yes could not be read for a moment').toMatch(CLOSE);
    time += 30 * HOUR; hub.grid = { ...hub.grid, racers: hub.grid.racers.map((r) => (r.key === 'cas' ? { ...r, deals: [{ team: 'Red' }] } : r)) }; move({ key: 'cas', kind: 'in', date: '2027-01-11' }); table();
    expect(deals()).toEqual([]); expect(posts()[0]).toMatchObject({ key: 'cas', at: time }); expect(posts()[0].body.is).toBe('move');
  });
  it('a deal that is off says so, and never why or who said no', () => {
    table({}); time += 3 * HOUR; table(); expect(deals()[0].text).toMatch(/ended without an agreement/); const p = hub.open_().deals[0]; expect(JSON.stringify(p)).not.toMatch(/ref|p1|made/); expect(p.state).toBe('off');
    time += HOUR; table({ ref: 'p2' }); expect(deals()).toHaveLength(1); expect(deals()[0].text).toMatch(/offer/); time += HOUR; table({ ref: 'p2', agreed: true }); time += HOUR; table(); expect(deals()[0].text).toMatch(/not going ahead/); time += 9 * DAY; hub.tick(); expect(hub.open_().deals).toEqual([]); expect(deals(), 'it stays in the feed').toHaveLength(1);
  });
  it('a proposal that was taken back at once, or put up again, is no news of its own', () => {
    table({}); time += 20 * 60_000; table(); expect(deals()).toEqual([]); table({}); const { id } = deals()[0]; time += 2 * HOUR; table({ ref: 'p2', role: 'reserve' }); expect(deals()).toHaveLength(1); expect(deals()[0].id).toBe(id); expect(deals()[0].text).toMatch(/reserve driver/); table({ ref: 'p2' }, { ref: 'p3', agreed: true }); expect(deals()).toHaveLength(1); expect(deals()[0].text).toMatch(CLOSE);
    const was = hub.grid; hub.grid = { ...was, pending: undefined }; hub.tick(); expect(deals()[0].text, 'kept by an older version').toMatch(CLOSE);
  });
  it('two teams after one driver, a loan, and a drive for one night', () => {
    const two = [{}, { team: 'Green', league: 'L2' as const, ref: 'p2' }]; table(...two); expect(deals()).toHaveLength(2); expect(deals().map((d) => (d.body as any).d.also)).toEqual(expect.arrayContaining([['Green'], ['Red']]));
    start(); table({ role: 'loan', from: 'Blue' }); expect(deals()[0].text).toMatch(/on loan from Blue/); time += 2 * HOUR; hub.grid = { ...hub.grid, racers: hub.grid.racers.map((r) => (r.key === 'cas' ? { ...r, deals: [{ team: 'Red' }] } : r)) }; table(); expect(deals()[0].text).toMatch(/has joined Red on loan from Blue/);
    start(); table({ role: 'one-off', tracks: ['Baku'], agreed: true }); expect(deals()[0].text).toMatch(/has agreed to race for Red at Baku/);
  });
  it('the contracts say what is on the table, and nobody drives for a team because of it', () => {
    const c = (x: object) => ({ id: 'q', driver: 'Zoe Hart', team: 'KV Group', league: 'L1', role: 'main', signed: '2027-01-08', until: 5, clause: null, status: 'active', ...x }) as any;
    const g = gridFrom({ season: 5, today: '2027-01-11', races: [{ round: 7, date: '2027-01-16', track: 'Spa' }], lock: () => 0, teams: [{ name: 'KV Group', league: 'L1' }], show: (t) => t, bosses: null, aliases: {}, signups: [], sheet: null, final: () => false, agreed: new Set(['b']), contracts: [c({}), c({ id: 'r', status: 'rumoured', proposal: 'a', fromSeason: 6, until: 6 }), c({ id: 's', driver: 'Max Lund', status: 'rumoured', proposal: 'b', role: 'one-off', until: undefined, rounds: [7] }), c({ id: 't', driver: 'Old Rumour', status: 'rumoured' })] });
    expect(g.pending).toEqual([{ key: 'zoe-hart', team: 'KV Group', league: 'L1', role: 'main', ref: 'a', next: true, stays: true }, { key: 'max-lund', team: 'KV Group', league: 'L1', role: 'one-off', ref: 'b', tracks: ['Spa'], agreed: true }]); expect(g.racers.find((r) => r.key === 'max-lund')).toMatchObject({ seats: [], deals: [] }); expect(g.moves).toHaveLength(1);
  });
  it('never a private reason, a team that withdrew, a reserve who left, or whose idea it was', () => {
    const gone = (key: string) => { hub.grid = { ...hub.grid, racers: hub.grid.racers.map((r) => (r.key === key ? { ...r, seats: [] } : r)) }; }; gone('ann'); gone('bob');
    move({ hush: true }); move({ team: 'Hawk' }); move({ key: 'bob', main: undefined }); move({ date: '2026-12-01' }); expect(ids()).toEqual([]); move({ by: 'team' }); expect(ids()).toEqual(['out:ann:Red']); expect(JSON.stringify(hub.open_().past.moves)).not.toMatch(/by|hush|main/); expect(posts()[0].text).toMatch(/separate ways|no longer with/);
  });
  it('a new deal, next season, and a reserve who gets the race seat', () => {
    move({ key: 'eve', kind: 'in', next: true }); move({ key: 'bob', kind: 'stays', next: true }); move({ key: 'cas', kind: 'in', team: 'Blue', again: true }); expect(ids()).toEqual(['in:eve:Red', 'stays:bob:Red', 'stays:cas:Blue']); const t = Object.fromEntries(posts().map((p) => [p.key, p.text])); expect(t.eve).toMatch(/next season/); expect(t.cas).toMatch(/new deal|stays|carry on/);
    const c = (x: object) => ({ id: 'q', driver: 'Zoe Hart', team: 'KV Group', league: 'L1', role: 'main', signed: '2027-01-08', until: 5, clause: null, status: 'active', ...x }) as any;
    const g = gridFrom({ season: 5, today: '2027-01-11', races: [], lock: () => 0, teams: [{ name: 'KV Group', league: 'L1' }], show: (t) => t, bosses: null, contracts: [c({ role: 'reserve', signed: '2026-12-01', status: 'ended', ended: '2027-01-08', id: 'r' }), c({})], aliases: {}, signups: [], sheet: null, final: () => false }); expect(g.moves!.filter((m) => m.kind === 'in')).toMatchObject([{ again: true, main: true }]);
  });
  it('a new boss, the day after, by name and never by account', () => {
    hub.tick(); hub.grid = { ...hub.grid, teams: hub.grid.teams.map((t) => (t.name === 'Blue' ? { ...t, bosses: ['id-eve'] } : t)) }; time += DAY; hub.tick(); expect(hub.open_().past.chiefs).toEqual([]); time += DAY; hub.tick(); expect(hub.open_().past.chiefs).toMatchObject([{ team: 'Blue', name: 'Eve', key: 'eve', old: 'Dee' }]); expect(posts().find((p) => p.body.is === 'chief')!.text).toMatch(/Eve/); expect(JSON.stringify(hub.open_())).not.toMatch(/id-/); time += 200 * DAY; hub.tick(); expect(hub.open_().past.chiefs).toHaveLength(1);
  });
});

describe('the archive', () => {
  it('nothing falls out of it: old posts come a page at a time, each of them once', () => {
    const l = hub as any; for (let i = 0; i < 400; i++) l.save('quote', { id: `o${i}`, key: i % 2 ? 'ann' : 'cas', league: 'L1', round: 1, track: 'Imola', q: 'How was it?', text: `Answer ${i}`, tone: 0, at: NOW - (i + 1) * HOUR });
    move({ key: 'eve', date: new Date(NOW - 10 * DAY).toISOString().slice(0, 10) }); let p: Parameters<typeof feed>[0] = hub.open_(); expect(p.quotes).toHaveLength(150); expect(p.since).toBeGreaterThan(0); let pages = 1;
    while (p.since) { p = withOlder(p, hub.older(p.since)); pages++; } expect(pages).toBe(3); expect(new Set(p.quotes.map((q) => q.id)).size).toBe(400); const f = feed(p); expect(new Set(f.map((x) => x.id)).size).toBe(f.length); expect(f.filter((x) => x.body.is === 'quote')).toHaveLength(400); expect(f.filter((x) => x.body.is === 'move')).toHaveLength(1);
    const all = f.map((x) => x.last); expect(all).toEqual([...all].sort((a, b) => b - a));
  });
  it('a quote that was taken down is not in there either', () => { const l = hub as any; for (let i = 0; i < 160; i++) l.save('quote', { id: `o${i}`, key: 'ann', league: 'L1', round: 1, track: 'Imola', q: 'How was it?', text: `Answer ${i}`, tone: 0, at: NOW - (i + 1) * HOUR, ...(i === 155 ? { down: true } : {}) }); expect(JSON.stringify(hub.older(hub.open_().since))).not.toContain('Answer 155'); });
});

describe('taking words down', () => {
  const everywhere = () => [...papers.values()].filter((p) => { const x = JSON.parse(p.body); return !(p.kind === 'quote' && x.down) && !(p.kind === 'ask' && x.done >= x.list.length); }).map((p) => p.body).join('\n');
  it('a quote is gone from every question, answer, bar and message, and everybody who loses something is told', () => {
    const words = 'We have to do a lot better than this.', b = says('team:Red', 'style', words); // both drivers are asked about it
    for (const k of ['ann', 'bob']) { const x = hub.view(as(k)).driver!.press.find((p) => p.q.text.includes(words))!; expect(x).toBeTruthy(); if (k === 'ann') doIt(as(k), { do: 'answer', id: x.id, pick: 3 }); } expect(everywhere()).toContain(words);
    doIt(admin(), { do: 'takeDown', id: b }); expect(everywhere()).not.toContain(words); expect(posts()).toEqual([]); expect(hub.view(as('bob')).driver!.press.some((p) => p.back)).toBe(false); expect(hub.view(as('ann')).news.map((n) => n.text)).toContain('An administrator took down what the boss of Red said, so your answer to it is gone too.'); expect(hub.view(boss()).news.some((n) => n.text === 'An administrator took down what you said after Imola.')).toBe(true);
  });
  it('an answer alone goes, and the quote above it stays', () => {
    const id = says('bob', 'mate-behind', 'Ann was quicker than me today.', { rival: 'ann' }); const a = hub.view(as('ann')).driver!.press.find((p) => p.reply)!; doIt(as('ann'), { do: 'answer', id: a.id, pick: 0, text: 'He should try the other pedal.' }); expect(post(`q-${id}`).replies).toHaveLength(1);
    doIt(admin(), { do: 'takeDown', id, part: 'reply' }); expect(everywhere()).not.toContain('other pedal'); expect(post(`q-${id}`).replies).toEqual([]); expect(post(`q-${id}`).body).toMatchObject({ q: { text: 'Ann was quicker than me today.' } });
    const b = says('team:Red', 'keep', 'Ann can do more than this.', { rival: 'ann' }), c = hub.view(as('ann')).driver!.press[0]; doIt(as('ann'), { do: 'answer', id: c.id, pick: 0 }); doIt(admin(), { do: 'takeDown', id: b, part: 'reply' }); expect(hub.view(as('ann')).news[0].text).toBe('An administrator took down your answer to the boss of Red.');
  });
  it('and so does what was built on it: a driver, his boss about that, and the driver again', () => {
    const words = 'I expected more from this team.', a = says('ann', 'back-soft', words, { track: '' }), b = says('team:Red', 'cold', 'We will talk about it inside.', { rival: 'ann', q: `Ann said: "${words}" Is there a problem at Red?` }); const c = hub.view(as('ann')).driver!.press.find((p) => p.q.text.includes('We will talk'))!; doIt(as('ann'), { do: 'answer', id: c.id, pick: 0, text: 'Good, then we talk.' }); const other = says('cas', 'points', 'Nice evening.');
    doIt(admin(), { do: 'takeDown', id: a }); const left = everywhere(); for (const w of [words, 'We will talk about it', 'then we talk']) expect(left).not.toContain(w); expect(posts().map((p) => p.id)).toEqual([`q-${other}`]); expect(hub.act(admin(), { do: 'takeDown', id: b }).ok).toBe(false); expect(hub.view(as('ann')).news.some((n) => n.text === 'An administrator took down what you said to the press.')).toBe(true);
  });
  it('a question that was not answered yet disappears without the ones next to it, and short words take nothing else with them', () => {
    const id = says('ann', 'after', 'Something I would like back.'); (hub as any).save('ask', { id: 'two', key: 'team:Red', boss: 'Red', league: 'L1', round: 3, track: 'Imola', until: time + DAY, done: 0, list: [{ id: 'cold', text: 'Ann said: "Something I would like back." And?', answers: [] }, { id: 'style', text: 'How are you?', answers: [] }] }); doIt(admin(), { do: 'takeDown', id }); expect(hub.view(boss()).teams[0].press.map((p) => p.q.text)).toEqual(['How are you?']);
    const s = says('ann', 'after', 'Yes.'), o = says('cas', 'after', 'Fine.', { q: 'Somebody said: "Yes." And you?' }); doIt(admin(), { do: 'takeDown', id: s }); expect(posts().map((p) => p.id)).toEqual([`q-${o}`]);
  });
});

it('nothing private changes the feed or the public data', () => {
  says('ann', 'after', 'Good evening.'); const was = JSON.stringify(posts()), pub = JSON.stringify(hub.open_());
  doIt(as('cas'), { do: 'open', level: 'bosses', when: 'next' }); doIt(boss(), { do: 'approach', team: 'Red', key: 'cas', when: 'next' }); doIt(as('cas'), { do: 'answerTalk', id: hub.view(as('cas')).driver!.talks[0].id, yes: true }); doIt(as('bob'), { do: 'askTrial', team: 'Blue' }); doIt(as('eve'), { do: 'open', level: 'bosses', when: 'now' });
  expect(JSON.stringify(posts())).toBe(was); expect(JSON.stringify(hub.open_())).toBe(pub); expect(pub).not.toMatch(/id-/);
});
