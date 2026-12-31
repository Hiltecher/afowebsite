// What the Race Centre needs to dress a bare running order: each driver's sheet number and each team's colour and logo.
// Built at deploy time and passed to the browser as JSON, so the Worker only has to send names.
import { getImage } from 'astro:assets';
import season from '../data/season5.json';
import { getProfiles, textOn } from './profiles';
import { teamLogo } from './logos';
import { teamIn } from './careers';
import { getNextRace } from './season';
import { norm } from './sheet';
import { helmetOf } from './helmets';

export type LiveTeam = { name: string; color: string; ink: boolean; logo?: string; filter: string };
/** `in`: who he drives for in each league, and the helmet that goes with it. Reserves can be with one team in League 1 and another in League 2. */
export type LiveDriver = { name: string; number: string; team: string; league: string; helmet: string; in: { L1?: Seat; L2?: Seat } };
type Seat = { team: string; helmet: string };
export type LiveMap = { drivers: Record<string, LiveDriver>; teams: Record<string, LiveTeam> };

export async function getLiveMap(): Promise<LiveMap> {
  const data = await getProfiles();
  const drivers: LiveMap['drivers'] = {};
  const teams: LiveMap['teams'] = {};
  const aliases = ((season as any).teamAliases ?? {}) as Record<string, string[]>;
  const { race } = getNextRace();
  for (const d of data?.drivers ?? []) {
    const seat = (league: 'L1' | 'L2') => { const team = teamIn(d.name, league, race.round) ?? (d.league === league ? d.team : ''); return team ? { [league]: { team, helmet: helmetOf({ ...d, league, team }).small } } : {}; };
    drivers[norm(d.name)] = { name: d.name, number: d.number, team: d.team, league: d.league, helmet: helmetOf(d).small, in: { ...seat('L1'), ...seat('L2') } };
  }
  for (const [old, now] of Object.entries(((season as any).driverNames ?? {}) as Record<string, string>)) if (drivers[norm(now)]) drivers[norm(old)] ??= drivers[norm(now)];
  for (const t of data?.teams ?? []) {
    const logo = teamLogo(t.name);
    const src = logo ? (await getImage({ src: logo.src, width: 96, format: 'webp', quality: 85 })).src : undefined;
    const filter = logo?.colour ? 'none' : textOn(t.color) === 'ink' ? 'brightness(0)' : 'brightness(0) invert(1)';
    const entry = { name: t.name, color: t.color, ink: textOn(t.color) === 'ink', logo: src, filter };
    for (const k of [t.name, ...(aliases[t.name] ?? [])]) teams[norm(k)] = entry;
  }
  return { drivers, teams };
}
