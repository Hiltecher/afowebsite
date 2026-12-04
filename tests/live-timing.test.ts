import { describe, it, expect } from 'vitest';
import { normalise, type RawLeaderboard } from '../worker/src/normalise';
import fixture from './fixtures/leaderboard.json';

const raw = fixture as unknown as RawLeaderboard;

describe('normalise (live timing)', () => {
  it('trims a leaderboard to the public fields, in running order', () => {
    const out = normalise(raw);
    expect(out.session).toEqual({ name: 'Practice', kind: 'practice', track: 'miami_f1', laps: 0 });
    expect(out.drivers.map((d) => d.name).slice(0, 2)).toEqual(["Martijn van't Land", 'Chuch Ortiz']);
    expect(out.drivers[0]).toEqual({ pos: 1, name: "Martijn van't Land", team: 'Insideways Racing', number: 5, laps: 25, best: 117528, last: 117742, pits: false, finished: false });
  });
  it('is not live when nobody is connected', () => {
    expect(normalise(raw).live).toBe(false);
  });
  it('is live when drivers are connected, and the connected entry wins over a stale one', () => {
    const [first, ...rest] = raw.DisconnectedDrivers!;
    const live = normalise({ ...raw, ConnectedDrivers: [{ ...first, TotalNumLaps: 30 }], DisconnectedDrivers: [first, ...rest] });
    expect(live.live).toBe(true);
    expect(live.drivers.filter((d) => d.name === first.CarInfo!.DriverName)).toHaveLength(1);
    expect(live.drivers[0].laps).toBe(30);
  });
  it('treats a zero lap time as no time and never exposes Steam IDs', () => {
    const out = normalise(raw);
    expect(out.drivers.find((d) => d.name === 'Antoine Capon')!.best).toBeNull();
    expect(JSON.stringify(out)).not.toMatch(/7656119/);
  });
  it('copes with an empty or idle server', () => {
    expect(normalise({})).toEqual({ live: false, session: null, drivers: [] });
  });
});
