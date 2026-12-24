// Head to head between any two drivers. The build and the browser both use this, on the same small file (/drivers/results.json).
// Who was ahead comes from score.ts, the rules the Rivalries pages use.
import { scoreRivalry, type Meeting, type Result, type Shared } from '../score';

export type Person = {
  id: string; name: string;
  /** Their team now, or when they last raced. */
  sub: string; team: string; color: string; ink: boolean; helmet: string;
  /** Their page, if they have one. */
  page?: string; elo?: number; races: number;
  /** Points per round this season and league, null for a round they didn't start. */
  pts?: Partial<Record<'L1' | 'L2', (number | null)[]>>;
};
/** `n` is where, `w` is when. `f` holds the finishing order as pairs: person, position (0 for a DNF). */
export type BookRace = { s: number; l: 'L1' | 'L2'; n: string; w: string; u?: string; f: number[] };
export type Book = { season: number; people: Person[]; races: BookRace[]; rivals: [string, string, string, string][]; /** Old ids that now belong to someone listed. */ also: Record<string, string> };

export type Side = { best: number | null; average: number | null; dnfs: number };
export type Duel = {
  a: Person; b: Person; meetings: (Meeting & { when: string; href?: string })[]; ahead: number; behind: number; level: number;
  /** The same driver ahead in each of the last n races they shared, with no level one in between. */
  streak: { side: 'a' | 'b'; n: number } | null;
  sides: { a: Side; b: Side }; points: { a: number; b: number; rounds: number } | null; rival: { id: string; title: string } | null;
};

const summary = (ps: Result[]): Side => {
  const done = ps.filter((p): p is number => p !== 'DNF');
  return { best: done.length ? Math.min(...done) : null, average: done.length ? Math.round((done.reduce((x, y) => x + y, 0) / done.length) * 10) / 10 : null, dnfs: ps.length - done.length };
};

export const find = (book: Book, id: string) => book.people.findIndex((p) => p.id === (book.also[id] ?? id));

/** Every race both started, oldest first. Null if either isn't on record, or they are the same person. */
export function duel(book: Book, me: string, them: string): Duel | null {
  const x = find(book, me), y = find(book, them);
  if (x < 0 || y < 0 || x === y) return null;
  const a = book.people[x], b = book.people[y], log: Shared[] = [];
  book.races.forEach((r, race) => {
    const results: Shared['results'] = {};
    for (let i = 0; i < r.f.length; i += 2) if (r.f[i] === x || r.f[i] === y) results[r.f[i] === x ? 'a' : 'b'] = r.f[i + 1] || 'DNF';
    log.push({ season: r.s, league: r.l, label: r.n, race, round: null, track: '', session: '', results });
  });
  const s = scoreRivalry(log, 'a', 'b'), last = s.meetings.at(-1)?.winner;
  let n = 0;
  if (last) while (n < s.meetings.length && s.meetings[s.meetings.length - 1 - n].winner === last) n++;
  let points: Duel['points'] = null;
  for (const l of ['L1', 'L2'] as const) (a.pts?.[l] ?? []).forEach((p, i) => { const q = b.pts?.[l]?.[i] ?? null; if (p !== null && q !== null) points = { a: (points?.a ?? 0) + p, b: (points?.b ?? 0) + q, rounds: (points?.rounds ?? 0) + 1 }; });
  const r = a.team && b.team ? book.rivals.find((t) => t.slice(0, 2).includes(a.team) && t.slice(0, 2).includes(b.team) && a.team !== b.team) : undefined;
  return {
    a, b, meetings: s.meetings.map((m) => ({ ...m, when: book.races[m.race].w, href: book.races[m.race].u })), ahead: s.a, behind: s.b, level: s.level, streak: last ? { side: last, n } : null,
    sides: { a: summary(s.meetings.map((m) => m.a)), b: summary(s.meetings.map((m) => m.b)) }, points, rival: r ? { id: r[2], title: r[3] } : null,
  };
}

/** How many races each other driver shared with this one. */
export function met(book: Book, me: string): Map<string, number> {
  const x = find(book, me), out = new Map<string, number>();
  for (const r of book.races) {
    const here = r.f.filter((_, i) => i % 2 === 0);
    if (here.includes(x)) for (const y of here) if (y !== x) out.set(book.people[y].id, (out.get(book.people[y].id) ?? 0) + 1);
  }
  return out;
}

/** Who to offer first: team mates they've raced, then the drivers they've met most. The first is the one the page opens on. */
export function picks(book: Book, me: string, mates: string[], top = 4): string[] {
  const m = met(book, me), by = (a: string, b: string) => m.get(b)! - m.get(a)! || a.localeCompare(b);
  return [...new Set([...mates.filter((id) => m.has(id)).sort(by).slice(0, 2), ...[...m.keys()].sort(by)])].slice(0, top);
}
