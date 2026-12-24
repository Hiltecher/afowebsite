// A test round for administrators while the market is hidden: the real thing in ten minutes, in a book of its own.
import { describe, expect, it } from 'vitest';
import { person, World } from './helpers/market';
import { call, type Engine } from '../contracts-bot/src/market';

const MIN = 60_000, boss = person('9', 'Boss', ['r-admin']);
const admin = (e: Engine, action: string) => call(e, { op: 'admin', person: boss, action }) as Promise<any>;
const world = () => { const w = new World({ mode: 'hidden' }), e = w.engine(); w.at('2026-11-05T20:00:00Z'); return { w, e }; };
let n = 0;
const bet = (e: Engine, legs: string[], stake: number, id = '9') => { const q = e.quote({ id, name: 'Boss' }, legs); return (q.ok ? e.bet({ id, name: 'Boss' }, { legs, stake, odds: q.odds, key: `trial-key-${++n}`, source: 'site' }) : q) as any; };

describe('a test round', () => {
  it('opens at once with real prices, closes after ten minutes, makes up a race and pays out', async () => {
    const { w, e } = world(), r = await admin(e, 'trial');
    expect(r).toMatchObject({ ok: true, round: 2, lock: w.time + 10 * MIN });
    const b = e.board(); expect(b.trial).toBe(true); expect(b.leagues.map((l) => l.state)).toEqual(['open', 'open']); expect(e.name).toMatch(/^trial-/);
    const all = b.leagues.flatMap((l) => l.markets), win = all.find((m) => m.id === 'L1.0:win')!;
    // Back the whole field a little, so somebody wins and the one who stays away is refunded.
    for (const o of win.options) { w.time += 6000; expect(bet(e, [o.id], 10).ok).toBe(win.options.indexOf(o) < 25); }
    expect(e.me({ id: '9', name: 'Boss' }).coins).toBe(250 - 10 * Math.min(25, win.options.length));
    w.time = r.lock - 1000; expect(e.board().leagues[0].state).toBe('open');
    w.time += 1000; expect(bet(e, [win.options[0].id], 10).ok).toBe(false); await e.tick(); expect(e.board().leagues.map((l) => l.state)).toEqual(['locked', 'locked']);
    w.time += MIN; const log = await e.tick(); expect(log.join()).toContain('paid out'); expect(e.board().leagues.map((l) => l.state)).toEqual(['settled', 'settled']);
    const bets = e.book.bets(e.name); expect(bets.filter((x) => x.status === 'won').length).toBe(1); expect(bets.filter((x) => x.status === 'void').length).toBe(1); expect(bets.filter((x) => x.status === 'open').length).toBe(0);
    expect(e.book.audit(e.name)).toEqual([]);
    const posts = e.takePosts(); expect(posts.map((p) => p.channel)).toEqual(['admins', 'admins', 'admins']); expect(posts.every((p) => p.body.embeds[0].title.startsWith('TEST: '))).toBe(true); expect(posts[2].body.embeds[0].description).toContain('made up');
  });
  it('settles every kind of bet, season titles too', async () => {
    const { w, e } = world(); await admin(e, 'trial'); w.time += MIN;
    const one = e.board().leagues.flatMap((l) => l.markets).map((m) => m.options[0]); let k = 0;
    for (const o of one) expect(bet(e, [o.id], 10, `u${Math.floor(k++ / 10)}`).ok).toBe(true);
    const h = e.board().leagues.flatMap((l) => l.markets.filter((m) => m.kind === 'h2h').slice(0, 1).map((m) => m.options[0].id)); if (h.length > 1) bet(e, [h[0], e.board().leagues[0].markets.find((m) => m.id.includes('yn:ret'))!.options[0].id], 10, 'p');
    await admin(e, 'trialrun'); expect(e.board().leagues[0].state).toBe('locked'); w.time += MIN; await call(e, { op: 'board', person: boss });
    const bets = e.book.bets(e.name); expect(bets.length).toBeGreaterThan(15); expect(bets.some((b) => b.status === 'open')).toBe(false); expect(bets.some((b) => /:(drv|team):/.test(b.legs))).toBe(true); expect(e.book.audit(e.name)).toEqual([]);
  });
  it('leaves the real round alone: its own coins, and the round opens on Monday as if nothing had happened', async () => {
    const { w, e } = world(); await admin(e, 'trial'); bet(e, [e.board().leagues[0].markets[0].options[0].id], 100); w.time += 12 * MIN; await e.tick(); await admin(e, 'trialend');
    expect(e.name).toBe('test-s5'); expect(e.board()).toMatchObject({ round: null, leagues: [] }); expect(e.table().rows).toEqual([]);
    w.at('2026-11-09T18:01:00Z'); await e.tick(); expect(e.board().leagues.map((l) => l.state)).toEqual(['open', 'open']); expect(e.board().trial).toBeUndefined();
    expect(e.me({ id: '9', name: 'Boss' })).toMatchObject({ coins: 250, bets: [] });
    expect((await admin(e, 'trial')).ok).toBe(false); expect(e.name).toBe('test-s5');
  });
  it('survives a restart, puts itself away after a day, and can be run again', async () => {
    const { w, e } = world(); await admin(e, 'trial'); const was = e.name, again = w.engine(); expect(again.name).toBe(was); expect(again.board().leagues[0].state).toBe('open');
    expect((await admin(again, 'trial')).error).toBe('A test round is already on.');
    w.time += 12 * MIN; await again.tick(); expect((await admin(again, 'trial')).ok).toBe(true); expect(again.name).not.toBe(was); expect(again.me({ id: '9', name: 'Boss' }).coins).toBe(250);
    w.time += 24 * 60 * MIN; await again.tick(); expect(again.name).toBe('test-s5'); expect(w.engine().name).toBe('test-s5');
  });
  it('takes several administrators at once, each with their own coins and place in the table', async () => {
    const { w, e } = world(), pal = person('10', 'Pal', ['r-admin']); await admin(e, 'trial'); const win = e.board().leagues[0].markets[0].options;
    bet(e, [win[0].id], 100); expect(await call(e, { op: 'me', person: pal })).toMatchObject({ ok: true, coins: 250, players: 2, bets: [] });
    expect(e.table()).toMatchObject({ trial: true, rows: [{ name: 'Boss', coins: 250 }, { name: 'Pal', coins: 250 }] }); expect(e.locked().bets).toEqual([]);
    const q = (await call(e, { op: 'quote', person: pal, legs: [win[1].id] })) as any; expect(await call(e, { op: 'bet', person: pal, legs: [win[1].id], stake: 20, odds: q.odds, key: 'pal-key-1' })).toMatchObject({ ok: true, coins: 230 });
    w.time += 10 * MIN; await e.tick(); expect(e.locked().bets.map((b) => b.name).sort()).toEqual(['Boss', 'Pal']); w.time += MIN; await e.tick(); expect(e.table().rows.reduce((t, r) => t + r.of, 0)).toBeLessThanOrEqual(2); expect(e.book.audit(e.name)).toEqual([]);
  });
  it('is for administrators in hidden mode only', async () => {
    const { e } = world(); expect(await call(e, { op: 'trial', person: person('1'), action: 'trial' })).toMatchObject({ ok: false, status: 403 }); expect(await call(e, { op: 'admin', person: person('1'), action: 'trial' })).toMatchObject({ ok: false });
    const o = new World(), live = o.engine(); expect(await call(live, { op: 'trial', person: person('1'), action: 'trial' })).toMatchObject({ ok: false }); expect(await call(live, { op: 'admin', person: boss, action: 'trial' })).toMatchObject({ ok: false }); expect(live.board().round).toBeNull();
    o.db.exec("INSERT INTO meta (k, v) VALUES ('trial', '{\"id\":\"x\",\"at\":1,\"lock\":1}')"); expect(o.engine().name).toBe('s5');
  });
  it('says so when the workbook is down, and nothing is left behind', async () => { const { w, e } = world(); w.sheetUp = false; expect((await admin(e, 'trial')).error).toContain("can't read the workbook"); expect(e.name).toBe('test-s5'); });
});
