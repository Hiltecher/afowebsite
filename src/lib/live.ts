// Merges live sheet data over the sample data in season5.json (sample is the fallback).
import { season } from './season';
import { getLeague1, getLeague2, getProgress, getElo, getChampions, getTrophies, shortName, fail, type League } from './sheet';

const BOTTOM = 2;
const TOP = 4;

function view(live: League | null, sample: any, withBottom: boolean) {
  if (!live) return { ...sample, live: false };
  const d = live.drivers;
  const t = live.teams;
  const cut = withBottom && t.length > TOP + BOTTOM ? BOTTOM : 0; // relegation is for the bottom two teams
  return {
    ...sample,
    live: true,
    drivers: d.slice(0, TOP),
    more: d.length - TOP,
    teams: t.slice(0, TOP),
    moreTeams: t.length - TOP - cut,
    bottomTeams: cut ? t.slice(-cut) : undefined,
    label: `${d.length} drivers, ${live.teams.length} teams`,
  };
}

export async function getHomeData() {
  const [l1, l2, progress, elo, champs, trophies] = await Promise.all([getLeague1(), getLeague2(), getProgress(), getElo(), getChampions(), getTrophies()]);
  const sample = season.sample;
  // Plausibility checks: a tab that parses to almost nothing means the layout changed.
  for (const [name, l] of [['League 1', l1], ['League 2', l2]] as const) {
    if (l && (l.drivers.length < 10 || l.teams.length < 4)) fail(`${name} standings look wrong (${l.drivers.length} drivers, ${l.teams.length} teams)`);
  }
  const podium = progress?.podium
    ? { round: progress.afterRound, track: season.calendar.find((c: any) => c.round === progress.afterRound)?.track ?? '', results: progress.podium }
    : null;
  return {
    standingsLive: !!(l1 && l2),
    afterRound: progress ? progress.afterRound : sample.afterRound,
    league1: view(l1, sample.standings.league1, true),
    league2: view(l2, sample.standings.league2, false),
    podiumLive: !!podium,
    podium: podium ?? sample.podium,
    champsLive: !!champs,
    champions: champs ?? sample.champions,
    trophiesLive: !!trophies,
    trophies: trophies ?? sample.trophies,
    eloLive: !!elo,
    elo: elo ? elo.map((e) => ({ ...e, name: shortName(e.name) })) : sample.elo,
  };
}
