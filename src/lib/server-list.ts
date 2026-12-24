// The driver list of a championship on an Emperor server (Assetto Corsa Server Manager). Pure functions, no network.
//
// A team's cars are fixed for the season: number, skin and place on the grid never change here. Only who sits in them does,
// so the only fields ever edited are an entrant's Name and GUID (Steam ID).
import { norm, samePerson, type League } from './contract-rules';

export const TEST_NAME = 'BOT TEST';
/** Exports from an older version say 0, and importing one of those makes the server lock practice to listed drivers. 2 leaves it alone. */
const VERSION = 2;
const CLASSES = '\n  "Classes": [', EVENTS = '\n  "Events": [';

export type Target = { url: string; championship: string; test: boolean };
export type Driver = { name: string; guid: string };
export type Seat = Driver & { id: string; team: string; skin: string; pit: number };
/** team: the name on the server. of: the bot's name for the same team. for: the team whose lineup took this driver, when it's another one. */
export type Change = { seat: string; team: string; of?: string; for?: string; skin: string; from: Driver; to: Driver };
/** driver: who isn't in because of this. steam: it's his Steam ID that's missing. part: the rest of the lineup still goes in. */
export type Problem = { team: string; text: string; driver?: { name: string; discordId?: string }; steam?: boolean; part?: boolean };
type Entrant = { InternalUUID: string; Name: string; Team: string; GUID: string; Skin: string; PitBox: number; [k: string]: unknown };
type Klass = { Entrants: Record<string, Entrant>; [k: string]: unknown };

/** Cut an export into three pieces, so the results (megabytes of them) are never parsed or rewritten. */
export function split(text: string): { head: string; classes: Klass[]; events: string; id: string; name: string } {
  const a = text.indexOf(CLASSES), b = text.indexOf(EVENTS, a);
  if (a < 0 || b < 0) throw new Error("The championship file isn't in the format I know. The server may have been updated, so nothing was changed.");
  const head = text.slice(0, a), body = text.slice(a, b);
  const classes = JSON.parse(body.slice(body.indexOf('['), body.lastIndexOf(']') + 1)) as Klass[];
  const field = (k: string) => { const m = head.match(new RegExp(`\\n  "${k}": ("(?:[^"\\\\]|\\\\.)*")`)); return m ? (JSON.parse(m[1]) as string) : ''; };
  return { head, classes, events: text.slice(b), id: field('ID'), name: field('Name') };
}

export const seatsOf = (classes: Klass[]): Seat[] => classes.flatMap((c) => Object.values(c.Entrants ?? {}))
  .map((e) => ({ id: e.InternalUUID, name: e.Name.trim(), guid: e.GUID.trim(), team: e.Team.trim(), skin: e.Skin, pit: e.PitBox }))
  .sort((x, y) => x.pit - y.pit);

/** Stops anything but the one championship this league is set to write to. */
export function guard(text: string, t: Target) {
  const { id, name } = split(text);
  if (id !== t.championship) throw new Error("That isn't the championship I'm allowed to change, so nothing was sent.");
  if (t.test && name !== TEST_NAME) throw new Error(`I'm in test mode and that championship isn't called "${TEST_NAME}", so nothing was sent.`);
}

/** The export with these changes made. Everything outside the changed names and Steam IDs stays as it was. */
export function apply(text: string, changes: Change[]): string {
  const { head, classes, events } = split(text);
  const all = classes.flatMap((c) => Object.values(c.Entrants));
  for (const c of changes) {
    const hit = all.filter((e) => e.InternalUUID === c.seat);
    if (hit.length !== 1) throw new Error(`I couldn't find ${c.team}'s car (${c.skin}) on the server, so nothing was sent.`);
    if (hit[0].Name.trim() !== c.from.name || hit[0].GUID.trim() !== c.from.guid) throw new Error(`${c.team}'s car (${c.skin}) has changed on the server since, so nothing was sent.`);
    hit[0].Name = c.to.name; hit[0].GUID = c.to.guid;
  }
  const h = head.replace(/(\n  "Version": )(\d+)/, (_m, k, v) => k + Math.max(VERSION, Number(v)));
  return `${h}\n  "Classes": ${JSON.stringify(classes, null, 2)},${events}`;
}

const still = (head: string) => head.replace(/\n  "Updated": "[^"]*",?/, '').replace(/\n  "Stats": \{[^}]*\},?/, '').replace(/\n  "Version": \d+,?/, '');
const canon = (x: unknown): string => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
/** What the server saved, against what was sent. Empty means the drivers are right and nothing else moved. */
export function verify(sent: string, saved: string): string[] {
  const a = split(sent), b = split(saved), out: string[] = [];
  if (canon(a.classes) !== canon(b.classes)) out.push("the driver list isn't what I sent");
  if (a.events !== b.events) out.push('the rounds or their results are different');
  if (still(a.head) !== still(b.head)) out.push('a championship setting is different');
  return out;
}

export type TeamLineup = { team: string; drivers: { name: string; discordId?: string; guid: string | null; main: boolean }[]; /** Reasons this team can't be sent. */ blocked?: string[] };
export type PlanInput = {
  seats: Seat[]; league: League; teams: string[]; lineups: TeamLineup[];
  /** Names on the server that differ from the bot's. */
  names: Record<string, string>;
  aliases: Record<string, string[]>;
  /** Whose car a skin is, from the Garage. */
  owner: (skin: string) => string | undefined;
  /** The car each Steam ID was last in. */
  last: Record<string, string>;
  label?: (team: string) => string;
  /** Drivers who may not race this round, and why. They come out of whatever car they are in. */
  barred?: { name: string; why: string }[];
  /** Only look for them in the cars of teams with a lineup here. */
  barredInLineupsOnly?: boolean;
};

/**
 * Who goes in which car. Teams with no lineup, or one that breaks a rule, keep the drivers they have. A driver with no Steam ID
 * doesn't hold up his team mate: his car waits as it is. seated: the drivers from each lineup who have a car.
 */
export function plan(x: PlanInput): { changes: Change[]; fix: Problem[]; notes: string[]; seated: Record<string, string[]> } {
  const fix: Problem[] = [], notes: string[] = [], label = x.label ?? ((t: string) => t);
  const known = Object.fromEntries(Object.entries(x.names).map(([k, v]) => [norm(k), v]));
  const teamOf = (s: Seat) => x.teams.find((t) => norm(t) === norm(known[norm(s.team)] ?? s.team));
  const same = (a: string, b: string) => samePerson({ driver: a }, { driver: b }, x.aliases);
  const to = new Map<string, Driver>(), settled = new Set<string>(), seated: Record<string, string[]> = {};
  const racing = new Map<string, string>(), takenBy = new Map<string, string>(); // Steam ID to its team, and car to the team that has its driver now
  const waiting = new Map<string, { name: string; mate: (s: Seat) => boolean }>(); // cars kept for a driver with no Steam ID yet

  for (const l of x.lineups) {
    const stop = (...texts: string[]) => fix.push(...texts.map((text) => ({ team: l.team, text })));
    if (l.blocked?.length) { stop(...l.blocked); continue; }
    const seats = x.seats.filter((s) => teamOf(s) === l.team);
    const inIt = (s: Seat, d: TeamLineup['drivers'][number]) => (!!d.guid && s.guid === d.guid) || (!!s.name && same(s.name, d.name));
    // Someone already on the server doesn't need to have signed up: their Steam ID is there.
    const drivers = l.drivers.map((d) => ({ ...d, guid: d.guid ?? seats.find((s) => inIt(s, d))?.guid ?? null }));
    const missing = drivers.filter((d) => !d.guid), ready = drivers.filter((d) => d.guid).map((d) => d.name);
    const noSteam = (d: (typeof drivers)[number], text: string, part = false) => fix.push({ team: l.team, text, driver: { name: d.name, discordId: d.discordId }, steam: true, ...(part ? { part } : {}) });
    const allWait = () => missing.forEach((d) => noSteam(d, `${label(l.team)}: ${d.name} has no valid Steam ID, so the team's cars were left as they are.`));
    if (missing.length && !ready.length) { allWait(); continue; }
    if (!seats.length) { stop(`${label(l.team)} have no car on the server. Add one there first.`); continue; }
    const marshal = drivers.map((d) => ({ d, s: x.seats.find((s) => s.guid === d.guid && !teamOf(s)) })).find((m) => m.s);
    if (marshal) { stop(`${label(l.team)}: ${marshal.d.name} is in the ${marshal.s!.team || 'spare'} car on the server, so the team's cars were left as they are.`); allWait(); continue; }

    const free = [...seats], placed = new Map<number, Seat>();
    const put = (want: (d: (typeof drivers)[number]) => Seat | undefined) => drivers.forEach((d, i) => {
      if (placed.has(i)) return;
      const s = want(d), k = s ? free.indexOf(s) : -1;
      if (k >= 0) placed.set(i, free.splice(k, 1)[0]);
    });
    const now = (d: (typeof drivers)[number]) => free.find((s) => inIt(s, d)), before = (d: (typeof drivers)[number]) => free.find((s) => s.id === x.last[d.guid!]);
    put((d) => free.find((s) => { const o = x.owner(s.skin); return !!o && same(o, d.name); })); // their own car
    put((d) => (d.main ? now(d) ?? before(d) : undefined));                                    // a main driver keeps, or gets back, theirs
    put(now);                                                                                   // anyone else stays where they are
    put(before);
    put(() => free[0]);                                                                         // then in lineup order
    // Too few cars: one that would only wait goes to the driver who can race.
    drivers.forEach((d, i) => {
      const k = d.guid && !placed.has(i) ? drivers.findIndex((m, j) => !m.guid && placed.has(j)) : -1;
      if (k >= 0) { placed.set(i, placed.get(k)!); placed.delete(k); }
    });
    seated[l.team] = drivers.filter((d, i) => d.guid && placed.has(i)).map((d) => d.name);
    drivers.forEach((d, i) => {
      const s = placed.get(i);
      if (!s) { fix.push({ team: l.team, driver: { name: d.name, discordId: d.discordId }, part: true, text: `${label(l.team)} have ${seats.length === 1 ? 'only one car' : `only ${seats.length} cars`} on the server, so ${d.name} was left out. Add the car there, then run /server again.${d.guid ? '' : ` ${d.name} has no valid Steam ID either.`}` }); return; }
      if (d.guid) { to.set(s.id, { name: s.guid === d.guid ? s.name || d.name : d.name, guid: d.guid }); racing.set(d.guid, l.team); return; }
      waiting.set(s.id, { name: d.name, mate: (o) => drivers.some((m) => m.guid && inIt(o, m)) });
      noSteam(d, `${label(l.team)}: ${d.name} has no valid Steam ID, so that car is waiting. ${ready.join(' and ')} ${ready.length > 1 ? "aren't" : "isn't"} affected.`, true);
    });
    for (const s of free) to.set(s.id, { name: '', guid: '' });
    for (const s of seats) if (!waiting.has(s.id)) settled.add(s.id);
  }

  // Nobody can be on the list twice: a driver who has moved comes out of a car their old team hasn't updated.
  for (const s of x.seats) {
    if (settled.has(s.id)) continue;
    const w = waiting.get(s.id), moved = !!w?.mate(s);
    if (!moved && !(s.guid && racing.has(s.guid))) continue;
    to.set(s.id, { name: '', guid: '' });
    if (!moved) takenBy.set(s.id, racing.get(s.guid)!);
    notes.push(moved ? `${s.name} is in ${s.team}'s other car now, so this one is left empty until ${w!.name} can go in.` : `${s.name} is racing for another team now, so ${s.team}'s old car for them is left empty.`);
  }
  for (const s of x.seats) {
    const b = !to.has(s.id) && s.name && teamOf(s) && (!x.barredInLineupsOnly || x.lineups.some((l) => l.team === teamOf(s))) ? (x.barred ?? []).find((y) => same(y.name, s.name)) : undefined;
    if (b) { to.set(s.id, { name: '', guid: '' }); notes.push(`${s.name} ${b.why}, so ${s.team}'s car is left empty until ${waiting.has(s.id) ? `${waiting.get(s.id)!.name} can go in` : 'they enter someone else'}.`); }
  }
  const changes = x.seats.filter((s) => { const t = to.get(s.id); return t && (t.name !== s.name || t.guid !== s.guid); })
    .map((s) => ({ seat: s.id, team: s.team, of: teamOf(s), ...(takenBy.has(s.id) ? { for: takenBy.get(s.id) } : {}), skin: s.skin, from: { name: s.name, guid: s.guid }, to: to.get(s.id)! }));
  return { changes, fix, notes, seated };
}

export type Round = { id: string; track: string; layout: string };
/** The championship's next round that hasn't been run: the one the server loops practice for. Reads only the few lines it needs. */
export function nextRound(text: string): Round | null {
  let now: Round | null = null;
  for (const m of split(text).events.matchAll(/\n {6}"(ID|CompletedTime)": "([^"]*)"|\n {8}"(Track|TrackLayout)": "([^"]*)"/g)) {
    if (m[1] === 'ID') now = { id: m[2], track: '', layout: '' };
    else if (now && m[3] === 'Track') now.track ||= m[4];
    else if (now && m[3] === 'TrackLayout') now.layout ||= m[4];
    else if (now && m[1] === 'CompletedTime' && m[2].startsWith('0001-')) return now;
  }
  return null;
}

export const undo = (changes: Change[]): Change[] => changes.map((c) => ({ ...c, from: c.to, to: c.from }));
