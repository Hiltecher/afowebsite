// AFO Wrapped: a year in numbers for every driver who raced in 2026 (Season 3, Season 4 and Season 5 so far).
// Results come from the race log; laps, poles and gaps come from src/data/wrapped-2026.json, read once from the race servers.
// It only says kind things: no retirements, no rating losses, no "behind". Anything a driver has no story for is left out.
import extra from '../data/wrapped-2026.json';
import { canon, replay, type EloRace } from './elo';
import { canonTeam } from './rivalries';
import { getArchive, getEloTable, getLeague1, getLeague2, getTeamRaceLog, norm, slug, teamColor, type TeamRace } from './sheet';
import { settle } from './careers';
import { getProfiles, ordinal, textOn } from './profiles';
import { helmetOf, type Helmet } from './helmets';

export const YEAR = 2026, SEASONS = [3, 4, 5];
type Pos = number | 'DNF';
export type Server = { poles: number; fastest: number; led: number; laps: number; mins: number; home: string; charge?: { from: number; to: number; season: number; track: string }; close?: { ms: number; with: string; season: number; track: string } };
export type Mark = 'win' | 'podium' | 'top10' | 'race';
export type Trait = { name: string; line: string };
export type Wrap = {
  key: string; name: string;
  races: number; of: number; seasons: number[]; teams: string[]; tracks: string[]; everyRound: boolean;
  best: { pos: number; count: number; where: string; season: number; beat: number; field: number; scalp: string | null } | null;
  wins: number; podiums: number; top10: number; points: number; titles: number[];
  elo: { peak: number; where: string; gain: number; line: number[] } | null;
  rival: { name: string; key: string; close: number; met: number; ahead: number } | null;
  mate: { name: string; key: string; races: number; team: string } | null;
  /** One bauble per race on the tree, in order: a win, a podium, a top ten, or just a race. */
  marks: Mark[];
  server: Server | null; lapsRank: number | null;
  trait: Trait;
};

// Seasons 3 and 4 are filed by Grand Prix, Season 5 by circuit. One name per circuit, or a track counts twice.
const CIRCUIT: Record<number, Record<string, string>> = {
  3: { Australian: 'Albert Park', British: 'Donington', Dutch: 'Zandvoort', Hungarian: 'the Hungaroring', Austrian: 'the Red Bull Ring', Bahrain: 'Bahrain', Italian: 'Imola' },
  4: { Australian: 'Albert Park', 'United States': 'Miami', Turkish: 'Istanbul', Canadian: 'Montreal', British: 'Donington', French: 'Le Mans', Japanese: 'Suzuka', Dutch: 'Zandvoort', Spanish: 'Valencia', German: 'the Nürburgring' },
};
/** Where a race was: "Round 6 Silverstone" and Season 4's "Round 7 British GP S1" become Silverstone and Donington. */
export const place = (r: Pick<TeamRace, 'label' | 'season'>) => {
  const name = r.label.replace(/^Round \d+ /, '').replace(/ (R\d|S\d|Final)$/, '').trim();
  return CIRCUIT[r.season]?.[name.replace(/ GP$/, '')] ?? name;
};
const inOrder = (log: TeamRace[]) => log.map((r, i) => ({ r, i })).sort((a, b) => a.r.season - b.r.season || (a.r.season === 5 ? (a.r.round ?? 0) - (b.r.round ?? 0) || a.r.league.localeCompare(b.r.league) : 0) || a.i - b.i).map((x) => x.r);
const better = (a: Pos, b: Pos) => (a === 'DNF' ? false : b === 'DNF' ? true : a < b);

/** Every driver's rating after each race of the year, from the same replay as the ELO page. */
export function ratings(log: TeamRace[], from: number) {
  const races: EloRace[] = log.map((r) => ({ round: r.round, league: r.league, results: Object.fromEntries(Object.entries(r.drivers).map(([k, d]) => [k, d.pos])) }));
  const start = log.findIndex((r) => r.season >= from), out: Map<string, number>[] = [];
  const at = (n: number) => new Map([...replay(races.slice(0, n))].map(([k, v]) => [k, v.rating]));
  const before = at(Math.max(0, start));
  for (let i = Math.max(0, start); i < races.length; i++) out.push(at(i + 1));
  return { before, after: out };
}

const servers = new Map(Object.entries((extra as { drivers: Record<string, Server> }).drivers).map(([k, v]) => [canon(k), v]));

/** Percent of drivers this value beats (0 to 1). */
const pct = (v: number, all: number[]) => (all.length ? all.filter((x) => x < v).length / all.length : 0);

export function wrap(full: TeamRace[], opts: { points?: (key: string) => number; champions?: Map<number, string>; server?: Map<string, Server> } = {}): Wrap[] {
  const log = inOrder(full), year = log.filter((r) => SEASONS.includes(r.season)), from = SEASONS[0], server = opts.server ?? servers;
  const { before, after } = ratings(log, from), names = new Map<string, string>();
  year.forEach((r) => Object.entries(r.drivers).forEach(([k, d]) => names.set(k, d.name))); // the latest spelling wins
  const old = new Set(log.filter((r) => r.season < from).flatMap((r) => Object.keys(r.drivers)));
  const rated = (i: number, k: string) => (i > 0 ? after[i - 1] : before).get(k) ?? 1500;
  // The Sheet decides. The race servers only add what it doesn't hold (laps, grid slots, gaps), and a charge or a close finish
  // is dropped unless the Sheet has the same drivers finishing the same race, in the same place.
  const agreed = (x: Server | null, key: string): Server | null => {
    if (!x) return null;
    const { charge, close, ...rest } = x, at = (e: { season: number; track: string }) => year.filter((r) => r.season === e.season && place(r) === e.track).map((r) => r.drivers);
    const place1 = (p?: Pos) => (typeof p === 'number' ? p : null);
    return { ...rest,
      ...(charge && at(charge).some((d) => d[key]?.pos === charge.to) ? { charge } : {}),
      ...(close && at(close).some((d) => { const a = place1(d[key]?.pos), b = place1(d[canon(close.with)]?.pos); return a !== null && b !== null && Math.abs(a - b) <= 3; }) ? { close } : {}) };
  };
  const raw = [...names].map(([key, name]) => {
    const mine = year.map((r, i) => ({ r, i, me: r.drivers[key] })).filter((x) => x.me);
    const pos = mine.map((x) => x.me.pos), nums = pos.filter((p): p is number => typeof p === 'number');
    const leagues = [...new Set(mine.map((x) => `${x.r.season}${x.r.league}`))];
    const teams = [...new Set(mine.map((x) => canonTeam(x.me.team)).filter(Boolean))];
    // The best day: highest finish, then the biggest field, then the most recent.
    let best: Wrap['best'] = null;
    const top = nums.length ? Math.min(...nums) : null;
    if (top !== null) {
      const days = mine.filter((x) => x.me.pos === top).map((x) => ({ x, field: Object.keys(x.r.drivers).length })).sort((a, b) => b.field - a.field || b.x.i - a.x.i);
      const { x, field } = days[0], behind = Object.entries(x.r.drivers).filter(([k, d]) => k !== key && typeof d.pos === 'number' && top < d.pos); // finishers only: a retirement isn't a scalp
      const scalp = behind.map(([k, d]) => ({ name: d.name, r: rated(x.i, k) })).sort((a, b) => b.r - a.r)[0];
      best = { pos: top, count: days.length, where: place(x.r), season: x.r.season, beat: behind.length, field, scalp: scalp?.name ?? null };
    }
    // The rating line: where they started the year (or their first race), then after every race they did.
    const line = [rated(mine[0].i, key), ...mine.map((x) => after[x.i].get(key)!)];
    const hi = line.slice(1).reduce((m, v, i) => (v > line[m + 1] ? i : m), 0);
    const elo = { peak: Math.round(line[hi + 1]), where: `${place(mine[hi].r)}, Season ${mine[hi].r.season}`, gain: Math.round(line[line.length - 1] - line[0]), line: line.map((v) => Math.round(v * 10) / 10) };
    // Who they kept finishing next to, and who they shared a garage with.
    const others = new Map<string, { met: number; close: number; ahead: number; same: number; team: string }>();
    for (const { r, me } of mine) for (const [k, d] of Object.entries(r.drivers)) {
      if (k === key) continue;
      const o = others.get(k) ?? { met: 0, close: 0, ahead: 0, same: 0, team: '' };
      o.met++;
      if (better(me.pos, d.pos)) o.ahead++;
      if (typeof me.pos === 'number' && typeof d.pos === 'number' && Math.abs(me.pos - d.pos) <= 2) o.close++;
      if (me.team && canonTeam(me.team) === canonTeam(d.team)) { o.same++; o.team = canonTeam(me.team); }
      others.set(k, o);
    }
    const r1 = [...others].filter(([, o]) => o.close >= 2 && o.same * 2 < o.met).sort((a, b) => b[1].close - a[1].close || a[1].met - b[1].met || a[0].localeCompare(b[0]))[0];
    const m1 = [...others].filter(([, o]) => o.same >= 1).sort((a, b) => b[1].same - a[1].same || a[0].localeCompare(b[0]))[0];
    const giants = mine.reduce((n, { r, i, me }) => n + Object.entries(r.drivers).filter(([k, d]) => k !== key && typeof d.pos === 'number' && better(me.pos, d.pos) && rated(i, k) - rated(i, key) >= 100).length, 0);
    const of = year.filter((r) => leagues.includes(`${r.season}${r.league}`)).length;
    return {
      key, name, races: mine.length, of, seasons: [...new Set(mine.map((x) => x.r.season))], teams, tracks: [...new Set(mine.map((x) => place(x.r)))], everyRound: mine.length === of,
      marks: pos.map((p) => (p === 1 ? 'win' : p !== 'DNF' && p <= 3 ? 'podium' : p !== 'DNF' && p <= 10 ? 'top10' : 'race')),
      best, wins: nums.filter((p) => p === 1).length, podiums: nums.filter((p) => p <= 3).length, top10: nums.filter((p) => p <= 10).length,
      points: Math.round((opts.points?.(key) ?? 0) * 10) / 10, titles: [...(opts.champions ?? [])].filter(([, k]) => k === key).map(([s]) => s).sort((a, b) => a - b),
      elo, rival: r1 ? { key: r1[0], name: names.get(r1[0])!, close: r1[1].close, met: r1[1].met, ahead: r1[1].ahead } : null,
      mate: m1 ? { key: m1[0], name: names.get(m1[0])!, races: m1[1].same, team: m1[1].team } : null,
      server: agreed(server.get(key) ?? null, key), giants, debut: !old.has(key),
    };
  });
  const laps = raw.map((w) => w.server?.laps ?? 0);
  const all = <T,>(f: (w: (typeof raw)[number]) => T) => raw.map(f);
  const rate = (w: (typeof raw)[number]) => (w.races >= 6 ? w.top10 / w.races : 0);
  const climb = (w: (typeof raw)[number]) => (w.server?.charge ? w.server.charge.from - w.server.charge.to : 0);
  return raw.map(({ giants, debut, ...w }) => {
    // Each trait is scored against everyone else, so people get the one they stand out most for.
    const me = { ...w, giants, debut } as (typeof raw)[number], T: [number, Trait][] = [];
    const add = (ok: boolean, score: number, name: string, line: string) => { if (ok) T.push([score, { name, line }]); };
    add(w.titles.length > 0, 9, 'The Champion', w.titles.length > 1 ? `Champion in Season ${w.titles.join(' and Season ')}. Enough said.` : `Season ${w.titles[0]} champion. Enough said.`);
    add(w.races <= 3 && !debut, 5, 'The Old Guard', 'Here before 2026 began, and back for more.');
    add(w.races <= 3 && debut, 5, 'The Fresh Face', `${w.races === 1 ? 'One race' : `${w.races} races`} in and already ${w.wins ? 'a winner' : 'part of the story'}.`);
    add(w.wins >= 2, 1 + pct(w.wins, all((x) => x.wins)), 'The Winner', `${w.wins === 2 ? 'Twice' : `${w.wins} times`} this year, nobody finished ahead of you.`);
    add(w.wins === 1, 1.3, 'The Race Winner', 'You won a race this year. That one stays yours.');
    add(w.teams.length >= 3, 1.6 + w.teams.length / 10, 'The Super Sub', `${w.teams.length} teams called, and you answered every time.`);
    add(climb(me) >= 8, 0.55 + pct(climb(me), all(climb)), 'The Charger', `From ${ordinal(w.server?.charge?.from ?? 0)} on the grid to ${ordinal(w.server?.charge?.to ?? 0)} at the flag. ${(w.server?.charge?.from ?? 0) >= 15 ? "Starting at the back doesn't scare you." : 'Your grid slot is only a suggestion.'}`);
    add(rate(me) >= 0.7, 0.6 + pct(rate(me), all(rate)), 'The Metronome', `In the top 10 for ${w.top10 === w.races ? `all ${w.races}` : `${w.top10} of your ${w.races}`} races. Set your watch by it.`);
    add(laps.filter((l) => l > (w.server?.laps ?? 0)).length < 6, 1.75, 'The Lap Machine', `${(w.server?.laps ?? 0).toLocaleString('en-GB')} laps. Hardly anyone put in more hours.`);
    add(w.elo.gain >= 25, 0.6 + pct(w.elo.gain, all((x) => x.elo.gain)), 'The Rocket', `Up ${w.elo.gain} ELO points this year. Quite the climb.`);
    add(giants >= 5, 0.5 + pct(giants / w.races, all((x) => x.giants / x.races)), 'The Giant Killer', `You finished ahead of much higher-rated drivers ${giants} times.`);
    add((w.server?.close?.ms ?? 9999) <= 250, 0.6 + pct(-(w.server?.close?.ms ?? 9999), all((x) => -(x.server?.close?.ms ?? 9999))), 'The Photo Finish', `${((w.server?.close?.ms ?? 0) / 1000).toFixed(3)} seconds. You like it close.`);
    add(w.everyRound && w.races >= 6, 1.5, 'The Ever-Present', `All ${w.of} races, no excuses. The league runs on people like you.`);
    add(true, 0, 'The Racer', 'You turned up, lined up and went for it. That\'s what this league is.');
    const trait = T.sort((a, b) => b[0] - a[0])[0][1];
    const n = w.server?.laps ?? 0;
    return { ...w, lapsRank: n ? laps.filter((l) => l > n).length + 1 : null, trait };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

export type Story = Wrap & { id: string; color: string; textOn: 'ink' | 'white'; helmet: Helmet; number: string; team: string; page: string | null; pages: Record<string, string>; looks: { rival?: Look; mate?: Look; close?: Look } };
/** Enough to draw somebody else on your slides. */
export type Look = { name: string; color: string; textOn: 'ink' | 'white'; number: string; helmet: string };
/** On the grid but yet to race: they get a page too. */
export type Waiting = Pick<Story, 'id' | 'name' | 'color' | 'textOn' | 'helmet' | 'number' | 'team'>;
let cached: Promise<{ drivers: Story[]; waiting: Waiting[]; league: { races: number; drivers: number; teams: number; laps: number; hours: number } } | null> | undefined;
export const getWrapped = () => (cached ??= build());

async function build() {
  const [raw, archive, l1, l2, profiles, sheet] = await Promise.all([getTeamRaceLog(), getArchive(), getLeague1(), getLeague2(), getProfiles(), getEloTable()]);
  if (!raw || !archive) return null;
  let log = raw;
  if (l1) log = settle(log, 'L1', l1.drivers, l1.teams);
  if (l2) log = settle(log, 'L2', l2.drivers, l2.teams);
  const points = (k: string) => archive.drivers.filter((d) => SEASONS.includes(d.season) && canon(d.name) === k).reduce((n, d) => n + d.pts, 0)
    + [l1, l2].flatMap((l) => l?.drivers ?? []).filter((d) => canon(d.name) === k).reduce((n, d) => n + d.pts, 0);
  const champions = new Map(archive.drivers.filter((d) => d.pos === 1 && SEASONS.includes(d.season)).map((d) => [d.season, canon(d.name)]));
  const list = wrap(log, { points, champions });
  // The replay has to end on the sheet's own ratings, or the ELO slide is left out (see eloMove.ts).
  const now = ratings(inOrder(log), SEASONS[0]).after.at(-1), off = (sheet ?? []).filter((d) => Math.abs((now?.get(canon(d.name)) ?? Infinity) - d.rawRating) > 0.15);
  if (!sheet || off.length) console.warn(`[wrapped] ELO left out: the replay does not match the sheet for ${off.length} driver(s), e.g. ${off.slice(0, 3).map((d) => d.name).join(', ')}`);
  const by = new Map((profiles?.drivers ?? []).map((d) => [canon(d.name), d]));
  const drivers: Story[] = list.map((w) => {
    const p = by.get(w.key), team = p?.team || w.teams[w.teams.length - 1] || '', color = p?.team ? p.color : teamColor(team), name = p?.name ?? w.name;
    return {
      ...w, name, elo: sheet && !off.length ? w.elo : null, id: p?.id ?? slug(name), team, color, textOn: textOn(color), number: p?.number ?? '', page: p ? `/drivers/${p.id}` : null, pages: {}, looks: {},
      helmet: helmetOf({ name, team, league: p?.league ?? 'L1', number: p?.number ?? '' }),
    };
  });
  const idOf = Object.fromEntries(drivers.map((d) => [d.key, d.id])), nameOf = new Map(drivers.map((d) => [d.key, d.name]));
  const fix = (n: string) => nameOf.get(canon(n)) ?? n;
  const looks = new Map<string, Look>(drivers.map((d) => [d.key, { name: d.name, color: d.color, textOn: d.textOn, number: d.number, helmet: d.helmet.small }]));
  for (const d of drivers) {
    d.pages = idOf;
    d.looks = { rival: d.rival ? looks.get(d.rival.key) : undefined, mate: d.mate ? looks.get(d.mate.key) : undefined, close: d.server?.close ? looks.get(canon(d.server.close.with)) : undefined };
    if (d.rival) d.rival.name = fix(d.rival.name);
    if (d.mate) d.mate.name = fix(d.mate.name);
    if (d.best?.scalp) d.best.scalp = fix(d.best.scalp);
  }
  const S = Object.values((extra as { drivers: Record<string, Server> }).drivers), yr = log.filter((r) => SEASONS.includes(r.season));
  const raced = new Set(drivers.map((d) => d.key));
  const waiting: Waiting[] = (profiles?.drivers ?? []).filter((d) => !raced.has(canon(d.name))).map((d) => ({ id: d.id, name: d.name, color: d.color, textOn: textOn(d.color), helmet: helmetOf(d), number: d.number, team: d.team }));
  return { drivers, waiting, league: { races: yr.length, drivers: drivers.length, teams: new Set(yr.flatMap((r) => Object.values(r.drivers).map((d) => norm(canonTeam(d.team)))).filter(Boolean)).size, laps: S.reduce((n, d) => n + d.laps, 0), hours: Math.round(S.reduce((n, d) => n + d.mins, 0) / 60) } };
}
