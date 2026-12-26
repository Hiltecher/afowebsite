// Draws a team's car from the files in their skin, on the league's own tyres, with the driver's helmet in the cockpit.
// Runs in the browser of whoever uploads a livery. The car's shape comes from the Worker and is only handed to upload links:
// it belongs to the mod's makers, so the website itself only ever shows pictures.
import * as T from 'three';
import { VIEWS } from '../lib/garage';
import { DEFAULT_MODEL, geometry as helmetShape, paint, smooth, worn, type Shapes } from './helmet';

type Group = { m: number; n: number; i: number; po: number[]; uo: number[]; at: number };
type Mat = { name: string; shader: string; blend: number; alphaTest: number; detail: boolean; k: number; tex: { txDiffuse?: string; txDetail?: string; txMaps?: string } };
type Head = { v: number; groups: Group[]; mats: Record<string, Mat>; files: Record<string, { c: [number, number]; a: [number, number] }>; shadow: [number, number] };
type League = 'L1' | 'L2';

/** What each picture is taken from: turn, height and width of the lens, drawn size, how bright the room is, and the size it is saved at. */
const SHOTS: Record<(typeof VIEWS)[number], { az: number; el: number; fov: number; w: number; h: number; room?: number; to: number }> = {
  right: { az: 35, el: 9, fov: 18, w: 1600, h: 760, to: 1200 }, left: { az: -35, el: 9, fov: 18, w: 1600, h: 760, to: 1200 },
  side: { az: 90, el: 3, fov: 12, w: 1600, h: 460, to: 1200 }, front: { az: 0, el: 5, fov: 18, w: 1200, h: 760, to: 1000 },
  rear: { az: 145, el: 11, fov: 18, w: 1600, h: 760, to: 1200 }, top: { az: 180, el: 89.5, fov: 12, w: 640, h: 1560, room: 0.5, to: 420 }, low: { az: 24, el: 3, fov: 34, w: 1600, h: 900, to: 1500 },
  empty: { az: 35, el: 9, fov: 18, w: 1600, h: 760, to: 1200 },
};
/** Where the driver's head sits in each car. */
const SEAT: Record<League, [number, number, number]> = { L1: [0, -0.6, -0.02], L2: [0, -0.66, -0.06] };
/** The league decides the tyres, whatever the skin brings. League 2 teams carry the league's tyres in their own skins. */
const LEAGUE_TYRES = 'rss_t1.dds';

async function unpack(file: Blob) {
  const all = await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(all).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(all, 4, n))) as Head, data = new Uint8Array(all, 4 + n);
  if (head.v !== 1) throw new Error('this page is out of date, so refresh it');
  return { head, data };
}
/** Whole numbers, stored as differences one column and one byte at a time (see scripts/cars/bundle.py). */
function columns(data: Uint8Array, at: number, rows: number, cols: number, size: number) {
  const out = new Uint32Array(rows * cols), top = size === 4 ? 0xffffffff : 2 ** (8 * size) - 1;
  for (let c = 0; c < cols; c++) for (let i = 0, last = 0, from = at + c * rows * size; i < rows; i++) {
    let d = 0;
    for (let b = 0; b < size; b++) d |= data[from + b * rows + i] << (8 * b);
    last = ((last + d) & top) >>> 0; out[i * cols + c] = last;
  }
  return out;
}
function shape(g: Group, data: Uint8Array) {
  const p = columns(data, g.at, g.n, 3, 2), n = columns(data, g.at + g.n * 6, g.n, 3, 1), u = columns(data, g.at + g.n * 9, g.n, 2, 2), out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(Float32Array.from(p, (v, i) => g.po[i % 3] + (v / 65535) * g.po[3]), 3));
  out.setAttribute('normal', new T.BufferAttribute(Float32Array.from(n, (v) => (v > 127 ? v - 256 : v) / 127), 3));
  out.setAttribute('uv', new T.BufferAttribute(Float32Array.from(u, (v, i) => g.uo[i % 2] + (v / 65535) * g.uo[2]), 2));
  out.setIndex(new T.BufferAttribute(columns(data, g.at + g.n * 13, g.i, 1, 4), 1));
  return out;
}
/** The skin's own paint at a size the graphics card is happy with, with smooth smaller copies. Keeps the see-through layer. */
function fit(r: T.WebGLRenderer, src: T.Texture, cap: number, colour: boolean) {
  const im = src.image as { width: number; height: number }, k = Math.min(1, cap / Math.max(im.width, im.height));
  const rt = new T.WebGLRenderTarget(Math.max(1, Math.round(im.width * k)), Math.max(1, Math.round(im.height * k)), { colorSpace: colour ? T.SRGBColorSpace : T.NoColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: 16, depthBuffer: false });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.RawShaderMaterial({
    uniforms: { t: { value: src } }, depthTest: false, depthWrite: false, blending: T.NoBlending,
    vertexShader: 'attribute vec3 position; varying vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position, 1.); }',
    // A colour target turns what is written back into screen colours itself, so hand it the plain light values.
    fragmentShader: `precision highp float; uniform sampler2D t; varying vec2 v; void main(){ vec4 c = texture2D(t, v); gl_FragColor = vec4(${colour ? 'mix(c.rgb / 12.92, pow((c.rgb + .055) / 1.055, vec3(2.4)), step(.04045, c.rgb))' : 'c.rgb'}, c.a); }`,
  }));
  const s = new T.Scene(); s.add(quad); quad.frustumCulled = false;
  r.setRenderTarget(rt); r.render(s, new T.Camera()); r.setRenderTarget(null);
  src.dispose(); quad.material.dispose(); quad.geometry.dispose();
  return rt.texture;
}

/** Pictures of a skin's car, one per view in VIEWS order, as see-through WebP. */
export async function carFor(file: Blob, league: League, skin: { files: { path: string; bytes: () => Promise<Uint8Array> }[] }, shapes: Shapes | null, progress: (share: number) => void = () => {}): Promise<Blob[]> {
  const { head, data } = await unpack(file), canvas = document.createElement('canvas');
  const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  try {
    r.setClearColor(0, 0); r.setPixelRatio(1); r.toneMapping = T.NoToneMapping;
    const max = r.capabilities.maxTextureSize;
    if (max < 8192) throw new Error('this device\'s graphics can\'t open a livery that big, so use the PC you race on');
    const mine = new Map(skin.files.filter((f) => !f.path.includes('/')).map((f) => [f.path.toLowerCase(), f]));
    const colours = new Set(Object.values(head.mats).flatMap((m) => [m.tex.txDiffuse, m.tex.txDetail]));
    // The skin's own files first, one at a time, because the big ones take a lot of memory.
    const own = new Map<string, T.Texture>(), stock = new Map<string, Promise<T.Texture | null>>(), names = Object.keys(head.files);
    for (const [k, name] of names.entries()) {
      const f = name.toLowerCase() === LEAGUE_TYRES ? undefined : mine.get(name.toLowerCase());
      if (f) own.set(name, fit(r, await paint(await f.bytes(), true), /chassis_p\.dds$/i.test(name) ? 6144 : 4096, colours.has(name)));
      progress((k / names.length) * 0.6);
    }
    const loader = (name: string, part: 'c' | 'a', colour: boolean) => {
      const key = `${name}|${part}|${colour}`, at = head.files[name]?.[part];
      if (!stock.has(key)) stock.set(key, !at ? Promise.resolve(null) : createImageBitmap(new Blob([data.subarray(at[0], at[0] + at[1]) as BlobPart]), { colorSpaceConversion: 'none' }).then((im) => {
        const t = new T.Texture(im); t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 16; t.needsUpdate = true;
        if (colour) t.colorSpace = T.SRGBColorSpace;
        return t;
      }));
      return stock.get(key)!;
    };
    const colour = async (name?: string, sr = true) => (name ? own.get(name) ?? loader(name, 'c', sr) : null);

    r.toneMapping = T.NeutralToneMapping;
    const scene = new T.Scene(), car = new T.Group(); scene.add(car);
    // The studio: a dark room with long strip lights above and to the sides, and a soft bounce from the floor.
    const room = new T.Scene(); room.background = new T.Color(0x0c0c0e);
    for (const [w, h, x, y, z, i] of [[1.6, 14, 0, 7, 0, 7], [1.1, 14, 6, 4.2, 0, 7], [1.1, 14, -6, 4.2, 0, 7], [10, 3, 0, 3, 11, 5], [10, 3, 0, 3, -11, 4], [30, 30, 0, -6, 0, 0.22]]) {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(i, i, i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
    }
    scene.environment = new T.PMREMGenerator(r).fromScene(room, 0.03).texture;
    const key = new T.DirectionalLight(0xffffff, 1.6), rim = new T.DirectionalLight(0xffffff, 0.8); key.position.set(4, 8, 5); rim.position.set(-6, 5, -6); scene.add(key, rim);

    for (const g of head.groups) {
      const m = head.mats[g.m], D = m.tex.txDiffuse, blend = /MultiMap/.test(m.shader) ? 0 : m.blend, is = (x: RegExp) => x.test(m.name);
      const map = await colour(D), layer = D && !own.has(D) ? await loader(D, 'a', false) : null, det = m.detail ? await colour(m.tex.txDetail) : null, maps = await colour(m.tex.txMaps, false);
      const body = is(/Chassis_(CF|PS)|Halo$|RSS4_Chassis|2024_Chassis_P|2024_Halo/) && !is(/DULL/), metal = is(/Chassis_M|Metal|Trans|Rim|Gunmetal|Gold|Tailpipe|WHEELNUT/i), tyre = is(/T1|Tire/i) && /Tyres/i.test(m.shader), dull = is(/CF2/);
      const mat = new T.MeshPhysicalMaterial({ map, side: T.DoubleSide, roughness: tyre ? 0.82 : body ? 0.42 : metal ? 0.38 : 0.6, metalness: metal ? 0.75 : 0, clearcoat: body ? (dull ? 0.25 : 0.8) : 0, clearcoatRoughness: 0.07, envMapIntensity: dull ? 0.45 : 1 });
      if (blend || m.alphaTest) { mat.transparent = !!blend; if (m.alphaTest) mat.alphaTest = 0.5; mat.depthWrite = !blend; mat.polygonOffset = true; mat.polygonOffsetFactor = -1; }
      if (is(/glass/i)) { mat.opacity = 0.25; mat.transparent = true; }
      const cut = !!(blend || m.alphaTest);
      if (map) mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, { uA: { value: layer }, uD: { value: det }, uM: { value: maps }, uK: { value: m.k } });
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uA,uD,uM;uniform float uK;')
          .replace('#include <map_fragment>', `vec4 px=texture2D(map,vMapUv);float al=${layer ? 'texture2D(uA,vMapUv).g' : 'px.a'};diffuseColor.rgb*=px.rgb;${det && !blend ? 'diffuseColor.rgb*=mix(texture2D(uD,vMapUv*uK).rgb,vec3(1.),al);' : ''}${cut ? 'diffuseColor.a*=al;' : ''}`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${maps && !tyre ? 'roughnessFactor=clamp(roughnessFactor*(1.45-.75*texture2D(uM,vMapUv).g),.08,1.);' : ''}`);
      };
      mat.customProgramCacheKey = () => `${!!map}${!!layer}${!!det}${!!maps}${blend}${cut}${tyre}`;
      car.add(new T.Mesh(shape(g, data), mat));
    }

    // The driver: the helmet this skin wears, on dark shoulders. A skin with no helmet of its own gets a plain black one.
    const ini = mine.get('ext_config.ini'), w = worn([...mine.values()].map((f) => f.path), ini ? new TextDecoder().decode(await ini.bytes()) : ''), at = SEAT[league];
    const riders: T.Object3D[] = [], parts = shapes && (shapes.models[w?.model ?? DEFAULT_MODEL] ?? shapes.models[DEFAULT_MODEL]);
    if (shapes && parts) {
      r.toneMapping = T.NoToneMapping;
      const lid = w && shapes.models[w.model] ? smooth(r, await paint(await mine.get(w.file.toLowerCase())!.bytes())).texture : null, driver = new T.Group();
      r.toneMapping = T.NeutralToneMapping;
      for (const [id, role] of parts) driver.add(new T.Mesh(helmetShape(shapes.mesh[id]), role === 'visor' ? new T.MeshPhysicalMaterial({ color: 0x07080c, roughness: 0.06, clearcoat: 1, side: T.DoubleSide }) : new T.MeshPhysicalMaterial({ map: lid, color: lid ? 0xffffff : 0x17171a, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05, side: T.DoubleSide })));
      driver.position.set(...at); car.add(driver); riders.push(driver);
    }
    const chest = new T.Mesh(new T.SphereGeometry(1, 32, 24), new T.MeshStandardMaterial({ color: 0x101012, roughness: 0.9 })); chest.scale.set(0.2, 0.13, 0.2); chest.position.set(0, at[1] + 1.05, at[2] + 0.1); car.add(chest);
    const aboard: T.Object3D[] = [...riders, chest];
    car.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(car), mid = box.getCenter(new T.Vector3()), dots: number[] = [], v = new T.Vector3();
    car.traverse((o) => { const p = (o as T.Mesh).geometry?.attributes.position; if (p) for (let i = 0; i < p.count; i += 9) { v.fromBufferAttribute(p as T.BufferAttribute, i).applyMatrix4(o.matrixWorld); dots.push(v.x, v.y, v.z); } });
    const sh = new T.Texture(await createImageBitmap(new Blob([data.subarray(head.shadow[0], head.shadow[0] + head.shadow[1]) as BlobPart]))); sh.flipY = false; sh.needsUpdate = true;
    const floor = new T.Mesh(new T.PlaneGeometry(7.2, 7.2), new T.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide }));
    floor.rotation.x = Math.PI / 2; floor.position.set(0, box.min.y + 0.002, mid.z); floor.renderOrder = -1; scene.add(floor);

    /** Stand where the car just fills the picture, going by its real outline. */
    const aim = (s: (typeof SHOTS)['right']) => {
      const cam = new T.PerspectiveCamera(s.fov, s.w / s.h, 0.1, 100), a = (s.az * Math.PI) / 180, e = (s.el * Math.PI) / 180, dir = new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
      const t = Math.tan((s.fov * Math.PI) / 360), look = mid.clone(), up = new T.Vector3(), side = new T.Vector3(); let far = 14;
      const stand = () => { cam.position.copy(look).addScaledVector(dir, far); cam.lookAt(look); cam.updateMatrixWorld(); };
      for (let n = 0; n < 12; n++) {
        stand(); up.setFromMatrixColumn(cam.matrixWorld, 1); side.setFromMatrixColumn(cam.matrixWorld, 0);
        let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
        for (let i = 0; i < dots.length; i += 3) { v.set(dots[i], dots[i + 1], dots[i + 2]).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
        look.addScaledVector(side, ((x0 + x1) / 2) * far * t * (s.w / s.h)).addScaledVector(up, ((y0 + y1) / 2 - 0.02) * far * t);
        far = Math.max(4.2, far * (1 + 0.8 * (Math.max((x1 - x0) / 2, (y1 - y0) / 2) / 0.94 - 1)));
      }
      stand();
      return cam;
    };
    const out: Blob[] = [];
    for (const name of VIEWS) {
      const s = SHOTS[name]; r.setSize(s.w, s.h, false); scene.environmentIntensity = s.room ?? 1; aboard.forEach((o) => { o.visible = name !== 'empty'; });
      r.render(scene, aim(s));
      if (r.getContext().isContextLost()) throw new Error('the graphics card ran out of memory');
      out.push(await save(canvas, s.to));
      progress(0.6 + (0.4 * out.length) / VIEWS.length);
      await new Promise((k) => setTimeout(k));
    }
    return out;
  } finally { r.dispose(); r.forceContextLoss(); }
}

async function save(src: HTMLCanvasElement, w: number): Promise<Blob> {
  const c = document.createElement('canvas'); c.width = w; c.height = Math.round((src.height * w) / src.width);
  const x = c.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height);
  // A car fills a good part of every picture. An empty one means the drawing failed without saying so.
  const a = x.getImageData(0, 0, c.width, c.height).data; let n = 0;
  for (let i = 3; i < a.length; i += 4 * 31) if (a[i] > 200) n++;
  if (n < a.length / (4 * 31) / 12) throw new Error('the car came out empty');
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/webp', 0.82));
  if (!blob || blob.type !== 'image/webp') throw new Error('this browser can\'t save the pictures, so use Chrome or Edge');
  return blob;
}
