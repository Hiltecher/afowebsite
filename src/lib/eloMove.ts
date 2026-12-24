// Rank movement on the ELO page: where each driver stood before the latest Season 5 round versus now.
// The sheet does not keep that history, so it is rebuilt by replaying every race (src/lib/elo.ts). The replay is trusted only
// if it first reproduces the sheet's own ELO ratings for every driver; otherwise (the tab is stale, a new alias, a changed
// method) it returns null and the page simply shows no arrows.
import { getEloTable, getEloRaces, type EloDriver } from './sheet';
import { canon, replay, type EloRace } from './elo';

export type Movement = { raced: boolean; prev: number | null };

/** Largest gap allowed between the replay and the sheet's rating (the sheet rounds to 1 decimal). */
const TOLERANCE = 0.15;

export function computeMovement(elo: EloDriver[], races: EloRace[]): Map<string, Movement> | null {
  const rounds = races.map((r) => r.round).filter((r): r is number => r !== null);
  if (rounds.length === 0) return null;
  const latest = Math.max(...rounds);

  const now = replay(races);
  const off = elo.filter((d) => Math.abs((now.get(canon(d.name))?.rating ?? Infinity) - d.rawRating) > TOLERANCE);
  if (off.length > 0) {
    console.warn(`[elo] movement hidden: the replay does not match the sheet for ${off.length} driver(s), e.g. ${off.slice(0, 3).map((d) => d.name).join(', ')}`);
    return null;
  }

  const before = replay(races.filter((r) => r.round === null || r.round < latest));
  const sheetRank = new Map(elo.map((d) => [canon(d.name), d.rank]));
  // Order by rating at the sheet's own 1-decimal precision; drivers level at that precision keep their current relative order.
  const order = [...before.entries()]
    .filter(([name]) => sheetRank.has(name))
    .sort((a, b) => Math.round(b[1].rating * 10) - Math.round(a[1].rating * 10) || sheetRank.get(a[0])! - sheetRank.get(b[0])!)
    .map(([name]) => name);
  const prevRank = new Map(order.map((name, i) => [name, i + 1]));

  const racedNow = new Set(races.filter((r) => r.round === latest).flatMap((r) => Object.keys(r.results)));
  return new Map(elo.map((d) => [canon(d.name), { raced: racedNow.has(canon(d.name)), prev: prevRank.get(canon(d.name)) ?? null }]));
}

export async function getEloMovement(): Promise<Map<string, Movement> | null> {
  const [elo, races] = await Promise.all([getEloTable(), getEloRaces()]);
  return elo && races ? computeMovement(elo, races) : null;
}
