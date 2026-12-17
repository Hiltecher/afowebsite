import { describe, expect, it } from 'vitest';
import { parseCsv, raceLabels, archiveTeamResults, type TeamRace } from '../src/lib/sheet';
import { canonLog, scoreRivalry, duels, tierOf, perspective, relatedNews, whereItStands, type Rivalry } from '../src/lib/rivalries';

describe('raceLabels', () => {
  it('reads Season 4 round, flag and session', () => {
    expect(raceLabels(['R1 🇦🇺 FEATURE', 'R9 🇪🇸 SPRINT 1', 'R9 🇪🇸 SPRINT 2'], 4).map((l) => l.label))
      .toEqual(['Round 1 Australian GP', 'Round 9 Spanish GP S1', 'Round 9 Spanish GP S2']);
  });
  it('pairs Seasons 1-3 doubleheaders into one round', () => {
    expect(raceLabels(['AUS1', 'AUS2', 'NED1', 'NED2', 'KUW1'], 3).map((l) => l.label))
      .toEqual(['Round 1 Australian GP R1', 'Round 1 Australian GP R2', 'Round 2 Dutch GP R1', 'Round 2 Dutch GP R2', 'Round 3 Kuwait GP R1']);
  });
  it("keeps Season 1's ITA1 and ITA2 as separate rounds", () => {
    expect(raceLabels(['GER', 'ITA1', 'ITA2'], 1).map((l) => l.label)).toEqual(['Round 1 German GP', 'Round 2 Italian GP', 'Round 3 Italian GP']);
  });
  it('labels the Season 2 final and falls back to the raw header', () => {
    expect(raceLabels(['UK1', 'UK2', 'ITA-F*', 'XYZ9'], 2).map((l) => l.label)).toEqual(['Round 1 British GP R1', 'Round 1 British GP R2', 'Round 2 Italian GP Final', 'XYZ9']);
  });
});

describe('archiveTeamResults', () => {
  const rows = parseCsv(`TITLE,,,,,,,
POS,CAR#,DRIVER,TEAM,POINTS,DIF,GER,UK
1,1,Ann A,Alpha,50,0,2,OUT
2,2,Bob B,Alpha,40,10,5,1
3,3,Cat C,Beta,30,20,1,--
4,4,Dee D,Beta,0,50,OUT,
`);
  const races = archiveTeamResults(rows, 1);
  it("keeps each team's best car, OUT as DNF, and skips non-starters", () => {
    expect(races.map((r) => r.results)).toEqual([{ Alpha: 2, Beta: 1 }, { Alpha: 1 }]);
    expect(races[0].label).toBe('Round 1 German GP');
  });
  it('records every driver who started', () => {
    expect(Object.values(races[0].drivers).map((d) => [d.name, d.pos])).toEqual([['Ann A', 2], ['Bob B', 5], ['Cat C', 1], ['Dee D', 'DNF']]);
    expect(Object.keys(races[1].drivers)).toHaveLength(2);
  });
});

const race = (i: number, results: TeamRace['results'], drivers: TeamRace['drivers'] = {}): TeamRace =>
  ({ season: 4, race: i, round: i, track: '', session: '', league: 'L1', label: `Round ${i}`, results, drivers });

describe('scoreRivalry', () => {
  const log = [
    race(1, { A: 1, B: 2 }), race(2, { A: 1, B: 2 }), race(3, { A: 'DNF', B: 'DNF' }),
    race(4, { A: 'DNF', B: 9 }), race(5, { A: 3 }), race(6, { A: 4, B: 3 }), race(7, { A: 2, B: 8 }),
  ];
  const s = scoreRivalry(log, 'A', 'B');
  it('counts only shared races; both retiring is level', () => {
    expect([s.a, s.b, s.level, s.meetings.length]).toEqual([3, 2, 1, 6]);
  });
  it('tracks streaks, form and the biggest win', () => {
    expect(s.streak).toEqual({ side: 'a', n: 1 });
    expect(s.longest).toEqual({ a: 2, b: 2 });
    expect(s.form).toEqual(['a', null, 'b', 'b', 'a']);
    expect(s.biggest.a?.race).toBe(7);
  });
  it('merges renamed teams through canonLog', () => {
    const merged = canonLog([race(1, { Old: 5, New: 3, B: 4 })], (n) => (n === 'Old' ? 'New' : n));
    expect(merged[0].results).toEqual({ New: 3, B: 4 });
  });
});

describe('duels', () => {
  const d = (name: string, team: string, pos: number | 'DNF') => ({ [name.toLowerCase()]: { name, team, pos } });
  const log = [1, 2, 3, 4].map((i) => race(i, { A: 1, B: 2 }, { ...d('Ann', 'A', i === 4 ? 'DNF' : 1), ...d('Bob', 'B', 2), ...(i === 1 ? d('Cy', 'B', 3) : {}) }));
  it('counts each cross-team pairing and drops rare ones', () => {
    expect(duels(log, 'A', 'B')).toEqual([{ a: { name: 'Ann', id: 'ann' }, b: { name: 'Bob', id: 'bob' }, aheadA: 3, aheadB: 1, races: 4 }]);
    expect(duels(log, 'A', 'B', 1)).toHaveLength(2);
  });
});

describe('tiers and perspective', () => {
  it('places rivalries by league and the higher team', () => {
    expect(tierOf('active', 2)).toBe('front');
    expect(tierOf('active', 6)).toBe('midfield');
    expect(tierOf('split', 1)).toBe('across');
    expect(tierOf('dormant', null)).toBe('across');
  });
  it('reads the score from either side', () => {
    const r = { a: { id: 'x', name: 'X' }, b: { id: 'y', name: 'Y' }, score: { a: 16, b: 6, meetings: [{}] } } as unknown as Rivalry;
    expect(perspective(r, 'x').verdict).toBe('Leads 16–6');
    expect(perspective(r, 'y').verdict).toBe('Trails 6–16');
    expect(perspective({ ...r, score: { ...r.score, meetings: [] } } as Rivalry, 'y').verdict).toBe('Yet to meet');
  });
});

describe('relatedNews', () => {
  const post = (slug: string, title: string, text = '', date = '2026-09-01') => ({ slug, title, text, date });
  const posts = [
    post('a', 'Simon Wagenvoort to join Inforward', 'He leaves Vegasport after two seasons.', '2026-10-02'),
    post('b', 'KV renew Hawk', "KV's lineup stays."),
    post('c', 'Newspaper', '', '2026-12-15'),
    post('d', 'Vega Sport GP reveal', 'Eliot Vega shows the car.'),
  ];
  it('needs both teams, by name or nickname, and adds hand-picked slugs newest first', () => {
    expect(relatedNews(posts, 'Inforward Racing', 'Vega Sport GP', ['c']).map((p) => p.slug)).toEqual(['c', 'a']);
  });
  it('matches whole words only', () => {
    expect(relatedNews([post('x', 'KVX and Banked')], 'KV Group', 'Banked GP')).toHaveLength(0);
    expect(relatedNews([post('y', "KV's loss is Banked's gain")], 'KV Group', 'Banked GP')).toHaveLength(1);
  });
});

describe('whereItStands', () => {
  const w = (x: 'a' | 'b' | null) => ({ winner: x });
  it('describes a same-league rivalry and who leads the season', () => {
    expect(whereItStands('A', 'B', { league: 'L1', pos: 1, pts: 112, round: 5 }, { league: 'L1', pos: 2, pts: 63, round: 5 }, [w('a'), w('b'), w('a')]))
      .toBe("After round 5, A are 1st on 112 points and B 2nd on 63. A lead this season's meetings 2–1.");
  });
  it('names each league when they differ, and handles no meetings or no results', () => {
    expect(whereItStands('N', 'M', { league: 'L2', pos: 7, pts: 16, round: 5 }, { league: 'L1', pos: 11, pts: 1, round: 5 }, []))
      .toBe('After round 5, N are 7th in League 2 on 16 points, and M are 11th in League 1 on 1 point.');
    expect(whereItStands('A', 'B', null, null, [])).toBeNull();
  });
});
