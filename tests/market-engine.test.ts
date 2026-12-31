// Paddock Market from Monday to pay-out, on a past round (Round 2 of Season 5, a sprint round) with its real results.
import { beforeEach, describe, expect, it } from 'vitest';
import { cars, idOf, person, real, World, lineups } from './helpers/market';
import { call, type Engine } from '../contracts-bot/src/market';

const HOUR = 3600_000;
const win = (e: Engine, league: string, race = 0) => e.board().leagues.find((l) => l.league === league)!.markets.find((m) => m.id === `${league}.${race}:win`)!;
let n = 0;
const once = () => `key-${++n}-xxxxxx`;
async function hours(w: World, e: Engine, h: number) { const log: string[] = []; for (let i = 0; i < h; i++) { w.time += HOUR; log.push(...(await e.tick())); } return log; }
const put = (e: Engine, id: string, legs: string[], stake: number, key = once()) => { const q = e.quote({ id, name: id }, legs); return q.ok ? e.bet({ id, name: id }, { legs, stake, odds: q.odds, key, source: 'site' }) : q; };

describe('a round from start to finish', () => {
  let w: World, e: Engine;
  beforeEach(() => { w = new World(); e = w.engine(); });
  const open = async () => { w.at('2026-11-09T18:01:00Z'); await e.tick(); };
  const results = () => { w.book.rounds[2] = { L1: real(2, 'L1').map((r) => ({ ...r.results })), L2: real(2, 'L2').map((r) => ({ ...r.results })) }; };

  it('opens on Monday at 18:00, not before, and tells Discord once per league', async () => {
    w.at('2026-11-09T17:55:00Z'); await e.tick(); expect(e.board().round).toBeNull();
    await open(); expect(e.board().leagues.map((l) => l.state)).toEqual(['open', 'open']);
    const posts = e.takePosts(); expect(posts.map((p) => p.id)).toEqual(['open:s5:2:L1', 'open:s5:2:L2']); expect(posts.every((p) => p.channel === 'paddock-market' && p.body.allowed_mentions.parse.length === 0)).toBe(true);
    await hours(w, e, 3); expect(e.takePosts()).toEqual([]);
  });

  it('keeps every price between 1% and 95%, and both sides of a question at 100% together', async () => {
    await open();
    for (const l of e.board().leagues) for (const m of l.markets) { for (const o of m.options) { expect(o.q).toBeGreaterThanOrEqual(1); expect(o.q).toBeLessThanOrEqual(95); expect(Math.abs(10000 / o.odds - o.q)).toBeLessThan(0.7); } if (['h2h', 'yn'].includes(m.kind) && m.options.every((o) => o.q > 1 && o.q < 95)) expect(m.options[0].q + m.options[1].q).toBeCloseTo(100, 0); }
    expect(win(e, 'L1').options.length).toBe(23); expect(new Set(e.board().leagues[0].markets.map((m) => m.kind))).toEqual(new Set(['win', 'pod', 'h2h', 'yn', 'title']));
  });

  it('runs the whole round: bets, double clicks, locks, pay-out, a correction, and the books add up', async () => {
    await open();
    const fans = Array.from({ length: 40 }, (_, i) => `fan${i}`), W = win(e, 'L1').options, W2 = win(e, 'L2').options;
    let seed = 7; const rnd = (k: number) => (seed = (seed * 48271) % 2147483647) % k;
    for (const f of fans) for (let b = 0; b < 5; b++) {
      const ms = e.board().leagues.flatMap((l) => l.markets), legs = Array.from({ length: 1 + rnd(3) }, () => { const m = ms[rnd(ms.length)]; return m.options[rnd(Math.min(6, m.options.length))].id; }), key = once();
      const a = put(e, f, legs, 10 + rnd(60), key);
      if (a.ok) { const again = e.bet({ id: f, name: f }, { legs, stake: (a.bet as any).stake, odds: (a.bet as any).odds, key, source: 'site' }); expect(again).toMatchObject({ ok: true, again: true, coins: a.coins }); }
    }
    const placed = e.book.bets('s5').length; expect(placed).toBeGreaterThan(80);
    const simon = put(e, 'fanA', ['L1.0:win:simon-wagenvoort'], 100) as any, both = put(e, 'fanA', ['L1.0:win:simon-wagenvoort', e.board().leagues[0].markets.find((m) => m.id === 'L1.1:yn:ret')!.options[0].id], 100) as any, wrong = put(e, 'fanB', [W.find((o) => !o.id.includes('simon-wagen'))!.id], 100) as any;
    expect([simon.ok, both.ok, wrong.ok]).toEqual([true, true, true]); expect(e.me({ id: 'fanA', name: 'fanA' }).coins).toBe(50);

    // League 1 locks at 18:00, League 2 at 19:30.
    w.at('2026-11-14T17:59:59Z'); expect(put(e, 'late', [W[0].id], 10).ok).toBe(true);
    w.at('2026-11-14T18:00:00Z'); expect(put(e, 'late', [W[0].id], 10)).toMatchObject({ ok: false, error: 'Betting on this has closed.' }); expect(put(e, 'late', [W2[0].id], 10).ok).toBe(true); expect(put(e, 'late', [W[0].id, W2[0].id], 10).ok).toBe(false);
    expect(e.locked().bets.length).toBeGreaterThan(5); expect(JSON.stringify(e.locked())).not.toContain('League 2');
    w.at('2026-11-14T19:30:00Z'); await e.tick(); expect(put(e, 'late', [W2[0].id], 10).ok).toBe(false);

    // Results go in that evening. Nothing is paid until the report window has closed and they have read the same for an hour.
    results(); w.at('2026-11-15T22:00:00Z'); await e.tick(); expect(e.book.bets('s5', { status: 'won' })).toEqual([]);
    await hours(w, e, 6);
    expect(e.board().leagues.map((l) => l.state)).toEqual(['settled', 'settled']);
    expect(e.book.bets('s5', { user: 'fanA' }).map((b) => [b.status, b.paid])).toEqual([['won', Math.round(simon.bet.odds)], ['won', Math.round(both.bet.odds)]]);
    expect(e.book.bets('s5', { user: 'fanB' })[0].status).toBe('lost'); expect(e.book.audit('s5')).toEqual([]);
    const lines = () => w.db.exec('SELECT COUNT(*) AS n FROM ledger')[0].n, before = lines();
    await hours(w, e, 24); expect(lines()).toBe(before); // paying again pays nothing
    const paid = e.takePosts().filter((p) => p.id.startsWith('paid')); expect(paid.length).toBe(1); expect(paid[0].body.embeds[0].description).toContain('Simon Wagenvoort won League 1 race 1');

    // The stewards take the first win away.
    const fix = w.book.rounds[2].L1[0]; fix['simon wagenvoort'] = 2; fix['dan thyn'] = 1;
    await hours(w, e, 14);
    expect(e.book.bets('s5', { user: 'fanA' }).map((b) => b.status)).toEqual(['lost', 'lost']); expect(e.me({ id: 'fanA', name: 'fanA' }).coins).toBe(50);
    expect(e.book.audit('s5')).toEqual([]); expect(e.book.events('s5').filter((x) => x.kind === 'corrected').length).toBe(1);
    expect(w.db.exec("SELECT kind, amount FROM ledger WHERE user = 'fanA' AND kind = 'correction'").length).toBe(2);
    // ...and gives it back.
    fix['simon wagenvoort'] = 1; fix['dan thyn'] = 2; await hours(w, e, 14);
    expect(e.me({ id: 'fanA', name: 'fanA' }).coins).toBe(50 + simon.bet.odds + both.bet.odds); expect(e.book.audit('s5')).toEqual([]);
  });

  it('asks again when the price has moved, and never goes below nothing', async () => {
    await open(); const o = win(e, 'L1').options[0], u = { id: 'x', name: 'x' };
    expect(e.bet(u, { legs: [o.id], stake: 10, odds: o.odds + 1, key: once(), source: 'site' })).toMatchObject({ ok: false, odds: o.odds });
    for (const stake of [0, -5, 9, 10.5, 501, NaN, '50' as any]) expect(e.bet(u, { legs: [o.id], stake, odds: o.odds, key: once(), source: 'site' }).ok).toBe(false);
    expect(put(e, 'x', [o.id], 200).ok).toBe(true); expect(put(e, 'x', [o.id], 51)).toMatchObject({ ok: false, error: "You have 50 coins, so you can't bet 51." }); expect(e.me(u).coins).toBe(50);
    expect(() => w.db.exec("INSERT INTO ledger (book, user, round, kind, amount, ref, at) VALUES ('s5', 'x', 2, 'bet', -51, 'r', 0)")).toThrow(/not enough coins/);
    expect(() => w.db.exec("UPDATE ledger SET amount = 9999 WHERE user = 'x'")).toThrow(/append only/); expect(() => w.db.exec('DELETE FROM ledger')).toThrow(/append only/);
  });

  it('never lets a key be used for a second, different bet', async () => {
    await open(); const [a, b] = win(e, 'L1').options, u = { id: 'x', name: 'x' }, key = once();
    expect(e.bet(u, { legs: [a.id], stake: 10, odds: a.odds, key, source: 'site' }).ok).toBe(true);
    expect(e.bet(u, { legs: [b.id], stake: 10, odds: b.odds, key, source: 'site' })).toMatchObject({ ok: false }); expect(e.bet({ id: 'y', name: 'y' }, { legs: [b.id], stake: 10, odds: b.odds, key, source: 'site' }).ok).toBe(true);
  });

  it('prices follow the lineups: a new driver appears, one who leaves goes, and a bet on someone who never starts comes back', async () => {
    w.lineups.rounds[2]!.L1!.teams = Object.fromEntries(Object.entries(w.lineups.rounds[2]!.L1!.teams).slice(0, 5)); await open();
    const few = win(e, 'L1').options.length; expect(few).toBe(10);
    const gone = win(e, 'L1').options.at(-1)!, b = put(e, 'x', [gone.id], 50) as any; expect(b.ok).toBe(true);
    const teams = lineups(2, { L1: cars('L1', Object.keys(real(2, 'L1')[0].results)), L2: [] }).rounds[2]!.L1!.teams;
    for (const t of Object.values(teams)) t.drivers = t.drivers.filter((d) => d.discordId !== idOf(gone.id.split(':')[2].replace(/-/g, ' ')));
    w.lineups.rounds[2]!.L1!.teams = teams; await hours(w, e, 1);
    expect(win(e, 'L1').options.length).toBe(22); expect(e.quote({ id: 'x', name: 'x' }, [gone.id])).toMatchObject({ ok: false, error: 'One of these picks is no longer on offer.' });
    results(); for (const r of w.book.rounds[2].L1) delete r[gone.id.split(':')[2].replace(/-/g, ' ')];
    w.at('2026-11-14T20:00:00Z'); await e.tick(); w.at('2026-11-16T00:30:00Z'); await e.tick(); await hours(w, e, 3);
    expect(e.book.bets('s5', { user: 'x' })[0]).toMatchObject({ status: 'void', paid: 50 }); expect(e.me({ id: 'x', name: 'x' }).coins).toBe(250);
  });

  it("does not open on last round's missing results, or on too few lineups, and says so once", async () => {
    w.book.rounds[1].L2 = []; w.lineups.rounds[2]!.L1!.teams = {}; await open();
    await hours(w, e, 24); expect(e.board().round).toBeNull(); const first = e.takePosts();
    expect(first.map((p) => p.id)).toEqual(['tell:s5:stale:2:L2']); expect(first[0].channel).toBe('admins');
    await hours(w, e, 60); expect(e.takePosts().map((p) => p.id)).toEqual(['tell:s5:few:2:L1']); // only once the lineups are due
    w.book.rounds[1].L2 = real(1, 'L2').map((r) => r.results); await hours(w, e, 2); expect(e.board().leagues.map((l) => l.league)).toEqual(['L2']);
  });
  it('says once when the workbook is unreadable, and opens when it is back', async () => {
    w.sheetUp = false; await open(); await hours(w, e, 5); expect(e.takePosts().map((p) => p.id)).toEqual(['tell:s5:sheet:2']); w.sheetUp = true; await hours(w, e, 1); expect(e.board().leagues.length).toBe(2);
  });

  it('gives coins back when a round is called off, and prices a parlay without it', async () => {
    await open(); const a = win(e, 'L1').options[0], b = win(e, 'L2').options[0];
    put(e, 'x', [a.id], 50); put(e, 'x', [a.id, b.id], 50); w.at('2026-11-14T19:31:00Z'); await e.tick();
    expect(e.cancel(2, 'L1', 'server down')).toBe(true); expect(e.cancel(2, 'L1', 'again')).toBe(false);
    expect(e.book.bets('s5', { user: 'x' }).map((x) => x.status)).toEqual(['void', 'open']);
    results(); w.book.rounds[2].L1 = []; w.book.rounds[2].L2 = [{ ...real(2, 'L2')[0].results }, real(2, 'L2')[1].results]; const key = b.id.split(':')[2].replace(/-/g, ' '), was = w.book.rounds[2].L2[0][key], first = Object.keys(w.book.rounds[2].L2[0]).find((k) => w.book.rounds[2].L2[0][k] === 1)!;
    w.book.rounds[2].L2[0][first] = was; w.book.rounds[2].L2[0][key] = 1; w.at('2026-11-16T00:30:00Z'); await e.tick(); await hours(w, e, 3);
    expect(e.book.bets('s5', { user: 'x' })[1]).toMatchObject({ status: 'won', paid: Math.round(50 * b.odds / 100) }); expect(e.book.audit('s5')).toEqual([]);
  });
  it('gives everything back if no results ever come', async () => { await open(); put(e, 'x', [win(e, 'L1').options[0].id], 50); w.at('2026-11-14T20:00:00Z'); await e.tick(); w.at('2026-11-29T12:00:00Z'); await e.tick(); expect(e.me({ id: 'x', name: 'x' }).coins).toBe(250); });
  it('waits while a round is marked provisional', async () => { await open(); results(); w.provisional = 2; w.at('2026-11-14T20:00:00Z'); await e.tick(); w.at('2026-11-16T01:00:00Z'); await e.tick(); await hours(w, e, 9); expect(e.board().leagues[0].state).toBe('locked'); w.provisional = undefined; await hours(w, e, 4); expect(e.board().leagues[0].state).toBe('settled'); });

  it('follows /delay while open, and never reopens', async () => {
    await open(); const a = win(e, 'L1').options[0], plan = (h: string) => w.kv.set('rw:2', JSON.stringify({ round: 2, format: 'sprint', start: { L1: `2026-11-14T${h}:00Z`, L2: '2026-11-14T20:30:00Z' }, done: {} }));
    plan('18:30'); await e.tick(); w.at('2026-11-14T18:20:00Z'); expect(put(e, 'x', [a.id], 10).ok).toBe(true); w.at('2026-11-14T18:31:00Z'); await e.tick(); plan('19:00'); await e.tick(); expect(put(e, 'x', [a.id], 10).ok).toBe(false);
  });

  it('stops drivers betting against themselves or a team-mate, however it is dressed up', async () => {
    await open(); const board = e.board().leagues[0], drivers = cars('L1', Object.keys(real(2, 'L1')[0].results)), k = (x: { key: string }) => x.key.replace(/ /g, '-');
    const pair = board.markets.find((m) => m.kind === 'h2h' && m.options[0].team !== m.options[1].team)!, a = drivers.find((d) => k(d) === pair.options[0].id.split(':')[2])!, b = drivers.find((d) => d !== a && d.team === a.team)!, [c, d] = drivers.filter((x) => x.team !== a.team);
    const id = idOf(a.key), u = { id, name: 'whatever' }, hidden = board.markets.flatMap((m) => m.options).filter((o) => o.id.includes(':h2h:') && [k(a), k(b)].includes(o.id.split(':')[3])); expect(hidden.length).toBeGreaterThan(0);
    for (const o of hidden) { expect(put(e, id, [o.id], 10)).toMatchObject({ ok: false, status: 403 }); expect(put(e, id, [win(e, 'L2').options[0].id, o.id], 10).ok).toBe(false); expect(put(e, idOf(b.key), [o.id], 10).ok).toBe(false); }
    expect(put(e, id, [board.markets.find((m) => m.id === 'L1.0:yn:ret')!.options[0].id], 10)).toMatchObject({ ok: false, status: 403 });
    expect(put(e, id, [`L1.0:win:${k(a)}`], 10).ok).toBe(true); expect(put(e, id, [`L1.0:win:${k(c)}`], 10).ok).toBe(true);
    expect(e.quote(u, [`L1.0:pod:${k(c)}`, `L1.0:pod:${k(d)}`, `L1.0:pod:${k(drivers.filter((x) => x.team !== a.team)[2])}`])).toMatchObject({ ok: false, status: 403 });
    expect(e.me(u).barred).toEqual(expect.arrayContaining(hidden.map((o) => o.id)));
  });
  it('gives a bet back if its owner is put in the other car before the lock', async () => {
    await open(); const h = e.board().leagues[0].markets.find((m) => m.kind === 'h2h')!.options[0], loser = h.id.split(':')[3].replace(/-/g, ' ');
    expect(put(e, 'sub', [h.id], 50).ok).toBe(true);
    for (const t of Object.values(w.lineups.rounds[2]!.L1!.teams)) if (t.drivers.some((d) => d.discordId === idOf(loser))) w.contracts.contracts.push({ id: 'c', driver: 'Sub Driver', discordId: 'sub', team: Object.entries(w.lineups.rounds[2]!.L1!.teams).find(([, x]) => x === t)![0], league: 'L1', role: 'reserve', signed: '2026-11-10', until: 5, clause: null, status: 'active' });
    await hours(w, e, 1); w.at('2026-11-14T18:00:00Z'); await e.tick(); expect(e.book.bets('s5', { user: 'sub' })[0]).toMatchObject({ status: 'void', paid: 50 });
    results(); w.at('2026-11-16T00:30:00Z'); await e.tick(); await hours(w, e, 3); expect(e.me({ id: 'sub', name: 'sub' }).coins).toBe(250); // and it stays given back
  });

  it('gives late joiners this round only, and everyone each new round once', async () => {
    await open(); expect(e.me({ id: 'x', name: 'x' }).coins).toBe(250); e.book.grantAll('s5', 2, w.time); e.book.grantAll('s5', 2, w.time); expect(e.me({ id: 'x', name: 'X' }).coins).toBe(250);
    results(); w.at('2026-11-14T20:00:00Z'); await e.tick(); w.at('2026-11-16T00:30:00Z'); await e.tick(); await hours(w, e, 3);
    w.lineups = lineups(3, { L1: cars('L1', Object.keys(real(2, 'L1')[0].results)), L2: cars('L2', Object.keys(real(2, 'L2')[0].results)) }); w.at('2026-11-16T18:00:00Z'); await e.tick();
    expect(e.board()).toMatchObject({ round: 3, track: 'Istanbul' }); expect(e.me({ id: 'x', name: 'X' }).coins).toBe(500); expect(e.me({ id: 'new', name: 'new' }).coins).toBe(250);
    expect(win(e, 'L1').title).toBe('Race winner');
  });
  it('settles the season titles with the last round', async () => {
    w.calendar = w.calendar.slice(0, 2); e = w.engine(); await open();
    const t = e.board().leagues[0].markets.find((m) => m.id === 'L1.T:drv')!, champ = t.options.find((o) => o.id === 'L1.T:drv:simon-wagenvoort'), other = t.options.find((o) => o !== champ)!; put(e, 'x', [other.id], 50); if (champ) put(e, 'x', [champ.id], 50);
    results(); w.at('2026-11-14T20:00:00Z'); await e.tick(); w.at('2026-11-16T00:30:00Z'); await e.tick(); await hours(w, e, 3); const st = e.book.bets('s5', { user: 'x' }).map((b) => b.status); expect(st).not.toContain('open'); expect(e.book.audit('s5')).toEqual([]);
  });
  it('level on points: most wins takes the title; level on wins too waits for an administrator, and only that title', async () => {
    w.calendar = w.calendar.slice(0, 2); e = w.engine(); await open();
    const t = e.board().leagues[0].markets.find((m) => m.id === 'L1.T:drv')!.options.slice(0, 2), [a, b] = t.map((o) => o.id.split(':')[2].replace(/-/g, ' ')), rest = Object.keys(real(2, 'L1')[0].results).filter((d) => d !== a && d !== b);
    put(e, 'x', [t[0].id], 50); put(e, 'x', [t[1].id], 50); put(e, 'x', ['L1.0:win:' + b.replace(/ /g, '-')], 50);
    // a wins the feature (25) and is fifth in a sprint (5); b is second (18) and wins that sprint (12): 30 points and one win each.
    const order = (all: string[]) => Object.fromEntries(all.map((d, i) => [d, i + 1]));
    w.book.rounds[1].L1 = [order([a, b, ...rest])];
    results(); w.book.rounds[2].L1 = [order([b, rest[0], rest[1], rest[2], a, ...rest.slice(3)]), order([...rest].reverse().concat(a, b))]; w.at('2026-11-14T20:00:00Z'); await e.tick(); e.takePosts(); w.at('2026-11-16T00:30:00Z'); await e.tick(); await hours(w, e, 3);
    expect(e.book.bets('s5', { user: 'x' }).map((x) => x.status)).toEqual(['open', 'open', 'won']); // the race is paid, the title waits
    const told = e.takePosts().filter((p) => p.id.includes('tie:')); expect(told.map((p) => p.id)).toContain('tell:s5:tie:L1:driver'); await hours(w, e, 20); expect(e.takePosts().filter((p) => p.id.includes('tie:'))).toEqual([]);
    const say = (champion: string, roles = ['r-admin']) => call(e, { op: 'admin', person: person('m', 'm', roles), action: 'champion', league: 'L1', champion });
    expect(await say(b, ['r-member'])).toMatchObject({ ok: false, status: 403 }); expect(await say(rest[0])).toMatchObject({ ok: false }); expect(await say(b)).toMatchObject({ ok: true });
    expect(e.book.bets('s5', { user: 'x' }).map((x) => x.status)).toEqual(['lost', 'won', 'won']); const coins = e.me({ id: 'x', name: 'x' }).coins; await hours(w, e, 20); expect(e.me({ id: 'x', name: 'x' }).coins).toBe(coins); expect(e.book.audit('s5')).toEqual([]);
  });
  it('comes back from a restart with the same prices', async () => { await open(); const [a, b] = [win(e, 'L1').options[0].id, win(e, 'L2').options[1].id], x = e.quote({ id: 'x', name: 'x' }, [a, b]); expect(w.engine().quote({ id: 'x', name: 'x' }, [a, b])).toEqual(x); });
});

describe('who may take part', () => {
  it('needs the Member role when open, and an administrator when hidden', async () => {
    const o = new World().engine(), h = new World({ mode: 'hidden' }).engine();
    expect((await o.allowed(null)).ok).toBe(false); expect((await o.allowed(person('a', 'a', []))).ok).toBe(false); expect((await o.allowed(person('a'))).ok).toBe(true);
    expect((await h.allowed(person('a'))).ok).toBe(false); expect((await h.allowed(person('a', 'a', ['r-admin']))).ok).toBe(true); expect((await h.allowed(person('a', 'a', ['r-boss']))).ok).toBe(true);
  });
  it('hidden mode shows nothing without an administrator, posts only in #admins, and keeps its own books', async () => {
    const w = new World({ mode: 'hidden' }), e = w.engine(); w.at('2026-11-09T18:01:00Z'); await e.tick();
    for (const op of ['board', 'table', 'locked', 'me', 'quote', 'bet', 'admin']) expect(await call(e, { op, person: person('a'), legs: [] })).toMatchObject({ ok: false, status: 403 });
    expect((await call(e, { op: 'board', person: person('m', 'm', ['r-admin']) })) as any).toMatchObject({ ok: true, round: 2 });
    expect(e.takePosts().every((p) => p.channel === 'admins')).toBe(true); expect(e.name).toBe('test-s5');
  });
  it('does nothing at all when off', async () => { const w = new World({ mode: 'off' }), e = w.engine(); w.at('2026-11-10T18:01:00Z'); expect(await e.tick()).toEqual([]); expect(w.reads).toBe(0); expect(e.takePosts()).toEqual([]); });
  it('lets only administrators look after it', async () => { const e = new World().engine(); expect(await call(e, { op: 'admin', person: person('a'), action: 'status' })).toMatchObject({ ok: false, status: 403 }); expect(await call(e, { op: 'admin', person: person('a', 'a', ['r-admin']), action: 'status' })).toMatchObject({ ok: true, audit: [] }); });
});
