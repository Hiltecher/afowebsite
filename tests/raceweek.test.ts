// Runs a whole race week on a fake clock: nothing may post early, twice, or without an administrator's go-ahead.
import { describe, it, expect, beforeEach } from 'vitest';
import { handle, type Deps, type Interaction } from '../contracts-bot/src/bot';
import { accessProblems, findStream, isStreamOf, parseFeed, permsIn, tick, PERMS } from '../contracts-bot/src/raceweek';
import type { LineupsDoc } from '../src/lib/lineup-rules';
import wrangler from '../contracts-bot/wrangler.toml?raw';
import index from '../contracts-bot/src/index.ts?raw';

let clock: string, store: Map<string, string>, doc: LineupsDoc, log: { where: string; body: any }[], edits: any[], work: Promise<unknown>[], streams: Record<string, string>, fail: string | null, reactions: string[], renamed: string[], n: number;
const ROLES = ['Manager', 'Driver', 'Reserve', 'LEAGUE 1', 'LEAGUE 2'].map((name) => ({ id: `r-${name}`, name }));
const guard = (where: string) => { if (fail === where) throw new Error('Discord refused the post (403)'); };
const d: Deps = {
  kv: { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v), delete: async (k) => void store.delete(k) },
  github: { read: async () => { throw new Error('no'); }, write: async () => {} },
  lineups: { read: async () => ({ doc: structuredClone(doc), sha: '' }), write: async (x) => { doc = structuredClone(x); } },
  editOriginal: async (_t, b) => void edits.push(b), defer: (p) => void work.push(p), now: () => new Date(clock),
  stream: async (r, l) => streams[`${r}${l}`] ?? null,
  config: { managerRoleIds: [], boardRoleIds: ['board'], adminRoleIds: ['admin'], managerRoleName: 'Manager', siteUrl: '' },
  discord: {
    roles: async () => ROLES, members: async () => [], member: async () => null, setRoles: async () => {}, followup: async () => {},
    post: async (c, body) => { guard(c); log.push({ where: c, body }); },
    open: async (c, title, body) => { guard(c); const id = `${c}${++n}`; log.push({ where: `${c}+${title}`, body }); return { channel: id, message: id }; },
    edit: async (c, _m, body) => void log.push({ where: `edit ${c}`, body }), send: async (c, body) => { guard(c); log.push({ where: `in ${c}`, body }); },
    remove: async () => {}, react: async (_c, _m, e) => void reactions.push(e), rename: async (_c, t) => void renamed.push(t),
  },
};
const admin = { user: { id: 'mano', username: 'mano' }, roles: ['admin'] }, board = { user: { id: 'mod', username: 'mod' }, roles: ['board'] };
const slash = (name: string, by: any, o: Record<string, any>) => handle({ type: 2, token: 't', member: by, data: { name, options: Object.entries(o).map(([k, v]) => ({ name: k, type: 3, value: v })) } } as Interaction, d) as any;
const press = (id: string, by: any) => handle({ type: 3, token: 't', member: by, data: { custom_id: id } } as Interaction, d) as any;
const settle = async () => { await Promise.all(work); work = []; };
const args = { format: 'sprint', league1_laps: 9, league2_laps: 8, password: 'pw', league1_timing: 'https://t.example/1' };
async function setUp(extra = {}) { const r = await slash('raceweek', admin, { ...args, ...extra }); await press(r.data.components[0].components[0].custom_id, admin); await settle(); return r; }
/** Tick every five minutes from one time to another. */
async function pass(from: string, to: string) { for (let t = Date.parse(from); t <= Date.parse(to); t += 300_000) { clock = new Date(t).toISOString(); await tick(d); } }
const at = (where: string) => log.filter((x) => x.where === where || x.where.startsWith(where + '+'));

beforeEach(() => { clock = '2027-01-04T19:00:00Z'; store = new Map(); doc = { season: 5, rounds: {}, bans: [] }; log = []; edits = []; work = []; streams = {}; fail = null; reactions = []; renamed = []; n = 0; });

describe('/raceweek', () => {
  it('is for administrators, previews first, and posts only after the button', async () => {
    expect((await slash('raceweek', board, args)).data.content).toMatch(/Only administrators/);
    const r = await slash('raceweek', admin, args);
    expect(r.data.flags).toBe(64);
    expect(r.data.content).toContain('**Session Start time: <t:1799517600:F>**'); // Sat 9 Jan 2027 18:00 UK
    expect(r.data.content).toContain('**Race: 9 laps x 2**'); expect(r.data.content).toContain('Password: pw');
    expect(r.data.embeds[0].fields[0].value).toMatch(/website shows 19:00 and 20:30/);
    expect(r.data.embeds[0].fields[0].value).toMatch(/No live timing link for League 2/);
    expect(log).toEqual([]);
    const [go, no] = r.data.components[0].components.map((c: any) => c.custom_id);
    expect((await press(go, board)).data.content).toMatch(/Only administrators/);
    await press(no, admin); await settle();
    expect(log).toEqual([]); expect([...store.keys()]).toEqual([]);
  });
  it('posts attendance with reactions and pings, opens both lineup posts, and an update edits without pinging', async () => {
    await setUp();
    expect(at('attendance')[0].body.allowed_mentions.roles).toEqual(['r-Driver', 'r-Reserve']);
    expect(reactions).toEqual(['🟢', '🔵', '❌', '🟡']);
    expect(at('registration')).toHaveLength(2);
    log = [];
    await setUp({ league1_laps: 12, league1_start: '18:30' });
    expect(at('attendance')).toHaveLength(0);
    const e = log.find((x) => x.where === 'edit attendance1')!;
    expect(e.body.content).toContain('12 laps'); expect(e.body.allowed_mentions).toEqual({ parse: [] });
    expect(log.find((x) => x.where === 'edit registration2')!.body.content).toContain(`<t:${Date.parse('2027-01-08T18:30:00Z') / 1000}:F>`);
  });
  it('refuses bad times and links, and schedules nothing if attendance fails', async () => {
    expect((await slash('raceweek', admin, { ...args, league1_start: '6pm' })).data.content).toMatch(/isn't a time/);
    expect((await slash('raceweek', admin, { ...args, league2_start: '17:00' })).data.content).toMatch(/after League 1/);
    expect((await slash('raceweek', admin, { ...args, league2_timing: 'nope' })).data.content).toMatch(/isn't a link/);
    fail = 'attendance'; await setUp();
    expect(edits.at(-1).content).toMatch(/Nothing was scheduled/); expect(store.has('rw:7')).toBe(false);
    fail = null; log = []; await pass('2027-01-08T12:00:00Z', '2027-01-10T23:55:00Z'); expect(log).toEqual([]);
  });
});

describe('the week on the clock', () => {
  it('posts each thing once, at the right time', async () => {
    await setUp(); log = [];
    streams = { '7L1': 'https://www.youtube.com/watch?v=a', '7L2': 'https://www.youtube.com/watch?v=b' };
    const seen: string[] = [];
    for (let t = Date.parse('2027-01-04T19:00:00Z'); t <= Date.parse('2027-01-11T06:00:00Z'); t += 300_000) {
      clock = new Date(t).toISOString(); const b = log.length; await tick(d);
      for (const x of log.slice(b)) seen.push(`${clock.slice(5, 16)} ${x.where}`);
    }
    expect(seen).toEqual([
      '01-07T18:00 in registration2', '01-07T18:00 in registration3',
      '01-08T18:00 in registration2', '01-08T18:00 in registration3',
      '01-09T17:30 announcements', '01-09T17:40 live',
      '01-09T19:10 live', '01-09T19:15 announcements',
      '01-09T21:00 reports+REPORT WINDOW FOR ROUND 7 OPEN', '01-11T00:00 edit reports4',
    ]);
    expect(renamed).toEqual(['REPORT WINDOW FOR ROUND 7 CLOSED']);
    expect(at('announcements').map((x) => x.body.allowed_mentions.roles)).toEqual([['r-LEAGUE 1'], ['r-LEAGUE 2']]);
  });
  it('asks the admins once on Monday if nobody has set the round up, and otherwise stays silent', async () => {
    await pass('2027-01-03T00:00:00Z', '2027-01-11T06:00:00Z');
    expect(log.map((x) => x.where)).toEqual(['admins']);
  });
  it('waits for a late stream, warns the admins once, and /live stops a double post', async () => {
    await setUp(); log = [];
    await pass('2027-01-09T17:30:00Z', '2027-01-09T18:40:00Z');
    expect(at('live')).toHaveLength(0); expect(at('admins')).toHaveLength(1);
    await slash('live', board, { league: 'L1', link: 'https://youtu.be/xyz' }); await settle();
    streams['7L1'] = 'https://www.youtube.com/watch?v=a';
    await pass('2027-01-09T18:45:00Z', '2027-01-09T19:05:00Z');
    expect(at('live').map((x) => x.body.content)).toEqual(['@here https://youtu.be/xyz']);
    await slash('live', board, { league: 'L2', link: 'https://evil.example/youtube.com' }); await settle();
    expect(edits.at(-1).content).toMatch(/needs to be a YouTube/);
  });
  it('retries a failed post, but not after its moment has passed', async () => {
    await setUp(); log = []; fail = 'announcements';
    await pass('2027-01-09T17:30:00Z', '2027-01-09T17:35:00Z'); fail = null;
    await pass('2027-01-09T17:40:00Z', '2027-01-09T17:50:00Z'); expect(at('announcements')).toHaveLength(1);
    log = []; fail = 'announcements'; await pass('2027-01-09T19:15:00Z', '2027-01-09T19:30:00Z'); fail = null;
    await pass('2027-01-09T19:35:00Z', '2027-01-09T20:00:00Z'); expect(at('announcements')).toHaveLength(0);
  });
  it('/delay moves the pings still to come and tells the drivers', async () => {
    await setUp(); log = [];
    clock = '2027-01-09T19:05:00Z';
    await slash('delay', board, { league: 'L2', minutes: 15 }); await settle();
    expect(at('server-status')[0].body.content).toMatch(/LEAGUE 2 DELAYED BY 15 MINUTES/);
    expect(log.some((x) => x.where === 'edit attendance1')).toBe(true);
    await pass('2027-01-09T19:15:00Z', '2027-01-09T19:25:00Z'); expect(at('announcements')).toHaveLength(0);
    await pass('2027-01-09T19:30:00Z', '2027-01-09T19:30:00Z'); expect(at('announcements')).toHaveLength(1);
    clock = '2027-01-10T12:00:00Z'; await slash('delay', board, { league: 'L2', minutes: 15 }); await settle();
    expect(edits.at(-1).content).toMatch(/no race set up for today/);
  });
  it('a full grid gets no reminder', async () => {
    await setUp();
    const { rules } = await import('../contracts-bot/src/bot');
    for (const t of rules.teams) doc.rounds[7][t.league]!.teams[t.name] = { drivers: [], by: 'x', at: '' };
    log = []; await pass('2027-01-07T18:00:00Z', '2027-01-07T19:00:00Z'); expect(log).toEqual([]);
  });
});

describe('YouTube titles', () => {
  it('tells rounds, leagues and seasons apart, using real titles', async () => {
    expect(isStreamOf('British GP | Round 6 Season 5 | League 1 LIVE', 6, 'L1')).toBe(true);
    expect(isStreamOf('British GP | Round 6 Season 1 | League 2 LIVE', 6, 'L2')).toBe(true);
    expect(isStreamOf('British GP | Round 6 Season 1 | League 2 LIVE', 6, 'L1')).toBe(false);
    expect(isStreamOf('Spa GP | Round 10 Season 5 | League 1 LIVE', 1, 'L1')).toBe(false);
    expect(isStreamOf('Old GP | Round 7 Season 4 | League 1 LIVE', 7, 'L1')).toBe(false);
    expect(isStreamOf("IT'S NOT TOO LATE FOR VEGASPORT! The Forced Feedback Podcast", 7, 'L1')).toBe(false);
    const xml = '<feed><title>AFO</title><entry><id>x</id><yt:videoId>AK3fY37vE3I</yt:videoId><title>British GP | Round 6 Season 1 | League 2 LIVE</title></entry><entry><yt:videoId>h-Aqe9gK1bE</yt:videoId><title>British GP | Round 6 Season 5 | League 1 LIVE</title></entry></feed>';
    expect(parseFeed(xml)).toHaveLength(2);
    const f = (async () => new Response(xml)) as typeof fetch;
    expect(await findStream(f, 'c', 6, 'L1')).toBe('https://www.youtube.com/watch?v=h-Aqe9gK1bE');
    expect(await findStream(f, 'c', 7, 'L1')).toBeNull();
  });
});

it('works out channel permissions the way Discord does', () => {
  const roles = [{ id: 'g', permissions: String(PERMS['View Channel'] | PERMS['Send Messages']) }, { id: 'bot', permissions: '0' }], me = { id: 'me', roles: ['bot'] };
  const ch = (o: any[], name = 'x') => ({ id: '1', name, type: 0, permission_overwrites: o });
  const ow = (id: string, type: number, allow: bigint, deny: bigint) => ({ id, type, allow: String(allow), deny: String(deny) });
  const S = PERMS['Send Messages'];
  expect(permsIn(ch([ow('g', 0, 0n, S)]), 'g', me, roles) & S).toBe(0n);
  expect(permsIn(ch([ow('g', 0, 0n, S), ow('bot', 0, S, 0n)]), 'g', me, roles) & S).toBe(S);
  expect(permsIn(ch([ow('bot', 0, S, 0n), ow('me', 1, 0n, S)]), 'g', me, roles) & S).toBe(0n);
  expect(permsIn(ch([ow('g', 0, 0n, S)]), 'g', me, [{ id: 'g', permissions: '8' }]) & S).toBe(S);
  expect(accessProblems([ch([], 'live')], () => 0n, (a, b) => a === b).join()).toMatch(/#attendance: not found.*#live: missing View Channel, Send Messages/);
});
it('the round-up cron in the code matches wrangler.toml', () => {
  const c = index.match(/ROUNDUP_CRON = '([^']+)'/)![1];
  expect(wrangler).toContain(`"${index.match(/LEAGUE2_CRON = '([^']+)'/)![1]}"`);
  expect(wrangler).toContain(`"${c}"`); expect(wrangler).toContain('"*/5 * * * *"');
});
