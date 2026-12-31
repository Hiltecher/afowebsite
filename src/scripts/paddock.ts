// Paddock Talk in the browser: the posts, the filters, and the few posts other pages show. What a post says is made in src/lib/hub/feed.ts.
// Names and words come from other people, so they are only ever put in as text.
import { feed, matches, withOlder, type Older, type Source, type Answered, type Filter, type Post, type Show } from '../lib/hub/feed';
import { OUTLETS, type OutletId } from '../lib/hub/outlets';
import { lookOf, stand, wide, type Look } from '../lib/hub/poses';
import { teamKey } from '../lib/market/names';
import { POSES } from '../lib/poses';
import { badge, colour, el, link, stands, strap, type Art } from './hub';

/** An outlet's logo. */
export function mark(id: OutletId, small = false) { const m = el('span', `pn-mark${small ? ' small' : ''}`); m.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${OUTLETS[id].mark}</svg>`; return m; }
const London = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'Europe/London' }), dayOf = (t: number) => London({ year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
/** When something happened, in London. Quotes know the minute they were said; of a move we only know the day. */
export function stamp(t: number, exact = true, now = Date.now()) {
  const day = dayOf(t) === dayOf(now) ? 'Today' : dayOf(t) === dayOf(now - 86_400_000) ? 'Yesterday' : London({ day: 'numeric', month: 'short', ...(dayOf(t).slice(-4) !== dayOf(now).slice(-4) ? { year: 'numeric' } : {}) }).format(t);
  return exact ? `${day}, ${London({ hour: '2-digit', minute: '2-digit', hour12: false }).format(t)}` : day;
}
const time = (t: number, exact = true, cls = '') => { const x = el('time', cls, stamp(t, exact)); x.dateTime = exact ? new Date(t).toISOString() : new Date(t).toISOString().slice(0, 10); x.title = London({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', ...(exact ? { hour: '2-digit', minute: '2-digit' } : {}) }).format(t); return x; };
/** When this browser last had the feed open. Somebody new is up to date after two days. */
const LOOKED = 'afo-paddock-looked';
export const looked = () => { try { return Number(localStorage.getItem(LOOKED)) || Date.now() - 2 * 86_400_000; } catch { return Date.now() - 2 * 86_400_000; } };
export const look = () => { try { localStorage.setItem(LOOKED, String(Date.now())); } catch { /* it will count them again */ } };
const pic = (src: string | undefined, cls = '') => { if (!src) return null; const i = el('img', cls); i.src = src; i.alt = ''; i.decoding = 'async'; i.loading = 'lazy'; return i; };
/** Something on a plane in a team's colour. */
const plane = (a: Art, team: string | null | undefined, cls: string, ...k: (Node | null)[]) => { const p = el('span', `pn-plane ${cls}`, ...k); p.style.setProperty('--c', team ? colour(a, team) : '#2b2b2b'); return p; };
/** Two pictures taken from the side and from behind have their helmet somewhere else (scripts/cars/driver). */
const TURNED: Record<string, { head: 'right' | 'back'; tilt: number }> = { shadow: { head: 'back', tilt: 0 }, aside: { head: 'right', tilt: -2 } };
/** A driver in the suit he wore when he said it, and his own helmet. Somebody who has no page any more wears the team's plain helmet. */
function man(a: Art, key: string, team: string | null | undefined, look: Look, seed: string, narrow = false, only?: string[]) {
  const d = a.drivers[key], theirs = a.teams[teamKey(team ?? '')]?.kit, was = team && teamKey(team) !== d?.team ? theirs : undefined, own = d?.kit ?? theirs; if (!own) return team ? badge(a, team) : null;
  const suit = (was ?? own).suit, lid = was && !own.own ? was.lid : own.lid, head = (p: string) => (TURNED[p] ?? POSES[p]).head, can = (p: string) => !!lid[head(p)];
  let pose = only?.filter(can)[0] ?? stand(look, seed, { narrow, can }); if (look === 'gone' && !can('shadow')) pose = 'aside';
  const h = pic(lid[head(pose)], 'pn-lid')!; h.style.rotate = `${(TURNED[pose] ?? POSES[pose]).tilt}deg`;
  const plain = (theirs ?? a.teams[d?.team ?? '']?.kit)?.lid[head(pose)]; if (plain) h.addEventListener('error', () => { h.src = plain; }, { once: true }); // his own won't load: the team's
  return el('span', `pn-man${TURNED[pose] ? ' turned' : ''} ${pose}`, pic(typeof suit === 'string' ? suit.replace('*', pose) : suit[pose]), h);
}
/** A photo of him in front of his team's board. */
function photo(a: Art, team: string | null | undefined, who: Node | null) { const f = plane(a, team, 'pn-photo', el('i', 'pn-board'), who), l = a.teams[teamKey(team ?? '')]; f.setAttribute('aria-hidden', 'true'); if (l?.logo) { const b = f.firstElementChild as HTMLElement; b.style.backgroundImage = `url(${l.logo})`; b.style.filter = l.filter; } return f; }
const words = (t: string, cls = '') => el('blockquote', `${cls}${t.length > 120 ? ' long' : t.length < 36 ? ' short' : ''}`, t);
const strip = (...k: Node[]) => { const s = el('div', 'pn-strip', ...k); s.setAttribute('aria-hidden', 'true'); return s; };

function body(a: Art, p: Post): (Node | null)[] {
  const b = p.body;
  if (b.is === 'quote' && b.q.kind === 'day' && b.q.about) {
    const q = b.q, w = q.about!, team = q.f?.about?.team, x = el('div', 'pn-said big', photo(a, team, man(a, w.key, team, 'win', p.id)), el('div', '', el('p', 'pn-who', link(a, w.key, w.name), el('span', 'pn-tag red', 'Driver of the day')), words(q.text), el('p', 'pn-who', el('span', '', 'Picked by'), link(a, q.key, q.name)))); x.style.setProperty('--c', colour(a, team)); return [x];
  }
  if (b.is === 'quote') {
    const q = b.q, boss = !!q.boss, unnamed = q.name === `The ${q.team} boss`, who = boss ? (unnamed ? el('b', '', 'Team boss') : el('b', '', q.name)) : link(a, q.key, q.name), day = q.broken;
    const big = wide(p), him = () => man(a, q.key, q.team, lookOf(q), p.id, !big), said = el('div', `pn-said${big ? ' big' : ''}`, boss ? plane(a, q.team, 'pn-face', badge(a, q.team)) : big ? photo(a, q.team, him()) : plane(a, q.team, 'pn-face', him()), el('div', '', el('p', 'pn-asked', q.q), words(q.text), el('p', 'pn-who', who, q.team ? el('span', '', `${boss && !unnamed ? 'boss of ' : ''}${q.team}`) : null), q.safe ? el('p', `pn-tag${day ? ' red' : ''}`, day ? 'Promise broken' : 'A public promise') : null));
    said.style.setProperty('--c', colour(a, q.team)); return [said];
  }
  if (b.is === 'call') {
    const c = b.c, done = c.state === 'done', says = (x: typeof c.a) => el('div', '', link(a, x.key, x.name), done && c.winner === x.key ? el('span', 'pn-tag', 'Finished ahead') : null, x.line ? words(x.line) : null), of = (x: typeof c.a, l: string[]) => { const n = p.id.charCodeAt(p.id.length - 1) % l.length; return man(a, x.key, x.team, 'rival', p.id, true, [...l.slice(n), ...l.slice(0, n)]); }, s = strip(plane(a, c.a.team, 'left', of(c.a, ['relaxed', 'crossed'])), plane(a, c.b.team, 'right', of(c.b, ['hips', 'gloves'])), done && c.winner ? el('i', '') : el('b', 'pn-vs', done ? 'Level' : 'VS'));
    if (c.belt || (!done && [c.a.key, c.b.key].includes(c.holds ?? ''))) s.append(strap(c.league, 'pn-belt')); return [s, el('div', 'pn-pair', says(c.a), says(c.b))];
  }
  const foot = (key: string, name: string, tag: string, cls = '', who?: Node) => el('p', 'pn-foot', who ?? link(a, key, name), el('span', `pn-tag ${cls}`, tag)), to = (team: string, cls = 'right') => plane(a, team, cls, badge(a, team));
  if (b.is === 'rumour') { const [says, cls] = stands(b.r); return [strip(plane(a, b.r.state === 'done' ? b.r.team : b.r.from, 'left', man(a, b.r.key, b.r.state === 'done' ? b.r.team : b.r.from, b.r.state === 'done' ? 'signed' : 'waiting', p.id)), to(b.r.team)), foot(b.r.key, b.r.name, says, cls === 'hot' ? 'red' : cls === 'off' ? 'off' : '')]; }
  if (b.is === 'deal') { const d = b.d, done = d.state === 'done', wears = done ? d.team : d.from; return [strip(plane(a, wears, 'left', man(a, d.key, wears, done ? 'signed' : 'waiting', p.id)), to(d.team)), foot(d.key, d.name, d.state === 'offered' ? 'Offer made' : d.state === 'agreed' ? 'Deal close' : done ? (d.role === 'loan' ? 'On loan' : 'Signed') : 'Off', d.state === 'agreed' ? 'red' : d.state === 'off' ? 'off' : '')]; }
  if (b.is === 'duck') { const k = b.k; return [strip(plane(a, k.by.team, 'left', man(a, k.by.key, k.by.team, 'rival', p.id, true, ['relaxed', 'crossed'])), plane(a, k.who.team, 'right', man(a, k.who.key, k.who.team, 'gone', p.id))), el('div', 'pn-pair', el('div', '', link(a, k.by.key, k.by.name), k.by.line ? words(k.by.line) : null), el('div', '', link(a, k.who.key, k.who.name), el('span', 'pn-tag off', k.said ? 'Turned it down' : 'Never answered')))]; }
  if (b.is === 'claim') { const q = b.q, x = el('div', 'pn-said', plane(a, q.team, 'pn-face', man(a, q.key, q.team, q.kept ? 'win' : 'waiting', p.id, true)), el('div', '', el('p', 'pn-asked', `What they said before ${q.where || 'the race'}`), words(q.text), el('p', 'pn-who', link(a, q.key, q.name), q.team ? el('span', '', q.team) : null), el('p', `pn-tag${q.kept ? '' : ' off'}`, q.kept ? 'It came true' : "It didn't happen"))); x.style.setProperty('--c', colour(a, q.team)); return [x]; }
  if (b.is === 'open') return [strip(plane(a, b.o.team, 'left', man(a, b.o.key, b.o.team, 'waiting', p.id)), plane(a, null, 'right', el('b', 'pn-big', '?'))), foot(b.o.key, b.o.name, b.o.when === 'next' ? 'Open to offers for next season' : 'Open to offers')];
  if (b.is === 'move') { const m = b.m, out = m.kind === 'out'; return [strip(out ? to(m.team, 'left') : plane(a, m.team, 'left', man(a, m.key, m.team, 'signed', p.id)), out ? plane(a, null, 'right', man(a, m.key, m.team, 'gone', p.id)) : to(m.team)), foot(m.key, m.name, out ? 'Left the team' : m.kind === 'stays' ? 'New deal' : m.next ? 'Signed for next season' : 'Signed')]; }
  const c = b.c, whole = strip(to(c.team, 'whole')); return [whole, foot(c.key ?? '', c.name, 'Team boss', '', c.key ? undefined : el('b', '', c.name))];
}
const answered = (a: Art, r: Answered) => { const x = el('div', 'pn-re', plane(a, r.team, 'pn-face', man(a, r.key, r.team, 'calm', r.id, true)), el('div', '', el('p', 'pn-who', link(a, r.key, r.name), r.at ? time(r.at) : el('span', '', 'answered')), r.jumped ? el('p', 'pn-tag red', 'Jumped in') : r.to ? el('p', 'pn-asked', `To ${r.to}`) : null, words(r.text))); return x; };
/** One post. */
export function postCard(a: Art, p: Post, tool?: (p: Post) => Node | null) {
  const o = OUTLETS[p.outlet], x = el('article', 'pn'), exact = p.body.is !== 'move' && p.body.is !== 'chief', broke = p.body.is === 'quote' && !!p.body.q.broken, t = el('a', 'pn-when', broke ? time(p.last, false) : time(p.at, exact), !broke && p.last - p.at > 3_600_000 && p.replies.length ? el('span', '', 'New answer') : null); t.href = `${location.pathname.startsWith('/paddock') ? '' : '/paddock/'}#${p.id}`; t.title = 'Link to this post'; x.dataset.id = p.id;
  x.append(el('header', '', mark(p.outlet), el('p', '', el('b', '', o.name), el('span', '', o.handle)), t), ...p.text.split('\n\n').map((t, i) => el('p', i ? 'pn-rest' : 'pn-text', t)), ...body(a, p).filter((n): n is Node => !!n), ...p.replies.map((r) => answered(a, r)));
  if (p.echo) x.append(el('div', 'pn-echo', mark(p.echo.outlet, true), el('p', '', el('b', '', OUTLETS[p.echo.outlet].name), ' ', p.echo.text)));
  const t2 = tool?.(p); if (t2) x.append(t2);
  return x;
}
/** A few posts on somebody else's page. */
export function fewPosts(a: Art, posts: Post[], more?: [text: string, href: string], two = true) { const l = more && el('a', 'pn-all', more[0]); if (l) l.href = more![1]; return el('div', 'pn-few', el('div', `pn-list${two && posts.length > 1 ? ' two' : ''}`, ...posts.map((p) => postCard(a, p))), l || null); }

const SHOWS: [Show, string][] = [['drivers', 'Drivers'], ['bosses', 'Team bosses'], ['moves', 'Moves and rumours'], ['calls', 'Call-outs']], STEP = 12;
/** Where the new posts stop, for somebody who has been here before. */
const caught = (none: boolean) => { const x = el('div', 'pn-caught'), i = el('span', ''); i.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.500 4.500 4.500L19 7.500"/></svg>'; x.append(i, el('p', '', el('b', '', "You've caught up"), none ? 'Nothing new since you were last here. These are older posts.' : 'Everything below here is older.')); return x; };
/** The whole feed with its filters. `address`: what is picked goes in the address of the page, so it can be shared. `seen`: everything up to then is old. `older` gets the next page of old posts. */
export function wholeFeed(a: Art, from: Source, { address = false, seen = 0, older, tool }: { /** Something to do with a post, for whoever may. */ tool?: (p: Post) => Node | null; address?: boolean; seen?: number; older?: (before: number) => Promise<Older | null> } = {}) {
  let posts = feed(from), asking = false; const q = new URLSearchParams(address ? location.search : ''), all = () => [...new Set(posts.flatMap((p) => p.teams))].sort((x, y) => x.localeCompare(y)), teams = all(), who = q.get('who') ?? '';
  let f: Filter = { league: q.get('league') === '1' ? 'L1' : q.get('league') === '2' ? 'L2' : undefined, show: SHOWS.find(([k]) => k === q.get('show'))?.[0], team: q.get('team') ? teams.find((t) => teamKey(t) === q.get('team')) ?? '?' : undefined, who: who || undefined }, n = STEP;
  const box = el('div', 'pn-feed'), bar = el('div', 'pn-bar'), list = el('div', 'pn-list'), more = el('button', 'pn-more', 'Show more'), note = el('p', 'pn-note'); more.type = 'button'; note.setAttribute('role', 'status');
  const nameOf = (key: string) => { for (const p of posts) { const b = p.body; if (b.is === 'quote') { if (b.q.key === key) return b.q.name; if (b.q.about?.key === key) return b.q.about.name; } else if (b.is === 'move' && b.m.key === key) return b.m.name; else if (b.is === 'call') { if (b.c.a.key === key) return b.c.a.name; if (b.c.b.key === key) return b.c.b.name; } const r = p.replies.find((r) => r.key === key); if (r) return r.name; } return 'one driver'; };
  const set = (x: Partial<Filter>) => { f = { ...f, ...x }; n = STEP; note.textContent = ''; keep(); draw(); };
  function keep() { if (!address) return; const s = new URLSearchParams(); if (f.league) s.set('league', f.league === 'L1' ? '1' : '2'); if (f.show) s.set('show', f.show); if (f.team && f.team !== '?') s.set('team', teamKey(f.team)); if (f.who) s.set('who', f.who); history.replaceState(null, '', location.pathname + (String(s) && `?${s}`)); }
  const leagues = ([[undefined, 'All'], ['L1', 'League 1'], ['L2', 'League 2']] as const).map(([l, t]) => { const b = el('button', l === 'L2' ? 'lg2' : 'lg1', t); b.type = 'button'; b.addEventListener('click', () => set({ league: l })); return [l, b] as const; });
  const pick = el('select'), group = (label: string, k: [string, string][]) => { const g = el('optgroup'); g.label = label; g.append(...k.map(([v, t]) => new Option(t, v))); return g; };
  pick.setAttribute('aria-label', 'What to show'); pick.append(new Option('Everything', ''), ...SHOWS.map(([k, t]) => new Option(t, k)), group('Teams', teams.map((t) => [`team:${t}`, t])), ...(f.team === '?' ? [new Option('This team', 'team:?')] : []));
  pick.addEventListener('change', () => { const v = pick.value; set(v.startsWith('team:') ? { show: undefined, team: v.slice(5) } : { show: (v || undefined) as Show | undefined, team: undefined }); });
  const only = el('button', 'pn-only'); only.type = 'button'; only.addEventListener('click', () => set({ who: undefined }));
  bar.append(el('div', 'pn-leagues', ...leagues.map(([, b]) => b)), pick); more.addEventListener('click', async () => {
    const at = n; n += STEP; if (posts.filter((p) => matches(p, f)).length < n && from.since) await back(); draw(); (list.querySelectorAll('.pn')[at] as HTMLElement | undefined)?.querySelector<HTMLElement>('a')?.focus({ preventScroll: true });
  });
  /** Gets old posts until there is something to add to what is picked, or nothing is left. */
  async function back() {
    if (asking || !older) return; asking = true; more.disabled = true; const had = posts.filter((p) => matches(p, f)).length;
    while (from.since) { const o = await older(from.since); if (!o) { note.textContent = "The older posts didn't load. Please try again."; break; } from = withOlder(from, o); posts = feed(from); if (posts.filter((p) => matches(p, f)).length >= had + STEP) break; }
    asking = false; more.disabled = false;
  }
  function draw() {
    const l = posts.filter((p) => matches(p, f)); for (const [k, b] of leagues) b.setAttribute('aria-pressed', String(f.league === k)); pick.value = f.team ? `team:${f.team}` : f.show ?? ''; only.hidden = !f.who; if (f.who) only.replaceChildren(`Only ${nameOf(f.who)}`, el('span', '', 'Show everybody'));
    const none = () => { if (!posts.length) return el('p', 'pn-none', 'Quiet in the paddock. The press come after every round.'); const b = el('button', 'pn-more', 'Show everything'); b.type = 'button'; b.addEventListener('click', () => set({ league: undefined, show: undefined, team: undefined, who: undefined })); return el('div', 'pn-none', el('p', '', 'Nothing here yet.'), b); };
    bar.hidden = !posts.length; const cards: Node[] = l.slice(0, n).map((p) => postCard(a, p, tool)), old = seen ? l.findIndex((p) => p.last <= seen) : -1; if (old >= 0 && old < n) cards.splice(old, 0, caught(!old));
    list.replaceChildren(...(l.length ? cards : [none()])); more.hidden = l.length <= n && !(from.since && older); more.textContent = l.length <= n ? 'Older posts' : 'Show more';
  }
  /** Goes to one post, whatever is picked. */
  async function go(id: string) {
    const find = () => posts.findIndex((p) => p.id === id || p.replies.some((r) => `q-${r.id}` === id)); let at = find();
    while (at < 0 && from.since && older) { const o = await older(from.since); if (!o) break; from = withOlder(from, o); posts = feed(from); at = find(); } // it may be an old one
    if (at < 0) { note.textContent = "That post isn't here any more."; return; }
    if (!matches(posts[at], f)) { f = {}; keep(); } n = Math.max(STEP, Math.ceil((posts.filter((p) => matches(p, f)).indexOf(posts[at]) + 1) / STEP) * STEP); draw(); const x = list.querySelector<HTMLElement>(`[data-id="${CSS.escape(posts[at].id)}"]`); if (!x) return;
    x.classList.add('here'); setTimeout(() => x.scrollIntoView({ block: 'start' }), 60); setTimeout(() => x.classList.remove('here'), 3500);
  }
  draw(); box.append(note, bar, only, list, more); return { box, go, get posts() { return posts; } };
}
