// Who can still win the title, and what it takes. Pure: standings and the races still to come in, facts out.
// Order: points, then race wins that season in that league (sprints count). Level on both is left as level: the league has no rule for it.
//
// Every answer is exact on points and wins. It rests on two things: any driver can take any place that is still open, and nobody has to score
// (a car can retire or stay at home). So the worst a rival can do is nothing, and the best is the highest open place in every race.
// Bans and who turns up aren't known here.

export type Race = { id: string; round: number; track: string; /** "Sprint 1", or empty for a feature race. */ label: string; /** Points for 1st, 2nd... */ points: number[];
  /** Its format isn't on the sheet yet: it counts towards what is left at the most it could be worth, but can't be picked. */ soon?: boolean };
export type Entrant = { key: string; name: string; pts: number; wins: number };
export type Side = 'drivers' | 'teams';
/** seats: for each race, who can be picked and the team they drive for ('' for none). cars: how many a team may enter. */
export type Season = { races: Race[]; drivers: Entrant[]; teams: Entrant[]; seats: Record<string, Record<string, string>>; cars: number };
/** For each race id, who finishes where. A gap is a place still open. */
export type Picks = Record<string, (string | null)[]>;

export type Val = [points: number, wins: number];
export const cmp = (a: Val, b: Val) => Math.round((a[0] - b[0]) * 100) || a[1] - b[1];
const sum = (v: Val[]): Val => v.reduce<Val>((t, x) => [t[0] + x[0], t[1] + x[1]], [0, 0]);
const add = (...v: Val[]) => sum(v);
export const tidy = (n: number) => Math.round(n * 100) / 100;

/**
 * champion: nobody can catch them. safe: they can be matched on points and wins, not passed. in: can still win.
 * level: can only draw level on points and wins. out: can't win.
 */
export type Status = 'champion' | 'safe' | 'in' | 'level' | 'out';
export type Line = Entrant & { /** With the picks added. */ now: Val; max: Val; status: Status; pos: number; tied: boolean; /** Places gained over the real standings. */ up: number; picked: number };

/** What each race still has to give, given the picks. */
function open(s: Season, side: Side, picks: Picks) {
  return s.races.map((race) => {
    const free: Val[] = [], got = new Map<string, Val>(), used = new Map<string, number>(), mine = picks[race.id] ?? [];
    race.points.forEach((p, i) => {
      const v: Val = [p, i ? 0 : race.soon ? 2 : 1], who = mine[i], key = who && (side === 'drivers' ? who : s.seats[race.id]?.[who]);
      if (!who) free.push(v);
      else if (key) { got.set(key, add(got.get(key) ?? [0, 0], v)); used.set(key, (used.get(key) ?? 0) + 1); }
    });
    free.sort((a, b) => cmp(b, a));
    const cars = side === 'drivers' ? 1 : s.cars, left = (k: string) => Math.max(0, cars - (used.get(k) ?? 0));
    /** The most `k` can still take here, after `skip` better places have gone to somebody else. */
    const best = (k: string, skip = 0) => sum(free.slice(skip, skip + left(k)));
    return { race, got, left, best, free, untouched: !mine.some(Boolean) };
  });
}

const rank = <T extends { v: Val }>(rows: T[], v: Val) => 1 + rows.filter((r) => cmp(r.v, v) > 0).length;

/** The table with the picks in, best first, and where each one stands in the title fight. */
export function table(s: Season, side: Side, picks: Picks = {}): Line[] {
  const races = open(s, side, picks), all = s[side].map((e, i) => {
    const before: Val = [e.pts, e.wins], now = add(before, ...races.map((r) => r.got.get(e.key) ?? [0, 0] as Val));
    return { e, i, before, now, max: add(now, ...races.map((r) => r.best(e.key))) };
  });
  const was = all.map((x) => ({ v: x.before })), is = all.map((x) => ({ v: x.now }));
  return all.map((x): Line & { i: number } => {
    const rivals = all.filter((r) => r !== x), every = (f: (r: typeof x) => boolean) => rivals.every(f), pos = rank(is, x.now);
    const status: Status = every((r) => cmp(x.now, r.max) > 0) ? 'champion' : every((r) => cmp(x.now, r.max) >= 0) ? 'safe'
      : every((r) => cmp(x.max, r.now) > 0) ? 'in' : every((r) => cmp(x.max, r.now) >= 0) ? 'level' : 'out';
    return { ...x.e, i: x.i, now: x.now, max: x.max, status, pos, tied: rivals.some((r) => cmp(r.now, x.now) === 0), up: rank(was, x.before) - pos, picked: tidy(x.now[0] - x.before[0]) };
  }).sort((a, b) => cmp(b.now, a.now) || a.i - b.i);
}

/** Points one driver or team could still score. */
export const pointsLeft = (s: Season, side: Side, picks: Picks = {}) => tidy(add(...open(s, side, picks).map((r) => r.best(''))) [0]);

export type Needs = {
  me: Line; /** Races they can still score in. */ left: number;
  /** The one who rules them out, or the one they can only match. */
  behind?: Line;
  /** Finishing here or better in every race left wins it, whatever the others do. For teams only 1, meaning first and second. */
  place?: number;
  /** True when the best place in a race left has already been picked for somebody else. */
  taken: boolean;
  /** More points than this from the races left wins it, whatever the others do. */
  over?: number;
  /** Needs help: even with every best place, these must stay within `points` (or below it, when `under`). Tightest first. */
  help: { name: string; points: number; under: boolean }[];
  /** The first round after which they could be champion, and the lead that takes: more than this many points. Only before the last round, with no picks in. */
  earliest?: { round: number; track: string; next: boolean; lead: number; gap: number };
};

export function needs(s: Season, side: Side, picks: Picks, key: string): Needs | null {
  const lines = table(s, side, picks), me = lines.find((l) => l.key === key);
  if (!me) return null;
  const races = open(s, side, picks), rivals = lines.filter((l) => l !== me), left = races.filter((r) => r.left(key) && r.free.length), soon = s.races.some((r) => r.soon);
  const out: Needs = { me, left: left.length, taken: left.some((r) => r.free[0][1] === 0), help: [] };
  if (me.status === 'out' || me.status === 'level' || me.status === 'safe') out.behind = me.status === 'safe' ? rivals.find((r) => cmp(r.max, me.now) === 0) : rivals[0];
  if (me.status !== 'in') return out;

  // They take the best place(s) in every race left, and a rival takes the next best.
  const chased = (r: Line) => add(r.now, ...races.map((x) => x.best(r.key, x.left(key))));
  const inTheWay = rivals.filter((r) => cmp(me.max, chased(r)) <= 0);
  if (!inTheWay.length) out.place = 1;
  out.help = inTheWay.map((r) => ({ name: r.name, points: tidy(me.max[0] - r.now[0]), under: me.max[1] <= chased(r)[1] })).sort((a, b) => a.points - b.points || Number(b.under) - Number(a.under));

  // The lowest place that is still enough. Any mix of better places must be enough too, so each race counts at its worst for them.
  if (out.place && side === 'drivers' && !soon && races.every((r) => r.untouched)) {
    const worst = (points: number[], p: number) => points.slice(0, p).map((own, i): Val => [Math.max(0, ...points.filter((_, k) => k !== i)) - own, i ? 1 : -1]).reduce((a, b) => (cmp(b, a) > 0 ? b : a));
    for (let p = 2; p <= Math.min(...s.races.map((r) => r.points.length)); p++) {
      const swing = add(...s.races.map((r) => worst(r.points, p)));
      if (rivals.every((r) => cmp(me.now, add(r.now, swing)) > 0)) out.place = p; else break;
    }
  }
  const over = tidy(Math.max(...rivals.map((r) => r.max[0])) - me.now[0]);
  if (over < tidy(me.max[0] - me.now[0])) out.over = over;

  if (!soon && races.every((r) => r.untouched)) {
    const rounds = [...new Set(s.races.map((r) => r.round))];
    for (const round of rounds.slice(0, -1)) {
      const upTo = add(me.now, ...races.filter((r) => r.race.round <= round).map((r) => r.best(key))), after = races.filter((r) => r.race.round > round);
      if (rivals.every((r) => cmp(upTo, add(r.now, ...after.map((x) => x.best(r.key)))) > 0)) {
        out.earliest = { round, track: s.races.find((r) => r.round === round)!.track, next: round === rounds[0], lead: tidy(add(...after.map((x) => x.best('')))[0]), gap: tidy(me.now[0] - Math.max(...rivals.map((r) => r.now[0]))) };
        break;
      }
    }
  }
  return out;
}

// ---------- Picking ----------
export const placeOf = (picks: Picks, race: string, driver: string) => (picks[race] ?? []).indexOf(driver);
export const firstGap = (race: Race, picks: Picks, from = 0) => {
  const gaps = race.points.map((_, i) => i).filter((i) => !picks[race.id]?.[i]);
  return gaps.find((i) => i >= from) ?? gaps[0] ?? -1;
};
/** Why a driver can't go in a race: not racing in it, already in it, or their team has all its cars in. */
export function blocked(s: Season, picks: Picks, race: string, driver: string): 'absent' | 'placed' | 'team' | null {
  const seats = s.seats[race] ?? {}, team = seats[driver], mine = picks[race] ?? [];
  if (!Object.hasOwn(seats, driver)) return 'absent';
  if (mine.includes(driver)) return 'placed';
  return team && mine.filter((d) => d && seats[d] === team).length >= s.cars ? 'team' : null;
}
/** The picks with one place set (or emptied, with null). Unchanged if it isn't allowed. */
export function put(s: Season, picks: Picks, race: string, at: number, driver: string | null): Picks {
  const r = s.races.find((x) => x.id === race);
  if (!r || r.soon || !(at >= 0 && at < r.points.length)) return picks;
  const mine = r.points.map((_, i) => (i === at ? null : picks[race]?.[i] ?? null)), rest = { ...picks, [race]: mine };
  if (driver) { if (blocked(s, rest, race, driver)) return picks; mine[at] = driver; }
  if (!mine.some(Boolean)) delete rest[race];
  return rest;
}
/** Fills the places still open in a race with these drivers, in this order. */
export function fill(s: Season, picks: Picks, race: string, order: string[]): Picks {
  const r = s.races.find((x) => x.id === race);
  for (const d of r ? order : []) { const at = firstGap(r!, picks); if (at < 0) break; picks = put(s, picks, race, at, d); }
  return picks;
}
