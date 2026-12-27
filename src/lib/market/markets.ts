// The questions, their prices and their answers. Pure functions, shared by the bot and tests.
//
// Every pick is a "leg" with an id that says exactly what it means, so that a bet can be settled years later from the results alone:
//   L1.0:win:<driver>          wins League 1's first race of the round (a sprint round has L1.0 and L1.1)
//   L1.0:pod:<driver>          finishes in the first three          L1.0:out:<driver>        does not
//   L1.0:h2h:<a>:<b>           a finishes ahead of b
//   L1.0:new:y  :new:n         the winner has not won in this league this season
//   L1.0:ret:y:3  :ret:n:3     three or more retire
//   L1.0:dbl:y:<a>:<b>         both cars of a team finish in the first ten
//   L1.T:drv:<driver>  L1.T:team:<team>   wins the season
import { aheadChance, podiumChances, random, simulate, winChances, type Outs, type Runs, type Weights } from './pricing';
import { playSeason, shares, type Racer, type Scale, type SeasonRuns } from './titles';
import { teamKey } from './names';
export { teamKey };
import type { League } from './data';

export const RUNS = 20_000;
export type Settings = { minPrice: number; maxPrice: number; maxPicks: number };
export type Entrant = { key: string; name: string; team: string; score: number; /** In a declared lineup. The rest are there only so that prices allow for them. */ sure: boolean };
export type Option = { id: string; label: string; short: string; /** Chance, before the limits. */ q: number; driver?: string; team?: string };
export type Kind = 'win' | 'pod' | 'h2h' | 'yn' | 'title';
export type Market = { id: string; kind: Kind; title: string; options: Option[]; /** The two have called each other out (the Motorhome). */ called?: true };
/** What a race was drawn from, needed to price picks together. */
export type Sims = { n: number; races: Record<string, Runs>; seasons: Partial<Record<League, SeasonRuns>>; /** This season's winners before the round, by race. */ before: Record<string, string[]> };

export const clamp = (q: number, s: Settings) => Math.min(s.maxPrice, Math.max(s.minPrice, q));
/** What a chance pays, in hundredths: 24% pays x4.17. */
export const oddsOf = (q: number, s: Settings) => Math.round(100 / clamp(q, s));
export const returns = (stake: number, odds: number) => Math.round((stake * odds) / 100);

export type Leg = { race: string; league: League; kind: string; who: string[]; yes: boolean; n: number };
export function parseLeg(id: string): Leg | null {
  const m = /^((L[12])\.(\d|T)):(win|pod|out|h2h|new|ret|dbl|drv|team):([a-z0-9:-]+)$/.exec(id);
  if (!m) return null;
  const rest = m[5].split(':'), side = ['new', 'ret', 'dbl'].includes(m[4]) ? rest.shift() : 'y';
  return { race: m[1], league: m[2] as League, kind: m[4], who: m[4] === 'ret' ? [] : rest, yes: side === 'y', n: m[4] === 'ret' ? Number(rest[0]) : 0 };
}

// ---------- Answers ----------
/** How a race ended: everyone who started, and who had already won this season. `off`: it never happened. */
export type RaceFact = { place: Record<string, number | 'DNF'>; before: string[] } | { off: true };
/** Null: level on points and wins, and not decided yet. */
export type TitleFact = { driver: string | null; team: string | null } | { off: true };
export type Facts = { races: Record<string, RaceFact>; titles: Partial<Record<League, TitleFact>> };
export type Outcome = 'won' | 'lost' | 'void';

/** Did this pick come in? Null: not known yet. Void: a driver in it didn't start, the race was called off, or both drivers in a head to head retired. */
export function outcome(id: string, f: Facts): Outcome | null {
  const l = parseLeg(id);
  if (!l) return 'void';
  const is = (x: boolean): Outcome => (x ? 'won' : 'lost');
  if (l.kind === 'drv' || l.kind === 'team') { const t = f.titles[l.league]; if (!t) return null; if ('off' in t) return 'void'; const w = l.kind === 'drv' ? t.driver : t.team; return w === null ? null : is(w === l.who[0]); }
  const r = f.races[l.race];
  if (!r) return null;
  if ('off' in r) return 'void';
  const p = l.who.map((d) => r.place[d]);
  if (p.some((x) => x === undefined)) return 'void';
  const place = p.map((x) => (x === 'DNF' ? Infinity : x!));
  switch (l.kind) {
    case 'win': return is(place[0] === 1);
    case 'pod': return is(place[0] <= 3);
    case 'out': return is(place[0] > 3);
    case 'h2h': return place[0] === place[1] ? 'void' : is(place[0] < place[1]);
    case 'new': { const w = Object.keys(r.place).find((d) => r.place[d] === 1); return w ? is(r.before.includes(w) !== l.yes) : 'void'; }
    case 'ret': return is((Object.values(r.place).filter((x) => x === 'DNF').length >= l.n) === l.yes);
    case 'dbl': return is(place.every((x) => x <= 10) === l.yes);
  }
  return 'void';
}

/** The same question asked of every simulated run: 1 won, 0 lost, 2 void. Null if a driver in it is no longer in the field. */
export function drawn(id: string, s: Sims): Uint8Array | null {
  const l = parseLeg(id), out = new Uint8Array(s.n);
  if (!l) return null;
  if (l.kind === 'drv' || l.kind === 'team') {
    const t = s.seasons[l.league]; if (!t) return null;
    const at = l.kind === 'drv' ? t.drivers.indexOf(l.who[0]) : t.teams.findIndex((x) => teamKey(x) === l.who[0]), w = l.kind === 'drv' ? t.driver : t.team;
    if (at < 0) return null;
    for (let i = 0; i < s.n; i++) out[i] = w[i] === at ? 1 : 0;
    return out;
  }
  const r = s.races[l.race]; if (!r) return null;
  const m = r.drivers.length, at = l.who.map((d) => r.drivers.indexOf(d)), [a, b] = at;
  if (at.some((x) => x < 0)) return null;
  const won = l.kind === 'new' ? r.drivers.map((d) => (s.before[l.race] ?? []).includes(d)) : [];
  for (let i = 0, o = 0; i < s.n; i++, o += m) {
    switch (l.kind) {
      case 'win': out[i] = r.place[o + a] === 1 ? 1 : 0; break;
      case 'pod': out[i] = r.place[o + a] <= 3 ? 1 : 0; break;
      case 'out': out[i] = r.place[o + a] > 3 ? 1 : 0; break;
      case 'h2h': { const last = m - r.outs[i], x = r.place[o + a], y = r.place[o + b]; out[i] = x > last && y > last ? 2 : x < y ? 1 : 0; break; }
      case 'new': { let k = 0; while (r.place[o + k] !== 1) k++; out[i] = won[k] !== l.yes ? 1 : 0; break; }
      case 'ret': out[i] = (r.outs[i] >= l.n) === l.yes ? 1 : 0; break;
      case 'dbl': { const last = Math.min(10, m - r.outs[i]); out[i] = (r.place[o + a] <= last && r.place[o + b] <= last) === l.yes ? 1 : 0; break; }
    }
  }
  return out;
}

// ---------- Making a league's board ----------
export type BoardInput = {
  league: League; /** 'feature' or 'sprint' for each race of the round. */ races: ('feature' | 'sprint')[];
  field: Entrant[]; weights: Weights; outs: Outs; /** Drivers in championship order, for "neighbours". */ table: string[];
  /** Winners so far this season in this league. */ winners: string[];
  title?: { racers: Racer[]; teams: Record<string, number>; teamWins: Record<string, number>; later: ('feature' | 'sprint')[]; scale: Scale; names: Record<string, string> };
  /** Drivers who have called each other out for this round: always on offer. */ called?: [string, string][];
  seed: number; settings: Settings; /** The board as it was, so that questions already asked stay. */ old?: Market[]; runs?: number;
};
const near = (q: number) => Math.abs(q - 0.5);
const word = (n: number) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'][n] ?? String(n);
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const MATES = 6, NEIGHBOURS = 3, CLOSE = 3;

export function makeBoard(x: BoardInput): { markets: Market[]; sims: Sims } {
  const { field, weights, settings: st } = x, n = x.runs ?? RUNS, sure = field.filter((d) => d.sure), out: Market[] = [], scores = field.map((d) => d.score);
  const sims: Sims = { n, races: {}, seasons: {}, before: {} };
  const name = new Map(field.map((d) => [d.key, d.name])), byKey = new Map(field.map((d, i) => [d.key, i])), old = (x.old ?? []).flatMap((m) => m.options.map((o) => o.id));
  const q = (id: string) => { const d = drawn(id, sims)!; let won = 0, all = 0; for (const v of d) if (v !== 2) { all++; won += v; } return all ? won / all : 0; };
  const two = (id: string, title: string, y: [string, string], no: [string, string], yes = q(y[0]), who: Partial<Option> = {}): Market =>
    ({ id, kind: 'yn', title, options: [{ id: y[0], label: y[1], short: 'Yes', q: yes, ...who }, { id: no[0], label: no[1], short: 'No', q: 1 - yes, ...who }] });

  x.races.forEach((_, r) => {
    const race = `${x.league}.${r}`, nth = x.races.length > 1 ? ` ${r + 1}` : '', inIt = nth ? ` in race${nth}` : '', wins = nth ? `wins race${nth}` : 'wins', kept = (kind: string) => old.map(parseLeg).filter((l) => l?.race === race && l.kind === kind) as Leg[];
    sims.races[race] = simulate(field.map((d) => d.key), scores, weights.front, x.outs, n, random(x.seed + r * 7919));
    sims.before[race] = x.winners;
    const win = winChances(scores, weights.front), pod = podiumChances(scores, weights.front), at = (d: Entrant) => byKey.get(d.key)!;
    const list = (kind: 'win' | 'pod', p: number[], says: string, tail = inIt): Option[] => sure.map((d) => ({ id: `${race}:${kind}:${d.key}`, label: `${d.name} ${says}${tail}`, short: d.name, q: p[at(d)], driver: d.name, team: d.team })).sort((a, b) => b.q - a.q || a.id.localeCompare(b.id));
    out.push({ id: `${race}:win`, kind: 'win', title: nth ? `Race${nth} winner` : 'Race winner', options: list('win', win, wins, '') });
    if (sure.length > 4) out.push({ id: `${race}:pod`, kind: 'pod', title: nth ? `Race${nth} podium` : 'On the podium', options: list('pod', pod, 'on the podium') });

    // Head to heads: the ones already up, then team-mates, neighbours in the championship and the closest pairs.
    const pairs = new Map<string, [Entrant, Entrant]>(), add = (a?: Entrant, b?: Entrant) => { if (!a || !b || a === b) return false; const k = [a.key, b.key].sort().join(':'); if (pairs.has(k)) return false; pairs.set(k, [a, b]); return true; };
    const find = (k: string) => sure.find((d) => d.key === k), gap = ([a, b]: [Entrant, Entrant]) => Math.abs(a.score - b.score);
    for (const [a, b] of x.called ?? []) add(find(a), find(b));
    const called = new Set(pairs.keys());
    kept('h2h').forEach((l) => add(find(l.who[0]), find(l.who[1])));
    const room = MATES + NEIGHBOURS + CLOSE - pairs.size + called.size, order = x.table.map(find).filter((d): d is Entrant => !!d), rank = [...sure].sort((a, b) => b.score - a.score);
    const mates = sure.flatMap((a, i) => sure.slice(i + 1).filter((b) => b.team === a.team).map((b) => [a, b] as [Entrant, Entrant])).sort((a, b) => gap(a) - gap(b));
    const next = order.slice(1).map((b, i) => [order[i], b] as [Entrant, Entrant]), close = rank.slice(1).map((b, i) => [rank[i], b] as [Entrant, Entrant]).sort((a, b) => gap(a) - gap(b));
    let left = room;
    for (const [from, most] of [[mates, MATES], [next, NEIGHBOURS], [close, CLOSE]] as const) { let c = 0; for (const [a, b] of from) if (c < most && left > 0 && add(a, b)) { c++; left--; } }
    for (const [a, b] of pairs.values()) {
      const [f, s] = aheadChance(a.score, b.score) >= 0.5 ? [a, b] : [b, a], ahead = q(`${race}:h2h:${f.key}:${s.key}`);
      const side = (p: Entrant, o: Entrant, v: number): Option => ({ id: `${race}:h2h:${p.key}:${o.key}`, label: `${p.name} beats ${o.name}${inIt}`, short: p.name, q: v, driver: p.name, team: p.team });
      out.push({ id: `${race}:h2h:${[a.key, b.key].sort().join(':')}`, kind: 'h2h', title: nth ? `Who finishes ahead in race${nth}?` : 'Who finishes ahead?', options: [side(f, s, ahead), side(s, f, 1 - ahead)], ...(called.has([a.key, b.key].sort().join(':')) ? { called: true as const } : {}) });
    }

    // Yes or no. Each question is the one closest to a coin toss, and stays the same once asked.
    const unsure = [...sure].sort((a, b) => near(pod[at(a)]) - near(pod[at(b)])), p = find(kept('out')[0]?.who[0] ?? '') ?? unsure[0];
    if (p && sure.length > 4) out.push(two(`${race}:yn:pod`, `${p.name} on the podium${inIt}?`, [`${race}:pod:${p.key}`, `${p.name} on the podium${inIt}`], [`${race}:out:${p.key}`, `${p.name} off the podium${inIt}`], pod[at(p)], { driver: p.name, team: p.team }));
    if (r === 0 && x.winners.length) out.push(two(`${race}:yn:new`, `A new winner this season${inIt}?`, [`${race}:new:y`, `A new winner this season${inIt}`], [`${race}:new:n`, `No new winner${inIt}`]));
    const outs = kept('ret')[0]?.n ?? [2, 3, 4, 5].sort((a, b) => near(q(`${race}:ret:y:${a}`)) - near(q(`${race}:ret:y:${b}`)))[0];
    out.push(two(`${race}:yn:ret`, `${cap(word(outs))} or more retirements${inIt}?`, [`${race}:ret:y:${outs}`, `${cap(word(outs))} or more retirements${inIt}`], [`${race}:ret:n:${outs}`, `Fewer than ${word(outs)} retirements${inIt}`]));
    if (field.length > 12) {
      const was = kept('dbl')[0], id = (a: string, b: string) => `${race}:dbl:y:${a}:${b}`;
      const [a, b] = (was && find(was.who[0]) && find(was.who[1]) ? [find(was.who[0])!, find(was.who[1])!] : [...mates].map((m) => ({ m, v: near(q(id(m[0].key, m[1].key))) })).sort((i, j) => i.v - j.v)[0]?.m) ?? [];
      if (a && b) out.push(two(`${race}:yn:dbl`, `Both ${a.team} cars in the top ten${inIt}?`, [id(a.key, b.key), `Both ${a.team} cars in the top ten${inIt}`], [`${race}:dbl:n:${a.key}:${b.key}`, `Not both ${a.team} cars in the top ten${inIt}`], undefined, { team: a.team }));
    }
  });

  if (x.title) {
    const t = x.title, s = (sims.seasons[x.league] = playSeason({ racers: t.racers, teams: t.teams, teamWins: t.teamWins, races: [...x.races, ...t.later], scale: t.scale, front: weights.front, outs: x.outs, n, seed: x.seed + 104729, first: x.races.map((_, r) => sims.races[`${x.league}.${r}`]) }));
    const which = x.league === 'L1' ? 'League 1' : 'League 2';
    // Anyone with at least one chance in 200, and anyone already up.
    const pick = (kind: 'drv' | 'team', sh: Map<string, number>, key: (k: string) => string, label: (k: string) => string, team: (k: string) => string | undefined): Option[] => [...sh].filter(([k, v]) => v >= 0.005 || old.includes(`${x.league}.T:${kind}:${key(k)}`)).sort((a, b) => b[1] - a[1]).slice(0, 20)
      .map(([k, v]) => ({ id: `${x.league}.T:${kind}:${key(k)}`, label: `${label(k)} ${kind === 'drv' ? 'champion' : 'champions'}, ${which}`, short: label(k), q: v, team: team(k), ...(kind === 'drv' ? { driver: label(k) } : {}) }));
    const drivers = pick('drv', shares(s.drivers, s.driver), (k) => k, (k) => t.names[k] ?? name.get(k) ?? k, (k) => t.racers.find((d) => d.key === k)?.team), teams = pick('team', shares(s.teams, s.team), teamKey, (k) => k, (k) => k);
    if (drivers.length > 1) out.push({ id: `${x.league}.T:drv`, kind: 'title', title: `${which} drivers' champion`, options: drivers });
    if (teams.length > 1) out.push({ id: `${x.league}.T:team`, kind: 'title', title: `${which} teams' champions`, options: teams });
  }
  return { markets: out, sims };
}

// ---------- Pricing picks together ----------
export type Priced = { ok: true; q: number; odds: number; /** What the bet pays if only these picks still count: a bit per pick, in the order given. */ sub: Record<number, number> } | { ok: false; error: string };
/**
 * One price for all the picks at once, counted from the same simulated races, so picks that go together aren't paid as if they didn't.
 * `options` are the picks as they stand on the board. A void pick is left out of the count, which matches how it is settled.
 */
export function price(options: Option[], s: Sims | null, st: Settings): Priced {
  const k = options.length, no = (error: string): Priced => ({ ok: false, error });
  if (!k) return no('Pick something first.');
  if (k > st.maxPicks) return no(`A parlay can have ${word(st.maxPicks)} picks at most.`);
  if (new Set(options.map((o) => o.id)).size < k) return no('The same pick is in there twice.');
  if (k === 1) { const odds = oddsOf(options[0].q, st); return { ok: true, q: clamp(options[0].q, st), odds, sub: { 1: odds } }; }
  if (!s) return no('Parlays are not ready yet. Try again in a few minutes.');
  const runs = options.map((o) => drawn(o.id, s));
  if (runs.some((r) => !r)) return no('One of these picks is no longer open.');
  const full = (1 << k) - 1, count = new Map<number, number>();
  for (let i = 0; i < s.n; i++) { let won = 0, off = 0; for (let j = 0; j < k; j++) { const v = runs[j]![i]; if (v === 1) won |= 1 << j; else if (v === 2) off |= 1 << j; } const c = won | (off << k); count.set(c, (count.get(c) ?? 0) + 1); }
  const tally = (mask: number) => { let hit = 0, all = 0; for (const [c, m] of count) { if ((c >> k) & mask) continue; all += m; if ((c & mask) === mask) hit += m; } return { hit, all }; };
  const each = options.map((o, j) => { const t = tally(1 << j); return t.hit ? o.q / (t.hit / t.all) : 1; }); // the board's own price for each pick, against the count
  const together = tally(full).hit;
  if (!together) return no("Those picks can't all come in.");
  for (let j = 0; j < k; j++) if (tally(full & ~(1 << j)).hit === together) return no(`"${options[j].label}" adds nothing: the other picks already need it.`);
  const chance = (mask: number) => { const t = tally(mask); let q = t.all ? t.hit / t.all : 0, most = 1; for (let j = 0; j < k; j++) if (mask & (1 << j)) { q *= each[j]; most = Math.min(most, options[j].q); } return Math.min(q, most); };
  const q = chance(full);
  if (q < st.minPrice) return no(`That parlay is too long a shot: the most the market pays is x${Math.round(1 / st.minPrice)}. Take a pick out.`);
  const sub: Record<number, number> = {};
  for (let mask = 1; mask <= full; mask++) sub[mask] = oddsOf(chance(mask), st);
  return { ok: true, q: clamp(q, st), odds: sub[full], sub };
}

// ---------- Settling one bet ----------
export type Result = { status: 'open' | 'won' | 'lost' | 'void'; pay: number; outs: (Outcome | null)[] };
/** One lost pick loses the bet. Void picks drop out, and what is left pays what it was worth on its own when the bet was placed. */
export function settle(bet: { legs: string[]; stake: number; sub: Record<number, number> }, f: Facts): Result {
  const outs = bet.legs.map((l) => outcome(l, f));
  if (outs.includes('lost')) return { status: 'lost', pay: 0, outs };
  if (outs.includes(null)) return { status: 'open', pay: 0, outs };
  const mask = outs.reduce((m, o, j) => (o === 'won' ? m | (1 << j) : m), 0);
  return mask ? { status: 'won', pay: returns(bet.stake, bet.sub[mask]), outs } : { status: 'void', pay: bet.stake, outs };
}

// ---------- Drivers and their own races ----------
/** The driver placing the bet, and their team-mates. `racing`: which of them are in each race. */
export type Crew = { keys: string[]; teams: string[]; racing: (race: string) => string[] };
/** Why this driver may not have these picks, or null. Everything here pays out when they, or their team, do badly. */
export function against(legs: string[], c: Crew, mayBackRivals: boolean): string | null {
  if (!c.keys.length) return null;
  const mine = new Set(c.keys), front = new Map<string, Set<string>>(), teams = new Set(c.teams.map(teamKey));
  const NO = "Drivers can't bet against themselves or their team-mates.";
  for (const id of legs) {
    const l = parseLeg(id); if (!l) return NO;
    const racing = c.racing(l.race).length > 0;
    if (l.kind === 'h2h' && mine.has(l.who[1])) return NO;                         // backing the opponent, or a team-mate against you
    if (l.kind === 'out' && mine.has(l.who[0])) return NO;                         // off the podium
    if (l.kind === 'dbl' && !l.yes && l.who.some((d) => mine.has(d))) return NO;   // not both cars in the top ten
    if (l.kind === 'ret' && l.yes && racing) return "Drivers can't bet on retirements in their own race, or a team-mate's."; // they could simply park
    if (!racing && !(l.race.endsWith('T') && c.racing(`${l.league}.0`).length)) continue;
    const rival = ['win', 'pod', 'drv'].includes(l.kind) ? !mine.has(l.who[0]) : l.kind === 'team' ? !teams.has(l.who[0]) : false;
    if (rival && !mayBackRivals) return "Drivers can't back a rival in their own race.";
    if (rival && (l.kind === 'win' || l.kind === 'pod')) front.set(l.race, (front.get(l.race) ?? new Set()).add(l.who[0]));
  }
  // Three rivals filling the podium is the same as betting that you miss it.
  return [...front.values()].some((s) => s.size >= 3) ? NO : null;
}
