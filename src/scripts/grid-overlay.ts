// Plays the starting grid on the stream (/overlay/grid). Everything from the race server is written as text, never as HTML.
// It listens to the live hub, which locks the order when qualifying ends (src/lib/racecentre/quali.ts), and plays each time OBS shows it.
import { HELMET_SIZE, POSES } from '../lib/poses';
import { pretend, rowsOf, slots, usable, type GridData, type Slot } from '../lib/overlay/grid';
import type { Quali } from '../lib/racecentre/quali';
import type { Update } from '../lib/racecentre/feed';

const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const img = (src: string, cls = '') => { const i = new Image(); i.alt = ''; if (cls) i.className = cls; i.src = src; return i; };
const lap = (ms: number) => { const m = Math.floor(ms / 60000), s = ((ms % 60000) / 1000).toFixed(3); return m ? `${m}:${s.padStart(6, '0')}` : s; };
/** Distance from one grid box to the next, and from one row to the next, on the strip of track. */
const STEP = 176, ROW = STEP * 2;

export function gridOverlay(root: HTMLElement) {
  const data = JSON.parse(root.querySelector('[data-grid]')!.textContent!) as GridData, ask = new URLSearchParams(location.search), $ = (s: string) => root.querySelector<HTMLElement>(s)!;
  const league = /2/.test(ask.get('league') ?? '') ? 'L2' : 'L1', demo = ask.has('demo'), only = ask.get('view') === 'board', sec = (k: string, d: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number(ask.get(k)) || d)) * 1000;
  const EACH = sec('row', 4.5, 2, 20), HOLD = sec('board', 12, 3, 600);
  root.dataset.league = league;
  const fit = () => root.style.setProperty('--fit', String(Math.min(innerWidth / 1920, innerHeight / 1080))); fit(); addEventListener('resize', fit);

  // ---------- The result ----------
  let q: Quali | null = demo ? pretend(data, league) : null, ws: WebSocket | null = null, again = 0, fresh: (() => void)[] = [];
  const listen = () => {
    clearTimeout(again);
    if (demo || ws) return;
    const s = (ws = new WebSocket(root.dataset.url!)); let wait = 5000;
    s.onmessage = (m) => {
      const u = JSON.parse(m.data) as Update;
      if (u.t !== 'session' || u.league !== league) return;
      if (u.quali) q = u.quali;
      fresh.splice(0).forEach((f) => f());
      if (only) board(false);
      // Locked: nothing more to hear. Not qualifying: look again later, so an overlay left open doesn't keep the hub awake.
      if (u.session?.kind !== 'qualifying' || !u.session.live) { wait = u.quali && !u.quali.open && usable(u.quali, Date.now()) ? 0 : 120_000; if (ws === s) ws = null; s.close(); if (wait) again = window.setTimeout(listen, wait); }
    };
    s.onclose = s.onerror = () => { if (ws !== s) return; ws = null; again = window.setTimeout(listen, wait); };
  };
  /** The newest result, or what we have if the hub doesn't answer in time. */
  const newest = () => (demo ? Promise.resolve() : new Promise<void>((ok) => { fresh.push(ok); listen(); setTimeout(ok, 3000); }));

  // ---------- Drawing ----------
  const card = (s: Slot, side: 'l' | 'r') => {
    const c = el('div', `card ${side}${s.ink ? ' ink' : ''}`), body = el('div', 'body'), man = el('div', 'man'), bar = el('div', 'bar'), p = POSES[s.pose]; c.style.setProperty('--team', s.color);
    const lid = img(s.lid, 'lid'); Object.assign(lid.style, { left: `${p.x * 100}%`, top: `${p.y * 100}%`, height: `${HELMET_SIZE * 100}%`, rotate: `${p.tilt}deg` });
    man.append(img(s.suit, 'suit'), lid);
    if (s.logo) { const g = img(s.logo, 'mark'); g.style.filter = s.filter; body.append(g); }
    body.append(el('b', s.pos > 9 ? 'pos two' : 'pos', String(s.pos)));
    const who = el('div', 'who'), time = el('div', 'time'), name = el('strong', '', s.name); who.append(name, el('span', '', s.team));
    if (s.gap !== null) time.append(el('span', '', `+${(s.gap / 1000).toFixed(3)}`)); else if (s.pos === 1 && s.time) time.append(el('span', '', 'Pole'));
    time.append(el('strong', '', s.time ? lap(s.time) : 'No time')); if (!s.time) time.classList.add('none');
    bar.append(who, time); c.append(body, man, bar);
    return c;
  };
  /** Long names are set smaller rather than cut off. */
  const squeeze = (e: HTMLElement) => { for (const n of e.querySelectorAll<HTMLElement>('.who strong, .li-name')) { const room = n.parentElement!.clientWidth; if (n.scrollWidth > room) n.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(n).fontSize) * (room / n.scrollWidth) * 0.98)}px`; } };
  const track = (all: Slot[]) => {
    const t = $('.lane'); t.replaceChildren(el('i', 'line'));
    all.forEach((s, i) => { const b = el('div', `box ${i % 2 ? 'r' : 'l'}`); b.style.top = `${i * STEP}px`; b.append(el('span', '', String(s.pos))); if (s.car) b.append(img(s.car)); t.append(b); });
  };
  const board = (moving = true) => {
    const b = $('.board'), all = usable(q, Date.now()) ? slots(q, data, league) : [];
    if (!all.length) { b.classList.remove('on'); return; }
    title(b.querySelector('h2')!); b.querySelector('p')!.textContent = where();
    const list = b.querySelector<HTMLElement>('ol')!; list.style.setProperty('--n', String(Math.max(20, all.length) + 1));
    list.replaceChildren(...all.map((s, i) => {
      const li = el('li', i % 2 ? 'r' : 'l'), tile = el('span', 'tile'), name = el('span', 'li-who'); li.style.setProperty('--i', String(i)); tile.style.background = s.color;
      if (s.logo) { const g = img(s.logo); g.style.filter = s.filter; tile.append(g); }
      name.append(el('strong', 'li-name', s.name)); li.append(el('b', '', String(s.pos)), tile, name, el('em', '', s.time ? (s.gap !== null ? `+${(s.gap / 1000).toFixed(3)}` : lap(s.time)) : 'No time'));
      return li;
    }));
    b.classList.toggle('still', !moving); b.classList.add('on'); squeeze(list);
  };
  const title = (e: Element) => { e.textContent = q?.open ? 'Provisional grid' : 'Starting grid'; };
  const where = () => [league === 'L1' ? 'League 1' : 'League 2', q?.round ? `Round ${q.round}` : '', q?.track ?? ''].filter(Boolean).join(', ');

  // ---------- Playing ----------
  let run = 0;
  const clear = () => { for (const s of ['.intro', '.show', '.board']) $(s).classList.remove('on'); $('.cards').replaceChildren(); };
  const play = async () => {
    const mine = ++run, pause = (t: number) => new Promise<boolean>((r) => setTimeout(() => r(run === mine), t));
    clear(); await newest();
    if (run !== mine) return;
    if (only) { board(); return; }
    if (!usable(q, Date.now())) return; // nothing to show, so nothing on the stream
    const all = slots(q, data, league), rows = rowsOf(all);
    root.querySelectorAll('[data-title]').forEach(title); $('.intro p').textContent = where();
    track(all); const lane = $('.lane'); lane.style.transition = 'none'; lane.style.transform = 'translateY(130px)';
    // Every picture is fetched before the first one is shown. A slow one is not waited for forever.
    await Promise.race([Promise.all([...new Set(all.flatMap((s) => [s.suit, s.lid, s.car, s.logo ?? '']).filter(Boolean))].map((u) => { const i = new Image(); i.src = u; return i.decode().catch(() => {}); })), pause(8000)]);
    if (!(await pause(150))) return;
    $('.intro').classList.add('on'); if (!(await pause(3400))) return;
    $('.intro').classList.remove('on'); if (!(await pause(450))) return;
    $('.show').classList.add('on'); if (!(await pause(500))) return;
    for (const [i, r] of rows.entries()) {
      lane.style.transition = ''; lane.style.transform = `translateY(${-i * ROW}px)`;
      const old = [...$('.cards').children]; old.forEach((c) => c.classList.add('off')); setTimeout(() => old.forEach((c) => c.remove()), 420);
      if (old.length && !(await pause(260))) return;
      const now = r.map((s, k) => card(s, k ? 'r' : 'l')); $('.cards').append(...now); now.forEach(squeeze);
      if (!(await pause(EACH))) return;
    }
    [...$('.cards').children].forEach((c) => c.classList.add('off')); $('.show').classList.remove('on'); if (!(await pause(600))) return;
    board(); if (!(await pause(HOLD))) return;
    $('.board').classList.remove('on');
  };
  // OBS says when the source goes on and off air. Anywhere else it plays when the page opens.
  const obs = 'obsstudio' in window;
  addEventListener('obsSourceActiveChanged', (e) => { const on = (e as CustomEvent<{ active: boolean }>).detail?.active; if (on) void play(); else { run++; clear(); } });
  if (!demo) listen();
  if (!obs) void play(); else setTimeout(() => { if (!run) void play(); }, 400); // the first showing can come before we listen
  (window as unknown as { playGrid: () => void }).playGrid = () => void play();
}
