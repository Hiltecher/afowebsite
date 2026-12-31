// What people read once a round is over: the results, what they won or lost, and how long is left. It has to match what they were paid by.
import { beforeEach, describe, expect, it } from 'vitest';
import { cars, keyOf, lineups, person, real, World } from './helpers/market';
import { call, type Engine } from '../contracts-bot/src/market';
import { overall, PARLAY_RULE, parlayWhy, timeLeft, type Over } from '../src/lib/market/words';

const HOUR = 3600_000, S = 1000, M = 60 * S, D = 24 * HOUR;
let w: World, e: Engine, n = 0;
const hours = async (h: number) => { for (let i = 0; i < h; i++) { w.time += HOUR; await e.tick(); } };
const put = (id: string, legs: string[], stake: number) => { const q = e.quote({ id, name: id }, legs); return (q.ok ? e.bet({ id, name: id }, { legs, stake, odds: q.odds, key: `results-key-${++n}`, source: 'site' }) : q) as any; };
const league = (l: string, b: any = e.board()) => b.leagues.find((x: any) => x.league === l);
const res = () => e.board().results!;
const me = (id: string) => e.me({ id, name: id });
const results = () => { w.book.rounds[2] = { L1: real(2, 'L1').map((r) => ({ ...r.results })), L2: real(2, 'L2').map((r) => ({ ...r.results })) }; };
const pay = async () => { w.at('2026-11-14T20:00:00Z'); await e.tick(); w.at('2026-11-16T00:30:00Z'); await e.tick(); await hours(3); };
beforeEach(async () => { w = new World(); e = w.engine(); w.at('2026-11-09T18:01:00Z'); await e.tick(); });

describe('the results people see', () => {
  it('shows nothing before a round is paid, then the top ten, retirements and non-starters of every race', async () => {
    results(); const away = Object.keys(w.book.rounds[2].L1[0]).filter((k) => k in w.book.rounds[2].L1[1]).at(-1)!; delete w.book.rounds[2].L1[0][away];
    expect(res()).toBeNull(); w.at('2026-11-15T22:00:00Z'); await e.tick(); expect(league('L1').state).toBe('locked'); expect(res()).toBeNull(); // in the workbook, but not final
    await hours(6); const r = res(); expect(r).toMatchObject({ round: 2, track: 'Miami' }); expect(r.leagues.map((l) => [l.league, l.races.length])).toEqual([['L1', 2], ['L2', 2]]);
    for (const l of r.leagues) l.races.forEach((x, i) => {
      const was = w.book.rounds[2][l.league][i], key = keyOf;
      expect(x.top.map((c) => [c.place, key(c.name)])).toEqual(Object.entries(was).filter(([, p]) => typeof p === 'number' && p <= 10).sort((a, b) => (a[1] as number) - (b[1] as number)).map(([k, p]) => [p, key(k)]));
      expect(x.top.every((c) => c.team && c.name !== c.name.toLowerCase())).toBe(true); expect(x.out.map(key).sort()).toEqual(Object.keys(was).filter((k) => was[k] === 'DNF').map(key).sort());
    });
    expect(r.leagues[0].races[0].away.map(keyOf)).toContain(keyOf(away)); expect(r.leagues[0].races[1].away.map(keyOf)).not.toContain(keyOf(away));
  });
  it('is public, so it holds names, teams and places and nothing else', async () => {
    results(); put('secret-person', [league('L1').markets[0].options[0].id], 50); await pay(); const b = (await call(e, { op: 'board' })) as any, text = JSON.stringify(b);
    expect(Object.keys(b.results).sort()).toEqual(['leagues', 'round', 'track']); for (const l of b.results.leagues) { expect(Object.keys(l).sort()).toEqual(['league', 'races']); for (const x of l.races) { expect(Object.keys(x).sort()).toEqual(['away', 'out', 'top']); expect(x.top.length).toBe(10); for (const c of x.top) expect(Object.keys(c).sort()).toEqual(['name', 'place', 'team']); } }
    expect(text).not.toMatch(/secret-person|"d-|discordId|before|stake"/); expect(JSON.stringify(b.results).length).toBeLessThan(6000);
  });
  it('names somebody who was never on the board, and takes a new spelling or team without calling it a correction', async () => {
    results(); const L1 = w.book.rounds[2].L1; for (const r of L1) { for (const k in r) if (typeof r[k] === 'number') (r[k] as number)++; r['late arrival'] = 1; } await pay();
    expect(res().leagues[0].races[0].top[0]).toMatchObject({ place: 1, name: 'Late Arrival' }); expect(res().leagues[0].races[0].top[0].team).not.toBe('');
    const row = w.db.exec<{ doc: string }>("SELECT doc FROM rounds WHERE league = 'L1' AND round = 2")[0], doc = JSON.parse(row.doc); expect(JSON.stringify(doc.facts)).not.toContain('Late Arrival');
    delete doc.who; w.db.exec("UPDATE rounds SET doc = ? WHERE league = 'L1' AND round = 2", JSON.stringify(doc)); expect(res().leagues[0].races[0].top[0].name).toBe('late arrival'); // paid before names were kept
    await hours(14); expect(res().leagues[0].races[0].top[0].name).toBe('Late Arrival'); expect(e.book.events('s5').filter((x) => x.kind === 'corrected')).toEqual([]);
  });
  it('follows a correction, but only once the bets have', async () => {
    results(); const o = league('L1').markets[0].options.find((x: any) => x.id.endsWith('simon-wagenvoort')); put('x', [o.id], 100); await pay(); expect(res().leagues[0].races[0].top[0].name).toBe('Simon Wagenvoort'); expect(me('x').over).toMatchObject({ stake: 100, back: o.odds, won: 1 });
    const fix = w.book.rounds[2].L1[0]; fix['simon wagenvoort'] = 2; fix['dan thyn'] = 1;
    for (let i = 0; i < 14; i++) { await hours(1); const first = res().leagues[0].races[0].top[0].name, paid = e.book.bets('s5', { user: 'x' })[0].status; expect(first === 'Simon Wagenvoort').toBe(paid === 'won'); }
    expect(res().leagues[0].races[0].top.slice(0, 2).map((c) => c.name)).toEqual(['Dan Thyn', 'Simon Wagenvoort']); expect(me('x').over).toMatchObject({ stake: 100, back: 0, lost: 1 });
  });
  it('keeps the last results up once the next round opens, with what they came to', async () => {
    results(); put('x', [league('L1').markets[0].options[0].id], 50); await pay(); const was = res(), over = me('x').over;
    w.lineups = lineups(3, { L1: cars('L1', Object.keys(real(2, 'L1')[0].results)), L2: [] }); w.at('2026-11-16T18:00:00Z'); await e.tick(); expect(e.board().round).toBe(3); expect(res()).toEqual(was);
    put('x', [league('L1').markets[0].options[0].id], 100); expect(me('x').over).toEqual(over); expect(over?.round).toBe(2);
  });
  it('leaves out a league that was called off', async () => { results(); put('x', [league('L1').markets[0].options[0].id], 50); w.at('2026-11-14T19:31:00Z'); await e.tick(); e.cancel(2, 'L1', 'x'); expect(res()).toBeNull(); expect(overall(me('x').over!)).toEqual({ head: 'You got your coins back', says: "Your bet on Round 2 didn't count, so you got 50 back." }); await pay(); expect(res().leagues.map((l) => l.league)).toEqual(['L2']); });
  it('shows a test round\'s made-up results, with the one who stayed away', async () => {
    w = new World({ mode: 'hidden' }); e = w.engine(); w.at('2026-11-05T20:00:00Z'); const boss = person('9', 'Boss', ['r-admin']); await call(e, { op: 'admin', person: boss, action: 'trial' });
    const lock = league('L1').lock; expect(league('L1').due).toBe(lock + M); const ids = league('L1').markets[0].options.map((o: any) => o.short);
    w.time = lock; await e.tick(); expect(res()).toBeNull(); w.time += M; const b = (await call(e, { op: 'board', person: boss })) as any;
    for (const l of b.results.leagues) { expect(l.races.length).toBe(2); for (const x of l.races) { expect(x.top.map((c: any) => c.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].slice(0, x.top.length)); if (x.top.length < 10) expect(x.out.length).toBeGreaterThan(2); expect(x.away.length).toBe(1); expect(x.top.every((c: any) => c.team)).toBe(true); } } expect(ids).toContain(b.results.leagues[0].races[0].top[0].name);
  });
});

describe('when it closes and when it pays', () => {
  it('says when a round should be paid, and pays by then or soon after', async () => {
    results(); const due = league('L1').due!; expect(new Date(due).toISOString()).toBe('2026-11-16T00:59:00.000Z'); // an hour after 23:59 on the Sunday
    w.at('2026-11-14T20:00:00Z'); let paid = 0; while (!paid && w.time < due + 6 * HOUR) { w.time += 5 * M; await e.tick(); if (league('L1').state === 'settled') paid = w.time; } expect(paid).toBeGreaterThanOrEqual(due); expect(paid).toBeLessThan(due + 90 * M);
  });
  it('makes no promise while a round is provisional, and allows for summer time', async () => { w.provisional = 2; expect(league('L1').due).toBeNull(); w = new World(); w.calendar = [{ round: 1, date: '2026-07-04', track: 'Bahrain' }]; w.book.rounds = {}; e = w.engine(); w.at('2026-06-29T18:00:00Z'); w.lineups = { ...w.lineups, rounds: { 1: w.lineups.rounds[2] } }; await e.tick(); expect(new Date(league('L1').due!).toISOString()).toBe('2026-07-05T23:59:00.000Z'); });
  it('reads as time left', () => {
    expect([2 * D + 4 * HOUR + 59 * M, D, 2 * D + 30 * M, 5 * HOUR + 12 * M, HOUR, 59 * M + 59 * S, 9 * M + 5 * S, M, 59 * S, 1, 0, -5000].map(timeLeft)).toEqual(['2 days 4 hours', '1 day', '2 days', '5 hours 12 min', '1 hour', '59 min 59 sec', '9 min 05 sec', '1 min 00 sec', '59 sec', '1 sec', '0 sec', '0 sec']);
  });
});

describe('what a round came to', () => {
  const o = (x: Partial<Over>): Over => ({ round: 2, stake: 0, back: 0, won: 0, lost: 0, off: 0, open: 0, ...x });
  it('says it plainly: won, lost, level, given back, still open', () => {
    expect(overall(o({ stake: 130, back: 1265, won: 3, lost: 4, off: 1 }))).toEqual({ head: 'You won 1,135 coins overall', says: "You bet 130 on Round 2 and got 1,265 back. 3 of 7 bets came in. 1 more bet didn't count, so you got those coins back." });
    expect(overall(o({ stake: 60, lost: 2, open: 1 }))).toEqual({ head: 'You lost 60 coins overall', says: 'You bet 60 on Round 2 and got nothing back. None of your 2 bets came in. 1 bet is still open and not counted here.' });
    expect(overall(o({ stake: 10, back: 11, won: 1 }))!.head).toBe('You won 1 coin overall'); expect(overall(o({ stake: 50, back: 50, won: 1, lost: 1 }))!.head).toBe('You broke even'); expect(overall(o({ stake: 20, back: 90, won: 2 }))!.says).toContain('All 2 bets came in.');
    expect(overall(o({ stake: 80, back: 80, off: 2 }))).toEqual({ head: 'You got your coins back', says: 'None of your bets on Round 2 counted, so you got all 80 back.' }); expect(overall(o({ open: 2 }))!.head).toBe('Nothing settled yet'); expect(overall(o({}))).toBeNull();
  });
  it('explains a parlay that lost or paid on fewer picks', () => {
    const b = (status: string, outs: (string | null)[]) => parlayWhy({ status, outs, labels: outs.map(String) });
    expect(b('lost', ['won', 'lost', 'lost'])).toBe('2 of 3 picks missed, so the whole bet lost.'); expect(b('lost', ['lost', 'lost'])).toBe('Every pick missed.'); expect(b('won', ['won', 'void', 'won'])).toBe("1 pick didn't count, so it paid on the other 2."); expect(b('won', ['won', 'void'])).toBe("1 pick didn't count, so it paid on the other."); expect(b('won', ['won', 'won'])).toBeNull(); expect(b('lost', ['lost'])).toBeNull(); expect(b('open', ['won', null])).toBeNull();
    expect(PARLAY_RULE).toBe('Every pick has to come in. One miss and the bet loses.');
  });
  it('adds up to what the ledger paid, for everyone, title bets from earlier rounds included', async () => {
    w.calendar = w.calendar.slice(0, 3); const t = league('L1').markets.find((m: any) => m.id === 'L1.T:drv').options, races = league('L1').markets.filter((m: any) => m.kind !== 'title');
    for (let i = 0; i < 6; i++) { put(`p${i}`, [t[i % t.length].id], 40); for (let k = 0; k < 4; k++) put(`p${i}`, [races[(i * 3 + k) % races.length].options[k % 2].id], 20); }
    results(); await pay(); for (let i = 0; i < 6; i++) { const x = me(`p${i}`); expect(x.over).toMatchObject({ round: 2, open: 1, stake: 80 }); expect(x.over!.season).toBeUndefined(); expect(x.coins).toBe(250 - 120 + x.over!.back); }
    // The last round settles the titles, so the bets on them from Round 2 count in it.
    const third = real(2, 'L1')[0].results; w.lineups = lineups(3, { L1: cars('L1', Object.keys(third)), L2: [] }); w.at('2026-11-16T18:00:00Z'); await e.tick(); const was = me('p0').coins, z = put('p0', [league('L1').markets[0].options[0].id], 30); expect(z.ok).toBe(true);
    w.book.rounds[3] = { L1: [{ ...third }], L2: [] }; w.at('2026-11-21T20:00:00Z'); await e.tick(); w.at('2026-11-23T00:30:00Z'); await e.tick(); await hours(3); expect(league('L1').state).toBe('settled');
    const x = me('p0'); expect(x.over).toMatchObject({ round: 3, stake: 70, open: 0, season: 1 }); expect(x.coins).toBe(was - 30 + x.over!.back); expect(overall(x.over!)!.says).toContain('Season title bets from earlier rounds are in here too.'); expect(e.book.audit('s5')).toEqual([]);
  });
});
