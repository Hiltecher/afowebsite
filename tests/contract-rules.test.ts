import { describe, it, expect } from 'vitest';
import { check, cleanName, samePerson, formatContract, inForce, roleOn, type Contract, type Rules } from '../src/lib/contract-rules';
import data from './fixtures/contracts-s5.json';
import rulesJson from '../src/data/contract-rules.json';
import season from '../src/data/season5.json';

const rules = rulesJson as unknown as Rules;
const all = data.contracts as Contract[];
const aliases = data.aliases as Record<string, string[]>;
const races = (season.calendar as any[]).filter((c) => c.type === 'race').map((c) => ({ round: c.round, date: c.date, track: c.track }));
const S = 5;

const sign = (c: Partial<Contract> & Pick<Contract, 'driver' | 'team' | 'league' | 'role' | 'signed'>) =>
  check({ kind: 'sign', contract: { until: c.rounds ? undefined : 5, clause: 'Mutual agreement', ...c } as any }, all, rules, races, S, aliases);

describe('contract rules (Season 5 cases from #signings)', () => {
  it('blocks a driver still under contract with another team in the same league', () => {
    const v = sign({ driver: 'Beckham Littleton', team: 'Kuiper-Darkstar Racing', league: 'L1', role: 'reserve', signed: '2026-12-14' });
    expect(v.ok).toBe(false);
    expect(v.errors.join(' ')).toMatch(/still under contract with Manthex/);
  });

  it('blocks a League 2 main driver becoming a League 1 main driver', () => {
    const v = sign({ driver: 'Eliott Roeckel-Zimpfer', team: 'KV Group', league: 'L1', role: 'main', signed: '2026-12-19' });
    expect(v.errors.join(' ')).toMatch(/League 1 main driver and also drive in League 2/);
  });

  it('blocks a third main driver', () => {
    const v = sign({ driver: 'Free Agent', team: 'KV Group', league: 'L1', role: 'main', signed: '2026-12-20' });
    expect(v.errors.join(' ')).toMatch(/already have 2 main drivers/);
  });

  it('blocks a fourth reserve (3.1.1)', () => {
    const v = sign({ driver: 'Free Agent', team: 'SKY CLAN SIM eSPORTS', league: 'L1', role: 'reserve', signed: '2026-12-20' });
    expect(v.errors.join(' ')).toMatch(/reserves .*the most allowed/);
  });

  it('allows a League 2 main driver to be a League 1 reserve (3.9.2)', () => {
    const v = sign({ driver: 'Miles Brown', team: 'Aeron Maserati CF', league: 'L1', role: 'reserve', signed: '2026-12-20' });
    expect(v.errors.filter((e) => /League|contract/.test(e))).toEqual([]);
  });

  it('allows a League 2 main driver to do a League 1 one-off', () => {
    const v = sign({ driver: 'Church Ortiz', team: 'Banked GP', league: 'L1', role: 'one-off', rounds: [7], signed: '2026-12-21' });
    expect(v.ok).toBe(true);
  });

  it('sends a one-off for a driver contracted elsewhere in the same league to a loan', () => {
    const v = sign({ driver: 'Yuichi Katagiri', team: 'Vega Sport GP', league: 'L1', role: 'one-off', rounds: [7], signed: '2026-12-21' });
    expect(v.errors.join(' ')).toMatch(/arrange a loan from FOX eSports/);
    const loan = sign({ driver: 'Yuichi Katagiri', team: 'Vega Sport GP', league: 'L1', role: 'loan', loanFrom: 'FOX eSports', rounds: [7], signed: '2026-12-21' });
    expect(loan.ok).toBe(true);
  });

  it('does not apply Sparks Law when the team let the driver go (Mantis terminated Beckham, 3.7.5)', () => {
    const v = sign({ driver: 'Beckham Littleton', team: 'Clark 7 Motorsport', league: 'L2', role: 'main', signed: '2026-12-16' });
    expect(v.gardeningLeave).toBeUndefined();
  });

  it('does not apply Sparks Law before Round 3 has been run', () => {
    const v = sign({ driver: 'Church Ortiz', team: 'Clark 7 Motorsport', league: 'L2', role: 'reserve', signed: '2026-10-29', until: 5 } as any);
    expect(v.gardeningLeave).toBeUndefined();
  });

  it('does not apply Sparks Law to a one-off when no contract was broken (3.7.4)', () => {
    const v = sign({ driver: 'Beckham Littleton', team: 'Clark 7 Motorsport', league: 'L2', role: 'one-off', rounds: [7], signed: '2026-12-20' });
    expect(v.gardeningLeave).toBeUndefined();
  });

  it('rejects a one-off for a round already run, or more than one round', () => {
    expect(sign({ driver: 'Free Agent', team: 'Banked GP', league: 'L1', role: 'one-off', rounds: [5], signed: '2026-12-20' }).errors.join(' ')).toMatch(/already been run/);
    expect(sign({ driver: 'Free Agent', team: 'Banked GP', league: 'L1', role: 'one-off', rounds: [7, 8], signed: '2026-12-20' }).errors.join(' ')).toMatch(/covers 1 round/);
  });

  it('rejects a team in the wrong league and an unknown team', () => {
    expect(sign({ driver: 'Free Agent', team: 'Clark 7 Motorsport', league: 'L1', role: 'reserve', signed: '2026-12-20' }).errors.join(' ')).toMatch(/race in League 2/);
    expect(sign({ driver: 'Free Agent', team: 'Made Up GP', league: 'L1', role: 'reserve', signed: '2026-12-20' }).errors.join(' ')).toMatch(/not a registered team/);
  });

  it('warns when no release clause is given and writes the 9.1 sentence', () => {
    const v = check({ kind: 'sign', contract: { driver: 'Free Agent', team: 'Maier GP', league: 'L2', role: 'reserve', signed: '2026-12-20', until: 5, clause: null } }, all, rules, races, S, aliases);
    expect(v.warnings.join(' ')).toMatch(/Release clause is none/);
    expect(formatContract({ team: 'Apex Racing', driver: 'Jane Doe', role: 'main', until: 6, clause: 'a move to a League 1 team', league: 'L2' }, 5))
      .toBe('Apex Racing signs Jane Doe as a main driver (League 2) until the end of Season 6. Release clause is a move to a League 1 team.');
  });

  it('applies role moves and ignores rumoured and future-season contracts', () => {
    const kordian = all.find((c) => c.driver === 'Kordian Krzymiński')!;
    expect(roleOn(kordian, '2026-11-16')).toBe('reserve');
    expect(roleOn(kordian, '2026-11-17')).toBe('main');
    expect(all.filter((c) => c.status === 'rumoured').some((c) => inForce(c, '2026-12-20', races, S))).toBe(false);
    expect(all.filter((c) => c.fromSeason === 6).some((c) => inForce(c, '2026-12-20', races, S))).toBe(false);
  });

  it('matches Discord nicknames with car numbers, flags and tags to names on record', () => {
    expect(cleanName('Paul Meißner #71 🇩🇪')).toBe('Paul Meißner');
    expect(cleanName('Simon Pavlik  [SSRP]')).toBe('Simon Pavlik');
    expect(samePerson({ driver: 'Paul Meißner' }, { driver: 'Paul Meißner #71 🇩🇪' })).toBe(true);
    expect(samePerson({ driver: 'Eliot Vega' }, { driver: 'Eliot "Sargoat" Vega' })).toBe(true);
    expect(samePerson({ driver: 'Simon Pavlik' }, { driver: 'Simon Wagenvoort' })).toBe(false);
    expect(samePerson({ driver: 'Tonio' }, { driver: 'Tonio Smith' })).toBe(false);
  });

  it('moves between main and reserve respect the seat limits', () => {
    const karol = all.find((c) => c.driver === 'Karol Wieczyński')!;
    const v = check({ kind: 'move', contractId: karol.id, date: '2026-12-20', role: 'main' }, all, rules, races, S);
    expect(v.errors.join(' ')).toMatch(/already have 2 main drivers/);
  });
});
