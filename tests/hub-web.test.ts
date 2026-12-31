// The Motorhome in the bot: signing in, who may come in, what a stranger could try, and the five-minute job. Discord, GitHub and the servers are played by stubs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import contracts from '../src/data/contracts.json';
import drivers from '../src/data/drivers.json';
import hubJson from '../src/data/hub.json';
import { keyOf } from '../src/lib/market/data';
import { rules } from '../contracts-bot/src/bot';
import { HubDesk, hubWeb, type HubSettings, type HubWebEnv, type Outside, type Papers } from '../contracts-bot/src/hub';
import { marketWeb, seal, sha } from '../contracts-bot/src/market-web';
import { tabUrl, type Tab } from '../src/lib/sheet';
import { workbook } from './fixtures/workbook.mjs';

const WORKER = 'https://bot.example.workers.dev', SITE = 'https://afoleague.uk', PREVIEW = 'https://driver-hub.afowebsite.pages.dev', SECRET = 'a-secret-only-the-page-knows-0123456789';
const people = new Map<string, { id: string; name: string; roles: string[] }>(), book = { ...workbook({ rounds: 6 }) } as Record<string, string>;
const pages = new Map(Object.keys(book).flatMap((t) => { try { return [[tabUrl(t as Tab), book[t]] as const]; } catch { return []; } }));
let time: number, desk: HubDesk, env: HubWebEnv, mode: 'open' | 'hidden', kv: Map<string, string>, down: boolean, times: any;
function papers(): Papers & { size(): number } { const d = new Map<string, any>(), k = new Map<string, string>(), s = new Map<string, any>(); return { size: () => d.size, all: () => [...d.values()], put: (kind, id, body) => { d.set(kind + id, { kind, id, body }); }, drop: (kind, id) => { d.delete(kind + id); }, get: (x) => k.get(x) ?? null, set: (x, v) => { k.set(x, v); }, sessions: { put: (id, x) => { s.set(id, structuredClone(x)); }, get: (id) => structuredClone(s.get(id)) ?? null, drop: (id) => { id ? s.delete(id) : s.clear(); }, sweep: (now) => { for (const [id, x] of s) if (x.exp < now) s.delete(id); } } }; }
const ME = drivers.drivers.find((d) => contracts.contracts.some((c) => c.discordId === d.discordId && c.status === 'active' && c.league === 'L1' && c.role === 'main'))!;
function start(m: 'open' | 'hidden', store = papers()) {
  mode = m; let n = 0; kv = new Map([['managers', JSON.stringify(Object.fromEntries(rules.teams.map((t) => [t.name, ['boss']])))]]);
  const out: Outside = { now: () => time, id: () => `i${++n}`, text: async (u) => (down ? null : pages.get(u) ?? null), file: async (p) => (down ? null : p.endsWith('contracts.json') ? contracts : p.endsWith('drivers.json') ? drivers : null) as any, kv: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); }, delete: async (k) => { kv.delete(k); } } as any, roles: async () => [{ id: 'r-member', name: 'Member', permissions: '0' }, { id: 'r-admin', name: 'Administrator', permissions: '0' }], member: async (id) => people.get(id) ?? null, times: async () => times, names: { member: 'Member', admin: 'Administrator' } };
  desk = new HubDesk(store, out, { ...hubJson, perks: false, trials: true, mode: m } as unknown as HubSettings);
  const op = async (c: any) => (c.op === 'tick' ? desk.tick() : c.op === 'code' ? desk.code(c) : c.op === 'session' ? desk.session(c) : c.op === 'logout' ? desk.signOut(c.session) : desk.call(c));
  env = { DISCORD_APP_ID: 'app', DISCORD_BOT_TOKEN: 'bot-token', DISCORD_CLIENT_SECRET: 'shh', GUILD_ID: 'g', SITE_URL: SITE, HUB: { idFromName: (x: string) => x, get: () => ({ fetch: async (_: string, i: any) => Response.json(await op(JSON.parse(i.body))) }) } as any };
}
const go = (path: string, init: RequestInit & { origin?: string | null } = {}) => { const h = new Headers(init.headers); if (init.origin !== null) h.set('origin', init.origin ?? SITE); return hubWeb(new Request(WORKER + path, { ...init, headers: h }), new URL(WORKER + path), env, mode); };
const post = async (op: string, body: object = {}, token?: string, more = {}) => { const r = (await go(`/hub/api/${op}`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, ...more }))!; return { status: r.status, ...((await r.json()) as any) }; };
async function signIn(id: string) { const code = `code-${id}`, r = await desk.code({ id: await sha(code), challenge: await sha(SECRET), person: people.get(id) ?? null }); return r.ok ? post('session', { code, secret: SECRET }) : r; }

beforeEach(() => { time = Date.now(); down = false; times = null; people.clear(); people.set(ME.discordId, { id: ME.discordId, name: 'Nick', roles: ['r-member'] }); people.set('boss', { id: 'boss', name: 'The Boss', roles: ['r-member', 'r-admin'] }); people.set('new', { id: 'new', name: ME.name, roles: [] }); start('open'); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('contracts on the table', () => {
  it('knows from the bot which of them the driver has accepted', async () => {
    const real = contracts.contracts; try {
      (contracts as any).contracts = [...real.filter((c: any) => c.status !== 'rumoured'), ...['one', 'two', 'three'].map((p, i) => ({ id: `s5-90${i}`, driver: `New Driver ${'ABC'[i]}`, team: 'KV Group', league: 'L1', role: 'reserve', signed: '2026-12-28', until: 5, clause: null, status: 'rumoured', proposal: p }))];
      kv.set('p:one', JSON.stringify({ id: 'one', stage: 'board' })); kv.set('p:two', JSON.stringify({ id: 'two', stage: 'driver' })); await desk.tick();
      expect(desk.hub.open_().deals.map((d) => [d.name, d.state]).sort()).toEqual([['New Driver A', 'agreed'], ['New Driver B', 'offered'], ['New Driver C', 'offered']]);
    } finally { (contracts as any).contracts = real; }
  });
});
describe('the way in', () => {
  it('goes through the address Discord already knows, comes back to the Motorhome, and keeps its own sessions', async () => {
    vi.stubGlobal('fetch', async (u: string | URL) => { const url = String(u); return url.endsWith('/token') ? Response.json({ access_token: 'x' }) : url.endsWith('/revoke') ? new Response('') : url.endsWith('/@me') ? Response.json({ id: ME.discordId }) : Response.json({ nick: 'Nick', roles: ['r-member'], user: { id: ME.discordId, username: 'n' } }); });
    const m = (path: string, headers = {}) => marketWeb(new Request(WORKER + path, { headers }), new URL(WORKER + path), env, 'off'), ask = async (from: string, app = '&app=hub') => m(`/market/login?c=${await sha(SECRET)}&from=${encodeURIComponent(from)}${app}`);
    const r = (await ask(SITE))!, to = new URL(r.headers.get('location')!); expect(to.searchParams.get('redirect_uri')).toBe(`${WORKER}/market/callback`); expect(await ask(SITE, '')).toBeNull(); // the market itself is off here
    expect((await ask('https://evil.example'))!.status).toBe(400);
    const back = (await m(`/market/callback?code=1&state=${encodeURIComponent(to.searchParams.get('state')!)}`, { cookie: r.headers.get('set-cookie')!.split(';')[0] }))!, home = new URL(back.headers.get('location')!); expect(home.origin + home.pathname).toBe(`${SITE}/motorhome/`);
    const s = await post('session', { code: new URLSearchParams(home.hash.slice(1)).get('code'), secret: SECRET }); expect(s.ok).toBe(true); expect((await post('me', {}, s.token)).driver.name).toBe(ME.name);
  });
  it('turns away strangers, made-up sessions, a market session, other sites and anyone not verified', async () => {
    expect((await post('me')).status).toBe(401); expect((await post('me', {}, 'a.b')).status).toBe(401); expect((await post('me', {}, await seal(env, 'session', { id: 'x', exp: Date.now() + 1e6 }))).status).toBe(401);
    expect((await go('/hub/api/me', { method: 'POST', origin: 'https://evil.example' }))!.status).toBe(403); expect((await go('/hub/api/me', { method: 'POST', origin: PREVIEW }))!.status).toBe(403); expect((await go('/hub/api/public', { origin: null }))!.status).toBe(403);
    expect((await signIn('new')).error).toMatch(/Member role/); expect((await signIn('gone')).error).toMatch(/Join the AFO/); expect(await go('/hub/other')).toBeNull(); expect((await post('tick')).status).toBe(404); expect((await post('code')).status).toBe(404);
  });
  it('a code works once, and leaving the server ends the session within ten minutes', async () => {
    const s = await signIn(ME.discordId); expect(s.ok).toBe(true); expect((await post('session', { code: `code-${ME.discordId}`, secret: SECRET })).status).toBe(401); expect((await post('me', {}, s.token)).ok).toBe(true);
    people.delete(ME.discordId); expect((await post('me', {}, s.token)).ok).toBe(true); time += 11 * 60_000; expect((await post('me', {}, s.token)).status).toBe(401); time -= 11 * 60_000; expect((await post('me', {}, s.token)).status).toBe(401);
    people.set(ME.discordId, { id: ME.discordId, name: 'Nick', roles: ['r-member'] }); const t = await signIn(ME.discordId); await post('logout', {}, t.token); expect((await post('me', {}, t.token)).status).toBe(401);
  });
});

describe('what people get', () => {
  it('a driver acts only as himself, whatever he sends', async () => {
    const s = await signIn(ME.discordId), other = desk.hub.grid.racers.find((r) => r.id && r.id !== ME.discordId)!; const v = await post('do', { as: other?.key ?? 'x', action: { do: 'open', level: 'everyone', key: 'somebody-else' } }, s.token); expect(v.driver.name).toBe(ME.name); expect(v.test).toBeUndefined(); expect(v.say).toMatch(/Transfers page/);
    expect((await post('do', { action: { do: 'testRace' } }, s.token)).error).toMatch(/isn't known/); expect((await post('do', { action: { do: 'wipe' } }, s.token)).ok).toBe(false); expect((await post('do', { action: 'x' }, s.token)).ok).toBe(false);
  });
  it('his helmet: the bot is told who he is by the session, never by what he sends', async () => {
    const s = await signIn(ME.discordId), told: any[] = [], req = (token?: string, body = {}) => hubWeb(new Request(`${WORKER}/hub/api/helmet`, { method: 'POST', body: JSON.stringify(body), headers: { origin: SITE, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } }), new URL(`${WORKER}/hub/api/helmet`), env, mode, async (him) => { told.push(him); return { ok: true, cars: [] }; });
    expect((await req())!.status).toBe(401); expect((await req(s.token, { as: 'walter-dunk', him: { name: 'X' } }))!.status).toBe(200); expect(told).toHaveLength(1); expect(told[0]).toMatchObject({ id: ME.discordId, name: ME.name, admin: false }); expect(told[0].seats.length).toBeGreaterThan(0); expect(told[0].seats.every((x: any) => ['main', 'loan'].includes(x.role))).toBe(true);
    expect((await post('helmet', {}, s.token)).status).toBe(404); // and nothing without the part that knows the cars
  });
  it('old posts can be read a page at a time, and nothing else can be asked for', async () => {
    const r = (await go(`/hub/api/older?before=${Date.now()}`))!; expect(await r.json()).toMatchObject({ ok: true, since: 0, quotes: [], past: { settled: [] } }); expect(r.headers.get('cache-control')).toContain('max-age=300'); expect((await go('/hub/api/older?before=x'))!.status).toBe(404); expect((await go('/hub/api/older'))!.status).toBe(404);
  });
  it('the public page holds no accounts and nothing private', async () => {
    const s = await signIn(ME.discordId); await post('do', { action: { do: 'open', level: 'bosses' } }, s.token); const r = (await go('/hub/api/public'))!, x = await r.text(); expect(r.headers.get('cache-control')).toContain('max-age=60'); expect(x).not.toMatch(/\d{17,}/); expect(JSON.parse(x).open).toEqual([]);
    const v = JSON.stringify(await post('me', {}, (await signIn('boss')).token)); expect(v).not.toMatch(/\d{17,}/); // not even to a boss
  });
  it('hidden: administrators only, who may look at it as anyone, and nobody else hears of it', async () => {
    start('hidden'); expect((await signIn(ME.discordId)).error).toMatch(/not open yet/); const s = await signIn('boss'); expect((await go('/hub/api/public'))!.status).toBe(404); expect((await post('me', {}, s.token, { origin: PREVIEW })).ok).toBe(true);
    const first = await post('me', {}, s.token), k = first.test.drivers.find((d: any) => d.name === ME.name).key, v = await post('do', { as: k, action: { do: 'rumour', team: 'KV Group' } }, s.token); expect(v.driver.rumour ?? v.error).toBeTruthy(); expect(v.test.as).toBe(k);
    expect((await post('me', { as: 'team:KV Group' }, s.token)).teams[0].name).toBe('KV Group'); await post('do', { as: 'team:KV Group', action: { do: 'askTrial', team: 'KV Group', key: k } }, s.token);
    const t = await desk.tick(); expect(t.notes.every((x) => x.user === 'boss' && x.text.startsWith('(Test) '))).toBe(true); expect((await post('do', { action: { do: 'wipe' } }, s.token)).say).toBe('Wiped clean.');
  });
});

describe('the five-minute job', () => {
  it('keeps what it knew when GitHub or the workbook is down, and says so before it knows anything', async () => {
    down = true; const s = await signIn(ME.discordId); expect((await post('me', {}, s.token)).status).toBe(503); expect((await desk.tick()).log[0]).toMatch(/could not be read/); down = false; await desk.tick(); expect(desk.hub.grid.racers.length).toBeGreaterThan(50); expect(desk.hub.grid.rounds.length).toBeGreaterThan(8);
    down = true; time += 13 * 3600_000; await desk.tick(); expect(desk.hub.grid.racers.length).toBeGreaterThan(50); expect(desk.hub.grid.rounds.length).toBeGreaterThan(8);
  });
  it('an update never writes stories from what an older version knew, and works them out again', async () => {
    const store = papers(); start('open', store); await desk.tick(); const team = desk.hub.grid.works!.L1.find((t) => t.pts > 0)!.name, old = JSON.parse(store.get('grid')!); delete old.works; for (const r of old.racers) { delete r.until; delete r.nextMain; }
    store.set('grid', JSON.stringify(old)); store.set('grid:v', '1'); store.put('quote', 'q1', JSON.stringify({ id: 'q1', key: `team:${team}`, league: 'L1', round: 6, track: '', q: '?', text: 'Yes.', tone: 0, at: time, boss: true, team, on: 'style' })); store.put('fact', 'q:q1', JSON.stringify({ id: 'q:q1', f: { team: { is: 'team', season: 5, team, league: 'L1', drivers: [], signed: [] } } }));
    start('open', store); expect(desk.hub.open_().quotes.find((q) => q.id === 'q1')!.f).toBeUndefined(); await desk.tick(); expect(desk.hub.open_().quotes.find((q) => q.id === 'q1')!.f!.team!.pos).toBeGreaterThan(0);
  });
  it('hands accepted call-outs to the market, once', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2027-01-05T12:00:00Z') }); time = Date.now(); await desk.tick(); const [a, b] = desk.hub.grid.racers.filter((r) => r.id && r.seats.some((x) => x.league === 'L1' && x.role === 'main')), p = (r: any) => desk.hub.person({ id: r.id, name: '', admin: false });
    expect(desk.hub.act(p(a), { do: 'call', league: 'L1', key: b.key, line: 0 }).ok).toBe(true); expect(desk.hub.act(p(b), { do: 'answerCall', id: desk.hub.view(p(b)).driver!.calls[0].id, yes: true, line: 0 }).ok).toBe(true);
    const sent: string[] = []; for (let t = await desk.tick(); t.notes.length; t = await desk.tick()) sent.push(...t.notes.map((n) => n.user)); expect(JSON.parse(kv.get('hub:pairs:open')!)).toMatchObject({ round: 7, pairs: { L1: [[a.key, b.key]] } }); expect(sent.filter((u) => u !== 'boss')).toEqual([b.id, a.id]); expect(sent.length).toBeLessThan(30); // team bosses get their invitations from the press in between
  });
});

describe('the room itself', () => {
  it.each(['hidden', 'open'] as const)('keeps everything through a restart, on real SQLite, with sessions apart (%s)', async (m) => {
    vi.resetModules(); vi.doMock('../src/data/hub.json', () => ({ default: { ...hubJson, mode: m } }));
    const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite'), raw = new DatabaseSync(':memory:');
    const state = { storage: { sql: { exec: (q: string, ...v: any[]) => ({ toArray: () => { const s = raw.prepare(q); return /^\s*SELECT/i.test(q) ? s.all(...v) : (s.run(...v), []); } }) } } } as any;
    const { HubRoom } = await import('../contracts-bot/src/hub'), secrets = { DISCORD_BOT_TOKEN: 't', GUILD_ID: 'g', GITHUB_TOKEN: 'x', GITHUB_REPO: 'a/b', GITHUB_BRANCH: 'main', PENDING: { get: async (k: string) => kv.get(k) ?? null, put: async (k: string, v: string) => { kv.set(k, v); }, delete: async () => {} } } as any;
    vi.stubGlobal('fetch', async (u: string | URL) => { const url = String(u); if (url.endsWith('/roles')) return Response.json([{ id: 'r-admin', name: 'Administrator', permissions: '8' }]); if (url.includes('/members/boss')) return Response.json({ nick: 'The Boss', roles: ['r-admin'], user: { id: 'boss', username: 'b' } }); if (url.includes('contracts.json')) return Response.json(contracts); if (url.includes('drivers.json')) return Response.json(drivers); return pages.has(url) ? new Response(pages.get(url)) : new Response('', { status: 404 }); });
    const send = async (r: any, b: object) => (await r.fetch(new Request('https://hub/', { method: 'POST', body: JSON.stringify(b) }))).json(), room = new HubRoom(state, secrets);
    expect(await send(room, { op: 'code', id: 'c', challenge: 'h', person: { id: 'boss', name: 'The Boss', roles: ['r-admin'] } })).toEqual({ ok: true }); expect((await send(room, { op: 'session', id: 'c', challenge: 'h', session: 's', exp: Date.now() + 1e6 })).ok).toBe(true);
    const v = await send(room, { op: 'me', session: 's' }); expect(v.ok).toBe(true); expect(v.teams.length).toBeGreaterThan(20); const names = contracts.contracts.filter((c: any) => c.status === 'active'), k = m === 'hidden' ? v.test.drivers[0].key : keyOf(names[0].driver);
    if (m === 'open') { expect(v.test).toBeUndefined(); expect((await send(room, { op: 'me', session: 's', as: k })).driver).toBeUndefined(); expect((await send(room, { op: 'do', session: 's', as: k, action: { do: 'open', level: 'everyone' } })).ok).toBe(false); expect((await send(room, { op: 'do', session: 's', action: { do: 'testRace', league: 'L1' } })).ok).toBe(false); expect((await send(room, { op: 'do', session: 's', action: { do: 'wipe' } })).ok).toBe(false); expect((await send(room, { op: 'tick' })).log).toEqual([]); expect((await send(new HubRoom(state, secrets), { op: 'public' })).ok).toBe(true); expect((raw.prepare('SELECT DISTINCT book FROM docs').all() as any[]).every((r) => r.book === 'open')).toBe(true); vi.doUnmock('../src/data/hub.json'); return; }
    expect((await send(room, { op: 'do', session: 's', as: k, action: { do: 'open', level: 'everyone' } })).say).toMatch(/Transfers page/); expect((await send(room, { op: 'tick' })).log).toEqual([]);
    const again = new HubRoom(state, secrets); expect((await send(again, { op: 'public', session: 's' })).open[0].key).toBe(k); expect((await send(again, { op: 'nonsense', session: 's' })).status).toBe(404); expect((raw.prepare('SELECT DISTINCT book FROM docs').all() as any[]).map((r) => r.book)).toEqual(['test']);
  });
});
