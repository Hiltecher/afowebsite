// Drives /livery, the upload steps and the approval with a fake bucket, GitHub and Discord. Zips are packed by the page's own code.
import { beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handle, type Deps, type Interaction } from '../contracts-bot/src/bot';
import type { Bucket } from '../contracts-bot/src/garage';
import { aim, reminder, sign, sweep, uploads } from '../contracts-bot/src/liveries';
import { findSkins, packSkin, readZip, type Item } from '../src/scripts/skin-files';
import { POSE_NAMES } from '../src/lib/poses';
import { suitOf } from '../src/lib/suits';
import { isDrawn, needsSuit, shot, VIEWS, type Car, type GarageDoc } from '../src/lib/garage';
import { problem } from '../src/lib/skin';
import { entries } from '../src/lib/pack';

const L1 = 'rss_formula_rss_3_v6_2026', F = 'https://files.test';
const blobs = new Map<string, ArrayBuffer>();
let doc: GarageDoc, files: Map<string, { b: Uint8Array; at: number; meta?: any }>, store: Map<string, string>, clock: string, work: Promise<unknown>[], edits: any[], posts: any[], dms: any[], saves: string[], race409: number, dmFails: boolean, ups: Map<string, { key: string; meta: any; parts: Map<number, Uint8Array> }>;
const car = (id: string, team: string, number: string, more: Partial<Car> = {}): Car => ({ id, league: 'L1', team, number, kind: 'season', folder: `OLD ${id}`, car: L1, version: '00000000', size: 5, updated: '2026-12-01', ready: true, image: `/garage/${id}.webp`, ...more });
const bytes = (x: string | Uint8Array) => (typeof x === 'string' ? new TextEncoder().encode(x) : x);
const bucket: Bucket = {
  get: async (k, o) => { const f = files.get(k); if (!f) return null; const r = o?.range as any, s = !r ? f.b : 'suffix' in r ? f.b.slice(Math.max(0, f.b.length - r.suffix)) : f.b.slice(r.offset, r.offset + r.length); return { size: f.b.length, body: new Blob([s]).stream() as any, arrayBuffer: async () => s.slice().buffer as ArrayBuffer }; },
  head: async (k) => (files.has(k) ? { size: files.get(k)!.b.length } : null),
  put: async (k, b, m) => void files.set(k, { b: bytes(b), at: Date.parse(clock), meta: m }),
  delete: async (k) => { for (const x of [k].flat()) files.delete(x); },
  list: async () => ({ objects: [...files].map(([key, f]) => ({ key, size: f.b.length, uploaded: new Date(f.at) })), truncated: false }),
  createMultipartUpload: async (key, meta) => { const uploadId = `u${ups.size}`; ups.set(uploadId, { key, meta, parts: new Map() }); return { key, uploadId }; },
  resumeMultipartUpload: (_k, id) => ({
    uploadPart: async (n, body) => { ups.get(id)!.parts.set(n, new Uint8Array(await new Response(body as any).arrayBuffer())); return { partNumber: n, etag: `e${n}` }; },
    complete: async (parts) => { const u = ups.get(id)!; files.set(u.key, { b: new Uint8Array(await new Blob(parts.map((p) => u.parts.get(p.partNumber)!) as any).arrayBuffer()), at: Date.parse(clock), meta: u.meta }); },
  }),
};
const d = (): Deps => ({
  kv: { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v), delete: async (k) => void store.delete(k), getBytes: async (k) => blobs.get(k) ?? null, putBytes: async (k, v) => void blobs.set(k, v) },
  github: { read: async () => { throw new Error('no'); }, write: async () => {} },
  garage: { read: async () => ({ doc: structuredClone(doc), sha: String(saves.length) }), write: async (x, sha, m) => { if (race409-- > 0 || sha !== String(saves.length)) throw new Error('GitHub write failed (409 conflict).'); doc = structuredClone(x); saves.push(m); } },
  bucket, secret: 'shh', editOriginal: async (_t, b) => { edits.push(b); if ((b as any).components?.[0]?.components?.[0]?.url?.length > 512) return 'Discord refused the answer (400)'; }, defer: (p) => void work.push(p), now: () => new Date(clock),
  config: { managerRoleIds: ['mgr'], boardRoleIds: ['board'], adminRoleIds: ['admin'], siteUrl: 'https://afo.test' },
  discord: { post: async (c: string, body: any) => void posts.push({ c, body }), dm: async (to: string, body: any) => { if (dmFails) throw new Error('403'); dms.push({ to, body }); }, open: async (c: string, title: string, body: any) => { posts.push({ c, title, body }); return { channel: 't9', message: 't9' }; } } as any,
});
const who = (id: string, ...roles: string[]) => ({ user: { id, username: id }, roles });
const run = async (i: any) => { const r: any = await handle({ token: 't', ...i } as Interaction, d()); await Promise.all(work); return r.type === 5 || r.type === 6 ? edits.at(-1) : r.data; };
const cmd = (name: string, by: any, o: Record<string, any>) => run({ type: 2, member: by, data: { name, options: Object.entries(o).map(([k, v]) => ({ name: k, type: 3, value: v })) } });
const press = (id: string, by: any) => run({ type: 3, member: by, data: { custom_id: id } });
const mgr = who('mo', 'mgr'), admin = who('angel', 'admin');
const tokenOf = (r: any) => r.components[0].components[0].url.split('#')[1];
const call = async (path: string, token: string, init: any = {}) => { const u = new URL(`https://bot.test/up/${path}`), r = await uploads(new Request(u, { ...init, headers: { authorization: `Bearer ${token}`, ...init.headers }, ...(init.body ? { duplex: 'half' } : {}) }), u, d()); return { status: r.status, ...((await r.json()) as any) }; };
const post = (path: string, token: string, x: any) => call(path, token, { method: 'POST', body: JSON.stringify(x) });
const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64');

const PIC = new Uint8Array([0xff, 0xd8, 1, 2, 3]), WEBP = bytes('RIFF0000WEBPxxxx');
const item = (path: string, b: string | Uint8Array): Item => ({ path, bytes: async () => bytes(b) });
const skin = (more: Item[] = []) => findSkins([item('My Skin/body.dds', 'paint'.repeat(5000)), item('My Skin/preview.jpg', PIC), item('My Skin/ui_skin.json', '{"skinname":"x"}'), item('My Skin/extension/ext.ini', '[A]'), ...more])[0];
async function send(token: string, target: any, s = skin(), id?: string) {
  const p = await packSkin(s, target), a = await post('start', token, { id, size: p.blob.size, list: b64(p.list) });
  if (a.error || a.have) return a;
  const part = await call('part?n=1', token, { method: 'PUT', body: await p.blob.arrayBuffer(), headers: { 'x-ticket': a.ticket, 'content-length': String(p.blob.size) } });
  return part.error ? part : post('finish', token, { id, ticket: a.ticket, parts: [part.part] });
}
async function submit(token: string) {
  const info = await call('info', token), up = await send(token, info.car);
  const pic = await call(`picture?v=${up.version}`, token, { method: 'PUT', body: WEBP });
  return { info, up, r: await post('submit', token, { version: up.version, image: pic.image }) };
}
const kv = { team: 'KV Group', number: '7', type: 'season' };

beforeEach(() => {
  doc = { files: F, pack: 'https://bot.test/pack', rounds: {}, cars: [car('kv-7', 'KV Group', '7', { folder: 'KV_7_PST' }), car('kv-90', 'KV Group', '90'), car('manthex-37', 'Manthex', '37'), car('mx-00', 'Manthex', '00', { kind: 'reserve' }), car('redwing-car', 'Redwing Racing', '', { league: 'L2', car: 'rss_formula_rss_4_2024', folder: 'RW blank' })] };
  files = new Map(); store = new Map(); ups = new Map(); clock = '2026-12-22T12:00:00Z'; work = []; edits = []; posts = []; dms = []; saves = []; race409 = 0; dmFails = false;
});

describe('from /livery to the Garage', () => {
  it('a season livery replaces the old one under the same folder, once an administrator approves', async () => {
    const r = await cmd('livery', mgr, kv); expect(r.content).toMatch(/KV Group #7, season car/);
    const { info, r: sent } = await submit(tokenOf(r));
    expect(info.car.folder).toBe('KV_7_PST'); expect(sent.ok).toBe(true); expect(saves).toHaveLength(0);
    const p = posts[0]; expect(p.c).toBe('logs'); expect(p.body.embeds[0].image.url).toMatch(/^https:\/\/files\.test\/pics\//);
    const [yes] = p.body.components[0].components;
    expect((await press(yes.custom_id, mgr)).content).toMatch(/Only administrators/); expect(saves).toHaveLength(0);
    race409 = 1;
    expect((await press(yes.custom_id, admin)).embeds[0].footer.text).toBe('Approved by angel.');
    const c = doc.cars.find((x) => x.id === 'kv-7')!; expect(doc.cars).toHaveLength(5);
    expect(c).toMatchObject({ ready: true, folder: 'KV_7_PST', updated: '2026-12-22' }); expect(c.version).not.toBe('00000000');
    expect(files.get(`skins/${c.version}.zip`)!.meta.httpMetadata.contentDisposition).toBe('attachment; filename="AFO KV Group 7, season car.zip"');
    expect(saves[0]).toBe('Garage: KV Group #7, season car, approved by angel'); expect(dms[0]).toMatchObject({ to: 'mo' });
    expect((await press(yes.custom_id, admin)).content).toMatch(/already been settled/); expect(saves).toHaveLength(1);
    expect((await call('info', tokenOf(r))).sent).toBe(false);
  });
  it('a special goes under its round and keeps the season car', async () => {
    const r = await cmd('livery', mgr, { ...kv, type: 'special', round: 7, name: 'Christmas `special`' }); await submit(tokenOf(r));
    await press(posts[0].body.components[0].components[0].custom_id, admin);
    expect(doc.rounds['7'].specials).toEqual(['kv-group-7-christmas-special']); expect(doc.cars.find((c) => c.id === 'kv-7')!.version).toBe('00000000');
    expect(doc.cars.at(-1)).toMatchObject({ kind: 'special', label: 'Christmas special', folder: 'AFO_kv_group_7_christmas_special' });
    store.set('garage:post', 't9'); expect((await reminder(d(), 7))!.text).toMatch(/Special liveries this round: KV Group/); expect((await reminder(d(), 8))!.text).not.toMatch(/Special/);
    store.clear(); expect(await reminder(d(), 7)).toBeNull();
  });
  it('a rejection tells the manager why and changes nothing', async () => {
    await submit(tokenOf(await cmd('livery', mgr, kv))); const no = posts[0].body.components[0].components[1].custom_id;
    expect((await press(no, admin)).title).toMatch(/Reject/);
    dmFails = true;
    const r = await run({ type: 5, member: admin, data: { custom_id: no, components: [{ components: [{ custom_id: 'why', value: 'Number is missing' }] }] } });
    expect(r.embeds[0].footer.text).toMatch(/Rejected by angel: Number is missing.*couldn't message them/); expect(r.components).toEqual([]); expect(saves).toHaveLength(0);
  });
  it('only sends once per link, and links expire or break if changed', async () => {
    const t = tokenOf(await cmd('livery', mgr, kv)); await submit(t); expect((await submit(t)).r.error).toMatch(/already been sent/); expect(posts).toHaveLength(1);
    const [body, sig] = t.split('.'), forged = Buffer.from(body, 'base64url').toString().replace('KV_7_PST', 'XX_7_PST');
    expect((await call('info', `${Buffer.from(forged).toString('base64url')}.${sig}`)).status).toBe(403); expect((await call('info', '')).status).toBe(403);
    clock = '2026-12-23T12:00:01Z'; expect((await call('info', t)).status).toBe(403);
  });
});

describe('the race suit drawn from the skin', () => {
  const pics = async (t: string, v: string, n = POSE_NAMES.length) => { const out: string[] = []; for (let k = 0; k < n; k++) out.push((await call(`picture?v=${v}`, t, { method: 'PUT', body: WEBP })).image); return out; };
  const sent = async (o: any, more: (t: string, v: string) => Promise<any>) => { const t = tokenOf(await cmd('livery', mgr, o)), info = await call('info', t), up = await send(t, info.car), [image] = await pics(t, up.version, 1), x = await more(t, up.version); expect((await post('submit', t, { version: up.version, image, ...x })).ok).toBe(true); return { v: up.version, x }; };
  const yes = () => press(posts.at(-1).body.components[0].components[0].custom_id, admin), kv7 = () => doc.cars.find((c) => c.id === 'kv-7')!, d1 = { name: 'Ryan Hawk', team: 'KV Group', league: 'L1' };
  it('goes on the approval card and the driver pages, and is not cleaned up', async () => {
    const { v, x } = await sent(kv, async (t, v) => ({ suit: await pics(t, v) })); expect(posts.at(-1).body.embeds.at(-1).image.url).toBe(x.suit[0]);
    await yes(); expect(kv7()).toMatchObject({ suit: x.suit, suited: v }); expect(needsSuit(kv7())).toBe(false);
    expect(suitOf(d1, 'one', () => true, doc.cars)).toBe(x.suit[POSE_NAMES.indexOf('one')]); expect(suitOf({ ...d1, team: 'Manthex' }, 'one', () => true, doc.cars)).toBe('/drivers/team-manthex-one.webp');
    clock = '2026-12-30T22:45:00Z'; await sweep(d()); for (const p of x.suit) expect(files.has(p.slice(F.length + 1))).toBe(true);
  });
  it('stays as it was when the new skin has none, and is offered for drawing when the browser could not', async () => {
    clock = '2026-12-28T12:00:00Z'; const old = POSE_NAMES.map((p) => `${F}/pics/old-${p}.webp`); Object.assign(kv7(), { suit: old, suited: '00000000' });
    const a = await sent(kv, async () => ({ suit: null })); await yes(); expect(kv7()).toMatchObject({ suit: old, suited: a.v }); expect(needsSuit(kv7())).toBe(false);
    Object.assign(kv7(), { suited: '00000000' }); expect(needsSuit(kv7())).toBe(true);
    const link = tokenOf(await cmd('garage', admin, { action: 'drop' })), suit = await pics(link, a.v);
    expect((await post('drawn', link, { cars: [{ id: 'kv-7', version: a.v, suit: suit.slice(1) }] })).saved).toEqual([]);
    expect((await post('drawn', link, { cars: [{ id: 'kv-7', version: a.v, suit }] })).saved).toEqual(['kv-7']); expect(kv7()).toMatchObject({ suit, suited: a.v });
  });
  it('is never taken from a one-off livery', async () => {
    const old = POSE_NAMES.map((p) => `${F}/pics/old-${p}.webp`); Object.assign(kv7(), { suit: old, suited: '00000000' });
    await sent({ team: 'KV Group', number: '7', type: 'special', round: '7', name: 'Gold' }, async (t, v) => ({ suit: await pics(t, v) })); await yes();
    expect(doc.cars.find((c) => c.label === 'Gold')!.suit).toBeUndefined(); expect(suitOf(d1, 'hips', () => true, doc.cars)).toBe(old[0]);
  });
  it('a suit with one driver\'s name on it stays with him', () => {
    const suit = (x: string) => POSE_NAMES.map((p) => `/${x}-${p}`), cars = [car('a', 'SKY CLAN eSPORTS', '15', { driver: 'Frederick Nicholls', suit: suit('new'), updated: '2026-12-28' })], sky = (name: string) => ({ name, team: 'SKY CLAN eSPORTS', league: 'L1' });
    expect(suitOf(sky('Frederick Nicholls'), 'fist', () => true, cars)).toBe('/new-fist'); expect(suitOf(sky('Mason Clark'), 'fist', () => true, cars)).toBe('/drivers/mason-clark-fist.webp'); expect(suitOf(sky('Jettz Logimi'), 'fist', () => true, cars)).toBe('/drivers/team-sky-clan-esports-fist.webp');
  });
  it('what draws it is private: only upload links get it, and only an administrator can send it', async () => {
    const mine = tokenOf(await cmd('livery', mgr, kv)), link = tokenOf(await cmd('garage', admin, { action: 'drop' })), head = bytes(JSON.stringify({ v: 1, poses: Object.fromEntries(POSE_NAMES.map((p) => [p, {}])) })), kit = new Uint8Array(4 + head.length); new DataView(kit.buffer).setUint32(0, head.length, true); kit.set(head, 4);
    blobs.clear(); expect((await call('info', link)).suits).toBe(false); expect((await call('suits', mine)).error).toMatch(/No race suits/);
    expect((await call('suits', mine, { method: 'PUT', body: kit })).error).toBeTruthy(); expect((await call('suits', link, { method: 'PUT', body: bytes('nonsense') })).error).toMatch(/isn't the race suits/); expect((await call('suits', 'x.y')).error).toMatch(/expired/);
    expect((await call('suits', link, { method: 'PUT', body: kit })).poses).toBe(7); expect((await call('info', link)).suits).toBe(true);
    const u = new URL('https://bot.test/up/suits'), r = await uploads(new Request(u, { headers: { authorization: `Bearer ${mine}` } }), u, d()); expect(new Uint8Array(await r.arrayBuffer())).toEqual(kit); expect(r.headers.get('cache-control')).toMatch(/private/);
  });
});

describe('the car drawn from the skin', () => {
  const art = async (token: string, version: string, n = VIEWS.length) => { const out: string[] = []; for (let k = 0; k < n; k++) out.push((await call(`picture?v=${version}`, token, { method: 'PUT', body: WEBP })).image); return out; };
  const sendWith = async (token: string, shots: (v: string) => Promise<unknown>) => {
    const info = await call('info', token), up = await send(token, info.car), pic = await call(`picture?v=${up.version}`, token, { method: 'PUT', body: WEBP });
    expect((await post('submit', token, { version: up.version, image: pic.image, shots: await shots(up.version) })).ok).toBe(true);
    return up.version as string;
  };
  const approve = () => press(posts.at(-1).body.components[0].components[0].custom_id, admin);
  const dropLink = () => sign(d(), { mode: 'drop', id: 'x'.repeat(12), by: 'angel', name: 'angel', exp: Date.parse(clock) + 9e6 });

  it('goes on the approval card and, once approved, on the car', async () => {
    const t = tokenOf(await cmd('livery', mgr, kv)); let shots: string[] = []; const v = await sendWith(t, async (x) => (shots = await art(t, x)));
    const e = posts[0].body.embeds; expect(e[0].image.url).toBe(shots[0]); expect([e[1].image.url, e[2].image.url]).toEqual([shots[4], shots[5]]); expect(e.slice(0, 3).every((x: any) => x.url === e[0].url)).toBe(true);
    await approve(); const c = doc.cars.find((x) => x.id === 'kv-7')!; expect(c).toMatchObject({ shots, drawn: v, version: v }); expect(isDrawn(c)).toBe(true); expect(shot(c, 'top')).toBe(shots[5]);
    clock = '2026-12-30T22:45:00Z'; await sweep(d()); for (const x of shots) expect(files.has(x.slice(F.length + 1))).toBe(true);
  });
  it('keeps the old pictures, marked as old, when a browser could not draw it or sent the wrong ones', async () => {
    Object.assign(doc.cars[0], { shots: VIEWS.map((x) => `/cars/kv-7/${x}.webp`), drawn: '00000000' });
    for (const bad of [async () => undefined, async (v: string) => art(tokenOf(await cmd('livery', mgr, kv)), v, 3), async () => VIEWS.map((x) => `https://elsewhere.test/${x}.webp`)]) {
      clock = new Date(Date.parse(clock) + 60_000).toISOString(); const r = await cmd('livery', mgr, kv); expect(r.components[0].components[0].url.length).toBeLessThanOrEqual(512);
      const v = await sendWith(tokenOf(r), bad); expect(posts.at(-1).body.embeds[0].description).toMatch(/couldn't be drawn/); await approve();
      const c = doc.cars.find((x) => x.id === 'kv-7')!; expect(c.version).toBe(v); expect(c.shots![0]).toBe('/cars/kv-7/right.webp'); expect(isDrawn(c)).toBe(false);
    }
  });
  it('takes a set from an upload page that was opened before the empty car was added', async () => {
    const t = tokenOf(await cmd('livery', mgr, kv)), v = await sendWith(t, async (x) => art(t, x, VIEWS.length - 1)); await approve();
    const c = doc.cars.find((x) => x.id === 'kv-7')!; expect(c.drawn).toBe(v); expect(shot(c, 'right')).toBeTruthy(); expect(shot(c, 'empty')).toBeUndefined();
  });
  it('an administrator can draw a missing one later, but only for the livery it has now', async () => {
    const t = tokenOf(await cmd('livery', mgr, kv)), v = await sendWith(t, async () => undefined); await approve();
    const a = await dropLink(), shots = await art(a, v), n = saves.length;
    const u = new URL(`https://bot.test/up/skin?v=${v}`), got = await uploads(new Request(u, { headers: { authorization: `Bearer ${a}` } }), u, d()); expect((await readZip(await got.blob())).length).toBeGreaterThan(2);
    expect((await post('drawn', a, { cars: [{ id: 'kv-7', version: '00000000', shots }] })).saved).toEqual([]); expect(saves).toHaveLength(n);
    expect((await post('drawn', a, { cars: [{ id: 'kv-7', version: v, shots }] })).saved).toEqual(['kv-7']); expect(doc.cars.find((x) => x.id === 'kv-7')).toMatchObject({ shots, drawn: v });
    expect((await post('drawn', t, { cars: [] })).error).toBeTruthy(); expect((await call(`skin?v=${v}`, t)).error).toBeTruthy();
  });
  it('the car shapes go in by an admin link, come out for any upload link, and never without one', async () => {
    const a = await dropLink(), t = tokenOf(await cmd('livery', mgr, kv)), at = 'car?l=L1&b=0a1b2c3d&n=', raw = async (path: string, token: string) => { const u = new URL(`https://bot.test/up/${path}`); return uploads(new Request(u, { headers: { authorization: `Bearer ${token}` } }), u, d()); };
    expect((await call('car?l=L1', t)).status).toBe(404); expect((await call(`${at}1`, t, { method: 'PUT', body: WEBP })).error).toBeTruthy();
    await call(`${at}1`, a, { method: 'PUT', body: WEBP }); expect((await post('carset', a, { l: 'L1', build: '0a1b2c3d', of: 2 })).error).toMatch(/Part 2 of 2 is missing/); expect((await call('car?l=L1', t)).status).toBe(404);
    await call(`${at}2`, a, { method: 'PUT', body: PIC }); expect((await post('carset', a, { l: 'L1', build: '0a1b2c3d', of: 2 })).ok).toBe(true);
    expect(await call('car?l=L1', t)).toMatchObject({ build: '0a1b2c3d', of: 2 }); expect(new Uint8Array(await (await raw(`${at}2`, t)).arrayBuffer())).toEqual(PIC); expect((await raw(`${at}2`, 'nope')).status).toBe(403); expect((await raw(`${at}3`, t)).status).toBe(404);
  });
});

describe('the Thursday deadline (3.8)', () => {
  it('holds a late livery until the round has been run, then puts it in by itself', async () => {
    clock = '2027-01-07T23:58:00Z'; const r = await cmd('livery', mgr, kv); expect(r.content).not.toMatch(/3\.8/);
    clock = '2027-01-08T00:01:00Z'; expect((await cmd('livery', mgr, kv)).content).toMatch(/Thursday before the round \(3\.8\), so this one takes effect after Round 7/);
    expect((await submit(tokenOf(r))).r.ok).toBe(true); expect(posts[0].body.embeds[0].description).toMatch(/Late for Round 7 \(3\.8\)/);
    const ok = await press(posts[0].body.components[0].components[0].custom_id, admin);
    expect(ok.embeds[0].footer.text).toMatch(/Approved by angel\. It goes in after Round 7/); expect(saves).toHaveLength(0); expect(dms[0].body.content).toMatch(/after that round/);
    clock = '2027-01-08T22:45:00Z'; await sweep(d()); expect(saves).toHaveLength(0);
    clock = '2027-01-09T22:45:00Z'; expect(await sweep(d())).toMatch(/put in 1 late/);
    expect(saves).toHaveLength(1); expect(doc.cars.find((c) => c.id === 'kv-7')!.version).not.toBe('00000000'); expect(dms).toHaveLength(2);
    clock = '2027-01-10T22:45:00Z'; await sweep(d()); expect(saves).toHaveLength(1);
  });
  it('goes straight in when it was sent in time, even if it is approved later', async () => {
    clock = '2027-01-07T20:00:00Z'; await submit(tokenOf(await cmd('livery', mgr, kv)));
    clock = '2027-01-08T10:00:00Z'; await press(posts[0].body.components[0].components[0].custom_id, admin); expect(saves).toHaveLength(1);
  });
  it('refuses a special for a round it is too late for, but not for a later one or from an administrator', async () => {
    clock = '2027-01-08T10:00:00Z'; const sp = { ...kv, type: 'special', round: 7 };
    expect((await cmd('livery', mgr, sp)).content).toMatch(/too late for a Round 7 special/);
    expect((await cmd('livery', mgr, { ...sp, round: 8 })).components).toBeTruthy();
    const z = await submit(tokenOf(await cmd('livery', admin, sp))); expect(z.r).toMatchObject({ ok: true }); await press(posts[0].body.components[0].components[0].custom_id, admin); expect(doc.rounds['7'].specials).toHaveLength(1);
  });
});

describe('which car it is', () => {
  const at = (o: any, team = 'KV Group', admin = false, league: 'L1' | 'L2' = 'L1') => aim(doc, team, league, { type: 'season', ...o }, '2026-12-22', admin) as any;
  it('keeps numbers to the team, and to two season cars', () => {
    expect(at({ number: '12' }).error).toMatch(/#7 and #90/); expect(at({ number: '12' }, 'KV Group', true).car.id).toBe('kv-group-12');
    expect(at({ number: '7' }, 'Manthex').error).toMatch(/KV Group already run number 7/); expect(at({ number: 'seven' }).error).toMatch(/isn't a car number/);
    expect(at({ number: '0', type: 'reserve' }, 'Manthex').car.number).toBe('00');
    expect(at({ number: '5' }, 'Redwing Racing', false, 'L2')).toMatchObject({ replaces: 'redwing-car', car: { number: '5', folder: 'RW blank' } });
    expect(at({ number: '7', type: 'special' }).error).toMatch(/Pick the round/); expect(at({ number: '7', type: 'special', round: 2 }).error).toMatch(/already been run/);
    expect(at({ number: '7', type: 'special', round: 7 }).car.label).toBe('Indianapolis special');
  });
  it('is for managers and administrators only', async () => {
    expect((await cmd('livery', who('x'), kv)).content).toMatch(/Only team managers/); expect((await cmd('livery', mgr, { ...kv, team: 'Nope' })).content).toMatch(/not a registered team/);
    for (const c of ['track', 'garage']) expect((await cmd(c, mgr, { action: 'drop' })).content).toMatch(/Only administrators/);
  });
});

describe('what counts as a skin', () => {
  it('finds it at any depth, picks the outermost folder, and drops working files', async () => {
    const s = findSkins([item('a/content/cars/x/skins/Red/livery.png', 'x'), item('a/content/cars/x/skins/Red/extra/preview.jpg', 'x'), item('a/content/cars/x/skins/Red/car.PSD', 'x'), item('a/content/cars/x/skins/Blue/b.dds', 'x'), item('a/content/cars/x/skins/Blue/ui_skin.json', '{}'), item('a/readme.txt', 'x')]);
    expect(s.map((x) => [x.name, x.files.map((f) => f.path)])).toEqual([['Red', ['livery.png', 'extra/preview.jpg']], ['Blue', ['b.dds', 'ui_skin.json']]]);
    expect(findSkins([item('body.dds', 'x')])[0].files[0].path).toBe('body.dds'); expect(findSkins([item('a/readme.txt', 'x')])).toEqual([]);
  });
  it('mends the info file, leaves programs out, and makes a zip other tools open', async () => {
    const c = doc.cars[0], s = skin([item('My Skin/run.exe', 'MZ')]); s.files = s.files.map((f) => (f.path === 'ui_skin.json' ? item(f.path, '{ "country": \n "team": }') : f));
    const p = await packSkin(s, c); expect(p.fixed.join()).toMatch(/was broken/); expect(p.left).toEqual(['run.exe']); expect(problem(p.list, p.blob.size, c.car, c.folder)).toBeNull();
    const f = join(mkdtempSync(join(tmpdir(), 'sk')), 'a.zip'); writeFileSync(f, new Uint8Array(await p.blob.arrayBuffer()));
    const seen = JSON.parse(execFileSync('python3', ['-c', 'import zipfile,sys,json\nz=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None\nprint(json.dumps({n:len(z.read(n)) for n in z.namelist()}))', f]).toString());
    expect(seen).toMatchObject({ [`content/cars/${L1}/skins/KV_7_PST/body.dds`]: 25000, [`content/cars/${L1}/skins/KV_7_PST/extension/ext.ini`]: 3 });
    const back = await readZip(p.blob); expect(new TextDecoder().decode(await back.find((x) => x.path.endsWith('ui_skin.json'))!.bytes())).toContain('"KV Group 7"');
    expect(entries(p.list)).toHaveLength(4);
  });
  it('takes a new picture in place of the old one', async () => {
    const p = await packSkin(skin(), doc.cars[0], { picture: new Uint8Array([0xff, 0xd8, 9]) }); const x = (await readZip(p.blob)).filter((f) => f.path.endsWith('preview.jpg'));
    expect(x).toHaveLength(1); expect([...(await x[0].bytes())]).toEqual([0xff, 0xd8, 9]);
  });
  it('the bot checks again, whatever the page says', async () => {
    const t = tokenOf(await cmd('livery', mgr, kv)), c = (await call('info', t)).car, noPic = skin(); noPic.files = noPic.files.filter((f) => f.path !== 'preview.jpg');
    expect((await send(t, c, noPic)).error).toMatch(/no preview\.jpg/); expect((await send(t, { ...c, folder: 'OLD kv-90' })).error).toMatch(/not laid out/); expect((await send(t, { ...c, car: 'other' })).error).toMatch(/not laid out/);
    // Says one thing, uploads another: thrown away.
    const p = await packSkin(skin(), c), q = await packSkin(skin([item('My Skin/more.dds', 'z')]), c), a = await post('start', t, { size: p.blob.size, list: b64(p.list) });
    const part = await call('part?n=1', t, { method: 'PUT', body: await q.blob.arrayBuffer(), headers: { 'x-ticket': a.ticket, 'content-length': String(q.blob.size) } });
    expect((await post('finish', t, { ticket: a.ticket, parts: [part.part] })).error).toMatch(/didn't upload correctly/); expect(files.size).toBe(0);
    expect((await call('part?n=99', t, { method: 'PUT', body: 'x', headers: { 'x-ticket': a.ticket, 'content-length': '1' } })).status).toBe(403);
    expect((await post('submit', t, { version: a.version, image: `${F}/pics/x` })).error).toMatch(/didn't finish/);
    expect((await call(`picture?v=${a.version}`, t, { method: 'PUT', body: '<svg/>' })).error).toMatch(/can't be used/); expect((await post('drop', t, { cars: [] })).status).toBe(404);
  });
  it('stops before the free storage runs out', async () => {
    files.set('skins/x.zip', { b: { length: 8_999_999_990 } as any, at: 0 }); const t = tokenOf(await cmd('livery', mgr, kv));
    expect(await send(t, (await call('info', t)).car)).toMatchObject({ status: 507 });
  });
});

describe('administrators', () => {
  it('the skins drop fills in many cars with one save, and carries on where it stopped', async () => {
    const t = tokenOf(await cmd('garage', admin, { action: 'drop' })), { cars } = await call('info', t), sent = [];
    const plain = skin(); plain.files = plain.files.filter((f) => f.path !== 'preview.jpg'); // no picture is fine here
    for (const c of cars.slice(0, 3)) sent.push({ id: c.id, version: (await send(t, c, plain, c.id)).version });
    expect((await send(t, cars[0], plain, cars[0].id)).have).toBe(true);
    expect(await post('drop', t, { cars: [...sent, { id: 'kv-7', version: sent[1].version }, { id: 'nope', version: '12345678' }] })).toMatchObject({ saved: ['kv-7', 'kv-90', 'manthex-37'], bad: ['kv-7', 'nope'] });
    expect(saves).toEqual(['Garage: 3 skins uploaded by angel']); expect(doc.cars[0]).toMatchObject({ version: sent[0].version, ready: true, image: '/garage/kv-7.webp' });
  });
  it('/track, /garage post and remove', async () => {
    await cmd('track', admin, { round: 7, link: 'https://x.test/indy', note: 'v1.2' }); expect(doc.rounds['7'].track).toEqual({ name: 'Indianapolis', url: 'https://x.test/indy', note: 'v1.2' });
    expect((await cmd('track', admin, { round: 7, link: 'javascript:1' })).content).toMatch(/https/);
    await cmd('garage', admin, { action: 'post' }); expect(posts[0].c).toBe('content'); expect(store.get('garage:post')).toBe('t9');
    doc.rounds['7'].specials = ['kv-7']; await cmd('garage', admin, { action: 'remove', car: 'kv-7' }); expect(doc.cars.some((c) => c.id === 'kv-7')).toBe(false); expect(doc.rounds['7'].specials).toEqual([]);
    const auto: any = await handle({ type: 4, token: '', member: admin, data: { name: 'garage', options: [{ name: 'car', type: 3, value: 'manth', focused: true }] } } as any, d()); expect(auto.data.choices.map((c: any) => c.value)).toEqual(['manthex-37', 'mx-00']);
  });
  it('the daily clean-up only removes what nothing uses', async () => {
    await submit(tokenOf(await cmd('livery', mgr, kv))); const waiting = [...files.keys()];
    for (const k of ['skins/00000000.zip', 'skins/deadbeef.zip', 'pics/old-1.webp']) files.set(k, { b: new Uint8Array(1), at: Date.parse(clock) });
    expect(await sweep(d())).toMatch(/deleted 0/); clock = '2026-12-25T12:00:00Z'; expect(await sweep(d())).toMatch(/deleted 2/);
    expect([...files.keys()]).toEqual([...waiting, 'skins/00000000.zip']);
  });
});
it('upload links are signed with a key only the bot has', async () => { const x: any = { mode: 'drop', id: 'a', by: 'a', name: 'a', exp: 9e15 }; expect((await call('info', await sign({ ...d(), secret: 'other' }, x))).status).toBe(403); });

describe('helmets', () => {
  const lids = async (token: string, version: string) => Promise.all([1, 2, 3].map(async () => (await call(`picture?v=${version}`, token, { method: 'PUT', body: WEBP })).image));
  const sendIn = async (helmet: (t: string, v: string) => Promise<unknown>, o: any = kv) => {
    const t = tokenOf(await cmd('livery', mgr, o)), up = await send(t, (await call('info', t)).car), pic = await call(`picture?v=${up.version}`, t, { method: 'PUT', body: WEBP });
    expect((await post('submit', t, { version: up.version, image: pic.image, helmet: await helmet(t, up.version), driver: ' James  *Knox* ' })).ok).toBe(true);
    return press(posts.at(-1).body.components[0].components[0].custom_id, admin);
  };
  const now = () => doc.cars.find((c) => c.id === 'kv-7')!;
  beforeEach(() => { now().helmet = ['/helmets/old-l.webp', '/helmets/old-r.webp', '/helmets/old-s.webp']; });
  it('stay out of the upload link, but a car whose new one could not be drawn keeps its own', async () => {
    Object.assign(now(), { helmet: ['l', 'r', 's'].map((x) => `https://files.afoleague.uk/pics/0795d019-1B4itPGcOnu${x}.webp`), driver: 'Nico Zeilinger' }); const { helmet } = now();
    expect((await call('info', tokenOf(await cmd('livery', mgr, kv)))).car).toEqual({ id: 'kv-7', league: 'L1', team: 'KV Group', number: '7', kind: 'season', folder: 'KV_7_PST', car: L1 });
    await sendIn(async () => undefined); expect(now()).toMatchObject({ helmet, driver: 'Nico Zeilinger' }); expect(now().version).not.toBe('00000000');
  });
  it('arrive with the livery once an administrator, who sees it on the card, approves', async () => {
    let made: string[] = [];
    await sendIn(async (t, v) => (made = await lids(t, v)));
    expect(posts[0].body.embeds[1].image.url).toBe(made[0]); expect(now().helmet).toEqual(made); expect(now().driver).toBe('James Knox'); expect(posts[0].body.embeds[1].description).toBe("The helmet for James Knox's page.");
    clock = '2026-12-30T12:00:00Z'; await sweep(d()); for (const m of made) expect(files.has(m.slice(F.length + 1))).toBe(true);
  });
  it('go when a skin has none, and stay when one could not be drawn or was tampered with', async () => {
    await sendIn(async () => undefined); expect(now().helmet![0]).toBe('/helmets/old-l.webp'); expect(posts[0].body.embeds).toHaveLength(1);
    await sendIn(async () => ['https://evil.test/a.webp', 'x', 'y']); expect(now().helmet![0]).toBe('/helmets/old-l.webp');
    await sendIn(async () => null); expect(now().helmet).toBeUndefined(); expect(now().driver).toBeUndefined();
  });
  it('from a one-off livery stay with that livery, and need a name', async () => {
    await sendIn(lids, { ...kv, type: 'special', round: 7 }); expect(doc.cars.at(-1)).toMatchObject({ kind: 'special', driver: 'James Knox' }); expect(doc.cars.at(-1)!.helmet).toHaveLength(3); expect(now().helmet![0]).toBe('/helmets/old-l.webp');
  });
  it('shapes only go to people with an upload link, and only an administrator can set them', async () => {
    const shapes = { v: 1, models: { a: [['m', 'paint']] }, mesh: { m: {} } }, m = tokenOf(await cmd('livery', mgr, kv)), a = tokenOf(await cmd('garage', admin, { action: 'drop' }));
    expect((await call('shapes', m)).status).toBe(404); expect((await post('shapes', m, shapes)).status).toBe(404); expect((await post('shapes', a, { x: 1 })).error).toMatch(/isn't the helmet/);
    expect(await post('shapes', a, shapes)).toMatchObject({ helmets: 1 }); expect((await call('shapes', m)).models).toEqual(shapes.models); expect((await call('shapes', 'x.y')).status).toBe(403);
  });
});
