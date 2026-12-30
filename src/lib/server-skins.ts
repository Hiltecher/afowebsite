// Which skin every car wears on an Emperor server. Pure functions, no network.
//
// The Garage decides: a car is its team and number, it wears its season skin in every round still to come, and a special livery only
// in the round it was sent in for (`rounds` in garage.json). The name in a skin's config file only helps when nothing else says which
// car it is: plenty are empty, or name somebody who has left.
//
// The server keeps a skin per car (the main list) and again per round. A round's own entry wins, if its car model is the real one.
// Rounds nobody has set up yet hold placeholders ("any_car_model", "random_skin"), so those are filled in from the main list.
import { norm, samePerson, type League } from './contract-rules';
import type { Car, GarageDoc } from './garage';
import { split } from './server-list';

type Entrant = { InternalUUID: string; Name: string; Team: string; Model: string; Skin: string; PitBox: number; [k: string]: unknown };
/** What a round's entry overrides, so what a placeholder has to be given before it counts. */
const OWN = ['PitBox', 'Ballast', 'SpectatorMode', 'Restrictor', 'FixedSetup'] as const;
const ANY = 'any_car_model';
/** event: '' is the main list. fill: the round's entry was a placeholder, and this is what the car wore there, from the main list. */
export type SkinChange = { event: string; round: number; seat: string; team: string; from: string; to: string; fill?: string };

const EVENT = '\n    {', DONE = '\n      "CompletedTime": "', LIST = '\n      "EntryList": {', LIST_END = '\n      }';
type Part = { id: string; at: number; list: string };
/** The rounds that haven't been run, in order, with where each one's entry list is in the text. The results are never parsed. */
export function toCome(text: string): Part[] {
  const { events } = split(text), off = text.length - events.length, out: Part[] = [];
  for (let a = events.indexOf(EVENT); a >= 0;) {
    const next = events.indexOf(EVENT, a + 1), one = events.slice(a, next < 0 ? undefined : next), done = one.lastIndexOf(DONE);
    if (done < 0) throw new Error("A round on the server isn't in the format I know, so nothing was changed.");
    if (one.startsWith('0001-', done + DONE.length)) {
      const id = one.match(/\n {6}"ID": "([^"]+)"/)?.[1], b = one.indexOf(LIST), end = b < 0 ? -1 : one[b + LIST.length] === '}' ? b + LIST.length : one.indexOf(LIST_END, b) + LIST_END.length - 1;
      if (!id) throw new Error("A round on the server isn't in the format I know, so nothing was changed.");
      out.push(b < 0 ? { id, at: -1, list: '' } : { id, at: off + a + b + LIST.length - 1, list: one.slice(b + LIST.length - 1, end + 1) });
    }
    a = next;
  }
  return out;
}
const entrants = (text: string) => split(text).classes.flatMap((c) => Object.values(c.Entrants ?? {})) as unknown as Entrant[];
const inRound = (p: Part): Entrant[] => (p.list ? Object.values(JSON.parse(p.list) as Record<string, Entrant>) : []);

export type SkinInput = {
  text: string; league: League; doc: Pick<GarageDoc, 'cars' | 'rounds'>;
  /** The league's rounds still to come, from the calendar. */
  rounds: number[];
  /** Teams in this league, and names on the server that differ. */
  teams: string[]; names: Record<string, string>; aliases: Record<string, string[]>;
  label?: (team: string) => string;
};
/** wears: every team car, for the list people check. */
export type SkinPlan = { changes: SkinChange[]; notes: string[]; wears: { seat: string; team: string; driver: string; car: Car }[] };

export function planSkins(x: SkinInput): SkinPlan {
  const notes: string[] = [], label = x.label ?? ((t: string) => t), changes: SkinChange[] = [];
  const known = Object.fromEntries(Object.entries(x.names).map(([k, v]) => [norm(k), v]));
  const teamOf = (e: Entrant) => x.teams.find((t) => norm(t) === norm(known[norm(e.Team)] ?? e.Team));
  const seats = entrants(x.text).filter(teamOf).sort((a, b) => a.PitBox - b.PitBox);
  const garage = x.doc.cars.filter((c) => c.league === x.league), carsOf = (t: string) => garage.filter((c) => norm(c.team) === norm(t) || norm(c.team) === norm(label(t)));
  const base = new Map<Entrant, Car>();

  for (const team of x.teams) {
    const mine = seats.filter((s) => teamOf(s) === team), cars = carsOf(team), season = cars.filter((c) => c.kind === 'season');
    if (!mine.length) continue;
    for (const s of mine) {
      const now = cars.find((c) => c.folder === s.Skin);
      const own = now?.kind === 'special' ? cars.find((c) => c.kind === 'season' && c.number === now.number) ?? cars.find((c) => c.kind === 'reserve' && c.number === now.number) : now;
      if (own) base.set(s, own);
    }
    const left = () => season.filter((c) => !mine.some((s) => base.get(s) === c)), open = () => mine.filter((s) => !base.has(s));
    for (const s of open()) { const c = left().find((k) => k.driver && s.Name.trim() && samePerson({ driver: k.driver }, { driver: s.Name.trim() }, x.aliases)); if (c) base.set(s, c); }
    if (open().length === 1 && left().length === 1) base.set(open()[0], left()[0]);
    for (const s of open()) notes.push(`${label(team)}: I can't tell which car \`${s.Skin}\`${s.Name.trim() ? ` (${s.Name.trim()})` : ''} is, so it stays as it is.`);
  }
  for (const [s, c] of [...base]) if (!c.ready || c.car !== s.Model) { base.delete(s); notes.push(`${label(teamOf(s)!)} ${c.number}: ${c.ready ? 'the car on the server is another model' : "the skin isn't in the Garage yet"}, so it stays as it is.`); }

  // The main list always has the season skin.
  const add = (c: SkinChange) => { if (c.from !== c.to || c.fill !== undefined) changes.push(c); };
  for (const [s, c] of base) add({ event: '', round: 0, seat: s.InternalUUID, team: s.Team, from: s.Skin, to: c.folder });

  const parts = toCome(x.text), sure = parts.length === x.rounds.length;
  if (!sure) notes.push(`The server has ${parts.length} round${parts.length === 1 ? '' : 's'} to come and the calendar ${x.rounds.length}, so special liveries wait until that matches.`);
  parts.forEach((p, i) => {
    const round = sure ? x.rounds[i] : 0, list = inRound(p), special = new Map<Entrant, Car>();
    const ids = round ? x.doc.rounds[String(round)]?.specials ?? [] : [], extra = garage.filter((c) => ids.includes(c.id));
    for (const c of extra) {
      const hit = [...base].filter(([, b]) => (norm(b.team) === norm(c.team)) && b.number === c.number).map(([s]) => s);
      if (!c.ready || !hit.length) { notes.push(`Round ${round}: ${c.team} ${c.number}'s special livery ${c.ready ? 'has no car with that number on the server' : "isn't in the Garage yet"}.`); continue; }
      hit.forEach((s) => special.set(s, c));
    }
    for (const [s, c] of base) {
      const e = list.find((y) => y.InternalUUID === s.InternalUUID), to = (special.get(s) ?? c).folder;
      // Not in this round's list: it wears what the main list says, which is right unless it has a special.
      if (!e) { if (special.has(s)) notes.push(`Round ${round}: ${s.Team} ${c.number} isn't in that round's list on the server, so its special livery has to be set there by hand.`); continue; }
      add({ event: p.id, round, seat: s.InternalUUID, team: s.Team, from: e.Skin, to, ...(e.Model === ANY ? { fill: s.Skin } : {}) });
    }
  });
  return { changes, notes: [...new Set(notes)], wears: [...base].map(([s, car]) => ({ seat: s.InternalUUID, team: s.Team, driver: s.Name.trim(), car })) };
}

/** The export with these skins. Only the changed cars' entries are touched; the rest of the file stays as it was, letter for letter. */
export function applySkins(text: string, changes: SkinChange[]): string {
  const { head, classes, events } = split(text), all = classes.flatMap((c) => Object.values(c.Entrants)) as unknown as Entrant[];
  const gone = (c: SkinChange) => new Error(`${c.team}'s car (${c.from}) has changed on the server since, so nothing was sent.`);
  const main = new Map(all.map((e) => [e.InternalUUID, e]));
  for (const c of changes.filter((k) => !k.event)) {
    const hit = all.filter((e) => e.InternalUUID === c.seat);
    if (hit.length !== 1 || hit[0].Skin !== c.from) throw gone(c);
    hit[0].Skin = c.to;
  }
  let ev = events;
  const off = text.length - events.length;
  // From the back, so the places of the earlier rounds don't move.
  for (const p of toCome(text).reverse()) {
    const mine = changes.filter((c) => c.event === p.id);
    if (!mine.length) continue;
    const list = JSON.parse(p.list || '{}') as Record<string, Entrant>;
    for (const c of mine) {
      const hit = Object.values(list).filter((e) => e.InternalUUID === c.seat), of = main.get(c.seat);
      if (!hit.length || !of || hit.some((e) => e.Skin !== c.from)) throw gone(c);
      for (const e of hit) { e.Skin = c.to; if (c.fill !== undefined && e.Model === ANY) { e.Model = of.Model; for (const k of OWN) if (k in of) (e as Record<string, unknown>)[k] = of[k]; } }
    }
    ev = ev.slice(0, p.at - off) + JSON.stringify(list, null, 2).replaceAll('\n', '\n      ') + ev.slice(p.at - off + p.list.length);
  }
  const h = head.replace(/(\n  "Version": )(\d+)/, (_m, k, v) => k + Math.max(2, Number(v)));
  return `${h}\n  "Classes": ${JSON.stringify(classes, null, 2)},${ev}`;
}
/** A filled-in placeholder isn't emptied again: it gets what the car really wore in that round. */
export const undoSkins = (cs: SkinChange[]): SkinChange[] => cs.map(({ fill, ...c }) => ({ ...c, from: c.to, to: fill ?? c.from })).filter((c) => c.from !== c.to);
/** Config files that name somebody else than the driver with the car now: only worth knowing, it changes nothing. */
export const misnamed = (w: SkinPlan['wears'], aliases: Record<string, string[]>) => w.filter((x) => x.driver && x.car.kind === 'season' && !(x.car.driver && samePerson({ driver: x.car.driver }, { driver: x.driver }, aliases)));
