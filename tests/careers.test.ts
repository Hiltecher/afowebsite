import { describe, expect, it } from 'vitest';
import { byTeam, code, lay, racedFor, settle, tally, teamIn } from '../src/lib/careers';
import { carOf, helmetOf } from '../src/lib/helmets';
import garage from '../src/data/garage.json';
import { existsSync } from 'node:fs';
import { archiveTeamResults, perTeam, type TeamRace } from '../src/lib/sheet';

const race = (season: number, round: number, track: string, pos?: number | 'DNF', league: 'L1' | 'L2' = 'L1'): TeamRace => ({ season, race: 1, round, track, session: '', label: `Round ${round} ${track}`, league, results: {}, drivers: pos ? { ann: { name: 'Ann', team: 'A', pos } } : {} });

describe('results grids', () => {
  it('shortens race names from every season', () => {
    expect(['TUR1', 'ITA-F*', 'R4 🇨🇦 SPRINT 1', 'R5 🇬🇧 FEATURE', 'Bahrain', 'Silverstone', 'Abu Dhabi'].map(code)).toEqual(['TUR', 'ITA', 'CAN', 'UK', 'BHR', 'SIL', 'ABU']);
  });
  it('puts a round\'s races together, keeps missed ones apart from results, and adds rounds to come this season only', () => {
    const log = [race(5, 1, 'Bahrain'), race(5, 2, 'Miami', 3), race(5, 2, 'Miami', 'DNF'), race(5, 1, 'Bahrain', 1, 'L2'), race(4, 1, 'R1 🇦🇺 FEATURE', 2)];
    const pick = (r: TeamRace) => r.drivers.ann?.pos ?? null, shape = [{ round: 1, track: 'Bahrain', races: 1 }, { round: 3, track: 'Spa', races: 2 }];
    expect(lay(log, 5, 'L1', pick, shape).map((g) => [g.code, ...g.cells.map((c) => c.mark)])).toEqual([['BHR', null], ['MIA', 3, 'DNF'], ['SPA', 'next', 'next']]);
    expect(lay(log, 5, 'L1', pick, shape)[1].cells[0].href).toBe('/results/2');
    expect(lay(log, 4, 'L1', pick, shape)).toEqual([{ code: 'AUS', round: 1, cells: [{ mark: 2, label: 'Round 1 R1 🇦🇺 FEATURE' }] }]);
  });
  it('counts a career: DNFs are starts, missed and future races are not', () => {
    const t = tally([1, 3, 11, 'DNF', null, 'next'], 40, 2, [race(1, 1, 'German GP', 1), race(5, 6, 'Silverstone', 3)]);
    expect(t).toMatchObject({ races: 4, wins: 1, podiums: 2, top10: 2, best: 1, points: 40, first: 'German GP, Season 1', last: 'Silverstone, Season 5' });
  });
});

it('puts a driver who changed teams back in the car they drove, only when the points leave no doubt', () => {
  const at = (pts: number) => [{ round: 1, pts }], r = race(5, 1, 'Bahrain', 3);
  r.drivers.bob = { name: 'Bob', team: 'A', pos: 9 };
  const who = (teamA: number, teamB: number, bob = 2) => settle([r], 'L1', [{ name: 'Ann', rounds: at(14) }, { name: 'Bob', rounds: at(bob) }], [{ name: 'A', rounds: at(teamA) }, { name: 'B', rounds: at(teamB) }])[0].drivers.ann.team;
  expect(who(2, 14)).toBe('B'); expect(who(16, 0)).toBe('A'); expect(who(5, 11)).toBe('A'); expect(who(14, 14, 14)).toBe('A');
});

describe('a driver who changes teams during the season', () => {
  const deal = (team: string, signed: string, o = {}) => ({ id: team + signed, driver: 'Noah Sparks', team, league: 'L1', role: 'main', signed, until: 5, status: 'active', ...o }) as any;
  const deals = [deal('KV Group', '2026-09-15', { status: 'ended', ended: '2026-12-23' }), deal('FOX eSports', '2026-12-24', { gardeningLeave: [7] })], none = { season: 5, rounds: {}, bans: [] } as any;
  const g = (round: number, ...marks: any[]) => ({ code: 'X', round, cells: marks.map((mark) => ({ mark, label: '' })) });
  const rows = (rounds: any[], raced: (string | null)[], d = deals, doc = none, season = 5) => byTeam('Noah Sparks', season, 'L1', rounds, raced, d, doc).map((l) => [l.name, l.cells.map((c) => (c ? c.mark ?? 'DNS' : '-')).join(' ')]);
  it('keeps his old races with the old team, even once the sheet has him at the new one', () => {
    expect(racedFor('Noah Sparks', 'L1', 6, 'FOX eSports', deals, none)).toBe('KV Group');
    expect(racedFor('Noah Sparks', 'L1', 8, 'FOX eSports', deals, none)).toBe('FOX eSports');
    expect(racedFor('Noah Sparks', 'L1', 6, 'Banked GP', deals, none)).toBe('Banked GP'); // nothing says the sheet is wrong
    expect(racedFor('Noah Sparks', 'L1', 3, 'KV Group', [...deals, deal('Vega Sport GP', '2026-11-20', { role: 'one-off', rounds: [3] })], none)).toBe('Vega Sport GP');
    expect(racedFor('Noah Sparks', 'L1', 8, 'KV Group', [], { ...none, rounds: { 8: { L1: { teams: { 'FOX eSports': { drivers: [{ name: 'Noah Sparks' }] } } } } } })).toBe('FOX eSports');
  });
  it('gives each team a line: missed races where he was then, races to come at the new team, none on gardening leave', () => {
    expect(rows([g(5, 4), g(6, null), g(7, 'next', 'next'), g(8, 'next')], ['KV Group', null])).toEqual([['KV Group', '4 DNS - - -'], ['FOX eSports', '- - - - next']]);
  });
  it("shows nothing for races before a driver signed, and keeps old seasons' misses with the team he last drove for", () => {
    expect(rows([g(5, null), g(8, 'next')], [null], [deals[1]])).toEqual([['FOX eSports', '- next']]);
    expect(rows([g(1, null), g(2, 5), g(3, null), g(4, 9)], [null, 'A', null, 'B'], [], none, 4)).toEqual([['A', 'DNS 5 DNS -'], ['B', '- - - 9']]);
  });
});

describe('a driver with a team in each league', () => {
  const none = { season: 5, rounds: {} } as any, c = (team: string, league: 'L1' | 'L2', role: string, more: object = {}) => ({ id: team, driver: 'Patricio Arroyo', team, league, role, signed: '2026-12-19', until: 5, status: 'active', ...more }) as any;
  const deals = [c('Camber Powerhouse', 'L1', 'reserve'), c('Redline Motorsports', 'L2', 'loan', { signed: '2026-12-28', loanFrom: 'Camber Powerhouse' })];
  it('is with the right one in each', () => { expect(teamIn('Patricio Arroyo', 'L1', 7, deals, none)).toBe('Camber Powerhouse'); expect(teamIn('Patricio Arroyo', 'L2', 7, deals, none)).toBe('Redline Motorsports'); expect(teamIn('Patricio Arroyo', 'L2', 7, [deals[0]], none)).toBeUndefined(); });
  it('a loan comes before the seat he left for it, and the declared lineup before everything', () => {
    expect(teamIn('Patricio Arroyo', 'L1', 7, [c('Camber Powerhouse', 'L1', 'main'), c('KV Group', 'L1', 'loan')], none)).toBe('KV Group');
    expect(teamIn('Patricio Arroyo', 'L2', 7, deals, { season: 5, rounds: { 7: { L2: { teams: { 'K2 Vortex': { drivers: [{ name: 'Patricio Arroyo' }] } } } } } } as any)).toBe('K2 Vortex');
  });
});
describe('Season 4 drivers who raced for several teams', () => {
  const head = ['POS', 'CAR#', 'DRIVER', 'TEAM', 'POINTS', 'DIF', ...'🇦🇺 FEATURE,🇺🇸 SPRINT 1,🇺🇸 SPRINT 2,🇹🇷 FEATURE,🇨🇦 SPRINT 1,🇨🇦 SPRINT 2,🇬🇧 FEATURE,🇫🇷 SPRINT 1,🇫🇷 SPRINT 2,🇯🇵 FEATURE,🇳🇱 FEATURE,🇪🇸 SPRINT 1,🇪🇸 SPRINT 2,🇩🇪 SPRINT 1,🇩🇪 SPRINT 2'.split(',').map((x, i) => `R${[1, 2, 2, 3, 4, 4, 5, 6, 6, 7, 8, 9, 9, 10, 10][i]} ${x}`)];
  const noah = ['21', '3', 'Noah Sparks', 'SKY CLAN', '8.5', '0', '--', '11', '7', '--', '18', '10', '--', '7', '8', '--', '--', '--', '--', '--', '--'], jaap = ['1', '1', 'Jaap Wagenvoort', 'Inforward Racing', '164', '0', ...Array(15).fill('1')];
  it('gives each race to the team they drove for, and leaves everyone else alone', () => {
    const rows = perTeam([head, jaap, noah])!, log = archiveTeamResults(rows, 4);
    expect(rows[1]).toBe(jaap);
    expect(log.map((r) => r.drivers['noah sparks']?.team ?? '-').join()).toBe('-,SKY CLAN,SKY CLAN,-,KV Group,KV Group,-,Banked GP,Banked GP,-,-,-,-,-,-');
    expect(log.map((r) => r.drivers['noah sparks']?.pos).filter(Boolean)).toEqual([11, 7, 18, 10, 7, 8]);
  });
});

describe('helmets', () => {
  const mano = { name: 'Mano Manikandan', team: 'Northstar Racing', league: 'L2', number: '81' };
  it('gives a driver the helmet from their own car', () => {
    expect(carOf(mano)?.id).toBe('northstar-racing-81');
    expect(helmetOf(mano)).toMatchObject({ own: true, left: expect.stringMatching(/northstar-racing-81-\w+-l\.webp$/) });
  });
  it('follows the driver, and otherwise falls back to a plain one in team colours', () => {
    expect(helmetOf({ team: 'FOX eSports', league: 'L1', number: '31' })).toEqual({ left: '/helmets/plain-fox-esports-l.webp?v=2', right: '/helmets/plain-fox-esports-r.webp?v=2', small: '/helmets/plain-fox-esports-s.webp?v=2', lead: '/helmets/plain-fox-esports-f.webp?v=2', back: '/helmets/plain-fox-esports-b.webp?v=2', own: false });
    expect(helmetOf({ ...mano, name: undefined, league: 'L1' }).own).toBe(false);
    expect(helmetOf({ ...mano, name: undefined, number: '' }).own).toBe(false);
    const cars = [{ id: 'a', league: 'L1', team: 'FOX eSports', number: '44', kind: 'season', helmet: ['l', 'r', 's'], driver: 'James Knox', updated: '2026-12-22' }] as any[], fox = { team: 'FOX eSports', league: 'L1' };
    expect(helmetOf({ ...fox, name: 'James Knox', number: '' }, cars).left).toBe('l'); // named in the skin, no number on the sheet yet
    expect(helmetOf({ ...fox, name: 'Kowandoh Badu', number: '44' }, cars).own).toBe(false); // same number, but the helmet is his team-mate's
    expect(helmetOf({ ...fox, name: 'Kowandoh Badu', number: '44' }, [{ ...cars[0], driver: 'Someone Long Gone' }]).left).toBe('l'); // an old name left in the file
    expect(helmetOf({ team: 'New Team', league: 'L1', number: '1' }).left).toBe('/helmets/plain-l.webp?v=2');
  });
  it('uses the helmet from the team they are with now, and only then one from a team before', () => {
    const car = (team: string, h: string, o = {}) => ({ id: team, league: 'L2', team, number: '9', kind: 'season', helmet: [h, h, h], driver: 'James Knox', updated: '2026-12-01', ...o }) as any;
    const old = car('Old Team', 'old'), older = car('Older Team', 'older', { updated: '2026-11-01' }), who = { name: 'James Knox', team: 'New Team', league: 'L2', number: '9' };
    expect(helmetOf(who, [older, old]).left).toBe('old'); // nothing sent in yet: the last one he had
    expect(helmetOf(who, [old, car('New Team', 'none', { helmet: undefined })]).left).toBe('old'); // a livery, but no helmet in it
    expect(helmetOf(who, [old, car('New Team', 'new')]).left).toBe('new');
    expect(helmetOf(who, [old, car('New Team', 'new', { driver: undefined })]).left).toBe('new'); // the new car's skin has no name in it
    expect(helmetOf(who, [old, car('New Team', 'mate', { driver: 'Kowandoh Badu' })]).left).toBe('old'); // the new car's helmet is a team-mate's
  });
  it('knows the ones added by hand, until a livery brings one', () => {
    const jaap = { name: 'Jaap Wagenvoort', team: 'Inforward Racing', league: 'L1', number: '1' }, h = helmetOf(jaap, []);
    expect(h.own).toBe(true); for (const f of [h.left, h.right, h.small]) expect(existsSync(`public${f}`), f).toBe(true);
    expect(helmetOf(jaap, [{ id: 'x', league: 'L1', team: 'Inforward Racing', number: '1', kind: 'season', helmet: ['n', 'n', 'n'], driver: 'Jaap Wagenvoort', updated: '2027-01-01' }] as any).left).toBe('n');
  });
  it("shows Arda Simsek's own helmet until one comes in with his livery", () => {
    const h = helmetOf({ name: 'Arda Simsek', team: '888 Vauxhall', league: 'L1', number: '6' });
    expect(h.own).toBe(true); for (const f of [h.left, h.right, h.small]) expect(existsSync(`public${f}`), f).toBe(true);
    expect(helmetOf({ name: 'Angel Arevalo', team: '888 Vauxhall', league: 'L1', number: '8' }).left).toContain('888-vauxhall-8');
  });
  it('has every picture it points at', () => {
    for (const c of garage.cars as any[]) for (const h of c.helmet ?? []) if (h.startsWith('/')) expect(existsSync(`public${h}`), h).toBe(true);
  });
});
