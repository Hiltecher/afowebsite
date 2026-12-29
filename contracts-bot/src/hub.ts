// The Motorhome's home in the bot: one Durable Object that holds every offer, trial, call-out and quote, and runs src/lib/hub/engine.ts on them.
// Every five minutes the bot's timer wakes it: it reads the contracts, the signups, the team bosses and, when it matters, the workbook and the
// practice times, moves things on, and hands back private messages to send. Nobody has to do anything.
// It shares nothing with the Paddock Market but the way in: signing in with Discord (market-web.ts). The switch is in src/data/hub.json.
import { switches } from './messages';
import settingsJson from '../../src/data/hub.json';
import season from '../../src/data/season5.json';
import bossChanges from '../../src/data/bosses.json';
import sync from '../../src/data/server-sync.json';
import { races as calendar, rules, teamName, type ContractsDoc, type Deps, type Pending } from './bot';
import { emperorLogin } from './emperor';
import { displayName, type Role } from './market';
import { DEFAULT_START, startOf } from './raceweek';
import { seal, sha, siteOrigin, unseal, type WebEnv } from './market-web';
import type { mine } from './helmets';
import type { DriversDoc } from '../../src/lib/driver-rules';
import type { Race } from '../../src/lib/contract-rules';
import { londonTime } from '../../src/lib/lineup-rules';
import { findKey, NOW_TABS, readSheet, type SheetData } from '../../src/lib/market/data';
import { Feed } from '../../src/lib/racecentre/feed';
import { tabUrl, withdrawn, type Tab } from '../../src/lib/sheet';
import { gridFrom, LEAGUES, SHAPE, type Grid, type League } from '../../src/lib/hub/grid';
import { Hub, type Lap, type Person, type Settings, type Store } from '../../src/lib/hub/engine';

export type HubSettings = Settings;
export const settings = settingsJson as unknown as HubSettings;
export const mode = settings.mode;
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, SESSION = 14 * DAY;
const bad = (error: string, status = 400) => ({ ok: false as const, error, status });
type Bad = ReturnType<typeof bad>;

/** What the hub needs from outside, so that tests can play all of it. */
export type Outside = {
  now(): number; id(): string;
  text(url: string): Promise<string | null>;
  file<T>(path: string): Promise<T | null>;
  kv: Deps['kv'];
  roles(): Promise<Role[]>;
  member(id: string): Promise<{ id: string; name: string; roles: string[] } | null>;
  /** The practice times on a league's server, or null if they can't be read. */
  times(l: League): Promise<{ key: string; track: string; practice: boolean; cars: Lap[] } | null>;
  names: { member: string; admin: string };
};
export type Papers = Store & { get(k: string): string | null; set(k: string, v: string): void; sessions: { put(id: string, s: Session): void; get(id: string): Session | null; drop(id?: string): void; sweep(now: number): void } };
/** `challenge` is set while it is still a one-time code. */
type Session = { user: string; name: string; exp: number; checked: number; admin: boolean; challenge?: string };

export class HubDesk {
  hub: Hub;
  private busy = false;
  private roleCache: { at: number; list: Role[] } | null = null;
  private hits = new Map<string, number[]>();
  private aliases: Record<string, string[]> = {};
  constructor(private db: Papers, private out: Outside, readonly s: HubSettings = settings, private races: Race[] = calendar, private season_ = season as { season: number; provisionalRound?: number }) {
    const kept = db.get('grid'); this.aliases = JSON.parse(db.get('aliases') || '{}');
    this.hub = new Hub(db, out, s, kept ? JSON.parse(kept) : { season: this.season_.season, racers: [], teams: [], races: [], rounds: [], table: { L1: [], L2: [] } });
    this.hub.stale = db.get('grid:v') !== SHAPE;
  }
  /** Reports close at 23:59 the day after the race. An hour later the results count as final, unless the round is marked provisional. */
  private final = (r: Race) => this.season_.provisionalRound !== r.round && this.out.now() >= londonTime(new Date(Date.parse(`${r.date}T12:00:00Z`) + DAY).toISOString().slice(0, 10), '23:59').getTime() + HOUR;

  /** The workbook: every half hour while a round's results are due, twice a day otherwise. */
  private async sheet(now: number): Promise<SheetData | null> {
    const kept = this.db.get('sheet'), at = Number(this.db.get('sheet:at') ?? 0), had = this.hub.grid.rounds;
    const due = this.races.some((r) => Date.parse(`${r.date}T18:00:00Z`) < now && LEAGUES.some((l) => !had.some((x) => x.league === l && x.round === r.round && x.final)));
    if (kept && now - at < (due ? 30 * MIN : 12 * HOUR)) { const was = JSON.parse(kept) as SheetData; if (was.L1.moved || now - at < 30 * MIN) return was; } // kept by an older version, without what the points say: read it again
    const csv: Partial<Record<Tab, string>> = {};
    await Promise.all([...NOW_TABS, 's4Drivers' as const].map(async (t) => { const x = await this.out.text(tabUrl(t)); if (x) csv[t] = x; }));
    const data = readSheet(csv, false);
    // A retry in half an hour is soon enough either way. Until then, what we had still stands.
    this.db.set('sheet:at', String(data ? now : now - 12 * HOUR + 30 * MIN));
    if (!data) return kept ? JSON.parse(kept) : null;
    const slim = JSON.stringify(data); if (slim !== kept) this.db.set('sheet', slim);
    return data;
  }
  /** Which of the open proposals their driver has accepted (bot.ts keeps them until an administrator has decided). */
  private async agreed(doc: ContractsDoc) {
    const yes = await Promise.all(doc.contracts.map(async (c) => { if (c.status !== 'rumoured' || !c.proposal) return ''; try { return (JSON.parse((await this.out.kv.get(`p:${c.proposal}`)) ?? '{}') as Partial<Pending>).stage === 'board' ? c.proposal : ''; } catch { return ''; } }));
    return new Set(yes.filter(Boolean));
  }
  /** Reads the league again. False if the contracts can't be read: then what we knew stays. */
  async look(): Promise<boolean> {
    const now = this.out.now(), [contracts, drivers, bosses, lineups] = await Promise.all([this.out.file<ContractsDoc>('src/data/contracts.json'), this.out.file<DriversDoc>('src/data/drivers.json'), this.out.kv.get('managers'), this.out.file<any>('src/data/lineups.json')]);
    if (!contracts || !drivers) return false;
    const agreed = await this.agreed(contracts), sheet = await this.sheet(now), lock = new Map<string, number>();
    for (const r of this.races) for (const l of LEAGUES) lock.set(`${r.round}${l}`, (r.date >= new Date(now - DAY).toISOString().slice(0, 10) && Date.parse(r.date) - now < 8 * DAY ? await startOf({ kv: this.out.kv } as Deps, r, l).catch(() => londonTime(r.date, DEFAULT_START[l])) : londonTime(r.date, DEFAULT_START[l])).getTime());
    this.aliases = contracts.aliases;
    const grid = gridFrom({ season: this.season_.season, today: new Date(now).toISOString().slice(0, 10), races: this.races, lock: (r, l) => lock.get(`${r.round}${l}`)!, teams: rules.teams.filter((t) => !withdrawn(teamName(t.name))), show: teamName, bosses: bosses ? JSON.parse(bosses) : null, contracts: contracts.contracts, aliases: contracts.aliases, signups: drivers.drivers, sheet, agreed, final: this.final, lineups, changes: bossChanges.changes, oldNames: (season as any).teamAliases });
    const text = JSON.stringify(grid); this.hub.grid = grid;
    if (text !== this.db.get('grid')) { this.db.set('grid', text); this.db.set('aliases', JSON.stringify(contracts.aliases)); }
    this.db.set('grid:at', String(now)); this.db.set('grid:v', SHAPE); this.hub.stale = false;
    return true;
  }
  async tick(): Promise<{ log: string[]; notes: { user: string; text: string }[] }> {
    const log: string[] = []; if (this.s.mode === 'off' || this.busy) return { log, notes: [] };
    this.busy = true;
    try {
      const now = this.out.now();
      if ((this.hub.stale || now - Number(this.db.get('grid:at') ?? 0) >= 10 * MIN) && !(await this.look())) log.push('motorhome: the contracts could not be read, using what I had');
      for (const l of this.hub.watching()) {
        const t = await this.out.times(l).catch((e) => { log.push(`motorhome: no practice times from ${l} (${String(e?.message ?? e).slice(0, 120)})`); return null; });
        const known = new Map(this.hub.grid.racers.map((r) => [r.key, r.name])); if (t) this.hub.laps(l, t, t.cars, (n) => { const k = findKey(n, known, this.aliases); return known.has(k) ? k : undefined; });
      }
      this.hub.tick(); this.db.sessions.sweep(now);
      // The Paddock Market offers every accepted call-out as a head to head. Each mode has a list of its own, so a test never reaches the open market.
      const pairs = JSON.stringify(this.hub.pairs()); if (pairs !== this.db.get('pairs')) { await this.out.kv.put(`hub:pairs:${this.s.mode}`, pairs); this.db.set('pairs', pairs); }
      // And who of the drivers may bet there. Null while everybody may.
      const loud = JSON.stringify(this.hub.loud()); if (loud !== (this.db.get('loud') ?? 'null')) { await this.out.kv.put(`hub:loud:${this.s.mode}`, loud); this.db.set('loud', loud); }
      return { log, notes: await this.notes() };
    } finally { this.busy = false; }
  }
  /** While it is hidden, only administrators ever hear from it: the drivers and bosses in a test know nothing about it. */
  private async notes() {
    const all = this.hub.post(8); if (this.s.mode === 'open') return all;
    const out: typeof all = []; for (const n of all) { const p = await this.out.member(n.user).catch(() => null); if (p && (await this.admin(p.roles))) out.push({ ...n, text: `(Test) ${n.text}` }); }
    return out;
  }

  // ---------- Who may come in ----------
  private async roles() { if (!this.roleCache || this.out.now() - this.roleCache.at > 10 * MIN) this.roleCache = { at: this.out.now(), list: await this.out.roles() }; return this.roleCache.list; }
  private async admin(mine: string[]) { return (await this.roles()).some((r) => mine.includes(r.id) && ((r.permissions && (BigInt(r.permissions) & 8n) !== 0n) || r.name.trim().toLowerCase() === this.out.names.admin.trim().toLowerCase())); }
  private async allowed(p: { roles: string[] } | null): Promise<{ ok: true; admin: boolean } | Bad> {
    if (!p) return bad('Join the AFO Discord server first.', 403);
    const admin = await this.admin(p.roles); if (this.s.mode !== 'open' && !admin) return bad('This is not open yet.', 403);
    if (!admin && !(await this.roles()).some((r) => p.roles.includes(r.id) && r.name.trim().toLowerCase() === this.out.names.member.trim().toLowerCase())) return bad('You need the Member role on the AFO Discord server. Press Verify there first.', 403);
    return { ok: true, admin };
  }
  private slow(id: string, most: number) { const now = this.out.now(), h = (this.hits.get(id) ?? []).filter((t) => now - t < MIN); if (this.hits.size > 2000) this.hits.clear(); h.push(now); this.hits.set(id, h); return h.length > most; }
  async code(c: { id: string; challenge: string; person: { id: string; name: string; roles: string[] } | null }) {
    const a = await this.allowed(c.person); if (!a.ok) return a;
    this.db.sessions.put(c.id, { user: c.person!.id, name: c.person!.name, exp: this.out.now() + 2 * MIN, checked: this.out.now(), admin: a.admin, challenge: c.challenge }); return { ok: true };
  }
  /** Swaps a one-time code for a session. The code is gone after the first try, right or wrong. */
  session(c: { id: string; challenge: string; session: string; exp: number }) {
    const s = this.db.sessions.get(c.id); if (s?.challenge) this.db.sessions.drop(c.id);
    if (!s?.challenge || s.exp < this.out.now() || s.challenge !== c.challenge) return bad('That sign-in has expired. Please try again.', 401);
    this.db.sessions.put(c.session, { user: s.user, name: s.name, admin: s.admin, checked: s.checked, exp: c.exp }); return { ok: true, name: s.name };
  }
  /** From Discord: private messages on or off, or only how it is now. */
  messages(c: { user: string; on?: boolean }) { return { ok: true, on: this.hub.messages(c.user, c.on) }; }
  signOut(id: string) { this.db.sessions.drop(id); return { ok: true }; }
  /** Who a session belongs to. Discord is asked again every ten minutes, so leaving the server or losing a role ends it. */
  private async who(id: string): Promise<{ ok: true; me: { id: string; name: string; admin: boolean } } | Bad> {
    const s = this.db.sessions.get(id), now = this.out.now();
    if (!s || s.challenge || s.exp < now) return bad('Please sign in again.', 401);
    if (this.slow(s.user, 60)) return bad('Slow down a little, then try again.', 429);
    if (now - s.checked >= 10 * MIN) {
      const p = await this.out.member(s.user), a = await this.allowed(p); if (!a.ok) { this.db.sessions.drop(id); return { ...a, status: 401 }; }
      Object.assign(s, { checked: now, name: p!.name, admin: a.admin }); this.db.sessions.put(id, s);
    }
    return { ok: true, me: { id: s.user, name: s.name, admin: s.admin } };
  }
  /** In hidden mode an administrator may look at it as any driver or team boss, to try both sides of everything. Never once it is open. */
  private as(me: Person, as: unknown): Person {
    if (this.s.mode !== 'hidden' || !me.admin || typeof as !== 'string' || !as) return me;
    if (as.startsWith('team:')) { const t = as.slice(5); return this.hub.grid.teams.some((x) => x.name === t) ? { ...me, name: t, key: undefined, teams: [t] } : me; }
    const r = this.hub.racer(as); return r ? { ...me, name: r.name, key: r.key, teams: [] } : me;
  }
  async call(c: { op: string; session?: string; as?: unknown; action?: any; before?: unknown }): Promise<object> {
    if (c.op === 'public' && this.s.mode === 'open') return { ok: true, ...this.hub.open_() };
    if (c.op === 'older' && this.s.mode === 'open') return { ok: true, ...this.hub.older(Number(c.before) || 0) };
    const w = await this.who(c.session ?? ''); if (!w.ok) return w;
    if (!this.db.get('grid:at') && !(await this.look())) return bad("I can't read the contracts right now. Please try again in a few minutes.", 503);
    const self = this.hub.person(w.me), me = this.as(self, c.as), test = this.s.mode === 'hidden';
    if (c.op === 'helmet') { const r = me.key ? this.hub.racer(me.key) : undefined; return { ok: true, him: { id: w.me.id, name: r?.name ?? me.name, admin: w.me.admin, seats: (r?.seats ?? []).filter((s) => s.role === 'main' || s.role === 'loan') } }; }
    if (c.op === 'public') return { ok: true, ...this.hub.open_() };
    if (me === self) this.hub.seen(me.id);
    let said = {};
    if (c.op === 'do') {
      const a = c.action; if (!a || typeof a !== 'object' || typeof a.do !== 'string') return bad("That didn't come through properly. Please try again.");
      const r = test && a.do === 'testRace' ? this.hub.madeUp(a.league === 'L2' ? 'L2' : 'L1') : test && a.do === 'testLaps' ? this.hub.madeLaps() : test && a.do === 'wipe' ? (this.hub.wipe(), { ok: true as const, say: 'Wiped clean.' }) : this.hub.act(me, a);
      if (!r.ok) return bad(r.error); said = r.say ? { say: r.say } : {};
    } else if (c.op !== 'me') return bad('Not found.', 404);
    return { ...this.hub.view(me), ...said, ...(test ? { test: { as: me === self ? '' : String(c.as), drivers: this.hub.grid.racers.filter((r) => r.seats.length).map((r) => ({ key: r.key, name: r.name })).sort((a, b) => a.name.localeCompare(b.name)), teams: this.hub.grid.teams.map((t) => t.name) } } : {}) };
  }
}

// ---------- The Durable Object ----------
export type HubEnv = { DISCORD_BOT_TOKEN: string; GUILD_ID: string; GITHUB_TOKEN: string; GITHUB_REPO: string; GITHUB_BRANCH: string; PENDING: KVNamespace; MEMBER_ROLE_NAME?: string; ADMIN_ROLE_NAME?: string; SERVER_USERNAME?: string; SERVER_PASSWORD?: string };
function outside(env: HubEnv): Outside {
  const kv = env.PENDING, cookies: Partial<Record<League, string>> = {}, place = (n: number) => calendar.find((r) => r.round === n)?.track;
  const discord = (path: string) => fetch(`https://discord.com/api/v10/guilds/${env.GUILD_ID}${path}`, { headers: { authorization: `Bot ${env.DISCORD_BOT_TOKEN}` }, signal: AbortSignal.timeout(6000) });
  return {
    now: Date.now, id: () => crypto.randomUUID().slice(0, 13).replace('-', ''),
    text: async (url) => { try { const r = await fetch(url, { signal: AbortSignal.timeout(15_000) }); if (r.ok) return await r.text(); await r.body?.cancel(); return null; } catch { return null; } },
    file: async <T>(path: string) => { try { const r = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/contents/${path}?ref=${env.GITHUB_BRANCH}`, { headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github.raw+json', 'user-agent': 'joao-contracts', 'x-github-api-version': '2022-11-28' }, signal: AbortSignal.timeout(10_000) }); if (r.ok) return (await r.json()) as T; await r.body?.cancel(); return null; } catch { return null; } },
    kv: { get: (k) => kv.get(k), put: (k, v, o) => kv.put(k, v, o), delete: (k) => kv.delete(k) },
    roles: async () => { const r = await discord('/roles'); if (!r.ok) { await r.body?.cancel(); throw new Error(`Discord roles lookup failed (${r.status}).`); } return r.json(); },
    member: async (id) => { const r = await discord(`/members/${encodeURIComponent(id)}`); if (!r.ok) { await r.body?.cancel(); if (r.status === 404) return null; throw new Error(`Discord member lookup failed (${r.status}).`); } const m = (await r.json()) as any; return { id, name: displayName(m), roles: m.roles }; },
    // The same official page the Race Centre falls back on. Only names, laps and times are kept: the parser drops everything else.
    times: async (l) => {
      if (!env.SERVER_USERNAME || !env.SERVER_PASSWORD) return null; const base = (sync.servers as Record<string, { url: string }>)[l].url;
      cookies[l] ||= await emperorLogin(fetch, base, env.SERVER_USERNAME, env.SERVER_PASSWORD);
      const r = await fetch(`${base}/api/live-timings/leaderboard.json`, { redirect: 'manual', signal: AbortSignal.timeout(12_000), headers: { cookie: cookies[l]! } });
      if (!r.ok) { await r.body?.cancel(); if (r.status !== 429) cookies[l] = ''; return null; }
      const f = new Feed(place); f.board((await r.json()) as any, Date.now()); const s = f.session; return s && { key: s.key, track: s.track, practice: s.kind === 'practice', cars: s.cars.map((c) => ({ name: c.name, best: c.best, laps: c.laps })) };
    },
    names: { member: env.MEMBER_ROLE_NAME || 'Member', admin: env.ADMIN_ROLE_NAME || 'Administrator' },
  };
}
export class HubRoom {
  private desk: HubDesk;
  constructor(state: DurableObjectState, env: HubEnv) {
    const sql = state.storage.sql, run = <T>(q: string, ...v: any[]) => sql.exec(q, ...v).toArray() as T[];
    run('CREATE TABLE IF NOT EXISTS docs (book TEXT, kind TEXT, id TEXT, body TEXT, PRIMARY KEY (book, kind, id))'); run('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)'); run('CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, exp INTEGER, body TEXT)');
    // Tests have a book of their own, so nothing said or done while it was hidden is there on the day it opens.
    const book = mode === 'open' ? 'open' : 'test';
    this.desk = new HubDesk({
      all: () => run('SELECT kind, id, body FROM docs WHERE book = ?', book), put: (kind, id, body) => { run('INSERT INTO docs VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET body = excluded.body', book, kind, id, body); }, drop: (kind, id) => { run('DELETE FROM docs WHERE book = ? AND kind = ? AND id = ?', book, kind, id); },
      get: (k) => run<{ v: string }>('SELECT v FROM kv WHERE k = ?', k)[0]?.v ?? null, set: (k, v) => { run('INSERT INTO kv VALUES (?, ?) ON CONFLICT DO UPDATE SET v = excluded.v', k, v); },
      sessions: { put: (id, s) => { run('INSERT INTO sessions VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET exp = excluded.exp, body = excluded.body', id, s.exp, JSON.stringify(s)); }, get: (id) => { const r = run<{ body: string }>('SELECT body FROM sessions WHERE id = ?', id)[0]; return r ? JSON.parse(r.body) : null; }, drop: (id) => { id ? run('DELETE FROM sessions WHERE id = ?', id) : run('DELETE FROM sessions'); }, sweep: (now) => { run('DELETE FROM sessions WHERE exp < ?', now); } },
    }, outside(env));
  }
  async fetch(req: Request): Promise<Response> {
    try {
      const c = (await req.json()) as any;
      return Response.json(c.op === 'tick' ? await this.desk.tick() : c.op === 'code' ? await this.desk.code(c) : c.op === 'session' ? this.desk.session(c) : c.op === 'logout' ? this.desk.signOut(c.session) : c.op === 'messages' ? this.desk.messages(c) : await this.desk.call(c));
    } catch (e: any) { console.error('motorhome failed', e); return Response.json(bad('Something went wrong on our side. Please try again.', 500)); }
  }
}

// ---------- The way in ----------
export type HubWebEnv = WebEnv & { HUB?: DurableObjectNamespace };
export const askHub = async (env: HubWebEnv, body: object): Promise<any> => (await env.HUB!.get(env.HUB!.idFromName('hub')).fetch('https://hub/', { method: 'POST', body: JSON.stringify(body) })).json();
const kept: { at: number; body: any } = { at: 0, body: null }, pages = new Map<string, { at: number; body: any }>();
/** /hub/api/...: what the pages ask for. Signing in itself is the market's (/market/login?app=hub), because Discord only knows that one address. */
export async function hubWeb(req: Request, url: URL, env: HubWebEnv, m: Settings['mode'] = mode, /** Which cars are his, and a key for each (helmets.ts). */ helmets?: (him: Parameters<typeof mine>[1]) => Promise<object>): Promise<Response | null> {
  if (m === 'off' || !env.HUB || !url.pathname.startsWith('/hub/api/')) return null;
  const op = url.pathname.slice(9), origin = req.headers.get('origin');
  if (!siteOrigin(origin, env, m)) return new Response('Not from here.', { status: 403 });
  const cors = { 'access-control-allow-origin': origin!, vary: 'origin', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' } });
  const send = (x: any, more: Record<string, string> = {}) => { const { status, ...body } = x; return Response.json(body, { status: x.ok ? 200 : status ?? 400, headers: { ...cors, ...more } }); };
  if (op === 'public' && req.method === 'GET' && m === 'open') {
    // The same for everyone and kept for a minute, so a busy site costs next to nothing.
    if (Date.now() - kept.at > MIN) { const x = await askHub(env, { op }); if (x.ok) Object.assign(kept, { at: Date.now(), body: x }); else if (!kept.body) return send(x); }
    return send(kept.body, { 'cache-control': 'public, max-age=60' });
  }
  if (op === 'older' && req.method === 'GET' && m === 'open') {
    // Old posts hardly ever change, so a page is kept for five minutes. Only when one is taken down does it matter how long.
    const before = url.searchParams.get('before') ?? ''; if (!/^\d{12,14}$/.test(before)) return send(bad('Not found.', 404));
    let p = pages.get(before); if (!p || Date.now() - p.at > 5 * MIN) { const x = await askHub(env, { op, before }); if (!x.ok) return send(x); if (pages.size >= 30) pages.clear(); pages.set(before, (p = { at: Date.now(), body: x })); }
    return send(p.body, { 'cache-control': 'public, max-age=300' });
  }
  if (req.method !== 'POST' || !['me', 'do', 'session', 'logout', 'public', 'helmet'].includes(op)) return send(bad('Not found.', 404));
  if (!/^application\/json\b/.test(req.headers.get('content-type') ?? '')) return send(bad('Send JSON.', 415));
  let body: any; try { const t = await req.text(); if (t.length > 4000) throw 0; body = JSON.parse(t); if (!body || typeof body !== 'object' || Array.isArray(body)) throw 0; } catch { return send(bad("That didn't come through properly. Please try again.")); }
  if (op === 'session') {
    if (typeof body.code !== 'string' || typeof body.secret !== 'string' || body.code.length > 100 || body.secret.length > 200) return send(bad('Please sign in again.'));
    const id = crypto.randomUUID() + crypto.randomUUID(), exp = Date.now() + SESSION, r = await askHub(env, { op, id: await sha(body.code), challenge: await sha(body.secret), session: await sha(id), exp });
    return send(r.ok ? { ok: true, name: r.name, token: await seal(env, 'hub-session', { id, exp }), exp } : r);
  }
  const token = await unseal<{ id: string; exp: number }>(env, 'hub-session', (req.headers.get('authorization') ?? '').replace(/^Bearer /, ''));
  if (!token) return send(bad('Please sign in again.', 401));
  const said = await askHub(env, { op, session: await sha(token.id), as: body.as, action: body.action });
  if (op !== 'helmet' || !said.ok) return send(said);
  return send(helmets ? await helmets(said.him).catch((e) => { console.error('helmets failed', e); return bad("I can't look up your car right now. Please try again in a few minutes.", 503); }) : bad('Not found.', 404));
}
/** The hub's part of the five-minute timer. */
export async function hubTick(d: Deps, env: HubWebEnv): Promise<string[]> {
  if (mode === 'off' || !env.HUB || !d.discord) return [];
  const r = (await askHub(env, { op: 'tick' })) as { log?: string[]; notes?: { user: string; text: string }[]; error?: string }, log = [...(r.log ?? []), ...(r.error ? [`motorhome: ${r.error}`] : [])];
  // Somebody who doesn't take private messages still finds it all on the page.
  for (const n of r.notes ?? []) await d.discord.dm(n.user, { content: `${n.text}\n${env.SITE_URL}/motorhome/`, flags: 4, allowed_mentions: { parse: [] }, components: switches(true) }).catch((e) => log.push(`motorhome: a private message didn't go through (${String(e?.message ?? e).slice(0, 120)})`));
  return log;
}
