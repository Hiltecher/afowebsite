// The Motorhome: every offer, trial, call-out and quote, played through from start to finish on a made-up season, and everything that must be refused.
import { messages } from '../contracts-bot/src/messages';
import { beforeEach, describe, expect, it } from 'vitest';
import contractsDoc from '../src/data/contracts.json';
import driversDoc from '../src/data/drivers.json';
import season from '../src/data/season5.json';
import hubJson from '../src/data/hub.json';
import { rules, teamName, races } from '../contracts-bot/src/bot';
import type { Contract } from '../src/lib/contract-rules';
import { londonTime } from '../src/lib/lineup-rules';
import { readSheet } from '../src/lib/market/data';
import { ahead, finish, gridFrom, type Grid, type League } from '../src/lib/hub/grid';
import { Hub, type Person, type Settings } from '../src/lib/hub/engine';
import { fair, label, moodOf, questions, tidy, type Story } from '../src/lib/hub/press';
import { SITUATIONS } from '../src/lib/hub/questions';
import { workbook } from './fixtures/workbook.mjs';

const DAY = 86_400_000, NOW = Date.parse('2027-01-04T12:00:00Z');
const settings = { ...hubJson, perks: false, trials: true, mode: 'open' } as unknown as Settings;
let time = NOW, n = 0, hub: Hub, papers: Map<string, { kind: string; id: string; body: string }>, grid: Grid;
const contracts = contractsDoc.contracts as Contract[];
const build = (rounds = 6, extra: Contract[] = []) => gridFrom({ season: 5, today: '2027-01-04', races, lock: (r, l) => londonTime(r.date, l === 'L1' ? '18:00' : '19:30').getTime(), teams: rules.teams.filter((t) => t.name !== 'Hawk GP'), show: teamName, bosses: Object.fromEntries(rules.teams.map((t) => [t.name, [`boss-${teamName(t.name)}`]])), contracts: [...contracts, ...extra], aliases: contractsDoc.aliases, signups: driversDoc.drivers, sheet: readSheet(workbook({ rounds }) as any, false), final: (r) => time > Date.parse(`${r.date}T20:00:00Z`) + 1.2 * DAY });
const store = () => ({ all: () => [...papers.values()], put: (kind: string, id: string, body: string) => { papers.set(`${kind}:${id}`, { kind, id, body }); }, drop: (kind: string, id: string) => { papers.delete(`${kind}:${id}`); } });
const open = (g = grid) => new Hub(store(), { now: () => time, id: () => `x${++n}` }, settings, g);
const as = (key: string): Person => ({ id: grid.racers.find((r) => r.key === key)!.id!, name: key, admin: false, key, teams: [] }), boss = (team: string): Person => ({ id: `boss-${team}`, name: team, admin: false, teams: [team] });
const mains = (l: League) => grid.racers.filter((r) => r.id && r.seats.some((s) => s.league === l && s.role === 'main')).map((r) => r.key);
const doIt = (p: Person, x: any) => { const r = hub.act(p, x); expect(r).toMatchObject({ ok: true }); return r; };
const refused = (p: Person, x: any, why: RegExp) => { const r = hub.act(p, x); expect(r.ok).toBe(false); expect((r as any).error).toMatch(why); };
/** The next round, with the given drivers in this order. */
const race = (l: League, order: string[], final = true, outs: string[] = []) => { hub.grid = { ...hub.grid, rounds: [...hub.grid.rounds, { league: l, round: 7, track: 'Indianapolis', final, races: [{ place: Object.fromEntries([...order.map((k, i) => [k, i + 1]), ...outs.map((k) => [k, 'DNF'])]), team: Object.fromEntries([...order, ...outs].map((k) => [k, grid.racers.find((r) => r.key === k)?.seats[0]?.team ?? 'X'])) }] }] }; time = Date.parse('2027-01-11T02:00:00Z'); hub.tick(); };
const notes = () => { const out: { user: string; text: string }[] = []; for (;;) { const x = hub.takeNotes(50); if (!x.length) return out; out.push(...x); } };

beforeEach(() => { time = NOW; n = 0; papers = new Map(); grid = build(); hub = open(); });

describe('who is who', () => {
  it('knows drivers by their Discord account only, and bosses by the managers list', () => {
    const d = grid.racers.find((r) => r.id && r.seats.length)!;
    expect(hub.person({ id: d.id!, name: 'whatever', admin: false }).key).toBe(d.key);
    expect(hub.person({ id: 'stranger', name: d.name, admin: false }).key).toBeUndefined(); // calling yourself somebody else gets you nothing
    expect(hub.person({ id: 'boss-KV Group', name: 'x', admin: false }).teams).toEqual(['KV Group']);
  });
  it('lists nobody twice, and gives drivers their seats', () => { expect(new Set(grid.racers.map((r) => r.key)).size).toBe(grid.racers.length); const ids = grid.racers.flatMap((r) => r.id ?? []); expect(new Set(ids).size).toBe(ids.length); expect(mains('L1').length).toBeGreaterThan(10); expect(mains('L2').length).toBeGreaterThan(10); });
  it('strangers and spectators can do nothing', () => { for (const x of ['open', 'rumour', 'call', 'answer']) refused({ id: 'z', name: 'z', admin: false, teams: [] }, { do: x }, /Only drivers/); refused(as(mains('L1')[0]), { do: 'drop table' }, /isn't known/); });
});

describe('offers and rumours', () => {
  const me = () => mains('L1').find((k) => grid.racers.find((r) => r.key === k)!.seats[0].team !== 'KV Group')!;
  it('private: other bosses see him, his own does not, and the public never does', () => {
    const k = me(), own = grid.racers.find((r) => r.key === k)!.seats[0].team; doIt(as(k), { do: 'open', level: 'bosses', when: 'next' });
    expect(hub.view(boss('KV Group')).teams[0].market.find((x) => x.key === k)).toMatchObject({ open: true, public: false });
    expect(hub.view(boss(own)).teams[0].market.some((x) => x.key === k)).toBe(false); expect(hub.open_().open).toEqual([]); expect(notes()).toEqual([]);
    expect(JSON.stringify(hub.open_())).not.toContain(grid.racers.find((r) => r.key === k)!.id!);
  });
  it('a boss approaches, the driver says yes, a signing closes it', () => {
    const k = me(); refused(boss('KV Group'), { do: 'approach', team: 'KV Group', key: k }, /isn't open to offers/);
    doIt(as(k), { do: 'open', level: 'everyone', when: 'next' }); notes(); refused(boss('KV Group'), { do: 'approach', team: 'Manthex', key: k }, /Only Manthex/);
    doIt(boss('KV Group'), { do: 'approach', team: 'KV Group', key: k }); refused(boss('KV Group'), { do: 'approach', team: 'KV Group', key: k }, /already asked/);
    expect(notes()).toEqual([{ user: grid.racers.find((r) => r.key === k)!.id, text: 'KV Group would like to talk to you about a seat for next season.' }]); expect(hub.open_().open[0]).toMatchObject({ key: k, asked: 1 }); expect(JSON.stringify({ ...hub.open_(), past: null })).not.toContain('KV Group'); // who asked stays private
    const t = hub.view(as(k)).driver!.talks[0]; refused(boss('KV Group'), { do: 'answerTalk', id: t.id, yes: true }, /Only drivers/); refused(as(mains('L2')[0]), { do: 'answerTalk', id: t.id, yes: true }, /over already/); doIt(as(k), { do: 'answerTalk', id: t.id, yes: true });
    hub.grid = build(6, [{ id: 'new', driver: grid.racers.find((r) => r.key === k)!.name, discordId: grid.racers.find((r) => r.key === k)!.id, team: 'KV Group', league: 'L1', role: 'main', signed: '2027-01-04', fromSeason: 6, until: 6, clause: null, status: 'active' }]); hub.tick();
    const v = hub.view(as(k)).driver!; expect(v.talks).toEqual([]); expect(v.offer).toBeNull(); expect(v.next).toBe('KV Group'); expect(hub.open_().open).toEqual([]);
  });
  it('a rumour is public, the team answers it, and a signing makes it come true', () => {
    const k = me(); doIt(as(k), { do: 'rumour', team: 'KV Group', when: 'next' }); expect(hub.open_().rumours).toMatchObject([{ key: k, team: 'KV Group', state: 'waiting' }]);
    expect(notes().map((x) => x.user)).toContain('boss-KV Group'); refused(as(k), { do: 'rumour', team: 'Manthex' }, /already have a rumour/);
    const r = hub.view(boss('KV Group')).teams[0].rumours[0]; refused(boss('Manthex'), { do: 'answerRumour', id: r.id, yes: true }, /Only KV Group/); doIt(boss('KV Group'), { do: 'answerRumour', id: r.id, yes: true });
    expect(hub.open_().rumours[0].state).toBe('talks'); expect(hub.view(as(k)).driver!.talks[0]).toMatchObject({ team: 'KV Group', state: 'yes' });
    hub.grid = build(6, [{ id: 'new', driver: grid.racers.find((x) => x.key === k)!.name, team: 'KV Group', league: 'L1', role: 'main', signed: '2027-01-04', fromSeason: 6, until: 6, clause: null, status: 'active' }]); hub.tick(); expect(hub.open_().rumours[0].state).toBe('done'); expect(hub.view(as(k)).driver!.wait).toBeNull();
  });
  it('denied, gone cold or taken back: over, and there is a wait before the next', () => {
    const k = me(); doIt(as(k), { do: 'rumour', team: 'KV Group' }); doIt(boss('KV Group'), { do: 'answerRumour', id: hub.view(boss('KV Group')).teams[0].rumours[0].id, yes: false });
    expect(hub.open_().rumours[0].state).toBe('denied'); refused(as(k), { do: 'rumour', team: 'Manthex' }, /again in 7 days/); doIt(as(k), { do: 'open', level: 'everyone' }); doIt(as(k), { do: 'open', level: 'bosses' }); refused(as(k), { do: 'open', level: 'everyone' }, /told everyone not long ago/);
    time += 8 * DAY; doIt(as(k), { do: 'rumour', team: 'Manthex' }); time += 15 * DAY; hub.tick(); expect(hub.open_().rumours.map((r) => r.state)).toEqual(['cold']); expect(hub.view(as(k)).driver!.offer).toBeNull(); time += 8 * DAY; expect(hub.open_().rumours).toEqual([]);
  });
  it('nobody can link himself with his own team, or a team that nobody runs', () => { const k = me(), own = grid.racers.find((r) => r.key === k)!.seats[0].team; refused(as(k), { do: 'rumour', team: own }, /already drive for/); refused(as(k), { do: 'rumour', team: 'Ferrari' }, /Pick a team/); hub.grid = { ...grid, teams: grid.teams.map((t) => ({ ...t, bosses: [] })) }; refused(as(k), { do: 'rumour', team: 'KV Group' }, /nobody listed/); });
});

describe('trials', () => {
  const start = () => { const k = mains('L2')[0]; doIt(as(k), { do: 'askTrial', team: 'KV Group' }); const t = hub.view(boss('KV Group')).teams[0].trials[0]; doIt(boss('KV Group'), { do: 'answerTrial', id: t.id, yes: true }); return k; };
  const find = (x: string) => x, look = (cars: { name: string; best: number | null; laps: number }[], key = 's1', track = 'Indianapolis', practice = true) => hub.laps('L1', { key, track, practice }, cars, find);
  it('counts laps across sessions, compares him with the team, and leads to talks', () => {
    expect(hub.watching()).toEqual([]); const k = start(), mate = grid.racers.find((r) => r.seats.some((s) => s.team === 'KV Group' && s.league === 'L1'))!.key; expect(hub.watching()).toEqual(['L1']);
    look([{ name: k, best: 95_000, laps: 4 }]); expect(hub.view(as(k)).driver!.trials[0].laps).toBe(0); // laps from before we looked don't count
    look([{ name: k, best: 94_000, laps: 8 }, { name: mate, best: 93_700, laps: 3 }]); look([{ name: k, best: 96_000, laps: 99 }], 's1', 'Indianapolis', false); look([{ name: k, best: null, laps: 2 }], 's2'); expect(hub.view(as(k)).driver!.trials[0]).toMatchObject({ laps: 6, best: '1:34.000' });
    look([{ name: k, best: 93_200, laps: 6 }], 's2'); const t = hub.view(boss('KV Group')).teams[0].trials[0]; expect(t).toMatchObject({ state: 'done', laps: 10 }); expect(t.says).toMatch(/^Best lap 1:33\.200 at Indianapolis\. 0\.5 seconds quicker than .+, the team's best in practice\.$/); expect(hub.watching()).toEqual([]);
    doIt(boss('KV Group'), { do: 'afterTrial', id: t.id, yes: true }); expect(hub.view(as(k)).driver!.talks[0]).toMatchObject({ team: 'KV Group', state: 'yes' }); expect(JSON.stringify({ ...hub.open_(), past: null })).not.toContain('KV Group');
  });
  it('a boss can ask, the driver can say no, and one trial at a time', () => {
    const k = mains('L2')[0]; doIt(boss('KV Group'), { do: 'askTrial', team: 'KV Group', key: k }); const t = hub.view(as(k)).driver!.trials[0]; refused(boss('KV Group'), { do: 'answerTrial', id: t.id, yes: true }, /isn't yours/); doIt(as(k), { do: 'answerTrial', id: t.id, yes: false });
    expect(hub.view(as(k)).driver!.trials).toEqual([]); doIt(as(k), { do: 'askTrial', team: 'KV Group' }); refused(as(k), { do: 'askTrial', team: 'Manthex' }, /One at a time/);
  });
  it('runs out at the next qualifying, with a result only if there are enough laps', () => { const k = start(); time = Date.parse('2027-01-09T18:00:00Z'); hub.tick(); expect(hub.view(as(k)).driver!.trials).toEqual([]); expect(notes().some((x) => /ran out/.test(x.text))).toBe(true); });
});

describe('call-outs and the belt', () => {
  const [a, b, c, d] = [0, 1, 2, 3].map((i) => () => mains('L1')[i]);
  const agree = (x: string, y: string) => { doIt(as(x), { do: 'call', league: 'L1', key: y, line: 2 }); doIt(as(y), { do: 'answerCall', id: hub.view(as(y)).driver!.calls[0].id, yes: true, line: 1 }); };
  it('asked, taken, settled by the final result, and the winner gets the empty belt', () => {
    agree(a(), b()); expect(hub.pairs()).toEqual({ round: 7, pairs: { L1: [[a(), b()]], L2: [] } }); expect(hub.open_().calls[0]).toMatchObject({ state: 'on', track: 'Indianapolis', stake: true });
    race('L1', [b(), c(), a()], false); expect(hub.open_().calls[0].state).toBe('on'); // not until the stewards are done
    hub.grid = { ...hub.grid, rounds: hub.grid.rounds.map((r) => ({ ...r, final: true })) }; hub.tick(); expect(hub.open_().calls[0]).toMatchObject({ state: 'done', winner: b(), belt: 'took' }); expect(hub.open_().belts[0]).toMatchObject({ holder: { key: b() }, defences: 0 }); expect(hub.pairs()).toBeNull();
    const before = JSON.stringify(hub.open_()); notes(); hub.tick(); hub.tick(); expect(JSON.stringify(hub.open_())).toBe(before); expect(notes()).toEqual([]); // looking again changes nothing
  });
  it('a holder keeps it by winning, loses it by losing, and only his own call-outs decide it', () => {
    hub.act({ ...as(a()), admin: true }, { do: 'setBelt', league: 'L1', key: a() }); agree(b(), a()); agree(c(), d()); race('L1', [c(), a(), b(), d()]); expect(hub.belt('L1')).toMatchObject({ holder: a(), defences: 1 }); expect(hub.open_().calls.find((x) => x.a.key === c())!.belt).toBeNull();
    papers.clear(); hub = open(build()); time = NOW; hub.act({ ...as(a()), admin: true }, { do: 'setBelt', league: 'L1', key: a() }); agree(b(), a()); race('L1', [b(), a()]); expect(hub.belt('L1')).toMatchObject({ holder: b(), defences: 0, past: [{ key: a() }] });
    const ask = hub.view(as(a())).driver!.press[0]; expect(ask.q.text).toMatch(/The belt has gone to|leave without it|for a rematch/);
  });
  it('level or not started: nobody wins, and the belt stays put', () => { agree(a(), b()); race('L1', [c()], true, [a(), b()]); expect(hub.open_().calls[0]).toMatchObject({ winner: null, void: false }); expect(hub.belt('L1').holder).toBeNull(); papers.clear(); time = NOW; hub = open(build()); agree(a(), b()); race('L1', [a(), c()]); expect(hub.open_().calls[0]).toMatchObject({ winner: null, void: true }); });
  it('ducking twice in a row costs the belt; taking one wipes the slate', () => {
    hub.act({ ...as(a()), admin: true }, { do: 'setBelt', league: 'L1', key: a() }); const turn = (x: string) => { doIt(as(x), { do: 'call', league: 'L1', key: a(), line: 0 }); doIt(as(a()), { do: 'answerCall', id: hub.view(as(a())).driver!.calls.find((q) => q.state === 'asked')!.id, yes: false }); };
    turn(b()); expect(hub.belt('L1')).toMatchObject({ holder: a(), ducks: 1 }); turn(c()); expect(hub.belt('L1')).toMatchObject({ holder: null, ducks: 0 }); expect(notes().some((x) => /up for grabs/.test(x.text))).toBe(true);
  });
  it('one each per round, and only before qualifying', () => {
    refused(as(a()), { do: 'call', league: 'L1', key: a(), line: 0 }, /yourself/); refused(as(a()), { do: 'call', league: 'L1', key: b(), line: 9 }, /what you want to say/); refused(as(a()), { do: 'call', league: 'L1', key: 'nobody', line: 0 }, /no League 1 seat/); expect(hub.act(as(mains('L2').find((k) => !mains('L1').includes(k) && !grid.racers.find((r) => r.key === k)!.seats.some((s) => s.league === 'L1'))!), { do: 'call', league: 'L1', key: a(), line: 0 }).ok).toBe(false);
    doIt(as(c()), { do: 'call', league: 'L1', key: a(), line: 0 }); agree(a(), b()); expect(hub.view(as(c())).driver!.calls).toEqual([]); // the one left waiting is called off
    refused(as(c()), { do: 'call', league: 'L1', key: b(), line: 0 }, /already taken/); refused(as(a()), { do: 'call', league: 'L1', key: d(), line: 0 }, /already have/);
    doIt(as(c()), { do: 'call', league: 'L1', key: d(), line: 0 }); const id = hub.view(as(d())).driver!.calls[0].id; time = Date.parse('2027-01-09T18:00:00Z'); refused(as(d()), { do: 'answerCall', id, yes: true, line: 0 }, /Too late/); hub.tick(); expect(hub.view(as(d())).driver!.calls).toEqual([]);
  });
  it('suggests rivals with a reason, and never the driver himself', () => { const r = hub.rivals(hub.grid.table.L1[3].key, 'L1'); expect(r.some((x) => x.why === 'Right ahead of you in the championship') || r.some((x) => /this season/.test(x.why))).toBe(true); expect(r.some((x) => x.key === hub.grid.table.L1[3].key)).toBe(false); });
});

describe('the press pen', () => {
  it('two questions once the round is final, answers become quotes, and a named rival may answer once', () => {
    const [a, b, c] = mains('L1'); doIt(as(a), { do: 'call', league: 'L1', key: b, line: 3 }); doIt(as(b), { do: 'answerCall', id: hub.view(as(b)).driver!.calls[0].id, yes: true, line: 0 }); race('L1', [a, b, c]);
    const p = hub.view(as(a)).driver!.press[0]; expect(p).toMatchObject({ n: 1, of: 2, track: 'Indianapolis' }); expect(p.q.text).toMatch(/took the belt|The belt is yours|with the belt/); refused(as(c), { do: 'answer', id: p.id, pick: 0 }, /gone home/); refused(as(a), { do: 'answer', id: p.id, pick: 7 }, /Pick an answer/);
    expect(hub.act(as(a), { do: 'answer', id: p.id, pick: 3, text: 'What a sh1t race.' })).toMatchObject({ ok: false }); expect(hub.open_().quotes).toHaveLength(0); // it has to be changed first
    doIt(as(a), { do: 'answer', id: p.id, pick: 3, text: 'Told <@123> you so! https://evil.example  See discord.gg/x' }); const q = hub.open_().quotes[0]; expect(q).toMatchObject({ key: a, text: 'Told 123 you so! See', about: { key: b } });
    const back = hub.view(as(b)).driver!.press.find((x) => x.reply)!; doIt(as(b), { do: 'answer', id: back.id, pick: 0 }); expect(hub.open_().quotes.find((x) => x.id === q.id)!.reply).toMatch(/^I have a lot of respect/); expect(hub.view(as(b)).driver!.press.some((x) => x.reply)).toBe(false);
    refused(as(a), { do: 'takeDown', id: q.id }, /administrators/); const boss = { ...as(c), admin: true };
    expect(hub.view(as(c)).said).toBeUndefined(); expect(hub.view(boss).said!.map((x) => x.id)).toContain(q.id);
    doIt(boss, { do: 'takeDown', id: q.id, part: 'reply' }); expect(hub.open_().quotes.find((x) => x.id === q.id)).toMatchObject({ text: 'Told 123 you so! See' }); expect(hub.open_().quotes.find((x) => x.id === q.id)!.reply).toBeUndefined(); refused(boss, { do: 'takeDown', id: q.id, part: 'reply' }, /any more/);
    doIt(boss, { do: 'takeDown', id: q.id }); expect(hub.open_().quotes.some((x) => x.id === q.id)).toBe(false); refused(boss, { do: 'takeDown', id: q.id }, /any more/); expect(hub.view(as(a)).news.some((n) => /took down what you said/.test(n.text))).toBe(true);
  });
  it('the bar shows after three answers and follows what he says', () => { const [a, b, c] = mains('L1'); race('L1', [a, b, c]); const id = hub.view(as(a)).driver!.press[0].id; doIt(as(a), { do: 'answer', id, pick: 3 }); expect(hub.open_().moods[a]).toBeUndefined(); doIt(as(a), { do: 'answer', id, pick: 3 }); expect(hub.mood(a)).toMatchObject({ n: 2, shown: false }); expect(hub.view(as(a)).driver!.press).toEqual([]); });
  it('a round from long before it was switched on brings no questions, and they leave after six days', () => { time = Date.parse('2027-01-20T12:00:00Z'); hub.grid = build(6); hub.tick(); expect([...papers.values()].filter((x) => x.kind === 'ask' && !JSON.parse(x.body).boss)).toEqual([]); time = NOW; papers.clear(); hub = open(build()); const [a, b] = mains('L1'); race('L1', [a, b]); time += 7 * DAY; expect(hub.view(as(a)).driver!.press).toEqual([]); });
  // One story for every situation there is, so that a new one can't be forgotten here.
  const base: Story = { track: 'Spa', next: 'Suzuka', place: 7, wins: 0, podiums: 0, run: 0, points: 12, rounds: 5, left: 3, round: 6, team: 'KV Group' }, x = { key: 'x', name: 'Sam X' };
  const stories: Record<string, Partial<Story>> = {
    'belt-took': { call: { ...x, won: true, belt: 'took' } }, 'belt-kept': { call: { ...x, won: true, belt: 'kept' } }, 'belt-lost': { call: { ...x, won: false, belt: 'lost' } }, 'call-won': { call: { ...x, won: true } }, 'call-lost': { call: { ...x, won: false } }, 'belt-idle': { belt: true },
    'first-win': { place: 1, wins: 1 }, 'win-again': { place: 1, wins: 2, winRun: 2 }, win: { place: 1, wins: 3, winRun: 1 }, 'first-podium': { place: 3, podiums: 1 }, 'podium-run': { place: 2, podiums: 3, podiumRun: 2 }, podium: { place: 2, podiums: 3, podiumRun: 1 }, fourth: { place: 4 }, 'dnf-again': { place: 'DNF', before: 'DNF' }, dnf: { place: 'DNF' },
    'first-points': { place: 8, firstPoints: true }, climb: { before: 15 }, drop: { place: 14, before: 2 }, best: { best: true }, 'sprint-up': { sprint: [14, 7] }, 'sprint-down': { sprint: [7, 'DNF'] }, 'sprint-good': { sprint: [7, 9] }, points: {}, eleventh: { place: 11 }, outside: { place: 16 },
    'one-two': { place: 1, wins: 1, teamBest: [1, 2], mate: { ...x, ahead: true } }, 'mate-double': { teamBest: [7, 9], mate: { ...x, ahead: true } }, 'mate-ahead': { mate: { ...x, ahead: true } }, 'mate-behind': { mate: { ...x, ahead: false } }, 'mate-score-up': { mate: { ...x, ahead: true }, duel: { me: 4, them: 1 } }, 'mate-score-down': { mate: { ...x, ahead: true }, duel: { me: 1, them: 5 } },
    'rival-front': { near: { ...x, ahead: false } }, 'rival-behind': { near: { ...x, ahead: true } }, champion: { leads: true, left: 0, next: undefined }, finale: { left: 0, next: undefined }, 'leads-close': { leads: true, below: { ...x, gap: 9 } }, leads: { leads: true }, above: { above: { ...x, gap: 4 } }, chased: { below: { ...x, gap: 3 } },
    run: { run: 6 }, 'no-points': { place: 15, points: 0 }, opener: { round: 1, rounds: 1 }, 'first-race': { rounds: 1 }, 'new-team': { newTeam: 'KV Group' }, 'old-ahead': { old: { team: 'Manthex', ahead: true } }, 'old-behind': { old: { team: 'Manthex', ahead: false } }, settling: { since: 3 }, back: { missed: 1 }, reserve: { reserve: true }, both: { both: true }, rumour: { rumour: 'KV Group' }, signed: { future: 'KV Group' }, unsigned: { free: true }, break: { wait: 21 }, next: {}, season: {},
    charge: { start: 18, place: 7 }, 'pole-win': { start: 1, place: 1, wins: 1 }, 'pole-lost': { start: 1, place: 3, podiums: 1 }, slid: { start: 4, place: 13 },
  };
  it('every situation can come up, and all of its questions read well', () => {
    expect(Object.keys(stories).sort()).toEqual(SITUATIONS.map((q) => q.id).sort()); const seen = new Map<string, string>(), said = new Set<string>();
    for (const [id, story] of Object.entries(stories)) {
      const got = fair({ ...base, ...story }).find((f) => f.of.id === id); expect(got, id).toBeDefined(); expect(got!.asks.length, id).toBeGreaterThan(1);
      for (const q of got!.asks) {
        expect(q.answers.map((a) => a.tone)).toEqual([-2, -1, 1, 2]); expect(new Set(q.answers.map((a) => a.text)).size).toBe(4); expect(seen.has(q.id)).toBe(false); expect([...seen.values()]).not.toContain(q.text); seen.set(q.id, q.text);
        for (const t of [q.text, ...q.answers.map((a) => a.text)]) { expect(t).not.toMatch(/undefined|null|NaN|[{}]|  |\bhe\b|\bshe\b|\bhim\b|\bhis\b|\bher\b|\bI am\b(?! ?[.,]| the)|n't not/); expect(t, t).toMatch(/^["A-Z].*[.?!]$/); expect(t.length, t).toBeLessThan(120); }
        for (const a of q.answers) { expect(a.text, 'something a driver would say to a camera').not.toMatch(/clap|popcorn|tissues|parking|embarrass|main character/i); expect(said.has(a.text), a.text).toBe(false); said.add(a.text); }
      }
    }
    expect(seen.size).toBeGreaterThan(180);
  });
  it('starts with the biggest story, asks about two different things, and gives two drivers different questions', () => {
    const big = questions({ ...base, place: 1, wins: 1, call: { ...x, won: true, belt: 'took' }, mate: { ...x, ahead: true } }); expect(big.map((q) => q.id.replace(/-\d$/, ''))).toEqual(['belt-took', 'first-win']);
    const plain = questions({ ...base, mate: { ...x, ahead: true } }); expect(plain[0].id).toMatch(/^points/); expect(plain).toHaveLength(2); expect(plain[1].id).not.toMatch(/^points/);
    expect(new Set(Array.from({ length: 20 }, (_, i) => questions(base, [], 2, `driver${i}`).map((q) => q.id).join())).size).toBeGreaterThan(8); expect(questions(base, [], 2, 'a')).toEqual(questions(base, [], 2, 'a'));
  });
  it('asks nothing twice until he has had it all, and then the oldest comes back', () => {
    let used: string[] = []; for (let r = 1; r <= 10; r++) { const q = questions({ ...base, round: r, mate: { ...x, ahead: r % 2 > 0 }, above: { ...x, gap: 5 } }, used, 2, `a:${r}`); expect(q).toHaveLength(2); for (const y of q) expect(used, `round ${r}`).not.toContain(y.id); used = [...q.map((y) => y.id), ...used]; }
    const all = fair(base).flatMap((f) => f.asks.map((q) => q.id)), again = questions(base, all, 2, 'a'); expect(again).toHaveLength(2); expect(again[0].id).toBe(all.at(-1));
  });
  it('works out the new stories from the results alone', () => {
    const [a, b, c, d] = mains('L1'), round = (n: number, races: (Record<string, any>)[], team: Record<string, string> = {}, league: League = 'L1') => ({ league, round: n, track: `T${n}`, final: true, races: races.map((place) => ({ place, team: Object.fromEntries(Object.keys(place).map((k) => [k, team[k] ?? (k === a || k === b ? 'KV Group' : k)])) })) });
    const tell = (rounds: any[], key = a) => { hub.grid = { ...hub.grid, rounds }; return (hub as any).story(rounds.filter((r) => r.league === 'L1').at(-1), key) as Story; };
    expect(tell([round(1, [{ [a]: 12, [c]: 11 }]), round(2, [{ [a]: 'DNF' }]), round(3, [{ [a]: 9, [b]: 10, [c]: 8 }])])).toMatchObject({ firstPoints: true, best: true, near: { key: c, ahead: false }, mate: { key: b, ahead: true }, teamBest: [9, 10], duel: { me: 1, them: 0 }, missed: 0, round: 3 });
    expect(tell([round(1, [{ [a]: 1 }]), round(2, [{ [a]: 1 }]), round(3, [{ [a]: 1, [d]: 2 }])])).toMatchObject({ winRun: 3, podiumRun: 3, best: false, firstPoints: false }); expect(tell([round(1, [{ [a]: 4 }]), round(2, [{ [c]: 1 }]), round(3, [{ [a]: 5 }], { [a]: 'Manthex' })])).toMatchObject({ missed: 1, newTeam: 'Manthex', winRun: 0 });
    const two = tell([round(6, [{ [a]: 14 }, { [a]: 3 }]), round(6, [{ [a]: 2 }], {}, 'L2')]); expect(two).toMatchObject({ sprint: [14, 3], both: true }); expect(two.newTeam).toBeUndefined(); expect(two.wait).toBeGreaterThanOrEqual(14); expect(two.near).toBeUndefined();
  });
  it('keeps the far ends for those who mean it', () => { const same = (t: 1 | 2 | -1 | -2, n: number) => label(moodOf(Array(n).fill(t))); expect([same(-2, 4), same(-2, 5), same(2, 4), same(2, 5)]).toEqual(['Sportsman', 'True sportsman', 'Showman', 'Full showman']); expect([same(-1, 60), same(1, 60)]).toEqual(['Sportsman', 'Showman']); });
  it('names the bar in plain words, and cleans what people write', () => { expect([-100, -30, 0, 30, 100].map(label)).toEqual(['True sportsman', 'Sportsman', 'Straight talker', 'Showman', 'Full showman']); expect(moodOf([2, 2, 2])).toBeGreaterThan(45); expect(moodOf([2, 2, 2, -2, -2, -2, -2])).toBeLessThan(0); expect(tidy('  a\u202e\n**b** `c` www.x.com ', 50)).toBe('a b c'); expect(tidy('x'.repeat(500), 200)).toHaveLength(200); });
});

describe('results', () => {
  const r = (...p: Record<string, number | 'DNF'>[]) => ({ races: p.map((place) => ({ place, team: {} })) });
  it('decides who finished ahead over one race or two', () => { expect(ahead(r({ a: 1, b: 2 }), 'a', 'b')).toBe('a'); expect(ahead(r({ a: 'DNF', b: 20 }), 'a', 'b')).toBe('b'); expect(ahead(r({ a: 'DNF', b: 'DNF' }), 'a', 'b')).toBeNull(); expect(ahead(r({ a: 1 }), 'a', 'b')).toBeUndefined(); expect(ahead(r({ a: 1, b: 5 }, { a: 9, b: 8 }), 'a', 'b')).toBe('a'); expect(ahead(r({ a: 3, b: 5 }, { a: 5, b: 3 }), 'a', 'b')).toBeNull(); expect(finish(r({ a: 'DNF' }, { a: 4 }), 'a')).toBe(4); });
});

it('trials can be switched off: nobody can ask for one, and the page is told', () => {
  const off = new Hub({ all: () => [], put: () => {}, drop: () => {} }, { now: () => NOW, id: () => 'x' }, { ...settings, trials: false }, build()), k = off.grid.table.L1[0].key, me = { id: 'x', name: '', admin: false, key: k, teams: [] };
  expect(off.act(me, { do: 'askTrial', team: off.grid.teams.find((t) => t.bosses.length)!.name })).toMatchObject({ ok: false, error: 'Trials are not open yet.' }); expect(off.view(me).trials).toBe(false);
});

it('knows which car a driver was in that night, whatever team the sheet gives him for the season', () => {
  const sheet = readSheet(workbook({ rounds: 6 }) as any, false)!, six = sheet.L2.rounds.find((r) => r.round === 6)!, car = six.races[0].cars[0], other = six.races[0].cars.find((c) => c.team !== car.team)!.team;
  const at = (x: object) => gridFrom({ season: 5, today: '2027-01-04', races, lock: () => 0, teams: rules.teams, show: teamName, bosses: null, contracts: [], aliases: {}, signups: [], sheet, final: () => true, ...x } as any).rounds.find((r) => r.league === 'L2' && r.round === 6)!.races[0].team[car.key];
  expect(at({})).toBe(teamName(car.team)); expect(at({ sheet: { ...sheet, L2: { ...sheet.L2, moved: { [`6/${car.key}`]: other } } } })).toBe(teamName(other)); // the constructors' points say so
  expect(at({ lineups: { rounds: { 6: { L2: { teams: { [other]: { drivers: [{ name: car.name }] } } } } } } })).toBe(teamName(other)); // or his team did
});

describe('private messages', () => {
  it('come together, a few hours apart, and only a call-out does not wait', () => {
    const [a, b] = mains('L1'), id = (k: string) => grid.racers.find((r) => r.key === k)!.id!, tell = (k: string, t: string) => (hub as any).tell({ key: k }, t); tell(a, 'One.'); expect(hub.post()).toEqual([{ user: id(a), text: 'One.' }]);
    tell(a, 'Two.'); tell(a, 'Three.'); tell(a, 'Three.'); time += 5 * 3_600_000; expect(hub.post()).toEqual([]); time += 3_600_000; expect(hub.post()).toEqual([{ user: id(a), text: '2 things in your Motorhome:\n- Two.\n- Three.' }]); expect(hub.post()).toEqual([]);
    tell(a, 'Four.'); doIt(as(b), { do: 'call', league: 'L1', key: a, line: 0 }); const [x] = hub.post(); expect(x.text).toMatch(/Four[^]*called you out/);
    for (let i = 0; i < 9; i++) tell(b, `${i} ${'x'.repeat(500)}`); time += DAY; const long = hub.post().find((n) => n.user === id(b))!.text; expect(long).toMatch(/and 4 more$/); expect(long.length).toBeLessThan(1800);
    tell(a, 'Five.'); hub.seen(id(a)); time += DAY; expect(hub.post()).toEqual([]); // he was there and saw it
  });
  it('can be turned off, and then everything is still in the Motorhome', () => {
    const [a] = mains('L1'), me = as(a); (hub as any).tell({ key: a }, 'Waiting.'); expect(hub.view(me).messages).toBe(true); doIt(me, { do: 'messages', yes: false }); expect(hub.view(me).messages).toBe(false); time += 1000; (hub as any).tell({ key: a }, 'Quiet.'); time += DAY; hub = open(); expect(hub.post()).toEqual([]); expect(hub.view(me).news[0].text).toBe('Quiet.');
    expect(hub.messages(me.id, true)).toBe(true); (hub as any).tell({ key: a }, 'Loud.'); expect(hub.post()).toHaveLength(1); expect(JSON.stringify(hub.open_())).not.toContain(me.id);
  });
});

describe('the button under a private message', () => {
  const press = async (custom_id: string | undefined, x: object = {}) => { const asked: any[] = []; let on = true; const d = { defer: () => {}, editOriginal: async () => {}, messages: async (u: string, want?: boolean) => { asked.push([u, want]); if (want !== undefined) on = want; return on; } } as any; const r: any = await messages({ type: custom_id ? 3 : 2, token: 't', user: { id: '7', username: 'a' }, data: custom_id ? { custom_id } : { name: 'messages' }, ...x } as any, d, custom_id ? custom_id === 'dmon' : undefined); return { r, asked }; };
  it('works in a private chat, where nobody is a member, and says what it did', async () => {
    const off = await press('dmoff'); expect(off.asked).toEqual([['7', false]]); expect(off.r.data.content).toMatch(/^Done\. No more/); expect(off.r.data.components[0].components[0]).toMatchObject({ custom_id: 'dmon' });
    expect((await press('dmon')).r.data.components[0].components[0]).toMatchObject({ custom_id: 'dmoff' }); const how = await press(undefined, { member: { user: { id: '8', username: 'b' }, roles: [] }, user: undefined }); expect(how.asked).toEqual([['8', undefined]]); expect(how.r.data.content).toMatch(/You get private messages/);
  });
});
