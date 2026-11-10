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

/** UTC timestamp (ms) of a London wall-clock time on a given day; handles GMT and BST. */
export function londonToUtc(ymd: string, hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  const guess = Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10), h, m);
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  });
  // London offset from UTC at instant t, in ms.
  const offset = (t: number) => {
    const p = Object.fromEntries(fmt.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - t;
  };
  // Two passes settle the offset when the guess falls near a clock change.
  return guess - offset(guess - offset(guess));
}
