// What a personality brings: the press before a race, a prediction that gets checked, and a personal sponsor who can be lost again.
import { beforeEach, describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import hubJson from '../src/data/hub.json';
import { Hub, type Person, type Settings } from '../src/lib/hub/engine';
import { away, brand, BRANDS, brings, callers, goal, judge, targetFor, type Side } from '../src/lib/hub/fame';
import { feed } from '../src/lib/hub/feed';
import type { Grid, Racer, RoundFacts } from '../src/lib/hub/grid';

const DAY = 86_400_000, NOW = Date.parse('2027-01-20T12:00:00Z'), TRACKS = ['', 'Spa', 'Monza', 'Imola', 'Baku', 'Suzuka', 'Miami'];
let time = NOW, n = 0, papers: Map<string, { kind: string; id: string; body: string }>, hub: Hub, g: Grid;
const man = (key: string, team: string): Racer => ({ key, name: key[0].toUpperCase() + key.slice(1), id: `id-${key}`, seats: [{ team, league: 'L1', role: 'main' }], deals: [] });
const KEYS = ['ann', 'bob', 'cas', 'dee', 'eve', 'fay'], TEAM: Record<string, string> = { ann: 'Red', bob: 'Blue', cas: 'Red', dee: 'Blue', eve: 'Green', fay: 'Green' };
const race = (round: number, order: string[], out: string[] = []): RoundFacts => ({ league: 'L1', round, track: TRACKS[round], final: true, races: [{ place: Object.fromEntries([...order.map((k, i) => [k, i + 1]), ...out.map((k) => [k, 'DNF'])]), team: TEAM }] } as RoundFacts);
const grid = (rounds: RoundFacts[]): Grid => ({ season: 5, racers: KEYS.map((k) => man(k, TEAM[k])), teams: ['Red', 'Blue', 'Green'].map((name) => ({ name, league: 'L1' as const, bosses: [`id-${name}`] })), races: [1, 2, 3, 4, 5, 6].map((round) => { const at = NOW + (round - 3) * 7 * DAY + 3 * DAY; return { round, track: TRACKS[round], date: new Date(at).toISOString().slice(0, 10), lock: { L1: at, L2: at } }; }) as Grid['races'], rounds, table: { L1: KEYS.map((key, i) => ({ key, points: 60 - i * 8 })), L2: [] } as unknown as Grid['table'], moves: [], makers: { L1: ['Red', 'Blue', 'Green'], L2: [] } });
const open = (rounds: RoundFacts[], more: object = {}) => { g = grid(rounds); hub = new Hub({ all: () => [...papers.values()], put: (kind, id, body) => { papers.set(kind + id, { kind, id, body }); }, drop: (kind, id) => { papers.delete(kind + id); } }, { now: () => time, id: () => `x${String(++n).padStart(4, '0')}` }, { ...hubJson, mode: 'open', perks: true, ...more } as unknown as Settings, g); hub.tick(); };
const me = (key: string): Person => ({ id: `id-${key}`, name: key, admin: false, key, teams: [] });
/** What somebody has said before, only for the bar. */
const said = (key: string, tone: number, times = 8) => { for (let i = 0; i < times; i++) { const id = `s${key}${i}`; papers.set(`said${id}`, { kind: 'said', id, body: JSON.stringify({ id, key, tone, at: NOW - (30 - i) * DAY }) }); } };
const view = (key: string) => hub.view(me(key)).driver!, bid = (key: string) => view(key).fame?.bid, act = (key: string, a: object) => hub.act(me(key), a as any), two = [race(1, KEYS), race(2, KEYS)];
const asks = (key: string, what: string) => view(key).press.find((p) => p.q.id.startsWith(what));
beforeEach(() => { time = NOW; n = 0; papers = new Map(); });

describe('the brands', () => {
  it('ten on each side, every one with a logo and a name of its own, and enough small ones to start with', () => {
    for (const s of ['show', 'sport'] as Side[]) { const l = BRANDS.filter((b) => b.side === s); expect(l).toHaveLength(10); for (const t of [1, 2, 3]) expect(l.filter((b) => b.tier === t).length).toBeGreaterThanOrEqual(3); }
    expect(new Set(BRANDS.map((b) => b.name)).size).toBe(20); for (const b of BRANDS) expect(existsSync(`public/sponsors/${b.id}.svg`), b.id).toBe(true);
  });
  it('never offers somebody the brand with his own name', () => {
    for (const b of BRANDS.filter((b) => b.of)) for (let i = 0; i < 20; i++) expect(callers(b.of!, b.side, b.tier, [], `${i}`, 4).map((x) => x.id)).not.toContain(b.id);
    expect(callers('ann', 'show', 1, ['badu'], 'x', 9).map((x) => x.id)).not.toContain('badu');
  });
});
describe('the rules', () => {
  it('says what an answer unlocks, and what it costs', () => {
    expect(brings(0, 2)).toBe('Unlocks the one-on-one'); expect(brings(0, -2)).toBe('Unlocks the verdict'); expect(brings(40, 2)).toBe('Unlocks a sponsor'); expect(brings(60, 2)).toBe(''); expect(brings(45, -2, 'show')).toBe('Costs you your sponsor'); expect(brings(90, -1, 'show')).toBe('');
    expect(away(0, 'show', 45)).toBe(3); expect(away(50, 'show', 45)).toBe(0);
  });
  it('asks for something that can be done, in plain words', () => {
    const x = { from: 3, left: 4, track: 'Imola', finishes: [4, 6, 9, 'DNF'] as any, rival: 'bob' };
    expect(goal(targetFor('show', 0, x), 'Bob')).toBe('finish ahead of Bob at Imola'); expect(goal(targetFor('show', 1, x))).toBe('finish in the top five at Imola'); expect(goal(targetFor('sport', 0, x))).toBe('finish the next three races'); expect(goal(targetFor('sport', 1, x))).toBe('finish in the top eight in two of the next three races');
    expect(goal(targetFor('sport', 1, x), '', true)).toBe('finish in the top eight in two of three races'); expect(goal(targetFor('sport', 0, { ...x, left: 1 }))).toBe('finish the race at Imola'); expect(goal(targetFor('show', 1, { ...x, finishes: [1, 2] as any }))).toBe('win at Imola'); expect(targetFor('sport', 1, { ...x, finishes: [22] as any }).n).toBe(15);
  });
  it('a race he missed never counts, and a showman is not judged on one he did not finish', () => {
    const t = { kind: 'beat' as const, rival: 'bob', count: 1, need: 1, from: 3 };
    expect(judge(t, 'ann', 'show', [race(3, ['bob'], ['ann'])]).is).toBeUndefined(); expect(judge(t, 'ann', 'show', [race(3, ['ann'])]).is).toBeUndefined(); expect(judge(t, 'ann', 'show', [race(3, ['bob', 'ann'])]).is).toBe('miss'); expect(judge(t, 'ann', 'show', [race(3, ['ann', 'bob'])]).is).toBe('hit');
    expect(judge({ kind: 'finish', count: 3, need: 3, from: 3 }, 'ann', 'sport', [race(3, ['bob'], ['ann'])]).is).toBe('miss');
  });
});
describe('a season of it', () => {
  it('nothing at all happens while it is switched off', () => {
    said('ann', 2); said('bob', -2); open(two, { perks: false }); expect(view('ann').fame).toBeUndefined(); expect(asks('ann', 'solo')).toBeUndefined(); expect(hub.open_().sponsors).toEqual({}); expect((hubJson as any).perks).toBe(false);
  });
  it('the loud ones hear from the loud brands and the calm ones from the others, and the middle hears nothing', () => {
    said('ann', 2); said('bob', -2); said('cas', 1, 1); open(two);
    expect(bid('ann')!.options.map((o) => brand(o.brand)!.side)).toEqual(['show', 'show']); expect(bid('bob')!.options.map((o) => brand(o.brand)!.side)).toEqual(['sport', 'sport']); expect(bid('cas')).toBeNull();
    const b = bid('ann')!; expect(act('bob', { do: 'sponsor', id: b.id, brand: b.options[0].brand }).ok).toBe(false); expect(act('ann', { do: 'sponsor', id: b.id, brand: 'dunk' }).ok).toBe(false); expect(act('ann', { do: 'sponsor', id: b.id, brand: b.options[0].brand }).ok).toBe(true);
    expect(hub.open_().sponsors.ann.brand).toBe(b.options[0].brand); expect(feed(hub.open_()).some((p) => p.body.is === 'sponsor' && p.key === 'ann')).toBe(true);
  });
  const signed = (key: string, tone: number, which = 0) => { said(key, tone); open(two); const b = bid(key)!; act(key, { do: 'sponsor', id: b.id, brand: b.options[which].brand }); return b.options[which].brand; };
  it('a showman who misses is dropped in public, and one who delivers hears from somebody bigger', () => {
    signed('ann', 2); time += 4 * DAY; open([...two, race(3, ['bob', 'ann', 'cas'])]); expect(view('ann').fame!.sponsor).toBeNull(); expect(feed(hub.open_()).some((p) => p.body.is === 'sponsor' && p.body.s.what === 'missed')).toBe(true); expect(bid('ann')).toBeNull(); // not the same evening
    papers = new Map(); time = NOW; const had = signed('ann', 2); time += 4 * DAY; open([...two, race(3, ['ann', 'bob', 'cas'])]); const b = bid('ann')!; expect(b.up).toBe(true); expect(brand(b.options[0].brand)!.tier).toBe(2);
    act('ann', { do: 'sponsor', id: b.id, brand: b.options[0].brand }); const s = feed(hub.open_()).find((p) => p.body.is === 'sponsor' && p.body.s.what === 'bigger')!; expect(s.text).toContain(brand(had)!.name); expect(Object.keys(hub.open_().sponsors)).toEqual(['ann']);
  });
  it('a sportsman gets a second chance', () => {
    signed('bob', -2); time += 4 * DAY; open([...two, race(3, ['ann', 'cas'], ['bob'])]); expect(view('bob').fame!.sponsor!.strikes).toBe(1); expect(feed(hub.open_()).some((p) => p.body.is === 'sponsor' && p.body.s.what === 'missed')).toBe(false);
  });
  it('they get nervous first, and leave when somebody drifts to the middle', () => {
    signed('ann', 2); const more = (k: number) => papers.set(`saidz${k}`, { kind: 'said', id: `z${k}`, body: JSON.stringify({ id: `z${k}`, key: 'ann', tone: -1, at: time + k }) });
    more(1); more(2); open(two); expect(view('ann').fame!.sponsor!.nervous).toBe(true); more(3); open(two); expect(view('ann').fame!.sponsor).toBeNull(); expect(feed(hub.open_()).some((p) => p.body.is === 'sponsor' && p.body.s.what === 'quiet')).toBe(true);
  });
  it('one one-on-one per league before a race. What is predicted there gets checked, and the calm one gives a verdict on it', () => {
    said('ann', 2); said('cas', 2, 4); said('eve', -2); open(two); const q = asks('ann', 'solo')!; expect(q).toBeTruthy(); expect(asks('cas', 'solo')).toBeUndefined(); expect(q.q.rival).toBe('bob'); expect(asks('eve', 'verdict')).toBeUndefined();
    act('ann', { do: 'answer', id: q.id, pick: 3 }); hub.tick(); expect(view('bob').press.some((p) => p.reply)).toBe(true); const v = asks('eve', 'verdict')!; expect(v.q.text).toContain('Ann says they will finish ahead of Bob at Imola'); act('eve', { do: 'answer', id: v.id, pick: 2 });
    const posts = feed(hub.open_()); expect(posts.find((p) => p.body.is === 'quote' && p.body.q.kind === 'solo')!.outlet).toBe('wheelnut'); expect(posts.find((p) => p.body.is === 'quote' && p.body.q.kind === 'verdict')!.outlet).toBe('ccb');
    time += 4 * DAY; open([...two, race(3, ['bob', 'ann'])]); const k = feed(hub.open_()).find((p) => p.body.is === 'claim')!; expect(k.text).toContain('but Bob came out in front'); expect(k.body.is === 'claim' && k.body.q.kept).toBe(false);
  });
  it('nobody is held to a prediction when somebody did not start or finish', () => {
    for (const r of [race(3, ['bob'], ['ann']), race(3, ['ann'])]) { papers = new Map(); time = NOW; said('ann', 2); open(two); act('ann', { do: 'answer', id: asks('ann', 'solo')!.id, pick: 3 }); time += 4 * DAY; open([...two, r]); expect(feed(hub.open_()).some((p) => p.body.is === 'claim')).toBe(false); }
  });
});
