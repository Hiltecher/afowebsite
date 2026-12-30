// Plays the starting grid on the stream (/overlay/grid). Everything from the race server is written as text, never as HTML.
// It listens to the live hub, which locks the order when qualifying ends (src/lib/racecentre/quali.ts), and plays each time OBS shows it.
import { names, nth, pretend, rowsOf, slots, usable, type GridData, type Slot } from '../lib/overlay/grid';
import type { Quali } from '../lib/racecentre/quali';
import type { Update } from '../lib/racecentre/feed';
import { collect, drop, frames, screen, type Frames } from './overlay/film';
import { el, fetched, fit, gap, img, lap, logo, man, onAir, squeeze } from './overlay/parts';

/** Distance from one grid box to the next, and from one row to the next, on the strip of track. AT: where the row in the picture stands. */
const STEP = 186, ROW = STEP * 2, AT = 330;

export function gridOverlay(root: HTMLElement) {
  const data = JSON.parse(root.querySelector('[data-grid]')!.textContent!) as GridData, ask = new URLSearchParams(location.search), $ = (s: string) => root.querySelector<HTMLElement>(s)!;
  const league = /2/.test(ask.get('league') ?? '') ? 'L2' : 'L1', demo = ask.has('demo'), only = ask.get('view') === 'board', sec = (k: string, d: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number(ask.get(k)) || d)) * 1000;
  const EACH = sec('row', 5, 3, 20), HOLD = sec('board', 12, 3, 600);
  root.dataset.league = league; fit(root);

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
  type Side = { root: HTMLElement; play: () => void; stop: () => void; film: Frames | null };
  /** The driver himself: his film, or his picture if there is none. */
  const figure = (s: Slot, film: Frames | null) => {
    const f = el('div', 'fig'); if (!film) { f.append(man(s)); return { f, play: () => {}, stop: () => {} }; }
    const { canvas, play, stop } = screen(film); f.append(canvas); return { f, play, stop };
  };
  const side = (s: Slot, k: 'l' | 'r', film: Frames | null): Side => {
    const c = el('div', `side ${k}${s.ink ? ' ink' : ''}`), edge = el('div', 'edge'), team = el('span', 'e-name', s.team), words = el('div', 'words'), pos = el('b', 'w-pos', String(s.pos)), foot = el('div', 'w-foot'), n = names(s.name), him = figure(s, film);
    c.style.setProperty('--team', s.color); c.style.setProperty('--say', s.say);
    c.append(el('div', 'glow')); if (s.logo) c.append(logo({ logo: s.logo, filter: 'brightness(0) invert(1)' }, 'ghost'));
    if (s.logo) edge.append(logo(s, 'e-logo')); edge.append(team);
    pos.append(el('sup', '', nth(s.pos))); foot.append(el('strong', '', s.time ? lap(s.time) : 'No time')); const under = s.gap !== null ? gap(s.gap) : s.pos === 1 && s.time ? 'Pole position' : ''; if (under) foot.append(el('span', '', under));
    const last = el('div', 'w-last'); last.append(el('strong', '', n.last)); words.append(el('span', 'w-first', n.first), last, foot);
    c.append(him.f, el('div', 'shade'), pos, words, edge); return { root: c, play: him.play, stop: him.stop, film };
  };
  /** The strip of track with everyone's car on it, and beside it the order as it fills in. */
  const track = (all: Slot[]) => {
    const t = $('.lane'); t.replaceChildren(el('i', 'line'));
    all.forEach((s, i) => { const b = el('div', `box ${i % 2 ? 'r' : 'l'}`); b.style.top = `${i * STEP}px`; b.style.setProperty('--team', s.say); if (s.car) b.append(img(s.car)); t.append(b); });
    const h = Math.min(84, Math.floor(1048 / Math.ceil(all.length / 2)));
    for (const k of [0, 1]) $(k ? '.order.r' : '.order.l').replaceChildren(...all.filter((_, i) => i % 2 === k).map((s) => {
      const o = el('div', 'o'), tile = el('i'); o.style.height = `${h - 8}px`; o.style.marginBottom = '8px'; tile.style.background = s.color; if (s.logo) tile.append(logo(s)); const n = el('span', 'o-who'); n.append(el('strong', '', names(s.name).last)); o.append(el('b', '', String(s.pos)), tile, n); return o;
    }));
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
  const title = (e: Element) => { e.textContent = q?.open ? 'Provisional grid' : 'Starting grid'; };
  const where = () => [league === 'L1' ? 'League 1' : 'League 2', q?.round ? `Round ${q.round}` : '', q?.track ?? ''].filter(Boolean).join(', ');

  // ---------- Playing ----------
  let run = 0, now: Side[] = [];
  const PARTS = ['.back', '.strip', '.order.l', '.order.r', '.intro', '.board'];
  const clear = () => { for (const s of PARTS) $(s).classList.remove('on'); for (const n of now) { n.stop(); drop(n.film); } now = []; $('.sides').replaceChildren(); $('.pole').replaceChildren(); root.classList.remove('rush'); };
  const films = (r: Slot[]) => Promise.all(r.map((s) => frames(s.film)));
  const play = async () => {
    const mine = ++run, pause = (t: number) => new Promise<boolean>((r) => setTimeout(() => r(run === mine), t));
    clear(); await newest();
    if (run !== mine) return;
    if (only) { board(); return; }
    if (!usable(q, Date.now())) return; // nothing to show, so nothing on the stream
    // Last to first, two at a time as they stand on the grid.
    const all = slots(q, data, league), rows = rowsOf(all).reverse(), lane = $('.lane'), at = (i: number) => `translateY(${AT - i * ROW}px)`;
    root.querySelectorAll('[data-title]').forEach(title); $('.intro p').textContent = where();
    await Promise.all([fetched(all.flatMap((s) => [s.car, s.logo ?? '', ...(s.film ? [] : [s.suit, s.lid])])), document.fonts.ready]);
    if (!(await pause(100))) return;
    track(all); squeeze(root, '.o-who strong');

    // The title: the whole grid rushes by underneath, from pole to the back row.
    lane.style.transition = 'none'; lane.style.transform = at(-2); void lane.offsetWidth;
    for (const s of ['.back', '.strip', '.intro']) $(s).classList.add('on');
    root.classList.add('rush'); let next = films(rows[0]); collect(all.map((s) => s.film)); if (!(await pause(500))) return;
    lane.style.transition = 'transform 3.4s cubic-bezier(.45, 0, .1, 1)'; lane.style.transform = at(rows.length - 1);
    if (!(await pause(3500))) return;
    let ready = await next; if (run !== mine) { ready.forEach(drop); return; }
    $('.intro').classList.remove('on'); root.classList.remove('rush'); if (!(await pause(250))) { ready.forEach(drop); return; }
    $('.order.l').classList.add('on'); $('.order.r').classList.add('on');

    for (const [i, r] of rows.entries()) {
      const front = rows.length - 1 - i, boxes = [...root.querySelectorAll('.box')], lists = [...root.querySelectorAll('.order')].map((o) => [...o.children]);
      lane.style.transition = ''; lane.style.transform = at(front);
      const old = now; old.forEach((o) => o.stop()); // they stay until the new ones have covered them
      now = r.map((s, k) => side(s, k ? 'r' : 'l', ready[k])); $('.sides').append(...now.map((n) => n.root)); now.forEach((n) => squeeze(n.root, '.w-last strong, .w-first, .e-name'));
      boxes.forEach((b, k) => b.classList.toggle('lit', Math.floor(k / 2) === front));
      lists.forEach((l, k) => { l[front]?.classList.add('in'); l.forEach((o, x) => o.classList.toggle('lit', x === front && !!r[k])); });
      next = i + 1 < rows.length ? new Promise((ok) => setTimeout(() => ok(run === mine ? films(rows[i + 1]) : []), 1500)) : films([all[0]]); // once the sides have slid in
      const here = now; setTimeout(() => here.forEach((n, k) => setTimeout(n.play, k && r[0].film?.move === r[1].film?.move ? 260 : 0)), 420); // never quite in step
      const covered = Promise.race([Promise.all(here.map((n) => new Promise((ok) => n.root.addEventListener('animationend', (e) => { if (e.target === n.root) ok(0); })))), new Promise((ok) => setTimeout(ok, 4000))]);
      void covered.then(() => old.forEach((o) => { o.root.remove(); drop(o.film); }));
      if (!(await pause(700))) { void next.then((f) => f.forEach(drop)); return; }
      if (!(await pause(EACH - 700))) { void next.then((f) => f.forEach(drop)); return; }
      ready = await next; if (run !== mine) { ready.forEach(drop); return; }
    }

    // Pole has the screen to himself.
    const p = pole(all[0], ready[0]); now.push(p); $('.pole').append(p.root); squeeze(p.root, '.p-last strong, .p-first'); setTimeout(p.play, 650);
    if (!(await pause(1000))) return;
    for (const s of ['.strip', '.order.l', '.order.r']) $(s).classList.remove('on'); now.filter((n) => n !== p).forEach((n) => { n.stop(); n.root.remove(); drop(n.film); }); now = [p];
    if (!(await pause(5200))) return;
    p.root.classList.add('off'); $('.back').classList.remove('on'); if (!(await pause(550))) return;
    p.root.remove(); drop(p.film); now = [];
    board(); if (!(await pause(HOLD))) return;
    $('.board').classList.remove('on');
  };
  const pole = (s: Slot, film: Frames | null): Side => {
    const c = el('div', `p-card${s.ink ? ' ink' : ''}`), n = names(s.name), him = figure(s, film), words = el('div', 'p-words'), last = el('div', 'p-last'), foot = el('div', 'p-foot'); c.style.setProperty('--team', s.color);
    last.append(el('strong', '', n.last)); foot.append(el('span', '', s.team), el('b', '', s.time ? lap(s.time) : '')); words.append(el('h2', '', 'Pole'), el('span', 'p-first', n.first), last, foot);
    if (s.logo) c.append(logo(s, 'p-mark')); c.append(him.f, words); if (s.nose) c.append(img(s.nose, 'p-car')); return { root: c, play: him.play, stop: him.stop, film };
  };
  if (!demo) listen();
  onAir(() => void play(), () => { run++; clear(); });
  (window as unknown as { playGrid: () => void }).playGrid = () => void play();
}
