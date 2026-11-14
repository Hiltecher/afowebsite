import data from '../data/season5.json';
import { londonDate } from './racelights';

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

/** First race that has not yet been run (race day counts as "not yet" until the day ends). */
export function getNextRace(now: Date = new Date()) {
  const today = londonDate(now);
  const next = races.find((r) => r.date >= today);
  return { race: next ?? races[races.length - 1], finished: !next };
}
export function raceState(r: any, nextRound: number, finished: boolean) {
  if (finished || r.round < nextRound) return 'done';
  return r.round === nextRound ? 'next' : 'upcoming';
}
