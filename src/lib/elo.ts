// A replay of the league's all-time ELO, written from the method described on the sheet's ELO tab:
// multiplayer Elo, expected score = average pairwise win probability against the rest of that race's field
// (logistic, 400-point scale), actual score = fraction of the field beaten, rating moves by K x (actual - expected),
// start 1500, K=40 for a driver's first 10 races and 20 after, DNS excluded, DNFs tie behind every classified driver,
// and any rating LOSS in a League 2 race scaled to 75%.
//
// It exists to answer "where was everyone before the latest round?", which the sheet does not record. The result is
// only used after it has reproduced the sheet's own ratings (see src/lib/eloMove.ts), so a change of method or a
// stale tab hides the arrows instead of showing wrong ones.

/** Same-person aliases the sheet merges (its ELO tab note). Keys and values are already normalised. */
const ALIAS: Record<string, string> = {
  'danielle tallarino': 'daniele tallarino', 'frederick nichols': 'frederick nicholls',
  'alex kykera': 'alex quanseh', 'alex quansah': 'alex quanseh', 'alex messi': 'alex mancinelli',
  'jos everts': 'josu eburutsu', 'karol drozdz': 'karol droid', 'christobel redel': 'andy park', 'church ortiz': 'chuch ortiz',
};

export const canon = (name: string) => {
  const n = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return ALIAS[n] ?? n;
};

/** One race: finishing position, or 'DNF'. Drivers who did not start are simply absent. */
export type EloRace = { round: number | null; league: 'L1' | 'L2'; results: Record<string, number | 'DNF'> };

/** `seen` is told everyone's rating going into each race. */
export function replay(races: EloRace[], seen?: (race: EloRace, before: Map<string, number>) => void): Map<string, { rating: number; races: number }> {
  const out = new Map<string, { rating: number; races: number }>();
  for (const race of races) {
    const field = Object.keys(race.results);
    const n = field.length;
    if (n < 2) continue;
    for (const d of field) if (!out.has(d)) out.set(d, { rating: 1500, races: 0 });
    // Everyone's change is worked out from the ratings going into the race.
    const before = new Map(field.map((d) => [d, out.get(d)!.rating]));
    seen?.(race, before);
    const place = (d: string) => (race.results[d] === 'DNF' ? Infinity : (race.results[d] as number));
    for (const d of field) {
      let expected = 0, actual = 0;
      for (const o of field) {
        if (o === d) continue;
        expected += 1 / (1 + 10 ** ((before.get(o)! - before.get(d)!) / 400));
        if (place(d) < place(o)) actual += 1;
        else if (place(d) === place(o)) actual += 0.5;
      }
      const s = out.get(d)!;
      s.races += 1;
      let delta = (s.races <= 10 ? 40 : 20) * (actual / (n - 1) - expected / (n - 1));
      if (race.league === 'L2' && delta < 0) delta *= 0.75;
      s.rating = before.get(d)! + delta;
    }
  }
  return out;
}
