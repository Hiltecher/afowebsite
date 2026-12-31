// Draws a driver's helmet from the paint file in their skin, on the helmet shape that skin uses in the game.
// Runs in the browser of whoever uploads a livery. The shapes come from the Worker and are only handed to upload links:
// they belong to the mods' makers, so the website itself only ever shows pictures.
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DEFAULT_MODEL, fileFor, modelIn } from '../lib/helmet-file';

type Mesh = { o: number[]; s: number; p: string; n: string; u: string; i: string };
export type Shapes = { v: number; models: Record<string, [string, 'paint' | 'visor'][]>; mesh: Record<string, Mesh> };

export { DEFAULT_MODEL };
const W = 1000, H = 950;

/** Which helmet a skin wears in the game: its shape and the paint file that goes on it. Null when it keeps the stock paint. */
export function worn(names: string[], extConfig: string): { model: string; file: string } | null {
  const model = modelIn(extConfig), want = fileFor(model);
  const file = names.find((n) => n.toLowerCase() === want);
  return file ? { model, file } : null;
}

const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
export function geometry(m: Mesh) {
  const q = new Uint16Array(bytes(m.p)), n = new Int8Array(bytes(m.n)), pos = new Float32Array(q.length), nor = new Float32Array(n.length);
  for (let i = 0; i < q.length; i++) { pos[i] = m.o[i % 3] + (q[i] / 65535) * m.s; nor[i] = n[i] / 127; }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array(bytes(m.u)), 2));
  g.setIndex(new T.BufferAttribute(new Uint16Array(bytes(m.i)), 1));
  return g;
}

/** Reads a paint file. Most are DDS; some are pictures with the wrong ending, which the game also accepts. `clear` keeps its see-through layer. */
export async function paint(data: Uint8Array, clear = false): Promise<T.Texture> {
  const d = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (d.byteLength < 128 || d.getUint32(0, true) !== 0x20534444) {
    const t = new T.Texture(await createImageBitmap(new Blob([data as BlobPart]), clear ? { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } : {}));
    t.flipY = false; t.needsUpdate = true;
    return t;
  }
  const h = d.getUint32(12, true), w = d.getUint32(16, true), flags = d.getUint32(80, true);
  let code = String.fromCharCode(...data.subarray(84, 88)), at = 128;
  if (code === 'DX10') { const f = d.getUint32(128, true); at = 148; code = f >= 70 && f <= 72 ? 'DXT1' : f >= 73 && f <= 75 ? 'DXT3' : f >= 76 && f <= 78 ? 'DXT5' : f >= 97 && f <= 99 ? 'BC7' : f >= 27 && f <= 29 ? 'RGBA' : f >= 87 && f <= 91 ? 'BGRA' : `format ${f}`; }
  const body = data.subarray(at), block = { DXT1: [clear ? T.RGBA_S3TC_DXT1_Format : T.RGB_S3TC_DXT1_Format, 8], DXT3: [T.RGBA_S3TC_DXT3_Format, 16], DXT5: [T.RGBA_S3TC_DXT5_Format, 16], BC7: [T.RGBA_BPTC_Format, 16] }[code];
  if (flags & 4 && block) {
    const size = Math.ceil(w / 4) * Math.ceil(h / 4) * block[1];
    if (body.length < size) throw new Error('one of its files is cut short');
    const t = new T.CompressedTexture([{ data: body.slice(0, size), width: w, height: h }], w, h, block[0] as T.CompressedPixelFormat);
    t.minFilter = T.LinearFilter; t.needsUpdate = true;
    return t;
  }
  const bits = flags & 4 ? 32 : d.getUint32(88, true), step = bits / 8;
  if (!(flags & 4) && step === 2 && d.getUint32(92, true) === 0xff && body.length >= w * h * 2) { // grey with a see-through layer
    const out = new Uint8Array(w * h * 4);
    for (let i = 0, j = 0; j < out.length; i += 2, j += 4) { out[j] = out[j + 1] = out[j + 2] = body[i]; out[j + 3] = clear ? body[i + 1] : 255; }
    return raw(out, w, h);
  }
  if ((flags & 4 && code !== 'RGBA' && code !== 'BGRA') || (step !== 3 && step !== 4) || body.length < w * h * step) throw new Error(`one of its files is a kind this page can't read (${code.replace(/[^\w ]/g, '') || bits})`);
  const red = flags & 4 ? (code === 'RGBA' ? 0 : 2) : d.getUint32(92, true) === 0xff ? 0 : 2, out = new Uint8Array(w * h * 4), keep = clear && step === 4 && (flags & 5) !== 0;
  for (let i = 0, j = 0; j < out.length; i += step, j += 4) { out[j] = body[i + red]; out[j + 1] = body[i + 1]; out[j + 2] = body[i + 2 - red]; out[j + 3] = keep ? body[i + 3] : 255; }
  return raw(out, w, h);
}
function raw(px: Uint8Array, w: number, h: number) {
  const t = new T.DataTexture(px, w, h, T.RGBAFormat);
  t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true;
  return t;
}

/** One size for every helmet's paint file, with smooth smaller copies, so lettering stays clean. */
export function smooth(r: T.WebGLRenderer, src: T.Texture) {
  const rt = new T.WebGLRenderTarget(4096, 2048, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: 8, depthBuffer: false });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.RawShaderMaterial({
    uniforms: { t: { value: src } }, depthTest: false,
    vertexShader: 'attribute vec3 position; varying vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position, 1.); }',
    fragmentShader: 'precision highp float; uniform sampler2D t; varying vec2 v; void main(){ vec3 c = texture2D(t, v).rgb; gl_FragColor = vec4(mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)), 1.); }',
  }));
  const s = new T.Scene(); s.add(quad); quad.frustumCulled = false;
  r.setRenderTarget(rt); r.render(s, new T.Camera()); r.setRenderTarget(null);
  src.dispose();
  return rt;
}

/** The helmet facing left and facing right, a small copy of the left one, then looking at the camera and from behind with the edge of the visor showing, as see-through WebP pictures.
 *  `glow` is the team's colour. The last two are turned as in scripts/cars/driver/helmets.py. */
export async function drawHelmet(shapes: Shapes, model: string, file: Uint8Array, glow: string): Promise<Blob[]> {
  const parts = shapes.models[model];
  if (!parts) throw new Error(`this page doesn't know the helmet "${model}"`);
  const canvas = document.createElement('canvas'), r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  try {
    r.setSize(W * 2, H * 2, false); r.toneMapping = T.NoToneMapping;
    const rt = smooth(r, await paint(file)), scene = new T.Scene(), group = new T.Group();
    r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 0.82;
    scene.environment = new T.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.03).texture; scene.environmentIntensity = 0.6;
    for (const [id, role] of parts) group.add(new T.Mesh(geometry(shapes.mesh[id]), role === 'visor'
      ? new T.MeshPhysicalMaterial({ map: rt.texture, roughness: 0.06, metalness: 0.85, envMapIntensity: 1.6, side: T.DoubleSide })
      : new T.MeshPhysicalMaterial({ map: rt.texture, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06, side: T.DoubleSide })));
    const size = new T.Box3().setFromObject(group), mid = size.getCenter(new T.Vector3()), pivot = new T.Group();
    group.position.copy(mid).negate(); pivot.add(group); scene.add(pivot);
    const key = new T.DirectionalLight(0xffffff, 2.4), fill = new T.DirectionalLight(0xffffff, 0.9);
    scene.add(key, fill);
    for (const x of [-3, 3]) { const l = new T.DirectionalLight(glow, 3.2); l.position.set(x, 0.6, -2.2); scene.add(l); }
    const cam = new T.PerspectiveCamera(20, W / H, 0.01, 10); cam.position.set(0, 0.05, 1.16); cam.lookAt(0, 0, 0);
    const shot = async (side: -1 | 1, tall = 860, turn = 0.68, tip = 0) => {
      pivot.rotation.set(tip, turn * side, 0); key.position.set(2 * side, 3, 2.5); fill.position.set(-3 * side, 1, 1);
      r.render(scene, cam);
      return trimmed(canvas, tall);
    };
    return [await shot(-1), await shot(1), await shot(-1, 400), await shot(-1, 860, 0.16, 0.055), await shot(-1, 860, (-88 * Math.PI) / 180)];
  } finally { r.dispose(); r.forceContextLoss(); }
}

/** Cuts the empty space off and shrinks it for the web. */
async function trimmed(src: HTMLCanvasElement, h: number): Promise<Blob> {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(src, 0, 0);
  const a = x.getImageData(0, 0, c.width, c.height).data;
  let l = c.width, t = c.height, r = 0, b = 0;
  for (let j = 0; j < c.height; j += 2) for (let i = 0; i < c.width; i += 2) if (a[(j * c.width + i) * 4 + 3] > 30) { l = Math.min(l, i); r = Math.max(r, i); t = Math.min(t, j); b = Math.max(b, j); }
  if (r <= l || b <= t) throw new Error('the helmet came out empty');
  const w = Math.round(((r - l) / (b - t)) * h), o = document.createElement('canvas'); o.width = w; o.height = h;
  const y = o.getContext('2d')!; y.imageSmoothingQuality = 'high'; y.drawImage(c, l, t, r - l, b - t, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((ok) => o.toBlob(ok, 'image/webp', h > 500 ? 0.86 : 0.75));
  if (!blob || blob.type !== 'image/webp') throw new Error("this browser can't save the helmet picture");
  return blob;
}

/** The helmet pictures for a skin, or null when its driver wears the game's stock helmet. */
export async function helmetFor(shapes: Shapes, skin: { files: { path: string; bytes: () => Promise<Uint8Array> }[] }, color: string): Promise<Blob[] | null> {
  const ini = skin.files.find((f) => f.path.toLowerCase() === 'ext_config.ini');
  const w = worn(skin.files.map((f) => f.path), ini ? new TextDecoder().decode(await ini.bytes()) : '');
  if (!w) return null;
  const c = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)), k = 190 / Math.max(1, ...c); // dark team colours still need a visible glow
  return drawHelmet(shapes, w.model, await skin.files.find((f) => f.path === w.file)!.bytes(), `rgb(${c.map((v) => Math.min(255, Math.round(v * k))).join(',')})`);
}
