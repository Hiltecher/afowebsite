// Sending lineups to the race servers, against a fake Emperor site that behaves as the real one did in testing (v2.5.0).
import { describe, it, expect, beforeEach } from 'vitest';
import { handle, type Deps, type ContractsDoc, type Interaction } from '../contracts-bot/src/bot';
import { emperor } from '../contracts-bot/src/emperor';
import { serverStatus } from '../contracts-bot/src/server';
import { jobs, tick } from '../contracts-bot/src/raceweek';
import { apply, guard, plan, seatsOf, split, verify, type Seat, type TeamLineup } from '../src/lib/server-list';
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
  Events: [{ ID: 'e1', Sessions: { RACE: { Results: { Laps: [{ LapTime: 91234, Big: 12345678901234567890 }] } } } }], DefaultTab: 'x', ...over,
});
const go = (x: any) => JSON.stringify(x, null, 2).replace('12345678901234567000', '12345678901234567890');

// ---------- Fake Emperor site ----------
let site: { text: string; racing: boolean; imports: number; logins: number; spoil?: (c: any) => void; down?: boolean };
const fake = (async (url: string, o: any = {}) => {
  const path = url.replace(U, ''), res = (status: number, body = '', headers: Record<string, string> = {}) => new Response(body || null, { status, headers });
  if (site.down) return res(502);
  if (path === '/healthcheck.json') return res(200, JSON.stringify({ EventIsCritical: site.racing }));
  if (path === '/login') {
    const f = new URLSearchParams(o.body); site.logins++;
    return f.get('Username') === 'bot' && f.get('Password') === 'pw' ? res(302, '', { location: '/', 'set-cookie': 'session=ok; Path=/' }) : res(200, '<form>');
  }
  if (o.headers?.cookie !== 'session=ok') return res(302, '', { location: '/login' });
  if (path === `/championship/${ID}/export`) return res(200, site.text);
  if (path === '/championship/import') {
    const t = await (o.body.get('ChampionshipFile') as File).text(), c = JSON.parse(t), events = t.slice(t.indexOf('\n  "Events": ['));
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
let store: Map<string, string>, doc: LineupsDoc, posts: any[], edits: any[], work: Promise<unknown>[], contracts: Contract[], roster: any[];
const con = (n: number, driver: string, team: string, role: Role = 'main'): Contract => ({ id: String(n), driver, team, league: 'L2', role, signed: '2026-10-01', until: 5, clause: null, status: 'active', discordId: `d${n}` });
const deps = (now = '2027-01-08T18:10:00Z', client = emperor(fake, servers, 'bot', 'pw')): Deps => ({
  kv: { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v), delete: async (k) => void store.delete(k) },
  github: { read: async () => ({ doc: { season: 5, updated: '', aliases: {}, contracts } as ContractsDoc, sha: 'c' }), write: async () => {} },
  lineups: { read: async () => ({ doc: structuredClone(doc), sha: '1' }), write: async (x) => { doc = structuredClone(x); } },
  garage: { read: async () => ({ doc: { files: '', pack: '', cars: [{ id: 'm', league: 'L2', team: 'Maier GP', number: '11', kind: 'season', folder: 'M11', car: 'rss', version: '', size: 1, updated: '', driver: 'Gus Seven' }], rounds: {} } as any, sha: 'g' }), write: async () => {} },
  roster: async () => roster, entries: async () => null, starts: async () => [], server: client,
  editOriginal: async (_t, b) => void edits.push(b), defer: (p) => void work.push(p), now: () => new Date(now),
  config: { managerRoleIds: ['mgr'], boardRoleIds: ['board'], adminRoleIds: ['adm'], siteUrl: 'x' },
  discord: { roles: async () => [], post: async (c: string, b: any) => void posts.push({ c, ...b }), open: async () => ({ channel: 't', message: 't' }), edit: async () => {}, send: async () => {} } as any,
});
const who = (...roles: string[]) => ({ user: { id: 'x', username: 'mano' }, roles });
const cmd = async (o: any = {}, by = who('adm'), d = deps()) => { const r: any = await handle({ type: 2, token: 't', member: by, data: { name: 'server', options: Object.entries({ league: 'L2', ...o }).map(([name, value]) => ({ name, type: 3, value: value as any })) } } as Interaction, d); await Promise.all(work); return r.type === 4 ? r.data.content : edits.at(-1).content; };
const press = async (custom_id: string, by = who('adm'), d = deps()) => { const r: any = await handle({ type: 3, token: 't', member: by, data: { custom_id } } as Interaction, d); await Promise.all(work); return r.type === 6 ? edits.at(-1) : r.data; };
const enter = (team: string, ...ns: number[]) => { const l = ((doc.rounds[7] ??= {}).L2 ??= { teams: {} }); l.teams[team] = { drivers: ns.map((n) => { const c = contracts.find((x) => x.id === String(n) && x.team === team)!; return { name: c.driver, discordId: c.discordId }; }), by: 'm', at: '' }; };
const sendId = () => posts.at(-1).components[0].components[0].custom_id as string;

beforeEach(() => {
  site = { text: go(champ()), racing: false, imports: 0, logins: 0 };
  contracts = [con(1, 'Ann One', 'Northstar Racing'), con(2, 'Bob Two', 'Northstar Racing'), con(8, 'Hal Eight', 'Northstar Racing', 'reserve'), con(9, 'Ivy Nine', 'Northstar Racing', 'reserve'),
    con(3, 'Cat Three', 'Maier GP'), con(4, 'Dan Four', 'Maier GP', 'reserve'), con(7, 'Gus Seven', 'Maier GP'), con(5, 'Eve Five', 'Redwing Racing'), con(6, 'Fay Six', 'VSDDA'), con(10, 'Jo Ten', 'Redwing Racing')];
  roster = [];
  store = new Map(contracts.filter((c) => c.id !== '9').map((c) => [`steam:${c.discordId}`, g(Number(c.id))]));
  doc = { season: 5, rounds: {}, bans: [] }; posts = []; edits = []; work = [];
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
    expect(names()).toMatchObject({ NR_81: 'Ann One', NR_26: 'Bob Two', M10: 'Cat Three', M11: 'Dan Four', V1: '' });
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
    await expect(emperor(fake, servers, 'bot', 'pw').write('L2', go(champ({ ID: 'other' })))).rejects.toThrow(/allowed to change/);
    await expect(emperor(fake, servers, 'bot', 'pw').write('L1', go(champ()))).rejects.toThrow(/isn't switched on/);
    expect(site.imports).toBe(0);
  });
  it('ships locked to the test copy', () => {
    expect(Object.values(sync.servers).every((s) => s.test)).toBe(true);
    // The real championships must never be here while test mode is on.
    for (const s of Object.values(sync.servers)) expect(['5200d758-d72b-40b3-8d5c-7a5d88832567', 'c2d88033-155d-4740-8094-6fa5feca4ba7']).not.toContain(s.championship);
    // The real championships must never be here while test mode is on.
    for (const s of Object.values(sync.servers)) expect(['5200d758-d72b-40b3-8d5c-7a5d88832567', 'c2d88033-155d-4740-8094-6fa5feca4ba7']).not.toContain(s.championship);
    for (const t of Object.values(sync.teams)) expect(rules.teams.map((x) => x.name)).toContain(t);
  });
  it('explains login, permission and outage problems in plain words', async () => {
    enter('Northstar Racing', 8, 2);
    expect(await cmd({}, who('adm'), deps(undefined, emperor(fake, servers, 'bot', 'no')))).toMatch(/didn't accept the bot's username or password/);
    expect(await cmd({}, who('adm'), deps(undefined, emperor(fake, servers)))).toMatch(/isn't set up yet/);
    expect(await serverStatus(deps())).toBe('League 1 server: not switched on.\nLeague 2 server (BOT TEST copy): logged in, 7 cars.');
    site.down = true; expect(await cmd()).toMatch(/Nothing was changed: The race server answered 502/);
    site.down = false; site.text = '<html>'; expect(await cmd()).toMatch(/may not have permission/);
    expect(await cmd({ league: 'L1' })).toMatch(/League 1's server isn't switched on/);
  });
  it('refuses a file it does not recognise', () => { expect(() => split('{"ID":"x"}')).toThrow(/isn't in the format/); });
  it('keeps the numbers JavaScript would round', () => { const t = go(champ()); expect(apply(t, [])).toContain('12345678901234567890'); expect(verify(apply(t, []), t)).toEqual([]); });
});

describe('at the lineup lock', () => {
  it('posts one card in #admins for each league that is switched on', async () => {
    store.set('rw:7', JSON.stringify({ round: 7, format: 'feature', laps: { L1: 1, L2: 1 }, start: { L1: '2027-01-09T18:00:00Z', L2: '2027-01-09T19:30:00Z' }, weather: '', timing: {}, done: { remind: 'x', lock: 'x', skins: 'x' } }));
    enter('Northstar Racing', 8, 2);
    expect(jobs(deps(), JSON.parse(store.get('rw:7')!)).filter((j) => j.key.startsWith('server')).map((j) => j.key)).toEqual(['server:L2']);
    await tick(deps('2027-01-08T18:03:00Z')); expect(posts).toHaveLength(0);
    await tick(deps()); await tick(deps('2027-01-08T18:15:00Z'));
    expect(posts).toHaveLength(1); expect(posts[0].embeds[0].footer.text).toMatch(/lineups have locked/);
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
