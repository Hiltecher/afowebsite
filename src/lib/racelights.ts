// Pure helpers for the "one light per day of race week" hero.
const DAY = 86400000;

export function londonDate(now: Date = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'Europe/London' }); // YYYY-MM-DD
}

const asUtc = (ymd: string) => Date.parse(ymd + 'T00:00:00Z');

/** Lights lit (0-5) for a Saturday race: Mon=1 ... Fri=5, 0 before Monday and from race day on. */
export function litCount(raceDate: string, now: Date = new Date()): number {
  const today = asUtc(londonDate(now));
  const race = asUtc(raceDate);
  if (today >= race) return 0;
  const monday = race - 5 * DAY;
  return Math.max(0, Math.min(5, Math.floor((today - monday) / DAY) + 1));
}
