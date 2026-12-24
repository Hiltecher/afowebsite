// Turns an Assetto Corsa Server Manager "leaderboard.json" into the small, public-safe shape the website uses.
// The raw payload is ~350 KB and includes every driver's Steam ID and lap-by-lap detail; none of that leaves here.

export type Kind = 'practice' | 'qualifying' | 'race' | 'other';
export type LiveDriver = {
  pos: number; name: string; team: string; number: number | null;
  laps: number; best: number | null; last: number | null; // lap times in milliseconds
  pits: boolean; finished: boolean;
};
export type LiveLeague = {
  /** true while at least one driver is connected to the server */
  live: boolean;
  session: { name: string; kind: Kind; track: string; laps: number } | null;
  drivers: LiveDriver[];
};

type RawCar = { BestLap?: number; LastLap?: number };
type RawDriver = {
  CarInfo?: { DriverName?: string; CarModel?: string; TeamName?: string; RaceNumber?: number };
  Position?: number; TotalNumLaps?: number; IsInPits?: boolean; HasCompletedSession?: boolean;
  Cars?: Record<string, RawCar>;
};
export type RawLeaderboard = {
  Name?: string; Type?: number; Track?: string; Laps?: number;
  ConnectedDrivers?: RawDriver[] | null; DisconnectedDrivers?: RawDriver[] | null;
};

const KINDS: Record<number, Kind> = { 1: 'practice', 2: 'qualifying', 3: 'race' };
/** The server reports lap times in nanoseconds; 0 means no time set. */
const ms = (ns?: number) => (ns && ns > 0 ? Math.round(ns / 1e6) : null);

function toDriver(d: RawDriver): LiveDriver | null {
  const info = d.CarInfo;
  if (!info?.DriverName) return null;
  const car = d.Cars?.[info.CarModel ?? ''] ?? Object.values(d.Cars ?? {})[0] ?? {};
  return {
    pos: d.Position && d.Position > 0 ? d.Position : 0,
    name: info.DriverName.trim(),
    team: (info.TeamName ?? '').trim(),
    number: info.RaceNumber && info.RaceNumber > 0 ? info.RaceNumber : null,
    laps: d.TotalNumLaps ?? 0,
    best: ms(car.BestLap), last: ms(car.LastLap),
    pits: !!d.IsInPits, finished: !!d.HasCompletedSession,
  };
}

export function normalise(raw: RawLeaderboard): LiveLeague {
  const connected = (raw.ConnectedDrivers ?? []).map(toDriver).filter((d): d is LiveDriver => !!d);
  const seen = new Set(connected.map((d) => d.name));
  // Drivers who have left (retired, disconnected) still count in the running order; the connected entry wins.
  const gone = (raw.DisconnectedDrivers ?? []).map(toDriver).filter((d): d is LiveDriver => !!d && !seen.has(d.name));
  const drivers = [...connected, ...gone].sort((a, b) => (a.pos || 999) - (b.pos || 999));
  return {
    live: connected.length > 0,
    session: raw.Name ? { name: raw.Name, kind: KINDS[raw.Type ?? 0] ?? 'other', track: raw.Track ?? '', laps: raw.Laps ?? 0 } : null,
    drivers,
  };
}
