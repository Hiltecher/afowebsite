// Team bosses and the press: what they are asked, what an answer binds them to, what their drivers make of it, and the bar that comes out of it.
import { beforeEach, describe, expect, it } from 'vitest';
import hubJson from '../src/data/hub.json';
import type { Grid, Racer, Transfer } from '../src/lib/hub/grid';
import { Hub, type Person, type Settings } from '../src/lib/hub/engine';
import { backQuestion, BACK, bossFair, BOSS_SITUATIONS, type BossStory } from '../src/lib/hub/owners';

const DAY = 86_400_000, NOW = Date.parse('2027-01-11T12:00:00Z');
let time = NOW, n = 0, papers: Map<string, { kind: string; id: string; body: string }>, hub: Hub;
const man = (key: string, team?: string, more: Partial<Racer> = {}): Racer => ({ key, name: key[0].toUpperCase() + key.slice(1), id: `d-${key}`, seats: team ? [{ team, league: 'L1', role: 'main' }] : [], deals: [], ...more });
const racers = () => [man('ann', 'Red'), man('bob', 'Red'), man('cas', 'Blue'), man('dee', 'Blue', { id: 'b-blue' }), man('eve')];
const race = (round: number, order: string[], outs: string[] = []) => ({ league: 'L1' as const, round, track: ['', 'Spa', 'Monza', 'Imola', 'Baku', 'Suzuka'][round], final: true, races: [{ place: Object.fromEntries([...order.map((k, i) => [k, i + 1]), ...outs.map((k) => [k, 'DNF' as const])]), team: { ann: 'Red', bob: 'Red', cas: 'Blue', dee: 'Blue' } }] });
const grid = (more: Partial<Grid> = {}): Grid => ({
  season: 5, racers: racers(), teams: [{ name: 'Red', league: 'L1', bosses: ['b-red', 'b-red2'] }, { name: 'Blue', league: 'L1', bosses: ['b-blue'] }, { name: 'Nobody', league: 'L1', bosses: [] }],
  races: [1, 2, 3, 4, 5].map((round) => { const at = Date.parse('2027-01-10T19:00:00Z') + (round - 3) * 14 * DAY; return { round, track: ['', 'Spa', 'Monza', 'Imola', 'Baku', 'Suzuka'][round], date: new Date(at).toISOString().slice(0, 10), lock: { L1: at, L2: at } }; }) as Grid['races'],
  rounds: [race(1, ['ann', 'cas', 'bob', 'dee']), race(2, ['cas', 'ann', 'dee', 'bob']), race(3, ['ann', 'cas', 'bob', 'dee'])], table: { L1: [], L2: [] }, moves: [], makers: { L1: ['Gold', 'Silver', 'Green', 'Blue', 'Red'], L2: [] }, ...more,
});
const start = (g = grid(), s: Partial<Settings> = {}) => { papers = new Map(); hub = new Hub({ all: () => [...papers.values()], put: (kind, id, body) => { papers.set(kind + id, { kind, id, body }); }, drop: (kind, id) => { papers.delete(kind + id); } }, { now: () => time, id: () => `x${++n}` }, { ...hubJson, perks: false, mode: 'open', ...s } as unknown as Settings, g); };
const boss = (team: string, id = `b-${team.toLowerCase()}`): Person => ({ ...hub.person({ id, name: 'x', admin: false }) }), as = (key: string) => hub.person({ id: hub.racer(key)!.id!, name: key, admin: false });
const doIt = (p: Person, x: any) => { const r = hub.act(p, x); expect(r).toMatchObject({ ok: true }); return r; };
const notes = () => hub.takeNotes(999), mine = (team = 'Red') => hub.view(boss(team)).teams.find((t) => t.name === team)!;
/** Puts one question in front of a boss, whatever the day has brought. */
const put = (id: string, story: Partial<BossStory>, team = 'Red') => { const q = bossFair({ team, track: 'Imola', next: 'Baku', left: 2, seats: 1, pos: 5, ...story }).find((x) => x.of.id === id)!.asks[0]; const a = { id: `p${++n}`, key: `team:${team}`, boss: team, league: 'L1', round: 3, track: 'Imola', until: time + 5 * DAY, list: [q], done: 0 }; (hub as any).save('ask', a); return a.id; };
const move = (m: Partial<Transfer>) => { hub.grid = { ...hub.grid, moves: [...(hub.grid.moves ?? []), { key: 'ann', team: 'Red', kind: 'out', date: new Date(time).toISOString().slice(0, 10), ...m }] }; };
const ann = { key: 'ann', name: 'Ann' };
beforeEach(() => { time = NOW; start(); });

describe('when a boss is asked', () => {
  it('a day after the round, once a week at most, and nobody who has no boss', () => {
    time = Date.parse('2027-01-10T23:00:00Z'); start(grid({ racers: racers().map((r) => (r.seats.length ? { ...r, next: r.seats[0].team } : r)) })); hub.tick(); // nothing open for next season, and the results are too fresh
    const first = [...papers.values()].filter((x) => x.kind === 'ask' && JSON.parse(x.body).boss); expect(first.every((x) => JSON.parse(x.body).list.every((q: any) => !/won|podium/.test(q.text)))).toBe(true);
    start(); time = NOW; hub.tick(); time += DAY; hub.tick(); expect(hub.view(boss('Red')).teams[0].press).toHaveLength(1);
    const p = mine().press[0]; doIt(boss('Red'), { do: 'skip', id: p.id }); if (p.of > 1) doIt(boss('Red'), { do: 'skip', id: p.id }); hub.tick(); expect(mine().press).toEqual([]); time += 2 * DAY; hub.tick(); expect(mine().press).toEqual([]);
    expect([...papers.values()].some((x) => x.body.includes('team:Nobody'))).toBe(false); time += 5 * DAY; hub.tick(); expect([...papers.values()].filter((x) => x.kind === 'mark' && x.id === 'boss:Red')).toHaveLength(1);
  });
  it('every boss of the team hears of it, the first to answer speaks for the team, and nobody else can', () => {
    hub.tick(); expect(notes().filter((x) => /The press want a word with the boss of Red/.test(x.text)).map((x) => x.user).sort()).toEqual(['b-red', 'b-red2']);
    const id = put('double', { double: true }); expect(hub.act(as('ann'), { do: 'answer', id, pick: 0 })).toMatchObject({ ok: false }); expect(hub.act(boss('Blue'), { do: 'answer', id, pick: 0 })).toMatchObject({ ok: false });
    doIt(boss('Red', 'b-red2'), { do: 'answer', id, pick: 0 }); expect(hub.act(boss('Red'), { do: 'answer', id, pick: 0 })).toMatchObject({ ok: false }); expect(hub.open_().quotes[0]).toMatchObject({ boss: true, team: 'Red', name: 'The Red boss' });
  });
  it('knows the story: signings, releases, rumours, and never asks a boss about himself', () => {
    move({ key: 'bob', by: 'team' }); move({ key: 'eve', kind: 'in' }); doIt(as('ann'), { do: 'rumour', team: 'Blue', when: 'next' }); const s = hub.bossStory('Red')!; expect(s).toMatchObject({ released: { key: 'bob' }, signed: { key: 'eve' }, linked: { key: 'ann', other: 'Blue' }, seats: 2, pos: 5, above: 'Blue', behind: { key: 'bob', other: 'Ann' } });
    hub.grid.rounds.push(); const b = hub.bossStory('Blue')!; expect(JSON.stringify(b)).not.toContain('"key":"dee"'); // Dee runs Blue and drives for it
  });
});

describe('what an answer does', () => {
  it('a promise about a seat, kept or broken in public', () => {
    const id = put('safe', { behind: { ...ann, other: 'Bob' } }); expect((doIt(boss('Red'), { do: 'answer', id, pick: 1 }) as any).say).toMatch(/promise/); expect(hub.open_().quotes[0]).toMatchObject({ safe: true, about: { key: 'ann' } }); expect(hub.open_().quotes[0].broken).toBeUndefined();
    time += 2 * DAY; move({ by: undefined }); hub.tick(); expect(hub.open_().quotes[0].broken).toBeUndefined(); // she left by herself
    move({ by: 'team' }); hub.tick(); expect(hub.open_().quotes.find((q) => q.safe)!.broken).toBe('2027-01-13'); expect(hub.view(as('ann')).driver!.press.some((p) => /Now you have been let go/.test(p.q.text))).toBe(true); const n1 = papers.size; hub.tick(); expect(papers.size).toBe(n1);
  });
  it('no promise in the hard answers', () => { doIt(boss('Red'), { do: 'answer', id: put('safe', { behind: { ...ann, other: 'Bob' } }), pick: 3 }); move({ by: 'team' }); hub.tick(); expect(hub.open_().quotes.some((q) => q.safe || q.broken)).toBe(false); });
  it('looking for a driver, until he says otherwise', () => { doIt(boss('Red'), { do: 'answer', id: put('looking', {}), pick: 2 }); expect(hub.open_().looking).toEqual(['Red']); time += 1000; doIt(boss('Red'), { do: 'answer', id: put('looking', {}), pick: 0 }); expect(hub.open_().looking).toEqual([]); });
  it('a target, checked when the season is over', () => {
    doIt(boss('Red'), { do: 'answer', id: put('target', {}), pick: 2 }); expect(hub.open_().targets).toEqual([{ team: 'Red', place: 3, met: null }]);
    hub.grid = { ...hub.grid, rounds: [1, 2, 3, 4, 5].map((r) => race(r, ['ann', 'bob', 'cas'])), makers: { L1: ['Gold', 'Red'], L2: [] } }; hub.tick(); expect(hub.open_().targets[0].met).toBe(true);
  });
  it('one interview shows what kind of boss it is, apart from the drivers, and to whoever is looking for a team', () => { expect(hub.view(as('ann')).grid.find((t) => t.name === 'Red')!.boss).toBeNull(); for (let i = 0; i < 2; i++) { expect(hub.open_().bosses).toEqual([]); doIt(boss('Red'), { do: 'answer', id: put('style', {}), pick: 3 }); time += 1000; } expect(hub.open_().bosses[0]).toMatchObject({ team: 'Red', says: 'Demanding' }); expect(hub.view(as('ann')).grid.find((t) => t.name === 'Red')!.boss).toMatchObject({ says: 'Demanding' }); for (let i = 0; i < 3; i++) { expect(hub.open_().bosses[0].says).toBe('Demanding'); doIt(boss('Red'), { do: 'answer', id: put('style', {}), pick: 3 }); time += 1000; } expect(hub.open_().bosses[0].says).toBe('Ruthless'); expect(hub.open_().moods).toEqual({}); });
});

describe('what his drivers make of it', () => {
  it('whoever is named may answer once, the others are asked about the team once a week, and it moves the bar', () => {
    doIt(boss('Red'), { do: 'answer', id: put('safe', { behind: { ...ann, other: 'Bob' } }), pick: 3 }); expect(mine().drivers.find((d) => d.key === 'ann')).toMatchObject({ v: -10, says: 'Steady' });
    const p = hub.view(as('ann')).driver!.press.find((x) => x.reply)!; expect(p.back).toBe(true); doIt(as('ann'), { do: 'answer', id: p.id, pick: 3 }); expect(mine().drivers.find((d) => d.key === 'ann')).toMatchObject({ v: -30, says: 'Strained' }); expect(mine().drivers.find((d) => d.key === 'ann')!.why[0].up).toBe(false); expect(hub.bossStory('Red')!.cold).toMatchObject({ key: 'ann' });
    notes(); doIt(boss('Red'), { do: 'answer', id: put('style', {}), pick: 0 }); expect(notes().map((x) => x.user).sort()).toEqual(['d-ann', 'd-bob']); doIt(boss('Red'), { do: 'answer', id: put('style', {}), pick: 0 }); expect(notes()).toEqual([]);
    const q = hub.view(as('bob')).driver!.press.find((x) => x.back)!; doIt(as('bob'), { do: 'answer', id: q.id, pick: 0 }); expect(mine().drivers.find((d) => d.key === 'bob')).toMatchObject({ v: 20 });
  });
  it('a private offer never shows on the bar, a public one does, and a deal for next season counts most', () => {
    const v = () => mine().drivers.find((d) => d.key === 'ann')!.v; doIt(as('ann'), { do: 'open', level: 'bosses', when: 'next' }); expect(v()).toBe(0); expect(JSON.stringify(mine())).not.toMatch(/open to offers/); doIt(as('ann'), { do: 'open', level: 'everyone', when: 'next' }); expect(v()).toBe(-10);
    hub.grid.racers[0].next = 'Red'; expect(v()).toBe(20); hub.grid.racers[0].next = 'Blue'; expect(v()).toBe(-40);
  });
  it('a boss who drives for his own team has no bar and is not asked what he thinks of himself', () => { expect(mine('Blue').drivers.map((d) => d.key)).toEqual(['cas']); notes(); doIt(boss('Blue'), { do: 'answer', id: put('style', {}, 'Blue'), pick: 0 }); expect(notes().map((x) => x.user)).toEqual(['d-cas']); expect(hub.open_().quotes[0].name).toBe('Dee'); });
  it('taking a quote down takes back what it did', () => { doIt(boss('Red'), { do: 'answer', id: put('looking', {}), pick: 2 }); const b = hub.view(as('bob')).driver!.press.find((x) => x.back)!; doIt(as('bob'), { do: 'answer', id: b.id, pick: 3 }); const [mineQ, his] = hub.open_().quotes, admin = { ...as('cas'), admin: true }; doIt(admin, { do: 'takeDown', id: mineQ.id }); expect(hub.act(admin, { do: 'takeDown', id: his.id }).ok).toBe(false); expect(hub.open_().quotes).toEqual([]); expect(hub.open_().looking).toEqual([]); expect(mine().drivers.every((d) => d.v === 0)).toBe(true); });
  it('nothing about bars or private talks reaches the public', () => { doIt(as('ann'), { do: 'open', level: 'bosses', when: 'next' }); expect(JSON.stringify(hub.open_())).not.toMatch(/Strained|Steady|open to offers/); });
});

it('a question about a result that turns out to be wrong is taken back, unless it was answered', () => {
  const g = grid(); start(g); hub.tick(); time += DAY; hub.tick(); for (const [k, x] of [...papers]) if (x.kind === 'ask' && JSON.parse(x.body).boss === 'Red') { papers.delete(k); (hub as any).drop('ask', x.id); }
  const id = put('double', { double: true }); g.rounds.at(-1)!.races[0].team.bob = 'Blue'; hub.tick(); expect(hub.act(boss('Red'), { do: 'answer', id, pick: 0 })).toMatchObject({ ok: false });
});

it('every question a boss or his drivers can get reads well', () => {
  const who = { key: 'x', name: 'Sam X' }, all: BossStory = { team: 'Red', track: 'Spa', next: 'Baku', left: 3, wait: 14, signed: who, ahead: who, leaving: { ...who, other: 'Blue' }, stays: who, released: who, gone: who, linked: { ...who, other: 'Blue' }, openTo: who, cold: { ...who, said: 'No.' }, warm: { ...who, said: 'Yes.' }, win: who, podium: who, double: true, out: true, dry: 4, behind: { ...who, other: 'Kim' }, seats: 2, unsigned: who, pos: 6, above: 'Blue', below: 'Green', took: { ...who, other: 'Kim' }, first: true, drives: true, exGood: { ...who, other: 'Blue', place: 'second' }, exBad: { ...who, other: 'Blue', result: "didn't finish" }, exHigh: { ...who, other: 'Blue', place: 'third' }, exLow: { ...who, other: 'Blue', place: 'eighteenth' } };
  const seen = new Set([all, { ...all, back: true }, { ...all, win: undefined }, { ...all, win: undefined, podium: undefined, double: false, out: false }].flatMap((s) => bossFair(s).map((x) => { for (const q of x.asks) { expect(q.answers).toHaveLength(4); for (const t of [q.text, ...q.answers.map((a) => a.text)]) { expect(t).not.toMatch(/[{}]|undefined| {2}|[—–]/); expect(t).toMatch(/[.?!"]$/); expect(t.length).toBeLessThan(200); } } return x.of.id; })));
  expect([...seen].sort()).toEqual(BOSS_SITUATIONS.map((x) => x.id).sort());
  for (const k of Object.keys(BACK) as (keyof typeof BACK)[]) BACK[k].lines.forEach((_, i) => { const q = backQuestion(k, 'Red', 'Hello.', i, { name: 'Kim', old: 'Blue' }); for (const t of [q.text, ...q.answers.map((a) => a.text)]) { expect(t).not.toMatch(/[{}]|undefined| {2}|[—–]/); expect(t).toMatch(/[.?!"]$/); } });
});

describe('changes at the top', () => {
  const swap = (bosses: string[]) => { hub.grid = { ...hub.grid, teams: hub.grid.teams.map((t) => (t.name === 'Red' ? { ...t, bosses } : t)) }; hub.tick(); };
  const ask = (key: string) => hub.view(as(key)).driver!.press.map((p) => p.q.text).join(' ');
  it('notices a new boss by itself, asks only him about it, and tells his drivers', () => {
    hub.tick(); notes(); time += 30 * DAY; swap(['b-red2', 'd-eve']); const s = hub.bossStory('Red')!; expect(s.took).toEqual({}); // nobody knows who b-red was
    expect(ask('ann')).toMatch(/Eve/); expect(ask('bob')).toMatch(/Eve/);
    const eve = boss('Red', 'd-eve'), p = hub.view(eve).teams[0].press.find((x) => /took over|this job|your team/.test(x.q.text))!; expect(p).toBeTruthy(); expect(hub.view(boss('Red', 'b-red2')).teams[0].press).toEqual([]); expect(hub.act(boss('Red', 'b-red2'), { do: 'answer', id: p.id, pick: 0 })).toMatchObject({ ok: false }); doIt(eve, { do: 'answer', id: p.id, pick: 0 }); expect(hub.open_().quotes[0].name).toBe('Eve');
  });
  it('the old boss may answer when he is talked about, and nobody is asked about words that were not about him', () => {
    const story = { took: { key: 'cas', other: 'Cas' } }, all = bossFair({ team: 'Red', track: 'Imola', left: 2, seats: 0, ...story }).find((x) => x.of.id === 'took')!.asks; for (const q of all) expect(!!q.rival).toBe(JSON.stringify(q).includes('Cas'));
    doIt(boss('Red'), { do: 'answer', id: put('took', story), pick: 3 }); expect(ask('cas')).toMatch(/following you|taking over from you/); expect(mine().drivers.every((d) => d.v === 0)).toBe(true);
  });
  it('a boss who never raced is known by being the only one on the list', () => { start(grid({ teams: [{ name: 'Red', league: 'L1', bosses: ['b-red'] }], reigns: [{ team: 'Red', name: 'Zed', since: '2026-12-20', after: 'Cas', back: true }] })); hub.tick(); expect(hub.bossStory('Red')).toMatchObject({ back: true, took: { key: 'cas' } }); expect(hub.view(boss('Red')).teams[0].press[0].q.text).toMatch(/back|away|this time/); });
  it('somebody added next to the old boss, or a list that is loaded for the first time, is not a change', () => { hub.tick(); swap(['b-red', 'b-red2', 'd-eve']); expect(hub.bossStory('Red')!.took).toBeUndefined(); expect(ask('ann')).not.toMatch(/Eve/); });
  it('names the one who went, who may look back on it himself; and knows when somebody returns', () => {
    start(grid({ teams: [{ name: 'Red', league: 'L1', bosses: ['d-eve'] }, { name: 'Blue', league: 'L1', bosses: ['b-blue'] }] })); hub.tick(); swap(['b-new']); expect(hub.bossStory('Red')!.took).toEqual({ key: 'eve', other: 'Eve' }); expect(ask('eve')).toMatch(/handed Red over|runs Red now/); time += 20 * DAY; swap(['d-eve']); expect(hub.bossStory('Red')).toMatchObject({ back: true });
  });
  it('what happened before it was watching comes from a list, and a short spell is asked about once', () => {
    start(grid({ teams: [{ name: 'Red', league: 'L1', bosses: ['d-ann'] }], reigns: [{ team: 'Red', key: 'cas', name: 'Cas', since: '2026-12-10', until: '2026-12-20' }, { team: 'Red', key: 'ann', name: 'Ann', since: '2027-01-08', after: 'Cas' }] })); hub.tick(); expect(ask('cas')).toMatch(/in charge of Red|ran Red|running Red/); expect(ask('bob')).toMatch(/Ann/); const n1 = papers.size; hub.tick(); expect(papers.size).toBe(n1); time += DAY; expect(hub.bossStory('Red')).toMatchObject({ took: { key: 'cas', other: 'Cas' }, drives: true, first: true });
  });
});

describe('drivers who move', () => {
  const now = (key: string) => hub.view(as(key)).driver!.press.map((p) => p.q.text).join(' ');
  it('an old driver who does well or badly is a story for his old boss, but not within one family', () => {
    const g = grid(); g.racers.find((r) => r.key === 'cas')!.was = ['Red']; g.rounds.at(-1)!.races[0].place = { cas: 2, ann: 5, bob: 9, dee: 'DNF' }; g.table.L1 = ['x', 'y', 'cas'].map((key) => ({ key, pts: 9 })); start(g); hub.tick(); time += DAY;
    expect(hub.bossStory('Red')).toMatchObject({ exGood: { key: 'cas', other: 'Blue', place: 'second' }, exHigh: { place: 'third' } }); g.rounds.at(-1)!.races[0].place.cas = 'DNF'; expect(hub.bossStory('Red')!.exBad).toMatchObject({ result: "didn't finish" }); expect(hub.bossStory('Red')!.exGood).toBeUndefined();
    g.teams[1].bosses.push('b-red'); expect(hub.bossStory('Red')!.exBad).toBeUndefined();
  });
  it('is asked about a move, a first contract, a new deal and being let go, once each, and never when the reason is private', () => {
    hub.grid.racers.find((r) => r.key === 'cas')!.was = ['Red']; hub.grid.racers.push(man('fin', 'Blue'), man('gus')); move({ key: 'cas', team: 'Blue', kind: 'in' }); move({ key: 'fin', team: 'Blue', kind: 'in' }); move({ key: 'ann', kind: 'stays' }); move({ key: 'gus', kind: 'out', by: 'team' }); move({ key: 'eve', kind: 'out', by: 'team', hush: true }); hub.tick();
    expect(now('cas')).toMatch(/Red/); expect(now('fin')).toMatch(/first contract|new here|first race/); expect(now('ann')).toMatch(/staying|next season/); expect(now('gus')).toMatch(/let you go|What is next/); expect(now('eve')).toBe(''); expect(JSON.stringify(hub.bossStory('Red'))).not.toContain('Eve'); const n1 = papers.size; hub.tick(); expect(papers.size).toBe(n1);
  });
  describe('a deal for next season', () => {
    const press = (team: string, id?: string) => hub.view(boss(team, id)).teams.find((t) => t.name === team)!.press.map((p) => p.q.text), about = (l: string[], who: string) => l.filter((t) => t.includes(who));
    it('is put to the driver, to the boss who signs, and to the boss who loses a driver', () => {
      hub.grid.racers.find((r) => r.key === 'ann')!.next = 'Blue'; move({ key: 'ann', team: 'Blue', kind: 'in', next: true }); hub.tick();
      expect(now('ann')).toMatch(/Blue/); expect(hub.bossStory('Red')!.leaving).toEqual({ key: 'ann', name: 'Ann', other: 'Blue' }); expect(about(press('Red'), 'Ann').join()).toMatch(/Ann (is leaving Red for|has signed for|drives for) Blue/); expect(JSON.stringify((hub as any).list('ask', (a: any) => a.boss === 'Blue'))).toMatch(/"id":"ahead/);
    });
    it('gets through when both bosses had their interview this week, and is asked once', () => {
      hub.tick(); for (const t of ['Red', 'Blue']) for (const p of hub.view(boss(t)).teams.find((x) => x.name === t)!.press) for (let i = 0; i < p.of; i++) hub.act(boss(t), { do: 'skip', id: p.id }); expect([...press('Red'), ...press('Blue')]).toEqual([]);
      notes(); time += DAY; move({ key: 'ann', team: 'Blue', kind: 'in', next: true }); hub.tick(); expect(press('Red')).toHaveLength(1); expect(press('Blue')).toHaveLength(1); expect(notes().filter((x) => x.user === 'b-red').map((x) => x.text).join()).toMatch(/about Ann leaving after this season/);
      const id = hub.view(boss('Red')).teams[0].press[0].id; doIt(boss('Red'), { do: 'answer', id, pick: 1 }); expect(hub.open_().quotes[0]).toMatchObject({ boss: true, team: 'Red', about: { key: 'ann' } }); for (let i = 0; i < 3; i++) { time += 3_600_000; hub.tick(); } expect(press('Red')).toEqual([]); expect((hub as any).list('ask', (a: any) => a.deal && a.boss === 'Red')).toHaveLength(1);
    });
    it('a boss who drives himself is asked as a driver only, and nobody asks him how it feels to lose himself', () => {
      move({ key: 'dee', team: 'Red', kind: 'in', next: true }); hub.tick(); expect(now('dee')).toMatch(/You run Blue|the boss of Blue/); expect(hub.bossStory('Blue')!.leaving).toBeUndefined(); expect(about(press('Blue'), 'Dee')).toEqual([]); expect(JSON.stringify((hub as any).list('ask', (a: any) => a.boss === 'Red'))).toMatch(/"id":"ahead/);
    });
    it('is no story within one family, after a few days, or when he is staying as well', () => {
      hub.grid.teams[1].bosses.push('b-red'); move({ key: 'ann', team: 'Blue', kind: 'in', next: true }); expect(hub.bossStory('Red')!.leaving).toBeUndefined(); hub.grid.teams[1].bosses.pop(); expect(hub.bossStory('Red')!.leaving).toBeDefined();
      hub.grid.racers[0].until = 6; expect(hub.bossStory('Red')!.leaving).toBeUndefined(); delete hub.grid.racers[0].until; time += 5 * DAY; expect(hub.bossStory('Red')!.leaving).toBeUndefined();
    });
    it('starts with how it feels, also for a boss who was asked something else and has not answered yet', () => {
      hub.tick(); for (const t of ['Red', 'Blue']) for (const p of hub.view(boss(t)).teams.find((x) => x.name === t)!.press) for (let i = 0; i < p.of; i++) hub.act(boss(t), { do: 'skip', id: p.id });
      time += DAY; move({ key: 'ann', team: 'Blue', kind: 'in', next: true }); hub.tick(); expect(press('Blue')).toEqual(['How does it feel to sign Ann for next season?']); expect(press('Red')).toEqual(['Ann is leaving Red for Blue at the end of the season. How do you feel about that?']);
      const h = hub as any, a = h.list('ask', (a: any) => a.deal && a.boss === 'Blue')[0]; h.drop('mark', 'bossed:Blue:ahead-4'); h.save('mark', { id: 'bossed:Blue:ahead-2', at: time }); h.save('ask', { ...a, list: [{ ...a.list[0], id: 'ahead-2', text: 'What does Ann bring to Blue next season?' }] }); notes();
      hub.tick(); expect(press('Blue')).toEqual(['How does it feel to sign Ann for next season?']); expect(hub.act(boss('Blue'), { do: 'answer', id: a.id, pick: 0 }).ok).toBe(false); expect(notes()).toEqual([]); const n = papers.size; hub.tick(); expect(papers.size).toBe(n);
      const b = h.list('ask', (a: any) => a.boss === 'Blue' && a.done < a.list.length)[0], { rival: _, ...q } = b.list[0]; h.drop('mark', 'bossed:Blue:ahead-4'); h.save('ask', { ...b, list: [{ ...q, id: 'ahead-3', text: 'What does this signing say to your current drivers?' }] }); hub.tick(); expect(press('Blue')).toEqual(['How does it feel to sign Ann for next season?']);
      doIt(boss('Blue'), { do: 'answer', id: hub.view(boss('Blue')).teams.find((x) => x.name === 'Blue')!.press[0].id, pick: 1 }); hub.tick(); expect(press('Blue')).toEqual([]);
    });
    it('a busy day at one team brings two questions at a time', () => {
      hub.tick(); for (const p of hub.view(boss('Red')).teams[0].press) for (let i = 0; i < p.of; i++) hub.act(boss('Red'), { do: 'skip', id: p.id }); hub.grid.racers.push(man('fin', 'Red'), man('gus', 'Red'), man('hal', 'Red')); for (const key of ['fin', 'gus', 'hal']) move({ key, kind: 'in' });
      hub.tick(); expect(press('Red')).toHaveLength(2); doIt(boss('Red'), { do: 'skip', id: hub.view(boss('Red')).teams[0].press[0].id }); hub.tick(); expect(press('Red')).toHaveLength(2); expect(new Set((hub as any).list('ask', (a: any) => a.deal).map((a: any) => a.list[0].rival)).size).toBeGreaterThan(1);
    });
  });
  it('racing against an old team is a story of its own', () => { const g = grid(); g.racers.find((r) => r.key === 'cas')!.was = ['Red']; g.rounds.at(-1)!.races[0].place = { cas: 1, ann: 5, bob: 9, dee: 4 }; start(g); expect((hub as any).story(g.rounds.at(-1), 'cas').old).toEqual({ team: 'Red', ahead: true }); g.rounds.at(-1)!.races[0].place.cas = 7; expect((hub as any).story(g.rounds.at(-1), 'cas').old).toBeUndefined(); });
});
