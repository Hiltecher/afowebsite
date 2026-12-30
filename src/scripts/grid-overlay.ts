// Plays the starting grid on the stream (/overlay/grid). Everything from the race server is written as text, never as HTML.
// It listens to the live hub, which locks the order when qualifying ends (src/lib/racecentre/quali.ts), and plays each time OBS shows it.
// ?style= picks how: the lower third with a strip of track (as it was first made), full screen (full.ts) or one long pan along the cars (pan.ts).
import { pretend, rowsOf, slots, usable, type GridData, type Slot } from '../lib/overlay/grid';
import type { Quali } from '../lib/racecentre/quali';
import type { Update } from '../lib/racecentre/feed';
import { el, fetched, fit, gap, img, lap, logo, man, onAir, squeeze } from './overlay/parts';
import { full } from './overlay/full';
import { pan } from './overlay/pan';

/** Distance from one grid box to the next, and from one row to the next, on the strip of track. */
const STEP = 176, ROW = STEP * 2;

export function gridOverlay(root: HTMLElement) {
  const data = JSON.parse(root.querySelector('[data-grid]')!.textContent!) as GridData, ask = new URLSearchParams(location.search), $ = (s: string) => root.querySelector<HTMLElement>(s)!;
  const league = /2/.test(ask.get('league') ?? '') ? 'L2' : 'L1', demo = ask.has('demo'), only = ask.get('view') === 'board', style = ({ full, pan } as Record<string, typeof full>)[ask.get('style') ?? ''], sec = (k: string, d: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number(ask.get(k)) || d)) * 1000;
  const EACH = sec('row', 4.5, 2, 20), HOLD = sec('board', 12, 3, 600);
  root.dataset.league = league; if (style) root.dataset.style = ask.get('style')!; fit(root);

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
    const c = el('div', `card ${side}${s.ink ? ' ink' : ''}`), body = el('div', 'body'), bar = el('div', 'bar'); c.style.setProperty('--team', s.color);
    if (s.logo) body.append(logo(s, 'mark'));
    body.append(el('b', s.pos > 9 ? 'pos two' : 'pos', String(s.pos)));
    const who = el('div', 'who'), time = el('div', 'time'), name = el('strong', '', s.name); who.append(name, el('span', '', s.team));
    if (s.gap !== null) time.append(el('span', '', gap(s.gap))); else if (s.pos === 1 && s.time) time.append(el('span', '', 'Pole'));
    time.append(el('strong', '', s.time ? lap(s.time) : 'No time')); if (!s.time) time.classList.add('none');
    bar.append(who, time); c.append(body, man(s), bar);
    return c;
  };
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
      if (s.logo) tile.append(logo(s));
      name.append(el('strong', 'li-name', s.name)); li.append(el('b', '', String(s.pos)), tile, name, el('em', '', s.time ? (s.gap !== null ? gap(s.gap) : lap(s.time)) : 'No time'));
      return li;
    }));
    b.classList.toggle('still', !moving); b.classList.add('on'); squeeze(list);
  };
  const called = () => (q?.open ? 'Provisional grid' : 'Starting grid'), title = (e: Element) => { e.textContent = called(); };
  const where = () => [league === 'L1' ? 'League 1' : 'League 2', q?.round ? `Round ${q.round}` : '', q?.track ?? ''].filter(Boolean).join(', ');

  // ---------- Playing ----------
  let run = 0;
  const clear = () => { for (const s of ['.intro', '.show', '.board']) $(s).classList.remove('on'); $('.cards').replaceChildren(); $('.full').className = 'full'; $('.full').replaceChildren(); };
  const play = async () => {
    const mine = ++run, pause = (t: number) => new Promise<boolean>((r) => setTimeout(() => r(run === mine), t));
    clear(); await newest();
    if (run !== mine) return;
    if (only) { board(); return; }
    if (!usable(q, Date.now())) return; // nothing to show, so nothing on the stream
    const all = slots(q, data, league), rows = rowsOf(all);
    root.querySelectorAll('[data-title]').forEach(title); $('.intro p').textContent = where();
    // Every picture is fetched before the first one is shown.
    await fetched(all.flatMap((s) => [...(ask.get('style') === 'pan' ? [s.side] : [s.suit, s.lid, style ? s.nose : s.car]), s.logo ?? '']));
    if (!(await pause(150))) return;
    if (style) {
      const at = $('.full'); if (!(await style(at, { all, each: EACH, title: called(), where: where(), pause })) || run !== mine) return;
      board(); if (!(await pause(700))) return;
      at.replaceChildren(); if (await pause(HOLD)) $('.board').classList.remove('on');
      return;
    }
    track(all); const lane = $('.lane'); lane.style.transition = 'none'; lane.style.transform = 'translateY(130px)'; void lane.offsetWidth;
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
  if (!demo) listen();
  onAir(() => void play(), () => { run++; clear(); });
  (window as unknown as { playGrid: () => void }).playGrid = () => void play();
}
