// Paddock Market: what each pick means, how picks are priced together, and the books under hundreds of random moves.
import { describe, expect, it } from 'vitest';
import { memory } from './helpers/market';
import { Book } from '../contracts-bot/src/market-book';
import { random, simulate, winChances, podiumChances } from '../src/lib/market/pricing';
import { against, drawn, oddsOf, outcome, parseLeg, price, returns, settle, type Crew, type Facts, type Option, type Sims } from '../src/lib/market/markets';
import { champions, playSeason, shares } from '../src/lib/market/titles';
import { findKey, roundsFrom } from '../src/lib/market/data';
import { parseCsv } from '../src/lib/sheet';

const S = { minPrice: 0.01, maxPrice: 0.95, maxPicks: 5 };
const F: Facts = { races: { 'L1.0': { place: { ann: 1, bob: 2, cat: 4, dan: 'DNF', eve: 'DNF' }, before: ['bob'] }, 'L2.0': { off: true } }, titles: { L1: { driver: 'ann', team: 'red-team' } } };

describe('what a pick means', () => {
  it.each([['L1.0:win:ann', 'won'], ['L1.0:win:bob', 'lost'], ['L1.0:win:zed', 'void'], ['L1.0:pod:bob', 'won'], ['L1.0:pod:cat', 'lost'], ['L1.0:pod:dan', 'lost'], ['L1.0:out:dan', 'won'], ['L1.0:h2h:ann:bob', 'won'], ['L1.0:h2h:dan:ann', 'lost'], ['L1.0:h2h:cat:dan', 'won'],
    ['L1.0:h2h:dan:eve', 'void'], ['L1.0:h2h:ann:zed', 'void'], ['L1.0:new:y', 'won'], ['L1.0:new:n', 'lost'], ['L1.0:ret:y:2', 'won'], ['L1.0:ret:y:3', 'lost'], ['L1.0:ret:n:3', 'won'], ['L1.0:dbl:y:ann:cat', 'won'], ['L1.0:dbl:y:ann:dan', 'lost'], ['L1.0:dbl:n:ann:dan', 'won'],
    ['L2.0:win:ann', 'void'], ['L1.1:win:ann', null], ['L1.T:drv:ann', 'won'], ['L1.T:drv:bob', 'lost'], ['L1.T:team:red-team', 'won'], ['L2.T:drv:ann', null]])('%s is %s', (id, want) => expect(outcome(id, F)).toBe(want));
  it('turns away ids that are not picks', () => { for (const id of ['', 'L3.0:win:a', 'L1.0:win:', 'L1.0:win:A', "L1.0:win:a' OR 1=1", 'L1.0:nope:a']) expect(parseLeg(id)).toBeNull(); });
  it('settles a parlay: one lost pick loses it, void picks drop out, nothing is paid while one is still to come', () => {
    const b = (legs: string[]) => settle({ legs, stake: 100, sub: { 1: 200, 2: 300, 3: 550 } }, F);
    expect(b(['L1.0:win:ann', 'L1.0:pod:bob'])).toMatchObject({ status: 'won', pay: 550 }); expect(b(['L1.0:win:ann', 'L1.0:win:zed'])).toMatchObject({ status: 'won', pay: 200 }); expect(b(['L2.0:win:x', 'L1.0:pod:bob'])).toMatchObject({ status: 'won', pay: 300 });
    expect(b(['L2.0:win:x', 'L1.0:pod:zed'])).toMatchObject({ status: 'void', pay: 100 }); expect(b(['L1.0:win:bob', 'L2.T:drv:ann'])).toMatchObject({ status: 'lost', pay: 0 }); expect(b(['L1.0:win:ann', 'L2.T:drv:ann'])).toMatchObject({ status: 'open', pay: 0 });
  });
  it('reads a Results tab: DNS and blanks did not start, anything odd is a retirement', () => {
    const r = roundsFrom(parseCsv('DRIVER,TEAM,R1 Bahrain,R2 Miami,,x\n,,FEATURE,SPRINT 1,SPRINT 2,\nAnn A,T,1,2,DNF,\nBob B,T,DNS,,DSQ,\nCy C,T,2*,-,1,'));
    expect(r.map((x) => x.races.map((y) => [y.kind, Object.fromEntries(y.cars.map((c) => [c.key, c.place]))]))).toEqual([[['feature', { 'ann-a': 1, 'cy-c': 2 }]], [['sprint', { 'ann-a': 2 }], ['sprint', { 'ann-a': 'DNF', 'bob-b': 'DNF', 'cy-c': 1 }]]]);
  });
  it('finds a driver the workbook spells a little differently, but never guesses between two', () => {
    const k = new Map([['church-ortiz', 'Church Ortiz'], ['petar-prentic', 'Petar Prentić'], ['jon-smith', 'Jon Smith'], ['joe-smith', 'Joe Smith']]);
    expect(findKey('Petar Prentic', k)).toBe('petar-prentic'); expect(findKey('Chuck Ortiz', k)).toBe('church-ortiz'); expect(findKey('Joi Smith', k)).toBe('joi-smith'); expect(findKey('New Person', k)).toBe('new-person');
  });
});

describe('season champions', () => {
  const c = (...l: [string, number, number][]) => champions(l.map(([key, pts, wins]) => ({ key, pts, wins }))).map((x) => x.key);
  it('most points, then most wins, then nobody can say', () => { expect(c(['a', 100, 0], ['b', 99.5, 9])).toEqual(['a']); expect(c(['a', 100, 1], ['b', 100, 3], ['c', 100, 2])).toEqual(['b']); expect(c(['a', 100, 3], ['b', 100, 3], ['c', 90, 5])).toEqual(['a', 'b']); });
  it('the simulation follows the same rule, for drivers and teams', () => {
    const run = (wa: number, wb: number) => { const r = playSeason({ racers: [['a', wa], ['b', wb]].map(([key, wins]) => ({ key: String(key), team: `t${key}`, pts: 50, wins: Number(wins), score: 0, starts: 1 })), teams: { ta: 50, tb: 50 }, teamWins: { ta: wa, tb: wb }, races: [], scale: { feature: [], sprint: [] }, front: 1.5, outs: { rate: 0.1, tight: 8 }, n: 4000, seed: 1 }); return [shares(r.drivers, r.driver).get('b')!, shares(r.teams, r.team).get('tb')!]; };
    expect(run(2, 3)).toEqual([1, 1]); expect(run(3, 2)).toEqual([0, 0]); for (const v of run(3, 3)) expect(Math.abs(v - 0.5)).toBeLessThan(0.05);
  });
});

describe('pricing picks together', () => {
  const names = ['ann', 'bob', 'cat', 'dan', 'eve', 'fay', 'gus', 'hal'], sc = [1.2, 0.9, 0.4, 0.2, 0, -0.2, -0.6, -1], n = 20_000, sims: Sims = { n, races: { 'L1.0': simulate(names, sc, 1.5, { rate: 0.12, tight: 8 }, n, random(3)), 'L2.0': simulate(names, sc, 1.5, { rate: 0.12, tight: 8 }, n, random(4)) }, seasons: {}, before: { 'L1.0': ['ann'] } };
  const o = (id: string): Option => { const d = drawn(id, sims)!, l = parseLeg(id)!; let w = 0, a = 0; for (const v of d) if (v !== 2) { a++; w += v; } const q = l.kind === 'win' ? winChances(sc, 1.5)[names.indexOf(l.who[0])] : l.kind === 'pod' ? podiumChances(sc, 1.5)[names.indexOf(l.who[0])] : w / a; return { id, label: id, short: id, q }; };
  const p = (...ids: string[]) => price(ids.map(o), sims, S), q = (...ids: string[]) => { const r = p(...ids); if (!r.ok) throw new Error(r.error); return r.q; };
  it('picks that go together pay less than multiplying them would', () => { const joint = q('L1.0:win:ann', 'L1.0:h2h:bob:cat'), a = q('L1.0:win:ann'), b = q('L1.0:h2h:bob:cat'); expect(joint).toBeLessThan(Math.min(a, b)); const nice = q('L1.0:pod:cat', 'L1.0:h2h:cat:ann'); expect(nice).toBeGreaterThan(q('L1.0:pod:cat') * q('L1.0:h2h:cat:ann') * 1.3); });
  it('picks from different races multiply', () => expect(q('L1.0:win:ann', 'L2.0:win:ann')).toBeCloseTo(q('L1.0:win:ann') * q('L2.0:win:ann'), 2));
  it.each([[['L1.0:win:ann', 'L1.0:win:bob'], /can't all/], [['L1.0:h2h:ann:bob', 'L1.0:h2h:bob:ann'], /can't all/], [['L1.0:win:ann', 'L1.0:out:ann'], /can't all/], [['L1.0:win:bob', 'L1.0:h2h:ann:bob'], /can't all/], [['L1.0:pod:ann', 'L1.0:pod:bob', 'L1.0:pod:cat', 'L1.0:pod:dan'], /can't all/], [['L1.0:h2h:ann:bob', 'L1.0:h2h:bob:cat', 'L1.0:h2h:cat:ann'], /can't all/], [['L1.0:new:y', 'L1.0:win:ann'], /can't all/],
    [['L1.0:win:ann', 'L1.0:pod:ann'], /adds nothing/], [['L1.0:win:ann', 'L1.0:h2h:ann:bob'], /adds nothing/], [['L1.0:win:ann', 'L1.0:win:ann'], /twice/], [['L1.0:win:gus', 'L2.0:win:gus'], /too long a shot/], [['L1.0:win:nobody'], null]] as [string[], RegExp | null][])('refuses %j', (ids, why) => { if (!why) { expect(drawn(ids[0], sims)).toBeNull(); return; } const r = p(...ids); expect(r.ok).toBe(false); if (!r.ok) expect(r.error).toMatch(why); });
  it('refuses six picks, and prices what is left if one drops out no higher than the whole', () => { expect(p('L1.0:pod:ann', 'L1.0:pod:bob', 'L2.0:pod:ann', 'L2.0:pod:bob', 'L1.0:ret:n:3', 'L2.0:ret:n:3').ok).toBe(false); const r = p('L1.0:win:ann', 'L2.0:pod:bob', 'L1.0:ret:n:2'); expect(r.ok).toBe(true); if (r.ok) { for (const [m, x] of Object.entries(r.sub)) expect(x, m).toBeLessThanOrEqual(r.odds); expect(Object.keys(r.sub).length).toBe(7); } });
  it('a fair price: over many simulated rounds the market neither wins nor loses much', () => {
    // Bets priced on one set of runs, settled on another.
    const other = simulate(names, sc, 1.5, { rate: 0.12, tight: 8 }, n, random(99)), two: Sims = { ...sims, races: { ...sims.races, 'L1.0': other } };
    for (const ids of [['L1.0:win:ann'], ['L1.0:win:ann', 'L1.0:h2h:bob:cat'], ['L1.0:pod:ann', 'L1.0:pod:bob'], ['L1.0:pod:cat', 'L1.0:h2h:dan:eve', 'L1.0:ret:n:2']]) { const r = p(...ids); if (!r.ok) throw new Error(r.error); const d = ids.map((i) => drawn(i, two)!); let back = 0; for (let i = 0; i < n; i++) { const res = d.map((x) => x[i]); if (res.includes(0)) continue; const mask = res.reduce((m, v, j) => (v === 1 ? m | (1 << j) : m), 0); back += mask ? r.sub[mask] / 100 : 1; } expect(back / n).toBeGreaterThan(0.93); expect(back / n).toBeLessThan(1.07); }
  });
  it('keeps to the limits', () => { expect(oddsOf(0.0001, S)).toBe(10_000); expect(oddsOf(0.999, S)).toBe(105); expect(returns(100, oddsOf(0.24, S))).toBe(417); });
});

describe('drivers and their own races', () => {
  const c = (over: Partial<Crew> = {}): Crew => ({ keys: ['ann', 'bob'], teams: ['Red Team'], racing: (r) => (r.startsWith('L1.0') ? ['ann', 'bob'] : []), ...over });
  const bad = (...legs: string[]) => against(legs, c(), true) !== null;
  it('refuses everything that pays when they or their team do badly', () => {
    for (const l of ['L1.0:h2h:cat:ann', 'L1.0:h2h:cat:bob', 'L1.0:h2h:ann:bob', 'L1.0:h2h:bob:ann', 'L1.0:out:ann', 'L1.0:out:bob', 'L1.0:dbl:n:ann:bob', 'L1.0:ret:y:3']) { expect(bad(l), l).toBe(true); expect(bad('L2.0:win:zed', l), l).toBe(true); }
    expect(bad('L1.0:pod:cat', 'L1.0:pod:dan', 'L1.0:win:eve')).toBe(true); expect(bad('rubbish')).toBe(true);
  });
  it('allows backing themselves, their team, rivals, and other races', () => { for (const l of ['L1.0:win:ann', 'L1.0:pod:bob', 'L1.0:h2h:ann:cat', 'L1.0:dbl:y:ann:bob', 'L1.0:ret:n:3', 'L1.0:win:cat', 'L1.T:drv:cat', 'L2.0:ret:y:3', 'L2.0:h2h:cat:dan']) expect(bad(l), l).toBe(false); expect(bad('L1.0:pod:cat', 'L1.0:pod:dan')).toBe(false); });
  it('can refuse rivals too, with one setting', () => { for (const l of ['L1.0:win:cat', 'L1.0:pod:cat', 'L1.T:drv:cat', 'L1.T:team:blue-team']) expect(against([l], c(), false), l).not.toBeNull(); for (const l of ['L1.0:win:ann', 'L1.T:team:red-team', 'L2.0:win:cat']) expect(against([l], c(), false), l).toBeNull(); });
  it('leaves everyone else alone', () => expect(against(['L1.0:h2h:cat:ann', 'L1.0:ret:y:3'], c({ keys: [], teams: [], racing: () => [] }), false)).toBeNull());
});

describe('the books', () => {
  it('stay right through hundreds of random moves', { timeout: 20_000 }, () => {
    for (let seed = 1; seed <= 4; seed++) {
      const r = random(seed), pick = <T>(l: T[]) => l[Math.floor(r() * l.length)], db = memory(), b = new Book(db, { roundCoins: 250, minStake: 10, maxStake: 500, maxBetsPerRound: 40 }), who = ['a', 'b', 'c', 'd', 'e', 'f'], drivers = ['ann', 'bob', 'cat', 'dan'];
      const facts = new Map<number, Facts>(), given = new Map<string, number>(); let now = 0, round = 1, keys: string[] = [];
      const factsOf = (n: number): Facts => facts.get(n) ?? { races: {}, titles: {} };
      const result = (): Facts => { const o = [...drivers].sort(() => r() - 0.5), out = r() < 0.2 ? { off: true as const } : { place: Object.fromEntries(o.slice(r() < 0.3 ? 1 : 0).map((d, i) => [d, i + 1])), before: [] }; return { races: { 'L1.0': out, 'L2.0': { off: true } }, titles: {} }; };
      for (let step = 0; step < 450; step++) {
        now++; const x = r(), u = pick(who);
        if (x < 0.05) { round++; b.grantAll('s', round, now); if (r() < 0.5) b.grantAll('s', round, now); }
        else if (x < 0.15) b.join('s', u, u, r() < 0.8 ? round : null, now);
        else if (x < 0.75) { const again = keys.length && r() < 0.25, key = again ? pick(keys) : `k${step}`; keys.push(key); const two = r() < 0.4, legs = [`L1.0:win:${pick(drivers)}`, ...(two ? [`L2.0:win:${pick(drivers)}`] : [])].map((id) => ({ id, label: id })); const before = b.balance('s', u), bets = b.bets('s', { user: u }).length, res = b.place('s', { user: u, name: u, round, key, legs, stake: Math.floor(r() * 300) - 20, odds: two ? 900 : 400, q: 0.25, sub: two ? { 1: 400, 2: 300, 3: 900 } : { 1: 400 }, source: 'site' }, now); if (!res.ok || res.again) { expect(b.balance('s', u)).toBe(before); expect(b.bets('s', { user: u }).length).toBe(bets); } }
        else if (x < 0.95) { const n = 1 + Math.floor(r() * round); facts.set(n, result()); b.settleAll('s', factsOf, now, n); const lines = db.exec('SELECT COUNT(*) AS n FROM ledger')[0].n; expect(b.settleAll('s', factsOf, now, n)).toEqual([]); expect(db.exec('SELECT COUNT(*) AS n FROM ledger')[0].n - lines).toBeLessThanOrEqual(b.bets('s').length); }
        else { const o = b.bets('s', { status: 'open' }); if (o.length) b.refund(pick(o), 'test', now); }
        expect(b.audit('s')).toEqual([]); for (const w of who) expect(b.balance('s', w)).toBeGreaterThanOrEqual(0);
      }
      // Coins only ever come from rounds and bets.
      for (const w of who) { const sum = db.exec('SELECT COALESCE(SUM(amount), 0) AS n FROM ledger WHERE user = ?', w)[0].n; expect(sum).toBe(b.balance('s', w)); const rounds = db.exec("SELECT COUNT(*) AS n FROM ledger WHERE user = ? AND kind = 'round'", w)[0].n; expect(rounds).toBeLessThanOrEqual(round); given.set(w, rounds * 250); }
    }
  });
  it('writes off what someone no longer has, and never pays twice when it is put back', () => {
    const db = memory(), b = new Book(db, { roundCoins: 250, minStake: 10, maxStake: 500, maxBetsPerRound: 40 }), f = (w: string): (() => Facts) => () => ({ races: { 'L1.0': { place: { ann: w === 'ann' ? 1 : 2, bob: w === 'bob' ? 1 : 2 }, before: [] } }, titles: {} });
    b.join('s', 'u', 'U', 1, 1); const put = (round: number, key: string, stake: number) => b.place('s', { user: 'u', name: 'U', round, key, legs: [{ id: 'L1.0:win:ann', label: 'x' }], stake, odds: 200, q: 0.5, sub: { 1: 200 }, source: 'site' }, 1);
    put(1, 'one', 250); b.settleAll('s', f('ann'), 2, 1); expect(b.balance('s', 'u')).toBe(500); put(2, 'two', 400);
    b.settleAll('s', (n) => (n === 1 ? f('bob')() : { races: {}, titles: {} }), 3, 1); expect(b.balance('s', 'u')).toBe(0); expect(db.exec("SELECT note FROM ledger WHERE kind = 'correction'")).toEqual([{ note: '400 written off' }]);
    b.settleAll('s', (n) => (n === 1 ? f('ann')() : { races: {}, titles: {} }), 4, 1); expect(b.balance('s', 'u')).toBe(100); expect(b.audit('s')).toEqual([]);
  });
});
