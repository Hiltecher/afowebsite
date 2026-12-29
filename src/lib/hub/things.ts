// What the things in the Motorhome's room are called, how many are waiting at each, and what they open. No drawing here.
// A driver: his microphone, calendar, door, phone, laptop and helmet, which he can change. A team boss: his drivers in place of his own page, and nobody calls him out.

export type ThingId = 'press' | 'calls' | 'moves' | 'feed' | 'team' | 'page';
/** `n` is how many are waiting. It opens either a place in the Motorhome (`tab`) or a page (`href`). */
export type Thing = { id: ThingId; label: string; n: number; tab?: string; href?: string };
type Two = { state: string; from: string };
/** The part of the bot's answer this needs. */
export type Told = {
  driver?: { press: unknown[]; calls: { state: string; b: { key: string } }[]; talks: Two[]; trials: Two[]; seats: { team: string; role?: string }[]; key: string } | null;
  teams: { name: string; press: unknown[]; rumours: { state: string }[]; trials: Two[] }[];
};
export type More = {
  /** New posts in the feed since he last looked. */ feed?: number;
  /** His own page on the site. */ page?: string;
  /** A team's page on the site. */ team?: (name: string) => string | undefined;
};
/** What a boss has to answer that isn't the press: rumours, drivers asking for a trial, and trials that are done. */
export const bossTodo = (t: Told['teams'][number]) => t.rumours.filter((r) => r.state === 'waiting').length + t.trials.filter((x) => x.state === 'done' || (x.state === 'asked' && x.from === 'driver')).length;

/** A race seat, his own or on loan. */
export const hasSeat = (d: { seats: { role?: string }[] }) => d.seats.some((s) => s.role === 'main' || s.role === 'loan');

/** In the order they are read out and tabbed through. Every thing opens something of its own: there is no other menu. */
export function things(v: Told, more: More = {}): Thing[] {
  const d = v.driver, boss = v.teams.length > 0, out: Thing[] = [], asked = (x: Two) => x.state === 'asked' && x.from === 'boss', mine = home(v), site = mine && more.team?.(mine);
  if (d || boss) out.push({ id: 'press', label: 'Press pen', n: (d?.press.length ?? 0) + v.teams.reduce((n, t) => n + t.press.length, 0), tab: 'press' });
  if (d) out.push({ id: 'calls', label: 'Call-outs', n: d.calls.filter((c) => c.state === 'asked' && c.b.key === d.key).length, tab: 'calls' });
  if (d || boss) out.push({ id: 'moves', label: 'Moves', n: (d ? d.talks.filter(asked).length + d.trials.filter(asked).length : 0) + v.teams.reduce((n, t) => n + bossTodo(t), 0), tab: 'moves' });
  else out.push({ id: 'moves', label: 'Transfers', n: 0, href: '/transfers' });
  out.push({ id: 'feed', label: 'The feed', n: more.feed ?? 0, tab: 'feed' });
  // The laptop: how his drivers feel for a driver who runs a team as well, the team's page for everybody else.
  if (d && boss) out.push({ id: 'team', label: 'Your drivers', n: 0, tab: 'drivers' }); else if (site) out.push({ id: 'team', label: 'Your team', n: 0, href: site });
  // His helmet on the shelf. With a race seat he can change it; a reserve takes over a main driver's car as it is, so his leads to his page.
  if (d && hasSeat(d)) out.push({ id: 'page', label: 'Your helmet', n: 0, tab: 'helmet' });
  else if (d) { if (more.page) out.push({ id: 'page', label: 'Your page', n: 0, href: more.page }); }
  else if (boss) out.push({ id: 'page', label: 'Your drivers', n: 0, tab: 'drivers' });
  return out;
}
/** Whose room it is: the team on the locker. A driver's own seat first, then the team he runs. */
export const home = (v: Told): string | undefined => v.driver?.seats[0]?.team ?? v.teams[0]?.name;
/** What a screen reader says: "Call-outs, 1 waiting. Next race: Spa, 9 January". */
export const spoken = (t: Thing, next?: { track: string; date: string } | null) => `${t.label}${t.n ? `, ${t.n} ${t.id === 'feed' ? 'new' : 'waiting'}` : ''}${t.id === 'calls' && next ? `. Next race: ${next.track}, ${next.date}` : ''}`;
