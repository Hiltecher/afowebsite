// The picks as a short address: #p1.5.1d.1-7a-AbCdEfGh_IjKl
//   p1 the version, 5 the season, 1d League 1 with the drivers' table showing (t for teams), then a block for each picked race:
//   league, race (round and letter), and four letters for each driver from 1st down, with _ for a place left open.
// Anything in it that no longer fits is left out and counted, so an old or broken link still opens.
import { blocked, put, type Picks, type Season, type Side } from './title';

export type LeagueId = 'L1' | 'L2';
export type Shown = { league: LeagueId; side: Side; picks: Record<LeagueId, Picks> };
export type Board = Season & { id: LeagueId; /** Races already run, by id. */ done: string[] };
const VERSION = 'p1', ABC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/** Four letters for a driver, the same every time for the same name. */
export function code(key: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0; h = (h ^ (h >>> 13)) >>> 0;
  return Array.from({ length: 4 }, () => { const c = ABC[h % 62]; h = Math.floor(h / 62); return c; }).join('');
}

export function encode(season: number, boards: Board[], x: Shown): string {
  const blocks = boards.flatMap((b) => b.races.filter((r) => x.picks[b.id]?.[r.id]?.some(Boolean)).map((r) =>
    `${b.id[1]}-${r.id}-${r.points.map((_, i) => { const d = x.picks[b.id][r.id][i]; return d ? code(d) : '_'; }).join('').replace(/_+$/, '')}`));
  if (!blocks.length && x.side === 'drivers') return x.league === boards[0]?.id ? '' : `#${x.league}`;
  return `#${[VERSION, season, `${x.league[1]}${x.side[0]}`, ...blocks].join('.')}`;
}

export type Read = Shown & { /** Rounds that have been run since. */ run: number[]; /** Places left out. */ lost: number; problem: 'season' | 'broken' | null };
export function decode(hash: string, season: number, boards: Board[]): Read {
  const first = boards[0]?.id ?? 'L1', out: Read = { league: first, side: 'drivers', picks: { L1: {}, L2: {} }, run: [], lost: 0, problem: null };
  const text = hash.replace(/^#/, ''), known = (n: string) => boards.find((b) => b.id === `L${n}`);
  if (!text) return out;
  if (/^L[12]$/.test(text)) { out.league = known(text[1])?.id ?? first; return out; }
  const [version, year, view, ...blocks] = text.split('.');
  if (!/^p\d+$/.test(version)) return out; // some other anchor
  if (version !== VERSION || text.length > 5000 || !/^\d{1,3}$/.test(year ?? '') || !/^[12][dt]$/.test(view ?? '')) return { ...out, problem: 'broken' };
  out.league = known(view[0])?.id ?? first; out.side = view[1] === 't' ? 'teams' : 'drivers';
  if (Number(year) !== season) return { ...out, problem: 'season' };
  for (const block of blocks) {
    const m = /^([12])-(\d{1,3}[a-z])-((?:_|[0-9A-Za-z]{4})+)$/.exec(block), b = m && known(m[1]);
    if (!m || !b) { out.problem = 'broken'; continue; }
    if (b.done.includes(m[2])) { const n = parseInt(m[2]); if (!out.run.includes(n)) out.run.push(n); continue; }
    const places = m[3].match(/_|[0-9A-Za-z]{4}/g)!, here = Object.keys(b.seats[m[2]] ?? {});
    places.forEach((c, i) => {
      if (c === '_') return;
      const who = here.filter((d) => code(d) === c), before = out.picks[b.id];
      if (who.length === 1 && !before[m[2]]?.[i] && !blocked(b, before, m[2], who[0])) out.picks[b.id] = put(b, before, m[2], i, who[0]);
      if (out.picks[b.id] === before) out.lost++;
    });
  }
  return out;
}
