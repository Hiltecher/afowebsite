// What only a showman and only a sportsman can do, and how a belt challenge comes about.
import { beforeEach, describe, expect, it } from 'vitest';
import hubJson from '../src/data/hub.json';
import { Hub, type Person, type Settings } from '../src/lib/hub/engine';
import { sideOf } from '../src/lib/hub/fame';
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
const view = (key: string) => hub.view(me(key)).driver!, act = (key: string, a: object) => hub.act(me(key), a as any), two = [race(1, KEYS), race(2, KEYS)];
const asks = (key: string, what: string) => view(key).press.find((p) => p.q.id.startsWith(what)), call = (from: string, to: string) => act(from, { do: 'call', league: 'L1', key: to, line: 3 }), asked = (key: string) => view(key).calls.find((c) => c.state === 'asked' && c.b.key === key), on = () => hub.open_().calls.filter((c) => c.state === 'on');
const belt = (holder: string, last?: 'call' | 'shot') => papers.set('beltL1', { kind: 'belt', id: 'L1', body: JSON.stringify({ id: 'L1', holder, since: 1, defences: 0, ducks: 0, past: [], ...(last ? { last } : {}) }) }), kinds = () => feed(hub.open_()).map((p) => p.body.is);
const jump = (key: string, id: string, own?: string) => { const l = view(key).fame!.jumps[id] ?? []; return act(key, { do: 'jump', id, pick: 0, line: l[0]?.text, ...(own ? { text: own } : {}) }); };
beforeEach(() => { time = NOW; n = 0; papers = new Map(); });

describe('which side somebody is on', () => {
  it('goes by the bar, and only once people know him', () => { expect(sideOf({ v: 15, shown: true })).toBe('show'); expect(sideOf({ v: -15, shown: true })).toBe('sport'); expect(sideOf({ v: 14, shown: true })).toBeUndefined(); expect(sideOf({ v: 90, shown: false })).toBeUndefined(); });
  it('means nothing while it is switched off', () => {
    said('ann', -2); said('bob', 2); belt('cas', 'call'); open(two, { perks: false }); expect(view('ann').fame).toBeUndefined(); expect(call('ann', 'bob').ok).toBe(true); expect(act('bob', { do: 'open', level: 'bosses', when: 'next' }).ok).toBe(true); expect(on()).toEqual([]); expect(asks('ann', 'day')).toBeUndefined(); expect(hub.loud()).toBeNull(); expect((hubJson as any).perks).toBe(false);
    act('bob', { do: 'answerCall', id: asked('bob')!.id, yes: false }); expect(kinds()).not.toContain('duck');
  });
});
describe('a showman', () => {
  it('calls people out, and nobody else can', () => { said('ann', 2); said('bob', -2); open(two); expect(call('bob', 'cas').ok).toBe(false); expect(call('dee', 'cas').ok).toBe(false); expect(call('ann', 'bob').ok).toBe(true); expect(act('bob', { do: 'answerCall', id: asked('bob')!.id, yes: true, line: 0 }).ok).toBe(true); });
  it('makes news by walking away, and a sportsman does not', () => {
    said('ann', 2); said('bob', -2); said('cas', 2); open(two); call('ann', 'bob'); act('bob', { do: 'answerCall', id: asked('bob')!.id, yes: false }); expect(kinds()).not.toContain('duck');
    call('ann', 'cas'); const v = view('cas').mood.v; act('cas', { do: 'answerCall', id: asked('cas')!.id, yes: false }); expect(kinds()).toContain('duck'); expect(view('cas').mood.v).toBeLessThan(v); expect(feed(hub.open_()).find((p) => p.body.is === 'duck')!.text).toContain('Cas');
  });
  it('is news as well when he never answers', () => { said('ann', 2); said('cas', 2); open(two); call('ann', 'cas'); time += 4 * DAY; open(two); expect(feed(hub.open_()).find((p) => p.body.is === 'duck')!.text).toMatch(/never answered/); });
  it('joins in on what others say, three times a week, once under each', () => {
    said('ann', 2); open([race(1, KEYS), race(2, KEYS)]); const say = (k: string) => { papers.set(`quoteq${k}`, { kind: 'quote', id: `q${k}`, body: JSON.stringify({ id: `q${k}`, key: k, league: 'L1', round: 2, track: 'Monza', q: 'How was it?', text: `Fine, says ${k}, and we go again.`, tone: 1, at: NOW }) }); }; for (const k of ['ann', 'bob', 'cas', 'dee', 'eve']) say(k); open(two);
    expect(jump('cas', 'qbob').ok).toBe(false); expect(jump('ann', 'qann').ok).toBe(false); expect(jump('ann', 'qbob').ok).toBe(true); expect(jump('ann', 'qbob').ok).toBe(false); expect(jump('ann', 'qcas', 'you fucking idiot').ok).toBe(false);
    const r = asks('bob', 'reply')!; expect(r.q.text).toContain('Ann jumped in on what you said'); expect(r.q.answers.filter((a) => a.tone > 0)).toHaveLength(3); act('bob', { do: 'answer', id: r.id, pick: 4 });
    const p = feed(hub.open_()).find((p) => p.id === 'q-qbob')!; expect(p.replies.map((x) => [x.key, !!x.jumped, x.to])).toEqual([['ann', true, undefined], ['bob', false, 'Ann']]); expect(feed(hub.open_()).filter((x) => x.key === 'ann' && x.body.is === 'quote')).toHaveLength(1);
    jump('ann', 'qcas'); jump('ann', 'qdee'); expect(jump('ann', 'qeve').ok).toBe(false); expect(view('ann').fame!.jumps).toEqual({});
    hub.act({ ...me('fay'), admin: true }, { do: 'takeDown', id: 'qbob' } as any); expect(JSON.stringify(hub.open_().quotes)).not.toContain('says bob'); expect(feed(hub.open_()).some((x) => x.replies.some((y) => y.to === 'Ann'))).toBe(false);
  });
  it('only joins in on people he races, on something new, and never where he was named himself', () => {
    said('ann', 2); const put = (id: string, key: string, more: object = {}) => papers.set(`quote${id}`, { kind: 'quote', id, body: JSON.stringify({ id, key, league: 'L1', round: 2, track: 'Monza', q: 'How was it?', text: 'It was fine, and we go again.', tone: 1, at: NOW, on: 'win', ...more }) });
    put('ok', 'bob'); put('old', 'bob', { at: NOW - 20 * DAY }); put('other', 'bob', { league: 'L2' }); put('named', 'bob', { about: 'ann' }); put('out', 'bob', { on: 'dnf' }); put('mine', 'team:Red', { boss: true, team: 'Red', on: 'win' }); put('theirs', 'team:Blue', { boss: true, team: 'Blue', on: 'win' }); open(two);
    expect(Object.keys(view('ann').fame!.jumps).filter((k) => /^[a-z]+$/.test(k)).sort()).toEqual(['ok', 'theirs']); expect(view('ann').fame!.jumps.ok.map((x) => x.text).join()).toMatch(/I finished ahead of them at Monza|I was in front of them at Monza|in my mirrors at Monza/);
    expect(act('ann', { do: 'jump', id: 'ok', pick: 0, line: 'Something else' }).ok).toBe(false); expect(act('ann', { do: 'jump', id: 'named', pick: 0, line: '' }).ok).toBe(false);
  });
  it('gets the one-on-one, and what he predicts there is checked', () => {
    said('ann', 2, 9); said('cas', 2, 4); said('eve', -2); open(two); const q = asks('ann', 'solo')!; expect(q.q.rival).toBe('bob'); expect(asks('cas', 'solo')).toBeUndefined(); act('ann', { do: 'answer', id: q.id, pick: 3 }); hub.tick(); const v = asks('eve', 'verdict')!; expect(v.q.text).toContain('Ann says they will finish ahead of Bob at Imola'); act('eve', { do: 'answer', id: v.id, pick: 2 });
    time += 4 * DAY; open([...two, race(3, ['bob', 'ann'])]); const k = feed(hub.open_()).find((p) => p.body.is === 'claim')!; expect(k.text).toContain('but Bob came out in front');
  });
  it('nobody is held to a prediction when somebody did not start or finish', () => { for (const r of [race(3, ['bob'], ['ann']), race(3, ['ann'])]) { papers = new Map(); time = NOW; said('ann', 2); open(two); act('ann', { do: 'answer', id: asks('ann', 'solo')!.id, pick: 3 }); time += 4 * DAY; open([...two, r]); expect(kinds()).not.toContain('claim'); } });
  it('is the only driver the market lets in', () => { said('ann', 2); said('bob', -2); open(two); expect(hub.loud()).toEqual(['id-ann']); });
});
describe('a sportsman', () => {
  it('looks for a seat in private, and nobody else can', () => { said('ann', 2); said('bob', -2); open(two); for (const k of ['ann', 'cas']) { expect(act(k, { do: 'open', level: 'bosses', when: 'next' }).ok).toBe(false); expect(act(k, { do: 'open', level: 'everyone', when: 'next' }).ok).toBe(true); } expect(act('bob', { do: 'open', level: 'bosses', when: 'next' }).ok).toBe(true); expect(JSON.stringify(hub.open_().open)).not.toContain('bob'); });
  it('lets it go by saying nothing', () => { said('ann', 2); open(two); act('ann', { do: 'answer', id: asks('ann', 'solo')!.id, pick: 3 }); const r = asks('bob', 'reply')!, v = view('bob').mood.v; act('bob', { do: 'skip', id: r.id }); expect(view('bob').mood.v).toBeLessThan(v); expect(asks('bob', 'reply')).toBeUndefined(); });
  it('names the driver of the day, and that driver gets the story', () => {
    said('eve', -2); time = NOW + 4 * DAY; open([...two, race(3, KEYS)]); const q = asks('eve', 'day')!; expect(q.q.answers.map((a) => a.who)).toContain('ann'); expect(asks('ann', 'day')).toBeUndefined(); act('eve', { do: 'answer', id: q.id, pick: q.q.answers.findIndex((a) => a.who === 'ann') });
    const p = feed(hub.open_()).find((p) => p.body.is === 'quote' && p.body.q.kind === 'day')!; expect(p.text).toContain('Ann is the driver of the day at Imola, chosen by Green driver Eve.'); expect(p.about).toBe('ann'); expect(asks('ann', 'reply')).toBeUndefined();
  });
  it('earns a belt challenge that nobody can turn down, and takes turns with the showmen', () => {
    said('ann', 2); said('cas', -2); said('eve', -2); belt('bob', 'call'); open(two); const c = on()[0]; expect([c.a.key, c.b.key, c.shot]).toEqual(['cas', 'bob', 'Monza']); expect(call('ann', 'bob').ok).toBe(false); expect(asked('bob')).toBeUndefined(); expect(feed(hub.open_()).find((p) => p.body.is === 'call')!.text).toMatch(/belt challenge|big fan|doesn't get to choose|on the move/);
    time += 4 * DAY; open([...two, race(3, ['cas', 'bob', 'ann', 'dee', 'eve'])]); expect(hub.belt('L1').holder).toBe('cas'); expect(hub.belt('L1').last).toBe('shot');
    time += 1 * DAY; open([...two, race(3, ['cas', 'bob', 'ann', 'dee', 'eve'])]); expect(on()).toEqual([]); expect(call('ann', 'cas').ok).toBe(true); // now it is the turn of the showmen
  });
  it('gets it as well when nobody has called the holder out two days before the race', () => { said('cas', -2); belt('bob', 'shot'); open(two); expect(on()).toEqual([]); time += 1.5 * DAY; open(two); expect(on()[0].a.key).toBe('cas'); });
  it('not while the holder still has a call-out to answer, or while the last round is not final', () => { said('ann', 2); said('cas', -2); belt('bob', 'shot'); open(two); call('ann', 'bob'); time += 1.5 * DAY; open(two); expect(on()).toEqual([]); papers = new Map(); time = NOW; said('cas', -2); belt('bob', 'call'); open([race(1, KEYS), { ...race(2, KEYS), final: false }]); expect(on()).toEqual([]); });
});
