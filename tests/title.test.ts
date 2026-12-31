import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { blocked, cmp, fill, needs, pointsLeft, put, table, type Entrant, type Picks, type Race, type Season, type Side, type Val } from '../src/lib/title/title';
import { code, decode, encode, type Board } from '../src/lib/title/link';
import { explain, headline } from '../src/lib/title/words';
import { render, type Data, type State } from '../src/lib/title/view';
import type { TitleLeague } from '../src/lib/title/data';
import { FEATURE, SPRINT, workbook } from './fixtures/workbook.mjs';

const race = (id: string, points: number[]): Race => ({ id, round: parseInt(id), track: `Track ${parseInt(id)}`, label: '', points });
const people = (rows: [number, number?][], tag = 'd'): Entrant[] => rows.map(([pts, wins = 0], i) => ({ key: `${tag}${i}`, name: `${tag === 'd' ? 'Driver' : 'Team'} ${i}`, pts, wins }));
/** Drivers 0 and 1 drive for team 0, 2 and 3 for team 1, and so on. */
const season = (races: Race[], drivers: Entrant[], teams = people(drivers.filter((_, i) => i % 2 === 0).map((d) => [d.pts, d.wins]), 't')): Season =>
  ({ races, drivers, teams, cars: 2, seats: Object.fromEntries(races.map((r) => [r.id, Object.fromEntries(drivers.map((d, i) => [d.key, `t${i >> 1}`]))])) });
const status = (s: Season, side: Side = 'drivers', p: Picks = {}) => Object.fromEntries(table(s, side, p).map((l) => [l.key, l.status]));

describe('champion, can win, out', () => {
  it('needs more than the points left to be champion', () => {
    const at = (gap: number, w = 0) => status(season([race('9a', [20, 16]), race('10a', [20, 16])], people([[100, w], [100 - gap]])));
    expect(at(41)).toEqual({ d0: 'champion', d1: 'out' });
    expect(at(40, 3)).toEqual({ d0: 'champion', d1: 'out' }); // caught on points, but the most wins he can reach is 2
    expect(at(40, 2)).toEqual({ d0: 'safe', d1: 'level' });
    expect(at(40, 1)).toEqual({ d0: 'in', d1: 'in' });
    expect(at(39, 9)).toEqual({ d0: 'in', d1: 'in' });
  });
  it('ends with a champion on points, then on wins, and says level when both are level', () => {
    expect(status(season([], people([[50, 1], [50, 2], [40, 9]])))).toEqual({ d0: 'out', d1: 'champion', d2: 'out' });
    const level = season([], people([[50, 2], [50, 2], [40]]));
    expect(status(level)).toEqual({ d0: 'safe', d1: 'safe', d2: 'out' });
    expect(headline(table(level, 'drivers'), 'drivers', true, false)).toBe('Driver 0 and Driver 1 are level');
    expect(table(level, 'drivers').map((l) => l.pos)).toEqual([1, 1, 3]);
  });
  it('gives a team two cars in each race', () => {
    const s = season([race('10a', [20, 16, 13])], people([[0], [0], [0], [0]]), people([[60, 1], [24]], 't'));
    expect(pointsLeft(s, 'teams')).toBe(36); expect(status(s, 'teams')).toEqual({ t0: 'safe', t1: 'level' });
    expect(status({ ...s, teams: people([[60], [23.5]], 't') }, 'teams')).toEqual({ t0: 'champion', t1: 'out' });
  });
  it('counts a race whose format is not known at the most it can be worth, wins too', () => {
    const s = season([{ ...race('10a', [20, 16]), soon: true }], people([[20, 1], [0]]));
    expect(status(s)).toEqual({ d0: 'in', d1: 'in' });
  });
});

// ---------- Against every possible result ----------
const orders = (n: number, places: number, fixed: (string | null)[] = [], keys = Array.from({ length: n }, (_, i) => `d${i}`)): (string | null)[][] => {
  const free = keys.filter((k) => !fixed.includes(k)), out: (string | null)[][] = [];
  const go = (i: number, line: (string | null)[]) => { if (i === places) { out.push(line); return; } if (fixed[i]) return go(i + 1, [...line, fixed[i]]); go(i + 1, [...line, null]); for (const k of free) if (!line.includes(k)) go(i + 1, [...line, k]); };
  go(0, []); return out;
};
/** Every way the season can end from here, as final points and wins for each entrant plus who finished where. */
function ends(s: Season, side: Side, picks: Picks) {
  let all: Picks[] = [{}];
  for (const r of s.races) { const o = orders(s.drivers.length, r.points.length, picks[r.id]); all = all.flatMap((p) => o.map((x) => ({ ...p, [r.id]: x }))); }
  return all.map((p) => ({ p, v: s[side].map((e): Val => { // worked out from scratch, not with the module's own sums
    let [a, b]: Val = [e.pts, e.wins];
    for (const r of s.races) p[r.id].forEach((d, i) => { if (d && (side === 'drivers' ? d : s.seats[r.id][d]) === e.key) { a += r.points[i]; if (!i) b++; } });
    return [a, b];
  }) }));
}
const seeded = (n: number) => () => (n = (n * 48271) % 2147483647) / 2147483647;
const beats = (v: Val[], i: number) => v.every((x, k) => k === i || cmp(v[i], x) > 0), holds = (v: Val[], i: number) => v.every((x, k) => k === i || cmp(v[i], x) >= 0);

describe('checked against every possible result', () => {
  const r = seeded(11), pick = (n: number) => Math.floor(r() * n), scales = [[4, 2, 1], [3, 2], [2, 1, 0.5], [3, 1]];
  const cases = Array.from({ length: 150 }, (_, c) => {
    const side: Side = c % 3 === 2 ? 'teams' : 'drivers', n = side === 'teams' ? 6 : 3 + pick(2), left = side === 'teams' ? 1 + (c % 2) : 1 + pick(2);
    const races = Array.from({ length: left }, (_, i) => race(`${8 + i}a`, side === 'teams' && left > 1 ? [3, 1] : scales[pick(4)]));
    const s = season(races, people(Array.from({ length: n }, () => [pick(9) + (pick(3) ? 0 : 0.5), pick(3)])), people(Array.from({ length: n / 2 }, () => [pick(13), pick(3)]), 't'));
    let picks: Picks = {};
    if (c % 4 === 1) picks = put(s, picks, races[0].id, pick(2), `d${pick(n)}`);
    if (c % 8 === 1) picks = put(s, picks, races[0].id, 1, `d${pick(n)}`);
    return { s, side, picks };
  });
  it('is never wrong about who is champion, can win, can only draw level or is out', () => {
    const seen = new Set<string>();
    for (const { s, side, picks } of cases) {
      const all = ends(s, side, picks), got = status(s, side, picks);
      s[side].forEach((e, i) => {
        const truth = all.every((x) => beats(x.v, i)) ? 'champion' : all.every((x) => holds(x.v, i)) ? 'safe' : all.some((x) => beats(x.v, i)) ? 'in' : all.some((x) => holds(x.v, i)) ? 'level' : 'out';
        expect(got[e.key]).toBe(truth); seen.add(truth);
      });
    }
    expect([...seen].sort()).toEqual(['champion', 'in', 'level', 'out', 'safe']);
  });
  it('only says things about what they need that are true in every possible result', () => {
    const said = { place: 0, better: 0, over: 0, help: 0, earliest: 0 };
    for (const { s, side, picks } of cases) {
      const all = ends(s, side, picks);
      s[side].forEach((e, i) => {
        const n = needs(s, side, picks, e.key)!;
        if (n.me.status !== 'in') return;
        const gain = (v: Val[]) => v[i][0] - n.me.now[0], best = all.filter((x) => cmp(x.v[i], n.me.max) === 0), wins = best.every((x) => beats(x.v, i));
        expect(!!n.place).toBe(wins); if (wins) said.place++;
        if (side === 'drivers' && n.place && !Object.keys(picks).length) {
          const within = (p: number) => all.filter((x) => s.races.every((r) => { const at = x.p[r.id].indexOf(e.key); return at >= 0 && at < p; })).every((x) => beats(x.v, i));
          expect(within(n.place)).toBe(true);
          if (n.place < Math.min(...s.races.map((r) => r.points.length))) expect(within(n.place + 1)).toBe(false);
          if (n.place > 1) said.better++;
        }
        if (n.over !== undefined) { said.over++; expect(all.filter((x) => gain(x.v) > n.over!).every((x) => beats(x.v, i))).toBe(true); }
        if (n.help.length) {
          said.help++;
          const kept = (x: { v: Val[] }) => n.help.every((h) => { const k = s[side].findIndex((o) => o.name === h.name), got = x.v[k][0] - table(s, side, picks).find((l) => l.name === h.name)!.now[0]; return h.under ? got < h.points : got <= h.points; });
          for (const x of best) expect(beats(x.v, i)).toBe(kept(x));
        }
        if (n.earliest) {
          said.earliest++;
          const later = s.races.filter((r) => r.round > n.earliest!.round), first = s.races.filter((r) => r.round <= n.earliest!.round);
          const settled = (rs: Race[]) => ends({ ...s, races: rs }, side, {}).map((x) => { const v = x.v; return { lead: v[i][0] - Math.max(...v.filter((_, k) => k !== i).map((y) => y[0])), champ: status({ ...s, races: s.races.filter((r) => !rs.includes(r)), [side]: s[side].map((o, k) => ({ ...o, pts: v[k][0], wins: v[k][1] })) }, side)[e.key] === 'champion' }; });
          const now = settled(first);
          expect(later.length).toBeGreaterThan(0); expect(now.some((x) => x.champ)).toBe(true);
          expect(now.filter((x) => x.lead > n.earliest!.lead).every((x) => x.champ)).toBe(true);
        }
      });
    }
    for (const v of Object.values(said)) expect(v).toBeGreaterThan(3);
  });
});

describe('picking', () => {
  const s = season([race('7a', [20, 16, 13]), race('8a', [10, 8, 0.5])], people([[10], [8], [6], [4], [2], [0]]));
  it('adds the picks to the totals and shows places gained and lost', () => {
    const p = put(s, put(s, {}, '7a', 0, 'd3'), '8a', 2, 'd1'), t = table(s, 'drivers', p);
    expect(t.map((l) => [l.key, l.now, l.up])).toEqual([['d3', [24, 1], 3], ['d0', [10, 0], -1], ['d1', [8.5, 0], -1], ['d2', [6, 0], -1], ['d4', [2, 0], 0], ['d5', [0, 0], 0]]);
    expect(table(s, 'teams', p).find((l) => l.key === 't1')!.now).toEqual([26, 1]);
  });
  it('stops a driver going in twice and a third car for a team, and lets a place be changed', () => {
    const three = season([race('7a', [3, 2, 1])], people([[0], [0], [0], [0]])); three.seats['7a'].d2 = 't0';
    let p = put(three, put(three, {}, '7a', 0, 'd0'), '7a', 1, 'd1');
    expect(blocked(three, p, '7a', 'd2')).toBe('team'); expect(put(three, p, '7a', 2, 'd2')).toBe(p); expect(put(three, p, '7a', 2, 'd0')).toBe(p);
    expect(blocked(three, p, '7a', 'nobody')).toBe('absent'); expect(blocked(three, p, '7a', 'constructor')).toBe('absent');
    p = put(three, p, '7a', 1, 'd2'); expect(p['7a']).toEqual(['d0', 'd2', null]);
    expect(put(three, put(three, p, '7a', 0, null), '7a', 1, null)).toEqual({});
  });
  it('fills what is left in order', () => { expect(fill(s, put(s, {}, '7a', 1, 'd5'), '7a', ['d0', 'd1', 'd2'])['7a']).toEqual(['d0', 'd5', 'd1']); });
});

describe('links', () => {
  const s = season([race('7a', [20, 16, 13]), race('8b', [10, 8])], people([[10], [8], [6], [4]]));
  const boards: Board[] = [{ ...s, id: 'L1', done: ['6a'] }, { ...s, id: 'L2', done: [] }];
  const picks = { L1: put(s, put(s, {}, '7a', 1, 'd2'), '8b', 0, 'd0'), L2: put(s, {}, '7a', 0, 'd1') };
  it('come back as they went, gaps included', () => {
    for (const league of ['L1', 'L2'] as const) for (const side of ['drivers', 'teams'] as const) {
      const link = encode(5, boards, { league, side, picks });
      expect(link).toMatch(/^#p1\.5\.[12][dt](\.[12]-\d+[a-z]-[0-9A-Za-z_]+)+$/);
      expect(decode(link, 5, boards)).toEqual({ league, side, picks, run: [], lost: 0, problem: null });
    }
    const none = { L1: {}, L2: {} };
    expect(encode(5, boards, { league: 'L1', side: 'drivers', picks: none })).toBe(''); expect(encode(5, boards, { league: 'L2', side: 'drivers', picks: none })).toBe('#L2');
    expect(decode('#L2', 5, boards).league).toBe('L2'); expect(decode('#p1.5.2t', 5, boards)).toMatchObject({ league: 'L2', side: 'teams' });
  });
  it('drop rounds that have been run and drivers who no longer fit, and say so', () => {
    const later: Board[] = [{ ...boards[0], races: s.races.slice(1), done: ['6a', '7a'] }, boards[1]];
    expect(decode(encode(5, boards, { league: 'L1', side: 'drivers', picks }), 5, later)).toMatchObject({ run: [7], picks: { L1: { '8b': ['d0', null] } } });
    const gone: Board[] = [{ ...boards[0], seats: { ...s.seats, '8b': { d1: 't0' } } }, boards[1]];
    expect(decode(encode(5, boards, { league: 'L1', side: 'drivers', picks }), 5, gone)).toMatchObject({ lost: 1, picks: { L1: { '7a': [null, 'd2', null] } } });
    expect(decode('#p1.4.1d.1-7a-aaaa', 5, boards)).toMatchObject({ problem: 'season', picks: { L1: {}, L2: {} } });
    // Everyone in the same team now: only two of them keep their place.
    const merged: Board = { ...boards[0], seats: { ...s.seats, '7a': { d0: 't0', d1: 't0', d2: 't0', d3: 't0' } } };
    expect(decode(`#p1.5.1d.1-7a-${code('d0')}${code('d1')}${code('d2')}`, 5, [merged])).toMatchObject({ lost: 1, picks: { L1: { '7a': ['d0', 'd1', null] } } });
  });
  it('survive rubbish', () => {
    const d = code('d1');
    for (const bad of ['#', '#p1', '#p1.', '#p1.5', '#p1.5.3x', '#p9.5.1d', `#p1.5.1d.1-7a-${d}${d}`, `#p1.5.1d.1-7a-${d}______________${d}`, '#p1.5.1d.1-__proto__-aaaa', '#p1.5.1d.1-999z-aaaa', '#p1.5.1d.1-7a-abc', '#<img src=x onerror=alert(1)>', '#p1.5.1d.1-7a-<b>x', '#%00%ff', `#p1.5.1d${'.1-7a-aaaa'.repeat(3000)}`, '#constructor']) {
      const r = decode(bad, 5, boards);
      for (const l of ['L1', 'L2'] as const) for (const [id, line] of Object.entries(r.picks[l])) { expect(s.races.some((x) => x.id === id)).toBe(true); expect(line.every((x) => x === null || /^d\d$/.test(x))).toBe(true); expect(new Set(line.filter(Boolean)).size).toBe(line.filter(Boolean).length); }
    }
    expect(decode(`#p1.5.1d.1-7a-${d}${d}`, 5, boards)).toMatchObject({ lost: 1, picks: { L1: { '7a': ['d1', null, null] } } });
    expect(decode(`#p1.5.1d.1-7a-${d}.1-7a-${code('d2')}`, 5, boards)).toMatchObject({ lost: 1, picks: { L1: { '7a': ['d1', null, null] } } }); // the same race twice
  });
});

// ---------- From the workbook to the page ----------
type Opts = Parameters<typeof workbook>[0];
async function load(opts: Opts, edit: (b: Record<string, string>) => void = () => {}) {
  const book: Record<string, string> = workbook(opts); edit(book);
  const src = await import('node:fs').then((f) => f.readFileSync('src/lib/sheet.ts', 'utf8'));
  vi.resetModules();
  vi.stubGlobal('fetch', async (u: string) => { const gid = /gid=(\d+)/.exec(String(u))?.[1], name = [...src.matchAll(/(\w+): (\d{6,})/g)].find((m) => m[2] === gid)?.[1]; return book[name ?? ''] ? new Response(book[name!]) : new Response('', { status: 404 }); });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  return { data: await import('../src/lib/title/data'), sheet: await import('../src/lib/sheet') };
}
const view = (leagues: TitleLeague[], x: Partial<State> = {}): [Data, State] => [{ season: 5, leagues, teams: {}, provisional: null }, { league: 'L1', side: 'drivers', picks: { L1: {}, L2: {} }, race: '', at: 0, who: '', more: false, rest: true, ...x }];
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });
beforeAll(() => { process.env.TZ = 'UTC'; });

describe('from the sheet', () => {
  it('starts from the same totals as the Standings page and knows what is left', async () => {
    const { data, sheet } = await load({ rounds: 6 }), leagues = await data.getTitle();
    expect(leagues.map((l) => l.id)).toEqual(['L1', 'L2']);
    for (const l of leagues) {
      const page = (await (l.id === 'L1' ? sheet.getLeague1() : sheet.getLeague2()))!, results = (await sheet.getResults())![l.id];
      for (const d of page.drivers) expect(l.drivers.find((x) => x.name === d.name)!.pts).toBe(d.pts);
      for (const t of page.teams) expect(l.teams.find((x) => x.name === t.name)!.pts).toBe(t.pts);
      expect(l.races.map((r) => r.id)).toEqual(['7a', '8a', '8b', '9a', '10a']); expect(l.races.map((r) => r.label)).toEqual(['', 'Sprint 1', 'Sprint 2', '', '']);
      expect(l.races[0].points).toEqual(FEATURE); expect(l.races[1].points).toEqual(SPRINT); expect(pointsLeft(l, 'drivers')).toBe(80);
      expect(l.after).toEqual({ round: 6, track: 'Silverstone' }); expect(l.busy).toBeNull();
      // Wins: every race on the Results tab, both sprints of a sprint round included.
      const won = results.flatMap((r) => r.sessions.map((s) => s.rows[0].name));
      expect(won).toHaveLength(8); expect(l.drivers.reduce((n, d) => n + d.wins, 0)).toBe(8); expect(l.teams.reduce((n, t) => n + t.wins, 0)).toBe(8);
      for (const d of l.drivers) expect(d.wins).toBe(won.filter((w) => w === d.name).length);
      expect(new Set(l.drivers.map((d) => d.key)).size).toBe(l.drivers.length); expect(new Set(l.drivers.map((d) => code(d.key))).size).toBe(l.drivers.length);
      for (const r of l.races) for (const t of Object.values(l.seats[r.id])) expect(t === '' || l.teams.some((x) => x.key === t)).toBe(true);
    }
  });
  it('moves on by itself: half a sprint round, the last round, the end, and before the start', async () => {
    const at = async (o: Opts) => { const { data } = await load(o); return (await data.getTitle())[0]; };
    expect((await at({ rounds: 7, half: true })).races.map((r) => r.id)).toEqual(['8b', '9a', '10a']);
    const end = await at({ rounds: 10 });
    expect(end.races).toEqual([]);
    const done = render(...view([end])); expect(done.places + done.pool + done.needs).toBe(''); expect(done.head).toContain('Season 5 is over'); expect(done.head).toMatch(/is champion|are level/); expect(done.table).toContain('Champion');
    const start = await at({ rounds: 0 });
    expect(start.races).toHaveLength(13); const early = render(...view([start])); expect(early.head).toContain('Before the first round'); expect(early.head).toContain('Every driver can still win'); expect(early.table).not.toContain('NaN');
  });
  it('calls nobody champion or out while a round is still being typed in', async () => {
    const { data } = await load({ rounds: 9 }, (b) => { b.l1Results = b.l1Results.split('\n').map((r, i) => { if (i < 2) return r; const c = r.split(','); if (c[c.length - 2] !== '4') c[c.length - 2] = ''; return c.join(','); }).join('\n'); });
    const [l] = await data.getTitle(), html = render(...view([l]));
    expect(l.busy).toBe(9); expect(html.head).toContain('Round 9 is still going in'); expect(html.table).not.toMatch(/Champion|Can&#39;t win/); expect(html.needs).toBe('');
  });
  it('shows nothing made up when a tab is missing', async () => {
    const { data } = await load({}, (b) => { delete b.points; }); expect(await data.getTitle()).toEqual([]);
    const two = await load({}, (b) => { delete b.l2Standings; }); expect((await two.data.getTitle()).map((l) => l.id)).toEqual(['L1']);
  });
  it('drops a round that was called off, and counts one the sheet does not have yet at its most', async () => {
    const { data } = await load({}), card = (round: number, scored: boolean) => ({ round, track: 'X', session: 'FEATURE', sprint: false, scored, cars: scored ? 20 : 0, won: scored });
    const scale = { feature: [NaN, ...FEATURE], sprint: [NaN, ...SPRINT, 0, 0] }, days = [1, 2, 3, 4].map((n) => ({ round: n, date: `2027-01-0${n}`, track: 'X' }));
    const x = data.racesLeft([card(1, true), card(2, false), card(3, true)], scale, days, '2027-01-03');
    expect(x.done).toEqual(['1a', '2a', '3a']); expect(x.races).toEqual([{ id: '4a', round: 4, track: 'X', label: '', soon: true, points: FEATURE.map((p, i) => Math.max(p, 2 * SPRINT[i])) }]);
    // On the Results tab but not in the totals yet: still to be counted.
    expect(data.racesLeft([card(1, true), { ...card(2, true), scored: false }], scale, [], '2027-01-03').races.map((r) => r.id)).toEqual(['2a']);
    expect(data.racesLeft([card(1, true), card(2, false), card(3, true)], scale, [{ round: 2, date: '2027-02-01', track: 'X' }], '2027-01-03').races.map((r) => r.id)).toEqual(['2a']);
  });
  it("puts a driver in the right team, and keeps out people who can't race", async () => {
    const { data } = await load({}), dr = (name: string, team: string, pts: number, round: (number | null)[]) => ({ pos: 1, name, team, pts, color: '#000', rounds: round.map((p, i) => ({ round: i + 1, track: 'X', pts: p, ran: p !== null })) });
    const row = (name: string, team: string, pos: number) => ({ pos, name, team, points: 0, status: 'classified' as const, color: '' }), deal = (driver: string, team: string, league: 'L1' | 'L2', role: any, more = {}) => ({ id: driver + team, driver, team, league, role, signed: '2026-09-01', until: 5, clause: null, status: 'active' as const, ...more });
    // Mover won round 1 for Mantis GP and drives for K2 Vortex now: the Results tab only knows his new team.
    const l = data.buildLeague({
      id: 'L2', season: 5, today: '2027-01-01', scale: { feature: [0, 20, 16], sprint: [0, 10, 8] }, calendar: [{ round: 1, date: '2026-10-31' }, { round: 2, date: '2027-01-09' }],
      league: { drivers: [dr('Mover', 'K2 Vortex', 20, [20, null]), dr('Second', 'Maier GP', 16, [16, null]), dr('Up Now', 'VSDDA', 0, [0, null]), dr('Banned', 'VSDDA', 0, [0, null])], teams: [{ pos: 1, name: 'Mantis GP', pts: 20, color: '', rounds: [{ round: 1, track: 'X', pts: 20 }] }, { pos: 2, name: 'Maier GP', pts: 16, color: '', rounds: [{ round: 1, track: 'X', pts: 16 }] }, { pos: 3, name: 'K2 Vortex', pts: 0, color: '', rounds: [{ round: 1, track: 'X', pts: 0 }] }] },
      cards: [{ round: 1, track: 'X', session: 'FEATURE', sprint: false, scored: true, cars: 4, won: true }, { round: 2, track: 'Y', session: 'FEATURE', sprint: false, scored: false, cars: 0, won: false }],
      results: [{ round: 1, track: 'X', sessions: [{ session: 'FEATURE', rows: [row('Mover', 'K2 Vortex', 1), row('Second', 'Maier GP', 2)] }] }],
      contracts: [deal('Mover', 'K2 Vortex', 'L2', 'main'), deal('Up Now', 'KV Group', 'L1', 'main'), deal('New Reserve', 'Maier GP', 'L2', 'reserve'), deal('Rumour', 'Maier GP', 'L2', 'main', { status: 'rumoured' }), deal('Stand In', 'Mantis GP', 'L2', 'one-off', { until: undefined, rounds: [2] })],
      lineups: { season: 5, rounds: { 2: { L2: { teams: { 'Mantis GP': { drivers: [{ name: 'Second' }], by: '', at: '' } } } } }, bans: [{ name: 'Banned', league: 'L2', round: 2, kind: 'race', by: '' }] },
    });
    expect(l.seats['2a']).toEqual({ mover: 'k2 vortex', second: 'mantis gp', 'new-reserve': 'maier gp', 'stand-in': 'mantis gp' });
    expect(l.others['2a']).toEqual(['new-reserve']);
    expect(Object.fromEntries(l.teams.map((t) => [t.name, t.wins]))).toEqual({ 'Mantis GP': 1, 'Maier GP': 0, 'K2 Vortex': 0, VSDDA: 0 });
    expect(l.drivers.find((d) => d.key === 'mover')).toMatchObject({ pts: 20, wins: 1 });
  });
});

describe('the page', () => {
  const evil = '<img src=x onerror=alert(1)>"\'&', s = season([race('9a', [20, 16, 13]), race('10a', [20, 16, 13])], people([[90, 3], [70], [55], [0]])); s.drivers[1].name = evil; s.races[0].track = evil;
  const l: TitleLeague = { ...s, id: 'L1', done: [], name: 'League 1', color: '#ff0000', others: { '9a': ['d3'], '10a': [] }, teamOf: {}, colors: {}, after: { round: 8, track: 'Spa' }, busy: null };
  it('escapes names from the sheet everywhere', () => {
    for (const side of ['drivers', 'teams'] as const) for (const picks of [{}, put(l, {}, '9a', 0, 'd1')]) {
      const html = Object.values(render(...view([{ ...l, teams: l.teams.map((t) => ({ ...t, name: evil })) }], { side, picks: { L1: picks, L2: {} }, more: true, who: side === 'drivers' ? 'd1' : 't0' }))).join('');
      expect(html).not.toContain('<img src=x'); expect(html).not.toMatch(/aria-label="[^"]*"[^ >]/); expect(html).toContain('&#60;img');
    }
  });
  it('says what it takes in plain words', () => {
    const say = (k: string, picks: Picks = {}, side: Side = 'drivers') => explain(needs(s, side, picks, k)!, side);
    s.drivers[1].name = 'Bo'; s.races[0].track = 'Imola';
    expect(say('d0')).toEqual(['Driver 0 wins the title by finishing 3rd or better in both races left, whatever anyone else does.', 'Scoring more than 20 points from the races left is enough too.', 'Driver 0 can win it at Round 9, Imola, by leaving with a lead of more than 20 points. The lead is 20 now.']);
    expect(say('d1')).toEqual(["Bo needs help. Even winning both races left isn't sure to be enough.", 'Bo would also need Driver 0 to score less than 20 points from the races left.']);
    expect(say('d2')).toEqual(["Driver 2 needs help. Even winning both races left isn't sure to be enough.", 'Driver 2 would also need Driver 0 to score less than 5 points and Bo no more than 25 points from the races left.']);
    expect(say('d3')).toEqual(["Driver 3 can't win the title. Driver 0 is 90 points ahead and only 40 are left."]);
    expect(say('d0', put(s, {}, '9a', 0, 'd0'))).toEqual(['Driver 0 has won the title. Nobody can catch 110 points.']);
    const end = (rows: [number, number?][], races: Race[] = []) => (k: string) => explain(needs(season(races, people(rows)), 'drivers', {}, k)!, 'drivers')[0];
    expect(end([[50, 2], [50, 2]])('d0')).toBe('Driver 0 and Driver 1 finish level on points and wins.');
    expect(end([[50, 2], [50, 1]])('d1')).toBe("Driver 1 can't win the title. Driver 0 has the same points and more wins.");
    const last = [race('10a', [20, 16])];
    expect(end([[50, 1], [30]], last)('d0')).toBe('Nobody can pass Driver 0 any more. The best Driver 1 can do is draw level on points and wins.');
    expect(end([[50, 1], [30]], last)('d1')).toBe('The best Driver 1 can do is draw level with Driver 0 on points and wins.');
    expect(end([[50, 2], [30]], last)('d1')).toBe("Driver 1 can't win the title. The best result left only draws level with Driver 0 on points, and Driver 0 would have more wins.");
    expect(end([[50], [30]], last)('d0')).toBe('Driver 0 wins the title by finishing 2nd or better in the last race, whatever anyone else does.');
    for (const k of ['d0', 'd1', 'd2', 'd3']) expect(say(k).join()).not.toMatch(/—|undefined|NaN/);
  });
});
