import { describe, expect, it } from 'vitest';
import { litCount, londonToUtc } from '../src/lib/racelights';
import { textOn, ordinal } from '../src/lib/profiles';

describe('londonToUtc', () => {
  const iso = (ms: number) => new Date(ms).toISOString();
  it('is UTC in winter (GMT)', () => expect(iso(londonToUtc('2026-11-14', '19:00'))).toBe('2026-11-14T19:00:00.000Z'));
  it('is one hour behind in summer (BST)', () => expect(iso(londonToUtc('2026-07-18', '19:00'))).toBe('2026-07-18T18:00:00.000Z'));
  it('handles the days either side of a clock change', () => {
    expect(iso(londonToUtc('2026-03-28', '00:30'))).toBe('2026-03-28T00:30:00.000Z');
    expect(iso(londonToUtc('2026-03-29', '03:00'))).toBe('2026-03-29T02:00:00.000Z');
    expect(iso(londonToUtc('2026-10-25', '03:00'))).toBe('2026-10-25T03:00:00.000Z');
  });
});

describe('litCount (Mon=1 ... Fri=5, 0 from race day)', () => {
  const at = (s: string) => new Date(s + 'T12:00:00Z');
  it('counts lights through race week', () => {
    expect(litCount('2026-11-14', at('2026-11-09'))).toBe(1); // Monday
    expect(litCount('2026-11-14', at('2026-11-10'))).toBe(2); // Tuesday
    expect(litCount('2026-11-14', at('2026-11-13'))).toBe(5); // Friday
    expect(litCount('2026-11-14', at('2026-11-14'))).toBe(0); // race day
    expect(litCount('2026-11-14', at('2026-11-05'))).toBe(0); // week before
  });
});

describe('profile helpers', () => {
  it('picks readable text colour for team colours', () => {
    expect(textOn('#ffffff')).toBe('ink');
    expect(textOn('#000014')).toBe('white');
    expect(textOn('#ff0000')).toBe('white');
    expect(textOn('#77ef82')).toBe('ink');
  });
  it('formats ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
  });
});
