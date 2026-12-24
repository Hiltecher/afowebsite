// Fake live timing Worker for previewing /live locally with no deploy and no real race.
//   node worker/mock-server.mjs            (terminal 1)
//   LIVE_URL=http://127.0.0.1:8788/live npm run dev      (terminal 2, then open /live)
// League 1 shows a live race (one car in the pits); League 2 shows an idle server's last session.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

const fx = JSON.parse(readFileSync(new URL('../tests/fixtures/leaderboard.json', import.meta.url), 'utf8'));
const row = (x, extra = {}) => {
  const c = x.CarInfo, car = x.Cars[c.CarModel];
  return { pos: x.Position, name: c.DriverName, team: c.TeamName, number: c.RaceNumber || null, laps: x.TotalNumLaps,
    best: Math.round(car.BestLap / 1e6) || null, last: Math.round(car.LastLap / 1e6) || null, pits: false, finished: false, ...extra };
};
const ds = fx.DisconnectedDrivers;
const body = JSON.stringify({
  updated: new Date().toISOString(),
  l1: { status: 'ok', live: true, session: { name: 'Race', kind: 'race', track: 'miami_f1', laps: 0 }, drivers: [
    row(ds[0], { name: 'Nico Zeilinger', team: 'Inforward Racing' }),
    row(ds[1], { name: 'Ryan Hawk', team: 'KV Motorsports', pos: 2, pits: true }),
    row(ds[2], { name: 'Unknown Guest', team: 'Mystery Team', pos: 3 }),
  ] },
  l2: { status: 'ok', live: false, session: { name: 'Practice', kind: 'practice', track: 'miami_f1', laps: 0 }, drivers: ds.map((x) => row(x)) },
});
createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
  res.end(body);
}).listen(8788, '127.0.0.1', () => console.log('Mock live timing on http://127.0.0.1:8788/live'));
