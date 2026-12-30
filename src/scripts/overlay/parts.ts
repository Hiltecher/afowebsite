// Small pieces every overlay draws with. Text goes in as text, never as HTML.
// OBS 28 to 30 runs Chrome 103, so no `translate`, `rotate` or `scale` properties, no nesting, no color-mix() and no linear() in anything an overlay uses.
import { HELMET_SIZE, POSES } from '../../lib/poses';

export const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
export const img = (src: string, cls = '') => { const i = new Image(); i.alt = ''; if (cls) i.className = cls; i.src = src; return i; };
export const lap = (ms: number) => { const m = Math.floor(ms / 60000), s = ((ms % 60000) / 1000).toFixed(3); return m ? `${m}:${s.padStart(6, '0')}` : s; };
export const gap = (ms: number) => `+${(ms / 1000).toFixed(3)}`;
/** The stage is 1920 by 1080 and scales to whatever it is shown in. */
export const fit = (root: HTMLElement) => { const f = () => root.style.setProperty('--fit', String(Math.min(innerWidth / 1920, innerHeight / 1080))); f(); addEventListener('resize', f); };
/** A driver in his suit with his helmet on. */
export function man(s: { suit: string; lid: string; pose: string }, cls = 'man') {
  const m = el('div', cls), p = POSES[s.pose], lid = img(s.lid, 'lid');
  Object.assign(lid.style, { left: `${p.x * 100}%`, top: `${p.y * 100}%`, height: `${HELMET_SIZE * 100}%`, transform: `translate(-50%, -50%) rotate(${p.tilt}deg)` });
  m.append(img(s.suit, 'suit'), lid); return m;
}
export const logo = (s: { logo?: string; filter: string }, cls = '') => { const g = img(s.logo!, cls); g.style.filter = s.filter; return g; };
/** Long names are set smaller rather than cut off. */
export const squeeze = (e: HTMLElement, what = '.who strong, .li-name') => {
  for (const n of e.querySelectorAll<HTMLElement>(what)) {
    const box = getComputedStyle(n.parentElement!), room = Number(n.dataset.room) || n.parentElement!.clientWidth - parseFloat(box.paddingLeft) - parseFloat(box.paddingRight); n.style.fontSize = '';
    if (n.scrollWidth > room) n.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(n).fontSize) * (room / n.scrollWidth) * 0.98)}px`;
  }
};
/** Fetches pictures before they are shown. A slow one is not waited for forever. */
export const fetched = (urls: string[], most = 8000) => Promise.race([Promise.all([...new Set(urls.filter(Boolean))].map((u) => { const i = new Image(); i.src = u; return i.decode().catch(() => {}); })), new Promise((r) => setTimeout(r, most))]);
/** Runs `play` when OBS puts the source on air and `stop` when it takes it off. Anywhere else it plays when the page opens. */
export function onAir(play: () => void, stop: () => void) {
  let begun = false; const go = () => { begun = true; play(); };
  addEventListener('obsSourceActiveChanged', (e) => { if ((e as CustomEvent<{ active: boolean }>).detail?.active) go(); else { begun = true; stop(); } });
  if (!('obsstudio' in window)) go(); else setTimeout(() => { if (!begun) go(); }, 400); // the first showing can come before we listen
}
