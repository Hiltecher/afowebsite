import { describe, expect, it } from 'vitest';
import season from '../src/data/season5.json';
import rules from '../src/data/contract-rules.json';
import garage from '../src/data/garage.json';
import contracts from '../src/data/contracts.json';
import { withdrawn } from '../src/lib/sheet';
import { teamsWithContracts } from '../src/lib/contracts';

describe('teams that pulled out (withdrawnTeams)', () => {
  it('matches however the sheet spells it, and nobody else', () => {
    expect(withdrawn('Hawk GP')).toBe(true);
    expect(withdrawn(' HAWK gp ')).toBe(true);
    expect(withdrawn('KV Group')).toBe(false);
    expect(withdrawn(undefined)).toBe(false);
  });
  it('leaves no trace of them in the bot, the Garage or live contracts', () => {
    for (const t of season.withdrawnTeams) {
      expect(rules.teams.some((x) => x.name === t)).toBe(false);
      expect(garage.cars.some((x) => x.team === t)).toBe(false);
      expect(contracts.contracts.some((x) => x.team === t && x.status !== 'ended')).toBe(false);
      expect(teamsWithContracts().some((x) => x.name === t)).toBe(false);
    }
  });
});
