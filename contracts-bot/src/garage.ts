// Skin downloads for the Garage page: GET /pack?f=<file>,<file> sends the chosen skins as one zip.
// The skins are public in the afo-liveries bucket already (files.afoleague.uk); this only joins them.
import { findList, joinLists, TAIL, type Listing } from '../../src/lib/pack';

/** The parts of an R2 bucket used here, so tests can stand in for it. */
export type Bucket = { get(key: string, opts: { range: { suffix: number } | { offset: number; length: number } }): Promise<{ size: number; body: ReadableStream<Uint8Array>; arrayBuffer(): Promise<ArrayBuffer> } | null> };
const FILE = /^[a-z0-9-]{1,80}$/, MAX_FILES = 120;
const no = (status: number, message: string) => new Response(message, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

async function listing(bucket: Bucket, key: string): Promise<Listing | null> {
  const end = await bucket.get(key, { range: { suffix: TAIL } });
  if (!end) return null;
  const tail = new Uint8Array(await end.arrayBuffer()), at = findList(tail), from = at.offset - (end.size - tail.length);
  if (from >= 0) return { key, dataEnd: at.offset, count: at.count, list: tail.slice(from, from + at.length) };
  const rest = await bucket.get(key, { range: { offset: at.offset, length: at.length } }); // a very long file list
  return rest && { key, dataEnd: at.offset, count: at.count, list: new Uint8Array(await rest.arrayBuffer()) };
}

export async function pack(url: URL, bucket: Bucket | undefined, defer: (p: Promise<unknown>) => void): Promise<Response> {
  if (!bucket) return no(503, 'Skin downloads are not set up yet.');
  const files = [...new Set((url.searchParams.get('f') ?? '').split(',').filter(Boolean))];
  if (!files.length || files.length > MAX_FILES || !files.every((f) => FILE.test(f))) return no(400, 'Pick your cars on the Garage page first: https://afoleague.uk/garage');
  const found: (Listing | null)[] = [];
  for (let i = 0; i < files.length; i += 6) found.push(...await Promise.all(files.slice(i, i + 6).map((f) => listing(bucket, `skins/${f}.zip`))));
  if (found.some((x) => !x)) return no(404, 'One of those skins has just been replaced. Refresh the Garage page and try again.');
  const parts = found as Listing[];
  let end: { tail: Uint8Array; total: number };
  try { end = joinLists(parts); } catch (e: any) { return no(413, String(e.message)); }

  const { readable, writable } = typeof FixedLengthStream === 'undefined' ? new TransformStream<Uint8Array, Uint8Array>() : new FixedLengthStream(end.total);
  defer((async () => {
    try {
      for (const p of parts) {
        const o = await bucket.get(p.key, { range: { offset: 0, length: p.dataEnd } });
        if (!o) throw new Error(`${p.key} has gone`);
        await o.body.pipeTo(writable, { preventClose: true });
      }
      const w = writable.getWriter();
      await w.write(end.tail);
      await w.close();
    } catch (e) { await writable.abort(e).catch(() => {}); } // the driver cancelled, or a file went missing: the download fails rather than ending early
  })());
  return new Response(readable, { headers: {
    'content-type': 'application/zip', 'content-length': String(end.total), 'cache-control': 'no-store',
    'content-disposition': `attachment; filename="AFO-skins-${parts.length}-car${parts.length === 1 ? '' : 's'}.zip"`,
  } });
}
