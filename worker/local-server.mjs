// Runs the real trimming code against the real Emperor servers on your machine, no Cloudflare needed.
//   node worker/local-server.mjs                      League 2 is public, League 1 shows "not switched on"
//   L1_USERNAME=... L1_PASSWORD=... node worker/local-server.mjs      to include League 1 (you type the login, it is never stored)
// Then: LIVE_URL=http://127.0.0.1:8788/live npm run dev   and open /live
import { createServer } from 'node:http';
import { normalise } from './src/normalise.ts';

const SERVERS = { l1: 'https://afoofficial.emperorservers.com', l2: 'https://afotwo.emperorservers.com' };
const { L1_USERNAME, L1_PASSWORD } = process.env;
let cookie = null;

async function login() {
  const res = await fetch(`${SERVERS.l1}/login`, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ Username: L1_USERNAME, Password: L1_PASSWORD, RememberMe: 'on' }) });
  return res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') || null;
}
const get = (key) => fetch(`${SERVERS[key]}/api/live-timings/leaderboard.json`, { redirect: 'manual', headers: key === 'l1' && cookie ? { cookie } : {} });

async function league(key) {
  try {
    let res = await get(key);
    if (key === 'l1' && res.status === 302) {
      if (!L1_USERNAME || !L1_PASSWORD) return { status: 'not-configured', message: 'League 1 needs the login.' };
      cookie = await login();
      if (!cookie) return { status: 'error', message: 'League 1 login failed.' };
      res = await get(key);
    }
    if (res.status !== 200) return { status: 'error', message: `Timing server answered ${res.status}.` };
    return { status: 'ok', ...normalise(await res.json()) };
  } catch { return { status: 'error', message: 'Could not reach the timing server.' }; }
}

let cached = { at: 0, body: '' };
createServer(async (req, res) => {
  if (Date.now() - cached.at > 10000) { // same 10 second cache as the Worker, to respect the servers' rate limit
    const [l1, l2] = await Promise.all([league('l1'), league('l2')]);
    cached = { at: Date.now(), body: JSON.stringify({ updated: new Date().toISOString(), l1, l2 }) };
  }
  res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  res.end(cached.body);
}).listen(8788, '127.0.0.1', () => console.log('Live timing (real servers) on http://127.0.0.1:8788/live'));
