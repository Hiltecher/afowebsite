// Show session times in the visitor's own timezone, next to the UK times the site publishes.
export type Sessions = { l1q: number; l1r: number; l2q: number; l2r: number };

const keys = ['l1q', 'l1r', 'l2q', 'l2r'] as const;
const LONDON = 'Europe/London';

const wall = (t: number, timeZone?: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t);
const weekday = (t: number, timeZone?: string, locale = 'en-GB') =>
  new Intl.DateTimeFormat(locale, { timeZone, weekday: 'short' }).format(t);

/**
 * Local-time wording for the four weekend sessions (UTC timestamps in ms).
 * Returns null when the visitor's clock already matches London for every session, so nothing needs adding.
 * A weekday is appended only where the local day differs from the UK day (e.g. Sunday in Sydney).
 */
export function localSessions(s: Sessions, opts: { timeZone?: string; locale?: string } = {}) {
  const { timeZone, locale } = opts;
  const identical = keys.every(
    (k) => wall(s[k], timeZone) === wall(s[k], LONDON) && weekday(s[k], timeZone) === weekday(s[k], LONDON)
  );
  if (identical) return null;

  // 24-hour locales get 06:00; 12-hour locales get 6:00 AM (no leading zero).
  const twelve = /h1[12]/.test(new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hourCycle ?? '');
  const clock = new Intl.DateTimeFormat(locale, { timeZone, hour: twelve ? 'numeric' : '2-digit', minute: '2-digit' });
  const zone = new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: 'short' }).formatToParts(s.l1q).find((p) => p.type === 'timeZoneName')?.value ?? '';
  const fmt = (k: (typeof keys)[number]) =>
    clock.format(s[k]) + (weekday(s[k], timeZone) !== weekday(s[k], LONDON) ? ` ${weekday(s[k], timeZone, locale)}` : '');

  return {
    zone,
    text: `League 1 qualifying ${fmt('l1q')}, race ${fmt('l1r')}. League 2 qualifying ${fmt('l2q')}, race ${fmt('l2r')}.`,
  };
}
