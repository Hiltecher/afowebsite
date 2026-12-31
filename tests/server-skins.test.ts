// Skins on the race servers, against a fake Emperor site that behaves as the real one did in testing (v2.5.0).
import { describe, it, expect, beforeEach } from 'vitest';
import { handle, type Deps, type ContractsDoc, type Interaction } from '../contracts-bot/src/bot';
import { emperor } from '../contracts-bot/src/emperor';
import { serverTick } from '../contracts-bot/src/server';
import { applySkins, planSkins, toCome, undoSkins, type SkinInput } from '../src/lib/server-skins';
import { packSkin, readZip } from '../src/scripts/skin-files';
import { verify } from '../src/lib/server-list';
import rules from '../src/data/contract-rules.json';

const ID = 'aaaaaaaa-0000-4000-8000-000000000001', U = 'https://two.example', CAR = 'rss_formula_rss_4_2024';
const flags = { block_keyboard: false, force_headlights: false };
const ent = (n: number, Team: string, Skin: string, Name = '', over: any = {}) => ({ InternalUUID: `u${n}`, PitBox: n, Name, Team, GUID: Name ? `7656119800000${1000 + n}` : '', Model: CAR, Skin, RaceNumber: 0, Ballast: 0, Restrictor: 0, FixedSetup: '', SpectatorMode: 0, CSPCarFlags: flags, VIP: false, ...over });
const cls = () => [ent(0, 'Northstar Racing', 'NR_81', 'Ann One'), ent(1, 'Northstar Racing', 'NR_26', 'Bob Two'), ent(2, 'VSDDA', 'V29_Sepang', 'Cat Three', { Ballast: 5 }), ent(3, 'VSDDA', 'V92_Sepang', 'Dan Four'),
  ent(4, 'K2 Vortex', 'K2', 'Eve Five'), ent(5, 'K2 Vortex', 'K2', 'Fay Six'), ent(6, 'Race Control', '08_carbon', 'Marshal'), ent(7, 'Redline Motorsports', '08_carbon', 'Gus Seven'), ent(8, 'Redline Motorsports', 'R19', 'Hal Eight')];
const map = (xs: any[]) => Object.fromEntries(xs.map((e, i) => [`CAR_${i}`, e]));
const own = (pit = (n: number) => n) => map(cls().map((e, i) => ({ ...e, Name: '', GUID: '', Team: '', Ballast: 0, PitBox: pit(i) })));
/** As the real server has a round nobody has set up: other pits, no car, and cars added later aren't in it. */
const bare = () => map(cls().slice(0, 7).map((e, i) => ({ ...e, Name: '', GUID: '', Team: '', Model: 'any_car_model', Skin: 'random_skin', PitBox: 20 - i, Ballast: 0 })));
const event = (id: string, EntryList: any, done = '0001-01-01T00:00:00Z', Sessions: any = {}) => ({ Scheduled: '0001-01-01T00:00:00Z', ID: id, Name: `Round "${id}" {`, RaceSetup: { Track: 'aa_ims', TrackLayout: 'afo_f1' }, EntryList, PointsMultiplier: 1, Sessions, StartedTime: '0001-01-01T00:00:00Z', CompletedTime: done });
const big = (x: any) => JSON.stringify(x, null, 2).replaceAll('12345678901234567000', '12345678901234567890');
const champ = () => big({ ID, Name: 'BOT TEST', Updated: '2026-12-01T00:00:00Z', Version: 0, PracticeEntryListType: 2, Classes: [{ ID: 'c', Entrants: map(cls()) }], Events: [
  event('e6', own(), '2026-12-19T20:55:36Z', { RACE: { CompletedTime: '0001-01-01T00:00:00Z', Results: { Laps: [{ Big: 12345678901234567890 }], Cars: [{ Skin: 'V29_Sepang' }] } } }),
  event('e7', own((n) => 8 - n)), event('e8', bare()), event('e9', null), event('e10', bare()),
], DefaultTab: 'x' });

const car = (team: string, number: string, folder: string, kind = 'season', over: any = {}) => ({ id: folder.toLowerCase(), league: 'L2', team, number, kind, folder, car: CAR, version: 'v', size: 1, updated: '', ready: true, ...over });
const garage = () => ({ files: '', pack: '', rounds: { 6: { specials: ['v29_sepang', 'v92_sepang'] }, 7: { specials: ['nr_81_xmas'] }, 8: { specials: ['nr_26_gold'] } } as any, cars: [
  car('Northstar Racing', '81', 'NR_81', 'season', { driver: 'Ann One' }), car('Northstar Racing', '26', 'NR_26', 'season', { driver: 'Lennox Gone' }), car('Northstar Racing', '81', 'NR_81_Xmas', 'special'), car('Northstar Racing', '26', 'NR_26_Gold', 'special'),
  car('VSDDA', '29', 'V29'), car('VSDDA', '92', 'V92'), car('VSDDA', '29', 'V29_Sepang', 'special'), car('VSDDA', '92', 'V92_Sepang', 'special'), car('K2 Vortex', '89', 'K2'),
  car('Redline Motorsports', '44', 'R44'), car('Redline Motorsports', '19', 'R19'),
] as any[] });
const input = (over: Partial<SkinInput> = {}): SkinInput => ({ text: champ(), league: 'L2', doc: garage(), rounds: [7, 8, 9, 10], teams: rules.teams.filter((t) => t.league === 'L2').map((t) => t.name), names: {}, aliases: {}, ...over });
/** What each car would wear, the way the server works it out: the round's own entry counts when its car model matches. */
const worn = (text: string, ev: string) => { const c = JSON.parse(text), e = c.Events.find((x: any) => x.ID === ev), list: any[] = Object.values(e.EntryList ?? {});
  return Object.values(c.Classes[0].Entrants).map((s: any) => { const o = list.find((x) => x.InternalUUID === s.InternalUUID && x.Model === s.Model); return { skin: (o ?? s).Skin, pit: (o ?? s).PitBox, ballast: (o ?? s).Ballast }; }); };
const skins = (text: string, ev: string) => worn(text, ev).map((x) => x.skin);
const SEASON = ['NR_81', 'NR_26', 'V29', 'V92', 'K2', 'K2', '08_carbon', 'R44', 'R19'];

describe('which skin goes on which car', () => {
  it('season skins everywhere, a special in its own round only, and the race control car is left alone', () => {
    const x = input(), p = planSkins(x), t = applySkins(x.text, p.changes);
    expect(skins(t, 'e7')).toEqual(['NR_81_Xmas', ...SEASON.slice(1)]); expect(skins(t, 'e8')).toEqual(['NR_81', 'NR_26_Gold', ...SEASON.slice(2)]);
    expect(skins(t, 'e9')).toEqual(SEASON); expect(skins(t, 'e10')).toEqual(SEASON); expect(p.notes).toEqual([]);
    expect(planSkins({ ...x, text: t }).changes).toEqual([]); // and then it's done
  });
  it('changes nothing else: results, settings, drivers and pits stay, and a round nobody set up keeps every car in its own pit', () => {
    const x = input(), t = applySkins(x.text, planSkins(x).changes), a = JSON.parse(x.text), b = JSON.parse(t);
    expect(t.slice(t.indexOf('"ID": "e6"'), t.indexOf('"ID": "e7"'))).toBe(x.text.slice(x.text.indexOf('"ID": "e6"'), x.text.indexOf('"ID": "e7"')));
    expect(t).toContain('12345678901234567890'); const ev = (c: string) => c.slice(c.indexOf('\n  "Events": [')); expect(ev(big(JSON.parse(t)))).toBe(ev(t)); // the rounds are written the way the server writes them
    const bald = (c: any) => { const y = structuredClone(c); delete y.Version; for (const l of [y.Classes[0].Entrants, y.Events[1].EntryList]) for (const e of Object.values<any>(l)) delete e.Skin; for (const k of [2, 4]) y.Events[k].EntryList = 0; return y; };
    expect(bald(b)).toEqual(bald(a)); expect(b.Version).toBe(2);
    for (const e of ['e7', 'e8', 'e10']) { expect(new Set(worn(t, e).map((w) => w.pit)).size).toBe(9); expect(worn(t, e).map((w) => [w.pit, w.ballast])).toEqual(worn(x.text, e).map((w) => [w.pit, w.ballast])); }
  });
  it('can be undone', () => { const x = input(), p = planSkins(x), t = applySkins(applySkins(x.text, p.changes), undoSkins(p.changes)); for (const e of ['e7', 'e8', 'e9', 'e10']) expect(skins(t, e)).toEqual(skins(x.text, e)); });
  it('uses the name in the config file only when nothing else says which car it is', () => {
    const doc = garage(); doc.cars.find((c) => c.folder === 'R19')!.driver = 'Hal Eight';
    const text = champ().replaceAll('"Skin": "R19"', '"Skin": "mystery"');
    expect(skins(applySkins(text, planSkins(input({ text, doc })).changes), 'e9').slice(-2)).toEqual(['R44', 'R19']);
    const p = planSkins(input({ text })); expect(p.notes.join()).toMatch(/Redline Motorsports: I can't tell which car `08_carbon` \(Gus Seven\)/); expect(p.changes.some((c) => c.team === 'Redline Motorsports')).toBe(false);
  });
  it('holds specials back when the rounds do not match the calendar, and never uses a skin that is not in the Garage', () => {
    const p = planSkins(input({ rounds: [8, 9, 10] })); expect(p.changes.some((c) => /Xmas|Gold/.test(c.to))).toBe(false); expect(p.notes.join()).toMatch(/4 rounds to come and the calendar 3/);
    const doc = garage(); for (const f of ['NR_81_Xmas', 'V29']) doc.cars.find((c) => c.folder === f)!.ready = false; doc.cars.find((c) => c.folder === 'V92')!.car = 'other';
    const q = planSkins(input({ doc })); expect(q.changes.some((c) => ['NR_81_Xmas', 'V29', 'V92'].includes(c.to))).toBe(false); expect(q.notes).toHaveLength(3);
  });
  it('a special for a car that is not in that round\'s list is reported, not dropped', () => { const doc = garage(); doc.cars.push(car('Redline Motorsports', '19', 'R19_Night', 'special')); doc.rounds[8].specials.push('r19_night'); expect(planSkins(input({ doc })).notes.join()).toMatch(/Round 8: Redline Motorsports 19 isn't in that round's list/); });
  it('stops when a car has changed since, or the file looks different', () => {
    const x = input(), p = planSkins(x); expect(() => applySkins(x.text.replace('"Skin": "V29_Sepang"', '"Skin": "zz"'), p.changes)).toThrow(/has changed on the server/);
    expect(() => toCome(x.text.replaceAll('"CompletedTime"', '"Completed"'))).toThrow(/format I know/); expect(toCome(x.text).map((e) => e.id)).toEqual(['e7', 'e8', 'e9', 'e10']);
    expect(verify(applySkins(x.text, p.changes), x.text)).toHaveLength(2);
  });
});

describe('the skin\'s own info file', () => {
  it('gets the league\'s name, team and number on a new livery, and keeps the driver', async () => {
    const files = [['body.dds', 'x'], ['ui_skin.json', '{"skinname":"new new FINAL","drivername":"Ann One","team":"Old","number":"7","country":"UK"}']].map(([path, t]) => ({ path, bytes: async () => new TextEncoder().encode(t) }));
    const c = { car: CAR, folder: 'NR_81', team: 'Northstar Racing', number: '81' }, read = async (named?: string) => JSON.parse(new TextDecoder().decode(await (await readZip((await packSkin({ name: 's', files } as any, c, { named })).blob)).find((f) => f.path.endsWith('ui_skin.json'))!.bytes()));
    expect(await read('Xmas')).toEqual({ skinname: 'Northstar Racing 81 Xmas', drivername: 'Ann One', team: 'Northstar Racing', number: '81', country: 'UK', priority: 0 }); expect((await read('')).skinname).toBe('Northstar Racing 81'); expect((await read()).skinname).toBe('new new FINAL');
  });
});

describe('/server skins', () => {
  let site: { text: string; racing: boolean; imports: number; drivers: number; starts: string[]; spoil: boolean }, store: Map<string, string>, posts: any[], edits: any[], work: Promise<unknown>[], doc: ReturnType<typeof garage>, contracts: any[], lineups: any;
  const fake = (async (url: string, o: any = {}) => {
    const path = url.replace(U, ''), res = (status: number, body = '', headers: Record<string, string> = {}) => new Response(body || null, { status, headers });
    if (path === '/healthcheck.json') return res(200, JSON.stringify({ EventIsCritical: site.racing, EventIsPractice: !site.racing, EventIsChampionship: true, EventInProgress: true, NumConnectedDrivers: site.drivers }));
    if (path === '/login') return res(302, '', { location: '/', 'set-cookie': 's=1' });
    if (path === '/api/live-timings/leaderboard.json') return res(200, JSON.stringify({ Track: 'aa_ims', TrackConfig: 'afo_f1', ElapsedMilliseconds: site.starts.length ? 0 : 5e6 }));
    if (path.endsWith('/practice')) { site.starts.push(path); return res(302, '', { location: '/' }); }
    if (path.endsWith('/export')) return res(200, site.text);
    const form = await new Response(o.body, { headers: { 'content-type': o.headers['content-type'] } }).formData(); site.imports++; if (!site.spoil) site.text = await (form.get('ChampionshipFile') as File).text(); return res(302, '', { location: `/championship/${ID}` });
  }) as unknown as typeof fetch;
  const servers = { L1: { url: 'https://one.example', championship: null, test: true }, L2: { url: U, championship: ID, test: false } };
  const deps = (now: string): Deps => ({
    kv: { get: async (k: string) => store.get(k) ?? null, put: async (k: string, v: string) => void store.set(k, v), delete: async (k: string) => void store.delete(k), list: async (p: string) => [...store.keys()].filter((k) => k.startsWith(p)) },
    github: { read: async () => ({ doc: { season: 5, updated: '', aliases: {}, contracts } as unknown as ContractsDoc, sha: 'c' }), write: async () => {} },
    lineups: { read: async () => ({ doc: { season: 5, rounds: lineups, bans: [] }, sha: '1' }), write: async () => {} }, garage: { read: async () => ({ doc: structuredClone(doc) as any, sha: 'g' }), write: async () => {} },
    server: emperor(fake, servers, 'bot', 'pw', 0), serverCopy: emperor(fake, { ...servers, L2: { ...servers.L2, test: true } }, 'bot', 'pw', 0), editOriginal: async (_t: string, b: any) => void edits.push(b), defer: (p: Promise<unknown>) => void work.push(p), now: () => new Date(now),
    config: { managerRoleIds: ['mgr'], boardRoleIds: ['board'], adminRoleIds: ['adm'], siteUrl: 'x' }, discord: { post: async (c: string, b: any) => void posts.push({ c, ...b }), dm: async () => {}, followup: async () => {}, roles: async () => [] } as any,
  }) as unknown as Deps;
  const NOW = '2026-12-30T10:20:00Z', who = (r: string) => ({ user: { id: 'x', username: 'mano' }, roles: [r] });
  const cmd = async (role = 'adm', what = 'skins') => { const r: any = await handle({ type: 2, token: 't', member: who(role), data: { name: 'server', options: [{ name: 'league', type: 3, value: 'L2' }, { name: 'what', type: 3, value: what }] } } as unknown as Interaction, deps(NOW)); await Promise.all(work); return r.type === 4 ? r.data.content : edits.at(-1).content; };
  const press = async (id: string, role = 'adm') => { const r: any = await handle({ type: 3, token: 't', member: who(role), data: { custom_id: id } } as unknown as Interaction, deps(NOW)); await Promise.all(work); return r.type === 6 || r.type === 5 ? edits.at(-1) : r.data; };
  const id = (p: any, n = 0) => p.components[0].components[n].custom_id as string, tick = (t = '2026-12-30T10:52:00Z') => serverTick(deps(t), ['L2']);
  beforeEach(() => { site = { text: champ(), racing: false, imports: 0, drivers: 2, starts: [], spoil: false }; posts = []; edits = []; work = []; doc = garage(); lineups = {}; contracts = ['Ann One', 'Bob Two', 'Ivy Nine'].map((driver, i) => ({ id: `${i}`, driver, team: 'Northstar Racing', league: 'L2', role: i > 1 ? 'reserve' : 'main', signed: '2026-10-01', until: 5, clause: null, status: 'active', discordId: `d${i}` })); store = new Map<string, string>([['steam:d2', '76561198000009999'], ['srvl:L2', '7'], ['managers', JSON.stringify(Object.fromEntries(rules.teams.map((t) => [t.name, ['x']])))]]); });

  it('shows the list first, sends on the button, and can undo it', async () => {
    expect(await cmd('mgr')).toMatch(/Only administrators/); const before = site.text;
    expect(await cmd()).toBe('Skins to change for 7 cars on the League 2 server. Check and send them in #logs.'); expect(site.text).toBe(before);
    const e = posts[0].embeds[0]; expect(posts[0].c).toBe('logs'); expect(e.description).toContain('**VSDDA** `V29_Sepang` ➜ `V29` (main list, Rounds 7, 8 and 10)'); expect(e.description).toContain('**Northstar Racing** `NR_81` ➜ `NR_81_Xmas` (Round 7)');
    expect(e.fields.at(-1).value).toContain('Northstar Racing 26: says Lennox Gone, Bob Two has it'); expect(JSON.stringify(posts)).not.toMatch(/7656119|undefined/);
    const done = await press(id(posts[0])); expect(done.embeds[0].title).toMatch(/✅ Skins for the League 2 server: sent by mano/); expect(done.embeds[0].description).toMatch(/2 drivers on now/); expect(skins(site.text, 'e7')[0]).toBe('NR_81_Xmas');
    const back = await press(id(done)); expect(back.embeds[0].title).toMatch(/undone by mano/); expect(skins(site.text, 'e7')).toEqual(skins(before, 'e7'));
    const n = site.imports; await tick(); expect(site.imports).toBe(n); // an undo is left alone
    expect(await cmd()).toMatch(/Skins to change/); // until somebody asks again
  });
  it('does nothing by itself until it was sent once, then follows the Garage', async () => {
    await tick(); expect(site.imports).toBe(0); await cmd(); await press(id(posts[0])); posts.length = 0; const n = site.imports;
    await tick(); expect(site.imports).toBe(n); expect(posts).toEqual([]);
    doc.rounds[9] = { specials: ['nr_81_xmas'] }; doc.rounds[10] = { specials: ['nr_81_xmas'] }; await tick('2026-12-30T11:20:00Z'); expect(site.imports).toBe(n); await tick('2026-12-30T11:52:00Z'); expect(site.imports).toBe(n + 1); expect(skins(site.text, 'e10')[0]).toBe('NR_81_Xmas');
    expect(posts[0].embeds[0].title).toMatch(/updated from the Garage/); expect(posts[0].embeds[0].description).toMatch(/isn't affected/);
  });
  /** Ivy replaces Ann in the next round. */
  const lineup = async () => { const { queueCheck } = await import('../contracts-bot/src/server'); lineups = { 7: { L2: { teams: { 'Northstar Racing': { drivers: [{ name: 'Ivy Nine', discordId: 'd2' }, { name: 'Bob Two', discordId: 'd1' }], by: 'm', at: '2026-12-30T10:00:00Z' } } } } }; await queueCheck(deps(NOW), { round: 7, date: '2027-01-09', track: 'x' } as any, 'L2'); };
  it('new skins go in with a lineup: one update, one restart, and each can be undone', async () => {
    await cmd(); await press(id(posts[0])); store.delete('srvr:L2'); posts.length = 0; site.drivers = 0; const n = site.imports, was = skins(site.text, 'e7');
    doc.rounds[7] = { specials: ['nr_26_gold'] }; await lineup(); await tick('2026-12-30T10:22:00Z');
    expect([site.imports, site.starts.length]).toEqual([n + 1, 1]); expect(skins(site.text, 'e7').slice(0, 2)).toEqual(['NR_81', 'NR_26_Gold']); expect(site.text).toContain('"Name": "Ivy Nine"');
    expect(posts).toHaveLength(1); expect(posts[0].embeds[0].description).toMatch(/Ann One ➜ \*\*Ivy Nine[\s\S]*\*\*Skins\*\*[\s\S]*`NR_26_Gold` \(Round 7\)/); expect(posts[0].components[0].components.map((c: any) => c.label)).toEqual(['Undo drivers', 'Undo skins']);
    await press(id(posts[0], 1)); expect(skins(site.text, 'e7')).toEqual(was); expect(site.text).toContain('"Name": "Ivy Nine"');
  });
  it('a lineup on its own leaves the skins alone until they were sent once', async () => { site.drivers = 0; const was = skins(site.text, 'e7'); await lineup(); await tick('2026-12-30T10:22:00Z'); expect(site.text).toContain('"Name": "Ivy Nine"'); expect(skins(site.text, 'e7')).toEqual(was); });
  it('a restart that is waiting for an empty server takes new skins along', async () => {
    await cmd(); await press(id(posts[0])); await lineup(); await tick('2026-12-30T10:22:00Z'); expect(site.starts).toEqual([]); // two drivers on
    doc.rounds[7] = {}; const n = site.imports; await tick('2026-12-30T10:27:00Z'); expect(site.imports).toBe(n);
    site.drivers = 0; await tick('2026-12-30T10:32:00Z'); expect([site.imports, site.starts.length]).toEqual([n + 1, 0]); expect(skins(site.text, 'e7')[0]).toBe('NR_81');
    await tick('2026-12-30T10:37:00Z'); expect(site.starts).toHaveLength(1); await tick('2026-12-30T10:42:00Z'); await tick('2026-12-30T10:52:00Z'); expect([site.imports, site.starts.length]).toEqual([n + 1, 1]);
  });
  it('can be tried on the test copy first, which is put back afterwards', async () => {
    const before = site.text, keys = [...store.keys()]; const r = await cmd('adm', 'trial'); expect(r).toMatch(/✅ \*\*It works on League 2's test copy.\*\* 7 cars got their skin/); expect(r.length).toBeLessThan(2000);
    expect(site.imports).toBe(2); expect(verify(before, site.text)).toEqual([]); expect(posts).toEqual([]); expect([...store.keys()]).toEqual(keys); expect(site.starts).toEqual([]);
    site.spoil = true; expect(await cmd('adm', 'trial')).toMatch(/⚠️ .*did not go right/);
  });
  it('waits for a race, stays away on race day, and stops when the read-back is wrong', async () => {
    await cmd(); site.racing = true; expect((await press(id(posts[0]))).embeds[0].description).toMatch(/race session is running/); expect(site.imports).toBe(0); site.racing = false;
    site.spoil = true; const bad = await press(id(posts[0])); expect(bad.embeds[0].title).toMatch(/⚠️ Skins for the League 2 server: check the server/); expect(id(bad)).toMatch(/^srvbk:/); expect(store.has('srvp:L2')).toBe(true);
    site.spoil = false; store.set('srvk:L2', '1'); const n = site.imports; await tick(); expect(site.imports).toBe(n); store.delete('srvp:L2'); await tick('2027-01-09T17:52:00Z'); expect(site.imports).toBe(n); await tick(); expect(site.imports).toBe(n + 1);
  });
  it('a new list is shown when something changed in between', async () => { await cmd(); doc.rounds[7] = {}; const r = await press(id(posts[0])); expect(r.content).toMatch(/Something changed/); expect(site.imports).toBe(0); expect((await press(id(r))).embeds[0].title).toMatch(/✅/); });
});
