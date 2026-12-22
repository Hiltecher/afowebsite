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
