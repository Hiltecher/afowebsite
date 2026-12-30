import { describe, expect, it } from 'vitest';
import { lidId, movesFor, NAMES, suitId } from '../src/lib/overlay/moves';
import { key, names, nth, onBlack, pretend, rowsOf, slots, usable, type GridData, type GridTeam } from '../src/lib/overlay/grid';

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
  it('writes positions and names the way they are said', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 24].map((n) => n + nth(n)).join(' ')).toBe('1st 2nd 3rd 4th 11th 12th 13th 21st 22nd 23rd 24th');
    expect([names('Mike van Doorn'), names("Martijn van 't Land"), names('Tonio')]).toEqual([{ first: 'Mike', last: 'van Doorn' }, { first: 'Martijn', last: "van 't Land" }, { first: '', last: 'Tonio' }]);
  });
  it('lightens a dark team colour until it can be read on black, and leaves the others', () => {
    expect(onBlack('#ff9900')).toBe('#ff9900'); expect(onBlack('#000014')).toBe('#ffffff'); expect(onBlack('#003380')).not.toBe('#003380');
  });
  it('never lets two side by side move alike', () => {
    const names = Array.from({ length: 60 }, (_, i) => `d${i}`), S = Object.fromEntries(Object.keys(suit).map((p) => [p, `/drivers/team-alpha-${p}.webp`])), same = names.filter((n) => movesFor(n)[0] === 'hear').slice(0, 4); expect(same.length).toBe(4);
    const lid = (n: string) => ({ left: `/helmets/${n}-l.webp`, right: `/helmets/${n}-r.webp` }), d = (films: string[]): GridData => ({ ...data, films, teams: { alpha: { ...A, suit: S } }, drivers: Object.fromEntries(same.map((n) => [n, { name: n, no: '', lid: lid(n) }])) }), body = NAMES.map((m) => `team-alpha-${m}`), order = { round: 7, order: same.map((n, i) => e(n, 'Alpha', 70000 + i)) };
    const all = slots(order, d([...body, ...same.flatMap((n) => movesFor(n).map((m) => `${n}-${m}`))]), 'L1').map((x) => x.film?.move); expect(all).toEqual(['hear', movesFor(same[1])[1], 'hear', movesFor(same[3])[1]]);
    expect(slots(order, d([...body, ...same.map((n) => `${n}-hear`), `${same[0]}-${movesFor(same[0])[1]}`]), 'L1').map((x) => x.film?.move)).toEqual([movesFor(same[0])[1], 'hear', 'hear', undefined]);
    for (const n of names) { const [a, b] = movesFor(n); expect(a).not.toBe(b); }
  });
  it('plays a film only when both the suit and the helmet have been filmed', () => {
    expect([lidId('/helmets/kv-group-7-9de843eb-l.webp'), lidId('/helmets/plain-vsdda-l.webp?v=2'), lidId('https://files.afoleague.uk/pics/0795d019-1B4itPGcOnuN.webp'), suitId('/drivers/team-kv-group-crossed.webp'), suitId('https://files.afoleague.uk/pics/x-crossed.webp')]).toEqual(['kv-group-7-9de843eb', 'plain-vsdda', '0795d019-1b4itpgconun', 'team-kv-group', '']);
    const S = Object.fromEntries(Object.keys(suit).map((p) => [p, `/drivers/team-alpha-${p}.webp`])), lid = { left: '/helmets/ann-l.webp', right: '/helmets/ann-r.webp', front: '/helmets/ann-f.webp' }, m = movesFor('ann')[0];
    const d = (films: string[]): GridData => ({ ...data, films, teams: { alpha: { ...A, suit: S } }, drivers: { 'ann one': { name: 'Ann One', no: '7', lid } } }), one = { round: 7, order: [e('Ann One', 'Alpha', 70000)] };
    expect(slots(one, d([`team-alpha-${m}`, `ann-${m}`]), 'L1')[0].film).toEqual({ body: `/overlay/move/team-alpha-${m}.webm`, lid: `/overlay/move/ann-${m}.webm`, move: m }); expect(slots(one, d([`team-alpha-${m}`]), 'L1')[0].film).toBeUndefined();
  });
});
