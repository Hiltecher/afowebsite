// Dresses the driver in the suit from a team's skin, in every pose, for the top of the driver pages.
// Runs in the browser of whoever uploads a livery. The light and folds were rendered once from the game's driver (scripts/cars/driver) and
// say which dot of the suit's paint file shows where, so any suit drops on without the model. That file comes from the Worker and is only
// handed to upload links: it belongs to the mod's makers, so the website itself only ever shows pictures.
import * as T from 'three';
import { POSE_NAMES } from '../lib/poses';
import { paint } from './helmet';

type At = [number, number];
type Places = { w: number; h: number; n: number; at: At };
type Head = {
  v: number; q: number; top: number[]; gloves: At; stock: number[][];
  poses: Record<string, { w: number; h: number; light: At; alpha: At; uv: Places }>;
  plain: { base: At; team: At; marks: { what: 'logo' | 'afo' | 'name'; x: number; y: number; shape: number; uv: Places }[] };
};
type Pixels = { px: Uint8Array | Uint8ClampedArray; w: number; h: number };
export type Team = { color: string; /** Only for a team with no suit picture yet: what to paint on a plain one. */ paint?: { name: string; logo?: string; keep?: boolean; afo: string } };
type Files = { files: { path: string; bytes: () => Promise<Uint8Array> }[] };

const SIZE = 2048;
/** The paint file the game's 2016 driver wears, which is the driver in both league cars. */
export const suitFile = (names: string[], what: 'Suit' | 'Gloves' = 'Suit') => names.find((n) => n.toLowerCase() === `2016_${what.toLowerCase()}_diff.dds`);

const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const enc = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const light = (c: number[]) => { const [r, g, b] = c.map((v) => LIN[Math.round(v * 255)]); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

function sheet(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return { c, x: c.getContext('2d', { willReadFrequently: true })! }; }
async function pixels(b: Blob, w?: number, h?: number): Promise<Pixels> {
  const im = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), s = sheet(w ?? im.width, h ?? im.height);
  s.x.imageSmoothingQuality = 'high'; s.x.drawImage(im, 0, 0, s.c.width, s.c.height); im.close();
  return { px: s.x.getImageData(0, 0, s.c.width, s.c.height).data, w: s.c.width, h: s.c.height };
}

export class Kit {
  private constructor(private head: Head, private data: Blob) {}
  static async open(file: Blob): Promise<Kit> {
    const n = new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0, true), head = JSON.parse(await file.slice(4, 4 + n).text()) as Head;
    if (head.v !== 1 || POSE_NAMES.some((p) => !head.poses[p])) throw new Error('this page is out of date, so refresh it');
    return new Kit(head, file.slice(4 + n));
  }
  private cut([at, n]: At, type = 'image/webp') { return this.data.slice(at, at + n, type); }
  /** Which cloth each dot is (0 none, 1 suit, 2 gloves), and where on its paint file: stored as differences from what the neighbours suggest (scripts/cars/driver/kit.py). */
  private async places(p: Places) {
    const all = new Uint8Array(await new Response(this.cut(p.at, '').stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const { w, h, n } = p, q = this.head.q, on = all.subarray(0, w * h), z = all.subarray(w * h), out = new Uint16Array(w * h * 2);
    for (let k = 0; k < 2; k++) {
      const lo = z.subarray(k * 2 * n), hi = z.subarray((k * 2 + 1) * n);
      for (let y = 0, i = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        const g = on[i];
        if (!g) continue;
        const v = lo[j] | (hi[j] << 8), d = v & 1 ? -((v + 1) >> 1) : v >> 1; j++;
        const l = x > 0 && on[i - 1] === g, u = y > 0 && on[i - w] === g, guess = l && u && on[i - w - 1] === g ? out[(i - 1) * 2 + k] + out[(i - w) * 2 + k] - out[(i - w - 1) * 2 + k] : l ? out[(i - 1) * 2 + k] : u ? out[(i - w) * 2 + k] : q >> 1;
        out[i * 2 + k] = (((guess + d) % q) + q) % q;
      }
    }
    return { on, uv: out };
  }
  async gloves() { return pixels(this.cut(this.head.gloves)); }
  /** The suit everyone gets with the game or the cars, or one with nothing on it: not this team's own. */
  isStock(s: Pixels) {
    const small = shrink(s), min = Math.min(...small), max = Math.max(...small);
    return max - min < 10 || this.head.stock.some((k) => k.reduce((n, v, i) => n + Math.abs(v - small[i]), 0) / k.length < 5);
  }
  /** A plain suit in the team's colour with its logo and name. The same as scripts/cars/driver/suitpaint.py. */
  async painted(t: Team): Promise<Pixels> {
    const base = await pixels(this.cut(this.head.plain.base)), team = await pixels(this.cut(this.head.plain.team)), c = rgb(t.color), ink = light(c) > 0.32 ? 13 : 237, out = base.px;
    for (let i = 0; i < out.length; i += 4) for (let k = 0; k < 3; k++) out[i + k] += team.px[i] * c[k];
    for (const m of this.head.plain.marks) {
      const src = m.what === 'name' ? await word(t.paint!.name) : m.what === 'afo' ? await mark(t.paint!.afo) : t.paint!.logo ? await mark(t.paint!.logo) : null;
      if (!src) continue;
      // As big as fits its place, in the middle of it.
      const { on, uv } = await this.places(m.uv), shape = src.w / src.h, fw = Math.min(1, shape / m.shape), fh = Math.min(1, m.shape / shape), own = m.what === 'logo' && t.paint!.keep;
      for (let y = 0, i = 0; y < m.uv.h; y++) for (let x = 0; x < m.uv.w; x++, i++) {
        if (!on[i]) continue;
        const u = ((uv[i * 2] / this.head.q - 0.5) / fw + 0.5) * src.w - 0.5, v = ((uv[i * 2 + 1] / this.head.q - 0.5) / fh + 0.5) * src.h - 0.5;
        if (u < 0 || v < 0 || u >= src.w - 1 || v >= src.h - 1) continue;
        const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0, a = (y0 * src.w + x0) * 4, to = ((m.y + y) * base.w + m.x + x) * 4;
        const at = (k: number) => (src.px[a + k] * (1 - fx) + src.px[a + 4 + k] * fx) * (1 - fy) + (src.px[a + src.w * 4 + k] * (1 - fx) + src.px[a + src.w * 4 + 4 + k] * fx) * fy, al = at(3) / 255;
        for (let k = 0; k < 3; k++) out[to + k] = out[to + k] * (1 - al) + (own ? at(k) : ink) * al;
      }
    }
    return base;
  }
  /** One pose, dressed. The same sums as scripts/cars/driver/dress.py. */
  async dress(pose: string, suit: Pixels, gloves: Pixels, color: string): Promise<Blob> {
    const p = this.head.poses[pose], { w, h } = p, l = await pixels(this.cut(p.light)), al = await pixels(this.cut(p.alpha)), { on, uv } = await this.places(p.uv), k = p.uv.w / w, q = this.head.q;
    const lamp = this.head.top.map((t) => Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2 * t)), c = lampOf(color).map((v) => LIN[Math.round(v * 255)]), most = Math.max(...c, 1e-3), rim = c.map((v) => (v / most) * 0.88 + 0.12);
    const s = sheet(w, h), im = s.x.createImageData(w, h), o = im.data, sum = [0, 0, 0];
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const a = al.px[i * 4] / 255;
      if (a < 0.004) continue;
      let n = 0; sum[0] = sum[1] = sum[2] = 0;
      for (let b = 0; b < k; b++) for (let e = 0; e < k; e++) {
        const j = (y * k + b) * p.uv.w + x * k + e, g = on[j];
        if (!g) continue;
        n++; add(g === 1 ? suit : gloves, uv[j * 2] / q, 1 - uv[j * 2 + 1] / q, sum);
      }
      const at = [0, w, 2 * w * h, 2 * w * h + w].map((d, m) => lamp[m][l.px[(d + y * 2 * w + x) * 4]]);
      for (let m = 0; m < 3; m++) {
        let paint = n ? sum[m] / n : 0.01;
        if (n) paint = Math.min(paint, 0.9) + 0.012 * (1 - Math.min(paint, 1));
        const v = ((at[0] / 0.8) * paint + at[1] * 0.5 + ((at[2] / 0.8) * paint + at[3] * 0.55) * rim[m] * 0.9) / Math.max(a, 1e-3);
        o[i * 4 + m] = enc(Math.min(1, v > 0.76 ? 0.76 + 0.24 * (1 - Math.exp(-(v - 0.76) / 0.24)) : v)) * 255 + 0.5;
      }
      o[i * 4 + 3] = a * 255 + 0.5;
    }
    s.x.putImageData(im, 0, 0);
    const blob = await new Promise<Blob | null>((ok) => s.c.toBlob(ok, 'image/webp', 0.8));
    if (!blob || blob.type !== 'image/webp') throw new Error('this browser can\'t save the pictures, so use Chrome or Edge');
    return blob;
  }
}
/** Dark colours still need a light you can see. */
const lampOf = (hex: string) => { const c = rgb(hex), m = Math.max(...c, 1e-3); return m < 0.62 ? c.map((v) => Math.min(1, (v * 0.62) / m)) : c; };
/** Adds the paint at a place, smoothed between its four nearest dots, as light. */
function add(t: Pixels, u: number, v: number, sum: number[]) {
  const x = u * t.w - 0.5 + t.w, y = v * t.h - 0.5 + t.h, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, xa = x0 % t.w, xb = (x0 + 1) % t.w, ya = (y0 % t.h) * t.w, yb = ((y0 + 1) % t.h) * t.w;
  const a = (ya + xa) * 4, b = (ya + xb) * 4, c = (yb + xa) * 4, d = (yb + xb) * 4;
  for (let k = 0; k < 3; k++) sum[k] += (LIN[t.px[a + k]] * (1 - fx) + LIN[t.px[b + k]] * fx) * (1 - fy) + (LIN[t.px[c + k]] * (1 - fx) + LIN[t.px[d + k]] * fx) * fy;
}
/** The paint file as 16 by 16 averages, enough to tell one suit from another. */
export function shrink(s: Pixels, n = 16): number[] {
  const out = new Array(n * n * 3).fill(0), hits = new Array(n * n).fill(0);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const j = Math.floor((y * n) / s.h) * n + Math.floor((x * n) / s.w), i = (y * s.w + x) * 4; hits[j]++; for (let k = 0; k < 3; k++) out[j * 3 + k] += s.px[i + k]; }
  return out.map((v, i) => v / Math.max(1, hits[Math.floor(i / 3)]));
}
/** A logo with the empty space round it cut off. */
async function mark(url: string): Promise<Pixels> {
  const r = await fetch(url);
  if (!r.ok) throw new Error('a logo didn\'t load');
  return trim(await pixels(await r.blob()));
}
async function word(name: string): Promise<Pixels> {
  const font = '900 300px "Big Shoulders Display"', text = name.toUpperCase();
  await document.fonts.load(font, text).catch(() => {});
  const m = sheet(8, 8); m.x.font = font;
  const s = sheet(Math.ceil(m.x.measureText(text).width) + 40, 420); s.x.font = font; s.x.fillStyle = '#fff'; s.x.fillText(text, 20, 330);
  return trim({ px: s.x.getImageData(0, 0, s.c.width, s.c.height).data, w: s.c.width, h: s.c.height });
}
function trim(p: Pixels): Pixels {
  let l = p.w, t = p.h, r = -1, b = -1;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.px[(y * p.w + x) * 4 + 3] > 0) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
  if (r < l) return p;
  const w = r - l + 1, h = b - t + 1, px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) px.set(p.px.subarray(((t + y) * p.w + l) * 4, ((t + y) * p.w + l + w) * 4), y * w * 4);
  return { px, w, h };
}
/** Paint files as plain dots, no more than 2048 across. Some kinds only open on a computer's graphics card, like the car's own paint. */
async function open(files: (Uint8Array | undefined)[]): Promise<(Pixels | undefined)[]> {
  const r = new T.WebGLRenderer({ canvas: document.createElement('canvas') });
  try {
    r.toneMapping = T.NoToneMapping; const out: (Pixels | undefined)[] = [];
    for (const f of files) {
      if (!f) { out.push(undefined); continue; }
      const src = await paint(f), im = src.image as { width: number; height: number }, k = Math.min(1, SIZE / Math.max(im.width, im.height)), w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
      if (Math.max(im.width, im.height) > r.capabilities.maxTextureSize) throw new Error('the suit\'s paint file is too big for this device');
      const rt = new T.WebGLRenderTarget(w, h, { depthBuffer: false, colorSpace: T.NoColorSpace }), quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.RawShaderMaterial({
        uniforms: { t: { value: src } }, depthTest: false, depthWrite: false, blending: T.NoBlending,
        vertexShader: 'attribute vec3 position; varying vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position, 1.); }', fragmentShader: 'precision highp float; uniform sampler2D t; varying vec2 v; void main(){ gl_FragColor = vec4(texture2D(t, v).rgb, 1.); }',
      })), s = new T.Scene(), px = new Uint8Array(w * h * 4);
      s.add(quad); quad.frustumCulled = false; r.setRenderTarget(rt); r.render(s, new T.Camera()); r.readRenderTargetPixels(rt, 0, 0, w, h, px); r.setRenderTarget(null);
      if (r.getContext().isContextLost()) throw new Error('the graphics card ran out of memory');
      src.dispose(); rt.dispose(); quad.geometry.dispose(); quad.material.dispose(); out.push({ px, w, h });
    }
    return out;
  } finally { r.dispose(); r.forceContextLoss(); }
}

/** The driver in this skin's suit, one picture per pose. Null when the skin has no suit of its own and the team's picture should stay as it is. */
export async function suitFor(kit: Kit, skin: Files, team: Team, progress: (share: number) => void = () => {}): Promise<Blob[] | null> {
  const names = skin.files.map((f) => f.path), get = (n?: string) => (n ? skin.files.find((f) => f.path === n)!.bytes() : undefined), mine = suitFile(names);
  let [suit, gloves] = await open([await get(mine), await get(suitFile(names, 'Gloves'))]);
  if (!suit || kit.isStock(suit)) { if (!team.paint) return null; suit = await kit.painted(team); }
  gloves ??= await kit.gloves();
  const out: Blob[] = [];
  for (const p of POSE_NAMES) { out.push(await kit.dress(p, suit, gloves, team.color)); progress(out.length / POSE_NAMES.length); await new Promise((k) => setTimeout(k)); }
  return out;
}
