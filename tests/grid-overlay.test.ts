import { describe, expect, it } from 'vitest';
import { key, pretend, rowsOf, slots, usable, type GridData, type GridTeam } from '../src/lib/overlay/grid';

const suit = Object.fromEntries(['crossed', 'one', 'fist', 'relaxed', 'hips', 'thumb', 'gloves'].map((p) => [p, `s-${p}`]));
const team = (name: string, cars: GridTeam['cars']): GridTeam => ({ name, color: '#123456', ink: false, filter: '', suit, lid: { left: 'pl', right: 'pr' }, cars });
const A = team('Alpha', [{ no: '7', top: 'a7', who: 'ann one' }, { no: '8', top: 'a8', who: 'gone driver' }, { no: '8', top: 'a8-xmas', who: '', rounds: [7] }]), B = team('Beta', [{ no: '4', top: 'b4', who: '' }]);
const data: GridData = { teams: { alpha: A, 'alpha sim': A, beta: B }, round: 7, track: 'X', demo: { L1: [{ name: 'Ann One', team: 'Alpha' }, { name: 'Bob Two', team: 'Alpha' }, { name: 'Cat Three', team: 'Beta' }], L2: [] },
  drivers: { 'ann one': { name: 'Ann Öne', no: '7', lid: { left: 'al', right: 'ar', front: 'af' } }, 'cat three': { name: 'Cat Three', no: '4', suit: { ...suit, relaxed: 'own' }, at: 'beta' } } };
const e = (name: string, team: string, best: number | null) => ({ name, team, no: null, best });

describe('the starting grid for the stream', () => {
  const q = { round: 7, order: [e('Cat Three', 'Beta', 70000), e('Ann One', 'Alpha Sim', 70250), e('Bob Two', 'Alpha', 71000), e('Marshal', 'Race Control', null), e('Guest', 'Nobody', 72000), e('Dan', 'Beta', null)] };
  it('puts everyone in qualifying order with gaps to pole, and leaves Race Control out', () => {
    const s = slots(q, data, 'L1'); expect(s.map((x) => [x.pos, x.name, x.team, x.gap])).toEqual([[1, 'Cat Three', 'Beta', null], [2, 'Ann Öne', 'Alpha', 250], [3, 'Bob Two', 'Alpha', 1000], [4, 'Guest', 'Nobody', 2000], [5, 'Dan', 'Beta', null]]);
    expect(rowsOf(s).map((r) => r.length)).toEqual([2, 2, 1]);
  });
  it('gives each driver a car of his team, the special one in its own round only', () => {
    const cars = (round: number) => slots({ ...q, round }, data, 'L1').map((x) => x.car); expect(cars(7)).toEqual(['b4', 'a7', 'a8-xmas', '', 'b4']); expect(cars(8)).toEqual(['b4', 'a7', 'a8', '', 'b4']);
  });
  it('only faces the camera with a helmet that was drawn from the front, and looks to the middle otherwise', () => {
    const s = slots(q, data, 'L1'); expect([s[0].pose, s[0].suit, s[0].lid]).toEqual(['relaxed', 'own', 'pr']); expect(['hips', 'thumb', 'gloves']).toContain(s[3].pose); expect(s[3].suit).toMatch(/^\/drivers\/afo-l1-/); expect(s[1].lid).toMatch(/^a[lf]$/);
  });
  it('shows nothing without a time, or from another race night', () => {
    const now = 1e12, r = { ...pretend(data, 'L1'), at: now }; expect(usable(r, now)).toBe(true); expect(usable({ ...r, at: now - 13 * 3600_000 }, now)).toBe(false); expect(usable({ ...r, order: [e('A', 'B', null)] }, now)).toBe(false); expect(usable(null, now)).toBe(false); expect(key("Martijn van 't Land")).toBe('martijn van t land');
  });
});
