// A made-up league for the market's tests: the workbook's tabs as CSV, built from the races on record, and a market running on Node's own SQLite.
// Results are real (tests/fixtures/elo-races.json); teams, lineups and Discord accounts are invented.
import races from '../fixtures/elo-races.json';
import { Engine, settings, type MarketSettings, type Outside, type Person } from '../../contracts-bot/src/market';
import { rules } from '../../contracts-bot/src/bot';
import type { Db } from '../../contracts-bot/src/market-book';
import type { EloRace } from '../../src/lib/elo';
import type { LineupsDoc } from '../../src/lib/lineup-rules';
import { keyOf, type League } from '../../src/lib/market/data';

const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
export function memory(): Db & { raw: InstanceType<typeof DatabaseSync> } {
  const raw = new DatabaseSync(':memory:'); let deep = false;
  return {
    raw,
    exec: <T>(q: string, ...v: any[]) => { const s = raw.prepare(q), args = v.map((x) => (x instanceof ArrayBuffer ? new Uint8Array(x) : x)); return (/^\s*(SELECT|WITH)/i.test(q) ? s.all(...args) : (s.run(...args), [])).map((r: any) => { for (const k in r) if (r[k] instanceof Uint8Array) r[k] = r[k].slice().buffer; return r; }) as T[]; },
    tx: (work) => { if (deep) return work(); deep = true; raw.exec('BEGIN'); try { const r = work(); raw.exec('COMMIT'); return r; } catch (e) { raw.exec('ROLLBACK'); throw e; } finally { deep = false; } },
  };
}

export const title = (k: string) => k.split(' ').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
export const FEATURE = [0, 25, 18, 15, 12, 10, 8, 6, 4, 2, 1], SPRINT = [0, 12, 9, 7, 6, 5, 4, 3, 2, 1, 0.5];
export const CALENDAR = [{ round: 1, date: '2026-10-31', track: 'Bahrain' }, { round: 2, date: '2026-11-14', track: 'Miami' }, { round: 3, date: '2026-11-21', track: 'Istanbul' }];
const all = races as unknown as EloRace[];
/** The races of a round and league, as they happened. */
export const real = (round: number, league: League) => all.filter((r) => r.round === round && r.league === league);
const teamsOf = (l: League) => rules.teams.filter((t) => t.league === l && t.name !== 'Hawk GP').map((t) => t.name);
/** Two drivers to a team, in the order they appear. */
export function cars(league: League, keys: string[]) { const t = teamsOf(league); return keys.map((k, i) => ({ key: k, name: title(k), team: t[Math.floor(i / 2) % t.length] })); }

type Book = { rounds: Record<number, Record<League, EloRace['results'][]>> };
export function workbook(b: Book, columns: Record<number, number> = { 1: 1, 2: 2, 3: 1 }): Record<string, string> {
  const out: Record<string, string> = {}, old = all.filter((r) => r.round === null), per = Math.ceil(old.length / 4);
  for (let s = 0; s < 4; s++) {
    const mine = old.slice(s * per, (s + 1) * per), who = [...new Set(mine.flatMap((r) => Object.keys(r.results)))];
    out[`s${s + 1}Drivers`] = [`POS,DRIVER,TEAM,POINTS,DIF,${mine.map((_, i) => `X${i + 1}`).join()}`, ...who.map((k, i) => `${i + 1},${title(k)},T,0,0,${mine.map((r) => (r.results[k] === undefined ? '--' : r.results[k] === 'DNF' ? 'OUT' : r.results[k])).join()}`)].join('\n');
  }
  out.points = ['POS,FEATURE PTS,SPRINT PTS', ...FEATURE.slice(1).map((p, i) => `${i + 1},${p},${SPRINT[i + 1]}`)].join('\n');
  for (const league of ['L1', 'L2'] as const) {
    const heads: string[] = [], subs: string[] = [], cols: (EloRace['results'] | undefined)[] = [], kinds: number[][] = [];
    for (const c of CALENDAR) for (let i = 0; i < columns[c.round]; i++) { heads.push(i ? '' : `R${c.round} ${c.track}`); subs.push(columns[c.round] > 1 ? `SPRINT ${i + 1}` : 'FEATURE'); kinds.push(columns[c.round] > 1 ? SPRINT : FEATURE); cols.push(b.rounds[c.round]?.[league]?.[i]); }
    const who = cars(league, [...new Set([...all.filter((r) => r.league === league && r.round !== null).flatMap((r) => Object.keys(r.results)), ...cols.flatMap((c) => Object.keys(c ?? {}))])]);
    const pts = (k: string) => cols.reduce((t, c, i) => t + (typeof c?.[k] === 'number' ? kinds[i][c[k] as number] ?? 0 : 0), 0);
    out[`${league.toLowerCase()}Results`] = [`DRIVER,TEAM,${heads.join()}`, `,,${subs.join()}`, ...who.map((d) => `${d.name},${d.team},${cols.map((c) => c?.[d.key] ?? '').join()}`)].join('\n');
    out[`${league.toLowerCase()}Standings`] = [`POS,DRIVER,TOTAL`, `,,`, ...who.map((d) => ({ d, p: pts(d.key) })).sort((a, z) => z.p - a.p).map((x, i) => `${i + 1},${x.d.name},${x.p}`)].join('\n');
    const teams = [...new Set(who.map((d) => d.team))].map((t) => ({ t, p: who.filter((d) => d.team === t).reduce((s, d) => s + pts(d.key), 0) })).sort((a, z) => z.p - a.p);
    out[`${league.toLowerCase()}Constructors`] = ['POS,TEAM,TOTAL', ',,', ...teams.map((x, i) => `${i + 1},${x.t},${x.p}`)].join('\n');
  }
  return out;
}
export const idOf = (key: string) => `d-${key.replace(/ /g, '-')}`;
export function lineups(round: number, who: Record<League, { name: string; team: string; key: string }[]>): LineupsDoc {
  const side = (l: League) => { const teams: any = {}; for (const c of who[l]) { const t = rules.teams.find((x) => x.name === c.team)!.name; (teams[t] ??= { drivers: [], by: 'x', at: '' }).drivers.push({ name: c.name, discordId: idOf(c.key) }); } return { teams }; };
  return { season: 5, rounds: { [round]: { L1: side('L1'), L2: side('L2') } }, bans: [] };
}
const GIDS: Record<string, string> = { '1285198487': 'l1Standings', '46154732': 'l1Constructors', '402206116': 'l1Results', '990591274': 'l2Standings', '1993429794': 'l2Constructors', '2114979326': 'l2Results', '1862009447': 'points', '322198103': 's1Drivers', '684835433': 's2Drivers', '514850249': 's3Drivers', '1547622109': 's4Drivers' };
export const ROLES = [{ id: 'r-member', name: 'Member', permissions: '0' }, { id: 'r-admin', name: 'Administrator', permissions: '0' }, { id: 'r-boss', name: 'Owner', permissions: '8' }];

export class World {
  time = Date.parse('2026-11-09T12:00:00Z');
  book: Book = { rounds: { 1: { L1: real(1, 'L1').map((r) => r.results), L2: real(1, 'L2').map((r) => r.results) } } };
  sheetUp = true; reads = 0;
  lineups: LineupsDoc = lineups(2, { L1: cars('L1', Object.keys(real(2, 'L1')[0].results)), L2: cars('L2', Object.keys(real(2, 'L2')[0].results)) });
  contracts: any = { season: 5, updated: '', aliases: {}, contracts: [] };
  kv = new Map<string, string>(); members = new Map<string, Person>(); provisional?: number; calendar = CALENDAR;
  out: Outside = {
    now: () => this.time,
    text: async (url) => { this.reads++; return this.sheetUp ? workbook(this.book)[GIDS[/gid=(\d+)/.exec(url)![1]]] ?? null : null; },
    file: async <T>(p: string) => structuredClone(p.includes('lineups') ? this.lineups : this.contracts) as T,
    kv: { get: async (k) => this.kv.get(k) ?? null, put: async (k, v) => void this.kv.set(k, v), delete: async (k) => void this.kv.delete(k) },
    roles: async () => ROLES, member: async (id) => this.members.get(id) ?? null, names: { member: 'Member', admin: 'Administrator' },
  };
  db = memory(); s: MarketSettings;
  constructor(s: Partial<MarketSettings> = {}) { this.s = { ...settings, mode: 'open', ...s }; }
  engine() { const w = this; return new Engine(this.db, this.out, this.s, this.calendar, { season: 5, get provisionalRound() { return w.provisional; } }); }
  at(iso: string) { this.time = Date.parse(iso); }
}
export const person = (id: string, name = id, roles = ['r-member']): Person => ({ id, name, roles });
export { keyOf };
