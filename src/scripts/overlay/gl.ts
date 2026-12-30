// What the globe and the track share: one small three.js stage per scene, drawn only while its scene is on screen.
import * as T from 'three';

export type Stage = { start: () => void; stop: () => void };
/** The league's colour, from the page. */
export const league = (at: HTMLElement) => new T.Color(getComputedStyle(at).getPropertyValue('--lg').trim() || '#ff0000');
/** `make` builds the scene once and returns what to do in every frame, with the seconds since it came on. Null if this browser has no WebGL: then the flat version stays. */
export function stage(canvas: HTMLCanvasElement, make: (r: T.WebGLRenderer, w: number, h: number) => { scene: T.Scene; cam: T.PerspectiveCamera; frame: (t: number) => void }): Stage | null {
  let r: T.WebGLRenderer;
  try { r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch { return null; }
  const w = 1920, h = 1080; r.setPixelRatio(1); r.setSize(w, h, false); r.outputColorSpace = T.SRGBColorSpace;
  const s = make(r, w, h); let on = 0, t0 = 0;
  const tick = (now: number) => { if (!on) return; s.frame((now - t0) / 1000); r.render(s.scene, s.cam); on = requestAnimationFrame(tick); };
  s.frame(0); r.render(s.scene, s.cam); // the first picture, so nothing has to be compiled on air
  return { start: () => { cancelAnimationFrame(on); t0 = performance.now(); on = requestAnimationFrame(tick); }, stop: () => { cancelAnimationFrame(on); on = 0; } };
}
export const ease = (x: number) => { const v = Math.min(1, Math.max(0, x)); return v * v * v * (v * (v * 6 - 15) + 10); };
export const out = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
/** Black words on a plate, for a sign standing beside the track. */
export function plate(text: string, color: string): { map: T.CanvasTexture; ratio: number } {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, font = "900 150px 'Big Shoulders Display'"; g.font = font; c.width = Math.ceil(g.measureText(text).width) + 76; c.height = 172;
  g.font = font; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; g.textBaseline = 'middle'; g.fillText(text, 38, 94); const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; return { map, ratio: c.width / c.height };
}
/** Words as a see-through picture. */
export function words(text: string, size: number, color: string, weight = 900): { map: T.CanvasTexture; ratio: number } {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, font = `${weight} ${size}px 'Big Shoulders Display'`; g.font = font; c.width = Math.ceil(g.measureText(text).width) + 20; c.height = Math.ceil(size * 1.1);
  g.font = font; g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 10, c.height * 0.52); const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; return { map, ratio: c.width / c.height };
}
