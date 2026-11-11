// AFO live timing proxy (Cloudflare Worker).
// Browsers cannot call the Emperor servers directly (no CORS headers, tight rate limits, and the payload carries Steam IDs),
// so this fetches each league's leaderboard at most once per CACHE_SECONDS, trims it with normalise(), and serves one small JSON file.
//
// Secrets (wrangler secret put ...): L1_USERNAME, L1_PASSWORD. League 1's timing page needs the shared read-only login; League 2's is public.
import { normalise, type LiveLeague, type RawLeaderboard } from './normalise';

const SERVERS = {
  l1: 'https://afoofficial.emperorservers.com',
  l2: 'https://afotwo.emperorservers.com',
} as const;
const CACHE_SECONDS = 10;
const ALLOWED = ['https://afoleague.uk', 'https://www.afoleague.uk'];

export interface Env { L1_USERNAME?: string; L1_PASSWORD?: string }
type Result = ({ status: 'ok' } & LiveLeague) | { status: 'error' | 'not-configured'; message: string };

let l1Cookie: string | null = null; // survives between requests while the isolate stays warm

async function login(env: Env): Promise<string | null> {
  if (!env.L1_USERNAME || !env.L1_PASSWORD) return null;
  const res = await fetch(`${SERVERS.l1}/login`, {
    method: 'POST', redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ Username: env.L1_USERNAME, Password: env.L1_PASSWORD, RememberMe: 'on' }),
  });
  const cookies = res.headers.getSetCookie?.() ?? [];
  const jar = cookies.map((c) => c.split(';')[0]).join('; ');
  return jar || null;
}

async function board(base: string, cookie?: string | null): Promise<Response> {
  return fetch(`${base}/api/live-timings/leaderboard.json`, { redirect: 'manual', headers: cookie ? { cookie } : {} });
}

async function league(key: 'l1' | 'l2', env: Env): Promise<Result> {
  try {
    let res = await board(SERVERS[key], key === 'l1' ? l1Cookie : null);
    if (key === 'l1' && (res.status === 302 || res.status === 401)) {
      if (!env.L1_USERNAME || !env.L1_PASSWORD) return { status: 'not-configured', message: 'League 1 timing needs the L1 login set as Worker secrets.' };
      l1Cookie = await login(env);
      if (!l1Cookie) return { status: 'error', message: 'League 1 login failed.' };
      res = await board(SERVERS.l1, l1Cookie);
    }
    if (res.status !== 200) return { status: 'error', message: `Timing server answered ${res.status}.` };
    return { status: 'ok', ...normalise((await res.json()) as RawLeaderboard) };
  } catch (e) {
    return { status: 'error', message: 'Could not reach the timing server.' };
  }
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const origin = req.headers.get('origin') ?? '';
    const cors: Record<string, string> = {
      'access-control-allow-origin': ALLOWED.includes(origin) || /^http:\/\/localhost:\d+$/.test(origin) ? origin : ALLOWED[0],
      vary: 'origin',
    };
    const url = new URL(req.url);
    if (req.method !== 'GET' || url.pathname !== '/live') return new Response('Not found', { status: 404, headers: cors });

    // One shared copy per CACHE_SECONDS, whatever the origin, so visitors never multiply requests to the game servers.
    const key = new Request(`${url.origin}/live`);
    const cache = caches.default;
    let res = await cache.match(key);
    if (!res) {
      const [l1, l2] = await Promise.all([league('l1', env), league('l2', env)]);
      res = new Response(JSON.stringify({ updated: new Date().toISOString(), l1, l2 }), {
        headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${CACHE_SECONDS}` },
      });
      ctx.waitUntil(cache.put(key, res.clone()));
    }
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
    return out;
  },
};
