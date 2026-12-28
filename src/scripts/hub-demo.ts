// The demo of the Motorhome: the real rules on the real grid, with invented accounts, kept in this tab only. It runs on previews, never on afoleague.uk.
// The first time, a few drivers and bosses have already said something, so that nobody walks into an empty paddock. None of it is real.
import { Hub, type Person } from '../lib/hub/engine';
import settings from '../data/hub.json';
import { keepDemo, onSite } from './hub';

const KEY = 'afo-hub-demo-book-3', HOUR = 3_600_000;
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
/** Who is loud and who is calm in the demo, and who holds the belts. */
const LOUD = ['murat-goodman', 'jacob-ordonez', 'arda-simsek', 'david-xiong', 'piotr-syldatk'], CALM = ['ryan-hawk', 'walter-dunk', 'leonidas-buyo', 'aiden-closiraid', 'mike-van-doorn'], BELTS = { L1: 'frederick-nicholls', L2: 'david-xiong' } as const;
/** What has gone on before you came in. `later`: some hours pass. */
function talk(hub: Hub, later: (hours: number) => void) {
  const you = 'mano-manikandan', person = (key: string): Person => ({ id: hub.racer(key)?.id ?? key, name: '', admin: false, key, teams: [] }), boss = (team: string): Person => ({ id: `boss:${team}`, name: team, admin: false, teams: [team] });
  const told = (key: string, tones: number[]) => tones.forEach((tone, i) => hub.put('said', { id: `${key}:${i}`, key, tone: tone as 1, at: Date.now() - (40 - i) * 24 * HOUR })); for (const k of LOUD) told(k, k === 'murat-goodman' ? [2, 2, 2, 2, 2, 2] : [2, 2, 1, 2, 2]); for (const k of CALM) told(k, k === 'aiden-closiraid' ? [-2, -2, -2, -2, -2, -2] : [-2, -1, -2, -2, -2]); told(you, [1, -1, 1]);
  for (const l of ['L1', 'L2'] as const) if (hub.racer(BELTS[l])) hub.put('belt', { id: l, holder: BELTS[l], since: 5, defences: 1, ducks: 0, past: [], last: 'call' });
  hub.tick(); let n = 0; const said = new Set<string>(), press = (key: string) => hub.view(person(key)).driver?.press ?? [];
  const answer = (me: Person, id: string, pick: number) => { hub.act(me, { do: 'answer', id, pick }); n++; later(1.2); };
  // Drivers of both leagues, taking turns, each with a different sort of question if there is one.
  const sorts = new Set<string>(), big = (id = '') => (/win/.test(id) ? 0 : /podium|leads/.test(id) ? 1 : 2), all = hub.grid.racers.filter((r) => r.key !== you && !LOUD.includes(r.key) && !CALM.includes(r.key) && r.seats.some((s) => s.role === 'main') && press(r.key).length);
  for (let i = 0; i < 8; i++) { const l = i % 2 ? 'L2' : 'L1', at = (r: (typeof all)[number]) => press(r.key)[0]?.q.id.replace(/-\d+$/, ''), left = all.filter((r) => !said.has(r.key) && r.seats[0].league === l && at(r)), r = [...left].sort((x, y) => big(at(x)) - big(at(y))).find((r) => !sorts.has(at(r))) ?? left[0]; if (!r) continue; sorts.add(at(r)); said.add(r.key); answer(person(r.key), press(r.key)[0].id, [1, 0, 2, 3][i % 4]); }
  // Two bosses, somebody who answers his boss, and somebody who was talked about and answers back.
  let b = 0; for (const t of [...hub.grid.teams].sort((x, y) => Number(x.league === 'L2') - Number(y.league === 'L2')).filter((t, i, l) => i % 3 === 0 || i > l.length - 4)) { const p = b < 3 && t.name !== 'Camber Powerhouse' && hub.view(boss(t.name)).teams[0]?.press[0]; if (p) { answer(boss(t.name), p.id, [2, 1, 3][b]); b++; } }
  let back = 0; for (const r of hub.grid.racers) { const p = back < 3 && r.key !== you && press(r.key).find((p) => p.reply || p.back); if (p) { answer(person(r.key), p.id, back % 3); back++; } }
  // A rumour, somebody who is open to offers, and a call-out that was taken.
  const free = hub.grid.racers.filter((r) => r.key !== you && !r.next && r.seats[0]?.role === 'main'), one = free.find((r) => r.seats[0].league === 'L1'), two = free.find((r) => r.seats[0].league === 'L2'), to = hub.grid.teams.find((t) => t.league === 'L1' && t.name !== one?.seats[0].team && t.name !== 'Camber Powerhouse');
  if (one && to) hub.act(person(one.key), { do: 'rumour', team: to.name, when: 'next' }); later(1); if (two) hub.act(person(two.key), { do: 'open', level: 'everyone', when: 'next' }); later(1);
  // CCB News hear from a sportsman, and Loose Wheelnut from a showman.
  for (const what of ['day', 'solo', 'verdict']) { hub.tick(); for (const r of hub.grid.racers) { const p = press(r.key).find((p) => p.q.id.startsWith(what)); if (p && r.key !== you && !(what === 'day' && r.key === 'aiden-closiraid')) answer(person(r.key), p.id, what === 'solo' ? 3 : what === 'day' ? 0 : 1); } }
  // One showman walks away from a call-out, and a sportsman takes one.
  const calls = (from: string, to: string, yes: boolean) => { hub.act(person(from), { do: 'call', league: 'L1', key: to, line: 3 }); const x = hub.view(person(to)).driver?.calls.find((x) => x.state === 'asked' && x.a.key === from); if (x) hub.act(person(to), { do: 'answerCall', id: x.id, yes, line: 1 }); later(0.7); };
  calls('jacob-ordonez', 'arda-simsek', false); calls('jacob-ordonez', 'leonidas-buyo', true);
  // A showman joins in where nobody asked him, and gets an answer.
  const join = (key: string, id: string) => { const l = hub.view(person(key)).driver?.fame?.jumps[id]; if (l) hub.act(person(key), { do: 'jump', id, pick: l.length - 1, line: l.at(-1)!.text }); };
  const loud = hub.open_().quotes.find((q) => !q.boss && !q.from && q.league === 'L1' && q.kind !== 'day' && !LOUD.includes(q.key) && !!hub.view(person('murat-goodman')).driver?.fame?.jumps[q.id]); if (loud) { join('murat-goodman', loud.id); later(0.6); const p = press(loud.key).find((p) => p.q.text.includes('jumped in')); if (p) answer(person(loud.key), p.id, 2); }
  const own = press(you).find((p) => !p.reply); if (own) { answer(person(you), own.id, 1); const q = hub.open_().quotes.find((q) => q.key === you); if (q) join('piotr-syldatk', q.id); }
  // And somebody has picked a fight with you.
  hub.act(person('piotr-syldatk'), { do: 'call', league: 'L2', key: you, line: 2 });
}
