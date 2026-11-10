import { describe, expect, it } from 'vitest';
import { localSessions } from '../src/lib/localtime';
import { londonToUtc } from '../src/lib/racelights';

// Round 2 weekend: Saturday 14 November 2026 (GMT in the UK).
const day = '2026-11-14';
const s = {
  l1q: londonToUtc(day, '19:00'), l1r: londonToUtc(day, '19:20'),
  l2q: londonToUtc(day, '20:30'), l2r: londonToUtc(day, '20:45'),
};

describe('localSessions', () => {
  it('returns null for visitors already on UK time', () => {
    expect(localSessions(s, { timeZone: 'Europe/London', locale: 'en-GB' })).toBeNull();
  });

  it('converts to US Eastern without a weekday (same day)', () => {
    const r = localSessions(s, { timeZone: 'America/New_York', locale: 'en-US' })!;
    expect(r.zone).toBe('EST');
    expect(r.text).toBe('League 1 qualifying 2:00 PM, race 2:20 PM. League 2 qualifying 3:30 PM, race 3:45 PM.');
  });

  it('works one hour ahead in Paris, still the same day', () => {
    const r = localSessions(s, { timeZone: 'Europe/Paris', locale: 'en-GB' })!;
    expect(r.text).toBe('League 1 qualifying 20:00, race 20:20. League 2 qualifying 21:30, race 21:45.');
  });

  it('adds the weekday where the local day differs (Sunday in Sydney)', () => {
    const r = localSessions(s, { timeZone: 'Australia/Sydney', locale: 'en-GB' })!;
    expect(r.text).toBe('League 1 qualifying 06:00 Sun, race 06:20 Sun. League 2 qualifying 07:30 Sun, race 07:45 Sun.');
  });

  it('handles half-hour zones', () => {
    const r = localSessions(s, { timeZone: 'Asia/Kolkata', locale: 'en-GB' })!;
    expect(r.text).toContain('League 1 qualifying 00:30 Sun');
  });

  it('only marks the sessions that cross midnight', () => {
    // 19:00 UK is 23:00 in Dubai (UTC+4) on Saturday; League 2 at 20:45 is 00:45 Sunday.
    const r = localSessions(s, { timeZone: 'Asia/Dubai', locale: 'en-GB' })!;
    expect(r.text).toBe('League 1 qualifying 23:00, race 23:20. League 2 qualifying 00:30 Sun, race 00:45 Sun.');
  });
});
