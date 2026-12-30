// The race intro's globe: this season's tracks, the way from the last one to tonight's, and down to it.
import * as T from 'three';
import { ease, league, out, stage, words } from './gl';

export type World = Record<string, number[][] | string>;
export type Stop = { round: number; track: string; at: [number, number]; on: string };
const R = 1, rad = Math.PI / 180;
const spot = ([lat, lon]: [number, number], r = R) => new T.Vector3(r * Math.cos(lat * rad) * Math.cos(lon * rad), r * Math.sin(lat * rad), -r * Math.cos(lat * rad) * Math.sin(lon * rad));

export function globe(canvas: HTMLCanvasElement, world: World, stops: Stop[], now: number, line?: number[][]) {
  const color = league(canvas), here = stops.find((s) => s.round === now) ?? stops[0], from = [...stops].reverse().find((s) => s.round < now) ?? stops[stops.length - 1];
  return stage(canvas, (r, w, h) => {
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, w / h, 0.01, 50), all = new T.Group(); scene.add(all);
    // The map, painted once.
    const c = document.createElement('canvas'), W = 8192, H = 4096; c.width = W; c.height = H; const g = c.getContext('2d')!, x = (o: number) => ((o + 180) / 360) * W, y = (a: number) => ((90 - a) / 180) * H;
    g.fillStyle = '#0c0e14'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(255,255,255,.055)'; g.lineWidth = 3;
    for (let o = -180; o < 180; o += 15) { g.beginPath(); g.moveTo(x(o), 0); g.lineTo(x(o), H); g.stroke(); } for (let a = -75; a < 90; a += 15) { g.beginPath(); g.moveTo(0, y(a)); g.lineTo(W, y(a)); g.stroke(); }
    const hex = `#${color.getHexString()}`;
    for (const pass of [false, true]) for (const [name, rings] of Object.entries(world)) {
      if (typeof rings === 'string' || (name === here.on) !== pass) continue;
      g.beginPath(); for (const p of rings) { g.moveTo(x(p[0]), y(p[1])); for (let i = 2; i < p.length; i += 2) g.lineTo(x(p[i]), y(p[i + 1])); g.closePath(); }
      g.fillStyle = '#454853'; g.fill(); if (pass) { g.fillStyle = '#000'; g.fill(); g.fillStyle = hex; g.globalAlpha = 0.4; g.fill(); g.globalAlpha = 1; } g.strokeStyle = pass ? hex : '#15161b'; g.lineWidth = pass ? 7 : 4; g.stroke();
    }
    const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = r.capabilities.getMaxAnisotropy(); map.wrapS = T.RepeatWrapping;
    const ball = new T.Mesh(new T.SphereGeometry(R, 128, 96), new T.MeshStandardMaterial({ map, roughness: 0.75, metalness: 0.1 })); all.add(ball);
    const key = new T.DirectionalLight(0xffffff, 3.2), rim = new T.DirectionalLight(color, 4), low = new T.AmbientLight(0xffffff, 0.9); key.position.set(-2, 2.4, 3); rim.position.set(3, -0.5, -2.5); scene.add(key, rim, low);
    // Light round the edge.
    scene.add(new T.Mesh(new T.SphereGeometry(R * 1.16, 96, 64), new T.ShaderMaterial({ transparent: true, side: T.BackSide, depthWrite: false, blending: T.AdditiveBlending, uniforms: { c: { value: color } }, vertexShader: 'varying vec3 n; varying vec3 v; void main(){ n = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); v = normalize(p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform vec3 c; varying vec3 n; varying vec3 v; void main(){ float k = pow(clamp(dot(n, v), 0., 1.), 3.2); gl_FragColor = vec4(c, k * 1.5); }' })));
    // Pins, and the way here.
    const ring = (a: number, b: number, col: T.ColorRepresentation) => new T.Mesh(new T.RingGeometry(a, b, 48), new T.MeshBasicMaterial({ color: col, transparent: true, side: T.DoubleSide, depthWrite: false })), pins: T.Mesh[] = [];
    for (const s of stops) { const mine = s === here, p = spot(s.at, R * 1.004), a = ring(0, mine ? 0.012 : 0.008, '#fff'), b = ring(mine ? 0.019 : 0.013, mine ? 0.026 : 0.0165, mine ? hex : '#fff'); for (const m of [a, b]) { m.position.copy(p); m.lookAt(p.clone().multiplyScalar(2)); m.userData.mine = mine; all.add(m); pins.push(m); } }
    // Every track's name beside its pin, but for tonight's, which gets the big words.
    const told: Stop[] = [here]; for (const s of [from, ...stops]) if (told.every((o) => spot(o.at).angleTo(spot(s.at)) > 0.13)) told.push(s); // two next to each other would be written over one another
    const names = told.slice(1).map((s) => { const { map, ratio } = words(s.track, 90, '#fff', 800), m = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthWrite: false })); m.center.set(-0.09 / ratio * 2, 0.5); m.scale.set(0.05 * ratio, 0.05, 1); m.position.copy(spot(s.at, R * 1.02)); all.add(m); return m; });
    // Tonight's track, lying on the ground there. It grows as we come down.
    const plan = new T.Group(); if (line) {
      const k = 1 / Math.max(...line.map((p) => Math.hypot(p[0], p[2]))), ring = new T.CatmullRomCurve3(line.map((p) => new T.Vector3(p[0] * k, -p[2] * k, 0)), true); plan.add(new T.Mesh(new T.TubeGeometry(ring, 500, 0.045, 6, true), new T.MeshBasicMaterial({ color: '#fff' })));
      const lat = here.at[0] * rad, lon = here.at[1] * rad, north = new T.Vector3(-Math.sin(lat) * Math.cos(lon), Math.cos(lat), Math.sin(lat) * Math.sin(lon)), east = new T.Vector3(-Math.sin(lon), 0, -Math.cos(lon)); plan.matrixAutoUpdate = false; plan.userData = { basis: new T.Matrix4().makeBasis(east, north, spot(here.at)), at: spot(here.at, R * 1.004) }; all.add(plan);
    }
    const pulses = [0, 1].map(() => { const m = ring(0.03, 0.035, hex), p = spot(here.at, R * 1.005); m.position.copy(p); m.lookAt(p.clone().multiplyScalar(2)); all.add(m); return m; });
    const A = spot(from.at), B = spot(here.at), angle = A.angleTo(B), pts = Array.from({ length: 81 }, (_, i) => { const k = i / 80, s = Math.sin(angle) || 1; return A.clone().multiplyScalar(Math.sin((1 - k) * angle) / s).add(B.clone().multiplyScalar(Math.sin(k * angle) / s)).multiplyScalar(1.004 + Math.sin(k * Math.PI) * Math.min(0.22, angle * 0.16)); });
    const N = 160, way = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), N, 0.0042, 8), new T.MeshBasicMaterial({ color: hex, transparent: true })), head = new T.Mesh(new T.SphereGeometry(0.011, 16, 12), new T.MeshBasicMaterial({ color: '#fff' })), curve = new T.CatmullRomCurve3(pts); all.add(way, head);
    // The camera stays; the globe turns under it.
    const face = (p: T.Vector3, tilt: number) => { const lat = Math.asin(p.y / p.length()), lon = Math.atan2(p.x, p.z); return [lat - tilt, -lon] as const; }, a = face(A, 0.1), b = face(B, 0.02), turn = ((((b[1] - a[1]) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    return { scene, cam, frame: (t) => {
      const up = out(t / 1.4), go = ease((t - 1.2) / 2.6), near = ease((t - 3.7) / 2.2), dive = line ? ease((t - 6.3) / 2) : 0;
      all.rotation.set(a[0] + (b[0] - a[0]) * go, a[1] + turn * go - (1 - up) * 1.4 + (1 - near) * 0.05 * Math.sin(t * 0.7), 0, 'XYZ');
      const d = 4.6 - up * 0.75 - near * 1.95 - dive * 0.42; cam.position.set(0, 0, d); cam.lookAt(0, 0, 0); cam.setViewOffset(w, h, -(0.19 * near + 0.05 * dive) * w, (0.045 + 0.125 * near - 0.17 * dive) * h - (1 - up) * 0.4 * h, w, h);
      way.geometry.setDrawRange(0, Math.floor(N * go) * 48); head.position.copy(curve.getPoint(go)); head.visible = go > 0 && go < 1; way.visible = near < 0.98; (way.material as T.MeshBasicMaterial).opacity = 1 - near; for (const m of names) m.material.opacity = (1 - near) * Math.min(1, Math.max(0, m.position.clone().applyEuler(all.rotation).z * 4 - 0.6));
      if (line) { const v = 0.0001 + ease((t - 5) / 1.6) * 0.055 + dive * 0.045; plan.matrix.copy(plan.userData.basis).scale(new T.Vector3(v, v, v)).setPosition(plan.userData.at); plan.visible = t > 5; pins.forEach((p) => p.scale.setScalar(Math.max(0.001, 1 - ease((t - 4.9) / 0.7)))); }
      pulses.forEach((m, i) => { const k = ((t * 0.7 + i / 2) % 1); m.scale.setScalar(0.5 + k * 2.6); (m.material as T.MeshBasicMaterial).opacity = go > 0.9 ? (1 - k) * (line ? 1 - ease((t - 5) / 0.8) : 1) : 0; });
    } };
  });
}
