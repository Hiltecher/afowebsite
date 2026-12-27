// /livery through the Worker's own front door, with the live car list and a Discord that is as strict as the real one.
// Discord turns down the whole answer if a button's link is over 512 characters, and then "Joao Contracts is thinking..." never goes away.
import { beforeAll, beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../contracts-bot/src/index';
import { teamName } from '../contracts-bot/src/bot';
import garage from '../src/data/garage.json';
import rules from '../src/data/contract-rules.json';

const text = new TextEncoder(), hex = (b: ArrayBuffer) => Buffer.from(b).toString('hex');
let key: CryptoKeyPair, env: any, answers: { status: number; body: any }[], logs: any[], github: () => Promise<Response>, refuse: (body: any) => Response | null, work: Promise<unknown>[];
const tooLong = (body: any) => ((body.components?.[0]?.components?.[0]?.url?.length ?? 0) > 512
  ? Response.json({ message: 'Invalid Form Body', code: 50035, errors: { components: { 0: { components: { 0: { url: { _errors: [{ code: 'BASE_TYPE_MAX_LENGTH', message: 'Must be 512 or fewer in length.' }] } } } } } } }, { status: 400 }) : null);
const file = () => Promise.resolve(Response.json({ sha: 's', content: Buffer.from(JSON.stringify(garage, null, 2)).toString('base64').replace(/(.{60})/g, '$1\n') }));

beforeAll(async () => { key = await crypto.subtle.generateKey({ name: 'Ed25519' } as any, true, ['sign', 'verify']) as CryptoKeyPair; });
beforeEach(async () => {
  answers = []; logs = []; work = []; github = file; refuse = tooLong;
  env = { DISCORD_PUBLIC_KEY: hex(await crypto.subtle.exportKey('raw', key.publicKey) as ArrayBuffer), DISCORD_APP_ID: '1584245816187682858', DISCORD_BOT_TOKEN: 'secret-token', GUILD_ID: 'g', MANAGER_ROLE_NAME: 'Manager', GITHUB_TOKEN: 'gh', GITHUB_REPO: 'a/b', GITHUB_BRANCH: 'main', BOARD_ROLE_IDS: '', SITE_URL: 'https://afoleague.uk',
    PENDING: { get: async () => null, put: async () => {}, delete: async () => {}, list: async () => ({ keys: [] }) }, LIVERIES: {} };
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (u: string, o: any = {}) => {
    if (u.startsWith('https://api.github.com/')) return github();
    if (u.endsWith('/roles')) return Response.json([{ id: 'mgr', name: 'Manager' }]);
    if (u.endsWith('/channels')) return Response.json([{ id: 'c1', name: 'logs', type: 0 }]);
    if (u.endsWith('/channels/c1/messages')) { logs.push(JSON.parse(o.body)); return Response.json({ id: 'm' }); }
    if (u.endsWith('/webhooks/1584245816187682858/tok/messages/@original')) { const body = JSON.parse(o.body), no = refuse(body); answers.push({ status: no?.status ?? 200, body }); return no ?? Response.json({}); }
    throw new Error(`unexpected call: ${u}`);
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });

async function run(o: Record<string, unknown>, user = { id: '1234567890123456789', username: 'a'.repeat(32) }) {
  const body = JSON.stringify({ type: 2, token: 'tok', member: { user, roles: ['mgr'] }, data: { name: 'livery', options: Object.entries(o).map(([name, value]) => ({ name, value })) } });
  const sig = hex(await crypto.subtle.sign('Ed25519', key.privateKey, text.encode(`1${body}`)));
  const res = await worker.fetch(new Request('https://bot.test/', { method: 'POST', body, headers: { 'x-signature-ed25519': sig, 'x-signature-timestamp': '1' } }), env, { waitUntil: (p: Promise<unknown>) => void work.push(p) } as any);
  expect(await res.json()).toEqual({ type: 5, data: { flags: 64 } }); // "Joao Contracts is thinking..."
}
const settle = () => Promise.all(work);
const linkIn = (body: any): string => body.components[0]?.components[0].url ?? body.content.match(/<(https:[^>]+)>/)?.[1];

describe('/livery always gets an answer', () => {
  const season = garage.cars.filter((c) => c.kind === 'season' && c.number), teamKey = (c: { team: string; league: string }) => rules.teams.find((t) => t.league === c.league && teamName(t.name) === c.team)!.name;
  it('with a link button Discord accepts, for every season car in the Garage, helmet or not', async () => {
    expect(season.some((c) => (c as any).helmet)).toBe(true);
    for (const c of season) {
      answers = []; work = [];
      await run({ team: teamKey(c), number: c.number, type: 'season' }); await settle();
      expect(answers.map((a) => a.status), c.id).toEqual([200]); expect(answers[0].body.components[0].components[0].url.length, c.id).toBeLessThanOrEqual(512);
    }
    expect(logs).toEqual([]);
  });
  it('for a special with the longest name there is, with the link in the message if it still will not fit a button', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-27T12:00:00Z'), toFake: ['Date'] });
    const o = { team: 'Mandelbaum Motorsport', number: '47', type: 'special', round: 10 };
    await run({ ...o, name: 'Christmas in Edinburgh, the long version' }); await settle(); expect(answers).toHaveLength(1); expect(answers[0].status).toBe(200); expect(answers[0].body.components[0].components[0].url).toMatch(/\/garage\/upload\/#/);
    answers = []; await run({ ...o, name: '漢'.repeat(40) }); await settle(); expect(answers).toHaveLength(1); expect(answers[0].status).toBe(200); expect(answers[0].body.components).toEqual([]);
    expect(linkIn(answers[0].body).length).toBeGreaterThan(512); expect(answers[0].body.content.length).toBeLessThan(2000);
  });
  it('in plain words when Discord turns the answer down, and #logs hears why', async () => {
    refuse = (b) => (b.components?.length ? new Response('{"message":"Invalid Form Body https://afoleague.uk/x#abc"}', { status: 400 }) : null);
    await run({ team: 'KV Group', number: '7', type: 'season' }); await settle();
    expect(answers.map((a) => a.status)).toEqual([400, 200]); expect(answers[1].body.content).toMatch(/nothing was changed\. Try `\/livery` again/);
    expect(logs).toHaveLength(1); expect(logs[0].content).toMatch(/`\/livery` KV Group, 7, season went wrong for <@1234567890123456789>: Discord refused the answer \(400\)/); expect(logs[0].content).not.toMatch(/https?:|secret-token/); expect(logs[0].allowed_mentions).toEqual({ parse: [] });
  });
  it('when GitHub is down', async () => {
    github = async () => new Response('', { status: 503 });
    await run({ team: 'KV Group', number: '7', type: 'season' }); await settle();
    expect(answers).toHaveLength(1); expect(answers[0].body.content).toMatch(/nothing was changed: GitHub, .*, isn't working properly \(503\)\. Try/); expect(logs[0].content).toMatch(/GitHub.*\(503\)/);
  });
  it('when GitHub never replies, before Cloudflare stops the work', async () => {
    github = () => new Promise(() => {});
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await run({ team: 'KV Group', number: '7', type: 'season' }); await vi.advanceTimersByTimeAsync(30_000); await settle();
    expect(answers).toHaveLength(1); expect(answers[0].body.content).toMatch(/taking too long.* Try/); expect(logs).toHaveLength(1);
  });
  it('after a dropped connection or a rate limit', async () => {
    let n = 0; refuse = () => { if (n++ === 0) throw new TypeError('network'); return n === 2 ? Response.json({ retry_after: 0.01 }, { status: 429 }) : null; };
    await run({ team: 'KV Group', number: '7', type: 'season' }); await settle();
    expect(answers.at(-1)!.status).toBe(200); expect(linkIn(answers.at(-1)!.body)).toMatch(/\/garage\/upload\/#/); expect(logs).toEqual([]);
  });
});
