// Merges live sheet data over the sample data in season5.json (sample is the fallback).
import { season } from './season';
import { getLeague1, getLeague2, getProgress, getElo, getChampions, getTrophies, shortName, type League } from './sheet';

const BOTTOM = 2;
const TOP = 4;

function view(live: League | null, sample: any, withBottom: boolean) {
  if (!live) return { ...sample, live: false };
  const d = live.drivers;
  const cut = withBottom && d.length > TOP + BOTTOM ? BOTTOM : 0;
  return {
    ...sample,
    live: true,
    drivers: d.slice(0, TOP),
    more: d.length - TOP - cut,
    bottom: cut ? d.slice(-cut) : undefined,
    teams: live.teams.slice(0, TOP),
    moreTeams: Math.max(0, live.teams.length - TOP),
    label: `${d.length} drivers, ${live.teams.length} teams`,
  };
}

export async function getHomeData() {
  const [l1, l2, progress, elo, champs, trophies] = await Promise.all([getLeague1(), getLeague2(), getProgress(), getElo(), getChampions(), getTrophies()]);
  const sample = season.sample;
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
