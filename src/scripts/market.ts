// Shared by the market's pages: talking to the bot, and signing in with Discord. The session stays in this tab (sessionStorage), never in an address.
import type { Over } from '../lib/market/words';
export type Option = { id: string; label: string; short: string; q: number; odds: number; driver?: string; team?: string };
export type Market = { id: string; kind: 'win' | 'pod' | 'h2h' | 'yn' | 'title'; title: string; options: Option[]; called?: true };
export type Race = { top: { place: number; name: string; team: string }[]; out: string[]; away: string[] };
export type Results = { round: number; track: string; leagues: { league: 'L1' | 'L2'; races: Race[] }[] };
export type Board = { ok: true; trial?: boolean; round: number | null; track: string | null; limits: { minStake: number; maxStake: number; maxPicks: number; roundCoins: number }; next: { round: number; track: string; opens: number } | null; leagues: { league: 'L1' | 'L2'; state: string; lock: number; due?: number | null; markets: Market[] }[]; results?: Results | null };
export type Bet = { id: number; round: number; labels: string[]; outs: (string | null)[] | null; stake: number; odds: number; q: number; status: 'open' | 'won' | 'lost' | 'void'; paid: number; note?: string | null; name?: string };
export type Me = { ok: true; /** Why he can't bet, if he can't. */ locked?: string; name: string; coins: number; place: number; players: number; bets: Bet[]; barred: string[]; over?: Over | null };
export type Row = { name: string; coins: number; right: number; of: number };
type Bad = { ok: false; error: string; odds?: number; status: number };

const TOKEN = 'afo-market', SECRET = 'afo-market-secret';
const read = (): { token: string; exp: number } | null => { try { const x = JSON.parse(sessionStorage.getItem(TOKEN) ?? 'null'); return x && x.exp > Date.now() ? x : null; } catch { return null; } };
export const signedIn = () => !!read();
export const forget = () => { try { sessionStorage.removeItem(TOKEN); } catch { /* storage is blocked */ } };

export function api(base: string) {
  return async <T extends { ok: true }>(op: string, body?: object): Promise<T | Bad> => {
    const t = read(), ctl = new AbortController(), stop = setTimeout(() => ctl.abort(), 15_000);
    try {
      const r = await fetch(`${base}/api/${op}`, { method: body ? 'POST' : 'GET', signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(t ? { authorization: `Bearer ${t.token}` } : {}) }, body: body && JSON.stringify(body) });
      const x = await r.json(); if (r.status === 401) forget();
      return x.ok ? x : { ...x, status: r.status };
    } catch { return { ok: false, status: 0, error: "Can't reach the market right now. Check your connection and try again." }; } finally { clearTimeout(stop); }
  };
}
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** Off to Discord. The secret stays here; only its fingerprint goes with the browser. */
export async function signIn(base: string) {
  const secret = b64(crypto.getRandomValues(new Uint8Array(32))); sessionStorage.setItem(SECRET, secret);
  const c = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))));
  location.href = `${base}/login?${new URLSearchParams({ c, from: location.origin })}`;
}
/** Back from Discord: swap the one-time code for a session, and clear it from the address first. Returns what went wrong, if anything. */
export async function comeBack(base: string): Promise<string | null> {
  const h = new URLSearchParams(location.hash.slice(1)), code = h.get('code'), problem = h.get('problem');
  if (!code && !problem) return null;
  history.replaceState(null, '', location.pathname);
  const secret = sessionStorage.getItem(SECRET); sessionStorage.removeItem(SECRET);
  if (problem) return problem.slice(0, 200);
  if (!secret) return 'Please sign in from this tab.';
  const r = await api(base)<{ ok: true; token: string; exp: number }>('session', { code, secret });
  if (!r.ok) return r.error;
  sessionStorage.setItem(TOKEN, JSON.stringify({ token: r.token, exp: r.exp }));
  return null;
}
export const num = (n: number) => Math.round(n).toLocaleString('en-GB', { maximumFractionDigits: 1 });
export const pct = (q: number) => `${q < 10 && q % 1 ? q.toFixed(1) : Math.round(q)}%`;
export const times = (odds: number) => `x${(odds / 100).toFixed(odds < 1000 ? 2 : odds < 10_000 && odds % 100 ? 1 : 0)}`;
/** An element with text in it. Names come from other people, so they are only ever put in as text. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: (Node | string | null | false | undefined)[]): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k): k is Node | string => !!k)); return e; }
export const coin = () => (document.querySelector<HTMLTemplateElement>('template[data-coin]')!.content.cloneNode(true));
export const coins = (n: number) => { const s = el('span', 'pm-coins', num(n)); s.prepend(coin()); s.append(el('span', 'sr-only', n === 1 ? ' coin' : ' coins')); return s; };
