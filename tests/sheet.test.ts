import { describe, expect, it } from 'vitest';
import { parseCsv, ranked, roundColumns, table, norm, slug, fail } from '../src/lib/sheet';

// Trimmed copies of the real workbook layouts: if the sheet's structure changes, these tests are the first to say so.
const STANDINGS = `A F O   D R I V E R S '   S T A N D I N G S,,,,,,
,,,,,,
POS,DRIVER,R1 Bahrain 🇧🇭,R2 Miami 🇺🇸,,TOTAL
,,FEATURE,SPRINT 1,SPRINT 2,
1,Nico Zeilinger,20.0,,,20.0
2,Andy Park,16.0,,,16.0
11,Jaap Wagenvoort,,,,0.0
,,,,,
`;

describe('parseCsv', () => {
  it('handles quoted commas, escaped quotes and CRLF', () => {
    expect(parseCsv('a,"b,c","d ""x"""\r\n1,2,3')).toEqual([['a', 'b,c', 'd "x"'], ['1', '2', '3']]);
  });
  it('keeps newlines inside quoted cells (entry-list team labels)', () => {
    expect(parseCsv('x,"Maier GP\n(Doruk Maier)",y')[0][1]).toBe('Maier GP\n(Doruk Maier)');
  });
});

describe('ranked / roundColumns', () => {
  const rows = parseCsv(STANDINGS);
  const S = ranked(rows)!;
  it('finds the POS header, TOTAL column and ranked rows only', () => {
    expect(S.total).toBe(5);
    expect(S.body.map((r) => r[1])).toEqual(['Nico Zeilinger', 'Andy Park', 'Jaap Wagenvoort']);
  });
  it('groups session columns under their round, sprint rounds spanning two', () => {
    const rc = roundColumns(S.header, S.total);
    expect(rc).toEqual([
      { round: 1, track: 'Bahrain', cols: [2] },
      { round: 2, track: 'Miami', cols: [3, 4] },
    ]);
  });
  it('returns null when the layout is not a standings table', () => {
    expect(ranked([['nope', 'x']])).toBeNull();
    expect(ranked([['POS', 'DRIVER', 'R1 Bahrain']])).toBeNull(); // no TOTAL column
  });
});

describe('table', () => {
  const rows = parseCsv('title,,\nDRIVER,LEAGUE,CAR #\nAngel Arevalo,L1,8\n,,\n');
  it('reads rows by header name and skips blank rows', () => {
    const t = table(rows, 'DRIVER')!;
    expect(t).toHaveLength(1);
    expect(t[0]('CAR #')).toBe('8');
    expect(t[0]('MISSING')).toBe('');
  });
  it('returns null for a missing header (and does not throw outside strict mode)', () => {
    expect(table(rows, 'TEAM')).toBeNull();
  });
});

describe('fail', () => {
  it('returns null normally and throws when SHEET_STRICT=1', () => {
    expect(fail('x')).toBeNull();
    process.env.SHEET_STRICT = '1';
    try { expect(() => fail('x')).toThrow('[sheet] x'); } finally { delete process.env.SHEET_STRICT; }
  });
});

describe('name matching', () => {
  it('normalises accents, case and punctuation', () => {
    expect(norm("Martijn Van't Land")).toBe(norm("Martijn van't Land"));
    expect(slug('Talut Çiftçi')).toBe('talut-ciftci');
    expect(slug('Jannes Störmer')).toBe('jannes-stormer');
  });
});
