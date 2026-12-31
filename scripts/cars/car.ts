import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const q = new URLSearchParams(location.search), car = q.get('car')!, skin = q.get('skin'), W = +(q.get('w') ?? 1600), H = +(q.get('h') ?? 800);
const az = +(q.get('az') ?? 35), el = +(q.get('el') ?? 9), fov = +(q.get('fov') ?? 18), zoom = +(q.get('zoom') ?? 1);
(async () => {
  const { groups, mats } = await fetch(`${car}/car.json`).then((r) => r.json()), bin = await fetch(`${car}/car.bin`).then((r) => r.arrayBuffer());
  const sk = skin ? await fetch(`${skin}/skin.json`).then((r) => r.json()) : { own: [], helmet: [] }, own: string[] = sk.own;
  const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(W, H); r.setClearColor(0, 0);
  r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = +(q.get('exp') ?? 1); document.body.style.margin = '0'; document.body.append(r.domElement);
  const s = new T.Scene(), pm = new T.PMREMGenerator(r);
  // A studio: dark room, long strip lights above and to the sides, a soft floor bounce.
  const room = new T.Scene(); room.background = new T.Color(0x0c0c0e);
  const strip = (w: number, h: number, x: number, y: number, z: number, i: number) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(i, i, i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
  strip(1.6, 14, 0, 7, 0, 7); strip(1.1, 14, 6, 4.2, 0, 7); strip(1.1, 14, -6, 4.2, 0, 7); strip(10, 3, 0, 3, 11, 5); strip(10, 3, 0, 3, -11, 4); strip(30, 30, 0, -6, 0, .22);
  s.environment = pm.fromScene(room, .03).texture; s.environmentIntensity = 1.0;
  const key = new T.DirectionalLight(0xffffff, 1.6); key.position.set(4, 8, 5); s.add(key); const rim = new T.DirectionalLight(0xffffff, .8); rim.position.set(-6, 5, -6); s.add(rim);
  const cache = new Map<string, Promise<T.Texture>>(), ld = new T.TextureLoader();
  const tx = (name: string, part: 'c' | 'a', rgb = true) => { const base = own.includes(name) ? skin : car, u = `${base}/${encodeURIComponent(name)}.${part}.${part === 'c' ? 'jpg' : 'png'}`; if (!cache.has(u + rgb)) cache.set(u + rgb, ld.loadAsync(u).then((t) => { t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 16; if (part === 'c' && rgb) t.colorSpace = T.SRGBColorSpace; return t; })); return cache.get(u + rgb)!; };
  const g0 = new T.Group(); s.add(g0); let tris = 0;
  for (const g of groups) {
    const m = mats[g.mat]; if (/MultiMap/.test(m.shader)) m.blend = 0; const p = m.props, geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(bin, g.p[0], g.p[1]), 3)); geo.setAttribute('normal', new T.BufferAttribute(new Float32Array(bin, g.nn[0], g.nn[1]), 3)); geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(bin, g.u[0], g.u[1]), 2)); geo.setIndex(new T.BufferAttribute(new Uint32Array(bin, g.i[0], g.i[1]), 1)); tris += g.i[1] / 3;
    const D = m.tex.txDiffuse, map = await tx(D, 'c').catch(() => null), alpha = await tx(D, 'a').catch(() => null);
    const paint = /Chassis_(CF|PS)|Halo$|RSS4_Chassis|2024_Chassis_P|2024_Halo/.test(m.name) && !/DULL/.test(m.name), metal = /Chassis_M|Metal|Trans|Rim|Gunmetal|Gold|Tailpipe|WHEELNUT/i.test(m.name), tyre = /T1|Tire/i.test(m.name) && /Tyres/i.test(m.shader), glass = /glass/i.test(m.name);
    const mat = new T.MeshPhysicalMaterial({ map, side: T.DoubleSide, roughness: tyre ? .82 : paint ? .42 : metal ? .38 : .6, metalness: metal ? .75 : 0, clearcoat: paint ? (/CF2/.test(m.name) ? .25 : .8) : 0, clearcoatRoughness: .07, envMapIntensity: /CF2/.test(m.name) ? .45 : 1 });
    if (m.blend || m.alphaTest) { mat.transparent = !!m.blend; mat.alphaMap = null; if (m.alphaTest) mat.alphaTest = .5; mat.depthWrite = !m.blend; mat.polygonOffset = true; mat.polygonOffsetFactor = -1; }
    if (glass) { mat.opacity = .25; mat.transparent = true; }
    const det = p.useDetail && m.tex.txDetail ? await tx(m.tex.txDetail, 'c').catch(() => null) : null, maps = m.tex.txMaps ? await tx(m.tex.txMaps, 'c', false).catch(() => null) : null;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uA = { value: alpha }; sh.uniforms.uD = { value: det }; sh.uniforms.uM = { value: maps }; sh.uniforms.uK = { value: p.detailUVMultiplier ?? 1 };
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uA,uD,uM;uniform float uK;')
        .replace('#include <map_fragment>', `#include <map_fragment>\n float al=texture2D(uA,vMapUv).g;${det && !m.blend ? 'vec3 dt=texture2D(uD,vMapUv*uK).rgb;diffuseColor.rgb*=mix(dt,vec3(1.),al);' : ''}${m.blend || m.alphaTest ? 'diffuseColor.a*=al;' : ''}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${maps && !tyre ? 'roughnessFactor=clamp(roughnessFactor*(1.45-.75*texture2D(uM,vMapUv).g),.08,1.);' : ''}`);
    };
    mat.customProgramCacheKey = () => `${!!det}${!!maps}${m.blend}${m.alphaTest}${tyre}`;
    g0.add(new T.Mesh(geo, mat));
  }
  // The driver: the helmet shape and paint the skin names, sat in the cockpit, on dark shoulders.
  const seat = car === 'l1' ? [0, -.60, -.02] : [0, -.66, -.06], hm = sk.paint ? await ld.loadAsync(`${skin}/helmet.c.jpg`) : null; if (hm) { hm.flipY = false; hm.colorSpace = T.SRGBColorSpace; hm.wrapS = hm.wrapT = T.RepeatWrapping; hm.anisotropy = 16; }
  const drv = new T.Group(); for (const h of sk.helmet) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(h.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(h.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(h.u, 2)); g.setIndex(h.i); drv.add(new T.Mesh(g, h.kind === 'visor' ? new T.MeshPhysicalMaterial({ color: 0x07080c, roughness: .06, clearcoat: 1, side: T.DoubleSide }) : new T.MeshPhysicalMaterial({ map: hm, color: hm ? 0xffffff : 0x17171a, roughness: .35, clearcoat: 1, clearcoatRoughness: .05, side: T.DoubleSide }))); }
  drv.position.set(seat[0] + +(q.get('hx') ?? 0), seat[1] + +(q.get('hy') ?? 0), seat[2] + +(q.get('hz') ?? 0)); g0.add(drv);
  if (sk.helmet.length) { const body = new T.Mesh(new T.SphereGeometry(1, 32, 24), new T.MeshStandardMaterial({ color: 0x101012, roughness: .9 })); body.scale.set(.2, .13, .2); body.position.set(0, seat[1] + 1.05, seat[2] + .1); g0.add(body); }
  const box = new T.Box3().setFromObject(g0), c = box.getCenter(new T.Vector3());
  const aim = (az: number, el: number, fov: number, W: number, H: number, zoom: number) => {
  const cam = new T.PerspectiveCamera(fov, W / H, .1, 100), a = az * Math.PI / 180, e = el * Math.PI / 180;
  const dir = new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); cam.position.copy(c).addScaledVector(dir, 20); cam.lookAt(c); cam.updateMatrixWorld();
  // Fit the real outline of the car, not its box: move in until it just fills the frame.
  const up = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1), rt = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), v = new T.Vector3(), t = Math.tan(fov * Math.PI / 360), at = c.clone(); let dist = 14;
  for (let n = 0; n < 12; n++) {
    cam.position.copy(at).addScaledVector(dir, dist); cam.lookAt(at); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    g0.children.forEach((o: any) => { const P = o.geometry?.attributes.position; if (!P) return; for (let i = 0; i < P.count; i += 7) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } });
    at.addScaledVector(rt, (x0 + x1) / 2 * dist * t * W / H).addScaledVector(up, ((y0 + y1) / 2 - .02) * dist * t); dist = Math.max(4.2, dist * (1 + .8 * (Math.max((x1 - x0) / 2, (y1 - y0) / 2) / (.94 * zoom) - 1)));
  }
  cam.position.copy(at).addScaledVector(dir, dist); cam.lookAt(at);
  return cam; };
  const ready = await fetch(`${car}/shadow.png`).then((x) => x.ok).catch(() => false);
  if (q.get('shadow') !== '0') {
    const R = 1024, cv = document.createElement('canvas'); cv.width = cv.height = R; const cx = cv.getContext('2d')!, L = 3.6;
    const pt = new T.Vector3(); cx.fillStyle = '#000';
    const soft = (blur: number, a: number, yMax: number) => { const t = document.createElement('canvas'); t.width = t.height = R; const c2 = t.getContext('2d')!; c2.fillStyle = '#000'; g0.traverse((o: any) => { if (!o.isMesh) return; o.updateWorldMatrix(true, false); const P = o.geometry.attributes.position, I = o.geometry.index; c2.beginPath(); for (let i = 0; i < I.count; i += 3) { let low = 9; const xy: number[] = []; for (let k = 0; k < 3; k++) { pt.fromBufferAttribute(P, I.getX(i + k)).applyMatrix4(o.matrixWorld); low = Math.min(low, pt.y); xy.push((pt.x / L * .5 + .5) * R, ((pt.z - c.z) / L * .5 + .5) * R); } if (low < yMax) { c2.moveTo(xy[0], xy[1]); c2.lineTo(xy[2], xy[3]); c2.lineTo(xy[4], xy[5]); c2.closePath(); } } c2.fill(); }); cx.globalAlpha = a; cx.filter = `blur(${blur}px)`; cx.drawImage(t, 0, 0); };
    if (!ready) { soft(34, .5, .5); soft(12, .55, .16); soft(5, .75, .045); (window as any).shadow = cv.toDataURL(); }
    const st = ready ? await ld.loadAsync(`${car}/shadow.png`) : new T.CanvasTexture(cv), fl = new T.Mesh(new T.PlaneGeometry(L * 2, L * 2), new T.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, toneMapped: false })); st.flipY = false; fl.rotation.x = Math.PI / 2; (fl.material as T.MeshBasicMaterial).side = T.DoubleSide; fl.position.set(0, box.min.y + .002, c.z); fl.renderOrder = -1; s.add(fl);
  }
  const views: any[] = q.get('views') ? JSON.parse(q.get('views')!) : [[az, el, fov, W, H, zoom]], out: string[] = [];
  for (const [a, e, f, w, h, z = 1, li = 1] of views) { s.environmentIntensity = li; r.setSize(w, h); r.render(s, aim(a, e, f, w, h, z)); out.push(r.domElement.toDataURL('image/png')); await new Promise((k) => setTimeout(k)); }
  (window as any).shots = out;  (window as any).done = `${tris} triangles, ${groups.length} parts, ${JSON.stringify(box.min.toArray().map((x) => +x.toFixed(2)))} ${JSON.stringify(box.max.toArray().map((x) => +x.toFixed(2)))}`;
})().catch((e) => { (window as any).done = 'ERR ' + e.stack; });
