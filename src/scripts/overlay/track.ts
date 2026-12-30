// The race intro's track: a model of it that turns slowly while one lap is run, then its three sectors, then where DRS may be used.
import * as T from 'three';
import { ease, league, out, plate, stage } from './gl';

export type Track = { length: number; rise: number; line: number[][]; around?: number[][][]; sectors?: number[]; drs?: [number, number][]; trees?: number[] };
/** When each part begins, in seconds, for a track with everything. The words beside it follow the same times. */
export const TIMES = { lap: 1.6, lapFor: 5.4, sectors: 7.2, sector: 1.5, drs: 12, end: 16.5 };
export const SECTOR = ['#ff3b30', '#2f8bff', '#ffd21f'];
const DRS = '#19e06f';

export function track(canvas: HTMLCanvasElement, d: Track, parts: { sectors: boolean; drs: boolean }) {
  const color = league(canvas);
  return stage(canvas, (r, w, h) => {
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, w / h, 0.05, 200), n = d.line.length;
    const xs = d.line.map((p) => p[0]), zs = d.line.map((p) => p[2]), size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)), k = 10 / size, up = k * (d.rise > 60 ? 1.7 : 2.4), W = 0.115;
    const at = (p: number[], lift = 0) => new T.Vector3(p[0] * k, p[1] * up + 0.2 + lift, p[2] * k);
    /** The two edges of a road through these points, `wide` to either side. */
    const edges = (line: number[][], wide: number) => line.map((p, i) => { const a = line[(i - 1 + line.length) % line.length], b = line[(i + 1) % line.length], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, c = at(p), s = new T.Vector3((-dz / l) * wide, 0, (dx / l) * wide); return [c.clone().add(s), c.clone().sub(s)] as const; });
    /** A flat band from share `a` to share `b` of the lap; along runs from 0 to 1 and across from 0 to 1. */
    const band = (line: number[][], wide: number, a = 0, b = 1, lift = 0) => {
      const e = edges(line, wide), m = line.length, span = ((b - a + 1) % 1) || 1, steps = Math.max(2, Math.round(span * m)), pos: number[] = [], uv: number[] = [], idx: number[] = [];
      for (let i = 0; i <= steps; i++) { const f = (a + (span * i) / steps) * m, j = Math.floor(f), q = f - j; for (const side of [0, 1]) { const v = e[j % m][side].clone().lerp(e[(j + 1) % m][side], q); pos.push(v.x, v.y + lift, v.z); uv.push(i / steps, side); } if (i) { const o = i * 2; idx.push(o - 2, o - 1, o, o - 1, o + 1, o); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    /** Upright band along the lap: from the ground up to the road, or a wall of light above it. */
    const wall = (line: number[][], wide: number, side: 0 | 1, low: (y: number) => number, high: (y: number) => number, a = 0, b = 1) => {
      const e = edges(line, wide), m = line.length, span = ((b - a + 1) % 1) || 1, steps = Math.max(2, Math.round(span * m)), pos: number[] = [], uv: number[] = [], idx: number[] = [];
      for (let i = 0; i <= steps; i++) { const f = (a + (span * i) / steps) * m, j = Math.floor(f), v = e[j % m][side].clone().lerp(e[(j + 1) % m][side], f - j); pos.push(v.x, low(v.y), v.z, v.x, high(v.y), v.z); uv.push(i / steps, 0, i / steps, 1); if (i) { const o = i * 2; idx.push(o - 2, o - 1, o, o - 1, o + 1, o); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    const paint = (frag: string, uniforms: Record<string, T.IUniform>, add = false) => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: add ? T.AdditiveBlending : T.NormalBlending, uniforms, vertexShader: 'varying vec2 u; varying vec3 q; void main(){ u = uv; q = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 u; varying vec3 q; ${frag}` });

    // The ground, fading out, with a line every 250 metres.
    const cell = 250 * k, floor = new T.Mesh(new T.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), paint(`uniform float c; void main(){ vec2 g = abs(fract(q.xz / c - .5) - .5) / fwidth(q.xz / c); float l = 1. - min(min(g.x, g.y), 1.), f = 1. - smoothstep(5., 15., length(q.xz)); gl_FragColor = vec4(mix(vec3(.07, .078, .092) * (1.55 - .6 * smoothstep(0., 9., length(q.xz))), vec3(.26, .28, .33), l * .5), f); }`, { c: { value: cell } })); floor.renderOrder = -2; scene.add(floor);
    const key = new T.DirectionalLight(0xffffff, 2.6), side = new T.DirectionalLight(color, 2.2); key.position.set(-6, 10, 4); side.position.set(8, 3, -7); scene.add(key, side, new T.AmbientLight(0xffffff, 0.75));
    // What else is there: other tracks on the same ground, and the trees.
    for (const o of d.around ?? []) { const g = band(o, W * 1.15, 0, 1, -0.185); scene.add(new T.Mesh(g, new T.MeshStandardMaterial({ color: '#565965', roughness: 0.95, side: T.DoubleSide }))); }
    if (d.trees?.length) {
      const c = d.trees.length / 3, cone = new T.ConeGeometry(0.085, 0.26, 7).translate(0, 0.13, 0), all = new T.InstancedMesh(cone, new T.MeshStandardMaterial({ color: '#4b6b5c', roughness: 1, flatShading: true }), c), m = new T.Matrix4();
      for (let i = 0; i < c; i++) { const [x, z, t] = d.trees.slice(i * 3, i * 3 + 3), f = 0.7 + Math.min(1, t / 22) * 0.7; m.makeScale(f, f, f); m.setPosition(x * k, 0, z * k); all.setMatrixAt(i, m); } scene.add(all);
    }
    // The road on its plinth, laid from the start line on.
    const road = band(d.line, W), top = new T.Mesh(road, new T.MeshStandardMaterial({ color: '#e9eaee', roughness: 0.55, side: T.DoubleSide })), flanks = ([0, 1] as const).map((s) => new T.Mesh(wall(d.line, W, s, () => 0, (y) => y), new T.MeshStandardMaterial({ color: '#7d808b', roughness: 0.8, side: T.DoubleSide }))); scene.add(top, ...flanks);
    const laid = [road, ...flanks.map((f) => f.geometry)], total = laid.map((g) => g.index!.count);
    const halo = new T.Mesh(band(d.line, W * 3.4, 0, 1, -0.02), paint('uniform vec3 c; uniform float o; void main(){ float a = 1. - abs(u.y * 2. - 1.); gl_FragColor = vec4(c, a * a * o); }', { c: { value: new T.Color('#fff') }, o: { value: 0 } }, true)); scene.add(halo);
    // The start line.
    const [l0, r0] = edges(d.line, W * 2.1)[0], gate = new T.Mesh(new T.BoxGeometry(l0.distanceTo(r0), 0.03, 0.075), new T.MeshBasicMaterial({ color: '#fff' })); gate.position.copy(l0).lerp(r0, 0.5); gate.position.y += 0.03; gate.rotation.y = Math.atan2(-(r0.z - l0.z), r0.x - l0.x); scene.add(gate);
    // The lap: a line in the league's colour with a light at its tip.
    const lap = new T.Mesh(band(d.line, W * 0.98, 0, 1, 0.012), paint('uniform vec3 c; uniform float at; uniform float o; void main(){ if (u.x > at) discard; float e = smoothstep(at - .06, at, u.x); gl_FragColor = vec4(mix(c, vec3(1.), e * e * .8), o); }', { c: { value: color }, at: { value: 0 }, o: { value: 1 } })); scene.add(lap);
    const spark = new T.Sprite(new T.SpriteMaterial({ map: dot(), color, transparent: true, depthTest: false, blending: T.AdditiveBlending })); spark.scale.setScalar(1.5); scene.add(spark);
    /** A plate on a post, on the outside of the track. */
    const sign = (text: string, col: string, share: number, big = 0.62) => {
      const { map, ratio } = plate(text, col), s = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthTest: false })), i = Math.floor(((share + 1) % 1) * n), [a, b] = edges(d.line, 0.42)[i], p = a.length() > b.length() ? a : b; p.y = at(d.line[i]).y; s.center.set(0.5, 0); s.scale.set(big * ratio, big, 1); s.position.copy(p); s.position.y += 0.5; s.renderOrder = 9;
      const post = new T.Mesh(new T.BoxGeometry(0.03, 0.5 + p.y, 0.03), new T.MeshBasicMaterial({ color: col, transparent: true })); post.position.set(p.x, (p.y + 0.5) / 2, p.z); scene.add(s, post); return { s, post, y: s.position.y };
    };
    const cuts = d.sectors ?? [], sectors = parts.sectors && cuts.length === 2 ? [[0, cuts[0]], [cuts[0], cuts[1]], [cuts[1], 1]].map(([a, b], i) => ({ m: new T.Mesh(band(d.line, W * 0.99, a, b, 0.02), paint('uniform vec3 c; uniform float p; void main(){ if (u.x > p) discard; gl_FragColor = vec4(c, 1.); }', { c: { value: new T.Color(SECTOR[i]) }, p: { value: 0 } })), sign: sign(`S${i + 1}`, SECTOR[i], (a + b) / 2) })) : [];
    const zones = parts.drs ? (d.drs ?? []).map(([a, b], i) => ({ m: [new T.Mesh(band(d.line, W, a, b, 0.028), paint('uniform vec3 c; uniform float p; uniform float t; void main(){ if (u.x > p) discard; float s = smoothstep(.42, .5, abs(fract(u.x * 16. - t * 1.6 + abs(u.y - .5) * 1.2) - .5)); gl_FragColor = vec4(mix(c, vec3(1.), s * .55), 1.); }', { c: { value: new T.Color(DRS) }, p: { value: 0 }, t: { value: 0 } })), ...([0, 1] as const).map((s) => new T.Mesh(wall(d.line, W * 1.05, s, (y) => y, (y) => y + 0.5, a, b), paint('uniform vec3 c; uniform float p; uniform float t; void main(){ if (u.x > p) discard; gl_FragColor = vec4(c, pow(1. - u.y, 2.2) * .75); }', { c: { value: new T.Color(DRS) }, p: { value: 0 }, t: { value: 0 } }, true)))], sign: sign(`DRS ${i + 1}`, DRS, a + ((b - a + 1) % 1) / 2) })) : [];
    for (const s of sectors) scene.add(s.m); for (const z of zones) scene.add(...z.m);
    const pop = (s: ReturnType<typeof sign>, v: number) => { const o = out(v); (s.s.material as T.SpriteMaterial).opacity = o; (s.post.material as T.MeshBasicMaterial).opacity = o; s.s.position.y = s.y + (1 - o) * 0.35; s.s.visible = s.post.visible = o > 0; };
    // The long side faces us, seen from where the start line is. It begins the way the globe left it, north up.
    let xx = 0, zz = 0, xz = 0; for (const p of d.line) { xx += p[0] * p[0]; zz += p[2] * p[2]; xz += p[0] * p[2]; } const axis = 0.5 * Math.atan2(2 * xz, xx - zz), nx = -Math.sin(axis), nz = Math.cos(axis), near = nx * d.line[0][0] + nz * d.line[0][2] >= 0 ? 1 : -1, face = Math.atan2(nx * near, nz * near);
    const tDrs = parts.sectors && sectors.length ? TIMES.drs : TIMES.sectors;

    return { scene, cam, frame: (t) => {
      const lay = ease((t + 0.45) / 1.1), run = Math.min(1, Math.max(0, (t - TIMES.lap) / TIMES.lapFor)), go = run < 1 ? run * run * (3 - 2 * run) * 0.35 + run * 0.65 : 1;
      laid.forEach((g, i) => g.setDrawRange(0, Math.floor((total[i] / 6) * lay) * 6));
      const spin = ease((t - 0.3) / 3.2), turn = (face - 0.42) * spin + t * 0.034, tilt = 1.5 - spin * 0.76 - 0.04 * Math.sin(t * 0.25), far = 30.4 - ease(t / 3) * 9.2 - ease((t - TIMES.sectors) / 3) * 0.8;
      cam.position.set(Math.sin(turn) * Math.cos(tilt) * far, Math.sin(tilt) * far, Math.cos(turn) * Math.cos(tilt) * far); cam.lookAt(0, 0, 0); cam.setViewOffset(w, h, 0.152 * w, -0.055 * h, w, h);
      const fade = 1 - ease((t - TIMES.sectors + 0.4) / 0.6); (lap.material as T.ShaderMaterial).uniforms.at.value = go; (lap.material as T.ShaderMaterial).uniforms.o.value = run > 0 ? fade : 0;
      const f = go * n, i = Math.floor(f) % n; spark.position.copy(at(d.line[i], 0.03).lerp(at(d.line[(i + 1) % n], 0.03), f % 1)); spark.visible = run > 0 && run < 1;
      (halo.material as T.ShaderMaterial).uniforms.o.value = 0.14 * lay;
      sectors.forEach((s, j) => { const a = t - TIMES.sectors - j * TIMES.sector, gone = zones.length ? 1 - ease((t - tDrs + 0.35) / 0.5) : 1; (s.m.material as T.ShaderMaterial).uniforms.p.value = ease(a / 1.1) * (gone > 0 ? 1 : 0); s.m.visible = a > 0 && gone > 0.02; pop(s.sign, Math.min((a - 0.5) / 0.5, gone)); });
      zones.forEach((z, j) => { const a = t - tDrs - 0.3 - j * 0.9; for (const m of z.m) { const v = (m.material as T.ShaderMaterial).uniforms; v.p.value = ease(a / 1); v.t.value = t; m.visible = a > 0; } pop(z.sign, (a - 0.4) / 0.5); });
    } };
  });
}
function dot() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, '#fff'); q.addColorStop(0.16, 'rgba(255,255,255,.95)'); q.addColorStop(0.3, 'rgba(255,255,255,.35)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c);
}
