// One person, one key: spellings the sheet merges (ALIAS in elo.ts) plus the names people used to race under (aliases in contracts.json).
import data from '../data/contracts.json';
import { canon } from './elo';
import type { TeamRace } from './sheet';

const main = new Map(Object.entries(data.aliases as Record<string, string[]>).flatMap(([name, old]) => old.map((o) => [canon(o), canon(name)] as const)));
export const person = (name: string) => main.get(canon(name)) ?? canon(name);

/** The race log keyed by person. Listed twice in one race under two names, the first line counts. */
export const byPerson = (log: TeamRace[]): TeamRace[] => log.map((r) => {
  const drivers: TeamRace['drivers'] = {};
  for (const [k, d] of Object.entries(r.drivers)) drivers[person(k)] ??= d;
  return { ...r, drivers };
});
