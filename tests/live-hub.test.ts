import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveHub, listen, raceNight } from '../contracts-bot/src/live';

const at = (iso: string) => Date.parse(iso);
describe('the live hub on race nights', () => {
  let store: Map<string, any>, hub: LiveHub, alarms: number;
  beforeEach(() => {
    vi.useFakeTimers(); vi.spyOn(console, 'log').mockImplementation(() => {}); vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    store = new Map(); alarms = 0;
    hub = new LiveHub({ storage: { get: async (k: string) => store.get(k), put: async (k: string, v: any) => void store.set(k, v), setAlarm: async () => void alarms++, sync: async () => {} }, blockConcurrencyWhile: (f: any) => f(), waitUntil: () => {}, abort: () => {} } as any, {});
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  const ns = () => ({ idFromName: () => 'x', get: () => ({ fetch: (r: Request) => hub.fetch(r) }) }) as any, on = () => !!(hub as any).timer;

  it('knows when a race night is', () => {
    // Round 7, 9 January 2027: League 1 qualifies at 18:00 on a UK clock, which is UTC in winter.
    const night = [...Array(48)].map((_, i) => at('2027-01-09T12:00:00Z') + i * 900_000).filter(raceNight);
    expect((night[night.length - 1] - night[0]) / 3600_000).toBeCloseTo(3.5, 5); expect(night[0]).toBe(at('2027-01-09T17:45:00Z'));
    expect(raceNight(at('2027-01-08T18:00:00Z'))).toBe(false);
  });
  it('listens with nobody watching while the bot keeps calling, then hangs up', async () => {
    const start = [...Array(96)].map((_, i) => at('2027-01-09T12:00:00Z') + i * 300_000).find(raceNight)!;
    vi.setSystemTime(start);
    for (let i = 0; i < 4; i++) { expect(await listen(ns(), undefined, Date.now())).toBeNull(); expect(on()).toBe(true); await vi.advanceTimersByTimeAsync(300_000); }
    expect(on()).toBe(true); expect(alarms).toBeGreaterThan(0);
    await vi.advanceTimersByTimeAsync(600_000); expect(on()).toBe(false);
  });
  it('stays asleep on any other day, and a visitor cannot wake it without the page', async () => {
    vi.setSystemTime(at('2027-01-05T18:00:00Z'));
    await listen(ns(), undefined, Date.now()); expect(on()).toBe(false);
    expect((await hub.fetch(new Request('https://x/live'))).status).toBe(426); expect(on()).toBe(false);
  });
});
