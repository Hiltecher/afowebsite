import { describe, expect, it } from 'vitest';
import { foul } from '../src/lib/hub/clean';
import { BACK, BOSS_SITUATIONS } from '../src/lib/hub/owners';
import { SITUATIONS } from '../src/lib/hub/questions';
import contracts from '../src/data/contracts.json';
import signups from '../src/data/drivers.json';

const dirty = (rot: string) => rot.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 84) % 26) + 97));
describe('words that are not printed', () => {
  it('swearing, also when it is dressed up', () => { for (const t of ['fuvg', 'fu1g', 's h p x bss', 's.h.p.x', 'shhhhpx', 'o!gpu', 'abg n shpxvat punapr', 'xnaxre', 'xhejn', 'fpurvffr', 'ZREQN'.toLowerCase()]) expect(foul(`We were ${dirty(t)} today`), t).toBeTruthy(); });
  it('and shortened', () => { for (const t of ['sx bss', 'sxa', 'sxvat']) expect(foul(`Kindly ${dirty(t)}`), t).toBeTruthy(); });
  it('leaves ordinary words alone', () => { for (const t of ['A classic pass into the cockpit, and the car got better.', 'We assume the title is out of reach.', 'Essex, Sussex, Scunthorpe and Fukuoka', 'It was a flattering analysis of the bass player', 'I am so happy. A B C, 1 2 3.', 'Pakistan and the big picture', 'What a therapist would say about sixteenth at Silverstone']) expect(foul(t), t).toBeUndefined(); });
  it('none of our own lines, and no driver or team', () => {
    for (const s of [...SITUATIONS, ...BOSS_SITUATIONS, ...Object.values(BACK)]) for (const l of s.lines) for (const t of l) expect(foul(t), t).toBeUndefined();
    for (const n of [...contracts.contracts.flatMap((c) => [c.driver, c.team]), ...signups.drivers.map((d) => d.name)]) expect(foul(n), n).toBeUndefined();
  });
  it('a name is never a swear word', () => { const n = `${dirty('Qvpx'.toLowerCase())} Jones`; expect(foul(`Well done ${n}`)).toBeTruthy(); expect(foul(`Well done ${n}`, [n])).toBeUndefined(); });
});
