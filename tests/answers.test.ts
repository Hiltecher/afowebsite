// Every command, button and form, through the Worker's own front door, while each outside service refuses, is down, times out or answers nonsense.
// Nobody may be left on "thinking", nothing may change without the answer saying so, and #logs has to hear about it.
// The Discord here checks every message against the real one's limits, and turns down the whole message if one is broken.
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../contracts-bot/src/index';
import { commitTo, fit, Half, LIMIT, pages, pieces, plainly, Say, scrub } from '../contracts-bot/src/answer';
import { teamName } from '../contracts-bot/src/bot';
import commands from '../contracts-bot/commands.json';
import rules from '../src/data/contract-rules.json';

type Way = 'refuses' | 'down' | 'timeout' | 'nonsense';
type Service = 'github' | 'githubSave' | 'discord' | 'sheet' | 'steam' | 'race' | 'store' | 'market';
const APP = '1584245816187682858', ADMIN = '722988952218238986', DRIVER = '662296091760394260', NEWCOMER = '312345678901234567', STEAM = '76561199012183812';
const clock = globalThis.setTimeout; // the real one
const text = new TextEncoder(), hex = (b: ArrayBuffer) => Buffer.from(b).toString('hex'), read = (f: string) => readFileSync(`src/data/${f}`, 'utf8');
let key: CryptoKeyPair, env: any, work: Promise<unknown>[], broken: Partial<Record<Service, Way>>, files: Record<string, string>, store: Map<string, string>;
let edits: any[], whispers: any[], logs: any[], posts: any[], changes: string[], refused: string[], hang: Service | null;

/** Why Discord would turn this message down, or null. */
function wrong(b: any): string | null {
  const long = (what: string, s: unknown, n: number) => (String(s ?? '').length > n ? `${what} is ${String(s).length}, over ${n}` : null), out: (string | null)[] = [long('content', b.content, 2000)];
  const es = b.embeds ?? []; if (es.length > 10) out.push('more than 10 embeds');
  let sum = 0;
  for (const e of es) {
    out.push(long('title', e.title, 256), long('description', e.description, 4096), long('footer', e.footer?.text, 2048), (e.fields?.length ?? 0) > 25 ? 'fields' : null);
    if (!e.title && !e.description && !e.fields?.length && !e.image) out.push('empty embed');
    for (const f of e.fields ?? []) out.push(long('field name', f.name, 256), long('field value', f.value, 1024), !f.name || !f.value ? 'empty field' : null);
    sum += [e.title, e.description, e.footer?.text, ...(e.fields ?? []).flatMap((f: any) => [f.name, f.value])].join('').length;
  }
  if (sum > 6000) out.push(`embeds are ${sum}, over 6000`);
  if ((b.components?.length ?? 0) > 5) out.push('rows');
  const ids: string[] = [];
  for (const r of b.components ?? []) {
    if (!r.components?.length || r.components.length > 5) out.push('buttons in a row');
    for (const c of r.components ?? []) {
      if (c.custom_id) ids.push(c.custom_id);
      out.push(long('custom_id', c.custom_id, 100), long('link', c.url, 512), c.type === 2 ? long('button', c.label, 80) : null, c.type === 4 ? long('input label', c.label, 45) ?? long('input placeholder', c.placeholder, 100) ?? long('input value', c.value, c.max_length ?? 4000) : null);
      if (c.type === 3) { if (!c.options.length || c.options.length > 25) out.push(`${c.options.length} options`); for (const o of c.options) out.push(long('option', o.label, 100), long('option value', o.value, 100), long('option text', o.description, 100)); }
    }
  }
  if (new Set(ids).size !== ids.length) out.push('the same custom_id twice');
  return out.find(Boolean) ?? null;
}
const nothing = (b: any) => !b.content && !b.embeds?.length && !b.components?.length;

async function fail(s: Service, o: any) {
  if (hang === s) return new Promise<never>(() => {});
  const how = broken[s]; void o;
  if (how === 'timeout') throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
  if (how === 'refuses') return new Response('{"message":"Missing Access","code":50001,"token":"secret-token"}', { status: 403 });
  if (how === 'down') return new Response('<html><h1>502 Bad Gateway</h1></html>', { status: 502 });
  if (how === 'nonsense') return new Response('<!doctype html><p>Please log in', { status: 200 });
  return null;
}
const HUGE = 'Maximilian-Alexander Featherstonehaugh';
const members = () => {
  const c = JSON.parse(files['src/data/contracts.json']).contracts as { driver: string; discordId?: string }[], seen = new Map<string, any>();
  for (const x of c) if (x.discordId && !seen.has(x.discordId)) seen.set(x.discordId, { user: { id: x.discordId, username: x.driver.toLowerCase().replace(/\W/g, '') }, nick: x.driver, roles: ['r-driver'] });
  for (let k = 0; k < 90; k++) seen.set(`9${k}`.padStart(18, '8'), { user: { id: `9${k}`.padStart(18, '8'), username: 'u'.repeat(28) + k }, nick: `${HUGE} ${k}`, roles: ['r-driver', 'r-l1'] }); // a server full of old roles
  return [...seen.values()];
};
beforeAll(async () => { LIMIT.look = 0; key = await crypto.subtle.generateKey({ name: 'Ed25519' } as any, true, ['sign', 'verify']) as CryptoKeyPair; });
const reset = async () => {
  vi.useRealTimers(); vi.useFakeTimers({ now: new Date('2027-01-06T12:00:00Z'), toFake: ['Date'] });
  for (const m of ["error", "log"] as const) vi.spyOn(console, m).mockImplementation((...a) => { if (process.env.LOUD) process.stdout.write(`${a.map((x) => x?.stack ?? x).join(" ")}\n`); });
  files = Object.fromEntries(['contracts', 'lineups', 'drivers', 'garage'].map((f) => [`src/data/${f}.json`, read(`${f}.json`)])); store = new Map(); broken = {}; work = []; hang = null;
  edits = []; whispers = []; logs = []; posts = []; changes = []; refused = [];
  const kv = async <T>(go: () => T): Promise<T> => { if (hang === 'store') return new Promise<never>(() => {}); if (broken.store) throw new Error('KV GET failed: 429 Too Many Requests'); return go(); };
  const bucket = new Map<string, string>();
  env = { DISCORD_PUBLIC_KEY: hex(await crypto.subtle.exportKey('raw', key.publicKey) as ArrayBuffer), DISCORD_APP_ID: APP, DISCORD_BOT_TOKEN: 'secret-token', GUILD_ID: 'g', MANAGER_ROLE_NAME: 'Manager', GITHUB_TOKEN: 'gh-key', GITHUB_REPO: 'a/b', GITHUB_BRANCH: 'main', BOARD_ROLE_IDS: '', SITE_URL: 'https://afoleague.uk', SERVER_USERNAME: 'bot', SERVER_PASSWORD: 'hunter2hunter2',
    PENDING: { get: (k: string) => kv(() => store.get(k) ?? null), put: (k: string, v: string) => kv(() => void store.set(k, v)), delete: (k: string) => kv(() => void store.delete(k)), list: ({ prefix }: any) => kv(() => ({ keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) })) },
    HUB: { idFromName: () => 'h', get: () => ({ fetch: async (_u: string, r: any) => (await fail('market', {})) ?? Response.json({ ok: true, on: JSON.parse(r.body).on ?? true }) }) },
    MARKET: { idFromName: () => 'm', get: () => ({ fetch: async () => (await fail('market', {})) ?? Response.json({ ok: false, error: 'The market is closed.' }) }) },
    LIVERIES: { get: async (k: string) => (bucket.has(k) ? { arrayBuffer: async () => text.encode(bucket.get(k)!).buffer } : null), put: async (k: string, v: string) => void bucket.set(k, v), delete: async (k: string) => void bucket.delete(k), head: async () => null, list: async () => ({ objects: [], truncated: false }) }, bucket };
  vi.stubGlobal('fetch', async (u: string, o: any = {}) => {
    u = String(u); const body = typeof o.body === 'string' && o.body.startsWith('{') ? JSON.parse(o.body) : {}, put = o.method && o.method !== 'GET';
    if (u.startsWith('https://api.github.com/')) {
      const path = u.match(/contents\/([^?]+)/)![1], bad = (await fail('github', o)) ?? (put ? await fail('githubSave', o) : null);
      if (bad) return bad;
      if (put) { files[path] = Buffer.from(body.content, 'base64').toString(); changes.push(`saved ${path}`); return Response.json({}); }
      return Response.json({ sha: String(files[path].length), content: Buffer.from(files[path]).toString('base64') });
    }
    if (u.includes('/webhooks/')) { // the answer itself: this works even when the bot's own key doesn't
      const no = wrong(body) ?? (nothing(body) && !u.endsWith('@original') ? 'an empty message' : null);
      if (no) { refused.push(no); return Response.json({ message: 'Invalid Form Body', errors: no }, { status: 400 }); }
      (u.endsWith('@original') ? edits : whispers).push(body); return Response.json({});
    }
    if (u.startsWith('https://discord.com/')) {
      const bad = await fail('discord', o);
      if (bad) return bad;
      if (u.endsWith('/roles')) return Response.json([['mgr', 'Manager'], ['r-l1', 'LEAGUE 1'], ['r-l2', 'LEAGUE 2'], ['r-driver', 'Driver'], ['r-res', 'Reserve'], ['r-mem', 'Member']].map(([id, name]) => ({ id, name })));
      if (u.endsWith('/emojis')) return Response.json([]);
      if (u.endsWith('/channels') && !u.includes('@me')) return Response.json(['logs', 'admins', 'news', 'attendance', 'announcements', 'live', 'server-status', 'driver-signup', 'non-verified', 'content'].map((n) => ({ id: `c-${n}`, name: n, type: 0 })).concat([{ id: 'c-registration', name: 'registration', type: 15 }, { id: 'c-reports', name: 'reports', type: 15 }]));
      if (u.includes('/members?')) return Response.json(members());
      if (/\/members\/\d+$/.test(u) && !put) return Response.json(members().find((m) => u.endsWith(m.user.id)) ?? { user: { id: '1', username: 'x' }, roles: [] });
      if (u.includes('/members/')) { changes.push('changed roles'); return Response.json({}); }
      if (u.includes('/messages') || u.endsWith('/threads')) {
        const m = body.message ?? body, no = u.includes('/reactions/') ? null : wrong(m) ?? (nothing(m) ? 'an empty message' : null);
        if (no) { refused.push(no); return Response.json({ message: 'Invalid Form Body' }, { status: 400 }); }
        if (u.includes('/c-logs/')) logs.push(m); else if (!u.includes('/reactions/')) { posts.push(m); changes.push('posted'); }
        return Response.json({ id: 'm1' });
      }
      return Response.json({ id: 'x1' });
    }
    if (u.includes('docs.google.com')) return (await fail('sheet', o)) ?? new Response('DRIVER,GUID,CAR #,LEAGUE,TEAM\nRyan Hawk,76561199824331647,90,L1,KV Group\n');
    if (u.includes('steamcommunity.com')) return (await fail('steam', o)) ?? new Response(`<profile><steamID64>${STEAM}</steamID64><steamID><![CDATA[Newbie]]></steamID></profile>`);
    if (u.includes('emperorservers.com')) { const bad = await fail('race', o); if (bad) return bad; if (u.endsWith('/login')) return new Response(null, { status: 302, headers: { location: '/', 'set-cookie': 'a=b' } }); if (u.endsWith('healthcheck.json')) return Response.json({ EventIsCritical: false, NumConnectedDrivers: 0 }); return new Response('nope', { status: 403 }); }
    throw new Error(`unexpected call: ${u}`);
  });
};
beforeEach(reset);
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

const admin = { user: { id: ADMIN, username: 'angel' }, roles: ['mgr'], permissions: '8' };
async function call(i: any): Promise<any> {
  const body = JSON.stringify({ token: 'tok', channel: { id: 'c', name: 'signings' }, member: admin, ...i }), sig = hex(await crypto.subtle.sign('Ed25519', key.privateKey, text.encode(`1${body}`)));
  const res = await worker.fetch(new Request('https://bot.test/', { method: 'POST', body, headers: { 'x-signature-ed25519': sig, 'x-signature-timestamp': '1' } }), env, { waitUntil: (p: Promise<unknown>) => void work.push(p) } as any);
  const x = await res.json() as any, no = x.data ? wrong(x.data) : null;
  if (no) refused.push(no);
  return x;
}
const settle = async () => { for (let n = -1; n !== work.length;) { n = work.length; await Promise.all(work); } };
const slash = (name: string, o: Record<string, unknown> = {}, member: any = admin) => ({ type: 2, member, data: { name, options: Object.entries(o).map(([k, value]) => ({ name: k, value })), resolved: { users: { [DRIVER]: { id: DRIVER, username: 'ryan', global_name: 'Ryan Hawk' }, [NEWCOMER]: { id: NEWCOMER, username: 'newkid', global_name: 'New Kid' } } } } });
const press = (custom_id: string, member: any = admin, extra = {}) => ({ type: 3, member, message: { id: 'm', flags: 64 }, data: { custom_id, ...extra } });
const person = (id: string) => ({ user: { id, username: 'someone' }, roles: ['mgr'], permissions: '0' });
const findId = (x: any, a: string) => JSON.stringify(x).match(new RegExp(`"(${a}:[^"]+)"`))?.[1];
/** Do something with everything working, and give back the id of the button it leaves behind. */
async function before(i: any, action: string) { const x = await call(i); await settle(); const id = findId([x, edits, posts, logs], action); expect(id, `${action} button`).toBeTruthy(); return id!; }
const sign = slash('sign', { driver: NEWCOMER, team: 'Clark 7 Motorsport', role: 'reserve' });
const form = { type: 5, member: person(NEWCOMER), data: { custom_id: 'su', components: [['name', 'New Kid'], ['steam', STEAM], ['nation', 'Italy']].map(([custom_id, value]) => ({ components: [{ custom_id, value }] })) } };
const pending = (after?: number) => async () => { env.bucket.set('pending/abcdefgh1234.json', JSON.stringify({ target: { mode: 'livery', id: 'abcdefgh1234', by: DRIVER, exp: 9e12, car: { id: 'kv-group-90', league: 'L1', team: 'KV Group', number: '90', kind: 'season', folder: 'KV', car: 'rss_formula_rss_3_v6_2026' } }, version: 'aabbccdd', size: 5e6, image: 'https://files.afoleague.uk/pics/a.webp', sent: '', ...(after ? { after } : {}) })); };

const raceweek = slash('raceweek', { format: 'sprint', league1_laps: 10, league2_laps: 8, password: 'pw' });
/** Everything the bot can be asked, and what has to have happened first. */
const ALL: Record<string, { go: any; first?: () => Promise<any> }> = {
  '/sign': { go: sign },
  '/release': { go: slash('release', { driver: DRIVER, team: 'KV Group', reason: 'Mutual', by: 'mutual' }) },
  '/move': { go: slash('move', { driver: DRIVER, team: 'KV Group', role: 'reserve' }) },
  '/contract': { go: slash('contract', { driver: DRIVER }) },
  '/squad': { go: slash('squad', { team: 'KV Group' }) },
  '/ruling': { go: slash('ruling', { contract_id: 's5-001', decision: 'void' }) },
  '/roles check': { go: slash('roles', { action: 'check' }) }, '/roles fix': { go: slash('roles', { action: 'fix' }) }, '/roles tidy': { go: slash('roles', { action: 'tidy' }) },
  '/eligibility': { go: slash('eligibility') },
  '/roundup preview': { go: slash('roundup', { action: 'preview', date: '2026-12-22' }) }, '/roundup post': { go: slash('roundup', { action: 'post', date: '2026-12-22' }) },
  '/lineup': { go: slash('lineup', { team: 'KV Group', driver1: 'Ryan Hawk' }) },
  '/messages': { go: slash('messages') }, '/messages, in private': { go: { ...slash('messages'), member: undefined, user: { id: DRIVER, username: 'ryan' } } }, 'turn messages off': { go: { ...press('dmoff'), member: undefined, user: { id: DRIVER, username: 'ryan' } } }, 'turn messages on': { go: press('dmon') },
  '/lineups': { go: slash('lineups') }, '/lineups-open': { go: slash('lineups-open') }, '/entrylist': { go: slash('entrylist', { league: 'L1' }) },
  '/ban': { go: slash('ban', { driver: DRIVER, league: 'L1', kind: 'race' }) },
  '/livery': { go: slash('livery', { team: 'KV Group', number: '90', type: 'season' }) },
  '/track': { go: slash('track', { round: 7, link: 'https://example.com/track' }) },
  '/garage post': { go: slash('garage', { action: 'post' }) }, '/garage drop': { go: slash('garage', { action: 'drop' }) }, '/garage remove': { go: slash('garage', { action: 'remove', car: 'kv-group-90' }) },
  '/raceweek': { go: raceweek },
  '/delay': { go: slash('delay', { league: 'both', minutes: 15 }), first: async () => { const id = await before(raceweek, 'rwgo'); await call(press(id)); await settle(); vi.setSystemTime(new Date('2027-01-09T12:00:00Z')); } },
  '/live': { go: slash('live', { league: 'L1', link: 'https://youtu.be/abc' }) },
  '/join-setup': { go: slash('join-setup', { panel: 'signup' }) },
  '/driver': { go: slash('driver', { driver: NEWCOMER, name: 'New Kid', steam: STEAM, nationality: 'Italy' }) },
  '/server': { go: slash('server', { league: 'L1' }) },
  '/manager list': { go: slash('manager', { action: 'list' }) }, '/manager load': { go: slash('manager', { action: 'load', text: 'KV Group=Ryan Hawk' }) },
  '/manager add': { go: slash('manager', { action: 'add', team: 'KV Group', person: DRIVER }), first: async () => store.set('managers', '{"Manthex":["1"]}') },
  '/market': { go: slash('market') }, '/bets': { go: slash('bets') }, '/marketadmin': { go: slash('marketadmin', { action: 'status' }) },
  'Accept': { go: (id: string) => press(id, person(NEWCOMER)), first: () => before(sign, 'acc') },
  'Decline': { go: (id: string) => press(id, person(NEWCOMER)), first: () => before(sign, 'dec') },
  'Withdraw': { go: (id: string) => press(id), first: () => before(sign, 'wd') },
  'Approve a signing': { go: (id: string) => press(id), first: async () => { const id = await before({ ...sign, member: { ...admin, user: { id: '700000000000000001', username: 'boss' } } }, 'acc'); await call(press(id, person(NEWCOMER))); await settle(); return id.replace('acc', 'app'); } },
  'Reject a signing': { go: (id: string) => press(id), first: async () => { const id = await before(sign, 'acc'); await call(press(id, person(NEWCOMER))); await settle(); return id.replace('acc', 'rej'); } },
  'Approve a late lineup': { go: (id: string) => press(id), first: () => { vi.setSystemTime(new Date('2027-01-08T20:00:00Z')); return before(slash('lineup', { team: 'KV Group', driver1: 'Ryan Hawk' }), 'lapp'); } },
  'Reject a late lineup': { go: (id: string) => press(id), first: () => { vi.setSystemTime(new Date('2027-01-08T20:00:00Z')); return before(slash('lineup', { team: 'KV Group', driver1: 'Ryan Hawk' }), 'lrej'); } },
  'Approve a livery': { go: press('lva:abcdefgh1234'), first: pending() }, 'Approve a late livery': { go: press('lva:abcdefgh1234'), first: pending(7) },
  'Reject a livery': { go: { type: 5, data: { custom_id: 'lvr:abcdefgh1234', components: [{ components: [{ custom_id: 'why', value: 'Wrong tyres' }] }] } }, first: pending() },
  'Post and schedule': { go: (id: string) => press(id), first: () => before(raceweek, 'rwgo') },
  'Save managers': { go: (id: string) => press(id), first: () => before(slash('manager', { action: 'load', text: 'KV Group=Ryan Hawk' }), 'mgrok') },
  'Verify': { go: press('vf', { ...person(NEWCOMER), roles: [] }) }, 'Verify, a new account': { go: press('vf', { ...person('1455000000000000000'), roles: [] }) },
  'Let them in': { go: press(`vfa:${NEWCOMER}`) }, "Don't let them in": { go: press(`vfr:${NEWCOMER}`) },
  'Sign up': { go: press('su', person(NEWCOMER)) }, 'Signup form': { go: form },
  'Send to server': { go: press('srvgo:x1'), first: async () => store.set('srv:x1', JSON.stringify({ league: 'L1', round: 7, changes: [], why: 'test' })) },
  'Undo': { go: press('srvun:x1'), first: async () => store.set('srvs:x1', JSON.stringify({ league: 'L1', round: 7, changes: [], why: 'test', by: 'angel', at: '' })) },
  'Restart practice now': { go: press('srvrs:L1') }, 'Restart anyway': { go: press('srvry:L1') },
};

/** The race server here never lets anybody in: tests/server-list.test.ts has one that works. */
const OFF = ['/server', 'Send to server', 'Undo', 'Restart practice now', 'Restart anyway'];
/** What the person ends up looking at. */
const shown = (x: any) => { const said = x.type === 5 ? [edits.at(-1)] : x.type === 6 ? [edits.at(-1), ...whispers] : [x.data]; return said.filter(Boolean); };
const flat = (xs: unknown[]) => JSON.stringify(xs);
const UGLY = /undefined|\[object|TypeError|SyntaxError|is not a function|Cannot read|Unexpected token|secret-token|gh-key|hunter2|<html|<!doctype|Missing Access|api\.github|discord\.com|KV GET/i;

async function check(name: string, services: Partial<Record<Service, Way>>) {
  const { go, first } = ALL[name], got = await first?.(); await settle();
  edits = []; whispers = []; logs = []; posts = []; changes = []; work = []; broken = services;
  const x = await call(typeof go === 'function' ? go(got) : go); await settle();
  const said = shown(x), all = flat(said), where = `${name}, ${JSON.stringify(services)}: ${all.slice(0, 700)}`;
  expect(refused, where).toEqual([]);
  expect(said.length && said.some((b: any) => x.type === 9 || !nothing(b)), `no answer. ${where}`).toBeTruthy();
  expect(all, where).not.toMatch(UGLY);
  if (/nothing was (changed|recorded|posted|scheduled)|Nothing was (changed|recorded|posted|scheduled)/.test(all) && !/✅|⚠️ (The|Part|GitHub)/.test(all)) expect(changes, `it says nothing was changed. ${where}`).toEqual([]);
  if (/went wrong|Couldn't|couldn't|❌/.test(all.replace("The car couldn't be drawn in their browser", '').replace('❌ Not attending', '')) && !services.discord) expect(logs.length, `#logs didn't hear. ${where}`).toBeGreaterThan(0);
  for (const l of logs) { expect(flat([l])).not.toMatch(UGLY); expect(flat([l])).not.toMatch(/https?:|7656119\d{10}/); }
  return { x, said, all };
}

describe('every command, button and form gets an answer', () => {
  it('covers everything Discord is told about', () => {
    for (const c of commands) expect(Object.keys(ALL).some((k) => k === `/${c.name}` || k.startsWith(`/${c.name} `)), c.name).toBe(true);
  });
  const every = async (b: Partial<Record<Service, Way>>, more: (name: string, all: string) => void = () => {}) => { for (const name of Object.keys(ALL)) { await reset(); more(name, (await check(name, b)).all); } };
  it('with everything working', () => every({}, (name, all) => { if (!OFF.includes(name)) expect(all, name).not.toMatch(/Something went wrong|taking (longer|too long)/); }), 60_000);
  const breaks: Partial<Record<Service, Way>>[] = [
    { github: 'refuses' }, { github: 'down' }, { github: 'timeout' }, { github: 'nonsense' }, { githubSave: 'refuses' }, { githubSave: 'timeout' }, { discord: 'refuses' }, { discord: 'down' }, { discord: 'timeout' }, { discord: 'nonsense' },
    { sheet: 'down' }, { sheet: 'nonsense' }, { sheet: 'timeout' }, { steam: 'refuses' }, { steam: 'timeout' }, { steam: 'nonsense' }, { race: 'down' }, { race: 'timeout' }, { race: 'nonsense' }, { race: 'refuses' }, { store: 'down' }, { market: 'timeout' }, { market: 'nonsense' },
    { github: 'down', discord: 'down', sheet: 'down', steam: 'down', race: 'down', store: 'down', market: 'timeout' },
  ];
  for (const b of breaks) it(`when ${Object.keys(b).length > 3 ? 'nothing at all works' : Object.entries(b).map(([s, w]) => `${s} ${w === 'timeout' ? 'takes too long' : w === 'down' ? 'is down' : w === 'nonsense' ? 'sends nonsense' : 'refuses'}`).join(', ')}`, () => every(b), 60_000);

  it('when Discord turns down the answer itself', async () => {
    for (const name of ['/lineups', '/ban', '/track', '/roles check']) {
      await reset(); const real = globalThis.fetch; let first = true;
      vi.stubGlobal('fetch', async (u: string, o: any) => { if (String(u).endsWith('@original') && first) { first = false; return new Response('{"message":"Invalid Form Body"}', { status: 400 }); } return real(u, o); });
      await call(ALL[name].go); await settle();
      expect(edits, name).toHaveLength(1); expect(edits[0].content).toMatch(/Discord wouldn't let me show the answer/); expect(logs, name).toHaveLength(1);
    }
  });
  it('when a service never answers at all: "thinking" in time, then a plain sentence before Cloudflare stops the work', async () => {
    for (const [name, s] of [['/sign', 'github'], ['/squad', 'github'], ['/lineup', 'github'], ['/server', 'race'], ['/roles check', 'discord'], ['/garage post', 'discord'], ['/contract', 'store'], ['Verify', 'discord'], ['Withdraw', 'store'], ['Approve a signing', 'github']] as [string, Service][]) {
      await reset(); const { go, first } = ALL[name], got = await first?.(); await settle(); edits = []; whispers = []; work = []; hang = name === '/contract' ? 'github' : s;
      const now = Date.now(); vi.useRealTimers(); vi.useFakeTimers({ now, toFake: ['Date', 'setTimeout', 'clearTimeout'] });
      let x: any; void call(typeof go === 'function' ? go(got) : go).then((r) => { x = r; });
      await new Promise((r) => clock(r, 60)); // checking the signature isn't on this clock
      for (let k = 0; k < 44 && !x; k++) { await new Promise((r) => setImmediate(r)); await vi.advanceTimersByTimeAsync(50); }
      expect([5, 6], name).toContain(x?.type);
      for (let k = 0; k < 29; k++) { await vi.advanceTimersByTimeAsync(1000); await new Promise((r) => setImmediate(r)); }
      expect([...edits, ...whispers].map((b) => b.content).join(' '), name).toMatch(/taking (longer|too long)/);
    }
  }, 60_000);
  it('late but in full, when GitHub is slow', async () => {
    const real = globalThis.fetch;
    vi.stubGlobal('fetch', async (u: string, o: any) => { if (String(u).includes('api.github')) await new Promise((r) => setTimeout(r, 2100)); return real(u, o); });
    const [a, b] = await Promise.all([call(slash('squad', { team: 'KV Group' })), call(sign)]); await settle();
    expect([a, b]).toEqual([{ type: 5, data: { flags: 64 } }, { type: 5, data: { flags: 64 } }]);
    expect(flat(edits)).toMatch(/Main drivers/); // private, so it fills in the message
    expect(findId(whispers, 'acc')).toBeTruthy(); expect(whispers[0].flags).toBeUndefined(); expect(flat(whispers)).toContain(`<@${NEWCOMER}>, Clark 7 Motorsport want to sign you`); // for everybody, so it is posted
  }, 20_000);
  it('while typing, with an empty list rather than an error', async () => {
    const typing = (name: string, options: any[]) => ({ type: 4, data: { name, options } }), all = [typing('lineup', [{ name: 'team', value: 'KV Group' }, { name: 'driver1', value: '', focused: true }]), typing('contract', [{ name: 'name', value: '', focused: true }]), typing('garage', [{ name: 'car', value: '', focused: true }]), typing('sign', [{ name: 'team', value: '', focused: true }])];
    for (const x of all) { const r = await call(x); expect(r.type).toBe(8); expect(r.data.choices.length).toBeGreaterThan(0); expect(r.data.choices.length).toBeLessThanOrEqual(25); }
    broken = { github: 'down', store: 'down' }; for (const x of all) expect(await call(x)).toMatchObject({ type: 8 });
  });
});

describe("Discord's limits", () => {
  it('hold with the longest names, a full grid and a server full of old roles', async () => {
    // Every team in, both drivers with the longest name a signup allows.
    const c = JSON.parse(files['src/data/contracts.json']), l = JSON.parse(files['src/data/lineups.json']); let n = 0;
    for (const t of rules.teams) { const two = [0, 1].map(() => ({ name: `${HUGE} ${++n}`.slice(0, 40), discordId: String(7e17 + n) })); for (const x of two) c.contracts.push({ id: `s5-9${n}${x.name.at(-1)}`, driver: x.name, discordId: x.discordId, team: t.name, league: t.league, role: 'main', signed: '2026-10-01', until: 5, clause: 'x'.repeat(200), status: 'active' }); ((l.rounds[7] ??= {})[t.league] ??= { teams: {} }).teams[t.name] = { drivers: two, by: 'x', at: '2026-12-01T00:00:00Z' }; }
    files['src/data/contracts.json'] = JSON.stringify(c); files['src/data/lineups.json'] = JSON.stringify(l);
    store.set('managers', JSON.stringify(Object.fromEntries(rules.teams.map((t) => [t.name, [1, 2, 3, 4].map((k) => String(7e17 + k))]))));
    for (const i of [slash('lineups'), slash('entrylist', { league: 'L1' }), slash('entrylist', { league: 'L2' }), slash('eligibility'), slash('manager', { action: 'list' }), slash('roles', { action: 'check' }), slash('roles', { action: 'fix' }), slash('roles', { action: 'tidy' }), slash('lineups-open'), raceweek, slash('roundup', { action: 'preview', date: '2026-12-22' }), ...rules.teams.map((t) => slash('squad', { team: t.name })),
      slash('manager', { action: 'load', text: rules.teams.map((t) => `${teamName(t.name)}=${'nobody of this name, '.repeat(6)}`).join('; ') }), slash('raceweek', { format: 'sprint', league1_laps: 10, league2_laps: 8, weather: 'w'.repeat(3000) }), slash('contract', { name: 'z'.repeat(3000) })]) { await call(i); await settle(); expect(refused, flat([i.data]).slice(0, 200)).toEqual([]); }
    expect(whispers.length).toBeGreaterThan(0); // the role check goes out in several messages
    edits = []; await call(slash('lineups')); await settle(); for (const t of rules.teams) expect(flat(edits)).toContain(teamName(t.name)); // nothing is lost when it doesn't fit
    edits = []; await call(slash('entrylist', { league: 'L2' })); await settle(); for (const t of rules.teams.filter((x) => x.league === 'L2')) expect(flat(edits)).toContain(teamName(t.name));
  }, 60_000);
  it('long text moves under the message, a link too long for a button goes into the text, and code blocks stay whole', () => {
    const long = `Top\n\`\`\`\n${Array.from({ length: 80 }, (_, k) => `line ${k} ${'x'.repeat(50)}`).join('\n')}\n\`\`\`\nEnd`, b: any = fit({ content: long }); expect(wrong(b)).toBeNull();
    const all = [b.content, ...b.embeds.map((e: any) => e.description)]; for (const t of all) expect((t.match(/```/g) ?? []).length % 2).toBe(0); for (const k of [0, 40, 79]) expect(all.join('\n')).toContain(`line ${k} `); expect(all.at(-1)).toMatch(/End$/);
    const url = `https://afoleague.uk/${'a'.repeat(600)}`, u: any = fit({ content: 'Here', components: [{ type: 1, components: [{ type: 2, style: 5, label: 'Go', url }] }] }); expect(u.components).toEqual([]); expect(u.content).toBe(`Here\n\n<${url}>`);
    expect(pieces('a\nb', 2000)).toEqual(['a\nb']); expect(pages(Array.from({ length: 12 }, () => ({ description: 'x' }))).map((p) => p.length)).toEqual([10, 2]);
  });
});

describe('saving', () => {
  const box = (o: { fail?: any[]; lost?: boolean; blind?: boolean }) => { let doc = { n: 0 }, saves = 0; const fails = [...(o.fail ?? [])]; return { get doc() { return doc; }, read: async () => { if (o.blind && saves) throw new Error('GitHub read failed (503).'); return { doc: structuredClone(doc), sha: '1' }; }, write: async (x: { n: number }) => { saves++; const e = fails.shift(); if (!e || o.lost) doc = structuredClone(x); if (e) throw e; } }; };
  const add = (x: { n: number }) => { x.n++; return 'one more'; }, late = () => Object.assign(new Error('GitHub took too long to answer.'), { name: 'TimeoutError', known: true });
  it('tries again when somebody saved in between', async () => { const s = box({ fail: [new Error('GitHub write failed (409 conflict).')] }); expect((await commitTo(s, add, 'it')).doc).toEqual({ n: 1 }); expect(s.doc.n).toBe(1); });
  it('counts a save that went through although GitHub never said so', async () => { const s = box({ fail: [late()], lost: true }); expect((await commitTo(s, add, 'it')).message).toBe('one more'); expect(s.doc.n).toBe(1); });
  it('says it was not saved only when it can see that', async () => { await expect(commitTo(box({ fail: [late()] }), add, 'it')).rejects.toThrow(/took too long/); await expect(commitTo(box({ fail: [late()], blind: true }), add, 'the Garage')).rejects.toThrow(/can't tell whether it went through\. Check the Garage/); await expect(commitTo(box({ fail: [late()], blind: true }), add, 'x')).rejects.toBeInstanceOf(Half); });
  it('saves nothing when there is nothing to change, and lets a plain answer through', async () => { const s = box({}); expect((await commitTo(s, () => null, 'it')).message).toBeNull(); expect(s.doc.n).toBe(0); await expect(commitTo(s, () => { throw new Say('No such contract.'); }, 'it')).rejects.toBeInstanceOf(Say); });
});

it('puts faults in plain words, without keys, links or Steam IDs', () => {
  expect(plainly(new Error('GitHub read failed (401).'))).toMatch(/turned the bot away \(401\)/); expect(plainly(new Error('GitHub write failed (502).'))).toMatch(/isn't working properly \(502\)/);
  expect(plainly(new Error('Discord refused the post (400): {"message":"Invalid Form Body"}'))).toBe('Discord refused the post (400).'); expect(plainly(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe('Something unexpected went wrong inside the bot.');
  expect(plainly(new SyntaxError('Unexpected token <'))).toMatch(/couldn't read/); expect(scrub(`see https://a.b/c?token=1 for ${STEAM}, Bot abcdefghijk.lmnop`)).toBe('see (link) for (Steam ID), (key)');
});
