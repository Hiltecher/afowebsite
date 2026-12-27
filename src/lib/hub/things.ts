// What the things in the Motorhome's room are called, how many are waiting at each, and what they open. No drawing here.
// A driver: his microphone, calendar, door, phone, laptop and helmet. A team boss: his team in place of his own page, and nobody calls him out.

export type ThingId = 'press' | 'calls' | 'moves' | 'feed' | 'team' | 'page';
/** `n` is how many are waiting. It opens either a tab in the Motorhome or a page (`href`). */
export type Thing = { id: ThingId; label: string; n: number; tab?: string; href?: string };
type Two = { state: string; from: string };
/** The part of the bot's answer this needs. */
export type Told = {
  driver?: { press: unknown[]; calls: { state: string; b: { key: string } }[]; talks: Two[]; trials: Two[]; seats: { team: string }[]; key: string } | null;
  teams: { name: string; press: unknown[]; rumours: { state: string }[]; trials: Two[] }[];
};
export type More = {
  /** New posts in the feed since he last looked. */ feed?: number;
  /** His own page on the site. */ page?: string;
  /** A team's page on the site. */ team?: (name: string) => string | undefined;
};
/** What a boss has to answer that isn't the press: rumours, drivers asking for a trial, and trials that are done. */
export const bossTodo = (t: Told['teams'][number]) => t.rumours.filter((r) => r.state === 'waiting').length + t.trials.filter((x) => x.state === 'done' || (x.state === 'asked' && x.from === 'driver')).length;
const most = <T,>(list: T[], n: (t: T) => number) => list.reduce<T | undefined>((a, b) => (a && n(a) >= n(b) ? a : b), undefined);

/** In the order they are read out and tabbed through. */
export function things(v: Told, more: More = {}): Thing[] {
  const d = v.driver, boss = v.teams.length > 0, out: Thing[] = [], asked = (x: Two) => x.state === 'asked' && x.from === 'boss';
  const busy = most(v.teams, (t) => bossTodo(t) + t.press.length), speak = most(v.teams, (t) => t.press.length), mine = d?.seats[0]?.team;
  const asks = (d?.press.length ?? 0) + v.teams.reduce((n, t) => n + t.press.length, 0);
  if (d || speak) out.push({ id: 'press', label: 'Press pen', n: asks, tab: d && (d.press.length || !speak?.press.length) ? 'press' : `team:${speak!.name}` });
  if (d) out.push({ id: 'calls', label: 'Call-outs', n: d.calls.filter((c) => c.state === 'asked' && c.b.key === d.key).length, tab: 'calls' });
  if (d) out.push({ id: 'moves', label: 'Moves', n: d.talks.filter(asked).length + d.trials.filter(asked).length, tab: 'moves' });
  else out.push({ id: 'moves', label: 'Transfers', n: 0, href: '/transfers' });
  out.push({ id: 'feed', label: 'The feed', n: more.feed ?? 0, tab: 'feed' });
  if (busy) out.push({ id: 'team', label: 'Your team', n: bossTodo(busy), tab: `team:${busy.name}` });
  else if (mine) { const href = more.team?.(mine); if (href) out.push({ id: 'team', label: 'Your team', n: 0, href }); }
  if (d) { if (more.page) out.push({ id: 'page', label: 'Your page', n: 0, href: more.page }); }
  else if (boss) out.push({ id: 'page', label: 'Your drivers', n: 0, tab: `team:${v.teams[0].name}` });
  return out;
}
/** Whose room it is: the team on the locker. A driver's own seat first, then the team he runs. */
export const home = (v: Told): string | undefined => v.driver?.seats[0]?.team ?? v.teams[0]?.name;
/** What a screen reader says: "Call-outs, 1 waiting. Next race: Spa, 9 January". */
export const spoken = (t: Thing, next?: { track: string; date: string } | null) => `${t.label}${t.n ? `, ${t.n} ${t.id === 'feed' ? 'new' : 'waiting'}` : ''}${t.id === 'calls' && next ? `. Next race: ${next.track}, ${next.date}` : ''}`;
