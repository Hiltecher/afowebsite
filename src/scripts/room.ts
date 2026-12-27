// The Motorhome's room, the press pen and the paddock, drawn from the pictures Room.astro lists. Names come from other people, so they are only ever put in as text.
import { el } from './market';
import type { Art, View } from './hub';
import { teamKey } from '../lib/market/names';
import { home, spoken, things, type Thing, type ThingId } from '../lib/hub/things';

type M = number[];
type Side = { screen: M; calendar: M };
type Data = { tall: string; tallPaint: string; wide: string; widePaint: string; press: string; outside: string; outsidePaint: string; at: { tall: Side; wide: Side; outside: { logo: M } }; next: { track: string; date: string; day: string; month: string } | null; teams: Record<string, { page: string; bg: string; ink: string; car?: string; mark?: string }> };
let held: Data | null | undefined;
const data = (): Data | null => { if (held === undefined) try { held = JSON.parse(document.getElementById('rm-data')!.textContent!); } catch { held = null; } return held!; };
const wide = () => matchMedia('(min-width: 768px)').matches;
/** Ask for the room's pictures early: only the two this screen needs. */
export function preload() { const d = data(); if (d) for (const href of wide() ? [d.wide, d.widePaint] : [d.tall, d.tallPaint]) { const l = el('link'); l.rel = 'preload'; l.as = 'image'; l.href = href; l.setAttribute('fetchpriority', 'high'); document.head.append(l); } }

/** Everything in the room, with what is waiting at each. `feed` is how many posts are new. */
export const places = (v: View, a: Art, feed = 0): Thing[] => things(v, { feed, page: v.driver ? a.drivers[v.driver.key]?.page : undefined, team: (t) => data()?.teams[teamKey(t)]?.page });

// Where each thing is pressed, in percent of the picture (left, top, width, height), then the middle of its word, and how the word is turned. Phones, then wider screens.
type Spot = { tall: [number, number, number, number, number, number]; wide: [number, number, number, number, number, number]; turn?: number; skew?: number };
const SPOT: Record<ThingId, Spot> = {
  page: { tall: [1.5, 19.5, 34.5, 38, 18.6, 24.4], wide: [24.5, 19, 14.5, 40, 31.7, 24.4], turn: 9 },
  calls: { tall: [37, 19.5, 28, 41, 50.6, 24.4], wide: [39.5, 19, 12, 42, 45, 24.4] },
  moves: { tall: [69, 18, 31, 64, 84, 28], wide: [66, 18, 21, 64, 76.4, 29], turn: -9 },
  press: { tall: [36, 61, 16.5, 31, 45, 65.6], wide: [42.6, 62, 9.4, 31, 47.4, 65.2] },
  team: { tall: [0, 62, 36, 38, 18.5, 95.2], wide: [23, 68, 17.5, 32, 31, 95.4], skew: -2 },
  feed: { tall: [52.5, 72, 16.5, 28, 60.4, 95.2], wide: [54.5, 70, 9.5, 30, 59, 95.4], skew: -2 },
};
const NS = 'http://www.w3.org/2000/svg', svg = (tag: string, o: Record<string, string | number>, ...kids: (SVGElement | string)[]) => { const x = document.createElementNS(NS, tag); for (const k in o) x.setAttribute(k, String(o[k])); x.append(...kids); return x; };
/** What is drawn flat on things in the picture: the car on the laptop, and the next race on the calendar. */
function flat(d: Data, side: 'tall' | 'wide', car?: string) {
  const at = d.at[side], [w, h] = side === 'tall' ? [1024, 1280] : [1760, 800], s = svg('svg', { class: `rm-art ${side[0]}`, viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' }), on = (m: M) => `matrix(${m.join(' ')})`, n = d.next;
  const afo = () => svg('image', { href: '/afologo.png', x: 280, y: 145, width: 400, height: 250, transform: on(at.screen) }), pic = car ? svg('image', { href: car, width: 960, height: 540, transform: on(at.screen), preserveAspectRatio: 'xMidYMid slice' }) : afo(); s.append(pic); if (car) pic.addEventListener('error', () => pic.replaceWith(afo()), { once: true });
  if (n) { const long = Math.min(30, 122 / (Math.max(4, n.track.length) * .44)); s.append(svg('g', { transform: on(at.calendar) }, svg('text', { x: 70, y: 33, 'font-size': 25, fill: '#fff' }, n.month), svg('text', { x: 70, y: 127, 'font-size': 92, fill: '#0b0b0b' }, n.day), svg('text', { x: 70, y: 157, 'font-size': long, fill: '#d40000' }, n.track))); }
  return s;
}
let built = '';
/** Draws the room in `stage`, or only its numbers when the same person is still in it. `open` is told which thing was pressed when it has a tab of its own. */
export function room(stage: HTMLElement, v: View, a: Art, list: Thing[], open: (tab: string) => void) {
  const d = data(), t = home(v), k = teamKey(t ?? ''), mine = d?.teams[k], who = `${v.driver?.key ?? v.name}|${k}|${list.map((x) => x.id + x.label + (x.tab ?? x.href)).join()}`, words = list.map((x) => ({ x, says: spoken(x, d?.next) }));
  const old = stage.querySelector<HTMLElement>('.rm');
  if (old && built === who) { for (const { x, says } of words) { const b = old.querySelector<HTMLElement>(`[data-thing=${x.id}]`)!; b.setAttribute('aria-label', says); number(b.querySelector('.rm-w')!, x.n); } return; }
  built = who;
  const box = el('section', 'rm new'), inside = el('div', 'rm-in'), bare = () => box.classList.add('rm-bare');
  box.style.setProperty('--team', mine?.bg ?? a.teams[k]?.bg ?? '#ff0000'); box.style.setProperty('--ink', mine?.ink ?? '#fff');
  if (d) {
    const pic = el('picture', 'rm-pic'), src = el('source'), i = el('img'); src.media = '(min-width: 768px)'; src.srcset = d.wide; i.alt = ''; i.decoding = 'async'; i.addEventListener('error', bare); pic.append(src, i); i.src = d.tall;
    const paint = el('span', 'rm-paint'); paint.style.setProperty('--mt', `url(${d.tallPaint})`); paint.style.setProperty('--mw', `url(${d.widePaint})`); inside.append(pic, paint, flat(d, 'tall', mine?.car), flat(d, 'wide', mine?.car));
  } else bare();
  const lids = (v.driver ? [v.driver.key] : (v.teams[0]?.drivers ?? []).filter((x) => x.role === 'main').slice(0, 2).map((x) => x.key)).map((key) => a.drivers[key]?.r[1]).filter((x): x is string => !!x), plain = a.teams[k]?.kit?.lid.right; if (!lids.length && plain) lids.push(plain);
  if (lids.length) inside.append(el('div', `rm-lids${lids.length > 1 ? ' two' : ''}`, ...lids.map((s) => { const i = el('img'); i.alt = ''; i.decoding = 'async'; i.addEventListener('error', () => { if (plain && !i.src.endsWith(plain)) i.src = plain; else i.remove(); }); i.src = s; return i; })));
  const name = v.driver?.name ?? v.name, big = name === t || !v.driver && !v.name ? t ?? name : name, small = v.driver ? t ?? 'No team right now' : big === t ? 'Team boss' : t ? `Team boss, ${t}` : '', head = el('h1', 'rm-name'), mark = mine?.mark && el('img');
  if (mark) { mark.alt = ''; mark.src = mine!.mark!; mark.addEventListener('error', () => mark.remove()); head.append(mark); } head.append(el('span', '', el('b', '', big), small ? el('small', '', small) : '')); head.style.setProperty('--long', String(big.length)); head.style.setProperty('--room', mark ? '72cqw' : '90cqw');
  const ul = el('ul', 'rm-menu'), nav = el('nav', '', ul); nav.setAttribute('aria-label', 'Around your motorhome');
  words.forEach(({ x, says }, i) => {
    const s = SPOT[x.id], li = el('li'), b = x.href ? el('a', 'rm-b') : el('button', 'rm-b'), w = el('span', 'rm-w', el('b', '', x.label)), set = (n: string, p: number) => li.style.setProperty(`--${n}`, `${p}%`);
    for (const [names, [l, t_, w_, h, cx, cy]] of [['l t w h x y', s.tall], ['L T W H X Y', s.wide]] as const) { const n = names.split(' '); [l, t_, w_, h, (cx - l) / w_ * 100, (cy - t_) / h * 100].forEach((p, j) => set(n[j], p)); }
    li.style.setProperty('--i', String(i)); li.style.setProperty('--turn', `${s.turn ?? 0}deg`); li.style.setProperty('--skew', `${s.skew ?? 0}deg`);
    b.dataset.thing = x.id; if (x.tab) b.dataset.tab = x.tab; b.setAttribute('aria-label', says); number(w, x.n); b.append(w); li.append(b); ul.append(li);
    if (b instanceof HTMLAnchorElement) b.href = x.href!; else { b.type = 'button'; b.addEventListener('click', () => { if (box.classList.contains('rm-bare') || matchMedia('(prefers-reduced-motion: reduce)').matches) return open(x.tab!); const p = wide() ? s.wide : s.tall; inside.style.transformOrigin = `${p[4]}% ${p[1] + p[3] / 2}%`; inside.classList.add('go'); setTimeout(() => { open(x.tab!); inside.classList.remove('go'); }, 160); }); }
  });
  inside.append(head, nav); box.append(inside); stage.replaceChildren(box); setTimeout(() => box.classList.remove('new'), 1400);
}
function number(w: Element, n: number) { const i = w.querySelector('i'); if (!n) return i?.remove(); const t = n > 99 ? '99' : String(n); if (i) i.textContent = t; else w.append(el('i', '', t)); }

let pen: { box: HTMLElement; id: string; flashes: HTMLElement[] } | null = null;
/** Puts the press in front of whoever has a question. The same picture moves along when the pen is drawn again; the cameras flash once per question. */
export function pressRoom(board: HTMLElement, id: string) {
  const d = data(); if (!d) return; const show = (on: boolean) => { board.classList.toggle('rm-pen', on); const old = board.querySelector<HTMLElement>('.mw'); if (old) old.hidden = on; };
  if (!pen) { const i = el('img'); i.alt = ''; i.decoding = 'async'; i.src = d.press; const box = el('div', 'rm-press', i); box.setAttribute('aria-hidden', 'true'); pen = { box, id: '', flashes: [] }; }
  const i = pen.box.querySelector('img')!, ready = i.complete && i.naturalWidth > 0; if (i.complete && !ready) return;
  if (pen.id !== id) { pen.id = id; pen.flashes = [['15.6%', '37%', '.5s'], ['90.3%', '37%', '1.4s']].map(([x, y, w]) => { const f = el('i'); f.style.setProperty('--x', x); f.style.setProperty('--y', y); f.style.setProperty('--d', w); f.addEventListener('animationend', () => f.remove()); return f; }); pen.box.replaceChildren(i, ...pen.flashes); }
  board.prepend(pen.box); show(true); if (!ready) i.addEventListener('error', () => { pen?.box.remove(); show(false); }, { once: true });
}

/** The paddock outside, with a team's truck on the right, or the league's own. It fills whatever it is put in. */
export function outside(team?: string | null): HTMLElement {
  const d = data(), t = d?.teams[teamKey(team ?? '')], box = el('div', 'rm-out'); box.setAttribute('aria-hidden', 'true'); if (!d) return box; if (t) box.style.setProperty('--team', t.bg);
  const i = el('img'), p = el('span'); i.alt = ''; i.decoding = 'async'; i.src = d.outside; p.style.setProperty('--m', `url(${d.outsidePaint})`); i.addEventListener('error', () => box.replaceChildren());
  const s = svg('svg', { viewBox: '0 0 1600 1000' }); if (!t || t.mark) s.append(svg('image', { href: t?.mark ?? '/afologo.png', width: 160, height: 90, transform: `matrix(${d.at.outside.logo.join(' ')})` })); const w = el('div', '', i, p); w.append(s); box.append(w); return box;
}
