// The race intro for the stream: the track, the season so far and both championships, from the sheet as it was when the site was last built.
// Pure functions, so the tests can check them. src/pages/overlay/intro.astro draws them and src/scripts/intro-overlay.ts plays them.
import { needs, pointsLeft, table, tidy } from '../title/title';
import type { TitleLeague } from '../title/data';
import { headline } from '../title/words';
import type { Row, RoundResult } from '../sheet';
import { key, slots, type GridData, type Slot } from './grid';

type L = 'L1' | 'L2';
export type Day = { round: number; track: string; date: string };
export type Won = { name: string; team: string; color: string; ink: boolean; /** Won both of the round's sprints. */ both?: boolean };
/** One driver and everything he leads. */
export type Leader = { who: Slot; stats: { label: string; value: number; also: string[] }[] };
const person = (order: { name: string; team: string }[], d: GridData, l: L, round: number | null) => slots({ round, order: order.map((o) => ({ ...o, no: null, best: 1 })) }, d, l);
const dress = (name: string, team: string, d: GridData): Won => { const t = d.teams[key(team)]; return { name: d.drivers[key(name)]?.name ?? name, team: t?.name ?? team, color: t?.color ?? '#3a3a3a', ink: t?.ink ?? false }; };

/** Every round of the season, with who won what. A round counts as run when it has a winner. */
export function season(days: Day[], results: RoundResult[], d: GridData, next: number) {
  return days.map((x) => {
    const all = x.round === next ? [] : (results.find((r) => r.round === x.round)?.sessions ?? []).flatMap((s) => s.rows.filter((r) => r.pos === 1).map((r) => dress(r.name, r.team, d)));
    return { ...x, tonight: x.round === next, winners: all.length === 2 && all[0].name === all[1].name && all[0].team === all[1].team ? [{ ...all[0], both: true }] : all };
  });
}

/** Most wins, most podiums, and most points from the last three rounds, put together by driver: one who leads the lot gets the screen to himself. A tie names the others too, unless too many are level to mean anything. */
export function leaders(results: RoundResult[], standings: Row[], d: GridData, l: L): Leader[] {
  const wins = new Map<string, number>(), podiums = new Map<string, number>(), form = new Map<string, number>(), last = new Map<string, { name: string; team: string }>(), up = (m: Map<string, number>, k: string, n = 1) => m.set(k, (m.get(k) ?? 0) + n);
  const recent = results.slice(-3);
  for (const r of results) for (const s of r.sessions) for (const x of s.rows) { const k = key(x.name); last.set(k, x); if (x.pos === 1) up(wins, k); if (x.pos && x.pos <= 3) up(podiums, k); if (recent.includes(r)) up(form, k, x.points); }
  const place = (k: string) => { const i = standings.findIndex((s) => key(s.name) === k); return i < 0 ? 999 : i; };
  const seen = new Set<string>(), picks = ([['Most wins', wins], ['Most podiums', podiums], [`Most points in the last ${recent.length === 3 ? 'three' : 'two'} rounds`, recent.length > 1 ? form : new Map<string, number>()]] as const).flatMap(([label, m]) => {
    const top = Math.max(0, ...m.values()), level = [...m].filter(([, n]) => n === top).map(([k]) => k).sort((a, b) => place(a) - place(b));
    if (!top || level.length > 3) return [];
    // Among those level, somebody who isn't on screen already goes in the picture.
    const who = level.find((k) => !seen.has(k)) ?? level[0]; seen.add(who);
    return [{ label, value: tidy(top), k: who, also: level.filter((k) => k !== who).map((k) => d.drivers[k]?.name ?? last.get(k)!.name) }];
  });
  const people = [...new Set(picks.map((p) => p.k))], men = person(people.map((k) => { const x = last.get(k)!; return { name: x.name, team: standings.find((s) => key(s.name) === k)?.team || x.team }; }), d, l, null);
  return people.map((k, i) => ({ who: men[i], stats: picks.filter((p) => p.k === k).map(({ label, value, also }) => ({ label, value, also })) }));
}

/** What tonight and the rest of the season can still give, and who can still win. Nothing while a round is still being typed in, or once it is all over. */
export function stake(t: TitleLeague | undefined, round: number) {
  if (!t || t.busy !== null || !t.races.length) return null;
  const lines = table(t, 'drivers').sort((a, b) => a.pos - b.pos), tonight = t.races.filter((r) => r.round === round), [a, b] = lines;
  if (!a || !b || !a.pts) return null;
  const first = needs(t, 'drivers', {}, a.key)?.earliest;
  return { pair: [a, b].map((x) => ({ name: x.name, team: t.teamOf[x.key] ?? '', pts: x.pts })), gap: tidy(a.pts - b.pts), tonight: tidy(tonight.reduce((n, r) => n + (r.points[0] ?? 0), 0)), left: pointsLeft(t, 'drivers'),
    line: headline(lines, 'drivers', false, false), first: a.status === 'champion' ? null : first ? (first.round === round ? `${a.name} can win the title tonight` : `Round ${first.round} is the earliest it can be won`) : null };
}

/** Lap length, direction and hills, read off the track itself. x runs east and z south, so a lap that turns the clock's way has a positive area. */
export const measured = (t: { length: number; rise: number; line: number[][] } | undefined) => (t ? { km: t.length / 1000, way: t.line.reduce((n, a, i) => { const b = t.line[(i + 1) % t.line.length]; return n + a[0] * b[2] - b[0] * a[2]; }, 0) > 0 ? 'Clockwise' : 'Anti-clockwise', hills: t.rise >= 15 ? Math.round(t.rise) : 0 } : undefined);
export const facts = (f: { km?: number; way?: string; hills?: number } | undefined, races: { label: string; points: number[] }[]) => [
  ...(f?.km ? [['One lap', `${f.km.toFixed(1)} km`]] : []), ...(f?.way ? [['Direction', f.way]] : []), ...(f?.hills ? [['Top to bottom', `${f.hills} m`]] : []),
  ...(races.length ? [['Tonight', races.length === 2 ? 'Two sprints' : races.length === 1 ? 'Feature race' : `${races.length} races`], ['For a win', `${races[0].points[0]} points${races.length > 1 ? ' each' : ''}`]] : []),
] as [string, string][];
export { person };
