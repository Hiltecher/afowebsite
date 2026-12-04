import { describe, expect, it } from 'vitest';
import { parseCsv, resultCounts } from '../src/lib/sheet';
import { headToHead, type SeasonEntry } from '../src/lib/profiles';

const entry = (rounds: { pts: number | null; ran?: boolean }[]): SeasonEntry => ({
  league: 'L1', pos: 1, pts: 0, rounds: rounds.map((r, i) => ({ round: i + 1, track: `T${i + 1}`, ...r })),
});

describe('headToHead', () => {
  it('ignores a teammate who did not start (on the roster, not racing)', () => {
    const nico = entry([{ pts: 20, ran: true }]);
    const jaap = entry([{ pts: 0, ran: false }]);
    expect(headToHead(nico, jaap)).toBeNull();
    expect(headToHead(jaap, nico)).toBeNull();
  });

  it('compares only rounds both drivers started', () => {
    const a = entry([{ pts: 20, ran: true }, { pts: 16, ran: true }, { pts: 10, ran: true }]);
    const b = entry([{ pts: 12, ran: true }, { pts: 0, ran: false }, { pts: 10, ran: true }]);
    expect(headToHead(a, b)).toEqual({ aPts: 30, bPts: 22, ahead: 1, behind: 0, level: 1, played: 2 });
  });

  it('counts a DNF (started, 0 points) as a round raced', () => {
    const a = entry([{ pts: 0, ran: true }]);
    const b = entry([{ pts: 8, ran: true }]);
    expect(headToHead(a, b)).toMatchObject({ ahead: 0, behind: 1, played: 1 });
  });

  it('returns null before any round has been raced', () => {
    expect(headToHead(entry([{ pts: null }]), entry([{ pts: null }]))).toBeNull();
  });
});

describe('resultCounts', () => {
  const csv = parseCsv(`DRIVER,TEAM,R1 Bahrain,R2 Miami,,junk
,,FEATURE,SPRINT 1,SPRINT 2,
Ann Alpha,Team A,1,2,DNF,
Bob Beta,Team B,3,,,
Cy Gamma,Team C,,,,
`);
  const counts = resultCounts(csv);
  it('counts starts, wins and podiums per driver, sprints included', () => {
    expect(counts.get('ann alpha')).toMatchObject({ races: 3, wins: 1, podiums: 2 });
    expect(counts.get('bob beta')).toMatchObject({ races: 1, wins: 0, podiums: 1 });
  });
  it('gives a driver who never started zero races', () => {
    expect(counts.get('cy gamma')).toMatchObject({ races: 0, wins: 0, podiums: 0 });
  });
});

import { archiveTeamCounts, resultsTeamCounts, type TeamRecord } from '../src/lib/sheet';

describe('team records', () => {
  const archive = parseCsv(`TITLE,,,,,,,
,,,,,,,
POS,DRIVER,TEAM,POINTS,DIF,R1 AUS,R2 UK,R3 ITA
1,Ann Alpha,Red Team,50,0,1,2,--
2,Bob Beta,Red Team,40,-10,3,OUT,1
3,Cy Gamma,Blue Team,30,-20,2,4,--
,,,,,,,
`);
  it('counts wins, podiums and starts per team from an archived season', () => {
    const m = new Map<string, TeamRecord>();
    archiveTeamCounts(archive, m);
    // Red: wins in R1 (Ann) and R3 (Bob); podiums R1, R1, R2, R3; starts 5 (the "--" is a did-not-start, OUT is a start)
    expect(m.get('red team')).toEqual({ wins: 2, podiums: 4, starts: 5 });
    expect(m.get('blue team')).toEqual({ wins: 0, podiums: 1, starts: 2 });
  });

  it('adds this season on top of the archive, sprints included', () => {
    const m = new Map<string, TeamRecord>();
    archiveTeamCounts(archive, m);
    const results = parseCsv(`DRIVER,TEAM,R1 Bahrain,R2 Miami,,junk
,,FEATURE,SPRINT 1,SPRINT 2,
Ann Alpha,Red Team,1,2,DNF,
Dee Delta,Blue Team,,,,
`);
    resultsTeamCounts(results, m);
    expect(m.get('red team')).toEqual({ wins: 3, podiums: 6, starts: 8 });
    expect(m.get('blue team')).toEqual({ wins: 0, podiums: 1, starts: 2 });
  });
});

import { archiveTeamRaces, archiveTeamSeason, resultsTeamRaces, type TeamSeason } from '../src/lib/sheet';

describe('team history', () => {
  it('counts distinct races a team started, across both cars and seasons', () => {
    const rows = parseCsv(`TITLE,,,,,,,
,,,,,,,
POS,DRIVER,TEAM,POINTS,DIF,R1 AUS,R2 UK,R3 ITA
1,Ann Alpha,Red Team,50,0,1,--,--
2,Bob Beta,Red Team,40,-10,--,OUT,--
3,Cy Gamma,Blue Team,30,-20,--,--,--
`);
    const m = new Map<string, Set<string>>();
    archiveTeamRaces(rows, 's1', m);
    archiveTeamRaces(rows, 's2', m);
    expect(m.get('red team')!.size).toBe(4); // R1 and R2 in each of two seasons; the two cars never double count
    expect(m.get('blue team')!.size).toBe(0);
    resultsTeamRaces(parseCsv(`DRIVER,TEAM,R1 Bahrain,R2 Miami,,junk
,,FEATURE,SPRINT 1,SPRINT 2,
Ann Alpha,Red Team,1,2,DNF,
Bob Beta,Red Team,3,,,
`), 's5', m);
    expect(m.get('red team')!.size).toBe(7); // plus a feature, sprint 1 and a DNF sprint 2
  });

  it('reads constructors finishes with the champion\'s points', () => {
    const m = new Map<string, TeamSeason[]>();
    archiveTeamSeason(parseCsv(`TITLE,,
,,
POS,TEAM,POINTS
1,Red Team,200
2,Blue Team,142.5
`), 4, m);
    expect(m.get('blue team')).toEqual([{ season: 4, pos: 2, of: 2, pts: 142.5, top: 200 }]);
  });
});

import { archiveDriverSeasons, archiveTeamRows } from '../src/lib/sheet';
import { driverLegendReasons, teamLegendReasons } from '../src/lib/history';

describe('history', () => {
  const rows = parseCsv(`TITLE,,,,,,,
,,,,,,,
POS,DRIVER,TEAM,POINTS,DIF,R1 AUS,R2 UK,R3 ITA
1,Ann Alpha,Red Team,50,0,1,2,--
2,Bob Beta,Red Team,40,-10,3,OUT,1
`);
  it('reads each archived driver line with wins, podiums and starts', () => {
    const d = archiveDriverSeasons(rows, 3);
    expect(d[0]).toEqual({ season: 3, pos: 1, name: 'Ann Alpha', team: 'Red Team', pts: 50, wins: 1, podiums: 2, starts: 2, races: 3 });
    expect(d[1]).toMatchObject({ wins: 1, podiums: 2, starts: 3 });
  });
  it('reads constructors rows with the champion\'s points', () => {
    expect(archiveTeamRows(parseCsv(`T,,\n,,\nPOS,TEAM,POINTS\n1,A,10\n2,B,4\n`), 2)).toEqual([
      { season: 2, pos: 1, name: 'A', pts: 10, top: 10, of: 2 }, { season: 2, pos: 2, name: 'B', pts: 4, top: 10, of: 2 },
    ]);
  });
  it('applies the legend rules', () => {
    expect(driverLegendReasons({ titles: 0, wins: 4, podiums: 9 })).toEqual([]);
    expect(driverLegendReasons({ titles: 0, wins: 5, podiums: 10 })).toEqual(['5 race wins', '10 podiums']);
    expect(driverLegendReasons({ titles: 3, wins: 0, podiums: 0 })).toEqual(['3× drivers’ champion']);
    expect(teamLegendReasons({ titles: 0, wins: 0, top3: 1 })).toEqual([]);
    expect(teamLegendReasons({ titles: 1, wins: 0, top3: 2 })).toEqual(['Constructors’ champion', '2 top-three finishes']);
  });
});

import { eloFromRows, archiveRaces } from '../src/lib/sheet';
import { replay, canon, type EloRace } from '../src/lib/elo';
import { computeMovement } from '../src/lib/eloMove';
import raceFixture from './fixtures/elo-races.json';
import tabFixture from './fixtures/elo-tab.json';

describe('ELO table', () => {
  const head = ['RANK', 'DRIVER', 'LAST TEAM', 'STATUS', 'RATING', 'PEAK', 'RACES', 'WINS', 'PODIUMS', 'DNFS', 'FIRST SEASON', 'LAST SEASON'];
  it('reads ratings both rounded and raw', () => {
    const out = eloFromRows([head, ['1', 'A', 'T', 'Active', '1700.4', '1710', '10', '1', '2', '0', 'S1', 'S5']])!;
    expect(out[0].rating).toBe(1700);
    expect(out[0].rawRating).toBe(1700.4);
  });
});

describe('ELO replay', () => {
  const races = raceFixture as unknown as EloRace[];
  const tab = tabFixture as { name: string; rank: number; rawRating: number }[];
  it('reproduces the sheet ELO tab for every driver (the real race history, to the sheet rounding)', () => {
    const now = replay(races);
    for (const d of tab) expect(Math.abs(now.get(canon(d.name))!.rating - d.rawRating), d.name).toBeLessThan(0.15);
  });
  it('is zero-sum for equal-K races and starts new drivers at 1500', () => {
    const r = replay([{ round: null, league: 'L1', results: { a: 1, b: 2, c: 3 } }]);
    expect([...r.values()].reduce((n, x) => n + x.rating, 0)).toBeCloseTo(4500, 6);
    expect(r.get('a')!.rating).toBeGreaterThan(1500);
    expect(r.get('c')!.rating).toBeLessThan(1500);
  });
  it('scales League 2 losses to 75% but not gains', () => {
    const l1 = replay([{ round: null, league: 'L1', results: { a: 1, b: 2 } }]);
    const l2 = replay([{ round: null, league: 'L2', results: { a: 1, b: 2 } }]);
    expect(l2.get('a')!.rating).toBeCloseTo(l1.get('a')!.rating, 9);
    expect(1500 - l2.get('b')!.rating).toBeCloseTo((1500 - l1.get('b')!.rating) * 0.75, 9);
  });
  it('leaves DNS out and ties DNFs behind every classified driver', () => {
    const r = replay([{ round: null, league: 'L1', results: { a: 1, b: 'DNF', c: 'DNF' } }]);
    expect(r.get('b')!.rating).toBeCloseTo(r.get('c')!.rating, 9);
    expect(r.has('d')).toBe(false);
  });
  it('merges the same-person aliases the sheet merges', () => {
    expect(canon('Frederick Nichols')).toBe(canon('Frederick Nicholls'));
    expect(canon('Christobel Redel')).toBe(canon('Andy Park'));
    expect(canon('Auge Rimkūnas')).toBe(canon('Auge Rimkunas'));
  });
});

describe('ELO movement', () => {
  const races = raceFixture as unknown as EloRace[];
  const elo = tabFixture as any[];
  it('puts Simon Wagenvoort 4th before Miami and 2nd after (the site showed 4th before Miami)', () => {
    const m = computeMovement(elo, races)!;
    const simon = m.get(canon('Simon Wagenvoort'))!;
    expect(simon.raced).toBe(true);
    expect(simon.prev).toBe(4);
    expect(elo.find((d) => d.name === 'Simon Wagenvoort').rank).toBe(2);
  });
  it('marks Miami debutants as new and drivers who sat out as not racing', () => {
    const m = computeMovement(elo, races)!;
    expect(m.get(canon('Mike van Doorn'))).toEqual({ raced: true, prev: null });
    expect(m.get(canon('Linc Lloyd'))!.raced).toBe(false);
  });
  it('hides the arrows when the replay cannot reproduce the sheet (a stale tab)', () => {
    const stale = elo.map((d, i) => (i === 0 ? { ...d, rawRating: d.rawRating + 25 } : d));
    expect(computeMovement(stale, races)).toBeNull();
  });
  it('has no movement before there is a Season 5 round', () => {
    expect(computeMovement(elo, races.filter((r) => r.round === null))).toBeNull();
  });
});

describe('archive races', () => {
  it('reads one race per column, with -- and blanks as DNS and OUT as DNF', () => {
    const rows = [['POS', 'CAR#', 'DRIVER', 'TEAM', 'POINTS', 'DIF', 'R1', 'R2'], ['1', '1', 'A One', 'T', '10', '0', '1', '--'], ['2', '2', 'B Two', 'T', '5', '-5', 'OUT', '2*']];
    const [r1, r2] = archiveRaces(rows);
    expect(r1.results).toEqual({ 'a one': 1, 'b two': 'DNF' });
    expect(r2.results).toEqual({ 'b two': 2 });
  });
});
