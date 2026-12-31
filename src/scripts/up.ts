// Talking to the bot about skins: used by the upload page and by "Your helmet" in the Motorhome. Every call carries a signed key that says what it is for.
import type { Packed } from './skin-files';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const b64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
export type Uplink = ReturnType<typeof uplink>;
export function uplink(api: string, token: string) {
  const auth = { authorization: `Bearer ${token}` };
  /** Call the bot. A dropped connection is tried again; a clear "no" is not. */
  async function call(path: string, init: RequestInit = {}): Promise<any> {
    for (let tries = 0; ; tries++) {
      try {
        const r = await fetch(`${api}/up/${path}`, { ...init, headers: { ...auth, ...(init.headers ?? {}) } }), x = await r.json();
        if (r.ok) return x;
        if (r.status < 500 || r.status === 507 || r.status === 503 || tries >= 4) throw Object.assign(new Error(x.error ?? 'That didn\'t work.'), { final: true });
      } catch (e: any) { if (e.final) throw e; if (tries >= 4) throw new Error('The connection dropped. Check your internet and try again.'); }
      await wait(1000 * 2 ** tries);
    }
  }
  const post = (path: string, x: unknown) => call(path, { method: 'POST', body: JSON.stringify(x) });
  /** A file, told how far it is. */
  async function get(path: string, size = 0, progress: (share: number) => void = () => {}): Promise<Blob> {
    for (let tries = 0; ; tries++) {
      try {
        const r = await fetch(`${api}/up/${path}`, { headers: auth });
        if (!r.ok) throw Object.assign(new Error((await r.json().catch(() => ({}))).error ?? "That file didn't load."), { final: r.status < 500 });
        const all = size || Number(r.headers.get('content-length')) || 0; if (!all || !r.body) return await r.blob();
        const parts: Uint8Array[] = [], from = r.body.getReader(); let n = 0;
        for (;;) { const { done, value } = await from.read(); if (done) return new Blob(parts as BlobPart[]); parts.push(value); progress(Math.min(1, (n += value.length) / all)); }
      } catch (e: any) { if (e.final) throw e; if (tries >= 3) throw new Error('The connection dropped. Check your internet and try again.'); }
      await wait(1000 * 2 ** tries);
    }
  }
  /** Sends a zip in pieces. Gives back its version. */
  async function send(p: Pick<Packed, 'blob' | 'list'>, id: string | undefined, progress: (share: number) => void): Promise<string> {
    const s = await post('start', { id, size: p.blob.size, list: b64(p.list) });
    if (s.have) { progress(1); return s.version; }
    const parts: unknown[] = [];
    for (let n = 0; n * s.partSize < p.blob.size; n++) {
      parts.push((await call(`part?n=${n + 1}`, { method: 'PUT', headers: { 'x-ticket': s.ticket }, body: p.blob.slice(n * s.partSize, (n + 1) * s.partSize) })).part);
      progress(Math.min(1, ((n + 1) * s.partSize) / p.blob.size));
    }
    return (await post('finish', { id, ticket: s.ticket, parts })).version;
  }
  /** Pictures, one after the other. Gives back their addresses. */
  const pictures = async (made: Blob[], version: string) => { const out: string[] = []; for (const b of made) out.push((await call(`picture?v=${version}`, { method: 'PUT', body: b })).image); return out; };
  /** A league's car, for drawing it. Null when nobody has loaded it into the bot. */
  async function model(l: 'L1' | 'L2'): Promise<Blob | null> {
    const at = await call(`car?l=${l}`).catch(() => null);
    if (!at) return null;
    const parts: Blob[] = [];
    for (let n = 1; n <= at.of; n++) parts.push(await get(`car?l=${l}&b=${at.build}&n=${n}`).catch(() => { throw new Error('the car\'s shape didn\'t load'); }));
    return new Blob(parts);
  }
  return { call, post, get, send, pictures, model };
}
