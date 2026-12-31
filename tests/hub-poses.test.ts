import { describe, expect, it } from 'vitest';
import { lookOf, stand } from '../src/lib/hub/poses';

const seeds = Array.from({ length: 200 }, (_, i) => `q-${i}`);
describe('the photo that goes with a post', () => {
  it('never cheers when it went badly', () => {
    for (const kind of ['quiet', 'beaten', 'left', 'broken']) for (const tone of [-2, 0, 2]) for (const s of seeds) expect(['gloves', 'relaxed', 'crossed']).toContain(stand(lookOf({ kind, tone }), s));
  });
  it('a win and a tough answer look different from a calm one', () => { expect(lookOf({ kind: 'win', tone: -2 })).toBe('win'); expect(lookOf({ kind: 'after', tone: 2 })).toBe('bold'); expect(lookOf({ kind: 'after', tone: -1 })).toBe('calm'); expect(lookOf({})).toBe('calm'); });
  it('the same post always gets the same photo, and different posts get different ones', () => { expect(stand('calm', 'q-1')).toBe(stand('calm', 'q-1')); expect(new Set(seeds.map((s) => stand('calm', s))).size).toBe(4); });
  it('beside the words he keeps his arms in, and only looks where his helmet has been drawn from', () => {
    for (const s of seeds) { expect(['one', 'fist', 'thumb', 'shadow', 'aside']).not.toContain(stand('win', s, { narrow: true })); expect(stand('bold', s, { can: (p) => p !== 'crossed' && p !== 'one' })).toBe('hips'); }
  });
});
