import { describe, expect, it } from 'vitest';
import { code, lay, settle, tally } from '../src/lib/careers';
import { carOf, helmetOf } from '../src/lib/helmets';
import garage from '../src/data/garage.json';
import { existsSync } from 'node:fs';
import type { TeamRace } from '../src/lib/sheet';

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
    expect(lay(log, 4, 'L1', pick, shape)).toEqual([{ code: 'AUS', cells: [{ mark: 2, label: 'Round 1 R1 🇦🇺 FEATURE' }] }]);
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

describe('helmets', () => {
  const mano = { name: 'Mano Manikandan', team: 'Northstar Racing', league: 'L2', number: '81' };
  it('gives a driver the helmet from their own car', () => {
    expect(carOf(mano)?.id).toBe('northstar-racing-81');
    expect(helmetOf(mano)).toMatchObject({ own: true, left: expect.stringMatching(/northstar-racing-81-\w+-l\.webp$/) });
  });
  it('follows the driver, and otherwise falls back to a plain one in team colours', () => {
    expect(helmetOf({ team: 'FOX eSports', league: 'L1', number: '31' })).toEqual({ left: '/helmets/plain-fox-esports-l.webp?v=2', right: '/helmets/plain-fox-esports-r.webp?v=2', small: '/helmets/plain-fox-esports-s.webp?v=2', own: false });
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
