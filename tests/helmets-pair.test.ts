import { describe, expect, it } from 'vitest';
import { pairOf, surname } from '../src/lib/helmets';

describe('the two drivers a team is shown with', () => {
  const d = (name: string, status: string, pos?: number) => ({ name, number: '', status, pos });
  it('puts race drivers before reserves, and whoever has raced before whoever has not', () => {
    const team = { name: 'Nobody GP', league: 'L1', drivers: [d('A Reserve', 'Reserve', 1), d('B New', 'Main'), d('C First', 'Main', 4), d('D Second', 'Main', 9)] };
    expect(pairOf(team, (x) => x.pos !== undefined).map((x) => x.d.name)).toEqual(['C First', 'D Second']);
    expect(pairOf(team, (x) => x.pos !== undefined, ['b new', 'a reserve']).map((x) => x.d.name)).toEqual(['A Reserve', 'B New']); // whoever has the contract now
    expect(pairOf({ ...team, drivers: [] }, () => true)).toEqual([]);
  });
  it('keeps the particles of a surname', () => {
    expect(["Martijn van 't Land", "Martijn Van't Land", 'Arda Simsek', 'Mike van Doorn', 'Nico Zeilinger', 'Prince'].map(surname)).toEqual(["van 't Land", "Van't Land", 'Simsek', 'van Doorn', 'Zeilinger', 'Prince']);
  });
});
