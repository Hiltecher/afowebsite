// What the draft home pages show, read once from the same sources as the rest of the site.
import lines from '../data/track-lines.json';
import { getNews } from './news';
import { frontPage } from './newsdesk';
import { helmetOf, surname } from './helmets';
import { getProfiles, textOn, type DriverProfile } from './profiles';
import { getLeague1, getLeague2, getResults, slug, type ResultRow } from './sheet';
import { getNextRace, raceState, season } from './season';
import { londonToUtc } from './racelights';

export type Face = { name: string; last: string; first: string; team: string; color: string; ink: string; left: string; right: string; small: string; href?: string; pts: number; pos: number; number: string };
export type LeagueId = 'L1' | 'L2';
const OUTLINE: Record<string, string> = { indianapolis: 'aa_ims/afo_f1' };

/** The next track as an SVG path, where we have its outline. */
function outline(track: string) {
  const pts = (lines as unknown as Record<string, number[][]>)[OUTLINE[track.toLowerCase()] ?? ''];
  if (!pts) return null;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), pad = 40;
  return { box: `${x0 - pad} ${y0 - pad} ${Math.max(...xs) - x0 + pad * 2} ${Math.max(...ys) - y0 + pad * 2}`, d: `M${pts.map((p) => p.join(' ')).join('L')}Z`, start: pts[0], next: pts[1] };
}

async function build() {
  const [profiles, l1, l2, results, posts] = await Promise.all([getProfiles(), getLeague1(), getLeague2(), getResults(), getNews()]);
  const people = new Map<string, DriverProfile>((profiles?.drivers ?? []).map((d) => [d.id, d]));
  const face = (name: string, team: string, color: string, league: LeagueId, pts = 0, pos = 0): Face => {
    const d = people.get(slug(name)), h = helmetOf(d ? { ...d, team: d.team || team } : { name, team, league, number: '' }), last = surname(name);
    return { name, last, first: name.slice(0, name.length - last.length).trim(), team, color, ink: textOn(color) === 'ink' ? '#000' : '#fff', left: h.left, right: h.right, small: h.small, href: d && `/drivers/${d.id}`, pts, pos, number: d?.number ?? '' };
  };
  const { race: next, finished } = getNextRace(), s = season.sessions as any, cal = season.calendar as any[];
  const table = (l: typeof l1, id: LeagueId) => (l?.drivers ?? []).map((d) => face(d.name, d.team ?? '', d.color, id, d.pts, d.pos));
  const title = { L1: table(l1, 'L1'), L2: table(l2, 'L2') };
  const row = (r: ResultRow, id: LeagueId) => face(r.name, r.team, r.color, id, r.points, r.pos ?? 0);
  const round = Math.max(0, ...(results?.L1 ?? []).map((r) => r.round));
  const top = (id: LeagueId) => { const run = results?.[id].find((r) => r.round === round)?.sessions.at(-1); return [1, 2, 3].flatMap((p) => run?.rows.filter((r) => r.pos === p).map((r) => row(r, id)) ?? []); };
  const strip = cal.filter((c) => c.type === 'race').map((c) => ({
    round: c.round as number, track: c.track as string, date: c.date as string, state: raceState(c, next.round, finished),
    winners: (results?.L1.find((r) => r.round === c.round)?.sessions ?? []).flatMap((x) => x.rows.filter((r) => r.pos === 1).map((r) => row(r, 'L1'))),
  }));
  const wall = (profiles?.drivers ?? []).map((d) => ({ d, h: helmetOf(d) })).filter((x) => x.h.own).sort((a, b) => (a.d.pos ?? 99) - (b.d.pos ?? 99)).map(({ d, h }) => ({ name: d.name, small: h.small, href: `/drivers/${d.id}`, color: d.color }));
  return {
    next, finished, strip, title, wall, track: outline(next.track), left: strip.filter((r) => r.state !== 'done').length,
    sessions: [{ id: 'L1' as const, name: 'League 1', quali: s.league1.quali, race: s.league1.race }, { id: 'L2' as const, name: 'League 2', quali: s.league2.quali, race: s.league2.race }],
    quali: finished ? 0 : londonToUtc(next.date, s.league1.quali), end: finished ? 0 : londonToUtc(next.date, s.league2.race) + 40 * 60000,
    last: { round, track: cal.find((c) => c.round === round)?.track as string ?? '', L1: top('L1'), L2: top('L2') },
    news: frontPage(posts, 4), teams: profiles?.teams ?? [], drivers: profiles?.drivers.length ?? 0,
  };
}
let cached: ReturnType<typeof build> | undefined;
export const homeNow = () => (cached ??= build());
export type Home = Awaited<ReturnType<typeof build>>;
