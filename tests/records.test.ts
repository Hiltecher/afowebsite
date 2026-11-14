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

import { eloFromRows } from '../src/lib/sheet';
describe('ELO table', () => {
  const head = ['RANK', 'DRIVER', 'LAST TEAM', 'STATUS', 'RATING', 'PEAK', 'RACES', 'WINS', 'PODIUMS', 'DNFS', 'FIRST SEASON', 'LAST SEASON'];
  const row = (rank: string, name: string, rating: string, prev?: string) => [rank, name, 'T', 'Active', rating, rating, '10', '1', '2', '0', 'S1', 'S5', ...(prev === undefined ? [] : [prev])];
  it('reads PREV RANK when the sheet has it, and leaves it null when the driver is new', () => {
    const rows = [['AFO ALL-TIME DRIVER ELO'], [], [...head, 'PREV RANK'], row('1', 'A', '1700', '3'), row('2', 'B', '1650', '1'), row('3', 'C', '1600', '')];
    const out = eloFromRows(rows)!;
    expect(out.map((d) => d.prevRank)).toEqual([3, 1, null]);
  });
  it('works without a PREV RANK column', () => {
    const out = eloFromRows([head, row('1', 'A', '1700'), row('2', 'B', '1650')])!;
    expect(out.every((d) => d.prevRank === null)).toBe(true);
    expect(out[0].rating).toBe(1700);
  });
});
