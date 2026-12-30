// Cloudflare Worker entry for Joao Contracts. Discord sends every slash command and button press here over HTTP,
// so there is no bot process to keep online. Set this Worker's URL as the "Interactions Endpoint URL" in the Discord Developer Portal.
//
// Secrets (Cloudflare dashboard, Worker settings, Variables and Secrets; or npx wrangler secret put NAME):
//   DISCORD_PUBLIC_KEY, DISCORD_BOT_TOKEN, GITHUB_TOKEN, and SERVER_USERNAME, SERVER_PASSWORD (the bot's account on the race servers).
// Vars (wrangler.toml): DISCORD_APP_ID, GUILD_ID, MANAGER_ROLE_NAME, BOARD_ROLE_IDS, GITHUB_REPO, GITHUB_BRANCH, SITE_URL.
// Visit /setup once (and after changing commands.json) to register the slash commands on the server.
import { handle, weeklyRoundup, syncRumours, londonToday, type ContractsDoc, type Deps, type Interaction } from './bot';
import { guard, reach } from './answer';
import { norm } from '../../src/lib/contract-rules';
import { loadStarts } from '../../src/lib/starts';
import { loadEntries, loadRoster } from '../../src/lib/roster';
import { steamLookup } from './join';
import { pack, type Bucket } from './garage';
import { sweep, uploads } from './liveries';
import type { GarageDoc } from '../../src/lib/garage';
import type { DriversDoc } from '../../src/lib/driver-rules';
import type { LineupsDoc } from '../../src/lib/lineup-rules';
import { accessProblems, findStream, permsIn, tick, type ChannelInfo } from './raceweek';
import { emperor } from './emperor';
import { serverStatus, serverTick } from './server';
import { listen, live } from './live';
export { LiveHub } from './live';
import { marketTick } from './market-tick';
import { ask, marketWeb, mode as marketMode } from './market-web';
import { marketCommands } from './market-discord';
export { MarketHub } from './market';
import { askHub, hubTick, hubWeb } from './hub';
import { mine } from './helmets';
import { DM_COMMANDS } from './messages';
export { HubRoom } from './hub';
import sync from '../../src/data/server-sync.json';
import commands from '../commands.json';

export interface Env {
  DISCORD_PUBLIC_KEY: string;
  DISCORD_APP_ID: string;
  DISCORD_BOT_TOKEN: string;
  GUILD_ID: string;
  MANAGER_ROLE_NAME: string;  // e.g. Manager
  GITHUB_TOKEN: string;
  GITHUB_REPO: string;      // e.g. Hiltecher/afowebsite
  GITHUB_BRANCH: string;    // main
  BOARD_ROLE_IDS: string;   // comma-separated, optional: server admins and Manage Server members are always board
  SITE_URL: string;
  MEMBER_ROLE_NAME?: string; // role the Verify button gives (default "Member")
  ADMIN_ROLE_NAME?: string;  // role that can approve contract moves, besides anyone with the Administrator permission
  REGISTRATION_CHANNEL_NAME?: string; // forum the lineup posts go in (default "registration")
  YOUTUBE_CHANNEL_ID?: string; // channel the race streams go out on
  NEWS_CHANNEL_NAME?: string; // channel the weekly transfer round-up goes to (default "news")
  PENDING: KVNamespace;
  SERVER_USERNAME?: string;  // the bot's own account on the Emperor servers
  SERVER_PASSWORD?: string;
  MARKET?: DurableObjectNamespace; // Paddock Market (market.ts)
  DISCORD_CLIENT_SECRET?: string; // signing in to it on the website (market-web.ts)
  HUB?: DurableObjectNamespace; // the Motorhome, the drivers' own area (hub.ts)
  LIVE?: DurableObjectNamespace; // the Race Centre's live hub (live.ts)
  VERSION?: { id: string }; // which build this is, so the hub knows when a newer one is out
  LIVERIES?: R2Bucket; // skins for the Garage page (wrangler.toml)
}

const PATH = 'src/data/contracts.json';
const LINEUPS_PATH = 'src/data/lineups.json';
const DRIVERS_PATH = 'src/data/drivers.json';
const GARAGE_PATH = 'src/data/garage.json';

const hex = (h: string) => new Uint8Array(h.match(/../g)!.map((b) => parseInt(b, 16)));

async function verify(req: Request, body: string, key: string) {
  const sig = req.headers.get('x-signature-ed25519');
  const ts = req.headers.get('x-signature-timestamp');
  if (!sig || !ts) return false;
  try {
    const k = await crypto.subtle.importKey('raw', hex(key), { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify('Ed25519', k, hex(sig), new TextEncoder().encode(ts + body));
  } catch {
    return false;
  }
}

const b64 = {
  // Written for speed: the free plan gives each request 10 ms, and garage.json is 70 KB and growing.
  decode: (s: string) => { const bin = atob(s.replace(/\n/g, '')), bytes = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k); return new TextDecoder().decode(bytes); },
  encode: (s: string) => { const bytes = new TextEncoder().encode(s); let bin = ''; for (let k = 0; k < bytes.length; k += 8192) bin += String.fromCharCode(...bytes.subarray(k, k + 8192)); return btoa(bin); },
};

/** Nobody waits for ever for another service: a command has about 25 seconds in all. */
const WAIT = 8000, SAVE = 12_000;

function github<T = ContractsDoc>(env: Env, path = PATH) {
  const url = `https://api.github.com/repos/${env.GITHUB_REPO}/contents/${path}`;
  const headers = { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'joao-contracts', 'x-github-api-version': '2022-11-28' };
  return {
    async read() {
      const res = await reach('GitHub', () => fetch(`${url}?ref=${env.GITHUB_BRANCH}`, { headers, signal: AbortSignal.timeout(WAIT) }));
      if (!res.ok) throw new Error(`GitHub read failed (${res.status}).`);
      const j = (await res.json()) as { content: string; sha: string };
      return { doc: JSON.parse(b64.decode(j.content)) as T, sha: j.sha };
    },
    async write(doc: T, sha: string, message: string) {
      const res = await reach('GitHub', () => fetch(url, {
        signal: AbortSignal.timeout(SAVE), method: 'PUT', headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ message, sha, branch: env.GITHUB_BRANCH, content: b64.encode(JSON.stringify(doc, null, 2) + '\n') }),
      }));
      if (!res.ok) throw new Error(`GitHub write failed (${res.status}${res.status === 409 ? ' conflict' : ''}).`);
    },
  };
}

const discordApi = (env: Env, path: string, init: RequestInit = {}) =>
  reach('Discord', () => fetch(`https://discord.com/api/v10${path}`, { signal: AbortSignal.timeout(WAIT), ...init, headers: { authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, 'content-type': 'application/json', ...(init.headers ?? {}) } }));

/** Waits and tries again when Discord says it is being asked too often. */
async function patiently(go: () => Promise<Response>) {
  for (let attempt = 0; ; attempt++) {
    const res = await go();
    if (res.status !== 429 || attempt >= 3) return res;
    const wait = Number(((await res.json().catch(() => ({}))) as any).retry_after ?? 1);
    await new Promise((r) => setTimeout(r, Math.min(10, wait) * 1000 + 100));
  }
}
const discordRetry = (env: Env, path: string, init: RequestInit = {}) => patiently(() => discordApi(env, path, init));

function discordDeps(env: Env): NonNullable<Deps['discord']> {
  const g = `/guilds/${env.GUILD_ID}`;
  return {
    async roles() {
      const res = await discordRetry(env, `${g}/roles`);
      if (!res.ok) throw new Error(`Discord roles lookup failed (${res.status}).`);
      return res.json();
    },
    async members() {
      // Needs "Server Members Intent" switched on for the bot in the Developer Portal.
      const all: any[] = [];
      let after = '0';
      for (;;) {
        const res = await discordRetry(env, `${g}/members?limit=1000&after=${after}`);
        if (!res.ok) throw new Error(res.status === 403
          ? 'Discord refused the member list. Switch on "Server Members Intent" on the Bot page of the Developer Portal.'
          : `Discord member list failed (${res.status}).`);
        const page = (await res.json()) as any[];
        all.push(...page);
        if (page.length < 1000) return all;
        after = page[page.length - 1].user.id;
      }
    },
    async member(userId) {
      const res = await discordRetry(env, `${g}/members/${userId}`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Discord member lookup failed (${res.status}).`);
      return res.json();
    },
    async setRoles(userId, roles, reason) {
      const res = await discordRetry(env, `${g}/members/${userId}`, {
        method: 'PATCH', body: JSON.stringify({ roles }), headers: { 'x-audit-log-reason': encodeURIComponent(reason) },
      });
      if (!res.ok) throw new Error(`Discord refused the role change for ${userId} (${res.status}): ${(await res.text()).slice(0, 200)}`);
    },
    async post(channelName, body) {
      const res = await discordRetry(env, `${g}/channels`);
      if (!res.ok) throw new Error(`Discord channel list failed (${res.status}).`);
      const all = ((await res.json()) as { id: string; name: string; type: number }[]).filter((c) => c.type === 0 || c.type === 5);
      const named = (n: string) => all.find((c) => norm(c.name) === norm(n));
      const ch = named(channelName) ?? (channelName === 'logs' ? named('admins') : undefined); // a log is never lost because the channel was renamed
      if (!ch) throw new Error(`No text channel named "${channelName}".`);
      const sent = await discordRetry(env, `/channels/${ch.id}/messages`, { method: 'POST', body: JSON.stringify(body) });
      if (!sent.ok) throw new Error(`Discord refused the post (${sent.status}): ${(await sent.text()).slice(0, 200)}`);
    },
    async open(channelName, title, body) {
      const res = await discordRetry(env, `${g}/channels`);
      if (!res.ok) throw new Error(`Discord channel list failed (${res.status}).`);
      const want = norm(channelName);
      const ch = ((await res.json()) as { id: string; name: string; type: number }[]).find((c) => [0, 5, 15].includes(c.type) && norm(c.name) === want);
      if (!ch) throw new Error(`No channel named "${channelName}".`);
      const forum = ch.type === 15;
      const sent = await discordRetry(env, `/channels/${ch.id}/${forum ? 'threads' : 'messages'}`, { method: 'POST', body: JSON.stringify(forum ? { name: title.slice(0, 100), message: body } : body) });
      if (!sent.ok) throw new Error(`Discord refused the post (${sent.status}): ${(await sent.text()).slice(0, 200)}`);
      const made = (await sent.json()) as { id: string };
      // A forum post's first message has the same id as the post itself.
      return { channel: forum ? made.id : ch.id, message: made.id };
    },
    async edit(channel, message, body) {
      const go = () => discordRetry(env, `/channels/${channel}/messages/${message}`, { method: 'PATCH', body: JSON.stringify(body) });
      let res = await go();
      if (res.status === 400) { // a quiet forum post archives itself: reopen it and try again
        await discordRetry(env, `/channels/${channel}`, { method: 'PATCH', body: JSON.stringify({ archived: false }) });
        res = await go();
      }
      if (!res.ok) throw new Error(`Discord refused the edit (${res.status}): ${(await res.text()).slice(0, 200)}`);
    },
    async send(channel, body) {
      const res = await discordRetry(env, `/channels/${channel}/messages`, { method: 'POST', body: JSON.stringify(body) });
      if (!res.ok) throw new Error(`Discord refused the post (${res.status}): ${(await res.text()).slice(0, 200)}`);
    },
    async remove(channel) {
      const res = await discordRetry(env, `/channels/${channel}`, { method: 'DELETE' });
      if (!res.ok) console.error(`could not delete duplicate post ${channel} (${res.status})`);
    },
    async addRole(userId, roleId, reason) {
      const res = await discordRetry(env, `${g}/members/${userId}/roles/${roleId}`, { method: 'PUT', headers: { 'x-audit-log-reason': encodeURIComponent(reason) } });
      if (!res.ok) throw new Error(res.status === 404 ? 'they have left the server.' : `Discord refused the role (${res.status}).`);
    },
    async nick(userId, name, reason) {
      const res = await discordRetry(env, `${g}/members/${userId}`, { method: 'PATCH', headers: { 'x-audit-log-reason': encodeURIComponent(reason) }, body: JSON.stringify({ nick: name }) });
      if (!res.ok) throw new Error(res.status === 404 ? 'they have left the server.' : res.status === 403 ? "Discord won't let me rename them. I need the Manage Nicknames permission, and nobody can rename the server's owner or someone whose role is above mine." : `Discord refused the name (${res.status}).`);
    },
    async channelId(name) {
      const res = await discordRetry(env, `${g}/channels`);
      return res.ok ? ((await res.json()) as ChannelInfo[]).find((c) => [0, 5, 15].includes(c.type) && norm(c.name) === norm(name))?.id ?? null : null;
    },
    async emojis() {
      const res = await discordApi(env, `${g}/emojis`, { signal: AbortSignal.timeout(1500) }); // someone is waiting for an answer, and it is only a picture
      if (!res.ok) throw new Error(`Discord emoji list failed (${res.status}).`);
      return res.json();
    },
    async dm(userId, body) {
      const res = await discordRetry(env, '/users/@me/channels', { method: 'POST', body: JSON.stringify({ recipient_id: userId }) });
      if (!res.ok) throw new Error(`Discord refused the private message (${res.status}).`);
      const sent = await discordRetry(env, `/channels/${((await res.json()) as { id: string }).id}/messages`, { method: 'POST', body: JSON.stringify(body) });
      if (!sent.ok) throw new Error(`Discord refused the private message (${sent.status}).`);
    },
    async react(channel, message, emoji) {
      const res = await discordRetry(env, `/channels/${channel}/messages/${message}/reactions/${encodeURIComponent(emoji)}/@me`, { method: 'PUT' });
      if (!res.ok) throw new Error(`Discord refused the ${emoji} reaction (${res.status}).`);
    },
    async rename(channel, name) {
      const res = await discordRetry(env, `/channels/${channel}`, { method: 'PATCH', body: JSON.stringify({ name }) });
      if (!res.ok) throw new Error(`Discord refused the new title (${res.status}).`);
    },
    async followup(token, body) {
      const res = await patiently(() => reach('Discord', () => fetch(`https://discord.com/api/v10/webhooks/${env.DISCORD_APP_ID}/${token}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(WAIT),
      })));
      if (!res.ok) throw new Error(`Discord refused the message (${res.status}).`);
    },
  };
}

/** Ids of the manager and administrator roles, by name, looked up once per Worker instance. */
type RoleSet = { manager: string[]; admin: string[] };
let roleCache: { at: number; ids: RoleSet } | null = null;
async function namedRoles(env: Env): Promise<RoleSet> {
  if (roleCache && Date.now() - roleCache.at < 10 * 60_000) return roleCache.ids;
  // A command is waiting for this, so not for long. If Discord doesn't say, the last list it gave still holds.
  const saved = async () => { const x = await env.PENDING.get('roles:named').catch(() => null); return x ? (JSON.parse(x) as RoleSet) : null; };
  const all = await discordApi(env, `/guilds/${env.GUILD_ID}/roles`, { signal: AbortSignal.timeout(800) }).then((r) => (r.ok ? (r.json() as Promise<{ id: string; name: string }[]>) : null)).catch(() => null);
  if (!all) return roleCache?.ids ?? (await saved()) ?? { manager: [], admin: [] };
  const find = (name: string) => all.filter((r) => r.name.trim().toLowerCase() === name.trim().toLowerCase()).map((r) => r.id);
  const ids = { manager: find(env.MANAGER_ROLE_NAME), admin: find(env.ADMIN_ROLE_NAME || 'Administrator') };
  if (JSON.stringify(ids) !== JSON.stringify(await saved())) await env.PENDING.put('roles:named', JSON.stringify(ids)).catch(() => {});
  roleCache = { at: Date.now(), ids };
  return ids;
}

function deps(env: Env, ctx: ExecutionContext, roles: RoleSet): Deps {
  return guard({
    kv: {
      get: (k) => env.PENDING.get(k),
      put: (k, v, o) => env.PENDING.put(k, v, o),
      delete: (k) => env.PENDING.delete(k),
      getBytes: (k) => env.PENDING.get(k, 'arrayBuffer'),
      putBytes: (k, v) => env.PENDING.put(k, v),
      list: async (prefix) => (await env.PENDING.list({ prefix })).keys.map((k) => k.name),
    },
    github: github(env),
    lineups: github<LineupsDoc>(env, LINEUPS_PATH),
    server: emperor((u, o) => reach('The race server', () => fetch(u, o)), sync.servers, env.SERVER_USERNAME, env.SERVER_PASSWORD),
    serverCopy: emperor((u, o) => reach('The race server', () => fetch(u, o)), sync.copies, env.SERVER_USERNAME, env.SERVER_PASSWORD),
    stream: async (round, league) => (env.YOUTUBE_CHANNEL_ID ? findStream(fetch, env.YOUTUBE_CHANNEL_ID, round, league) : null),
    drivers: github<DriversDoc>(env, DRIVERS_PATH),
    garage: github<GarageDoc>(env, GARAGE_PATH),
    bucket: env.LIVERIES as unknown as Bucket | undefined,
    secret: env.DISCORD_BOT_TOKEN,
    messages: env.HUB ? async (user, on) => { const r = await Promise.race([askHub(env, { op: 'messages', user, on }), new Promise<any>((_, no) => setTimeout(() => no(new Error('timed out')), 8000))]); if (!r.ok) throw new Error('the Motorhome did not answer'); return r.on; } : undefined,
    market: marketMode !== 'off' && env.MARKET ? (x) => ask(env, x) : undefined,
    entries: () => loadEntries(fetch),
    steam: (p) => steamLookup(fetch, p),
    roster: () => loadRoster(fetch),
    now: () => new Date(),
    defer: (p) => ctx.waitUntil(p.catch((e) => console.error('deferred work failed', e))),
    editOriginal: async (token, payload) => {
      const send = () => patiently(() => fetch(`https://discord.com/api/v10/webhooks/${env.DISCORD_APP_ID}/${token}/messages/@original`, {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(5000),
      }));
      let res = await send().catch(send).catch((e) => String(e?.message ?? e)); // a dropped connection gets a second go
      // Very quick work can be done before Discord has put "thinking" up, and then there is nothing to fill in yet.
      for (let k = 0; k < 3 && typeof res !== 'string' && res.status === 404; k++) { await new Promise((r) => setTimeout(r, 600)); res = await send().catch((e) => String(e?.message ?? e)); }
      if (typeof res !== 'string' && res.ok) return;
      const why = typeof res === 'string' ? `Discord didn't take the answer: ${res}` : `Discord refused the answer (${res.status}): ${(await res.text()).slice(0, 250)}`;
      console.error(why);
      return why;
    },
    config: {
      managerRoleIds: roles.manager,
      managerRoleName: env.MANAGER_ROLE_NAME,
      memberRoleName: env.MEMBER_ROLE_NAME || 'Member',
      adminRoleIds: roles.admin,
      boardRoleIds: env.BOARD_ROLE_IDS.split(',').map((s) => s.trim()).filter(Boolean),
      registrationChannel: env.REGISTRATION_CHANNEL_NAME || 'registration',
      siteUrl: env.SITE_URL,
      newsChannel: env.NEWS_CHANNEL_NAME || 'news',
    },
    discord: discordDeps(env),
    starts: (timeoutMs) => loadStarts(fetch, timeoutMs ?? 5000),
  });
}

const ROUNDUP_CRON = '45 22 * * *', LEAGUE2_CRON = '2-57/5 * * * *';

/** What the bot can't do yet in the channels it posts in, for /setup. */
async function checkAccess(env: Env): Promise<string> {
  const get = async (path: string) => { const r = await discordRetry(env, path); if (!r.ok) throw new Error(`${path.split('/').pop()} ${r.status}`); return r.json() as any; };
  const g = `/guilds/${env.GUILD_ID}`;
  const [me, roles, channels] = await Promise.all([get(`${g}/members/${env.DISCORD_APP_ID}`), get(`${g}/roles`), get(`${g}/channels`) as Promise<ChannelInfo[]>]);
  const bad = accessProblems(channels, (c) => permsIn(c, env.GUILD_ID, { id: env.DISCORD_APP_ID, roles: me.roles }, roles), (a, b) => norm(a) === norm(b));
  // Discord only lets a bot give roles that sit below its own highest role.
  const top = Math.max(0, ...roles.filter((r: any) => me.roles.includes(r.id)).map((r: any) => r.position));
  const all = roles.filter((r: any) => r.id === env.GUILD_ID || me.roles.includes(r.id)).reduce((a: bigint, r: any) => a | BigInt(r.permissions), 0n);
  const member = roles.find((r: any) => r.name.trim().toLowerCase() === (env.MEMBER_ROLE_NAME || 'Member').toLowerCase());
  if (!member) bad.push(`no role named "${env.MEMBER_ROLE_NAME || 'Member'}" for the Verify button`);
  else if (!(all & ((1n << 28n) | (1n << 3n))) || member.position >= top) bad.push(`can't give the ${member.name} role (needs Manage Roles, and the bot's role above it)`);
  if (!(all & ((1n << 27n) | (1n << 3n)))) bad.push("can't give new drivers their name (needs Manage Nicknames)");
  return bad.length ? `Channel access to fix: ${bad.join('; ')}.` : 'Channel access: all good.';
}

export default {
  // Three timers (wrangler.toml): race-week jobs and the League 1 server every five minutes, the League 2 server two minutes later, and a nightly one at 22:45 UTC: rumours, the Garage clean-up, and on Sundays the transfer round-up.
  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext) {
    const d = deps(env, ctx, { manager: [], admin: [] });
    if (event.cron === LEAGUE2_CRON) {
      if (d.market) ctx.waitUntil(marketTick(d).then((log) => log.length && console.log(log.join('\n'))).catch((e) => console.error('market failed', e)));
      ctx.waitUntil(hubTick(d, env).then((log) => log.length && console.log(log.join('\n'))).catch((e) => console.error('motorhome failed', e)));
      ctx.waitUntil(serverTick(d, ['L2']).then((log) => log.length && console.log(log.join('\n'))).catch((e) => console.error('League 2 server failed', e)));
      return;
    }
    if (event.cron !== ROUNDUP_CRON) {
      ctx.waitUntil(listen(env.LIVE, env.VERSION?.id, Date.now()).then((r) => r && console.log(r)).catch((e) => console.error('live listening failed', e)));
      ctx.waitUntil(tick(d).then((log) => log.length && console.log(log.join('\n'))).catch((e) => console.error('race week failed', e))
        .then(() => serverTick(d, ['L1'])).then((log) => log?.length && console.log(log.join('\n'))).catch((e) => console.error('League 1 server failed', e)));
      return;
    }
    ctx.waitUntil(weeklyRoundup(d, londonToday(new Date())).then((r) => console.log(r)).catch((e) => console.error('round-up failed', e))
      .then(() => syncRumours(d)).then((r) => console.log(r)).catch((e) => console.error('rumour sync failed', e))
      .then(() => sweep(d)).then((r) => console.log(r)).catch((e) => console.error('garage clean-up failed', e)));
  },

  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === 'GET' && url.pathname === '/setup') {
      // Registers the slash commands on the AFO server. Safe to run again: it replaces them with commands.json.
      if (!env.DISCORD_BOT_TOKEN) return new Response('Add the DISCORD_BOT_TOKEN secret first.', { status: 500 });
      const res = await discordApi(env, `/applications/${env.DISCORD_APP_ID}/guilds/${env.GUILD_ID}/commands`, { method: 'PUT', body: JSON.stringify([...commands, ...marketCommands()]) });
      const roles = await namedRoles(env);
      // This one is for the private chat with the bot, where the server's own commands don't show.
      const chat = (await Promise.all(DM_COMMANDS.map((c) => discordApi(env, `/applications/${env.DISCORD_APP_ID}/commands`, { method: 'POST', body: JSON.stringify(c) }).then((r) => r.ok)))).every(Boolean);
      const rumours = await syncRumours(deps(env, ctx, roles)).catch((e) => `Rumours: failed (${String(e?.message ?? e).slice(0, 200)}).`);
      const access = await checkAccess(env).catch((e) => `Channel access: could not check (${String(e?.message ?? e).slice(0, 200)}).`);
      const stream = env.YOUTUBE_CHANNEL_ID ? await findStream(fetch, env.YOUTUBE_CHANNEL_ID, 6, 'L1').then((u) => `YouTube feed: readable${u ? ', race streams recognised' : ''}.`).catch((e) => `YouTube feed: failed (${String(e?.message ?? e).slice(0, 100)}).`) : 'YouTube feed: no channel set.';
      const servers = await serverStatus(deps(env, ctx, roles));
      return new Response(res.ok
        ? `Registered ${commands.length + marketCommands().length} commands on the server${chat ? ', and /messages in private chats' : ' (/messages in private chats failed)'}. Manager role found: ${roles.manager.length ? 'yes' : `no (no role named "${env.MANAGER_ROLE_NAME}")`}. Administrator role found: ${roles.admin.length ? 'yes' : 'no (members with the Administrator permission can still approve)'}. ${rumours}\n${access}\n${stream}\n${servers}`
        : `Discord refused (${res.status}): ${await res.text()}`, { status: res.ok ? 200 : 502 });
    }
    if (req.method === 'GET' && url.pathname === '/live') return live(req, env.LIVE, env.VERSION?.id);
    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/pack') return pack(url, env.LIVERIES as unknown as Bucket | undefined, (p) => ctx.waitUntil(p), req.method === 'HEAD');
    if (url.pathname.startsWith('/up/')) {
      return uploads(req, url, deps(env, ctx, { manager: [], admin: [] })).catch((e) => {
        console.error('upload failed', e);
        return Response.json({ error: 'Something went wrong on our side. Please try again.' }, { status: 500, headers: { 'access-control-allow-origin': '*' } });
      });
    }
    const page = (await marketWeb(req, url, env)) ?? (await hubWeb(req, url, env, undefined, (him) => mine(deps(env, ctx, { manager: [], admin: [] }), him)));
    if (page) return page;
    if (req.method !== 'POST') return new Response('Joao Contracts is running.', { status: 200 });
    const body = await req.text();
    if (!(await verify(req, body, env.DISCORD_PUBLIC_KEY))) return new Response('Bad signature', { status: 401 });

    const d = deps(env, ctx, await namedRoles(env));
    try {
      const out = await handle(JSON.parse(body) as Interaction, d);
      return Response.json(out);
    } catch (e: any) {
      console.error(e);
      return Response.json({ type: 4, data: { content: 'Something went wrong, so nothing was changed. Try again in a few minutes, and if it keeps happening, tell an administrator.', flags: 64 } });
    }
  },
};
