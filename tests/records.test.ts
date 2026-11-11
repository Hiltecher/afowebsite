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
