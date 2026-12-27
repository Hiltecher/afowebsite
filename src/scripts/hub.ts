// Shared by everything the Motorhome shows: asking the bot, signing in with Discord, and drawing posters, belts, quotes and the personality bar.
// Names and words come from other people, so they are only ever put in as text.
import { el } from './market';
import { teamKey } from '../lib/market/names';
import type { Hub } from '../lib/hub/engine';
import { callFront } from '../lib/shadow';
export { el };
export type Public = ReturnType<Hub['open_']>;
export type View = ReturnType<Hub['view']> & { say?: string; test?: { as: string; drivers: { key: string; name: string }[]; teams: string[] } };
export type Shown = Public['calls'][number];
type Bad = { ok: false; error: string; status: number };
export type Art = { teams: Record<string, { bg: string; filter: string; logo?: string }>; drivers: Record<string, { page: string; no: string; r: [string, string]; l: [string, string]; face: string; front: [string, string]; back: [string, string]; aside?: boolean }> };

const TOKEN = 'afo-hub', SECRET = 'afo-hub-secret', DEMO = 'afo-hub-demo';
const session = () => { try { return sessionStorage; } catch { return null; } };
/** Being signed in is kept for every tab: the links in private messages always open a new one. */
const kept = () => { try { return localStorage; } catch { return session(); } };
const read = (): { token: string; exp: number } | null => { try { const old = session()?.getItem(TOKEN); if (old) { session()!.removeItem(TOKEN); if (!kept()?.getItem(TOKEN)) kept()?.setItem(TOKEN, old); } const x = JSON.parse(kept()?.getItem(TOKEN) ?? 'null'); return x && x.exp > Date.now() ? x : null; } catch { return null; } };
export const signedIn = () => !!read(), forget = () => kept()?.removeItem(TOKEN);
/** The demo runs anywhere but on the real site. */
export const onSite = () => /(^|\.)afoleague\.uk$/.test(location.hostname);

export async function ask<T>(base: string, op: string, body: object = {}): Promise<T | Bad> {
  const t = read(), ctl = new AbortController(), stop = setTimeout(() => ctl.abort(), 20_000);
  try {
    const r = await fetch(`${base}/api/${op}`, { method: 'POST', signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t.token}` } : {}) }, body: JSON.stringify(body) });
    const x = await r.json(); if (r.status === 401) forget(); return x.ok ? x : { ...x, status: r.status };
  } catch { return { ok: false, status: 0, error: "Can't reach the Motorhome right now. Check your connection and try again." }; } finally { clearTimeout(stop); }
}
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** Off to Discord. The secret stays here; only its fingerprint goes with the browser. */
export async function signIn(door: string) {
  const secret = b64(crypto.getRandomValues(new Uint8Array(32))); sessionStorage.setItem(SECRET, secret);
  location.href = `${door}/login?${new URLSearchParams({ app: 'hub', c: b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)))), from: location.origin })}`;
}
/** Back from Discord: swap the one-time code for a session, and clear it from the address first. Returns what went wrong, if anything. */
export async function comeBack(base: string): Promise<string | null> {
  const h = new URLSearchParams(location.hash.slice(1)), code = h.get('code'), problem = h.get('problem'); if (!code && !problem) return null;
  history.replaceState(null, '', location.pathname); const secret = session()?.getItem(SECRET); session()?.removeItem(SECRET);
  if (problem) return problem.slice(0, 200); if (!secret) return 'Please sign in from this tab.';
  const r = await ask<{ ok: true; token: string; exp: number }>(base, 'session', { code, secret }); if (!r.ok) return r.error;
  try { kept()!.setItem(TOKEN, JSON.stringify({ token: r.token, exp: r.exp })); } catch { return 'Your browser is blocking what signing in needs. Try a normal window, not a private one.'; } return null;
}
/** What everyone may see. Before it opens there is nothing, except what somebody has just done in the demo. */
let asked: Promise<Public | null> | null = null;
/** Several parts of a page may ask; the bot is asked once. */
export const everyone = (base: string, mode: string) => (asked ??= fetchAll(base, mode));
const NOTHING: Public = { calls: [], settled: [], quotes: [], open: [], rumours: [], moods: {}, belts: (['L1', 'L2'] as const).map((league) => ({ league, holder: null, defences: 0, since: null, past: [] })) };
async function fetchAll(base: string, mode: string): Promise<Public | null> {
  if (mode === 'open') { try { const r = await fetch(`${base}/api/public`, { credentials: 'omit' }), x = await r.json(); return x.ok ? x : null; } catch { return null; } }
  if (onSite()) return null; try { return { ...NOTHING, ...JSON.parse(session()?.getItem(DEMO) ?? '{}') }; } catch { return NOTHING; }
}
export const keepDemo = (p: Public) => { try { session()?.setItem(DEMO, JSON.stringify(p)); } catch { /* full or blocked */ } };
let drawn: Promise<Art> | null = null;
export const art = () => (drawn ??= fetch('/motorhome/art.json').then((r) => r.json()));

// ---------- Drawing ----------
const img = (src: string, cls = '') => { const i = el('img', cls); i.src = src; i.alt = ''; i.decoding = 'async'; return i; };
export const colour = (a: Art, team?: string | null) => a.teams[teamKey(team ?? '')]?.bg ?? '#ff0000';
export function badge(a: Art, team?: string | null) { const t = a.teams[teamKey(team ?? '')], b = el('span', 'mh-badge'); b.style.background = t?.bg ?? '#444'; if (t?.logo) { const i = img(t.logo); i.style.filter = t.filter; b.append(i); } b.setAttribute('aria-hidden', 'true'); return b; }
/** A driver's name, as a link to his page if he has one. */
export function link(a: Art, key: string, name: string) { const p = a.drivers[key]?.page; if (!p) return el('b', '', name); const x = el('a', 'mh-name', name); x.href = p; return x; }
const POSE = { r: { tilt: 2 }, l: { tilt: -3 } }; // as in src/lib/suits.ts: "relaxed" looks right, "hips" looks left
function him(a: Art, key: string, side: 'l' | 'r') { const d = a.drivers[key], h = el('div', 'mf-him'); if (d) { h.append(img(d[side][0])); const lid = img(d[side][1], 'mf-lid'); lid.style.rotate = `${POSE[side].tilt}deg`; h.append(lid); } return h; }
/** Two rivals: one in front, the other coming out of his shadow. `lit`, 0 to 1, is how much light reaches the one behind. */
export function poster(a: Art, c: Pick<Shown, 'a' | 'b'> & Partial<Shown>, o: { front?: 'a' | 'b'; lit?: number; score?: [number, number] } = {}) {
  const first = o.front ?? callFront(c as Shown), [p, q] = first === 'a' ? [c.a, c.b] : [c.b, c.a], done = c.state === 'done';
  const f = el('article', `mf${c.league === 'L2' ? ' lg2' : ' lg1'}`), man = (x: Shown['a'], at: 'front' | 'back') => { const d = a.drivers[x.key]; return el('div', `mf-man ${at}${d?.aside ? ' aside' : ''}`, d && img(d[at][0]), d && img(d[at][1], 'mf-lid')); };
  f.style.setProperty('--a', colour(a, p.team)); f.style.setProperty('--b', colour(a, q.team)); f.style.setProperty('--lit', String(done && c.winner ? 0 : (o.lit ?? .75)));
  const who = (x: Shown['a']) => { const s = el('div', 'mf-who', done && c.winner === x.key && el('b', 'mf-won', 'Winner'), link(a, x.key, x.name), x.team && el('span', '', x.team), x.mood && mood(x.mood.v, x.mood.says)); s.style.setProperty('--long', String(longest(x.name))); return s; };
  const top = [c.track && `${c.track}`, c.stake && 'for the belt', c.belt === 'took' && 'and the winner took the belt', c.belt === 'kept' && 'the belt stayed put'].filter(Boolean).join(', ');
  if (top) f.append(el('p', 'mf-top', top));
  f.append(el('div', 'mf-scene', el('i', 'mf-night'), man(q, 'back'), el('i', 'mf-shade'), man(p, 'front'), el('div', 'mf-foot', !(done && c.winner) && el('span', `mf-vs${o.score ? ' score' : ''}`, o.score ? `${o.score[first === 'a' ? 0 : 1]}–${o.score[first === 'a' ? 1 : 0]}` : 'VS'), who(p), who(q))));
  if (p.line || q.line) f.append(el('div', 'mf-lines', el('q', '', p.line ?? ''), el('q', '', q.line ?? '')));
  if (done && !c.winner) f.append(el('p', 'mf-top', c.void ? "Off: one of them didn't start" : 'Level')); return f;
}
const longest = (name: string) => Math.max(6, ...name.split(/[\s-]+/).map((w) => w.length));
/** Which side of the bar a tone or a value is on. */
export const lean = (n: number) => (n < 0 ? 'sport' : n > 0 ? 'show' : '');
const END = { sport: '<path d="M4 21h5V10H4zM11 21h8.2c1 0 1.8-.7 2-1.6l1.4-6.6c.2-1.2-.7-2.3-1.9-2.3h-5l.8-4.6c.2-1.3-.7-2.4-2-2.4-.6 0-1.1.3-1.4.8L11 10z"/>', show: '<path d="m13 2.5 3.2 6.9 7.5.9-5.5 5.2 1.4 7.4-6.6-3.7-6.6 3.7 1.4-7.4-5.5-5.2 7.5-.9z"/>' };
/** What a driver is known for, once he has shown it. */
export function mood(v: number, says: string) { const k = Math.abs(v) < 15 ? '' : lean(v), t = el('span', `mb-tag ${k}`); if (k) { const i = el('i', ''); i.innerHTML = `<svg viewBox="0 0 26 26" aria-hidden="true">${END[k as 'sport']}</svg>`; t.append(i); } t.append(says); return t; }
/** What saying this makes him look like. */
export function tag(tone: number) { const k = lean(tone) || 'sport', name = k === 'sport' ? 'sportsman' : 'showman', t = el('span', `mb-tag ${k}`), i = el('i', ''); i.innerHTML = `<svg viewBox="0 0 26 26" aria-hidden="true">${END[k]}</svg>`; t.append(i, Math.abs(tone) < 2 ? `Leans ${name}` : name[0].toUpperCase() + name.slice(1)); return t; }
/**
 * From sportsman to showman. His own helmet stands where he is on the bar, blue on one side and red on the other.
 * `from`: where he was, while he is still choosing what to say.
 */
export function bar(v: number, says: string, face?: string, from?: number) {
  const at = (n: number) => `${6 + ((n + 100) / 200) * 88}%`, end = (k: 'sport' | 'show', t: string) => { const e = el('div', `mb-end ${k}`), i = el('span', 'mb-icon'); i.innerHTML = `<svg viewBox="0 0 26 26" aria-hidden="true">${END[k]}</svg>`; e.append(i, el('b', '', t)); return e; };
  const you = el('span', 'mb-you'); you.style.left = at(v); if (face) you.append(img(face)); else you.classList.add('bare');
  const track = el('div', 'mb-track', el('i', 'mb-mid')); if (from !== undefined && Math.abs(from - v) > 1) { const was = el('i', 'mb-was'); was.style.left = at(from); track.append(was); } track.append(you);
  const b = el('div', 'mb', el('div', 'mb-ends', end('sport', 'Sportsman'), end('show', 'Showman')), track, el('p', `mb-says ${lean(Math.abs(v) < 15 ? 0 : v)}`, says));
  b.setAttribute('role', 'img'); b.setAttribute('aria-label', `Personality, from sportsman to showman: ${says}`); return b;
}
/** The board behind a driver in the press pen: the league and his team, taking turns, with room between them. */
export function wall(a: Art, team?: string | null) {
  const t = a.teams[teamKey(team ?? '')], w = el('div', 'mw'); w.setAttribute('aria-hidden', 'true');
  for (let r = 0; r < 24; r++) { const row = el('div', 'mw-row'); for (let c = 0; c < 12; c++) { const own = (r + c) % 2 && t?.logo; row.append(el('span', own ? 'mw-team' : '', img(own ? t!.logo! : '/afologo.png'))); } w.append(row); }
  return w;
}
const strap = (l: string, cls = '') => el('div', `mt-belt ${l === 'L2' ? 'lg2' : 'lg1'} ${cls}`, el('span', 'mt-plate', img('/afologo.png')));
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
/** The belt at full size: whoever holds it, wearing it, and everybody who had it before. */
export function beltCard(a: Art, b: Public['belts'][number]) {
  const h = b.holder, m = el('article', `mx ${b.league === 'L2' ? 'lg2' : 'lg1'}${h ? '' : ' empty'}`), pic = el('div', 'mx-pic', h ? him(a, h.key, b.league === 'L2' ? 'l' : 'r') : null, strap(b.league, 'big')); if (h) m.style.setProperty('--team', colour(a, h.team));
  m.append(pic, el('div', 'mx-who', el('span', 'mt-what', `The ${b.league === 'L2' ? 'League 2' : 'League 1'} belt`), h ? link(a, h.key, h.name) : el('b', '', 'Up for grabs'), h?.team ? el('span', '', h.team) : null, el('p', '', h ? (b.defences ? `Won it at ${b.since} and has kept it ${times(b.defences)}.` : `Won it at ${b.since}.`) : 'It goes to the next driver who wins a call-out.')));
  if (b.past.length) m.append(el('div', 'mx-past', el('b', '', 'Held before by'), el('ol', '', ...b.past.map((p) => el('li', '', link(a, p.key, p.name), el('span', '', `won at ${p.since}${p.defences ? `, kept it ${times(p.defences)}` : ''}`))))));
  return m;
}
/** One settled call-out on a line. */
export function result(a: Art, c: Shown) {
  const w = c.winner === c.a.key ? c.a : c.b, l = w === c.a ? c.b : c.a; if (!c.winner) return el('li', 'ml', badge(a, c.a.team), el('div', '', el('p', '', link(a, c.a.key, c.a.name), ' and ', link(a, c.b.key, c.b.name), ' finished level'), el('small', '', c.track)));
  return el('li', 'ml', badge(a, w.team), el('div', '', el('p', '', link(a, w.key, w.name), ' beat ', link(a, l.key, l.name)), el('small', '', `${c.track}${c.belt === 'took' ? ', and took the belt' : c.belt === 'kept' ? ', and kept the belt' : ''}`)));
}
export function belt(a: Art, b: Public['belts'][number]) {
  const n = b.defences;
  return el('div', 'mt', strap(b.league), el('div', '', el('span', 'mt-what', `The ${b.league === 'L2' ? 'League 2' : 'League 1'} belt`), b.holder ? link(a, b.holder.key, b.holder.name) : el('b', '', 'Nobody holds it'), el('small', '', b.holder ? (n ? `Kept it ${times(n)} since ${b.since}` : `Won it at ${b.since}`) : 'It goes to the next driver who wins a call-out.')));
}
export function quote(a: Art, q: Public['quotes'][number], who = true) {
  const x = el('figure', 'mq'); x.style.setProperty('--team', colour(a, q.team)); const face = a.drivers[q.key]?.face;
  if (who && face) x.append(img(face, 'mq-face'));
  x.append(el('div', '', el('p', 'mq-q', q.q), el('blockquote', '', q.text), el('figcaption', '', who ? link(a, q.key, q.name) : '', el('span', '', `${who ? ' after ' : 'After '}${q.track}`)), q.reply && q.about && el('p', 'mq-back', link(a, q.about.key, q.about.name), ` answered: "${q.reply}"`)));
  return x;
}
export const RUMOUR: Record<string, [string, string]> = { waiting: ['No answer yet', ''], talks: ['In talks', 'hot'], denied: ["Team says there's nothing in it", 'off'], cold: ['Went cold', 'off'], done: ['Done deal', 'done'] };
export function rumour(a: Art, r: Public['rumours'][number]) { const [says, cls] = RUMOUR[r.state] ?? ['', ''], x = el('article', `mr ${cls}`, badge(a, r.team), el('div', '', el('p', '', link(a, r.key, r.name), r.state === 'done' ? ' has joined ' : ' linked with ', el('b', '', r.team), r.when === 'next' ? ' for next season' : ''), el('span', 'mr-tag', says))); return x; }
