import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { teamColors } from '../src/data/season5.json';
import { aLeads, callFront, light } from '../src/lib/shadow';
import { rivalOf } from '../src/lib/suits';

describe('two rivals on a poster', () => {
  it('puts the one with the upper hand in front: this season, then all time, then the championship', () => {
    expect(aLeads({ a: 3, b: 4 }, { a: 20, b: 5 })).toBe(false);
    expect(aLeads({ a: 3, b: 3 }, { a: 5, b: 29 })).toBe(false);
    expect(aLeads({ a: 3, b: 3 }, { a: 3, b: 3 }, { a: 7, b: 2 })).toBe(false);
    expect(aLeads({ a: 0, b: 0 })).toBe(true);
  });
  it('gives the one behind more light the closer it gets', () => {
    expect([light({ a: 4, b: 0 }), light({ a: 1, b: 4 }), light({ a: 3, b: 3 }), light({ a: 0, b: 0 })]).toEqual([0, .25, 1, 1]);
  });
  it('on a call-out, the one called out is in front, then whoever has the belt, then the winner', () => {
    const c = { a: { key: 'x' }, b: { key: 'y' } };
    expect([callFront(c), callFront({ ...c, holds: 'x' }), callFront({ ...c, holds: 'z' }), callFront({ ...c, holds: 'x', winner: 'y' })]).toEqual(['b', 'a', 'b', 'b']);
  });
  it('has every pose for every team, and turns the body less when a helmet has no picture from behind', () => {
    const h = { left: 'l', right: 'r', small: 's', own: true };
    for (const team of Object.keys(teamColors)) for (const back of [undefined, 'b']) { const p = rivalOf({ name: 'A Reserve', team, league: 'L1' }, { ...h, back }); for (const f of [p.front[0], p.back[0]]) expect(existsSync(`public${f}`), f).toBe(true); expect(p.back[1]).toBe(back ?? 'r'); expect(p.aside).toBe(!back); }
  });
});
