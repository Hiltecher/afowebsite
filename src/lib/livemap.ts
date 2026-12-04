// What the live timing board needs to dress a bare running order: each driver's sheet number and each team's colour and logo.
// Built at deploy time and passed to the browser as JSON, so the Worker only has to send names.
import { getImage } from 'astro:assets';
import season from '../data/season5.json';
import { getProfiles, textOn } from './profiles';
import { teamLogo } from './logos';
import { norm } from './sheet';

export type LiveTeam = { name: string; color: string; logo?: string; filter: string };
export type LiveMap = { drivers: Record<string, { number: string; team: string }>; teams: Record<string, LiveTeam> };

export async function getLiveMap(): Promise<LiveMap> {
  const data = await getProfiles();
  const drivers: LiveMap['drivers'] = {};
  const teams: LiveMap['teams'] = {};
  const aliases = ((season as any).teamAliases ?? {}) as Record<string, string[]>;
  for (const d of data?.drivers ?? []) drivers[norm(d.name)] = { number: d.number, team: d.team };
  for (const t of data?.teams ?? []) {
    const logo = teamLogo(t.name);
    const src = logo ? (await getImage({ src: logo.src, width: 96, format: 'webp', quality: 85 })).src : undefined;
    const filter = logo?.colour ? 'none' : textOn(t.color) === 'ink' ? 'brightness(0)' : 'brightness(0) invert(1)';
    const entry = { name: t.name, color: t.color, logo: src, filter };
    for (const k of [t.name, ...(aliases[t.name] ?? [])]) teams[norm(k)] = entry;
  }
  return { drivers, teams };
}
