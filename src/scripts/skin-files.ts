// Reads a dropped skin (folder or .zip) and packs it into a zip that Content Manager installs as it is. Runs in the browser.
import { entries, findList } from '../lib/pack';
import { ALLOWED, ext, JUNK, MAX_ZIP, rootOf } from '../lib/skin';

/** One file from a folder or a zip. `path` always uses forward slashes. */
export type Item = { path: string; bytes: () => Promise<Uint8Array> };
export type Skin = { name: string; files: Item[] };

const stream = async (b: Uint8Array | Blob, s: CompressionStream | DecompressionStream) => new Response((b instanceof Blob ? b : new Blob([b as BlobPart])).stream().pipeThrough(s as any)).blob();

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export async function readZip(file: Blob): Promise<Item[]> {
  const tail = new Uint8Array(await file.slice(Math.max(0, file.size - 65_557)).arrayBuffer()), at = findList(tail);
  const list = new Uint8Array(await file.slice(at.offset, at.offset + at.length).arrayBuffer());
  return entries(list).filter((e) => !e.name.endsWith('/')).map((e) => ({
    path: e.name.replace(/\\/g, '/'),
    bytes: async () => {
      const h = new DataView(await file.slice(e.at, e.at + 30).arrayBuffer()), start = e.at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
      const data = file.slice(start, start + e.packed);
      if (e.method !== 0 && e.method !== 8) throw new Error('That zip uses a format this page can\'t open. Unzip it and drop the folder instead.');
      const out = new Uint8Array(await (e.method === 8 ? await stream(data, new DecompressionStream('deflate-raw')) : data).arrayBuffer());
      if (out.length !== e.size || crc32(out) !== e.crc) throw new Error(`${e.name.split('/').pop()} is damaged inside that zip.`);
      return out;
    },
  }));
}

/** Everything inside dropped folders. `enter` can stop it walking into folders that don't matter. */
export async function readDrop(entry: any, enter: (path: string) => boolean = () => true, base = ''): Promise<Item[]> {
  const path = base + entry.name;
  if (entry.isFile) return [{ path, bytes: async () => new Uint8Array(await (await new Promise<File>((ok, no) => entry.file(ok, no))).arrayBuffer()) }];
  if (!enter(path)) return [];
  const reader = entry.createReader(), out: Item[] = [];
  for (;;) { // the browser hands over at most 100 names at a time
    const some: any[] = await new Promise((ok, no) => reader.readEntries(ok, no));
    if (!some.length) return out;
    for (const e of some) out.push(...await readDrop(e, enter, `${path}/`));
  }
}
export const readPicked = (files: Iterable<File>): Item[] => [...files].map((f) => ({ path: (f.webkitRelativePath || f.name).replace(/\\/g, '/'), bytes: async () => new Uint8Array(await f.arrayBuffer()) }));

/** Find the skins among some files: a skin is the folder that directly holds ui_skin.json, preview.jpg or livery.png, or failing that, textures. */
export function findSkins(items: Item[]): Skin[] {
  const useful = items.filter((x) => !JUNK.test(x.path)), dir = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
  const by = (test: (n: string) => boolean) => [...new Set(useful.filter((x) => test(x.path.slice(x.path.lastIndexOf('/') + 1).toLowerCase())).map((x) => dir(x.path)))];
  let dirs = by((n) => ['ui_skin.json', 'preview.jpg', 'livery.png'].includes(n));
  if (!dirs.length) dirs = by((n) => n.endsWith('.dds'));
  dirs = dirs.filter((a) => !dirs.some((b) => b !== a && (b === '' || a.startsWith(`${b}/`)))); // the outermost
  return dirs.map((r) => ({ name: r.split('/').pop() || 'skin', files: useful.filter((x) => r === '' || x.path.startsWith(`${r}/`)).map((x) => ({ ...x, path: r === '' ? x.path : x.path.slice(r.length + 1) })) }));
}

export type Packed = { blob: Blob; list: Uint8Array; picture: Uint8Array | null; /** The driver named in the skin's info file. */ driver: string; fixed: string[]; left: string[] };
/** Pack a skin as content/cars/<car>/skins/<folder>/…, mending what can be mended. */
export async function packSkin(skin: Skin, car: { car: string; folder: string; team: string; number: string }, opts: { picture?: Uint8Array; progress?: (share: number) => void } = {}): Promise<Packed> {
  const root = rootOf(car.car, car.folder), fixed: string[] = [], left: string[] = [], out: BlobPart[] = [], heads: Uint8Array[] = [], enc = new TextEncoder();
  let at = 0, picture: Uint8Array | null = null, sawInfo = false, driver = '';
  const add = async (path: string, data: Uint8Array) => {
    const name = enc.encode(root + path), crc = crc32(data), small = await stream(data, new CompressionStream('deflate-raw'));
    const store = small.size >= data.length, body = store ? new Blob([data as BlobPart]) : small;
    const head = (sig: number, extra: number) => {
      const b = new Uint8Array(extra + name.length), v = new DataView(b.buffer), o = extra === 46 ? 2 : 0;
      v.setUint32(0, sig, true);
      if (o) v.setUint16(4, 20, true);
      v.setUint16(4 + o, 20, true); v.setUint16(6 + o, 0x800, true); v.setUint16(8 + o, store ? 0 : 8, true); v.setUint16(12 + o, 0x5c21, true); // a fixed date, so the same skin always packs the same
      v.setUint32(14 + o, crc, true); v.setUint32(18 + o, body.size, true); v.setUint32(22 + o, data.length, true); v.setUint16(26 + o, name.length, true);
      if (o) v.setUint32(42, at, true);
      b.set(name, extra);
      return b;
    };
    out.push(head(0x04034b50, 30), body);
    heads.push(head(0x02014b50, 46));
    at += 30 + name.length + body.size;
    if (at > MAX_ZIP) throw new Error(`That skin is over ${MAX_ZIP / 1e6} MB even when zipped. Use smaller textures.`);
  };
  const files = [...skin.files].sort((a, b) => (a.path < b.path ? -1 : 1));
  for (const [k, f] of files.entries()) {
    opts.progress?.(k / files.length);
    const low = f.path.toLowerCase();
    if (!ALLOWED.includes(ext(low))) { left.push(f.path); continue; }
    if (low === 'preview.jpg' && opts.picture) continue;
    let data = await f.bytes(), path = f.path;
    if (low === 'preview.jpg') { picture = data; path = low; }
    if (low === 'ui_skin.json') {
      sawInfo = true; path = low;
      try { const x = JSON.parse(new TextDecoder().decode(data).replace(/^\uFEFF/, '')); if (typeof x !== 'object') throw 0; driver = String(x?.drivername ?? '').trim(); } catch { data = info(car); fixed.push('The skin\'s info file (ui_skin.json) was broken, so it was rewritten.'); }
    }
    await add(path, data);
  }
  if (!sawInfo) { await add('ui_skin.json', info(car)); fixed.push('The skin had no info file (ui_skin.json), so one was made.'); }
  if (opts.picture) { picture = opts.picture; await add('preview.jpg', picture); }
  const size = heads.reduce((n, h) => n + h.length, 0), list = new Uint8Array(size), end = new DataView(new ArrayBuffer(22));
  heads.reduce((n, h) => { list.set(h, n); return n + h.length; }, 0);
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, heads.length, true); end.setUint16(10, heads.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  opts.progress?.(1);
  return { blob: new Blob([...out, list as BlobPart, end.buffer]), list, picture, driver, fixed, left };
}
const info = (c: { team: string; number: string }) => new TextEncoder().encode(JSON.stringify({ skinname: `${c.team} ${c.number}`.trim(), drivername: '', country: '', team: c.team, number: c.number, priority: 0 }, null, 2));
