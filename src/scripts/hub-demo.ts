// The demo of the Motorhome: the real rules on the real grid, with invented accounts, kept in this tab only. It runs on previews, never on afoleague.uk.
// The first time, a few drivers and bosses have already said something, so that nobody walks into an empty paddock. None of it is real.
import { Hub, type Person } from '../lib/hub/engine';
import settings from '../data/hub.json';
import { keepDemo, onSite } from './hub';

const KEY = 'afo-hub-demo-book-2', HOUR = 3_600_000;
let started: Promise<Hub> | null = null;
export const startDemo = () => (started ??= start());
async function start(): Promise<Hub> {
  if (onSite()) throw new Error('Not here.');
  const grid = await fetch('/motorhome/demo.json').then((r) => r.json()), held = new Map<string, any>();
  try { for (const r of JSON.parse(sessionStorage.getItem(KEY) ?? '[]')) held.set(r.kind + r.id, r); } catch { /* nothing kept */ }
  const fresh = !held.size; let busy = fresh, ago = 0;
  const keep = () => { if (!busy) try { sessionStorage.setItem(KEY, JSON.stringify([...held.values()])); } catch { /* the demo forgets, that's all */ } };
  // The newest round is moved to the day before yesterday, so the press are still there.
  const last = Math.max(0, ...grid.rounds.map((r: any) => r.round)); for (const r of grid.races) if (r.round === last) r.date = new Date(Date.now() - 2 * 24 * HOUR).toISOString().slice(0, 10); for (const r of grid.rounds) r.final = true;
  const hub = new Hub({ all: () => [...held.values()], put: (kind, id, body) => { held.set(kind + id, { kind, id, body }); keep(); }, drop: (kind, id) => { held.delete(kind + id); keep(); } }, { now: () => Date.now() - ago, id: () => Math.random().toString(36).slice(2, 12) }, { ...(settings as any), mode: 'hidden', perks: true, mediaDays: 21 }, grid);
  if (fresh) { try { ago = 27 * HOUR; talk(hub, (h) => { ago = Math.max(0, ago - h * HOUR); }); } catch (e) { console.error(e); } ago = 0; busy = false; hub.takeNotes(999); keep(); }
  keepDemo(hub.open_()); return hub;
}
/** Something he said some time ago, for the bar only. */
const held = (hub: Hub, key: string, tone: number, at: number) => hub.once(key, tone, at);
/** What has gone on before you came in. `later`: some hours pass. */
function talk(hub: Hub, later: (hours: number) => void) {
  const you = 'mano-manikandan', person = (key: string): Person => ({ id: hub.racer(key)?.id ?? key, name: '', admin: false, key, teams: [] }), boss = (team: string): Person => ({ id: `boss:${team}`, name: team, admin: false, teams: [team] });
  hub.tick(); let n = 0; const said = new Set<string>(), press = (key: string) => hub.view(person(key)).driver?.press ?? [];
  const answer = (me: Person, id: string, pick: number) => { hub.act(me, { do: 'answer', id, pick }); n++; later(1.2); };
  // Drivers of both leagues, taking turns, each with a different sort of question if there is one.
  const sorts = new Set<string>(), big = (id = '') => (/win/.test(id) ? 0 : /podium|leads/.test(id) ? 1 : 2), all = hub.grid.racers.filter((r) => r.key !== you && r.seats.some((s) => s.role === 'main') && press(r.key).length);
  for (let i = 0; i < 8; i++) { const l = i % 2 ? 'L2' : 'L1', at = (r: (typeof all)[number]) => press(r.key)[0]?.q.id.replace(/-\d+$/, ''), left = all.filter((r) => !said.has(r.key) && r.seats[0].league === l && at(r)), r = [...left].sort((x, y) => big(at(x)) - big(at(y))).find((r) => !sorts.has(at(r))) ?? left[0]; if (!r) continue; sorts.add(at(r)); said.add(r.key); answer(person(r.key), press(r.key)[0].id, [1, 0, 2, 3][i % 4]); }
  // Two bosses, somebody who answers his boss, and somebody who was talked about and answers back.
  let b = 0; for (const t of [...hub.grid.teams].sort((x, y) => Number(x.league === 'L2') - Number(y.league === 'L2')).filter((t, i, l) => i % 3 === 0 || i > l.length - 4)) { const p = b < 3 && t.name !== 'Camber Powerhouse' && hub.view(boss(t.name)).teams[0]?.press[0]; if (p) { answer(boss(t.name), p.id, [2, 1, 3][b]); b++; } }
  let back = 0; for (const r of hub.grid.racers) { const p = back < 3 && r.key !== you && press(r.key).find((p) => p.reply || p.back); if (p) { answer(person(r.key), p.id, back % 3); back++; } }
  // A rumour, somebody who is open to offers, and a call-out that was taken.
  const free = hub.grid.racers.filter((r) => r.key !== you && !r.next && r.seats[0]?.role === 'main'), one = free.find((r) => r.seats[0].league === 'L1'), two = free.find((r) => r.seats[0].league === 'L2'), to = hub.grid.teams.find((t) => t.league === 'L1' && t.name !== one?.seats[0].team && t.name !== 'Camber Powerhouse');
  if (one && to) hub.act(person(one.key), { do: 'rumour', team: to.name, when: 'next' }); later(1); if (two) hub.act(person(two.key), { do: 'open', level: 'everyone', when: 'next' }); later(1);
  for (const l of ['L1', 'L2'] as const) { const [a, c] = hub.grid.table[l].map((t) => t.key).filter((k) => k !== you && hub.racer(k)?.seats[0]?.league === l).slice(1, 3); if (!a || !c) continue; hub.act(person(a), { do: 'call', league: l, key: c, line: 1 }); const x = hub.view(person(c)).driver?.calls.find((x) => x.state === 'asked'); if (x) hub.act(person(c), { do: 'answerCall', id: x.id, yes: true, line: 2 }); later(0.5); }
  // One who has always been loud and one who never is, both with a sponsor by now, and what the press do with them before the next race.
  const known = (key: string, tone: number) => { const t = Date.now(); for (let i = 0; i < 8; i++) held(hub, key, tone, t - (40 - i) * 24 * HOUR); }; known('murat-goodman', 2); known('mike-van-doorn', -2); for (const [i, tone] of [1, -1, 1].entries()) held(hub, you, tone, Date.now() - (30 - i) * 24 * HOUR); hub.tick(); later(0.5);
  for (const key of ['murat-goodman', 'mike-van-doorn']) { const b = hub.view(person(key)).driver?.fame?.bid; if (b) hub.act(person(key), { do: 'sponsor', id: b.id, brand: b.options[0].brand }); later(0.7); }
  for (const what of ['solo', 'verdict']) { hub.tick(); for (const r of hub.grid.racers) { const p = press(r.key).find((p) => p.q.id.startsWith(what)); if (p && r.key !== you) answer(person(r.key), p.id, what === 'solo' ? 3 : 1); } }
  // And somebody has picked a fight with you.
  const me = hub.racer(you), l = me?.seats[0]?.league, from = me && l && hub.rivals(me.key, l).find((r) => r.why && r.free)?.key; if (from && l) hub.act(person(from), { do: 'call', league: l, key: me!.key, line: 2 });
}
