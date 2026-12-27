// What the browser needs to draw drivers and teams in the Motorhome: their pictures, colours and pages. Build time only.
// Nothing private: names, teams and pictures that are on the site already.
import hub from '../../data/hub.json';
import contracts from '../../data/contracts.json';
import lineups from '../../data/lineups.json';
import managed from '../../data/contract-rules.json';
import bossChanges from '../../data/bosses.json';
import signups from '../../data/drivers.json';
import season from '../../data/season5.json';
import type { Contract } from '../contract-rules';
import { aliases, races, teamName, today } from '../contracts';
import { helmetOf } from '../helmets';
import { londonTime } from '../lineup-rules';
import { marketApi, teamDress } from '../market/dress';
import { keyOf, NOW_TABS, readSheet } from '../market/data';
import { getProfiles } from '../profiles';
import { tabUrl, withdrawn, type Tab } from '../sheet';
import { rivalOf, suitOf } from '../suits';
import { gridFrom } from './grid';
import type { Settings } from './engine';

export const hubSettings = hub as unknown as Settings;
/** A preview of a branch always has the demo, never the real thing: there is no signing in there, and what you try stays in your own browser. */
export const hubMode: Settings['mode'] = process.env.CF_PAGES_BRANCH && process.env.CF_PAGES_BRANCH !== 'main' ? 'hidden' : hubSettings.mode;
/** Signing in goes through the market's address; everything else has its own. */
export const hubApi = marketApi.replace(/\/market$/, '/hub'), hubDoor = marketApi;

export async function art() {
  const drivers = (await getProfiles())?.drivers ?? [];
  return {
    teams: await teamDress(),
    // Two pictures of each: one looking right, for the left of a poster, and one looking left.
    drivers: Object.fromEntries(drivers.map((d) => { const h = helmetOf(d), p = rivalOf(d, h); return [keyOf(d.name), { page: `/drivers/${d.id}/`, no: d.number, r: [suitOf(d, 'relaxed'), h.right], l: [suitOf(d, 'hips'), h.left], face: h.left, front: p.front, back: p.back, ...(p.aside ? { aside: true } : {}) }]; })),
  };
}
/** The league as it is, with invented accounts, for trying the Motorhome in the browser on a preview. */
export async function demoGrid() {
  const csv: Partial<Record<Tab, string>> = {};
  await Promise.all([...NOW_TABS, 's4Drivers' as const].map(async (t) => { try { const r = await fetch(tabUrl(t)); if (r.ok) csv[t] = await r.text(); } catch { /* the demo does without */ } }));
  const now = Date.now(), grid = gridFrom({ season: season.season, today: today(), races, lock: (r, l) => londonTime(r.date, l === 'L1' ? season.sessions.league1.quali : season.sessions.league2.quali).getTime(), teams: (managed.teams as { name: string; league: 'L1' | 'L2' }[]).filter((t) => !withdrawn(teamName(t.name))), show: teamName, bosses: Object.fromEntries(managed.teams.map((t) => [t.name, [`boss:${teamName(t.name)}`]])), contracts: contracts.contracts as Contract[], aliases, signups: signups.drivers, sheet: readSheet(csv, false), final: (r) => now > Date.parse(`${r.date}T20:00:00Z`) + 86_400_000, lineups: lineups as any, changes: bossChanges.changes, oldNames: (season as any).teamAliases });
  // Where we know who took over, he is the boss here too, with his account as a driver.
  for (const c of grid.reigns ?? []) if (!c.until && c.key) { const t = grid.teams.find((t) => t.name === c.team); if (t) t.bosses = [`driver:${c.key}`]; }
  return { ...grid, racers: grid.racers.filter((r) => r.seats.length || r.id).map((r) => ({ ...r, id: `driver:${r.key}` })) };
}
