// Sending lineups to the race servers, against a fake Emperor site that behaves as the real one did in testing (v2.5.0).
import { describe, it, expect, beforeEach } from 'vitest';
import { handle, type Deps, type ContractsDoc, type Interaction } from '../contracts-bot/src/bot';
import { emperor } from '../contracts-bot/src/emperor';
import { serverStatus, serverTick } from '../contracts-bot/src/server';
import { jobs, tick } from '../contracts-bot/src/raceweek';
import { apply, guard, nextRound, plan, seatsOf, split, verify, type Seat, type TeamLineup } from '../src/lib/server-list';
import sync from '../src/data/server-sync.json';
import rules from '../src/data/contract-rules.json';
import type { Contract, League, Role } from '../src/lib/contract-rules';
import type { LineupsDoc } from '../src/lib/lineup-rules';

const ID = 'aaaaaaaa-0000-4000-8000-000000000001', U = 'https://two.example';
const g = (n: number) => `7656119800000${String(n).padStart(4, '0')}`;
const ent = (pit: number, Team: string, Skin: string, Name: string, GUID: string) => ({ InternalUUID: `u${pit}`, PitBox: pit, Name, Team, GUID, Model: 'rss', Skin, Ballast: 0, CSPCarFlags: { block_keyboard: false }, VIP: false });
const champ = (over: any = {}) => ({
  ID, Name: 'BOT TEST', Updated: '2026-12-01T00:00:00Z', Version: 0, Stats: { NumEntrants: 7 }, PracticeEntryListType: 2, Info: '<p>"Classes": [ & "Events": [</p>',
  Classes: [{ ID: 'c', Entrants: {
    CAR_0: ent(0, 'Northstar Racing', 'NR_81', 'Ann One', g(1)), CAR_1: ent(1, 'Northstar Racing', 'NR_26', 'Bob Two ', g(2)),
    CAR_10: ent(10, 'Race Control', '08_carbon', 'Marshal', g(99)), CAR_2: ent(2, 'Maier GP', 'M10', 'Cat Three', g(3)), CAR_3: ent(3, 'Maier GP', 'M11', 'Dan Four', g(4)),
    CAR_4: ent(4, 'Redwing Racing', 'RW', 'Eve Five', g(5)), CAR_5: ent(5, 'VSDDA', 'V1', 'Fay Six', g(6)),
  }, Points: { Places: [25, 18] } }],
  Events: [
    { ID: 'e1', RaceSetup: { Track: 'silverstone', TrackLayout: '' }, Sessions: { RACE: { Results: { ID: 'x', Track: 'no', Laps: [{ LapTime: 91234, Big: 12345678901234567890 }] } } }, CompletedTime: '2026-12-19T20:55:36Z' },
    { ID: 'e7', RaceSetup: { Track: 'aa_ims', TrackLayout: 'afo_f1' }, CompletedTime: '0001-01-01T00:00:00Z' },
    { ID: 'e8', RaceSetup: { Track: 'abu', TrackLayout: '' }, CompletedTime: '0001-01-01T00:00:00Z' },
  ], DefaultTab: 'x', ...over,
});
const go = (x: any) => JSON.stringify(x, null, 2).replace('12345678901234567000', '12345678901234567890');

// ---------- Fake Emperor site ----------
let site: { text: string; racing: boolean; imports: number; logins: number; spoil?: (c: any) => void; down?: boolean; drivers: number; practice: boolean; track: string; elapsed: number; starts: string[]; stuck?: boolean; joins?: boolean };
const fake = (async (url: string, o: any = {}) => {
  const path = url.replace(U, ''), res = (status: number, body = '', headers: Record<string, string> = {}) => new Response(body || null, { status, headers });
  if (site.down) return res(502);
  if (path === '/healthcheck.json') { const n = site.drivers; if (site.joins) site.drivers = 2; return res(200, JSON.stringify({ EventIsCritical: site.racing, EventIsPractice: site.practice && !site.racing, EventIsChampionship: true, EventInProgress: site.practice || site.racing, NumConnectedDrivers: n })); }
  if (path === '/login') {
    const f = new URLSearchParams(o.body); site.logins++;
    return f.get('Username') === 'bot' && f.get('Password') === 'pw' ? res(302, '', { location: '/', 'set-cookie': 'session=ok; Path=/' }) : res(200, '<form>');
  }
  if (o.headers?.cookie !== 'session=ok') return res(302, '', { location: '/login' });
  if (path === '/api/live-timings/leaderboard.json') return res(200, JSON.stringify({ Track: site.track, TrackConfig: 'afo_f1', ElapsedMilliseconds: site.elapsed }));
  const start = path.match(/\/event\/(\w+)\/practice$/);
  if (start) { site.starts.push(start[1]); if (!site.stuck) { site.elapsed = 0; site.drivers = 0; } return res(302, '', { location: '/' }); }
  if (path === `/championship/${ID}/export`) return res(200, site.text);
  if (path === '/championship/import') {
    const form = await new Response(o.body, { headers: { 'content-type': o.headers['content-type'] } }).formData(), t = await (form.get('ChampionshipFile') as File).text(), c = JSON.parse(t), events = t.slice(t.indexOf('\n  "Events": ['));
    if (c.Version === 0) c.PracticeEntryListType = 1; // what the real server does
    c.Version = 2; c.Updated = new Date(++site.imports).toISOString(); c.Stats = { NumEntrants: Object.keys(c.Classes[0].Entrants).length };
    c.Classes[0].Entrants = Object.fromEntries(Object.entries(c.Classes[0].Entrants).sort());
    site.spoil?.(c);
    const out = go(c);
    site.text = site.spoil ? out : out.slice(0, out.indexOf('\n  "Events": [')) + events;
    return res(302, '', { location: `/championship/${c.ID}` });
  }
  return res(404);
}) as unknown as typeof fetch;
const servers = { L1: { url: 'https://one.example', championship: null, test: true }, L2: { url: U, championship: ID, test: true } };
const names = () => Object.fromEntries(seatsOf(split(site.text).classes).map((s) => [s.skin, s.name]));

// ---------- Fake bot surroundings ----------
let store: Map<string, string>, doc: LineupsDoc, posts: any[], edits: any[], work: Promise<unknown>[], told: string[], contracts: Contract[], roster: any[];
const con = (n: number, driver: string, team: string, role: Role = 'main'): Contract => ({ id: String(n), driver, team, league: 'L2', role, signed: '2026-10-01', until: 5, clause: null, status: 'active', discordId: `d${n}` });
const deps = (now = '2027-01-08T18:10:00Z', client = emperor(fake, servers, 'bot', 'pw', 0)): Deps => ({
  kv: { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v), delete: async (k) => void store.delete(k), list: async (p) => [...store.keys()].filter((k) => k.startsWith(p)) },
  github: { read: async () => ({ doc: { season: 5, updated: '', aliases: {}, contracts } as ContractsDoc, sha: 'c' }), write: async () => {} },
  lineups: { read: async () => ({ doc: structuredClone(doc), sha: '1' }), write: async (x) => { doc = structuredClone(x); } },
  garage: { read: async () => ({ doc: { files: '', pack: '', cars: [{ id: 'm', league: 'L2', team: 'Maier GP', number: '11', kind: 'season', folder: 'M11', car: 'rss', version: '', size: 1, updated: '', driver: 'Gus Seven' }], rounds: {} } as any, sha: 'g' }), write: async () => {} },
  roster: async () => roster, entries: async () => null, starts: async () => [], server: client,
  editOriginal: async (_t, b) => void edits.push(b), defer: (p) => void work.push(p), now: () => new Date(now),
  config: { managerRoleIds: ['mgr'], boardRoleIds: ['board'], adminRoleIds: ['adm'], siteUrl: 'x' },
  discord: { followup: async (t: string, b: any) => void told.push(`${t}: ${b.content}`), dm: async (u: string, b: any) => void told.push(`${u}: ${b.content}`), roles: async () => [], post: async (c: string, b: any) => void posts.push({ c, ...b }), open: async () => ({ channel: 't', message: 't' }), edit: async () => {}, send: async () => {} } as any,
});
const who = (...roles: string[]) => ({ user: { id: 'x', username: 'mano' }, roles });
const cmd = async (o: any = {}, by = who('adm'), d = deps()) => { const r: any = await handle({ type: 2, token: 't', member: by, data: { name: 'server', options: Object.entries({ league: 'L2', ...o }).map(([name, value]) => ({ name, type: 3, value: value as any })) } } as Interaction, d); await Promise.all(work); return r.type === 4 ? r.data.content : edits.at(-1).content; };
const press = async (custom_id: string, by = who('adm'), d = deps()) => { const r: any = await handle({ type: 3, token: 't', member: by, data: { custom_id } } as Interaction, d); await Promise.all(work); return r.type === 6 || r.type === 5 ? edits.at(-1) : r.data; };
const enter = (team: string, ...ns: number[]) => { const l = ((doc.rounds[7] ??= {}).L2 ??= { teams: {} }); l.teams[team] = { drivers: ns.map((n) => { const c = contracts.find((x) => x.id === String(n) && x.team === team)!; return { name: c.driver, discordId: c.discordId }; }), by: 'm', at: '' }; };
const sendId = () => posts.at(-1).components[0].components[0].custom_id as string;

beforeEach(() => {
  site = { text: go(champ()), racing: false, imports: 0, logins: 0, drivers: 0, practice: true, track: 'aa_ims', elapsed: 5_000_000, starts: [] };
  contracts = [con(1, 'Ann One', 'Northstar Racing'), con(2, 'Bob Two', 'Northstar Racing'), con(8, 'Hal Eight', 'Northstar Racing', 'reserve'), con(9, 'Ivy Nine', 'Northstar Racing', 'reserve'),
    con(3, 'Cat Three', 'Maier GP'), con(4, 'Dan Four', 'Maier GP', 'reserve'), con(7, 'Gus Seven', 'Maier GP'), con(5, 'Eve Five', 'Redwing Racing'), con(6, 'Fay Six', 'VSDDA'), con(10, 'Jo Ten', 'Redwing Racing')];
  roster = [];
  store = new Map(contracts.filter((c) => c.id !== '9').map((c) => [`steam:${c.discordId}`, g(Number(c.id))]));
  doc = { season: 5, rounds: {}, bans: [] }; posts = []; edits = []; work = []; told = []; store.set('srvl:L2', '7');
  store.set('managers', JSON.stringify(Object.fromEntries(rules.teams.map((t) => [t.name, ['x', 'boss', 'boss2']]))));
});

describe('sending a lineup', () => {
  it('puts a reserve in the absent driver\'s car, keeps skins, results and settings, and can undo it', async () => {
    enter('Northstar Racing', 8, 2);
    const before = site.text;
    expect(await cmd()).toMatch(/1 change for the League 2 server \(BOT TEST copy\)/);
    expect(site.imports).toBe(0);
    expect(posts[0].c).toBe('admins');
    expect(posts[0].embeds[0].description).toBe('**Northstar Racing** `NR_81`: Ann One ➜ **Hal Eight**');
    expect(posts[0].embeds[0].fields.at(-1).value).toContain('Maier GP');
    expect(JSON.stringify(posts)).not.toMatch(/7656119/); // no Steam IDs in Discord
    const done = await press(sendId());
    expect(done.embeds[0].title).toMatch(/✅.*sent by mano/);
    expect(names()).toMatchObject({ NR_81: 'Hal Eight', NR_26: 'Bob Two', M10: 'Cat Three', '08_carbon': 'Marshal' });
    const a = JSON.parse(before), b = JSON.parse(site.text);
    expect(b.PracticeEntryListType).toBe(2);
    expect(site.text.slice(site.text.indexOf('\n  "Events": ['))).toBe(before.slice(before.indexOf('\n  "Events": [')));
    expect({ ...b.Classes[0].Entrants.CAR_0, Name: '', GUID: '' }).toEqual({ ...a.Classes[0].Entrants.CAR_0, Name: '', GUID: '' });
    expect(b.Classes[0].Entrants.CAR_0.GUID).toBe(g(8));
    const back = await press(done.components[0].components[0].custom_id);
    expect(back.embeds[0].title).toMatch(/undone by mano/);
    expect(names().NR_81).toBe('Ann One');
  });
  it('gives a regular their car back, even when the reserve stays on', async () => {
    enter('Northstar Racing', 8, 2); await cmd(); await press(sendId());
    enter('Northstar Racing', 8, 1); await cmd(); await press(sendId());
    expect(names()).toMatchObject({ NR_81: 'Ann One', NR_26: 'Hal Eight' });
    enter('Northstar Racing', 2, 1); await cmd(); await press(sendId());
    expect(names()).toMatchObject({ NR_81: 'Ann One', NR_26: 'Bob Two' });
  });
  it('puts a driver in the car whose skin has their name', async () => {
    enter('Maier GP', 7, 4); await cmd(); await press(sendId());
    expect(names()).toMatchObject({ M11: 'Gus Seven', M10: 'Dan Four' });
  });
  it('empties cars of a team sitting out or entering one driver, and leaves teams with no lineup alone', async () => {
    enter('Maier GP'); enter('Northstar Racing', 2); await cmd(); await press(sendId());
    expect(names()).toMatchObject({ M10: '', M11: '', NR_81: '', NR_26: 'Bob Two', V1: 'Fay Six' });
  });
  it('leaves out a second driver when the team has one car, and says so', async () => {
    enter('Redwing Racing', 5, 10);
    expect(await cmd()).toMatch(/already matches[\s\S]*only one car on the server, so Jo Ten was left out/);
    expect(posts[0].embeds[0].description).toMatch(/Jo Ten/);
  });
  it('holds back a team with a missing Steam ID or a banned driver, and still sends the rest', async () => {
    enter('Northstar Racing', 9, 2); enter('Maier GP', 3, 7);
    doc.bans.push({ name: 'Cat Three', discordId: 'd3', league: 'L2', round: 7, kind: 'race', by: 'x' });
    enter('VSDDA');
    await cmd();
    const fix = posts[0].embeds[0].fields[0].value;
    expect(fix).toMatch(/Ivy Nine has no valid Steam ID/); expect(fix).toMatch(/Cat Three has a race ban/);
    await press(sendId());
    expect(names()).toMatchObject({ NR_81: 'Ann One', NR_26: 'Bob Two', M10: '', M11: 'Dan Four', V1: '' }); // Cat is banned, so out of M10
  });
  it('uses the Steam ID already on the server for a driver who never signed up', async () => {
    store.delete('steam:d1'); enter('Northstar Racing', 1, 8); await cmd(); await press(sendId());
    expect(names()).toMatchObject({ NR_81: 'Ann One', NR_26: 'Hal Eight' });
  });
  it('takes a driver who changed teams out of the old car, and never touches race control', async () => {
    contracts = contracts.filter((c) => c.id !== '6').concat(con(6, 'Fay Six', 'Northstar Racing'));
    enter('Northstar Racing', 1, 6); await cmd();
    expect(JSON.stringify(posts[0])).toMatch(/Fay Six is racing for another team now/);
    await press(sendId());
    expect(names()).toMatchObject({ NR_26: 'Fay Six', V1: '' });
    store.set('steam:d8', g(99)); enter('Northstar Racing', 8, 1);
    expect(await cmd()).toMatch(/Hal Eight is in the Race Control car/);
    expect(names()['08_carbon']).toBe('Marshal');
  });
});

describe('safety', () => {
  it('is for administrators only, for the command and every button', async () => {
    enter('Northstar Racing', 8, 2);
    expect(await cmd({}, who('board'))).toMatch(/Only administrators/);
    await cmd();
    expect((await press(sendId(), who('mgr'))).content).toMatch(/Only administrators/);
    expect(site.imports).toBe(0);
    await press(sendId().replace('srvgo', 'srvno'));
    expect((await press(sendId())).components).toEqual([]);
    expect(site.imports).toBe(0);
  });
  it('sends once if the button is pressed twice', async () => {
    enter('Northstar Racing', 8, 2); await cmd(); await press(sendId()); await press(sendId());
    expect(site.imports).toBe(1);
  });
  it('shows the new version instead of sending when a lineup or the server changed after the card', async () => {
    enter('Northstar Racing', 8, 2); await cmd();
    enter('Northstar Racing', 1, 8);
    const r = await press(sendId());
    expect(r.content).toMatch(/Something changed/); expect(site.imports).toBe(0);
    expect(r.embeds[0].description).toContain('`NR_26`: Bob Two ➜ **Hal Eight**');
    await press(r.components[0].components[0].custom_id);
    expect(names().NR_26).toBe('Hal Eight');
  });
  it('never sends while a race is running, and can try again after', async () => {
    enter('Northstar Racing', 8, 2); await cmd(); site.racing = true;
    const r = await press(sendId());
    expect(r.embeds[0].description).toMatch(/race session is running/); expect(site.imports).toBe(0);
    site.racing = false; await press(r.components[0].components[0].custom_id);
    expect(names().NR_81).toBe('Hal Eight');
  });
  it('spots a changed result or setting and restores the backup', async () => {
    enter('Northstar Racing', 8, 2); await cmd();
    site.spoil = (c) => { c.Events[0].Sessions = {}; c.PracticeEntryListType = 0; };
    const r = await press(sendId());
    expect(r.embeds[0].description).toMatch(/results are different, and a championship setting is different/);
    site.spoil = undefined;
    const b = await press(r.components[0].components[0].custom_id);
    expect(b.embeds[0].title).toMatch(/backup restored/);
    expect(names().NR_81).toBe('Ann One'); expect(site.text).toContain('12345678901234567890');
  });
  it('refuses any championship but its own, and in test mode any not called BOT TEST', async () => {
    const t = { url: U, championship: ID, test: true };
    expect(() => guard(go(champ({ ID: 'other' })), t)).toThrow(/allowed to change/);
    expect(() => guard(go(champ({ Name: 'AFO League 2 - Season 1' })), t)).toThrow(/test mode/);
    expect(() => guard(go(champ({ Name: 'AFO League 2 - Season 1' })), { ...t, test: false })).not.toThrow();
    await expect(emperor(fake, servers, 'bot', 'pw', 0).write('L2', go(champ({ ID: 'other' })))).rejects.toThrow(/allowed to change/);
    await expect(emperor(fake, servers, 'bot', 'pw', 0).write('L1', go(champ()))).rejects.toThrow(/isn't switched on/);
    expect(site.imports).toBe(0);
  });
  it('points each league at its own championship, and test mode only at the copies', () => {
    const real = { L1: '5200d758-d72b-40b3-8d5c-7a5d88832567', L2: 'c2d88033-155d-4740-8094-6fa5feca4ba7' }, copies = { L1: 'd9443a7c-902e-4fe5-aee8-80b6ca4420c8', L2: 'a439984d-d82d-4e4a-a880-979e987c4b7a' };
    for (const l of ['L1', 'L2'] as const) expect(sync.servers[l].championship).toBe((sync.servers[l].test ? copies : real)[l]);
    for (const t of Object.values(sync.teams)) expect(rules.teams.map((x) => x.name)).toContain(t);
  });
  it('sends nothing by itself until there is a list of team managers', async () => {
    store.delete('managers'); store.set('srvq:L2:7:Northstar Racing', '{}'); enter('Northstar Racing', 8, 2);
    await serverTick(deps(), ['L2']); await Promise.all(work);
    expect(site.imports + site.logins).toBe(0); expect(store.has('srvq:L2:7:Northstar Racing')).toBe(true);
    expect(await serverStatus(deps())).toMatch(/^Team managers: no list yet/);
  });
  it('gives the upload much longer than a page, since the file holds a season of results', async () => {
    const waits: Record<string, number> = {}, real = AbortSignal.timeout; let last = 0;
    AbortSignal.timeout = ((ms: number) => { last = ms; return real.call(AbortSignal, ms); }) as typeof AbortSignal.timeout;
    try {
      const spy = (async (u: string, o: any) => { waits[u.replace(U, '')] = last; return fake(u, o); }) as unknown as typeof fetch;
      await emperor(spy, servers, 'bot', 'pw', 0).write('L2', go(champ()));
    } finally { AbortSignal.timeout = real; }
    expect(waits['/login']).toBeLessThanOrEqual(15_000); expect(waits['/championship/import']).toBeGreaterThanOrEqual(60_000);
  });
  it('explains login, permission and outage problems in plain words', async () => {
    enter('Northstar Racing', 8, 2);
    expect(await cmd({}, who('adm'), deps(undefined, emperor(fake, servers, 'bot', 'no')))).toMatch(/didn't accept the bot's username or password/);
    expect(await cmd({}, who('adm'), deps(undefined, emperor(fake, servers)))).toMatch(/isn't switched on yet/);
    expect(await serverStatus(deps())).toBe('League 1 server: not switched on (needs SERVER_USERNAME and SERVER_PASSWORD).\nLeague 2 server (BOT TEST copy): logged in, 7 cars, practice is on, 0 drivers on.');
    site.down = true; expect(await cmd()).toMatch(/Nothing was changed: The race server answered 502/);
    site.down = false; site.text = '<html>'; expect(await cmd()).toMatch(/may not have permission/);
    expect(await cmd({ league: 'L1' })).toMatch(/League 1's server isn't switched on/);
  });
  it('refuses a file it does not recognise', () => { expect(() => split('{"ID":"x"}')).toThrow(/isn't in the format/); });
  it('keeps the numbers JavaScript would round', () => { const t = go(champ()); expect(apply(t, [])).toContain('12345678901234567890'); expect(verify(apply(t, []), t)).toEqual([]); });
});

describe('at the lineup lock', () => {
  it('has a last look at each league that is switched on, and stays quiet when all is well', async () => {
    store.set('rw:7', JSON.stringify({ round: 7, format: 'feature', laps: { L1: 1, L2: 1 }, start: { L1: '2027-01-09T18:00:00Z', L2: '2027-01-09T19:30:00Z' }, weather: '', timing: {}, done: { remind: 'x', lock: 'x', skins: 'x' } }));
    enter('Northstar Racing', 8, 2);
    expect(jobs(deps(), JSON.parse(store.get('rw:7')!)).filter((j) => j.key.startsWith('server')).map((j) => j.key)).toEqual(['server:L2']);
    await tick(deps('2027-01-08T18:03:00Z')); await serverTick(deps()); expect(site.imports).toBe(0);
    await tick(deps()); await serverTick(deps()); expect(names().NR_81).toBe('Hal Eight');
    await tick(deps('2027-01-08T18:15:00Z')); await serverTick(deps()); expect(site.imports).toBe(1);
  });
});

describe('lineups going in by themselves', () => {
  const real = { ...servers, L2: { ...servers.L2, test: false } };
  const at = (now = '2027-01-05T12:00:00Z') => deps(now, emperor(fake, real, 'bot', 'pw', 0));
  const lineup = async (team: string, ns: number[], d = at(), o: any = {}, by = 'boss') => {
    const options = Object.entries({ team, ...Object.fromEntries(ns.map((n, k) => [`driver${k + 1}`, contracts.find((c) => c.id === String(n) && c.team === team)?.id ?? 'x'])), ...o }).map(([name, value]) => ({ name, type: 3, value: value as any }));
    await handle({ type: 2, token: `tok-${team}`, member: { user: { id: by, username: by }, roles: ['mgr'] }, data: { name: 'lineup', options } } as Interaction, d); await Promise.all(work); return edits.at(-1).content as string;
  };

  it('takes a lineup from /lineup to the server and restarts an empty practice, with no administrator', async () => {
    expect(await lineup('Northstar Racing', [8, 2])).toMatch(/✅[\s\S]*on the race server within about five minutes/);
    expect(site.imports).toBe(0);
    await serverTick(at('2027-01-05T12:04:00Z'));
    expect(names()).toMatchObject({ NR_81: 'Hal Eight', NR_26: 'Bob Two', M10: 'Cat Three' });
    expect(site.starts).toEqual(['e7']);
    expect(told).toEqual([expect.stringMatching(/^tok-Northstar Racing: ✅.*is on the League 2 server: Hal Eight and Bob Two\.\n.*restarted and the new drivers can join now/)]);
    expect(posts).toHaveLength(1); expect(posts[0].c).toBe('admins'); expect(posts[0].embeds[0].title).toMatch(/updated/);
    expect(posts[0].components[0].components.map((b: any) => b.label)).toEqual(['Undo']);
    await serverTick(at('2027-01-05T12:09:00Z')); expect(site.imports).toBe(1); expect(site.starts).toHaveLength(1); expect(posts).toHaveLength(1);
  });
  it("waits for drivers on the server, offers administrators the button, and tells the manager when it's done", async () => {
    site.drivers = 3; await lineup('Northstar Racing', [8, 2]); await serverTick(at());
    expect(names().NR_81).toBe('Hal Eight'); expect(site.starts).toEqual([]);
    expect(told[0]).toMatch(/3 drivers on now/); expect(posts[0].components[0].components.map((b: any) => b.label)).toEqual(['Restart practice now', 'Undo']);
    site.drivers = 0; await serverTick(at()); await serverTick(at());
    expect(site.starts).toEqual(['e7']); expect(told.at(-1)).toBe('boss: League 2 practice has restarted, so Hal Eight and Bob Two can join now.');
  });
  it('puts changes made together in one update, and only the newest from each team', async () => {
    await lineup('Northstar Racing', [8, 2]); await lineup('Northstar Racing', [1, 8]); await lineup('Maier GP', [7, 4], at(), {}, 'boss2'); await serverTick(at());
    expect(site.imports).toBe(1); expect(site.starts).toHaveLength(1); expect(told).toHaveLength(2);
    expect(names()).toMatchObject({ NR_81: 'Ann One', NR_26: 'Hal Eight', M11: 'Gus Seven', M10: 'Dan Four' });
  });
  it('stops what breaks a rule, says why once in #admins, and still sends everyone else', async () => {
    doc.bans.push({ name: 'Ann One', discordId: 'd1', league: 'L2', round: 7, kind: 'race', by: 'x' });
    expect(await lineup('Northstar Racing', [1, 2])).toMatch(/can't go in[\s\S]*race ban/);
    expect(await lineup('Northstar Racing', [3])).toMatch(/Nobody called/);
    await serverTick(at()); expect(site.imports).toBe(0); expect(store.size && [...store.keys()].some((k) => k.startsWith('srvq'))).toBe(false);
    await lineup('Northstar Racing', [9, 2]); await lineup('Maier GP', [7, 3], at(), {}, 'boss2'); await serverTick(at());
    expect(names()).toMatchObject({ NR_81: '', NR_26: 'Bob Two', M11: 'Gus Seven' });
    expect(told.find((t) => t.startsWith('tok-Northstar'))).toMatch(/isn't on the race server yet:\n• .*Ivy Nine has no valid Steam ID/);
    const stops = () => posts.filter((p) => /stopped/.test(p.embeds?.[0]?.title)).length;
    expect(stops()).toBe(1); await lineup('Maier GP', [7, 4], at(), {}, 'boss2'); await serverTick(at()); expect(stops()).toBe(1);
  });
  it("keeps a later round's lineup until that round is next", async () => {
    contracts.forEach((c) => { c.until = 5; });
    expect(await lineup('Northstar Racing', [8, 2], at(), { round: 8 })).toMatch(/once Round 7 has been run/);
    await serverTick(at()); await serverTick(at('2027-01-09T23:00:00Z')); expect(site.imports).toBe(0);
    await serverTick(at('2027-01-10T00:05:00Z')); expect(names().NR_81).toBe('Hal Eight');
  });
  it('needs approval after the lock, then goes in by itself', async () => {
    const d = at('2027-01-08T19:00:00Z'), sent: any[] = [];
    (d.discord as any).send = async (_c: string, b: any) => void sent.push(b);
    expect(await lineup('Northstar Racing', [8, 2], d)).toMatch(/needs the Race Director's approval/);
    await serverTick(d); expect(site.imports).toBe(0);
    await press(sent[0].components[0].components[0].custom_id, who('board'), d); await serverTick(d);
    expect(names().NR_81).toBe('Hal Eight'); expect(told[0]).toMatch(/^x: ✅|^boss: ✅/);
  });
  it('stays well inside the 50 requests one run may make, and each timer only sees to its own league', async () => {
    let n = 0; const counting = ((u: string, o: any) => { n++; return (fake as any)(u, o); }) as typeof fetch;
    const d = deps('2027-01-05T12:00:00Z', emperor(counting, real, 'bot', 'pw', 0));
    await lineup('Northstar Racing', [8, 2]); await serverTick(d, ['L1']); expect(n).toBe(0); expect(site.imports).toBe(0);
    await serverTick(d, ['L2']); expect(site.starts).toHaveLength(1); expect(n).toBeLessThan(20); // plus about 8 to GitHub and Google, 2 to Discord, and 1 per manager
  });
  it('does nothing and promises nothing until the login is added, then catches up', async () => {
    store.delete('srvl:L2'); const off = deps('2027-01-05T12:00:00Z', emperor(fake, real));
    expect(await lineup('Northstar Racing', [8, 2], off)).not.toMatch(/race server/); await serverTick(off); await serverTick(off);
    expect([posts.length, told.length, site.logins]).toEqual([0, 0, 0]);
    await serverTick(at()); expect(names().NR_81).toBe('Hal Eight');
  });
  it('takes a banned driver out of his car, even when his team has sent no lineup, and only for a race or season ban', async () => {
    const ban = async (kind: string, o: any = {}) => { const options = Object.entries({ driver: 'd6', league: 'L2', kind, ...o }).map(([name, value]) => ({ name, type: 3, value: value as any })); await handle({ type: 2, token: 't', member: who('board'), data: { name: 'ban', options } } as Interaction, at()); await Promise.all(work); return edits.at(-1).content; };
    await ban('quali'); await serverTick(at()); expect(names().V1).toBe('Fay Six');
    expect(await ban('season', { league: 'L1' })).toMatch(/season ban in both leagues, from Round 7/); await serverTick(at());
    expect(names()).toMatchObject({ V1: '', M10: 'Cat Three' }); expect(posts.at(-1).embeds[0].description).toMatch(/Fay Six is banned for the season, so VSDDA's car is left empty/);
    expect(await lineup('VSDDA', [6])).toMatch(/banned for the rest of the season/);
    expect(await lineup('VSDDA', [6], at(), { round: 9 })).toMatch(/banned for the rest of the season/);
    await ban('remove'); expect(doc.bans.filter((b) => b.kind === 'season')).toEqual([]);
    expect(await lineup('VSDDA', [6])).toMatch(/✅/); await serverTick(at()); expect(names().V1).toBe('Fay Six');
  });
  it('takes a driver on Sparks Law leave out of the car he was in', async () => {
    contracts.find((c) => c.id === '6')!.gardeningLeave = [7]; await lineup('Maier GP', [7, 4]); await serverTick(at());
    expect(names()).toMatchObject({ V1: '', M11: 'Gus Seven' });
  });
  it('waits for a race to finish', async () => {
    await lineup('Northstar Racing', [8, 2]); site.racing = true; await serverTick(at()); expect(site.imports).toBe(0);
    site.racing = false; await serverTick(at()); expect(site.imports).toBe(1);
  });
  it("doesn't put an undone lineup back when another team changes theirs, but takes a new one", async () => {
    await lineup('Northstar Racing', [8, 2]); await serverTick(at());
    await press(posts[0].components[0].components.at(-1).custom_id, who('adm'), at()); expect(names().NR_81).toBe('Ann One');
    await lineup('Maier GP', [7, 4], at('2027-01-05T13:00:00Z'), {}, 'boss2'); await serverTick(at('2027-01-05T13:01:00Z')); expect(names()).toMatchObject({ NR_81: 'Ann One', M11: 'Gus Seven' });
    await lineup('Northstar Racing', [8, 2], at('2027-01-05T14:00:00Z')); await serverTick(at('2027-01-05T14:01:00Z')); expect(names().NR_81).toBe('Hal Eight');
  });
  it('pauses that league if the server saved something else, until an administrator runs /server', async () => {
    await lineup('Northstar Racing', [8, 2]); site.spoil = (c) => { c.PracticeEntryListType = 0; }; await serverTick(at()); site.spoil = undefined;
    expect(posts[0].embeds[0].description).toMatch(/setting is different[\s\S]*paused/); expect(site.starts).toEqual([]);
    await lineup('Maier GP', [7, 4], at(), {}, 'boss2'); await serverTick(at()); expect(site.imports).toBe(1); expect(told.at(-1)).toMatch(/paused/);
    await cmd({}, who('adm'), at()); await press(sendId(), who('adm'), at()); expect(names().M11).toBe('Gus Seven');
    await lineup('Northstar Racing', [1, 2], at('2027-01-05T15:00:00Z')); await serverTick(at('2027-01-05T15:01:00Z')); expect(names().NR_81).toBe('Ann One');
  });
  it("tries three times, then tells the admins and the manager", async () => {
    await lineup('Northstar Racing', [8, 2]); site.down = true;
    await serverTick(at()); await serverTick(at()); expect(posts).toHaveLength(0);
    await serverTick(at()); expect(posts[0].content).toMatch(/couldn't update.*after three tries/); expect(told[0]).toMatch(/lineup is saved, but/);
    site.down = false; await serverTick(at()); expect(site.imports).toBe(0);
  });
});

describe('seat rules', () => {
  const seat = (id: string, team: string, name: string, n: number): Seat => ({ id, team, name, guid: name ? g(n) : '', skin: id, pit: n });
  const go2 = (seats: Seat[], l: TeamLineup, league: League = 'L1') => plan({ seats, league, teams: [l.team], lineups: [l], names: sync.teams, aliases: {}, owner: () => undefined, last: {} });
  it('has a car on the server for every League 1 team, under the names used there', () => {
    const onServer = ['Inforward Racing', 'Vega Sport GP', 'Banked GP', 'KV Group', 'Triple 8', 'FOX eSports', 'Camber Powerhouse', 'Kuiper Darkstar Racing', 'SKYCLAN', 'Maryland Simsport', 'Aeron CF', 'Manthex eSports'];
    const seats = onServer.flatMap((t, i) => [seat(`${i}a`, t, 'X', i), seat(`${i}b`, t, 'Y', i + 50)]), teams = rules.teams.filter((t) => t.league === 'L1').map((t) => t.name);
    const lineups = teams.map((team, i) => ({ team, drivers: [{ name: `New ${i}`, guid: g(200 + i), main: true }] }));
    const r = plan({ seats, league: 'L1', teams, lineups, names: sync.teams, aliases: {}, owner: () => undefined, last: {} });
    expect(r.fix).toEqual([]); expect(r.changes).toHaveLength(24);
  });
  it("knows the server's own team names", () => {
    const r = go2([seat('a', 'Triple 8', 'X', 1), seat('b', 'Triple 8', 'Y', 2)], { team: '888 Vauxhall', drivers: [{ name: 'New', guid: g(5), main: false }, { name: 'Newer', guid: g(6), main: false }] });
    expect(r.changes.map((c) => [c.seat, c.to.name])).toEqual([['a', 'New'], ['b', 'Newer']]);
  });
});

describe('restarting practice', () => {
  const real = { ...servers, L2: { ...servers.L2, test: false } };
  const d = () => deps(undefined, emperor(fake, real, 'bot', 'pw', 0));
  const send = async (...ns: number[]) => { enter('Northstar Racing', ...ns); await cmd({}, who('adm'), d()); return press(sendId(), who('adm'), d()); };
  const labels = (r: any) => r.components[0]?.components.map((b: any) => b.label) ?? [];

  it('waits while anyone is on, then restarts once for several changes', async () => {
    site.drivers = 3;
    const r = await send(8, 2);
    expect(r.embeds[0].description).toMatch(/3 drivers on now\. It restarts with the new list once the server is empty/);
    expect(labels(r)).toEqual(['Restart practice now', 'Undo']);
    for (let k = 0; k < 5; k++) await serverTick(d());
    await send(1, 8);
    expect(site.starts).toEqual([]);
    site.drivers = 0; await serverTick(d()); expect(site.starts).toEqual([]);   // first empty check
    site.drivers = 1; await serverTick(d()); site.drivers = 0; await serverTick(d()); expect(site.starts).toEqual([]); // someone came back: count again
    await serverTick(d()); expect(site.starts).toEqual(['e7']);
    expect(posts.at(-1).content).toMatch(/League 2 practice restarted.*Nobody was on/);
    await serverTick(d()); await serverTick(d()); expect(site.starts).toHaveLength(1);
  });
  it('counts sending to an empty server as the first check, and undo queues one too', async () => {
    const r = await send(8, 2); expect(r.embeds[0].description).toMatch(/nobody is on, so it restarts/);
    await serverTick(d()); expect(site.starts).toHaveLength(1);
    await press(r.components[0].components[1].custom_id, who('adm'), d()); await serverTick(d()); expect(site.starts).toHaveLength(2);
  });
  it('restarts from the button at once when empty, and asks first when it would disconnect people', async () => {
    const r = await send(8, 2), now = r.components[0].components[0].custom_id;
    expect((await press(now, who('mgr'), d())).content).toMatch(/Only administrators/);
    site.drivers = 2;
    const ask = await press(now, who('adm'), d());
    expect(ask.content).toMatch(/2 drivers on the League 2 server.*disconnects them/); expect(site.starts).toEqual([]);
    expect((await press(ask.components[0].components[0].custom_id, who('adm'), d())).content).toMatch(/has restarted/);
    expect(site.starts).toEqual(['e7']);
    await serverTick(d()); await serverTick(d()); expect(site.starts).toHaveLength(1); // nothing left waiting
    expect((await press(now, who('adm'), d())).content).toMatch(/has restarted/);
  });
  it('never restarts during a race, for another track, when nothing is running, or if someone joins at the last second', async () => {
    await send(8, 2); site.racing = true; await serverTick(d()); site.racing = false; await serverTick(d()); expect(site.starts).toEqual([]);
    await send(1, 2); site.track = 'monza'; await serverTick(d()); expect(posts.at(-1).content).toMatch(/isn't for the next round/); site.track = 'aa_ims';
    await send(8, 2); site.practice = false; await serverTick(d()); site.practice = true; await serverTick(d());
    await send(1, 2); site.joins = true; await serverTick(d()); site.joins = false;
    expect(site.starts).toEqual([]);
    site.drivers = 0; await serverTick(d()); await serverTick(d()); expect(site.starts).toEqual(['e7']);
  });
  it("tells the admins after three tries if it can't", async () => {
    await send(8, 2); site.stuck = true; const n = posts.length;
    await serverTick(d()); await serverTick(d()); expect(posts).toHaveLength(n);
    await serverTick(d()); expect(posts.at(-1).content).toMatch(/couldn't restart League 2 practice.*Start Practice Event/);
    await serverTick(d()); expect(posts).toHaveLength(n + 1);
  });
  it('leaves practice alone for the test copy', async () => {
    enter('Northstar Racing', 8, 2); await cmd(); const r = await press(sendId());
    expect(r.embeds[0].description).toMatch(/left alone, because this is the test copy/); await serverTick(deps()); await serverTick(deps()); expect(site.starts).toEqual([]);
  });
  it('finds the next round without being fooled by the results', () => {
    expect(nextRound(go(champ()))).toEqual({ id: 'e7', track: 'aa_ims', layout: 'afo_f1' });
    expect(nextRound(go(champ({ Events: [] })).replace('"Events": []', '"Events": [\n  ]'))).toBeNull();
  });
});
