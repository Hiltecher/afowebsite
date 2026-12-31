// Signing in to Paddock Market on the website, and everything a stranger might try against it. Discord is played by a stub.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { person, World } from './helpers/market';
import { call, type Engine } from '../contracts-bot/src/market';
import { marketWeb, seal, sha, siteOrigin, unseal, type WebEnv } from '../contracts-bot/src/market-web';

const SITE = 'https://afoleague.uk', WORKER = 'https://bot.example.workers.dev';
let w: World, e: Engine, env: WebEnv, asked: { url: string; init: any }[], who: any, mode: 'open' | 'hidden';
const start = async (m: 'open' | 'hidden') => {
  mode = m; w = new World({ mode: m }); w.time = Date.now(); w.calendar = [{ round: 1, date: new Date(Date.now() - 9 * 864e5).toISOString().slice(0, 10), track: 'Bahrain' }, { round: 2, date: new Date(Date.now() + 864e5).toISOString().slice(0, 10), track: 'Miami' }]; e = w.engine(); w.at(new Date().toISOString());
  env = { DISCORD_APP_ID: 'app', DISCORD_BOT_TOKEN: 'bot-token', DISCORD_CLIENT_SECRET: 'shh', GUILD_ID: 'g', SITE_URL: SITE, MARKET: { idFromName: (n: string) => n, get: () => ({ fetch: async (_: string, i: any) => Response.json(await call(e, JSON.parse(i.body))) }) } as any };
};
const go = (path: string, init: RequestInit & { origin?: string | null } = {}) => { const h = new Headers(init.headers); if (init.origin !== null) h.set('origin', init.origin ?? SITE); return marketWeb(new Request(`${WORKER}${path}`, { ...init, headers: h, redirect: 'manual' }), new URL(`${WORKER}${path}`), env, mode); };
const post = (path: string, body: unknown, token?: string, more = {}) => go(path, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, ...more });
const SECRET = 'a-secret-only-the-page-knows-0123456789';
async function toDiscord(from = SITE) { const r = (await go(`/market/login?c=${await sha(SECRET)}&from=${encodeURIComponent(from)}`, { origin: null }))!; return { r, to: new URL(r.headers.get('location') ?? 'x:y'), cookie: (r.headers.get('set-cookie') ?? '').split(';')[0] }; }
async function signIn(secret = SECRET) { const { to, cookie } = await toDiscord(), back = (await go(`/market/callback?code=abc&state=${encodeURIComponent(to.searchParams.get('state')!)}`, { origin: null, headers: { cookie } }))!, hash = new URLSearchParams(new URL(back.headers.get('location')!).hash.slice(1)); return { back, code: hash.get('code'), problem: hash.get('problem'), r: hash.get('code') ? await post('/market/api/session', { code: hash.get('code'), secret }) : null }; }
const token = async () => ((await (await signIn()).r!.json()) as any).token as string;

beforeEach(async () => {
  asked = []; who = { roles: ['r-member'], nick: 'Fan <@1>', user: { id: '42', username: 'fan' } };
  vi.stubGlobal('fetch', async (u: string | URL, init: any = {}) => {
    const url = String(u); asked.push({ url, init });
    if (url.endsWith('/oauth2/token')) return Response.json({ access_token: 'discord-access' }); if (url.endsWith('/revoke')) return new Response('');
    if (url.endsWith('/users/@me')) return Response.json({ id: '42', username: 'fan' }); if (url.includes('/members/42')) return who ? Response.json(who) : new Response('', { status: 404 }); throw new Error(`unexpected ${url}`);
  });
  await start('open'); w.members.set('42', person('42', 'Fan')); 
});
afterEach(() => vi.unstubAllGlobals());

describe('signing in', () => {
  it('asks Discord only who they are, with state and PKCE, and hands its token straight back', async () => {
    const { r, to } = await toDiscord(); expect(r.status).toBe(302); expect(to.origin + to.pathname).toBe('https://discord.com/oauth2/authorize'); expect(to.searchParams.get('scope')).toBe('identify'); expect(to.searchParams.get('code_challenge_method')).toBe('S256'); expect(to.searchParams.get('redirect_uri')).toBe(`${WORKER}/market/callback`);
    expect(r.headers.get('set-cookie')).toMatch(/^__Host-.*Secure; HttpOnly; SameSite=Lax$/); expect(to.href).not.toContain('shh');
    const own = await toDiscord(); await go(`/market/callback?code=abc&state=${encodeURIComponent(own.to.searchParams.get('state')!)}`, { origin: null, headers: { cookie: own.cookie } });
    const t = asked.find((a) => a.url.endsWith('/token'))!; expect(await sha(new URLSearchParams(t.init.body).get('code_verifier')!)).toBe(own.to.searchParams.get('code_challenge')); const s = await signIn(); expect(s.r!.status).toBe(200); expect(asked.some((a) => a.url.endsWith('/revoke'))).toBe(true);
    const x = (await s.r!.json()) as any; expect(Object.keys(x).sort()).toEqual(['exp', 'name', 'ok', 'token']); expect(JSON.stringify(x)).not.toContain('42"'); expect(new URL(s.back.headers.get('location')!).search).toBe(''); // the code is after the #
    expect(((await (await go('/market/api/me', { headers: { authorization: `Bearer ${x.token}` } }))!.json()) as any).ok).toBe(true);
  });
  it('turns away a state from another browser, a changed one, an old one, and a wrong place to return to', async () => {
    const { to, cookie } = await toDiscord(), st = encodeURIComponent(to.searchParams.get('state')!), back = (state: string, c: string) => go(`/market/callback?code=abc&state=${state}`, { origin: null, headers: { cookie: c } });
    expect((await back(st, ''))!.status).toBe(400); expect((await back(st, '__Host-afo-market=someoneelse'))!.status).toBe(400); expect((await back(`${st}x`, cookie))!.status).toBe(400); expect((await back('', cookie))!.status).toBe(400);
    vi.useFakeTimers({ now: Date.now() + 11 * 60_000, toFake: ['Date'] }); expect((await back(st, cookie))!.status).toBe(400); vi.useRealTimers();
    expect((await toDiscord('https://evil.example')).r.status).toBe(400); expect((await toDiscord('https://afoleague.uk.evil.example')).r.status).toBe(400); expect((await go('/market/login?c=short', { origin: null }))!.status).toBe(400);
  });
  it('a one-time code works once, only with the page\'s own secret, and only for two minutes', async () => {
    expect((await signIn('not-the-right-secret')).r!.status).toBe(401);
    const s = await signIn(); expect((await post('/market/api/session', { code: s.code, secret: SECRET }))!.status).toBe(401);
    const { to, cookie } = await toDiscord(), b = (await go(`/market/callback?code=abc&state=${encodeURIComponent(to.searchParams.get('state')!)}`, { origin: null, headers: { cookie } }))!, code = new URLSearchParams(new URL(b.headers.get('location')!).hash.slice(1)).get('code'); w.time += 3 * 60_000; expect((await post('/market/api/session', { code, secret: SECRET }))!.status).toBe(401);
  });
  it('needs the server and the role', async () => { who = null; expect((await signIn()).problem).toMatch(/Join the AFO Discord/); who = { roles: [], user: { id: '42', username: 'fan' } }; expect((await signIn()).problem).toMatch(/Member role/); });
  it('ends a session when they leave, lose the role, sign out, or an administrator signs everyone out', async () => {
    const me = async (t: string) => (await go('/market/api/me', { headers: { authorization: `Bearer ${t}` } }))!.status; let t = await token(); expect(await me(t)).toBe(200);
    w.time += 11 * 60_000; w.members.set('42', person('42', 'Fan', [])); expect(await me(t)).toBe(401); w.members.set('42', person('42')); expect(await me(t)).toBe(401);
    t = await token(); await post('/market/api/logout', {}, t); expect(await me(t)).toBe(401); t = await token(); await call(e, { op: 'admin', person: person('m', 'm', ['r-admin']), action: 'signout' }); expect(await me(t)).toBe(401);
  });
});

describe('the addresses the page reads', () => {
  it('answers only the website, with no wildcard', async () => {
    for (const origin of [null, 'null', 'https://evil.example', 'http://afoleague.uk', 'https://x.afowebsite.pages.dev', 'http://localhost:4321', 'https://afoleague.uk.evil.example']) expect((await go('/market/api/board', { origin }))!.status, String(origin)).toBe(403);
    const r = (await go('/market/api/board'))!; expect(r.status).toBe(200); expect(r.headers.get('access-control-allow-origin')).toBe(SITE); expect(r.headers.get('access-control-allow-credentials')).toBeNull();
    expect(siteOrigin('https://x.afowebsite.pages.dev', { SITE_URL: SITE }, 'hidden')).toBe(true); expect(siteOrigin('https://x.afowebsite.pages.dev.evil.example', { SITE_URL: SITE }, 'hidden')).toBe(false);
  });
  it('turns away made-up tokens without waking the market', async () => {
    const spy = vi.spyOn(env.MARKET as any, 'get'), fake = await seal({ ...env, DISCORD_BOT_TOKEN: 'other' }, 'session', { id: 'x', exp: Date.now() + 1e6 }), wrongUse = await seal(env, 'login', { id: 'x', exp: Date.now() + 1e6 }), old = await seal(env, 'session', { id: 'x', exp: Date.now() - 1 });
    for (const t of ['', 'x', 'a.b', fake, wrongUse, old, 'x'.repeat(5000)]) for (const op of ['me', 'bet', 'quote']) expect((await (op === 'me' ? go('/market/api/me', { headers: { authorization: `Bearer ${t}` } }) : post(`/market/api/${op}`, {}, t)))!.status).toBe(401);
    expect(spy).not.toHaveBeenCalled(); expect(await unseal(env, 'session', fake)).toBeNull();
  });
  it('refuses odd bodies and methods', async () => { const t = await token(); expect((await post('/market/api/bet', '{"a"', t))!.status).toBe(400); expect((await post('/market/api/bet', '[]', t))!.status).toBe(400); expect((await post('/market/api/bet', JSON.stringify({ x: 'y'.repeat(5000) }), t))!.status).toBe(400); expect((await go('/market/api/bet', { method: 'POST', body: 'a=b', headers: { 'content-type': 'text/plain', authorization: `Bearer ${t}` } }))!.status).toBe(415); expect((await go('/market/api/bet'))!.status).toBe(404); expect((await go('/market/api/admin'))!.status).toBe(404); expect((await post('/market/api/bet', { legs: 'x', stake: {}, odds: [], key: 7 }, t))!.status).toBe(400); });
  it('never lets the page say who is betting, and shows no accounts to anyone', async () => {
    const day = new Date(w.calendar[1].date + 'T12:00:00Z'); expect(day.getTime()).toBeGreaterThan(0); w.time = e.opensAt(w.calendar[1]) + 1000; vi.useFakeTimers({ now: w.time, toFake: ['Date'] });
    try {
      await e.tick(); w.members.set('99', person('99', 'Other')); const t = await token(), b = (e.board() as any).leagues[0].markets[0].options[0];
      const r = (await (await post('/market/api/bet', { legs: [b.id], stake: 50, odds: b.odds, key: 'key-key-key', person: person('99'), user: '99', session: 'x', op: 'admin' }, t))!.json()) as any; expect(r).toMatchObject({ ok: true, coins: 200 }); expect(e.book.bets('s5')[0].user).toBe('42');
      vi.setSystemTime(Date.now() + 120_000); const all = JSON.stringify([await (await go('/market/api/board'))!.json(), await (await go('/market/api/table'))!.json(), await (await go('/market/api/locked'))!.json()]); expect(all).not.toMatch(/"42"|d-[a-z]+-|discordId/); expect(JSON.parse(all)[2].bets).toEqual([]); // nobody's bets before the lock
    } finally { vi.useRealTimers(); }
  });
  it('slows down someone who hammers it', async () => { const t = await token(); let last = 200; for (let i = 0; i < 100; i++) last = (await go('/market/api/me', { headers: { authorization: `Bearer ${t}` } }))!.status; expect(last).toBe(429); });
});

describe('hidden and off', () => {
  it('a test round can be started from the page only while hidden', async () => { const start_ = () => go('/market/api/trial', { method: 'POST', headers: { origin: SITE, 'content-type': 'application/json' }, body: '{"action":"trial"}' }); await start('open'); expect((await start_())!.status).toBe(404); await start('hidden'); expect((await start_())!.status).toBe(401); });
  it('hidden: nothing is public, and members are told it is not open', async () => { await start('hidden'); for (const op of ['board', 'table', 'locked', 'me']) { const r = (await go(`/market/api/${op}`))!; expect(r.status).toBe(401); expect(await r.json()).toEqual({ ok: false, error: 'Please sign in again.' }); } expect((await signIn()).problem).toBe('This is not open yet.'); who.roles = ['r-admin']; w.members.set('42', person('42', 'Boss', ['r-admin'])); expect((await signIn()).r!.status).toBe(200); });
  it('off: the bot answers as if none of this existed', async () => { for (const p of ['/market/login', '/market/api/board', '/market/callback']) expect(await marketWeb(new Request(WORKER + p), new URL(WORKER + p), env, 'off')).toBeNull(); });
});
