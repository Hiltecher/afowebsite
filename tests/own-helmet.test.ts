// A driver's own helmet, from the Motorhome to the car: who may send one, approval, the deadline, and a later livery keeping it. The zips are packed by the page's own code.
import { beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handle, type Deps, type Interaction } from '../contracts-bot/src/bot';
import type { Bucket } from '../contracts-bot/src/garage';
import { mine, refit, type Mine } from '../contracts-bot/src/helmets';
import { sign, sweep, uploads } from '../contracts-bot/src/liveries';
import { packSkin, readZip, type Item, type Skin } from '../src/scripts/skin-files';
import { find, packLid, put, shapeOf } from '../src/scripts/own-helmet';
import { askFor, carsOf, iniBytes, iniText, modelIn, paintProblem, SHAPES } from '../src/lib/helmet-file';
import { VIEWS, type Car, type GarageDoc } from '../src/lib/garage';
import { entries } from '../src/lib/pack';
import { helmetOf } from '../src/lib/helmets';

const L2 = 'rss_formula_rss_4_2024', F = 'https://files.test', RSS = SHAPES[0].model, BELL = SHAPES[1].model;
const bytes = (x: string | Uint8Array) => (typeof x === 'string' ? new TextEncoder().encode(x) : x), item = (path: string, b: string | Uint8Array): Item => ({ path, bytes: async () => bytes(b) });
/** The first bytes of a picture that size, and something to tell it by. */
const paint = (w: number, h: number, mark: string) => { const b = new Uint8Array(4000 + mark.length), v = new DataView(b.buffer); v.setUint32(0, 0x89504e47); v.setUint32(16, w); v.setUint32(20, h); b.set(bytes(mark), 100); return b; };
const INI = '[MODEL_REPLACEMENT_...]\r\nFILE = a.kn5 ; caf\u00e9\r\n';
const skin = (more: Item[] = [], paintjob = 'red'): Skin => ({ name: 's', files: [item('body.dds', paintjob.repeat(5000)), item('ext_config.ini', iniBytes(INI)), item('preview.jpg', new Uint8Array([0xff, 0xd8, 1])), item('ui_skin.json', '{"drivername":"Nando Norris"}'), item('wheel.kn5', 'w'.repeat(999)), ...more] });
let doc: GarageDoc, files: Map<string, { b: Uint8Array; at: number }>, clock: string, posts: any[], dms: any[], edits: any[], work: Promise<unknown>[], saves: string[], ups: Map<string, { key: string; parts: Map<number, Uint8Array> }>, contracts: any[], store: Map<string, string>;
const all = async (s: any) => new Uint8Array(await new Response(s).arrayBuffer());
const bucket: Bucket = {
  get: async (k, o) => { const f = files.get(k); if (!f) return null; const r = o?.range as any, s = !r ? f.b : 'suffix' in r ? f.b.slice(Math.max(0, f.b.length - r.suffix)) : f.b.slice(r.offset, r.offset + r.length); return { size: f.b.length, body: new Blob([s]).stream() as any, arrayBuffer: async () => s.slice().buffer as ArrayBuffer }; },
  head: async (k) => (files.has(k) ? { size: files.get(k)!.b.length } : null),
  put: async (k, b) => void files.set(k, { b: b instanceof ReadableStream ? await all(b) : bytes(b), at: Date.parse(clock) }),
  delete: async (k) => { for (const x of [k].flat()) files.delete(x); },
  list: async () => ({ objects: [...files].map(([key, f]) => ({ key, size: f.b.length, uploaded: new Date(f.at) })), truncated: false }),
  createMultipartUpload: async (key) => { const uploadId = `u${ups.size}`; ups.set(uploadId, { key, parts: new Map() }); return { key, uploadId }; },
  resumeMultipartUpload: (_k, id) => ({ uploadPart: async (n, body) => { ups.get(id)!.parts.set(n, await all(body)); return { partNumber: n, etag: `e${n}` }; }, complete: async (parts) => { const u = ups.get(id)!; files.set(u.key, { b: await all(new Blob(parts.map((p) => u.parts.get(p.partNumber)!) as any)), at: Date.parse(clock) }); } }),
};
const d = (): Deps => ({
  kv: { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v), delete: async (k) => void store.delete(k) },
  github: { read: async () => ({ doc: { season: 5, updated: '', aliases: {}, contracts } as any, sha: '1' }), write: async () => {} },
  garage: { read: async () => ({ doc: structuredClone(doc), sha: String(saves.length) }), write: async (x, sha, m) => { if (sha !== String(saves.length)) throw new Error('GitHub write failed (409 conflict).'); doc = JSON.parse(JSON.stringify(x)); saves.push(m); } },
  bucket, secret: 'shh', editOriginal: async (_t, b) => void edits.push(b), defer: (p) => void work.push(p), now: () => new Date(clock),
  config: { managerRoleIds: ['mgr'], boardRoleIds: [], adminRoleIds: ['admin'], siteUrl: 'https://afo.test' },
  discord: { post: async (c: string, body: any) => void posts.push({ c, body }), dm: async (to: string, body: any) => void dms.push({ to, text: body.content }) } as any,
});
const who = (id: string, ...roles: string[]) => ({ user: { id, username: id }, roles }), admin = who('angel', 'admin');
const run = async (i: any) => { work = []; const r: any = await handle({ token: 't', ...i } as Interaction, d()); await Promise.all(work); return r.type === 5 || r.type === 6 ? edits.at(-1) : r.data; };
const press = (id: string, by: any = admin) => run({ type: 3, member: by, data: { custom_id: id } }), refuse = (id: string, why: string) => run({ type: 5, member: admin, data: { custom_id: id, components: [{ components: [{ value: why }] }] } });
const call = async (path: string, token: string, init: any = {}) => { const u = new URL(`https://bot.test/up/${path}`), r = await uploads(new Request(u, { ...init, headers: { authorization: `Bearer ${token}`, ...init.headers }, ...(init.body ? { duplex: 'half' } : {}) }), u, d()); return r.headers.get('content-type') === 'application/zip' ? { status: r.status, zip: await r.blob() } as any : { status: r.status, ...((await r.json()) as any) }; };
const post = (path: string, token: string, x: any) => call(path, token, { method: 'POST', body: JSON.stringify(x) }), b64 = (b: Uint8Array) => Buffer.from(b).toString('base64');
const main = (driver: string, team: string, role = 'main', more = {}) => ({ id: driver, driver, team, league: 'L2', role, signed: '2026-09-01', until: 5, status: 'active', ...more });
const him = (name = 'Patricio Arroyo', team = 'Redline Motorsports', role = 'loan', isAdmin = false) => ({ id: `id-${name}`, name, admin: isAdmin, seats: [{ team, league: 'L2' as const, role }] });
const asked = async (h = him()) => (await mine(d(), h)) as Mine;
const send = async (token: string, p: { blob: Blob; list: Uint8Array }) => { const a = await post('start', token, { size: p.blob.size, list: b64(p.list) }); if (a.error || a.have) return a; const part = await call('part?n=1', token, { method: 'PUT', body: await p.blob.arrayBuffer(), headers: { 'x-ticket': a.ticket, 'content-length': String(p.blob.size) } }); return part.error ? part : post('finish', token, { ticket: a.ticket, parts: [part.part] }); };
const pics = async (token: string, v: string, n: number) => { const out: string[] = []; for (let i = 0; i < n; i++) out.push((await call(`picture?v=${v}`, token, { method: 'PUT', body: bytes('RIFF0000WEBPxxxx') })).image); return out; };
async function helmet(c: Mine['cars'][number], mark = 'mine', model: string = BELL, more = {}) { const up = await send(c.key, await packLid({ bytes: paint(4096, 2048, mark), model }, c)); return { up, r: await post('submit', c.key, { version: up.version, model, base: c.version, helmet: await pics(c.key, up.version, 5), shots: await pics(c.key, up.version, VIEWS.length), ...more }) }; }
const buttons = () => posts.at(-1).body.components[0].components.map((b: any) => b.custom_id) as [string, string];
const inside = async (version: string) => { const out = new Map<string, Uint8Array>(); for (const x of await readZip(new Blob([files.get(`skins/${version}.zip`)!.b as BlobPart]))) out.set(x.path.split('/').pop()!, await x.bytes()); return out; };
const stock = async (id: string, s: Skin) => { const c = doc.cars.find((c) => c.id === id)!, p = await packSkin(s, c); c.version = 'aaaaaaa1'; const v = (await import('../src/lib/skin')).versionOf(entries(p.list)); c.version = await v; c.drawn = c.suited = c.version; c.size = p.blob.size; files.set(`skins/${c.version}.zip`, { b: new Uint8Array(await p.blob.arrayBuffer()), at: Date.parse(clock) }); };
const car = (id: string, number: string, driver?: string, more: Partial<Car> = {}): Car => ({ id, league: 'L2', team: 'Redline Motorsports', number, kind: 'season', folder: `RL ${number}`, car: L2, version: '00000000', size: 5, updated: '2026-12-01', ready: true, image: '/x.webp', helmet: ['/l', '/r', '/s'], shots: ['/old'], ...(driver ? { driver } : {}), ...more });

beforeEach(async () => {
  files = new Map(); store = new Map([['managers', JSON.stringify({ 'Redline Motorsports': ['cash'] })]]); ups = new Map(); clock = '2026-12-29T12:00:00Z'; posts = []; dms = []; edits = []; work = []; saves = [];
  doc = { files: F, pack: 'https://bot.test/pack', rounds: {}, cars: [car('rl-19', '19', 'Aiden Closiraid'), car('rl-44', '44', 'Nando Norris'), car('rl-r', '77', undefined, { kind: 'reserve' })] };
  contracts = [main('Aiden Closiraid', 'Redline Motorsports'), main('Patricio Arroyo', 'Redline Motorsports', 'loan'), main('Some Reserve', 'Redline Motorsports', 'reserve'), main('Nando Norris', 'Redline Motorsports', 'main', { status: 'ended', ended: '2026-12-28' })];
  for (const c of doc.cars) await stock(c.id, skin());
});

describe('whose car it is', () => {
  it('a driver gets the car with his name in it, or the one no team-mate has', async () => {
    expect((await asked(him('Aiden Closiraid', undefined, 'main'))).cars.map((c) => c.id)).toEqual(['rl-19']);
    const his = (await asked()).cars; expect(his.map((c) => c.id)).toEqual(['rl-44']); expect(his[0].unsure).toBeUndefined();
  });
  it('when nobody has said which is his, he picks', () => {
    const cars = [car('a', '1'), car('b', '2'), car('c', '3', undefined, { league: 'L1' }), car('d', '4', undefined, { ready: false })];
    expect(carsOf('New Man', { team: 'Redline Motorsports', league: 'L2' }, { cars }, ['New Man', 'Other']).map((c) => c.id)).toEqual(['a', 'b']);
  });
  it('once he has sent one in, only that car is left, until it is turned down', async () => {
    doc.cars[0].driver = 'Somebody Else'; const two = (await asked()).cars; expect(two.map((c) => [c.id, c.unsure])).toEqual([['rl-19', true], ['rl-44', true]]);
    await helmet(two[1]); expect((await asked()).cars.map((c) => c.id)).toEqual(['rl-44']); await refuse(buttons()[1], 'Wrong car'); expect((await asked()).cars).toHaveLength(2);
  });
  it('a reserve gets nothing, whatever he says he is', async () => { expect((await asked(him('Some Reserve'))).cars).toEqual([]); expect((await asked(him('Nando Norris'))).cars).toEqual([]); });
  it('says so when the team has no car in the Garage', async () => { doc.cars = []; expect((await asked()).none).toEqual([{ team: 'Redline Motorsports', league: 'L2' }]); });
});

describe('from the Motorhome to the car', () => {
  it('goes on once an administrator approves, and nothing else in the skin changes', async () => {
    const [c] = (await asked()).cars, was = await inside(c.version), { r } = await helmet(c); expect(r).toMatchObject({ status: 200, ok: true });
    expect(saves).toHaveLength(0); expect(posts[0].c).toBe('logs'); expect(posts[0].body.embeds[0].title).toBe('Helmet: Patricio Arroyo, Redline Motorsports #44'); expect(posts[0].body.embeds[0].description).toMatch(/changes shape, to Bell/);
    expect((await asked()).cars[0].waiting?.state).toBe('sent');
    const [yes] = buttons(); expect((await press(yes, who('mo', 'mgr'))).content).toMatch(/Only administrators/);
    const done = await press(yes); expect(done.embeds[0].footer.text).toMatch(/Approved by angel/); expect(done.components).toEqual([]);
    const now = doc.cars.find((x) => x.id === 'rl-44')!, has = await inside(now.version);
    expect(now).toMatchObject({ driver: 'Patricio Arroyo', updated: '2026-12-29', drawn: now.version, suited: now.version, own: { by: 'Patricio Arroyo', model: BELL } }); expect(now.version).not.toBe(c.version); expect(now.helmet).toHaveLength(5); expect(now.shots).toHaveLength(VIEWS.length);
    expect(now.size).toBe(files.get(`skins/${now.version}.zip`)!.b.length);
    expect([...has.keys()].sort()).toEqual([...was.keys(), 'helmet_2019.dds'].sort()); expect(has.get('helmet_2019.dds')).toEqual(paint(4096, 2048, 'mine'));
    for (const [k, b] of was) if (k !== 'ext_config.ini') expect(has.get(k), k).toEqual(b);
    const ini = iniText(has.get('ext_config.ini')!); expect(ini.startsWith(INI.trimEnd())).toBe(true); expect(modelIn(ini)).toBe(BELL);
    expect(dms.find((x) => x.to === 'id-Patricio Arroyo').text).toMatch(/on your car/); expect(dms.find((x) => x.to === 'cash').text).toMatch(/don't need to do anything/);
    expect((await asked()).cars[0]).toMatchObject({ own: { since: '2026-12-29' } }); expect((await asked()).cars[0].waiting).toBeUndefined();
    expect(helmetOf({ name: 'Patricio Arroyo', team: 'Redline Motorsports', league: 'L2', number: '44' }, doc.cars)).toMatchObject({ own: true, front: now.helmet![3], back: now.helmet![4] });
  });
  it('makes a zip that other tools open', async () => {
    const [c] = (await asked()).cars; await helmet(c); await press(buttons()[0]);
    const f = join(mkdtempSync(join(tmpdir(), 'lid-')), 'x.zip'); writeFileSync(f, files.get(`skins/${doc.cars[1].version}.zip`)!.b);
    expect(execFileSync('python3', ['-c', 'import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); print(z.testzip(), len(z.namelist()))', f]).toString().trim()).toBe('None 6');
  });
  it('the page and the bot put it on in the same way', async () => {
    const [c] = (await asked()).cars; await helmet(c); await press(buttons()[0]);
    const p = await packSkin(await put(skin(), { bytes: paint(4096, 2048, 'mine'), model: BELL }, 'L2'), c); expect(await (await import('../src/lib/skin')).versionOf(entries(p.list))).toBe(doc.cars[1].version);
  });
  it('a second one replaces the first, both before and after approval', async () => {
    const [c] = (await asked()).cars; await helmet(c, 'one'); const first = buttons(); clock = '2026-12-29T12:05:00Z'; await helmet(c, 'two'); const second = buttons();
    expect((await press(first[0])).content).toMatch(/sent a newer one/); expect(saves).toHaveLength(0); await press(second[0]); expect((await inside(doc.cars[1].version)).get('helmet_2019.dds')).toEqual(paint(4096, 2048, 'two'));
    const [again] = (await asked()).cars; await helmet(again, 'three', RSS); await press(buttons()[0]); const has = await inside(doc.cars[1].version);
    expect(modelIn(iniText(has.get('ext_config.ini')!))).toBe(RSS); expect(has.get('rss_helmet.dds')).toEqual(paint(4096, 2048, 'three'));
  });
  it('a rejection reaches the driver, in private and on the page', async () => {
    const [c] = (await asked()).cars; await helmet(c); const done = await refuse(buttons()[1], 'The logo is upside down'); expect(done.embeds[0].footer.text).toMatch(/Rejected by angel/);
    expect(saves).toHaveLength(0); expect(dms[0].text).toMatch(/upside down/); expect((await asked()).cars[0].waiting).toMatchObject({ state: 'no', why: 'The logo is upside down' }); expect((await press(buttons()[0])).content).toMatch(/already been settled/);
  });
  it('is not put on when he has left in the meantime', async () => {
    const [c] = (await asked()).cars; await helmet(c); contracts[1] = { ...contracts[1], status: 'ended', ended: '2026-12-29' }; const r = await press(buttons()[0]); expect(r.content).toMatch(/doesn't have a race seat/); expect(saves).toHaveLength(0);
  });
  it('still goes on when a new livery came in after he sent it, but then the car has to be drawn again', async () => {
    const [c] = (await asked()).cars; await helmet(c); await stock('rl-44', skin([], 'blue')); await press(buttons()[0]); const now = doc.cars[1];
    expect(new TextDecoder().decode((await inside(now.version)).get('body.dds'))).toMatch(/^blue/); expect(now.drawn).not.toBe(now.version);
  });
});

describe('what the bot turns down', () => {
  it('a key is for one car and only for helmets', async () => {
    const [c] = (await asked()).cars, whole = await packSkin(skin(), c); expect((await send(c.key, whole)).error).toMatch(/could not be read/);
    expect((await send(c.key, await packLid({ bytes: paint(4096, 2048, 'x'), model: RSS }, { ...c, folder: 'RL 19' }))).error).toMatch(/could not be read/);
    expect((await call('info', c.key)).status).toBe(404); expect((await post('drop', c.key, { cars: [] })).status).toBe(404); expect((await call('shapes', c.key, { method: 'POST', body: '{}' })).status).toBe(404);
  });
  it('a helmet for a shape nobody has, one without its pictures, and one from a man without a seat', async () => {
    const [c] = (await asked()).cars; expect((await helmet(c, 'a', 'rh_odd_helmet')).r.error).toMatch(/shape the league's cars don't use/); expect((await helmet(c, 'b', BELL, { helmet: ['https://evil/x.webp'] })).r.error).toMatch(/pictures are missing/);
    contracts.splice(1, 1); expect((await helmet(c, 'c')).r.error).toMatch(/don't have a race seat/); expect(posts).toHaveLength(0);
  });
});

describe('the Thursday deadline (3.8)', () => {
  it('a late helmet goes on after the round, by itself', async () => {
    clock = '2027-01-08T12:00:00Z'; const his = await asked(); expect(his.late).toBe(7); const { r } = await helmet(his.cars[0]); expect(r.after).toBe(7);
    const done = await press(buttons()[0]); expect(done.embeds[0].footer.text).toMatch(/goes in after Round 7/); expect(saves).toHaveLength(0); expect((await asked()).cars[0].waiting).toMatchObject({ state: 'late', after: 7 });
    clock = '2027-01-08T22:45:00Z'; await sweep(d()); expect(saves).toHaveLength(0); clock = '2027-01-09T22:45:00Z'; expect(await sweep(d())).toMatch(/1 late helmets/); expect(doc.cars[1].own?.by).toBe('Patricio Arroyo'); expect(files.has(`skins/${doc.cars[1].version}.zip`)).toBe(true);
  });
  it('the clean-up keeps what is in use or waiting, and nothing else', async () => {
    const [c] = (await asked()).cars; await helmet(c); clock = '2027-01-03T22:45:00Z'; await sweep(d()); expect([...files.keys()].some((k) => k.startsWith('helmets/'))).toBe(true);
    await press(buttons()[0]); const v = doc.cars[1].own!.version; clock = '2027-01-07T22:45:00Z'; await sweep(d()); expect(files.has(`helmets/${v}.zip`)).toBe(true); expect(files.has(`skins/${c.version}.zip`)).toBe(false);
    doc.cars[1].own = undefined; await sweep(d()); expect(files.has(`helmets/${v}.zip`)).toBe(false);
  });
});

describe('a new livery afterwards', () => {
  const livery = async (s: Skin, own?: string) => {
    const { id, league, team, number, kind, folder, car: model } = doc.cars[1], token = await sign(d(), { mode: 'livery', id: `l${saves.length}abcdef`, by: 'cash', exp: Date.parse(clock) + 9e6, car: { id, league, team, number, kind, folder, car: model } }), info = await call('info', token);
    const up = await send(token, await packSkin(s, info.car)), [image, ...lid] = await pics(token, up.version, 6), r = await post('submit', token, { version: up.version, image, helmet: lid, driver: 'Nando Norris', shots: await pics(token, up.version, VIEWS.length), ...(own ? { own } : {}) }); expect(r.ok).toBe(true); await press(buttons()[0]); return info;
  };
  it('gets his helmet back on, whatever helmet the new skin has', async () => {
    const [c] = (await asked()).cars; await helmet(c); await press(buttons()[0]); const own = doc.cars[1].own!, lids = doc.cars[1].helmet;
    const info = await livery(skin([item('rss_helmet.dds', paint(2048, 1024, 'old one'))], 'blue')); expect(info.own).toEqual(own);
    const now = doc.cars[1], has = await inside(now.version); expect(new TextDecoder().decode(has.get('body.dds'))).toMatch(/^blue/); expect(has.get('helmet_2019.dds')).toEqual(paint(4096, 2048, 'mine')); expect(modelIn(iniText(has.get('ext_config.ini')!))).toBe(BELL);
    expect(now).toMatchObject({ driver: 'Patricio Arroyo', own, helmet: lids }); expect(now.drawn).not.toBe(now.version); // drawn on a page that didn't know about it
    expect(await (await call(`helmet?v=${own.version}`, await sign(d(), { mode: 'drop', id: 'x', by: 'a', name: 'a', exp: Date.parse(clock) + 9e6 }))).zip.size).toBeGreaterThan(100);
  });
  it('its pictures count when the page drew his helmet on it', async () => {
    const [c] = (await asked()).cars; await helmet(c); await press(buttons()[0]); const own = doc.cars[1].own!; await livery(await put(skin([], 'blue'), { bytes: paint(4096, 2048, 'mine'), model: BELL }, 'L2'), own.version); expect(doc.cars[1].drawn).toBe(doc.cars[1].version);
  });
  it('is let go once he has left the team', async () => {
    const [c] = (await asked()).cars; await helmet(c); await press(buttons()[0]); contracts[1] = { ...contracts[1], status: 'ended', ended: '2026-12-29' };
    const info = await livery(skin([item('rss_helmet.dds', paint(2048, 1024, 'the new man'))], 'blue')); expect(info.own).toBeUndefined(); expect(doc.cars[1].own).toBeUndefined(); expect((await inside(doc.cars[1].version)).has('helmet_2019.dds')).toBe(false); expect(doc.cars[1].driver).toBe('Nando Norris');
  });
  it('an administrator dropping his skins folder leaves it on too', async () => {
    const [c] = (await asked()).cars; await helmet(c); await press(buttons()[0]); const token = await sign(d(), { mode: 'drop', id: 'dropdrop', by: 'angel', name: 'angel', exp: Date.parse(clock) + 9e6 }), p = await packSkin(skin([], 'green'), c), a = await post('start', token, { id: 'rl-44', size: p.blob.size, list: b64(p.list) });
    const part = await call('part?n=1', token, { method: 'PUT', body: await p.blob.arrayBuffer(), headers: { 'x-ticket': a.ticket, 'content-length': String(p.blob.size) } }), up = await post('finish', token, { id: 'rl-44', ticket: a.ticket, parts: [part.part] });
    expect((await post('drop', token, { cars: [{ id: 'rl-44', version: up.version }] })).saved).toEqual(['rl-44']); const has = await inside(doc.cars[1].version); expect(new TextDecoder().decode(has.get('body.dds'))).toMatch(/^green/); expect(has.has('helmet_2019.dds')).toBe(true); expect(doc.cars[1].own).toBeDefined();
  });
});

describe('the helmet file', () => {
  it('is found by name, in a skin, or as the only picture', async () => {
    expect(await find([item('RSS_Helmet.dds', paint(2048, 1024, 'a'))])).toMatchObject({ model: RSS, sure: true }); expect(await find([item('helmet_2019.dds', paint(2048, 1024, 'a'))])).toMatchObject({ model: BELL, sure: true }); expect(await find([item('my lid.png', paint(2048, 1024, 'a'))])).toMatchObject({ sure: false });
    const both = [item('s/rss_helmet.dds', paint(2048, 1024, 'r')), item('s/helmet_2019.dds', paint(2048, 1024, 'b')), item('s/ext_config.ini', `[DRIVER3D_MODEL]\nNAME=${BELL}\n`), item('s/body.dds', 'x')]; expect((await find(both)).bytes).toEqual(paint(2048, 1024, 'b'));
    const zip = await packSkin(skin([item('rss_helmet.dds', paint(2048, 1024, 'z'))]), { car: L2, folder: 'x', team: '', number: '' }); expect(await find([item('skin.zip', new Uint8Array(await zip.blob.arrayBuffer()))])).toMatchObject({ model: RSS, sure: true });
    await expect(find([item('a.dds', 'x'), item('b.dds', 'y')])).rejects.toThrow(/Choose only that one/); await expect(find([item('a.psd', 'x')])).rejects.toThrow(/working file/); await expect(find([item('notes.txt', 'x')])).rejects.toThrow(/isn't a helmet file/);
  });
  it('one painted for the paid helmet mod is turned down with the reason, on its own or in a skin, unless there is another one', async () => {
    const v2 = item('helmet_2023_a.dds', paint(8192, 8192, 'v2')); for (const x of [[v2], [item('s/body.dds', 'x'), v2]]) await expect(find(x)).rejects.toThrow(/ACSPRH V2.*helmet_2019\.dds/);
    expect(await find([v2, item('helmet_2019.dds', paint(4096, 2048, 'b'))])).toMatchObject({ model: BELL, sure: true });
  });
  it('has to be twice as wide as it is tall, and big enough', () => { expect(paintProblem(paint(6112, 3057, ''))).toBeNull(); expect(paintProblem(paint(4096, 4096, ''))).toMatch(/twice as wide/); expect(paintProblem(paint(512, 256, ''))).toMatch(/at least 1024/); expect(paintProblem(bytes('hello there, this is not a picture at all'))).toMatch(/isn't a helmet file/); });
  it('the shape is changed where the skin names one, and added where it does not', async () => {
    const had = '; mine\r\n[DRIVER3D_MODEL]\r\nNAME=rh_bell_helmet_driver_19\r\nPOSITION-0.0,0.0,2992\r\n\r\n[DRIVER3D_HIDE_OBJECT_0]\r\nNAME=GEO_RSS_HELMET_SUB1\r\n'; expect(askFor(had, BELL, 'L1')).toBeNull(); expect(askFor(had, RSS, 'L1')).toBe(had.replace(BELL, RSS)); expect(askFor('', RSS, 'L1')).toBeNull();
    for (const x of ['', INI, '[DRIVER3D_MODEL]\r\nPOSITION=1\r\n[B]\r\nA=1']) expect(modelIn(askFor(x, BELL, 'L2')!)).toBe(BELL); expect(await shapeOf(skin())).toBe(RSS);
  });
  it('a helmet that is on already is left alone', async () => { const [c] = (await asked()).cars; await helmet(c); await press(buttons()[0]); const now = doc.cars[1]; expect((await refit(bucket, now.version, now, now.own!)).version).toBe(now.version); });
});
