import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { POSES, poseOf, suitOf } from '../src/lib/suits';
import { slug, teamColors } from '../src/lib/sheet';

describe('the driver in his race suit', () => {
  it('gives a driver the same pose every time, however his name is written', () => {
    expect(poseOf('Nico Zeilinger')).toBe(poseOf('nico  zeilinger'));
    expect(Object.keys(POSES)).toContain(poseOf('Ryan Hawk'));
  });
  it('spreads the poses out, and only looks at the camera with a helmet drawn from the front', () => {
    const names = Array.from({ length: 200 }, (_, i) => `Driver ${i}`);
    expect(new Set(names.map((n) => poseOf(n))).size).toBe(Object.keys(POSES).length);
    expect(names.every((n) => POSES[poseOf(n, false)].head !== 'front')).toBe(true);
  });
  it('has a picture of every team in every pose', () => {
    for (const team of Object.keys(teamColors)) for (const pose of Object.keys(POSES)) expect(suitOf({ name: 'A Reserve', team, league: 'L1' }, pose), `${team} ${pose}`).toBe(`/drivers/team-${slug(team)}-${pose}.webp`);
    for (const l of ['l1', 'l2']) for (const pose of Object.keys(POSES)) expect(existsSync(`public/drivers/afo-${l}-${pose}.webp`)).toBe(true);
  });
  it('puts a driver with no team, or a team nobody has drawn yet, in the league suit', () => {
    expect(suitOf({ name: 'New Driver', team: '', league: 'L2' }, 'relaxed')).toBe('/drivers/afo-l2-relaxed.webp');
    expect(suitOf({ name: 'New Driver', team: 'Brand New Racing', league: 'L1' }, 'relaxed')).toBe('/drivers/afo-l1-relaxed.webp');
  });
  it('only gives a driver the suit with his name on it at the team it was made for', () => {
    expect(suitOf({ name: 'Mason Clark', team: 'SKY CLAN eSPORTS', league: 'L1' }, 'relaxed')).toBe('/drivers/mason-clark-relaxed.webp');
    expect(suitOf({ name: 'Mason Clark', team: 'KV Group', league: 'L1' }, 'relaxed')).toBe('/drivers/team-kv-group-relaxed.webp');
  });
});
