// Who finished ahead of whom, for teams (Rivalries) and drivers (head to head). One set of rules, so the pages can't disagree.
// Nothing here reads the sheet: the driver pages use it in the browser too.
export type Result = number | 'DNF';
export type Meeting = {
  season: number; race: number; round: number | null; track: string; session: string; label: string; league: 'L1' | 'L2';
  a: Result; b: Result; winner: 'a' | 'b' | null;
};
export type Score = {
  meetings: Meeting[]; a: number; b: number; level: number;
  /** Who won the most recent decided meetings in a row, and how many. */
  streak: { side: 'a' | 'b'; n: number } | null;
  longest: { a: number; b: number };
  /** Biggest winning gap in places where both cars were classified. */
  biggest: { a: Meeting | null; b: Meeting | null };
  /** The last five meetings, oldest first: who finished ahead, null for level. */
  form: ('a' | 'b' | null)[];
};
/** What scoring needs of a race: `results` by team, or by driver. */
export type Shared = Omit<Meeting, 'a' | 'b' | 'winner'> & { results: Record<string, Result> };

export const beats = (x: Result, y: Result) => x !== 'DNF' && (y === 'DNF' || x < y);

/** Head-to-head over every race both teams started, in log order. A race where both retired counts as level. */
export function scoreRivalry(log: Shared[], a: string, b: string): Score {
  const meetings: Meeting[] = [];
  for (const r of log) {
    const ra = r.results[a], rb = r.results[b];
    if (ra === undefined || rb === undefined) continue;
    const winner = beats(ra, rb) ? 'a' : beats(rb, ra) ? 'b' : null;
    meetings.push({ season: r.season, race: r.race, round: r.round, track: r.track, session: r.session, label: r.label, league: r.league, a: ra, b: rb, winner });
  }
  const longest = { a: 0, b: 0 };
  let run: { side: 'a' | 'b'; n: number } | null = null;
  const biggest: Score['biggest'] = { a: null, b: null };
  const gap = (m: Meeting) => (typeof m.a === 'number' && typeof m.b === 'number' ? Math.abs(m.a - m.b) : -1);
  for (const m of meetings) {
    if (!m.winner) continue;
    run = run?.side === m.winner ? { side: m.winner, n: run.n + 1 } : { side: m.winner, n: 1 };
    longest[m.winner] = Math.max(longest[m.winner], run.n);
    const best = biggest[m.winner];
    if (gap(m) > 0 && (!best || gap(m) > gap(best))) biggest[m.winner] = m;
  }
  return {
    meetings,
    a: meetings.filter((m) => m.winner === 'a').length,
    b: meetings.filter((m) => m.winner === 'b').length,
    level: meetings.filter((m) => !m.winner).length,
    streak: run, longest, biggest,
    form: meetings.slice(-5).map((m) => m.winner),
  };
}
