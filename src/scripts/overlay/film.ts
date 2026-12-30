// A driver looking up at the camera. Two small see-through films, his body and his helmet, are read frame by frame and laid on top of each other before he comes on,
// so the helmet can never slip on his neck and nothing has to be decoded while it plays.
import { MOVES, type Film } from '../../lib/overlay/moves';

export type Frames = ImageBitmap[];
/** Played at the size of the body's film to save memory; the last frame, which stays, at full size. */
const W = MOVES.w, H = MOVES.h, SMALL = 0.84;
const soon = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('too slow')), ms))]);

async function open(url: string): Promise<HTMLVideoElement> {
  const r = await fetch(url); if (!r.ok) throw new Error(`no film at ${url}`);
  const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.playsInline = true; v.src = URL.createObjectURL(await r.blob());
  await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error(`can't read ${url}`)); }); return v;
}
const to = (v: HTMLVideoElement, i: number) => new Promise<void>((ok) => { v.onseeked = () => ok(); v.currentTime = (i + 0.5) / MOVES.fps; });
const shut = (v?: HTMLVideoElement) => { if (v) { URL.revokeObjectURL(v.src); v.removeAttribute('src'); v.load(); } };

/** Every frame with the helmet on, or nothing if it can't be read in time: then the still picture is shown. */
export async function frames(f: Film | undefined, most = 9000): Promise<Frames | null> {
  if (!f) return null;
  const out: Frames = []; let body: HTMLVideoElement | undefined, lid: HTMLVideoElement | undefined, over = false;
  try {
    return await soon((async () => {
      [body, lid] = await Promise.all([open(f.body), open(f.lid)]);
      const c = document.createElement('canvas'), g = c.getContext('2d')!, [w, h] = MOVES.lid, path = MOVES.at[f.move];
      for (let i = 0; i < path.length; i++) {
        const k = i < path.length - 1 ? SMALL : 1; if (c.width !== Math.round(W * k)) { c.width = Math.round(W * k); c.height = Math.round(H * k); g.setTransform(k, 0, 0, k, 0, 0); }
        await Promise.all([to(body, i), to(lid, i)]); if (over) throw new Error('given up');
        const [x, y] = path[i]; g.clearRect(0, 0, W, H); g.drawImage(body, 0, 0, W, H); g.drawImage(lid, x * W - w / 2, y * H - h / 2, w, h); out.push(await createImageBitmap(c));
      }
      return out;
    })(), most);
  } catch (e) { console.warn('Overlay: still picture instead of a film.', e); over = true; drop(out); return null; } finally { shut(body); shut(lid); }
}
/** Once he has looked up only the last frame is needed. */
const done = (f: Frames) => f.splice(0, f.length - 1).forEach((b) => b.close());
export const drop = (f?: Frames | null) => f?.splice(0).forEach((b) => b.close());

/** Shows the first frame and returns what plays the rest. The last frame stays. */
export function screen(f: Frames): { canvas: HTMLCanvasElement; play: () => void; stop: () => void } {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; canvas.className = 'film';
  const g = canvas.getContext('2d')!, put = (i: number) => { const b = f[i]; if (b) { g.clearRect(0, 0, W, H); g.drawImage(b, 0, 0, W, H); } }, N = f.length; let on = true; put(0);
  return { canvas, stop: () => { on = false; }, play: () => { const t0 = performance.now(); let was = 0; const tick = (t: number) => { if (!on) return; const i = Math.min(N - 1, Math.floor(((t - t0) / 1000) * MOVES.fps)); if (i !== was) put((was = i)); if (i < N - 1) requestAnimationFrame(tick); else done(f); }; requestAnimationFrame(tick); } };
}
