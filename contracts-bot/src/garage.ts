// Skin downloads for the Garage page: GET /pack?v=<version>-<version> sends the chosen skins as one zip.
// The skins are public in the afo-liveries bucket already (files.afoleague.uk); this only joins them.
import { findList, joinLists, TAIL, type Listing } from '../../src/lib/pack';

/** The parts of an R2 bucket used by the Garage, so tests can stand in for it. */
type Stored = { size: number; body: ReadableStream<Uint8Array>; arrayBuffer(): Promise<ArrayBuffer> };
type Part = { partNumber: number; etag: string };
type Meta = { httpMetadata?: { contentType?: string; cacheControl?: string; contentDisposition?: string } };
export type Bucket = {
  get(key: string, opts?: { range: { suffix: number } | { offset: number; length: number } }): Promise<Stored | null>;
  head(key: string): Promise<{ size: number } | null>;
  put(key: string, body: string | Uint8Array | ReadableStream, opts?: Meta): Promise<unknown>;
  delete(keys: string | string[]): Promise<void>;
  list(opts: { cursor?: string }): Promise<{ objects: { key: string; size: number; uploaded: Date }[]; truncated: boolean; cursor?: string }>;
  createMultipartUpload(key: string, opts?: Meta): Promise<{ key: string; uploadId: string }>;
  resumeMultipartUpload(key: string, uploadId: string): { uploadPart(n: number, body: ReadableStream): Promise<Part>; complete(parts: Part[]): Promise<unknown> };
};
const MAX_FILES = 120;
const no = (status: number, message: string) => new Response(message, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

export async function listing(bucket: Bucket, key: string): Promise<(Listing & { size: number }) | null> {
  const end = await bucket.get(key, { range: { suffix: TAIL } });
  if (!end) return null;
  const tail = new Uint8Array(await end.arrayBuffer()), at = findList(tail), from = at.offset - (end.size - tail.length);
  if (from >= 0) return { key, size: end.size, dataEnd: at.offset, count: at.count, list: tail.slice(from, from + at.length) };
  const rest = await bucket.get(key, { range: { offset: at.offset, length: at.length } }); // a very long file list
  return rest && { key, size: end.size, dataEnd: at.offset, count: at.count, list: new Uint8Array(await rest.arrayBuffer()) };
}

export async function pack(url: URL, bucket: Bucket | undefined, defer: (p: Promise<unknown>) => void, head = false): Promise<Response> {
  if (!bucket) return no(503, 'Skin downloads are not set up yet.');
  const files = [...new Set((url.searchParams.get('v') ?? '').split('-').filter(Boolean))];
  if (!files.length || files.length > MAX_FILES || !files.every((f) => /^[0-9a-f]{8}$/.test(f))) return no(400, 'Pick your cars on the Garage page first: https://afoleague.uk/garage');
  const found: (Listing | null)[] = [];
  for (let i = 0; i < files.length; i += 6) found.push(...await Promise.all(files.slice(i, i + 6).map((f) => listing(bucket, `skins/${f}.zip`))));
  if (found.some((x) => !x)) return no(404, 'One of those skins has just been replaced. Refresh the Garage page and try again.');
  const parts = found as Listing[];
  let end: { tail: Uint8Array; total: number };
  try { end = joinLists(parts); } catch (e: any) { return no(413, String(e.message)); }

  const headers = {
    'content-type': 'application/zip', 'content-length': String(end.total), 'cache-control': 'no-store', 'accept-ranges': 'none',
    'content-disposition': `attachment; filename="AFO-skins-${parts.length}-car${parts.length === 1 ? '' : 's'}.zip"`,
  };
  if (head) return new Response(null, { headers });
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
  return new Response(readable, { headers });
}
