// The loopholes closed by the 21 Dec 2026 rulebook revision (3.7 Sparks Law, 3.9 league eligibility, 3.10).
// Each test is one way someone could try to get round the rules; if a later change reopens it, a test fails.
import { describe, it, expect } from 'vitest';
import { check, vagueClause, leagueOneRounds, type Contract, type Rules, type Start } from '../src/lib/contract-rules';
import { startsFromResults, parseCsv } from '../src/lib/starts';
import { eligibilityLines } from '../contracts-bot/src/bot';
import rulesJson from '../src/data/contract-rules.json';
import season from '../src/data/season5.json';

const rules = rulesJson as unknown as Rules;
const races = (season.calendar as any[]).filter((c) => c.type === 'race').map((c) => ({ round: c.round, date: c.date, track: c.track }));
const S = 5;
let n = 0;
const k = (c: Partial<Contract> & Pick<Contract, 'driver' | 'team' | 'league' | 'role' | 'signed'>): Contract =>
  ({ id: `t-${++n}`, until: c.rounds ? undefined : 5, clause: null, status: 'active', ...c }) as Contract;
const sign = (book: Contract[], c: Partial<Contract> & Pick<Contract, 'driver' | 'team' | 'league' | 'role' | 'signed'>, starts: Start[] = []) =>
  check({ kind: 'sign', contract: { until: c.rounds ? undefined : 5, clause: 'A move to a League 1 team', ...c } as any }, book, rules, races, S, {}, starts);
const l1 = (driver: string, ...rounds: number[]): Start[] => rounds.map((round) => ({ league: 'L1', round, driver }));
const l2 = (driver: string, ...rounds: number[]): Start[] => rounds.map((round) => ({ league: 'L2', round, driver }));

describe('Sparks Law (3.7): same league only', () => {
  const broke = k({ driver: 'Ana', team: 'Vega Sport GP', league: 'L1', role: 'main', signed: '2026-10-01', status: 'ended', ended: '2026-12-01', endedBy: 'mutual' });

  it('applies to a move within the same league after Round 3', () => {
    expect(sign([broke], { driver: 'Ana', team: 'KV Group', league: 'L1', role: 'reserve', signed: '2026-12-02' }).gardeningLeave).toEqual([4]);
  });

  it('does not apply to a move to the other league (3.7.7)', () => {
    expect(sign([broke], { driver: 'Ana', team: 'Clark 7 Motorsport', league: 'L2', role: 'main', signed: '2026-12-02' }).gardeningLeave).toBeUndefined();
  });

  it('closes the league hop: L1 Team A, then League 2, then L1 Team B still sits out (3.9.6)', () => {
    const hop = k({ driver: 'Ana', team: 'Clark 7 Motorsport', league: 'L2', role: 'main', signed: '2026-12-02', status: 'ended', ended: '2026-12-06', endedBy: 'mutual' });
    const v = sign([broke, hop], { driver: 'Ana', team: 'KV Group', league: 'L1', role: 'main', signed: '2026-12-07' });
    expect(v.gardeningLeave).toEqual([5]);
    expect(v.warnings.join(' ')).toMatch(/broke his contract with Vega Sport GP/);
  });

  it('closes the league hop the other way round too (L2, then L1, then another L2 team)', () => {
    const a = k({ driver: 'Bo', team: 'Maier GP', league: 'L2', role: 'main', signed: '2026-10-01', status: 'ended', ended: '2026-12-01', endedBy: 'driver' });
    const b = k({ driver: 'Bo', team: 'Banked GP', league: 'L1', role: 'one-off', rounds: [4], signed: '2026-12-02' });
    expect(sign([a, b], { driver: 'Bo', team: 'Clark 7 Motorsport', league: 'L2', role: 'main', signed: '2026-12-06' }).gardeningLeave).toEqual([5]);
  });

  it('does not apply when the driver goes back to the team he left', () => {
    expect(sign([broke], { driver: 'Ana', team: 'Vega Sport GP', league: 'L1', role: 'main', signed: '2026-12-02' }).gardeningLeave).toBeUndefined();
  });

  it('does not apply when the team let the driver go, or a release clause was met (3.7.5)', () => {
    for (const endedBy of ['team', 'clause'] as const) {
      const c = { ...broke, endedBy };
      expect(sign([c], { driver: 'Ana', team: 'KV Group', league: 'L1', role: 'main', signed: '2026-12-02' }).gardeningLeave).toBeUndefined();
    }
  });

  it('treats a "mutual release" or a driver-requested release as breaking the contract (3.7.5)', () => {
    for (const endedBy of ['mutual', 'driver'] as const)
      expect(sign([{ ...broke, endedBy }], { driver: 'Ana', team: 'KV Group', league: 'L1', role: 'main', signed: '2026-12-02' }).gardeningLeave).toEqual([4]);
  });

  it('counts an older record with no "who ended it" as broken, and says so for the board', () => {
    const old = { ...broke, endedBy: undefined, endReason: 'Released' };
    const v = sign([old], { driver: 'Ana', team: 'KV Group', league: 'L1', role: 'main', signed: '2026-12-02' });
    expect(v.gardeningLeave).toEqual([4]);
    expect(v.warnings.join(' ')).toMatch(/no record of who ended it/);
  });

  it('closes the one-off dodge: a one-off after a break triggers it, and cannot cover the banned round (3.7.4)', () => {
    const r4 = sign([broke], { driver: 'Ana', team: 'KV Group', league: 'L1', role: 'one-off', rounds: [4], signed: '2026-12-02' });
    expect(r4.ok).toBe(false);
    expect(r4.errors.join(' ')).toMatch(/gardening leave for Round 4/);
    const r5 = sign([broke], { driver: 'Ana', team: 'KV Group', league: 'L1', role: 'one-off', rounds: [5], signed: '2026-12-02' });
    expect(r5.ok).toBe(true);
    expect(r5.gardeningLeave).toEqual([4]);
  });

  it('does not punish the same break twice once the leave has been served', () => {
    const served = k({ driver: 'Ana', team: 'KV Group', league: 'L1', role: 'main', signed: '2026-12-02', gardeningLeave: [4], status: 'ended', ended: '2026-12-13', endedBy: 'team' });
    expect(sign([broke, served], { driver: 'Ana', team: 'Manthex', league: 'L1', role: 'main', signed: '2026-12-14' }).gardeningLeave).toBeUndefined();
    // ...but breaking the new contract is a new break.
    const again = { ...served, endedBy: 'driver' as const };
    expect(sign([broke, again], { driver: 'Ana', team: 'Manthex', league: 'L1', role: 'main', signed: '2026-12-14' }).gardeningLeave).toEqual([6]);
  });

  it('does not apply before Round 3 has concluded', () => {
    const early = { ...broke, ended: '2026-11-15' };
    expect(sign([early], { driver: 'Ana', team: 'KV Group', league: 'L1', role: 'main', signed: '2026-11-16' }).gardeningLeave).toBeUndefined();
  });
});

describe('one-offs (3.7.4)', () => {
  const one = (r: number) => k({ driver: 'Cy', team: 'Aeron Maserati CF', league: 'L1', role: 'one-off', rounds: [r], signed: '2026-11-01' });
  it('lets a team use the same stand-in as often as it needs (2-per-team limit dropped in v2.5)', () => {
    const v = sign([one(1), one(2), one(3), one(4), one(5)], { driver: 'Cy', team: 'Aeron Maserati CF', league: 'L1', role: 'one-off', rounds: [7], signed: '2026-12-21' });
    expect(v.errors).toEqual([]);
    expect(v.gardeningLeave).toBeUndefined();
  });
});

describe('league eligibility (3.9): one-way system and the 5-round League 1 limit', () => {
  const l2main = k({ driver: 'Dee', team: 'Maier GP', league: 'L2', role: 'main', signed: '2026-10-01' });

  it('lets a League 2 main driver reserve in League 1 and counts his rounds', () => {
    const v = sign([l2main], { driver: 'Dee', team: 'Banked GP', league: 'L1', role: 'reserve', signed: '2026-12-21' }, l1('Dee', 1, 2));
    expect(v.ok).toBe(true);
    expect(v.warnings.join(' ')).toMatch(/used 2 of the 5 League 1 rounds/);
  });

  it('blocks a sixth League 1 round', () => {
    const v = sign([l2main], { driver: 'Dee', team: 'Banked GP', league: 'L1', role: 'reserve', signed: '2026-12-21' }, l1('Dee', 1, 2, 3, 4, 5));
    expect(v.errors.join(' ')).toMatch(/already raced 5 League 1 rounds.*the most allowed \(3\.9\.3\)/);
  });

  it('blocks a loan or one-off that would go past the limit', () => {
    const v = sign([l2main], { driver: 'Dee', team: 'Banked GP', league: 'L1', role: 'loan', loanFrom: 'Maier GP', rounds: [7, 8], signed: '2026-12-21' }, l1('Dee', 1, 2, 3, 4));
    expect(v.errors.join(' ')).toMatch(/past the 5 allowed/);
  });

  it('counts a "round" once, however many races it had (sprint rounds count as one, 3.9.4)', () => {
    expect(leagueOneRounds({ driver: 'Dee' }, [...l1('Dee', 4), ...l1('Dee', 4)], [l2main], races, S)).toEqual([4]);
  });

  it('closes the reset: releasing and re-signing does not give 5 more rounds (counted per season)', () => {
    const before = k({ driver: 'Dee', team: 'Maier GP', league: 'L2', role: 'main', signed: '2026-10-01', status: 'ended', ended: '2026-12-13', endedBy: 'team' });
    const again = k({ driver: 'Dee', team: 'Maier GP', league: 'L2', role: 'main', signed: '2026-12-14' });
    const v = sign([before, again], { driver: 'Dee', team: 'Banked GP', league: 'L1', role: 'reserve', signed: '2026-12-21' }, l1('Dee', 1, 2, 3, 4, 5));
    expect(v.ok).toBe(false);
  });

  it('closes the fake reserve: 6+ League 1 rounds as a "reserve" means no League 2 this season', () => {
    const res = k({ driver: 'Eve', team: 'FOX eSports', league: 'L1', role: 'reserve', signed: '2026-10-01' });
    const v = sign([res], { driver: 'Eve', team: 'Clark 7 Motorsport', league: 'L2', role: 'reserve', signed: '2026-12-21' }, l1('Eve', 1, 2, 3, 4, 5, 6));
    expect(v.errors.join(' ')).toMatch(/can't race in League 2 this season/);
    // and once he races in League 2, his League 1 reserve rounds count against the limit
    const back = sign([res], { driver: 'Eve', team: 'Banked GP', league: 'L1', role: 'one-off', rounds: [7], signed: '2026-12-21' }, [...l1('Eve', 1, 2, 3, 4, 5), ...l2('Eve', 6)]);
    expect(back.ok).toBe(false);
  });

  it('lets a League 1 reserve who has never been a main sign as a League 2 main', () => {
    const res = k({ driver: 'Fin', team: 'FOX eSports', league: 'L1', role: 'reserve', signed: '2026-10-01' });
    expect(sign([res], { driver: 'Fin', team: 'Clark 7 Motorsport', league: 'L2', role: 'main', signed: '2026-12-21' }, l1('Fin', 1, 2)).ok).toBe(true);
  });

  it('lets a League 1 reserve race in League 2 in any role while keeping his League 1 contract (3.9.5)', () => {
    const res = k({ driver: 'Fin', team: 'FOX eSports', league: 'L1', role: 'reserve', signed: '2026-10-01' });
    for (const role of ['main', 'reserve', 'one-off'] as const)
      expect(sign([res], { driver: 'Fin', team: 'Clark 7 Motorsport', league: 'L2', role, signed: '2026-12-21', ...(role === 'one-off' ? { rounds: [7] } : {}) }, l1('Fin', 1, 2)).errors).toEqual([]);
  });

  it('does not count rounds raced as a League 1 main driver (3.9.5)', () => {
    const main = k({ driver: 'Gus', team: 'Inforward Racing', league: 'L1', role: 'main', signed: '2026-10-01', status: 'ended', ended: '2026-12-13', endedBy: 'team' });
    expect(leagueOneRounds({ driver: 'Gus' }, l1('Gus', 1, 2, 3, 4, 5, 6), [main], races, S)).toEqual([6]);
    expect(sign([main], { driver: 'Gus', team: 'Clark 7 Motorsport', league: 'L2', role: 'main', signed: '2026-12-14' }, l1('Gus', 1, 2, 3, 4, 5)).ok).toBe(true);
  });

  it('blocks a League 1 main driver from League 2 in any role, including one-offs and loans (3.9.2)', () => {
    const main = k({ driver: 'Hal', team: 'KV Group', league: 'L1', role: 'main', signed: '2026-10-01' });
    for (const role of ['main', 'reserve', 'one-off', 'loan'] as const) {
      const v = sign([main], { driver: 'Hal', team: 'Clark 7 Motorsport', league: 'L2', role, signed: '2026-12-21', ...(role === 'one-off' || role === 'loan' ? { rounds: [7], loanFrom: 'Maier GP' } : {}) });
      expect(v.errors.join(' ')).toMatch(/League 1 main driver and also drive in League 2/);
    }
  });

  it('makes a League 2 main end his League 2 contract before becoming a League 1 main (3.9.1)', () => {
    expect(sign([l2main], { driver: 'Dee', team: 'KV Group', league: 'L1', role: 'main', signed: '2026-12-21' }).errors.join(' ')).toMatch(/League 1 main driver and also drive in League 2/);
  });

  it('warns the board when the results could not be read', () => {
    const v = check({ kind: 'sign', contract: { driver: 'Dee', team: 'Banked GP', league: 'L1', role: 'reserve', signed: '2026-12-21', until: 5, clause: null } }, [l2main], rules, races, S);
    expect(v.warnings.join(' ')).toMatch(/5-round League 1 limit \(3\.9\.3\) wasn't checked/);
  });
});

describe('release clauses (3.7.5, 3.7.6)', () => {
  const rel = (clause: string | null, by: 'team' | 'driver' | 'mutual' | 'clause') => {
    const c = k({ driver: 'Ivo', team: 'Mantis GP', league: 'L2', role: 'main', signed: '2026-10-01', clause });
    return check({ kind: 'release', contractId: c.id, date: '2026-12-21', reason: 'x', byTeam: by === 'team', by }, [c], rules, races, S);
  };
  it('only accepts a release clause that names a specific event', () => {
    expect(rel('Mutual agreement', 'clause').errors.join(' ')).toMatch(/doesn't name a specific event/);
    expect(rel('Whenever the driver wants', 'clause').ok).toBe(false);
    expect(rel(null, 'clause').errors.join(' ')).toMatch(/no release clause/);
    const ok = rel('A move to a League 1 team', 'clause');
    expect(ok.ok).toBe(true);
    expect(ok.warnings.join(' ')).toMatch(/check its condition has actually been met/);
  });
  it('tells the board a driver or mutual release counts as breaking the contract', () => {
    expect(rel(null, 'mutual').warnings.join(' ')).toMatch(/counts as breaking the contract/);
    expect(rel(null, 'team').warnings).toEqual([]);
  });
  it('recognises vague clauses, including "or" combinations', () => {
    expect(vagueClause('Mutual agreement')).toBe(true);
    expect(vagueClause('any time')).toBe(true);
    expect(vagueClause('none')).toBe(true);
    expect(vagueClause('Mutual agreement or poor performance')).toBe(false);
    expect(vagueClause('A move to a League 1 team')).toBe(false);
  });
});

describe('results feed and eligibility check', () => {
  const csv = [
    'DRIVER,TEAM,R1 Bahrain 🇧🇭,R2 Miami,,R3 Istanbul',
    ',,FEATURE,SPRINT 1,SPRINT 2,FEATURE',
    'Dee,Banked GP,3,,DNF,',
    'Kim,KV Group,1,2,1,1',
  ].join('\n');
  it('reads starts from a Results tab (position or DNF counts, blank does not)', () => {
    expect(startsFromResults(parseCsv(csv), 'L1')).toEqual([
      { league: 'L1', round: 1, driver: 'Dee' }, { league: 'L1', round: 2, driver: 'Dee' },
      { league: 'L1', round: 1, driver: 'Kim' }, { league: 'L1', round: 2, driver: 'Kim' }, { league: 'L1', round: 3, driver: 'Kim' },
    ]);
  });
  it('lists drivers at or over the limit and gardening leave for the next round', () => {
    const doc = { season: 5, updated: '', aliases: {}, contracts: [
      k({ driver: 'Dee', team: 'Maier GP', league: 'L2', role: 'main', signed: '2026-10-01' }),
      k({ driver: 'Kim', team: 'KV Group', league: 'L1', role: 'main', signed: '2026-10-01' }),
      k({ driver: 'Lou', team: 'KV Group', league: 'L1', role: 'reserve', signed: '2026-12-20', gardeningLeave: [7] }),
    ] };
    const lines = eligibilityLines(doc as any, '2026-12-21', [...l1('Dee', 1, 2, 3, 4, 5), ...l1('Kim', 1, 2, 3)]).join('\n');
    expect(lines).toMatch(/Round 7/);
    expect(lines).toMatch(/Lou.*sits out/);
    expect(lines).toMatch(/Dee\*\*: 5\/5.*at the limit/);
    expect(lines).not.toMatch(/Kim/);
  });
});

describe('gaps closed when the bot was checked against rulebook 2.5', () => {
  const l1r = k({ driver: 'Mia', team: 'Banked GP', league: 'L1', role: 'reserve', signed: '2026-10-01' });
  const l2m = k({ driver: 'Mia', team: 'Maier GP', league: 'L2', role: 'main', signed: '2026-10-01' });
  const promote = (book: Contract[]) => check({ kind: 'move', contractId: l1r.id, date: '2026-12-21', role: 'main' }, book, rules, races, S);
  it("doesn't let /move make a League 1 main of a driver under contract in League 2 (3.9.1, 3.9.2)", () => {
    expect(promote([l1r, l2m]).errors.join()).toMatch(/under contract with Maier GP in League 2.*3\.9\.2/);
    expect(promote([l1r, { ...l2m, status: 'ended', ended: '2026-12-20' }]).ok).toBe(true);
    expect(promote([l1r]).ok).toBe(true);
  });
  it('only lets the team that holds a driver lend him, and asks the board to check it agreed', () => {
    const loan = { driver: 'Mia', team: 'Clark 7 Motorsport', league: 'L2' as const, role: 'loan' as const, rounds: [7], signed: '2026-12-21' };
    const ok = sign([l2m], { ...loan, loanFrom: 'Maier GP' });
    expect(ok.ok).toBe(true); expect(ok.warnings.join()).toMatch(/check that Maier GP have agreed/);
    expect(sign([], { ...loan, loanFrom: 'Maier GP' }).errors.join()).toMatch(/no contract in force with Maier GP/);
    expect(sign([l2m], { ...loan, loanFrom: 'VSDDA' }).ok).toBe(false);
  });
});
