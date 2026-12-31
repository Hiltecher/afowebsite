// Joins several zip files into one without unpacking them: the packed files are copied as they are,
// and one new file list is written at the end. Used by the bot's Worker to send a driver just the skins they picked.

export type Part = { key: string; size: number };
/** What we need to know about a zip: its file list, and where that list starts (everything before it is copied). */
export type Listing = { key: string; dataEnd: number; count: number; list: Uint8Array };

const END = 0x06054b50, ENTRY = 0x02014b50;
/** A plain zip can't go past 4 GB, so stop short of it. */
export const MAX_PACK = 4_000_000_000;
/** The end record is 22 bytes plus an optional comment. Reading this much from the end always covers it. */
export const TAIL = 65_557;

/** Find the file list from the last bytes of a zip. */
export function findList(tail: Uint8Array): { offset: number; length: number; count: number } {
  const v = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  for (let i = tail.length - 22; i >= 0; i--) {
    if (v.getUint32(i, true) !== END) continue;
    const count = v.getUint16(i + 10, true), length = v.getUint32(i + 12, true), offset = v.getUint32(i + 16, true);
    if (count === 0xffff || offset === 0xffffffff) throw new Error('This zip is too large to join.');
    return { offset, length, count };
  }
  throw new Error('This is not a zip file.');
}

export type Entry = { name: string; crc: number; size: number; packed: number; method: number; at: number };
/** What a zip's file list says about each file. */
export function entries(list: Uint8Array): Entry[] {
  const v = new DataView(list.buffer, list.byteOffset, list.byteLength), out: Entry[] = [];
  for (let p = 0; p + 46 <= list.length && v.getUint32(p, true) === ENTRY;) {
    const n = v.getUint16(p + 28, true);
    out.push({
      name: new TextDecoder().decode(list.subarray(p + 46, p + 46 + n)), crc: v.getUint32(p + 16, true), size: v.getUint32(p + 24, true),
      packed: v.getUint32(p + 20, true), method: v.getUint16(p + 10, true), at: v.getUint32(p + 42, true),
    });
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}

/** The end of the joined zip: every file list, with each file's position moved to where it now sits. */
export function joinLists(parts: Listing[]): { tail: Uint8Array; total: number } {
  const listBytes = parts.reduce((n, p) => n + p.list.length, 0), count = parts.reduce((n, p) => n + p.count, 0);
  const data = parts.reduce((n, p) => n + p.dataEnd, 0), total = data + listBytes + 22;
  if (total > MAX_PACK || count >= 0xffff) throw new Error('That is too much for one download. Pick one league at a time.');
  const tail = new Uint8Array(listBytes + 22), v = new DataView(tail.buffer);
  let at = 0, base = 0;
  for (const p of parts) {
    tail.set(p.list, at);
    let q = at;
    for (let i = 0; i < p.count; i++) {
      if (v.getUint32(q, true) !== ENTRY) throw new Error(`The file list in ${p.key} is damaged.`);
      v.setUint32(q + 42, v.getUint32(q + 42, true) + base, true);
      q += 46 + v.getUint16(q + 28, true) + v.getUint16(q + 30, true) + v.getUint16(q + 32, true);
    }
    at += p.list.length;
    base += p.dataEnd;
  }
  v.setUint32(at, END, true);
  v.setUint16(at + 8, count, true);
  v.setUint16(at + 10, count, true);
  v.setUint32(at + 12, listBytes, true);
  v.setUint32(at + 16, data, true);
  return { tail, total };
}

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
/** What goes in front of a file in a zip, or its line in the file list (`at` is where the file starts). A fixed date, so the same files always pack the same. */
export function header(f: { name: string; crc: number; size: number; packed: number; method: number }, at?: number): Uint8Array {
  const name = new TextEncoder().encode(f.name), list = at !== undefined, extra = list ? 46 : 30, o = list ? 2 : 0, b = new Uint8Array(extra + name.length), v = new DataView(b.buffer);
  v.setUint32(0, list ? ENTRY : 0x04034b50, true);
  if (list) v.setUint16(4, 20, true);
  v.setUint16(4 + o, 20, true); v.setUint16(6 + o, 0x800, true); v.setUint16(8 + o, f.method, true); v.setUint16(12 + o, 0x5c21, true);
  v.setUint32(14 + o, f.crc, true); v.setUint32(18 + o, f.packed, true); v.setUint32(22 + o, f.size, true); v.setUint16(26 + o, name.length, true);
  if (list) v.setUint32(42, at!, true);
  b.set(name, extra);
  return b;
}
/** The last piece of a zip. */
export function ending(count: number, listBytes: number, dataEnd: number): Uint8Array {
  const v = new DataView(new ArrayBuffer(22));
  v.setUint32(0, END, true); v.setUint16(8, count, true); v.setUint16(10, count, true); v.setUint32(12, listBytes, true); v.setUint32(16, dataEnd, true);
  return new Uint8Array(v.buffer);
}

type Range = { offset: number; length: number };
/** A zip with some of its files left out: which stretches of it to copy, and their lines in the new file list, moved to where they now sit. */
export function without(l: Pick<Listing, 'list' | 'dataEnd'>, gone: (name: string) => boolean): { copy: Range[]; lines: Uint8Array[]; end: number } {
  const v = new DataView(l.list.buffer, l.list.byteOffset, l.list.byteLength), all: { at: number; line: Uint8Array; name: string }[] = [];
  for (let p = 0; p + 46 <= l.list.length && v.getUint32(p, true) === ENTRY;) {
    const n = v.getUint16(p + 28, true), size = 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    all.push({ at: v.getUint32(p + 42, true), line: l.list.slice(p, p + size), name: new TextDecoder().decode(l.list.subarray(p + 46, p + 46 + n)) }); p += size;
  }
  all.sort((a, b) => a.at - b.at);
  const copy: Range[] = [], lines: Uint8Array[] = [];
  let end = 0;
  for (const [i, e] of all.entries()) {
    const length = (all[i + 1]?.at ?? l.dataEnd) - e.at; // each file runs up to where the next one starts
    if (gone(e.name)) continue;
    const last = copy.at(-1);
    if (last && last.offset + last.length === e.at) last.length += length; else copy.push({ offset: e.at, length });
    new DataView(e.line.buffer).setUint32(42, end, true); lines.push(e.line); end += length;
  }
  return { copy, lines, end };
}
