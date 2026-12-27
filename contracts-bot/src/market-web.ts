// Paddock Market on the website: signing in with Discord, and the few addresses the page reads. The website and this Worker are on different domains, so
// the browser won't carry a cookie between them. Instead:
//   1. The page makes a secret, keeps it, and sends the browser to /market/login with only its fingerprint.
//   2. Discord says who the person is. We ask it for nothing else (scope "identify"), use its token once and hand it back.
//   3. The browser returns to the page with a one-time code after the #, which is never sent to a server or logged.
//   4. The page swaps the code and its secret for a session. A code is no use without the secret, and works once, for two minutes.
// The session lives in the page for 12 hours at most. It is signed, so a made-up one is turned away here, and it can be ended from our side at any time.
import settingsJson from '../../src/data/market.json';
import hubJson from '../../src/data/hub.json';
import { displayName, type Mode } from './market';

export type WebEnv = { MARKET?: DurableObjectNamespace; HUB?: DurableObjectNamespace; DISCORD_APP_ID: string; DISCORD_BOT_TOKEN: string; DISCORD_CLIENT_SECRET?: string; GUILD_ID: string; SITE_URL: string; /** Local testing only: one extra address the page may be on. Never set this in Cloudflare. */ MARKET_DEV_ORIGIN?: string };
export const mode = settingsJson.mode as Mode;
const LOGIN = 10 * 60_000, SESSION = 12 * 3600_000, BODY = 4000, FRESH = 60_000;

const te = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const sha = async (s: string) => b64(await crypto.subtle.digest('SHA-256', te.encode(s)));
const secret = () => b64(crypto.getRandomValues(new Uint8Array(32)));
/** A key of its own for each use, made from the bot's token, so there is no extra secret to look after. */
const key = (env: WebEnv, use: string) => crypto.subtle.importKey('raw', te.encode(`market:${use}:${env.DISCORD_BOT_TOKEN}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
export async function seal(env: WebEnv, use: string, x: object) { const body = te.encode(JSON.stringify(x)); return `${b64(body)}.${b64(await crypto.subtle.sign('HMAC', await key(env, use), body))}`; }
export async function unseal<T extends { exp: number }>(env: WebEnv, use: string, s: unknown): Promise<T | null> {
  try {
    if (typeof s !== 'string' || s.length > 1000) return null;
    const [body, sig] = s.split('.').map(unb64);
    if (!(await crypto.subtle.verify('HMAC', await key(env, use), sig, body))) return null;
    const x = JSON.parse(new TextDecoder().decode(body)) as T;
    return x.exp > Date.now() ? x : null;
  } catch { return null; }
}

/** Where the page may be: the website, and while the market is hidden, its previews too. */
export function siteOrigin(o: string | null, env: Pick<WebEnv, 'SITE_URL' | 'MARKET_DEV_ORIGIN'>, m: Mode = mode): boolean {
  if (!o) return false;
  if (o === env.SITE_URL || o === env.SITE_URL.replace('://', '://www.') || (!!env.MARKET_DEV_ORIGIN && o === env.MARKET_DEV_ORIGIN)) return true;
  return m === 'hidden' && /^https:\/\/([a-z0-9-]+\.)?afowebsite\.pages\.dev$/.test(o);
}
export const ask = async (env: WebEnv, body: object): Promise<any> => (await env.MARKET!.get(env.MARKET!.idFromName('market')).fetch('https://market/', { method: 'POST', body: JSON.stringify(body) })).json();

// The same answer for everyone, kept for a minute, so a busy page costs the market next to nothing.
const kept = new Map<string, { at: number; body: any }>();
const COOKIE = '__Host-afo-market';

/** The Motorhome (hub.ts) signs people in through here too, because /market/callback is the address Discord knows. Each keeps its own sessions. */
const APPS = { market: { page: 'market', at: 'MARKET', name: 'market' }, hub: { page: 'motorhome', at: 'HUB', name: 'hub' } } as const;
type App = keyof typeof APPS;
const modeOf = (a: App, m: Mode): Mode => (a === 'hub' ? (hubJson.mode as Mode) : m);
const askApp = async (a: App, env: WebEnv, body: object): Promise<any> => { const at = env[APPS[a].at]!; return (await at.get(at.idFromName(APPS[a].name)).fetch(`https://${a}/`, { method: 'POST', body: JSON.stringify(body) })).json(); };
const running = (a: App, env: WebEnv, m: Mode) => modeOf(a, m) !== 'off' && !!env[APPS[a].at];

export async function marketWeb(req: Request, url: URL, env: WebEnv, m: Mode = mode): Promise<Response | null> {
  if (!url.pathname.startsWith('/market/')) return null;
  const path = url.pathname.slice(8), origin = req.headers.get('origin');
  if (path === 'login' && req.method === 'GET') { const app: App = url.searchParams.get('app') === 'hub' ? 'hub' : 'market'; return running(app, env, m) ? login(url, env, m, app) : null; }
  if (path === 'callback' && req.method === 'GET') return running('market', env, m) || running('hub', env, m) ? callback(req, url, env, m) : null;
  if (m === 'off' || !env.MARKET) return null;
  if (!path.startsWith('api/')) return new Response('Not found.', { status: 404 });

  // Everything below is for the page only. The Origin header can't be set by another site's page.
  if (!siteOrigin(origin, env, m)) return new Response('Not from here.', { status: 403 });
  const cors = { 'access-control-allow-origin': origin!, vary: 'origin', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' } });
  const send = (x: any, more: Record<string, string> = {}) => { const { status, ...body } = x; return Response.json(body, { status: x.ok ? 200 : status ?? 400, headers: { ...cors, ...more } }); };
  const op = path.slice(4), get = ['board', 'table', 'locked', 'me'], post = ['session', 'quote', 'bet', 'logout', ...(m === 'hidden' ? ['trial'] : [])];
  if (!(req.method === 'GET' ? get : req.method === 'POST' ? post : []).includes(op)) return send({ ok: false, status: 404, error: 'Not found.' });

  let body: any = {};
  if (req.method === 'POST') {
    if (!/^application\/json\b/.test(req.headers.get('content-type') ?? '')) return send({ ok: false, status: 415, error: 'Send JSON.' });
    const text = await req.text();
    try { if (text.length > BODY) throw 0; body = JSON.parse(text); if (!body || typeof body !== 'object' || Array.isArray(body)) throw 0; } catch { return send({ ok: false, error: "That didn't come through properly. Please try again." }); }
  }
  if (op === 'session') {
    if (typeof body.code !== 'string' || typeof body.secret !== 'string' || body.code.length > 100 || body.secret.length > 200) return send({ ok: false, error: 'Please sign in again.' });
    const id = secret(), exp = Date.now() + SESSION, r = await ask(env, { op, id: await sha(body.code), challenge: await sha(body.secret), session: await sha(id), exp });
    return send(r.ok ? { ok: true, name: r.name, token: await seal(env, 'session', { id, exp }), exp } : r);
  }
  const open = m === 'open' && ['board', 'table', 'locked'].includes(op);
  if (open) {
    const had = kept.get(op);
    if (!had || Date.now() - had.at > FRESH) { const x = await ask(env, { op }); if (!x.ok) return had ? send(had.body) : send(x); kept.set(op, { at: Date.now(), body: x }); }
    return send(kept.get(op)!.body, { 'cache-control': 'public, max-age=60' });
  }
  const token = await unseal<{ id: string; exp: number }>(env, 'session', (req.headers.get('authorization') ?? '').replace(/^Bearer /, ''));
  if (!token) return send({ ok: false, status: 401, error: 'Please sign in again.' });
  const { legs, stake, odds, key: once, action } = body;
  return send(await ask(env, { op, session: await sha(token.id), legs, stake, odds, key: once, action }));
}

type State = { c: string; back: string; bind: string; v: string; exp: number; app?: App };
const page = (text: string, status: number, headers: Record<string, string> = {}) => new Response(text, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', ...headers } });
/** Discord's own PKCE secret, worked out from the sign-in's nonce so that it never has to be stored or shown. */
const pkce = async (env: WebEnv, v: string) => b64(await crypto.subtle.sign('HMAC', await key(env, 'pkce'), te.encode(v)));

async function login(url: URL, env: WebEnv, m: Mode, app: App) {
  const c = url.searchParams.get('c') ?? '', back = url.searchParams.get('from') ?? env.SITE_URL;
  if (!/^[\w-]{43}$/.test(c) || !siteOrigin(back, env, modeOf(app, m))) return page('That sign-in link is not right. Go back to the website and try again.', 400);
  if (!env.DISCORD_CLIENT_SECRET) return page('Signing in is not set up yet.', 503);
  const bind = secret(), v = secret(), state = await seal(env, 'login', { c, back, bind: await sha(bind), v, exp: Date.now() + LOGIN, app } satisfies State);
  const to = new URL('https://discord.com/oauth2/authorize');
  to.search = new URLSearchParams({ client_id: env.DISCORD_APP_ID, response_type: 'code', scope: 'identify', redirect_uri: `${url.origin}/market/callback`, state, code_challenge: await sha(await pkce(env, v)), code_challenge_method: 'S256', prompt: 'none' }).toString();
  return page('', 302, { location: to.href, 'set-cookie': `${COOKIE}=${bind}; Path=/; Max-Age=600; Secure; HttpOnly; SameSite=Lax` });
}

async function callback(req: Request, url: URL, env: WebEnv, m: Mode) {
  const s = await unseal<State>(env, 'login', url.searchParams.get('state')), bind = /(?:^|;\s*)__Host-afo-market=([\w-]+)/.exec(req.headers.get('cookie') ?? '')?.[1], app: App = s?.app === 'hub' ? 'hub' : 'market';
  // The state must be ours, recent, and from this very browser.
  if (!s || !bind || (await sha(bind)) !== s.bind || !siteOrigin(s.back, env, modeOf(app, m)) || !running(app, env, m)) return page('That sign-in has expired. Go back to the website and try again.', 400);
  const home = (what: Record<string, string>) => page('', 302, { location: `${s.back}/${APPS[app].page}/#${new URLSearchParams(what)}`, 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax` });
  const code = url.searchParams.get('code');
  if (!code) return home({ problem: 'Sign-in was cancelled.' });
  try {
    const basic = `Basic ${btoa(`${env.DISCORD_APP_ID}:${env.DISCORD_CLIENT_SECRET}`)}`, form = { 'content-type': 'application/x-www-form-urlencoded', authorization: basic };
    const t = await fetch('https://discord.com/api/oauth2/token', { method: 'POST', headers: form, body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: `${url.origin}/market/callback`, code_verifier: await pkce(env, s.v) }) });
    if (!t.ok) { await t.body?.cancel(); throw new Error(`token ${t.status}`); }
    const access = ((await t.json()) as { access_token: string }).access_token;
    const u = await fetch('https://discord.com/api/v10/users/@me', { headers: { authorization: `Bearer ${access}` } });
    if (!u.ok) { await u.body?.cancel(); throw new Error(`user ${u.status}`); }
    const user = (await u.json()) as { id: string };
    // We know who it is now, so the access Discord gave us is handed straight back.
    await fetch('https://discord.com/api/oauth2/token/revoke', { method: 'POST', headers: form, body: new URLSearchParams({ token: access, token_type_hint: 'access_token' }) }).then((r) => r.body?.cancel(), () => {});
    const g = await fetch(`https://discord.com/api/v10/guilds/${env.GUILD_ID}/members/${encodeURIComponent(user.id)}`, { headers: { authorization: `Bot ${env.DISCORD_BOT_TOKEN}` } });
    if (!g.ok) await g.body?.cancel();
    if (!g.ok && g.status !== 404) throw new Error(`member ${g.status}`);
    const mem = g.ok ? ((await g.json()) as any) : null, once = secret();
    const r = await askApp(app, env, { op: 'code', id: await sha(once), challenge: s.c, person: mem && { id: user.id, name: displayName(mem), roles: mem.roles } });
    return home(r.ok ? { code: once } : { problem: r.error });
  } catch (e: any) {
    console.error('market sign-in failed', String(e?.message ?? e));
    return home({ problem: "Discord didn't let us check who you are. Please try again." });
  }
}
