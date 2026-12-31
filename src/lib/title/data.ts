// What the title calculator starts from, read at build time through the same functions as the Standings page.
// Totals come from the sheet as they are, so penalties and adjustments are already in them. Only the picked races are added on top.
import rules from '../../data/contract-rules.json';
import lineups from '../../data/lineups.json';
import { settle } from '../careers';
import { aliases, contracts, SEASON, teamName, today } from '../contracts';
import { inForce, roleOn, samePerson, type Contract, type Race as Day } from '../contract-rules';
import { canon } from '../elo';
import { banApplies, type LineupsDoc } from '../lineup-rules';
import { hasLeft } from '../profiles';
import { races as calendar } from '../season';
import { getLeague1, getLeague2, getRaceCards, getResults, norm, pointsScale, teamColor, withdrawn, type League, type RaceCard, type RoundResult, type TeamRace } from '../sheet';
import type { Board, LeagueId } from './link';
import type { Entrant, Race } from './title';

export type TitleLeague = Board & {
  name: string; color: string;
  /** Drivers shown under "Reserves and others" for each race. */
  others: Record<string, string[]>;
  /** The team shown beside a driver in the table. */
  teamOf: Record<string, string>; colors: Record<string, string>;
  /** Last round with points, 0 before the season starts. */
  after: { round: number; track: string };
  /** A round whose results are still being typed in: nobody is called champion or out until it's complete. */
  busy: number | null;
};
export type Scale = { feature: number[]; sprint: number[] };
export type Input = {
  id: LeagueId; league: League; cards: RaceCard[]; results: RoundResult[]; scale: Scale; calendar: Day[]; today: string;
  contracts: Contract[]; lineups: LineupsDoc; season: number;
};

const COLOR = { L1: '#ff0000', L2: '#00ffb7' }, letter = (i: number) => String.fromCharCode(97 + i);
export const keyOf = (name: string) => canon(name).replace(/ /g, '-');

/** The races still to come, from the Results tab's columns, and the ids of those already run. */
export function racesLeft(cards: RaceCard[], scale: Scale, days: Day[], now: string) {
  const table = (sprint: boolean) => { const t = (sprint ? scale.sprint : scale.feature).slice(1).map((p) => p || 0); while (t.length && !t[t.length - 1]) t.pop(); return t; };
  const last = Math.max(0, ...cards.filter((c) => c.scored).map((c) => c.round)), day = (n: number) => days.find((d) => d.round === n);
  const races: Race[] = [], done: string[] = [], seen = new Map<number, number>();
  for (const c of cards) {
    const i = seen.get(c.round) ?? 0, id = `${c.round}${letter(i)}`; seen.set(c.round, i + 1);
    // A round with no points before one that has some was called off, unless the calendar has it on a day still to come.
    if (c.scored || (c.round < last && !((day(c.round)?.date ?? '') >= now))) done.push(id);
    else races.push({ id, round: c.round, track: c.track, label: c.sprint ? `Sprint ${/\d+/.exec(c.session)?.[0] ?? i + 1}` : '', points: table(c.sprint) });
  }
  // On the calendar but not on the sheet yet: count it at the most either format could be worth.
  for (const d of days) if (!seen.has(d.round) && d.round > last) {
    const f = table(false), s = table(true);
    races.push({ id: `${d.round}a`, round: d.round, track: d.track ?? '', label: '', soon: true, points: Array.from({ length: Math.max(f.length, s.length) }, (_, i) => Math.max(f[i] ?? 0, 2 * (s[i] ?? 0))) });
  }
  return { races: races.sort((a, b) => a.round - b.round || a.id.localeCompare(b.id)), done, last };
}

export function buildLeague(x: Input): TitleLeague {
  const { league, id } = x, { races, done, last } = racesLeft(x.cards, x.scale, x.calendar, x.today);
  const sheet = league.drivers.map((d) => ({ ...d, key: keyOf(d.name) }));
  const people = new Map<string, { name: string; pts: number; team: string }>(sheet.map((d) => [d.key, { name: d.name, pts: d.pts, team: d.team ?? '' }]));
  const teams = new Map(league.teams.map((t) => [norm(t.name), { name: t.name, pts: t.pts }]));
  const known = rules.teams.filter((t) => t.league === id).map((t) => norm(teamName(t.name)));
  /** A team's key, or '' if it isn't in this league. A team with contracts but no line on the table yet gets one on nought. */
  const team = (name: string) => {
    const n = teamName(name), k = norm(n);
    if (!n || withdrawn(n)) return '';
    if (!teams.has(k)) { if (!known.includes(k)) return ''; teams.set(k, { name: n, pts: 0 }); }
    return k;
  };
  const same = (a: string, b: string) => canon(a) === canon(b) || samePerson({ driver: a }, { driver: b }, aliases);
  const find = (name: string) => people.has(keyOf(name)) ? keyOf(name) : [...people].find(([, p]) => same(p.name, name))?.[0];

  // Wins count every race on the Results tab, sprints too, as on the rest of the site. A team's wins go to the team the driver raced for that day.
  const log: TeamRace[] = x.results.flatMap((r) => r.sessions.map((s, i) => ({ season: SEASON, race: i, round: r.round, track: r.track, session: s.session, league: id, label: '', results: {},
    drivers: Object.fromEntries(s.rows.map((w) => [canon(w.name), { name: w.name, team: w.team, pos: w.pos ?? 'DNF' as const }])) })));
  const wins = new Map<string, number>(), teamWins = new Map<string, number>(), up = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const r of settle(log, id, league.drivers, league.teams)) for (const d of Object.values(r.drivers)) if (d.pos === 1) { up(wins, keyOf(d.name)); up(teamWins, norm(d.team)); }

  // Who can race when, and for whom: the lineup if it's in, then a deal for that round, then the season's contract, then the sheet.
  const seats: Board['seats'] = {}, others: Record<string, string[]> = {}, scored = new Set(sheet.filter((d) => d.pts > 0).map((d) => d.key));
  const signed = x.contracts.filter((c) => c.status !== 'rumoured');
  for (const race of races.filter((r) => !r.soon)) {
    const day = x.calendar.find((d) => d.round === race.round)?.date ?? x.today, main = new Set<string>(), seat = new Map<string, string>();
    const live = signed.filter((c) => inForce(c, day, x.calendar, x.season) && (!c.rounds?.length || c.rounds.includes(race.round)));
    const mine = live.filter((c) => c.league === id).sort((a, b) => Number(!!b.rounds?.length) - Number(!!a.rounds?.length) || Number(roleOn(b, day) === 'main') - Number(roleOn(a, day) === 'main'));
    const enter = (name: string, t: string, first: boolean) => {
      const k = find(name) ?? keyOf(name);
      if (seat.has(k)) return;
      if (!people.has(k)) people.set(k, { name, pts: 0, team: teams.get(t)?.name ?? '' });
      seat.set(k, t); if (first) main.add(k);
    };
    for (const [t, e] of Object.entries(x.lineups.rounds?.[String(race.round)]?.[id]?.teams ?? {})) if (team(t)) for (const d of e.drivers) enter(d.name, team(t), true);
    for (const c of mine) if (team(c.team)) enter(c.driver, team(c.team), roleOn(c, day) === 'main' || !!c.rounds?.length);
    for (const d of sheet) if (!seat.has(d.key)) enter(d.name, d.team && !hasLeft(d.name, teamName(d.team)) ? team(d.team) : '', false);
    for (const k of [...seat.keys()]) {
      const name = people.get(k)!.name, his = (c: { driver: string }) => same(c.driver, name);
      const out = (id === 'L2' && live.some((c) => c.league === 'L1' && roleOn(c, day) === 'main' && his(c))) // 3.9.2: League 1 mains don't race in League 2
        || signed.some((c) => c.league === id && c.gardeningLeave?.includes(race.round) && his(c))
        || (x.lineups.bans ?? []).some((b) => (b.kind === 'race' || b.kind === 'season') && banApplies(b, id, race.round) && his({ driver: b.name }));
      if (out) seat.delete(k);
    }
    const order = [...people.keys()].filter((k) => seat.has(k));
    seats[race.id] = Object.fromEntries(order.map((k) => [k, seat.get(k)!]));
    // Mains first, and anyone with points who still has a team. Everyone else is one tap away.
    others[race.id] = order.filter((k) => !main.has(k) && !(scored.has(k) && seat.get(k)));
  }

  const next = races.find((r) => !r.soon), latest = x.cards.filter((c) => c.round === Math.max(0, ...x.cards.filter((k) => k.scored || k.cars).map((k) => k.round)));
  const drivers: Entrant[] = [...people].map(([key, p]) => ({ key, name: p.name, pts: p.pts, wins: wins.get(key) ?? 0 }));
  return {
    id, name: id === 'L1' ? 'League 1' : 'League 2', color: COLOR[id], races, done, seats, others, cars: 2, drivers,
    teams: [...teams].map(([key, t]) => ({ key, name: t.name, pts: t.pts, wins: teamWins.get(key) ?? 0 })),
    teamOf: Object.fromEntries([...people].map(([k, p]) => [k, (next && teams.get(seats[next.id][k])?.name) || p.team])),
    colors: Object.fromEntries([...teams.values()].map((t) => [t.name, teamColor(t.name)])),
    after: { round: last, track: x.cards.find((c) => c.round === last)?.track ?? '' },
    busy: latest.find((c) => (c.scored || c.cars > 0) && (!c.scored || !c.won || c.cars < 4))?.round ?? null,
  };
}

/** Both leagues, leaving out any the sheet couldn't give us. */
export async function getTitle(): Promise<TitleLeague[]> {
  const [l1, l2, c1, c2, results, scale] = await Promise.all([getLeague1(), getLeague2(), getRaceCards('L1'), getRaceCards('L2'), getResults(), pointsScale()]);
  if (!results || !scale) return [];
  return ([['L1', l1, c1], ['L2', l2, c2]] as const).flatMap(([id, league, cards]) => (league && cards?.length
    ? [buildLeague({ id, league, cards, results: results[id], scale, calendar, today: today(), contracts, lineups: lineups as unknown as LineupsDoc, season: SEASON })] : []));
}
