import { afterEach, describe, expect, it, vi } from 'vitest';
import { duel, met, picks, type Book, type Person } from '../src/lib/driver/duel';
import { verdict, view } from '../src/lib/driver/duelView';
import { bestTracks, form, inRaceOrder, ratingSteps, rounded, runs, strays, when, where, type Run } from '../src/lib/driver/form';
import { circuit } from '../src/lib/circuits';
import { byPerson, person } from '../src/lib/people';
import { duels, scoreRivalry } from '../src/lib/rivalries';
import { replay, type EloRace } from '../src/lib/elo';
import type { TeamRace } from '../src/lib/sheet';
import raceFixture from './fixtures/elo-races.json';
import tabFixture from './fixtures/elo-tab.json';
import { withPast } from './fixtures/archive.mjs';
import { workbook } from './fixtures/workbook.mjs';

type Pos = number | 'DNF';
const race = (season: number, round: number | null, track: string, order: Record<string, Pos>, league: 'L1' | 'L2' = 'L1', session = 'FEATURE'): TeamRace => ({
  season, race: round ?? 1, round, track, session, league, label: `Round ${round} ${track}`, results: {}, drivers: Object.fromEntries(Object.entries(order).map(([k, pos]) => [k, { name: k, team: k === 'bob' ? 'B' : 'A', pos }])),
});
/** Ann's races this season, one a round, in League 1 unless said. */
const starts = (...pos: Pos[]) => runs(pos.map((p, i) => race(5, i + 1, 'Spa', { ann: p })), 'ann');

describe('race order', () => {
  it('runs League 1 then League 2 each round, both sprints of a league together', () => {
    const log = [race(5, 1, 'Bahrain', {}, 'L2'), race(5, 1, 'Bahrain', {}), race(5, 2, 'Miami', {}, 'L1', 'SPRINT 1'), race(5, 2, 'Miami', {}, 'L1', 'SPRINT 2'), race(5, 2, 'Miami', {}, 'L2', 'SPRINT 1'), race(4, 10, 'x', {})];
    expect(inRaceOrder(log).map((r) => `${r.season}${r.league}${r.round}${r.session.slice(7)}`)).toEqual(['4L110', '5L11', '5L21', '5L121', '5L122', '5L221']);
  });
  it("keeps the sheet's order for a season with a race it can't number", () => {
    expect(inRaceOrder([race(1, 1, 'A', {}), race(1, null, 'B', {}), race(1, 2, 'C', {})]).map((r) => r.track)).toEqual(['A', 'B', 'C']);
  });
});

describe('form', () => {
  it('has nothing for a rookie who has never started', () => expect(form([], 5, 6)).toBeNull());
  it('shows the last five, newest first, and makes no claim from too few', () => {
    const f = form(starts(12, 11), 5, 2)!;
    expect(f.last.map((r) => r.pos)).toEqual([11, 12]); expect(f).toMatchObject({ now: true, head: null, lines: [] });
  });
  it('names the best run that is still going', () => {
    expect(form(starts(4, 1, 1), 5, 3)!.lines).toEqual(['A win at each of the last 2 starts.']);
    expect(form(starts(1, 3, 2), 5, 3)!.lines).toEqual(['On the podium at all 3 starts so far.']);
    expect(form(starts(12, 9, 10, 4), 5, 4)!.lines).toEqual(['In the top 10 at each of the last 3 starts.']);
    expect(form(starts(1, 1, 'DNF'), 5, 3)!.lines).toEqual([]);
    expect(form(starts(3, 15, 9, 20, 11), 5, 5)!.lines).toEqual(['1 podium in the last 5 starts.']);
    expect(form(starts(13, 15, 9, 8, 11), 5, 5)!.lines).toEqual(['2 top 10s in the last 5 starts.']);
  });
  it('counts DNFs as starts, not as finishes', () => {
    expect(form(starts('DNF', 'DNF', 14), 5, 3)!.lines).toEqual(['2 DNFs in the last 3 starts.']);
    const f = form(starts(8, 8, 8, 8, 8, 2, 2, 'DNF', 2, 2, 2), 5, 11)!;
    expect(f.head).toBe('Finishing higher than before'); expect(f.lines.at(-1)).toBe('Average finish 2.0 over the last 5 finishes, 8.0 over the 5 before that.');
  });
  it('calls a trend only from ten finishes and a whole place', () => {
    expect(form(starts(8, 8, 8, 8, 8, 2, 2, 2, 2), 5, 9)!.head).toBeNull();
    expect(form(starts(2, 2, 2, 2, 2, 8, 8, 8, 8, 8), 5, 10)!.head).toBe('Finishing lower than before');
    expect(form(starts(5, 5, 5, 5, 5, 5, 5, 5, 5, 1), 5, 10)!.head).toBe('Finishing about the same as before');
  });
  it('never compares finishes across the two leagues', () => {
    const log = Array.from({ length: 10 }, (_, i) => race(5, i + 1, 'Spa', { ann: i < 5 ? 15 : 2 }, i < 5 ? 'L1' : 'L2'));
    expect(form(runs(log, 'ann'), 5, 10)).toMatchObject({ head: null, lines: ['On the podium at each of the last 5 starts.'] });
  });
  it('says when a driver has been away', () => {
    expect(form(starts(12, 11), 5, 4)!.lines[0]).toBe('Last raced in Round 2. The season is now 4 rounds in.');
    expect(form(starts(12, 11), 5, 3)!.lines).toEqual([]);
    const old = form(runs([race(2, 1, 'Dutch GP', { ann: 1 }), race(2, 2, 'Dutch GP', { ann: 1 })], 'ann'), 5, 6)!;
    expect(old).toMatchObject({ now: false, head: null, lines: ['Has not raced in Season 5.'] });
  });
});

describe('tracks', () => {
  it('knows the circuit, and admits when the record only has the country', () => {
    expect(circuit({ season: 5, label: 'Round 2 Miami S1' })).toBe('Miami'); expect(circuit({ season: 4, label: 'Round 9 Spanish GP S2' })).toBe('Valencia');
    expect(circuit({ season: 1, label: 'Round 1 German GP' })).toBeNull(); expect(circuit({ season: 3, label: 'Round 9 Kuwait GP' })).toBeNull(); expect(circuit({ season: 2, label: 'odd header' })).toBeNull();
    const r = race(4, 9, 'x', {}, 'L1', 'SPRINT 2'); r.label = 'Round 9 German GP S2';
    expect([where(r), when(r), when({ ...race(5, 6, 'Silverstone', {}, 'L2') }, false)]).toEqual(['The Nürburgring', 'Season 4, Round 9, Sprint 2', 'Round 6, League 2']);
  });
  const at = (season: number, round: number, track: string, pos: Pos, league: 'L1' | 'L2' = 'L1') => race(season, round, track, { ann: pos }, league);
  const best = (...log: TeamRace[]) => bestTracks(runs(log, 'ann')).map((t) => [t.name, t.average, t.usual]);
  it('needs a finish on two different nights', () => {
    expect(best(at(5, 1, 'Spa', 1), at(5, 1, 'Spa', 1), at(5, 2, 'Miami', 9), at(5, 3, 'Imola', 9))).toEqual([]);
    expect(best(at(5, 1, 'Spa', 1), at(6, 1, 'Spa', 'DNF'), at(5, 2, 'Miami', 9))).toEqual([]);
    expect(best(at(5, 1, 'Spa', 1), at(6, 1, 'Spa', 2), at(5, 2, 'Miami', 9))).toEqual([['Spa', 1.5, 4]]);
  });
  it('only lists tracks that beat the usual average, best first', () => {
    expect(best(at(5, 1, 'Spa', 4), at(6, 1, 'Spa', 4))).toEqual([]); // the only track: nothing to compare with
    expect(best(at(5, 1, 'Spa', 5), at(6, 1, 'Spa', 5), at(5, 2, 'Miami', 2), at(6, 2, 'Miami', 2), at(5, 3, 'Imola', 12), at(6, 3, 'Imola', 12))).toEqual([['Miami', 2, 6.3], ['Spa', 5, 6.3]]);
  });
  it('keeps the leagues apart', () => {
    const log = [at(5, 1, 'Spa', 1, 'L2'), at(6, 1, 'Spa', 1, 'L2'), at(5, 1, 'Spa', 15), at(6, 1, 'Spa', 15), at(5, 2, 'Miami', 20)];
    expect(bestTracks(runs(log, 'ann')).map((t) => [t.name, t.league])).toEqual([['Spa', 'L1']]); // 1st is the usual in League 2
  });
});

describe('one person, one key', () => {
  it('follows both kinds of alias', () => {
    expect(person('TheBolt95')).toBe('dimitrije badjevic'); expect(person('Church Ortiz')).toBe(person('Chuch Ortiz')); expect(person('Alex Messi')).toBe(person('Alex Mancinelli'));
  });
  it('joins their races, and takes the first line if both names are in one', () => {
    const log = byPerson([race(5, 1, 'Spa', { thebolt95: 4 }), race(5, 2, 'Miami', { 'dimitrije badjevic': 2, thebolt95: 9 })]);
    expect(runs(log, 'dimitrije badjevic').map((r) => r.pos)).toEqual([4, 2]);
  });
});

describe('rating steps', () => {
  const log = (raceFixture as unknown as EloRace[]).map((r, i) => ({ season: 5, race: i, round: r.round, league: r.league, track: '', session: '', label: '', results: {}, drivers: Object.fromEntries(Object.entries(r.results).map(([k, pos]) => [k, { name: k, team: '', pos }])) })) as TeamRace[];
  const steps = ratingSteps(log), tab = tabFixture as { name: string; rawRating: number }[];
  it("ends on the sheet's ratings for the real history, and joins up on the way", () => {
    expect(strays(steps, tab)).toEqual([]);
    for (const mine of steps.values()) { expect(mine[0].before).toBe(1500); mine.slice(1).forEach((s, i) => expect(s.before).toBe(mine[i].after)); }
    expect(steps.get('jaap wagenvoort')).toHaveLength(log.filter((r) => r.drivers['jaap wagenvoort']).length);
    const half = replay(raceFixture.slice(0, 20) as unknown as EloRace[]).get('ryan hawk')!.rating;
    expect(steps.get('ryan hawk')!.filter((s) => s.i < 20).at(-1)!.after).toBeCloseTo(half, 9);
  });
  it('notices when the ELO tab says something else', () => expect(strays(steps, [{ name: 'Ryan Hawk', rawRating: 1 }, { name: 'Nobody', rawRating: 1500 }])).toHaveLength(2));
});

const who = (id: string, x: Partial<Person> = {}): Person => ({ id, name: id[0].toUpperCase() + id.slice(1), sub: '', team: '', color: '#000000', ink: false, helmet: '', races: 1, ...x });
/** Ann is 0, Bob 1, Cy 2, Dee 3 (never raced). A 0 is a DNF. */
const book = (races: number[][], x: Partial<Book> = {}): Book => ({ season: 5, people: [who('ann'), who('bob'), who('cy'), who('dee', { races: 0 })], races: races.map((f, i) => ({ s: 5, l: 'L1', n: `Track ${i}`, w: `Round ${i}`, f })), rivals: [], also: { bobby: 'bob' }, ...x });
const score = (races: number[][]) => { const d = duel(book(races), 'ann', 'bob')!; return [d.ahead, d.behind, d.level]; };

describe('head to head', () => {
  it('counts only races both started', () => expect(score([[0, 1, 1, 2], [0, 1], [1, 1, 2, 2], [0, 5, 1, 3]])).toEqual([1, 1, 0]));
  it('puts a DNF behind any finish, and calls it level when both retire', () => {
    expect(score([[0, 0, 1, 20]])).toEqual([0, 1, 0]); expect(score([[0, 20, 1, 0]])).toEqual([1, 0, 0]); expect(score([[0, 0, 1, 0]])).toEqual([0, 0, 1]);
  });
  it('is the mirror image from the other page, and finds people by an old id', () => {
    const b = book([[0, 1, 1, 2], [0, 3, 1, 0], [0, 9, 1, 4], [0, 0, 1, 0]]), x = duel(b, 'ann', 'bobby')!, y = duel(b, 'bob', 'ann')!;
    expect([x.ahead, x.behind, x.level]).toEqual([2, 1, 1]); expect([y.behind, y.ahead, y.level]).toEqual([2, 1, 1]); expect(x.b.id).toBe('bob');
  });
  it('has nothing to say about someone unknown or themselves', () => { const b = book([]); expect(duel(b, 'ann', 'zed')).toBeNull(); expect(duel(b, 'ann', 'ann')).toBeNull(); });
  it('gives best, average and DNFs from the shared races alone', () => {
    const d = duel(book([[0, 1], [0, 4, 1, 2], [0, 7, 1, 0], [0, 0, 1, 5]]), 'ann', 'bob')!;
    expect(d.sides).toEqual({ a: { best: 4, average: 5.5, dnfs: 1 }, b: { best: 2, average: 3.5, dnfs: 1 } });
  });
  it('adds up points only over rounds both started, in the same league', () => {
    const people = [who('ann', { pts: { L1: [20, null, 5], L2: [10] } }), who('bob', { pts: { L1: [16, 13, 7] } })];
    expect(duel(book([], { people }), 'ann', 'bob')!.points).toEqual({ a: 25, b: 23, rounds: 2 });
    expect(duel(book([], { people: [people[0], who('bob', { pts: { L1: [null, 13] } })] }), 'ann', 'bob')!.points).toBeNull();
    // A DNF is a start with no points, and a round with no points yet isn't one to compare.
    const dnf = duel(book([], { people: [who('ann', { pts: { L1: [0, null] } }), who('bob', { pts: { L1: [8, null] } })] }), 'ann', 'bob')!; expect(dnf.points).toEqual({ a: 0, b: 8, rounds: 1 });
  });
  it('stops a run at a level race', () => {
    expect(duel(book([[0, 1, 1, 2], [0, 0, 1, 0], [0, 1, 1, 2], [0, 1, 1, 2]]), 'ann', 'bob')!.streak).toEqual({ side: 'a', n: 2 });
    expect(duel(book([[0, 1, 1, 2], [0, 0, 1, 0]]), 'ann', 'bob')!.streak).toBeNull();
  });
  it('agrees with the scoring on the Rivalries pages, race for race', () => {
    const real = (raceFixture as unknown as EloRace[]), names = [...new Set(real.flatMap((r) => Object.keys(r.results)))], at = new Map(names.map((n, i) => [n, i]));
    const b = book([], { people: names.map((n) => who(n)), races: real.map((r) => ({ s: 5, l: r.league, n: '', w: '', f: Object.entries(r.results).flatMap(([k, p]) => [at.get(k)!, p === 'DNF' ? 0 : p]) })) });
    const log = real.map((r, i) => ({ season: 5, race: i, round: r.round, track: '', session: '', league: r.league, label: '', results: r.results, drivers: Object.fromEntries(Object.entries(r.results).map(([k, pos]) => [k, { name: k, team: k, pos }])) })) as TeamRace[];
    for (const [x, y] of [['ryan hawk', 'murat goodman'], ['jaap wagenvoort', 'simon wagenvoort'], ['petar prentic', 'evan pardy'], ['andy park', 'jorge caro']]) {
      const d = duel(b, x, y)!, s = scoreRivalry(log, x, y), [z] = duels(log, x, y, 1);
      expect([d.ahead, d.behind, d.level]).toEqual([s.a, s.b, s.level]); if (z) expect([d.ahead, d.behind]).toEqual([z.aheadA, z.aheadB]);
      expect(met(b, x).get(y) ?? 0).toBe(s.meetings.length);
    }
  });
  it('offers team mates first, then whoever they have met most, never someone they have not raced', () => {
    const b = book([[0, 1, 1, 2], [0, 1, 2, 2], [0, 1, 2, 2]]);
    expect(picks(b, 'ann', ['bob', 'dee'])).toEqual(['bob', 'cy']); expect(picks(b, 'ann', [])).toEqual(['cy', 'bob']); expect(picks(b, 'dee', [])).toEqual([]);
  });
});

describe('the wording', () => {
  const say = (races: number[][], them = 'bob') => verdict(duel(book(races), 'ann', them)!);
  it('is true in every case', () => {
    expect(say([])).toBe('Ann and Bob have never started the same race.'); expect(say([], 'dee')).toBe('Dee has not raced yet.');
    expect(say([[0, 1, 1, 2]])).toBe('Ann finished ahead in the only race they have shared.');
    expect(say([[0, 0, 1, 0]])).toBe('Ann and Bob have shared 1 race, and neither finished.');
    expect(say([[0, 1, 1, 2], [0, 3, 1, 2]])).toBe('Level: Ann and Bob have each finished ahead once in 2 races.');
    expect(say([[0, 3, 1, 2], [0, 1, 1, 2], [0, 1, 1, 2]])).toBe('Ann finished ahead in 2 of the 3 races they have shared, including the last 2.');
    expect(say([[0, 1, 1, 2], [0, 1, 1, 2], [0, 1, 1, 2], [0, 3, 1, 2], [0, 3, 1, 2]])).toBe('Ann finished ahead in 3 of the 5 races they have shared. Bob was ahead in the last 2.');
    expect(say([[0, 1, 1, 2], [0, 0, 1, 0]])).toBe('Ann finished ahead in 1 of the 2 races they have shared. In one, neither finished.');
  });
  it('escapes names and shows no score for a pair who never met', () => {
    const b = book([], { people: [who('ann'), who('bob', { name: '<b>"x"' })] }), html = view(duel(b, 'ann', 'bob')!, '/h.webp', 5);
    expect(html).not.toContain('<b>"x"'); expect(html).not.toContain('dl-score'); expect(html).not.toContain('<table');
  });
});

describe('from the sheet', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.unstubAllEnvs(); });
  const load = async (edit: (b: Record<string, string>) => void = () => {}) => {
    const sheet: Record<string, string> = withPast(workbook({ rounds: 6 })); edit(sheet);
    const src = (await import('node:fs')).readFileSync('src/lib/sheet.ts', 'utf8'), names = new Map([...src.matchAll(/(\w+): (\d{6,})/g)].map((m) => [m[2], m[1]]));
    vi.resetModules(); vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', async (u: string) => { const csv = sheet[names.get(/gid=(\d+)/.exec(String(u))?.[1] ?? '') ?? '']; return csv ? new Response(csv) : new Response('', { status: 404 }); });
    return { ...(await import('../src/lib/driver/data')), ...(await import('../src/lib/careers')), profiles: (await (await import('../src/lib/profiles')).getProfiles())! };
  };
  it('puts everyone in the results file once, with every race, and no Steam IDs', async () => {
    const { getBook, driverCareer, profiles } = await load(), b = await getBook();
    expect(new Set(b.people.map((p) => p.id)).size).toBe(b.people.length); expect(b.people.length).toBeGreaterThan(90); expect(JSON.stringify(b)).not.toMatch(/7656119\d{10}/);
    for (const d of profiles.drivers) { const p = b.people.find((x) => x.id === d.id)!; expect(p.races, d.name).toBe((await driverCareer(d))!.totals.races); expect(p.page).toBe(`/drivers/${d.id}`); }
    const old = b.people.find((p) => p.name === 'Linc Lloyd')!; // last raced in Season 1
    expect(old).toMatchObject({ team: '', races: 5 }); expect(old.sub).toMatch(/Season 1$/); expect(old.page ?? '').not.toMatch(/^\/drivers/); // no driver page to link to
  });
  it('ties the rating line, the form and the career together', async () => {
    const { driverStory, profiles } = await load();
    for (const d of profiles.drivers) {
      const s = (await driverStory(d.name))!;
      expect(s.steps.map((x) => x.i), d.name).toEqual(s.runs.map((r) => r.i)); if (s.steps.length) expect(rounded(s.steps.at(-1)!.after)).toBe(d.rating);
      expect(s.form === null).toBe(s.runs.length === 0);
    }
  });
  it('keeps one page for a driver whose old name is still in the results', async () => {
    const { getBook, driverStory, profiles } = await load((b) => { for (const t of ['l2Results', 'l2Standings', 'l1Results', 'l1Standings', 'elo']) b[t] = b[t].replaceAll('Dimitrije Badjevic', 'TheBolt95'); });
    const b = await getBook(), me = profiles.drivers.find((d) => d.name === 'Dimitrije Badjevic')!;
    expect(b.people.filter((p) => /badjevic|bolt/i.test(p.name)).map((p) => p.id)).toEqual(['dimitrije-badjevic']); expect(b.also.thebolt95).toBe('dimitrije-badjevic');
    const s = (await driverStory(me.name))!; expect(s.runs.length).toBeGreaterThan(0); expect(s.steps).toHaveLength(s.runs.length); expect(me.pts).toBeGreaterThan(0); expect(me.rating).toBeGreaterThan(0);
  });
  it('drops the rating line, and nothing else, when the ELO tab is stale', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { driverStory } = await load((b) => { b.elo = b.elo.replace(/(Jaap Wagenvoort,[^,]*,[^,]*,)[\d.]+/, '$11500.0'); });
    const s = (await driverStory('Ryan Hawk'))!; expect(s.steps).toEqual([]); expect(s.runs.length).toBe(41); expect(s.form!.last).toHaveLength(5);
  });
  it('serves an empty file without the sheet, and stops a strict build', async () => {
    const bare = () => { vi.resetModules(); vi.spyOn(console, 'error').mockImplementation(() => {}); vi.stubGlobal('fetch', async () => new Response('', { status: 404 })); return import('../src/lib/driver/data'); };
    const { getBook } = await bare(); expect(await getBook()).toMatchObject({ people: [], races: [] });
    vi.stubEnv('CF_PAGES', '1'); await expect(bare().then((x) => x.getBook())).rejects.toThrow('[sheet]');
  });
});
