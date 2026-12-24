import data from '../data/season5.json';
import { londonDate } from './racelights';
import { getResults } from './sheet';

// LIVE_URL (build/dev environment variable) overrides liveUrl, so the live timing page can be previewed against a local Worker or mock without editing season5.json.
export const season = { ...data, liveUrl: process.env.LIVE_URL || data.liveUrl };
/** The round whose results are still provisional (season5.json: provisionalRound). Remove the setting once they are confirmed. */
export const provisionalRound: number | null = (data as any).provisionalRound ?? null;
export const isProvisional = (round: number | null | undefined) => provisionalRound !== null && round === provisionalRound;
export const races = data.calendar.filter((c: any) => c.type === 'race') as any[];

export function longDate(ymd: string): string {
  return new Date(ymd + 'T12:00:00Z').toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC'
  });
}
export function shortDate(ymd: string): string {
  return new Date(ymd + 'T12:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', timeZone: 'UTC'
  });
}

// The latest round that has results in the sheet. "Next race" moves on as soon as a round's results are in,
// without waiting for the race day to end. Null results (sheet unreadable) leave it at 0, i.e. date-only behaviour.
const results = await getResults();
const lastRaced = Math.max(0, ...[...(results?.L1 ?? []), ...(results?.L2 ?? [])].map((r) => r.round));

/** First race that has not been run yet: not before today, and with no results in the sheet. */
export function getNextRace(now: Date = new Date()) {
  const today = londonDate(now);
  const next = races.find((r) => r.date >= today && r.round > lastRaced);
  return { race: next ?? races[races.length - 1], finished: !next };
}
export function raceState(r: any, nextRound: number, finished: boolean) {
  if (finished || r.round < nextRound) return 'done';
  return r.round === nextRound ? 'next' : 'upcoming';
}
