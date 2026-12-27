import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pack, type Bucket } from '../contracts-bot/src/garage';
import { CARS } from '../src/lib/skin';
import { carsFor, garage, needed, teamCars } from '../src/lib/garage';
import { existsSync } from 'node:fs';
import season from '../src/data/season5.json';
import rules from '../src/data/contract-rules.json';
import { entries, findList, joinLists } from '../src/lib/pack';

const py = (code: string, ...a: string[]) => execFileSync('python3', ['-c', code, ...a], { maxBuffer: 1 << 28 });
/** A real zip, made by Python: `n` files under content/cars/x/skins/<name>/. */
const zip = (name: string, n = 3, comment = '') => new Uint8Array(py(`
import zipfile,io,sys
b=io.BytesIO();z=zipfile.ZipFile(b,'w',zipfile.ZIP_DEFLATED)
for i in range(int(sys.argv[2])): z.writestr(f'content/cars/x/skins/{sys.argv[1]}/file{i}.dds',(sys.argv[1]+str(i))*500)
z.comment=sys.argv[3].encode();z.close();sys.stdout.buffer.write(b.getvalue())`, name, String(n), comment));
const bucket = (o: Record<string, Uint8Array>, gets: string[] = []) => ({ get: async (k: string, { range }: any) => {
  const b = o[k]; if (!b) return null; gets.push(k);
  const s = 'suffix' in range ? b.slice(Math.max(0, b.length - range.suffix)) : b.slice(range.offset, range.offset + range.length);
  return { size: b.length, body: new Blob([s]).stream() as any, arrayBuffer: async () => s.buffer as ArrayBuffer };
} }) as unknown as Bucket;
const get = (f: string, b?: Bucket) => pack(new URL(`https://x/pack?v=${f}`), b, () => {});
const check = (bytes: Uint8Array) => {
  const f = join(mkdtempSync(join(tmpdir(), 'pk')), 'a.zip'); writeFileSync(f, bytes);
  return JSON.parse(py(`import zipfile,sys,json
z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None
print(json.dumps({n:z.read(n).decode()[:12] for n in z.namelist()}))`, f).toString());
};

describe('joining skins into one download', () => {
  const store = { 'skins/aaaaaaa2.zip': zip('AERON 2'), 'skins/bbbbbbb7.zip': zip('KV', 4, 'made by a team'), 'skins/cccccccc.zip': zip('BIG', 1500) };
  it('makes a zip that opens, with every file intact', async () => {
    const r = await get('aaaaaaa2-bbbbbbb7-cccccccc', bucket(store)), b = new Uint8Array(await r.arrayBuffer());
    expect(r.headers.get('content-length')).toBe(String(b.length));
    expect(r.headers.get('content-disposition')).toContain('AFO-skins-3-cars.zip');
    const files = check(b);
    expect(Object.keys(files)).toHaveLength(1507);
    expect(files['content/cars/x/skins/KV/file3.dds']).toBe('KV3KV3KV3KV3');
    expect(files['content/cars/x/skins/BIG/file1499.dds']).toBe('BIG1499BIG14');
  });
  it('sends a file once however often it is asked for', async () => {
    const r = await get('bbbbbbb7-bbbbbbb7', bucket(store)); expect(Object.keys(check(new Uint8Array(await r.arrayBuffer())))).toHaveLength(4);
  });
  it('refuses anything that is not a skin on the list', async () => {
    for (const f of ['', '../secret', 'a/b', 'AAAAAAA2', 'aaaaaaa2,bbbbbbb7', Array.from({ length: 121 }, (_, i) => String(10000000 + i)).join('-')]) expect((await get(f, bucket(store))).status).toBe(400);
    const r = await get('bbbbbbb7-dddddddd', bucket(store)); expect(r.status).toBe(404); expect(await r.text()).toMatch(/Refresh/);
    expect((await get('bbbbbbb7')).status).toBe(503);
  });
  it('fails the download instead of sending half a zip', async () => {
    const gets: string[] = [], b = bucket(store, gets);
    const flaky = { get: async (k: string, o: any) => (gets.filter((x) => x === 'skins/bbbbbbb7.zip').length === 1 && k === 'skins/bbbbbbb7.zip' ? null : b.get(k, o)) } as unknown as Bucket;
    const r = await get('aaaaaaa2-bbbbbbb7', flaky); await expect(r.arrayBuffer()).rejects.toThrow();
  });
  it('says so when it is too big, or not a zip', () => {
    const p = { key: 'a', dataEnd: 2_500_000_000, count: 0, list: new Uint8Array() };
    expect(() => joinLists([p, p])).toThrow(/one league at a time/);
    expect(() => findList(new Uint8Array(100))).toThrow(/not a zip/);
    const z = store['skins/aaaaaaa2.zip'], l = findList(z); expect(entries(z.slice(l.offset, l.offset + l.length))[0].name).toBe('content/cars/x/skins/AERON 2/file0.dds');
  });
});

describe('garage.json', () => {
  it('has a season car for every team, named as on the site, with real files behind it', () => {
    const show = (t: string) => (season.displayNames as Record<string, string>)[t] ?? t;
    for (const t of (rules as any).teams) expect(teamCars(show(t.name)).filter((c) => c.kind === 'season' && c.league === t.league).length, t.name).toBeGreaterThan(0);
    for (const c of garage.cars) {
      expect(c.version, c.id).toMatch(/^[0-9a-f]{8}$/); expect(c.car).toBe(CARS[c.league]);
      expect(!c.image || c.image.startsWith(`${garage.files}/pics/`) || existsSync(`public${c.image}`), c.id).toBe(true);
    }
    for (const r of Object.values(garage.rounds)) for (const id of r.specials ?? []) expect(garage.cars.some((c) => c.id === id), id).toBe(true);
  });
  it('gives a round its season cars plus that round\'s specials only', () => {
    // Specials come in all season, so this goes by what the file says is for each round.
    for (const n of [6, 7, 9]) expect(needed('L1', n).filter((c) => c.kind === 'special').map((c) => c.id).sort()).toEqual(garage.cars.filter((c) => c.kind === 'special' && c.league === 'L1' && ((garage.rounds as any)[n]?.specials ?? []).includes(c.id)).map((c) => c.id).sort());
    expect(needed('L1', 6).filter((c) => c.kind === 'special')).toHaveLength(6);
  });
  it('puts each driver in the right car, whoever they are', () => {
    const f = (...a: Parameters<typeof carsFor>) => carsFor(...a).map((c) => c?.folder);
    expect(f('Camber Powerhouse', 'L1', 7, ['26', undefined])).toEqual(['Camber - Grossi - 26', 'Camber - Dunk - 11']);
    expect(f('Camber Powerhouse', 'L1', 7, ['36', '26'])).toEqual(['Camber - Dunk - 11', 'Camber - Grossi - 26']);
    expect(f('Banked GP', 'L1', 6, ['76', '65'])).toEqual(['BANKED LOTUS SRT - 76', 'BANKED LOTUS SRT - 65']);
    expect(f('K2 Vortex', 'L2', 7, ['26', '89'])).toEqual([undefined, 'S5 K2 FIRST VERSION']);
    expect(f('Nobody', 'L1', 7, ['1'])).toEqual([undefined]);
  });
});
