// Draws the Race Centre in the browser. Everything from the race server is written as text, never as HTML.
import { Feed, type Car, type Dot, type Point, type Session, type Update } from './feed';

type League = 'L1' | 'L2';
type Known = { name: string; number: string; team: string; helmet: string; league: string; /** Who he drives for in each league. */ in: Partial<Record<League, { team: string; helmet: string }>> };
type Team = { name: string; color: string; ink: boolean; logo?: string; filter: string };
export type Dress = { drivers: Record<string, Known>; teams: Record<string, Team> };
type Side = { session: Session | null; last: Session | null; line: Point[] | null; dots: Dot[]; moved: number; at: number; down: boolean };

const key = (n: string) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const svg = (tag: string, at: Record<string, string | number> = {}) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, String(v)); return e; };
export const lapTime = (ms: number | null) => { if (!ms) return ''; const m = Math.floor(ms / 60000), s = ((ms % 60000) / 1000).toFixed(3); return m ? `${m}:${s.padStart(6, '0')}` : s; };
export const gapText = (g: number | null) => (g === null ? '' : g < 0 ? `${-g} lap${g === -1 ? '' : 's'}` : g >= 60000 ? `+${lapTime(g)}` : `+${(g / 1000).toFixed(g < 10000 ? 3 : 1)}`);
export const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`; };
/** Up or down on a lap, to a tenth: our own watch is no better than that. */
export const byText = (ms: number) => { const t = Math.round(ms / 100); return t ? `${t < 0 ? '−' : '+'}${(Math.abs(t) / 10).toFixed(1)}` : '0.0'; };
/** Places gained (or lost, negative) since the start of the race, or null when that isn't known. at: the place shown in the table. */
export function places(s: Session, c: Car, at: number): number | null {
  // On the way to the end of lap one the order is still settling. A driver who is out has no place to compare.
  const started = s.cars.some((x) => x.laps > 0), here = s.live ? c.on || c.done : c.done;
  return s.kind === 'race' && c.grid && started && here ? c.grid - at : null;
}
/**
 * The order shown. Off the track after their last lap: still in it for qualifying and practice, at the back in a race.
 * The server only ranks the drivers who are connected, so outside a race everyone goes by best lap.
 */
export const order = (s: Session): Car[] => [...s.cars].sort((a, b) => (s.kind === 'race' ? (s.live ? Number(b.on || b.done) - Number(a.on || a.done) : 0) : (a.best ?? Infinity) - (b.best ?? Infinity) || 0) || (a.pos || 999) - (b.pos || 999));
/** The 107% rule, in practice and qualifying once somebody has a time: the slowest lap that still counts as in, and how many of the order are. */
export function cut107(s: Session): { ms: number; inside: number } | null {
  const bests = s.cars.flatMap((c) => (c.best ? [c.best] : []));
  if ((s.kind !== 'practice' && s.kind !== 'qualifying') || !bests.length) return null;
  const ms = Math.floor((Math.min(...bests) * 107) / 100); // whole numbers until the end, so a lap right on it is never lost to rounding
  return { ms, inside: bests.filter((b) => b <= ms).length };
}
/** A lap with a long stop in the garage isn't a lap time. */
const sane = (ms: number | null) => (ms && ms < 600_000 ? ms : null);
const TYRE: Record<string, string> = { S: '#ff2d2d', SS: '#ff2d2d', US: '#c04cff', M: '#ffd500', H: '#ffffff', I: '#2fd27c', W: '#3aa0ff' };
const KIND = { practice: 'Practice', qualifying: 'Qualifying', race: 'Race', other: 'Session' } as const;
const SECTOR = ['no improvement', 'own best', 'fastest of anyone'];
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };

/**
 * The bot saves a lineup without rebuilding the site, so the page asks for the newest ones itself. If that fails, the ones it was built
 * with stay. Only names are read; everything goes in as text.
 */
export function freshLineups(root: HTMLElement) {
  const dress = JSON.parse(root.querySelector('[data-dress]')!.textContent || '{}') as Dress, round = root.dataset.round!;
  const load = async () => {
    if (document.hidden) return;
    try {
      const doc = await (await fetch('https://raw.githubusercontent.com/Hiltecher/afowebsite/main/src/data/lineups.json')).json();
      for (const box of root.querySelectorAll<HTMLElement>('[data-lineups]')) {
        const teams = Object.entries((doc.rounds?.[round]?.[box.dataset.lineups!]?.teams ?? {}) as Record<string, { drivers: { name: string }[] }>)
          .map(([t, e]) => ({ t: dress.teams[key(t)] ?? { name: t, color: '#4a4a4a', ink: false, filter: '', logo: undefined }, who: e.drivers.map((d) => { const k = dress.drivers[key(d.name)]; return { name: k?.name ?? d.name, helmet: k?.in[box.dataset.lineups as League]?.helmet ?? k?.helmet ?? '' }; }) }))
          .sort((a, b) => a.t.name.localeCompare(b.t.name));
        if (!teams.length) continue;
        const pic = (src: string, w = 0, h = 0) => { const i = el('img') as HTMLImageElement; i.alt = ''; i.loading = 'lazy'; if (w) { i.width = w; i.height = h; } i.src = src; return i; };
        const ul = el('ul');
        for (const { t, who } of teams) {
          const li = el('li'), name = el('span', 'rc-tn'), ds = el('span', 'rc-ds'); li.style.background = t.color; li.style.color = t.ink ? '#000' : '#fff';
          if (t.logo) { const i = pic(t.logo); i.style.filter = t.filter; name.append(i); }
          name.append(t.name);
          for (const d of who) { const s = el('span'); if (d.helmet) s.append(pic(d.helmet, 358, 400)); s.append(el('b', '', d.name)); ds.append(s); }
          li.append(name, ds); ul.append(li);
        }
        if (box.textContent!.replace(/\s+/g, '') !== ul.textContent!.replace(/\s+/g, '')) box.replaceChildren(ul);
      }
    } catch { /* the ones it was built with stay */ }
  };
  void load(); setInterval(load, 300_000);
}

export function start(root: HTMLElement) {
  const dress = JSON.parse(root.querySelector('[data-dress]')!.textContent || '{}') as Dress;
  const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const side = (): Side => ({ session: null, last: null, line: null, dots: [], moved: 0, at: 0, down: false });
  const S: Record<League, Side> = { L1: side(), L2: side() };
  let league: League = 'L1', chosen = false, follow: string | null = null, heard = 0;
  const tower = $('[data-tower]'), map = $<SVGSVGElement>('[data-map]'), panel = $('[data-follow]'), wrap = $('[data-live]'), idle = $('[data-idle]'), note = $('[data-note]');

  /** A team colour as text on black: dark ones are lightened just enough to read. */
  const readable = (hex: string) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return '#fff';
    let c = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
    const light = () => { const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    for (let i = 0; i < 12 && (light() + 0.05) / 0.05 < 5.5; i++) c = c.map((v) => Math.round(v + (255 - v) * 0.12));
    return `rgb(${c.join(',')})`;
  };
  // The Sheet knows the drivers; the server's own spelling of a name or team is only used for guests.
  const looks = (c: Car) => {
    // His team in this league. Somebody without one here is shown in the car he took, and only then as who he is in the other league.
    const d = dress.drivers[key(c.name)], seat = d?.in[league], t = dress.teams[key(seat?.team || c.team)] ?? dress.teams[key(c.team)] ?? dress.teams[key(d?.team ?? '')];
    return { name: d?.name ?? c.name, no: d?.number || (c.no ? String(c.no) : ''), team: t?.name ?? c.team, color: t?.color ?? '#4a4a4a', ink: t?.ink ?? false, logo: t?.logo, filter: t?.filter ?? '', helmet: seat?.helmet ?? d?.helmet };
  };
  const live = (l: League) => !!S[l].session?.live;

  // ---------- Which league ----------
  const weight = (l: League) => { const s = S[l].session; return !s?.live ? 0 : (s.kind === 'race' ? 300 : s.kind === 'qualifying' ? 200 : 100) + s.cars.filter((c) => c.on).length; };
  const pick = (l: League, byHand = false) => { if (byHand) chosen = true; if (l !== league) { league = l; follow = null; rows.clear(); tower.replaceChildren(); lineFor = null; } paint(); };
  root.querySelectorAll<HTMLButtonElement>('[data-league]').forEach((b) => { b.onclick = () => pick(b.dataset.league as League, true); });

  // ---------- Hide timing, for people watching the stream ----------
  const hide = $<HTMLButtonElement>('[data-hide]'), cover = $('[data-cover]');
  const setHidden = (on: boolean) => { store.set('afo-hide-timing', on ? '1' : ''); hide.setAttribute('aria-pressed', String(on)); hide.textContent = on ? 'Show timing' : 'Hide timing'; cover.hidden = !on; $('[data-body]').hidden = on; };
  hide.onclick = () => setHidden(cover.hidden); $<HTMLButtonElement>('[data-unhide]').onclick = () => setHidden(false);
  setHidden(store.get('afo-hide-timing') === '1');

  // ---------- The tower ----------
  type Row = { root: HTMLElement; cell: Record<string, HTMLElement>; y: number };
  const rows = new Map<string, Row>();
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function row(c: Car): Row {
    const have = rows.get(c.name); if (have) return have;
    const k = looks(c), b = el('button', 'rc-row'); (b as HTMLButtonElement).type = 'button'; b.dataset.name = c.name;
    const cell: Record<string, HTMLElement> = {};
    const add = (n: string, cls: string, into: HTMLElement = b) => (into.append((cell[n] = el('span', cls))), cell[n]);
    add('pos', 'rc-pos');
    const tile = add('no', 'rc-no'); if (k.logo) { const i = el('img') as HTMLImageElement; i.src = k.logo; i.alt = ''; i.style.filter = k.filter; tile.append(i); } else tile.textContent = k.team.replace(/[^A-Za-z0-9 ]/g, '').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase(); tile.style.background = k.color; tile.style.color = k.ink ? '#000' : '#fff';
    const who = el('span', 'rc-who'); const num = el('i', 'rc-num', k.no); num.style.color = readable(k.color); who.append(el('b', '', k.name), num, (cell.sub = el('small', '', k.team))); b.append(who);
    cell.sub.replaceChildren((cell.team = el('span', '', k.team)), (cell.stops = el('span', 'rc-stops')));
    add('tag', 'rc-tag'); add('tyre', 'rc-tyre'); add('a', 'rc-t rc-a'); add('b', 'rc-t rc-b'); add('last', 'rc-t rc-last'); add('best', 'rc-t rc-best'); add('laps', 'rc-t rc-laps'); add('secs', 'rc-sx').setAttribute('role', 'img');
    add('up', 'rc-low rc-up').setAttribute('role', 'img'); add('age', 'rc-low rc-age').setAttribute('role', 'img'); add('by', 'rc-low rc-by').setAttribute('role', 'img'); add('cut', 'sr-only');
    b.onclick = () => { follow = follow === c.name ? null : c.name; paint(); };
    const r = { root: b, cell, y: 0 }; rows.set(c.name, r); return r;
  }
  const line = { root: el('div', 'rc-head rc-cut'), time: el('b', 'rc-t rc-cutoff'), y: 0 };
  line.root.append(el('b', 'rc-107', '107%'), el('i'), line.time, el('i'));
  /** One block a sector, in colour once it is set. The words are for screen readers. */
  function blocks(box: HTMLElement, now: Car['now'], n: number) {
    const k = Array.from({ length: n }, (_, i) => (now[i]?.ms ? now[i].best : '-')), sig = k.join('');
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig; box.replaceChildren(...k.map((b) => el('i', b === '-' ? '' : `rc-k${b}`)));
    box.setAttribute('aria-label', k.flatMap((b, i) => (b === '-' ? [] : `Sector ${i + 1} ${SECTOR[b]}`)).join(', ') || 'No sectors yet');
  }
  /** Better is green and worse is red, always with a sign or an arrow as well. */
  function mark(e: HTMLElement, t: string, good: number, words: string) { put(e, t); e.dataset.k = t ? (good > 0 ? 'good' : good < 0 ? 'bad' : '') : ''; e.hidden = !t; if (t) e.setAttribute('aria-label', words); }
  const laps = (n: number) => `${n} lap${n === 1 ? '' : 's'}`, stops = (n: number) => `${n} stop${n === 1 ? '' : 's'}`;
  let keyed = '', shows: Record<string, boolean> = {}; // what the key explains: only what has been on show in this session
  const count = (s: Session) => Math.min(4, Math.max(s.secs ?? 3, ...s.cars.map((c) => c.now.length)));
  const put = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; };

  function drawTower(s: Session, dots: Map<number, Dot>, open: boolean) {
    // A finished race keeps its order and times. Sectors are about the lap in hand, so they go.
    const n = count(s), secs = open && (s.live || s.cars.some((c) => c.now.length)); $('[data-key]').hidden = !secs;
    const race = s.kind === 'race';
    if (s.live) for (const c of s.cars) { const d = c.on ? dots.get(c.id) : undefined; if (d) { c.pos = d[3]; c.pit = !!d[6]; } }
    const list = order(s), cut = cut107(s);
    if (keyed !== s.key) { keyed = s.key; shows = {}; }
    const top = race ? null : Math.min(...list.map((c) => c.best ?? Infinity)), seen = new Set<string>();
    if (!calm) [line, ...rows.values()].forEach((r) => { r.y = r.root.offsetTop; });
    let before: Element | null = null;
    list.forEach((c, i) => {
      const r = row(c), d = c.on ? dots.get(c.id) : undefined, { cell } = r; seen.add(c.name);
      put(cell.pos, String(i + 1));
      const out = race && s.live && !c.on && !c.done, tag = c.done ? 'Finished' : out ? 'Out' : c.pit && s.live && c.on ? 'Pit' : '';
      put(cell.tag, tag); cell.tag.dataset.k = tag;
      put(cell.tyre, c.tyre); cell.tyre.style.color = TYRE[c.tyre] ?? '#fff'; cell.tyre.classList.toggle('rc-none1', !c.tyre);
      if (race) { put(cell.a, i === 0 ? (s.live ? 'Leader' : '') : gapText(d?.[7] ?? c.gap?.[0] ?? null)); put(cell.b, i === 0 ? '' : gapText(d?.[8] ?? c.gap?.[1] ?? null)); }
      else { put(cell.a, lapTime(c.best)); put(cell.b, i && c.best && top !== null && c.best >= top ? `+${((c.best - top) / 1000).toFixed(3)}` : ''); }
      put(cell.last, lapTime(sane(c.last))); put(cell.best, race ? lapTime(c.best) : ''); put(cell.laps, String(c.laps));
      cell.secs.hidden = !secs; blocks(cell.secs, c.now, n);
      const up = places(s, c, i + 1), racing = race && s.live && c.on && !c.done, age = racing && c.tyre ? c.age : undefined, by = race ? undefined : d?.[9];
      mark(cell.up, up === null ? '' : up ? `${up > 0 ? '▲' : '▼'}${Math.abs(up)}` : '=', up ?? 0, up ? `${up > 0 ? 'Up' : 'Down'} ${Math.abs(up)} since the start` : 'Same place as at the start');
      mark(cell.age, age === undefined ? '' : String(age), 0, `${laps(age ?? 0)} since the last stop`);
      mark(cell.by, by === undefined ? '' : byText(by), -Math.round((by ?? 0) / 100), `${byText(by ?? 0)} on own best lap`);
      put(cell.stops, race && c.made && !out ? stops(c.made) : '');
      if (up !== null) shows.up = true; if (age !== undefined) shows.age = true; if (by !== undefined) shows.by = true;
      cell.best.classList.toggle('rc-top', !!c.best && c.best === s.best); if (!race) cell.a.classList.toggle('rc-top', !!c.best && c.best === top); else cell.a.classList.remove('rc-top');
      const near = d?.[7] ?? (c.on ? c.gap?.[0] : null), fight = race && s.live && i > 0 && near != null && near >= 0 && near < 1000 && !c.pit;
      r.root.classList.toggle('rc-fight', fight); r.root.classList.toggle('rc-off', !c.on && s.live && !c.done); r.root.setAttribute('aria-pressed', String(follow === c.name));
      const outside = !!cut && i >= cut.inside; r.root.classList.toggle('rc-outside', outside); put(cell.cut, outside ? 'Outside 107%' : '');
      let next: Element | null = before ? before.nextElementSibling : tower.firstElementChild; if (next === line.root) next = next.nextElementSibling;
      if (next !== r.root) tower.insertBefore(r.root, next);
      before = r.root;
    });
    rows.forEach((r, n) => { if (!seen.has(n)) { r.root.remove(); rows.delete(n); } });
    // Under the last driver who is in, or under everybody. It moves around the rows, so a row that has the focus keeps it.
    if (cut) { put(line.time, lapTime(cut.ms)); const last = rows.get(list[cut.inside - 1].name)!.root; if (last.nextElementSibling !== line.root) last.after(line.root); } else line.root.remove();
    if (!calm) [line, ...rows.values()].forEach((r) => { const dy = r.y - r.root.offsetTop; if (r.y && dy && Math.abs(dy) < 600) r.root.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.8,.2,1)' }); });
    root.querySelectorAll<HTMLElement>('[data-k-of]').forEach((e) => { e.hidden = !shows[e.dataset.kOf!]; });
    tower.dataset.kind = race ? 'race' : 'time'; tower.classList.toggle('rc-timed', !!shows.by);
  }

  // ---------- The map ----------
  let lineFor: Point[] | null = null, turn = false;
  const marks = new Map<number, SVGElement>(), layer = svg('g');
  const xy = (x: number, z: number): Point => (turn ? [z, -x] : [x, z]);
  function drawMap(sd: Side) {
    $('[data-mapbox]').hidden = !sd.line;
    if (!sd.line) return;
    if (lineFor !== sd.line) {
      lineFor = sd.line;
      const w = Math.max(...sd.line.map((p) => p[0])) - Math.min(...sd.line.map((p) => p[0])), h = Math.max(...sd.line.map((p) => p[1])) - Math.min(...sd.line.map((p) => p[1]));
      turn = h > w; // lay tall circuits on their side
      const P = sd.line.map(([x, z]) => xy(x, z)), xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), W = Math.max(...xs) - Math.min(...xs), H = Math.max(...ys) - Math.min(...ys), u = Math.max(W, H * 1.5) / 100, pad = u * 7;
      map.setAttribute('viewBox', `${Math.min(...xs) - pad} ${Math.min(...ys) - pad} ${W + pad * 2} ${H + pad * 2}`);
      map.style.setProperty('--u', String(u));
      const pts = P.map((p) => p.join(',')).join(' '), g0 = P[0], g1 = P[1], a = Math.atan2(g1[1] - g0[1], g1[0] - g0[0]) + Math.PI / 2, n = u * 3;
      map.replaceChildren(svg('polygon', { points: pts, fill: 'none', stroke: '#fff', 'stroke-width': u * 2.6, 'stroke-linejoin': 'round' }), svg('polygon', { points: pts, fill: 'none', stroke: '#2a2a2a', 'stroke-width': u * 1.7, 'stroke-linejoin': 'round' }),
        svg('line', { x1: g0[0] - Math.cos(a) * n, y1: g0[1] - Math.sin(a) * n, x2: g0[0] + Math.cos(a) * n, y2: g0[1] + Math.sin(a) * n, stroke: '#ff0000', 'stroke-width': u * 0.9 }), layer);
      marks.clear(); layer.replaceChildren();
    }
    const u = Number(map.style.getPropertyValue('--u')), byId = new Map((sd.session?.cars ?? []).filter((c) => c.on).map((c) => [c.id, c])), here = new Set<number>();
    for (const d of [...sd.dots].reverse()) {
      const c = byId.get(d[0]); if (!c) continue;
      here.add(d[0]);
      let m = marks.get(d[0]);
      if (!m) {
        const k = looks(c); m = svg('g', { class: 'rc-dot' });
        const t = svg('text', { 'text-anchor': 'middle', y: u * 1.05, 'font-size': u * 3, fill: k.ink ? '#000' : '#fff' }); t.textContent = k.no;
        m.append(svg('circle', { r: u * 2.5, fill: k.color, stroke: '#fff', 'stroke-width': u * 0.4 }), t); m.addEventListener('click', () => { follow = c.name; paint(); });
        marks.set(d[0], m); layer.append(m); m.classList.add('rc-new');
        const fresh = m; requestAnimationFrame(() => requestAnimationFrame(() => fresh.classList.remove('rc-new')));
      }
      const [x, y] = xy(d[1], d[2]); m.style.transform = `translate(${x}px, ${y}px)`;
      m.classList.toggle('rc-pick', follow === c.name); m.classList.toggle('rc-dim', !!follow && follow !== c.name); m.classList.toggle('rc-pit', !!d[6]);
    }
    marks.forEach((m, id) => { if (!here.has(id)) { m.remove(); marks.delete(id); } });
    const picked = follow && [...byId.values()].find((c) => c.name === follow), pm = picked && marks.get(picked.id);
    if (pm && layer.lastElementChild !== pm) layer.append(pm);
  }

  // ---------- One driver ----------
  let shown: string | null = null;
  function drawFollow(sd: Side) {
    const c = follow ? sd.session?.cars.find((x) => x.name === follow) : undefined;
    panel.hidden = !c;
    if (!c) { shown = null; return; }
    const k = looks(c), d = c.on ? sd.dots.find((x) => x[0] === c.id) : undefined, lite = !!sd.session?.lite;
    for (const f of ['[data-f=speedbox]', '[data-f=gearbox]']) $(f).hidden = lite || !c.on;
    $('[data-f=sectors]').hidden = !c.on || (lite && !c.now.length);
    if (shown !== c.name) {
      shown = c.name; panel.style.background = k.color; panel.style.color = k.ink ? '#000' : '#fff';
      const img = $<HTMLImageElement>('[data-f=helmet]'); img.hidden = !k.helmet; if (k.helmet) img.src = k.helmet;
      put($('[data-f=name]'), k.name); put($('[data-f=team]'), k.team);
    }
    put($('[data-f=speed]'), d ? String(d[4]) : '0'); put($('[data-f=gear]'), d ? (d[5] <= 0 ? 'R' : d[5] === 1 ? 'N' : String(d[5] - 1)) : '-');
    const s = sd.session!, by = s.kind === 'race' ? undefined : d?.[9], made = s.kind === 'race' ? c.made : undefined, age = s.kind === 'race' && !c.done ? c.age : undefined;
    const facts: [string, string][] = [['by', by === undefined ? '' : byText(by)], ['stops', made === undefined ? '' : String(made)], ['age', made && age !== undefined ? laps(age) : ''], ['top', c.top ? `${c.top} km/h` : '']];
    for (const [f, t] of facts) { const e = $(`[data-f=${f}]`); put(e, t); e.parentElement!.hidden = !t; }
    put($('[data-f=lapsdone]'), String(c.laps)); put($('[data-f=lastlap]'), lapTime(sane(c.last)) || '-'); put($('[data-f=bestlap]'), lapTime(c.best) || '-');
    const box = $('[data-f=sectors]'), n = count(sd.session!), sig = n + c.now.map((x) => `${x.ms}/${x.best}`).join();
    if (box.dataset.sig !== sig) { box.dataset.sig = sig; box.style.gridTemplateColumns = `repeat(${n}, 1fr)`; box.replaceChildren(...Array.from({ length: n }, (_, i) => { const x = c.now[i]?.ms ? c.now[i] : undefined, e = el('span', `rc-sec${x ? ` rc-s${x.best}` : ''}`); e.append(el('small', '', `S${i + 1}`), el('b', '', x ? (x.ms / 1000).toFixed(3) : '')); return e; })); }
  }

  // ---------- The strip on top ----------
  function drawStrip(s: Session, at: number, open: boolean) {
    put($('[data-kind]'), open ? KIND[s.kind] : `Last ${KIND[s.kind].toLowerCase()}`);
    put($('[data-track]'), s.track.split(/ [—–|-] /)[0]);
    const lead = Math.max(0, ...s.cars.map((c) => c.laps)), left = s.mins * 60000 - s.elapsed - (Date.now() - at);
    const laps = s.kind === 'race' && s.laps > 0;
    put($('[data-clock-label]'), !open ? 'Laps' : laps ? 'Lap' : 'Time left'); put($('[data-clock]'), !open ? String(lead) : laps ? `${Math.min(lead + 1, s.laps)}/${s.laps}` : clock(left));
    $('[data-weather]').hidden = !open; put($('[data-air]'), `${Math.round(s.air)}°`); put($('[data-road]'), `${Math.round(s.road)}°`);
    root.querySelectorAll<HTMLElement>('[data-col]').forEach((h) => put(h, { a: s.kind === 'race' ? 'Ahead' : 'Best', b: 'Leader', last: 'Last lap', best: s.kind === 'race' ? 'Best lap' : '', laps: 'Laps' }[h.dataset.col!] ?? ''));
    if (s.kind !== 'race') put($('[data-col=b]'), 'Gap');
  }

  function paint() {
    if (!chosen) { const best = (['L1', 'L2'] as League[]).sort((a, b) => weight(b) - weight(a))[0]; if (weight(best) && best !== league && (!weight(league) || weight(best) >= weight(league) + 50)) { pick(best); return; } }
    const sd = S[league], done = Number(root.dataset.done);
    // After a race its order stays up, marked unofficial, until the Sheet has the round.
    const ended = (l: League) => { const x = S[l].last; return x && (x.round ?? 99) > done ? x : null; };
    // With nobody on track, the times of the session that is running stay up too.
    const now = (l: League) => { const x = S[l].session; return x?.live ? x : ended(l) ?? (x?.cars.length ? x : null); }, s = now(league), open = !!s && s === sd.session;
    root.querySelectorAll<HTMLButtonElement>('[data-league]').forEach((b) => {
      const l = b.dataset.league as League, x = S[l].session, n = x?.cars.filter((c) => c.on).length ?? 0;
      b.setAttribute('aria-pressed', String(l === league)); b.classList.toggle('on', live(l));
      put(b.querySelector('small')!, live(l) ? `${KIND[x!.kind]}, ${n} driver${n === 1 ? '' : 's'}` : 'Nobody on track');
    });
    const either = !!now('L1') || !!now('L2');
    document.body.classList.toggle('rc-on', either); wrap.hidden = !either; idle.classList.toggle('rc-second', either);
    $('[data-empty]').hidden = !!s; $('[data-has]').hidden = !s; $('[data-unofficial]').hidden = !s || (open && s.kind !== 'race'); $('[data-quiet]').hidden = !open || !!s?.live;
    $('[data-grid]').classList.toggle('rc-wide', !!s && (!!s.lite || !open || !sd.line) && !(follow && sd.session?.cars.some((c) => c.name === follow)));
    if (s) { drawStrip(s, open ? sd.at : Date.now(), open); drawTower(s, new Map(sd.dots.map((d) => [d[0], d])), open); drawMap(open && !s.lite ? sd : { ...sd, line: null }); drawFollow(sd); }
    const quiet = heard && Date.now() - heard > 12_000, lost = quiet || sd.down;
    note.hidden = !lost; put(note, quiet ? 'Lost the connection. Trying again.' : `Lost the ${league === 'L1' ? 'League 1' : 'League 2'} server for a moment. Trying again.`);
  }

  function take(u: Update) {
    heard = Date.now();
    const sd = S[u.league];
    if (u.t === 'down') { sd.down = true; return; }
    if (u.t === 'cars') { sd.dots = u.cars; sd.moved = Date.now(); if (u.league === league) paint(); return; }
    if (sd.session?.key !== u.session?.key) sd.dots = [];
    sd.session = u.session; sd.last = u.last; sd.at = Date.now(); if (u.session) { sd.down = false; if (u.session.lite) sd.dots = []; } if (u.line) sd.line = u.line;
    paint();
  }

  // A gap to a lap is only worth showing while it is live. If the cars go quiet, it goes.
  setInterval(() => { for (const l of ['L1', 'L2'] as League[]) { const x = S[l]; if (Date.now() - x.moved > 4000 && x.dots.some((d) => d[9] !== undefined)) { x.dots = x.dots.map((d) => d.slice(0, 9) as unknown as Dot); if (l === league) paint(); } } }, 1000);

  // ---------- Where it comes from ----------
  const demo = !/(^|\.)afoleague\.uk$/.test(location.hostname) && new URLSearchParams(location.search).get('demo');
  if (demo) {
    $('[data-demo]').hidden = false;
    void import('./sim').then(({ simulate }) => {
      const all = Object.values(dress.drivers), feeds = { L1: new Feed(), L2: new Feed() };
      const grid = (l: League) => { const own = all.filter((d) => d.league === l && d.number); return (own.length > 5 ? own : all.filter((d) => d.league === l)).slice(0, l === 'L1' ? 22 : 9); };
      const go = [simulate(feeds.L1, grid('L1'), demo === 'qualifying' ? 'qualifying' : demo !== 'practice' && demo !== 'empty'), simulate(feeds.L2, grid('L2'), demo === 'qualifying' ? 'qualifying' : false, 11)];
      setInterval(() => go.forEach((f) => f()), 250);
      const lite = demo === 'official';
      const send = (l: League, line: boolean) => {
        const session = structuredClone(feeds[l].session);
        if (session && demo === 'empty') { session.live = false; for (const c of session.cars) { c.on = false; } }
        if (session && lite) { session.lite = true; for (const c of session.cars) if (c.made && c.id % 3) { delete c.made; delete c.age; } /* it can seldom tell a stop from a drive through */ const d = new Map(feeds[l].cars().map((x) => [x[0], x])); for (const c of session.cars) { const x = d.get(c.id); if (x) { c.pos = x[3]; if (session.kind === 'race') c.gap = [x[7], x[8]]; } } }
        take({ t: 'session', league: l, session, last: null, line: line && !lite ? feeds[l].outline() : null });
      };
      send('L1', true); send('L2', true);
      if (demo === 'empty') return;
      if (lite) { setInterval(() => { send('L1', false); send('L2', false); }, 2000); return; }
      setInterval(() => { send('L1', false); send('L2', false); }, 5000);
      setInterval(() => (['L1', 'L2'] as League[]).forEach((l) => take({ t: 'cars', league: l, cars: feeds[l].cars() })), 1000);
      take({ t: 'cars', league: 'L1', cars: feeds.L1.cars() });
    });
    return;
  }
  const url = root.dataset.url;
  if (!url) return;
  let ws: WebSocket | null = null, wait = 1000, away: number | undefined;
  const open = () => {
    if (ws || document.hidden) return;
    ws = new WebSocket(url);
    ws.onmessage = (e) => { wait = 1000; try { take(JSON.parse(e.data)); } catch { /* a message we don't know */ } };
    ws.onclose = () => { ws = null; setTimeout(open, wait); wait = Math.min(30_000, wait * 2); };
  };
  open();
  // A tab nobody is looking at lets go after a minute, and picks up again when they come back.
  document.addEventListener('visibilitychange', () => { clearTimeout(away); if (document.hidden) away = window.setTimeout(() => ws?.close(), 60_000); else { wait = 1000; open(); } });
  setInterval(() => { const s = S[league].session; if (!wrap.hidden && s?.live) drawStrip(s, S[league].at, true); if (heard && Date.now() - heard > 12_000) paint(); }, 1000);
}
