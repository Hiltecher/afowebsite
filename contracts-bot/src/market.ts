// Paddock Market: the predictions game. Play coins only: they can't be bought, sold, sent to anyone or swapped for anything.
//
// One Durable Object holds everything (market-book.ts), so bets are taken strictly one at a time. Every five minutes the bot's timer wakes it (tick): it opens
// a round on the Monday of race week, keeps prices in step with the lineups, locks each league when its qualifying starts, and pays out once the
// results are in the workbook and the report window has closed. Nobody has to do anything. The website talks to it through market-web.ts and Discord through
// market-discord.ts. The switch and the settings are in src/data/market.json.
import settingsJson from '../../src/data/market.json';
import season from '../../src/data/season5.json';
import { races as calendar, rules, teamName, type ContractsDoc, type Deps } from './bot';
import { DEFAULT_START, loadPlan, startOf } from './raceweek';
import { raceOnOrAfter, roleOn, type Race } from '../../src/lib/contract-rules';
import { available, londonTime, type LineupsDoc } from '../../src/lib/lineup-rules';
import { findKey, isIn, keyOf, LEAGUES, NOW_TABS, OLD_TABS, readSheet, roundIsIn, type League, type LeagueData, type SheetData } from '../../src/lib/market/data';
import { fit, outsRate, score, study } from '../../src/lib/market/pricing';
import { against, clamp, makeBoard, oddsOf, parseLeg, price, teamKey, type Crew, type Entrant, type Facts, type Market, type Option, type RaceFact, type Sims, type TitleFact } from '../../src/lib/market/markets';
import { tabUrl, withdrawn, type Tab } from '../../src/lib/sheet';
import { champions, type SeasonRuns } from '../../src/lib/market/titles';
import type { Over } from '../../src/lib/market/words';
import { Book, type BetRow, type Db } from './market-book';
import { openPost, paidPost, fixedPost, setLinks } from './market-posts';

export type Mode = 'off' | 'hidden' | 'open';
export type MarketSettings = Omit<typeof settingsJson, 'mode' | '_readme'> & { mode: Mode };
export const settings = settingsJson as unknown as MarketSettings;

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const TRIAL_BETS = 10 * MIN, TRIAL_RACE = MIN; // a test round: how long betting is open, and how long after that the made-up race is run
const LINEUPS_EVERY = 10 * MIN, SHEET_WAIT = 30 * MIN, SHEET_EVERY = HOUR, SHEET_IDLE = 6 * HOUR, STEADY = HOUR, GIVE_UP = 14 * DAY;
const leagueName = (l: League) => (l === 'L1' ? 'League 1' : 'League 2');
const hash = (s: string) => { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = (Math.imul(b, 33) + c) | 0; } return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`; };

type State = 'open' | 'locked' | 'settled' | 'cancelled';
/** A league's side of a round. `ids`: every pick there has been, in order, so Discord's buttons can name one by its number. */
export type RoundDoc = { track: string; date: string; markets: Market[]; ids: string[]; field: string[]; made: string; races: number; opened: number;
  /** Results last seen in the workbook, and since when they have read the same. */ seen?: { hash: string; at: number };
  facts?: { races: Record<string, RaceFact>; title?: TitleFact };
  /** Names and teams of those in the results, by key, for showing them. Kept out of `facts`, so that a new spelling never looks like a new result. */ who?: Record<string, { name: string; team: string }>;
  /** Level on points and wins at the end of the season, waiting for an administrator to say who takes it. */ tied?: { driver?: { key: string; name: string }[]; team?: { key: string; name: string }[] }; paidOn?: string; version: number };
/** Race wins this season in one league, by driver and by team. The workbook gives a driver one team for the whole season, so a mover's wins go with them. */
function teamWins(L: LeagueData) {
  const driver = new Map<string, number>(), team = new Map<string, number>();
  for (const c of L.rounds.flatMap((r) => r.races).filter(isIn).map((r) => r.cars.find((x) => x.place === 1)!)) { driver.set(c.key, (driver.get(c.key) ?? 0) + 1); team.set(c.team, (team.get(c.team) ?? 0) + 1); }
  return { driver, team };
}
type Row = { round: number; league: League; state: State; lock: number; doc: RoundDoc };
type Trial = { id: string; at: number; lock: number };
const LOCKED = "Drivers can only bet here as a showman. Your answers in the press pen decide which side you're on.";
type TeamCrew = { team: string; league: League; drivers: { key: string; name: string; id?: string }[] };
export type Role = { id: string; name: string; permissions?: string };
export type Person = { id: string; name: string; roles: string[]; permissions?: string };
export type Outside = {
  now(): number;
  /** A page's text, or null if it can't be read. */
  text(url: string): Promise<string | null>;
  /** A JSON file on the site's main branch. */
  file<T>(path: string): Promise<T | null>;
  kv: Deps['kv'];
  roles(): Promise<Role[]>;
  /** The member as Discord has them now, or null if they have left. */
  member(id: string): Promise<Person | null>;
  names: { member: string; admin: string };
};
export type Reply<T = object> = ({ ok: true } & T) | { ok: false; error: string; status?: number };
const no = (error: string, status = 400) => ({ ok: false as const, error, status });

export class Engine {
  readonly book: Book;
  private busy = false;
  private sims = new Map<string, Sims>();
  private roleCache: { at: number; list: Role[] } | null = null;
  private hits = new Map<string, number[]>();
  private tableCache: { at: number; rows: ReturnType<Book['table']> } | null = null;

  /** A test round, while one is on (startTrial). */
  private trial: Trial | null;

  constructor(private db: Db, private out: Outside, readonly s: MarketSettings = settings, private races: Race[] = calendar, private season_ = season as { season: number; provisionalRound?: number }) {
    this.book = new Book(db, s);
    this.trial = s.mode === 'hidden' ? JSON.parse(this.book.get('trial') || 'null') : null;
  }
  /** Coins won while hidden never count: hidden mode has a book of its own, and so has every test round. */
  get name() { return this.trial ? `trial-${this.trial.id}` : `${this.s.mode === 'open' ? '' : 'test-'}${this.s.resetEachSeason ? `s${this.season_.season}` : 'all'}`; }
  private get channel() { return this.s.mode === 'open' ? this.s.channel : 'admins'; }

  // ---------- Rounds ----------
  private rows(round?: number): Row[] {
    return this.db.exec<{ round: number; league: League; state: State; lock_at: number; doc: string }>(`SELECT * FROM rounds WHERE book = ?${round === undefined ? '' : ' AND round = ?'} ORDER BY round, league`, this.name, ...(round === undefined ? [] : [round]))
      .map((r) => ({ round: r.round, league: r.league, state: r.state, lock: r.lock_at, doc: JSON.parse(r.doc) }));
  }
  private save(r: Row) { this.db.exec('INSERT INTO rounds (book, round, league, state, lock_at, doc) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (book, round, league) DO UPDATE SET state = excluded.state, lock_at = excluded.lock_at, doc = excluded.doc', this.name, r.round, r.league, r.state, r.lock, JSON.stringify(r.doc)); }
  /** The round people see: the newest one there is a market for. */
  current(): Row[] { const at = this.db.exec<{ n: number | null }>('SELECT MAX(round) AS n FROM rounds WHERE book = ?', this.name)[0]?.n; return at == null ? [] : this.rows(at); }
  private isOpen = (r?: Row) => !!r && r.state === 'open' && this.out.now() < r.lock;
  /** When betting on a round opens: the Monday of race week. */
  opensAt(race: Race) { const d = new Date(`${race.date}T12:00:00Z`), back = (d.getUTCDay() + 6) % 7; return londonTime(new Date(d.getTime() - back * DAY).toISOString().slice(0, 10), this.s.opens).getTime(); }
  private lockAt = async (race: Race, l: League) => (await startOf({ kv: this.out.kv } as Deps, race, l).catch(() => londonTime(race.date, DEFAULT_START[l]))).getTime();
  /** The report window closes at 23:59 the day after the race. Results are final after that, unless the round is marked provisional. */
  private finalAt = (date: string) => londonTime(new Date(Date.parse(`${date}T12:00:00Z`) + DAY).toISOString().slice(0, 10), '23:59').getTime();

  /** When a closed round is expected to be paid: once its results are final and have read the same for an hour. Null while nobody can say. A test round: when its race is run. */
  private dueAt = (r: Row) => (this.trial ? this.trial.lock + TRIAL_RACE : this.season_.provisionalRound === r.round ? null : this.finalAt(r.doc.date) + STEADY);

  private tell(id: string, content: string) { this.book.post(`tell:${this.name}:${id}`, 'admins', { content: `Paddock Market: ${content}`, allowed_mentions: { parse: [] } }, this.out.now()); }

  /** The five-minute job. Each part stands on its own, so one that fails is simply tried again next time. */
  async tick(): Promise<string[]> {
    if (this.s.mode === 'off' || this.busy) return [];
    const log: string[] = [], now = this.out.now();
    this.trialStep(log);
    if (this.trial) return log;
    this.busy = true;
    try {
      await this.lockRounds(now, log);
      const all = this.rows(), row = (n: number, l: League) => all.find((r) => r.round === n && r.league === l);
      const next = raceOnOrAfter(new Date(now - 12 * HOUR).toISOString().slice(0, 10), this.races);
      const wait: { race: Race; league: League; lock: number }[] = [];
      if (next && now >= this.opensAt(next)) for (const league of LEAGUES) { const lock = await this.lockAt(next, league); if (!row(next.round, league) && now < lock) wait.push({ race: next, league, lock }); }
      const open = all.filter((r) => r.state === 'open'), due = all.filter((r) => r.state === 'locked' && now >= this.finalAt(r.doc.date)), done = all.filter((r) => r.state === 'settled');
      if (!wait.length && !open.length && !due.length && !done.length) return log;

      const sheet = await this.sheet(now, wait.length || due.length ? (wait.length ? SHEET_WAIT : SHEET_EVERY) : open.length ? SHEET_EVERY : SHEET_IDLE);
      if (!sheet) {
        if (wait.length) this.tell(`sheet:${wait[0].race.round}`, `I can't read the workbook, so Round ${wait[0].race.round} can't open yet. I'll keep trying.`);
        else if (due.length) this.tell(`sheet-pay:${due[0].round}`, `I can't read the workbook, so Round ${due[0].round} can't be paid out yet. I'll keep trying.`);
        return log;
      }
      if (sheet.fresh) { this.settle(sheet.data, now, log); for (const r of this.rows()) if (r.state === 'locked' && now - Date.parse(`${r.doc.date}T12:00:00Z`) > GIVE_UP && !r.doc.seen) { this.cancel(r.round, r.league, 'no results two weeks after the race'); this.tell(`gone:${r.round}:${r.league}`, `there are still no ${leagueName(r.league)} results for Round ${r.round}, so I called its market off and gave everyone their coins back.`); } }

      if ((wait.length || open.length) && (sheet.fresh || now - Number(this.book.get(`lineups:${this.name}`) ?? 0) >= LINEUPS_EVERY)) {
        const [lineups, contracts] = await Promise.all([this.out.file<LineupsDoc>('src/data/lineups.json'), this.out.file<ContractsDoc>('src/data/contracts.json')]);
        if (lineups && contracts && lineups.season === this.season_.season) {
          this.book.set(`lineups:${this.name}`, String(now));
          for (const w of wait) {
            const last = [...this.races].reverse().find((r) => r.date < w.race.date && row(r.round, w.league)?.state !== 'cancelled');
            if (last && !roundIsIn(sheet.data[w.league].rounds.find((r) => r.round === last.round))) { this.tell(`stale:${w.race.round}:${w.league}`, `Round ${last.round}'s ${leagueName(w.league)} results aren't in the workbook yet, so its Round ${w.race.round} market can't open. It opens by itself once they are.`); continue; }
            await this.makeRound(w.race, w.league, w.lock, sheet.data, lineups, contracts, undefined, log);
          }
          for (const r of open) { const race = this.races.find((x) => x.round === r.round); if (race && this.isOpen(r)) await this.makeRound(race, r.league, r.lock, sheet.data, lineups, contracts, this.rows(r.round).find((x) => x.league === r.league), log); }
        } else if (wait.length) this.tell(`files:${wait[0].race.round}`, `I can't read the lineups, so Round ${wait[0].race.round} can't open yet. I'll keep trying.`);
      }
      this.db.exec('DELETE FROM sessions WHERE exp < ?', now); this.db.exec('DELETE FROM codes WHERE exp < ?', now);
    } finally { this.busy = false; }
    return log;
  }

  /** The workbook. `every`: how old the copy we kept may be. Only a fresh read may settle anything. */
  private async sheet(now: number, every: number): Promise<{ data: SheetData; fresh: boolean } | null> {
    const kept = this.db.exec<{ meta: string }>("SELECT meta FROM blobs WHERE k = 'sheet'")[0]?.meta, at = Number(this.book.get('sheet:at') ?? 0);
    if (kept && now - at < every) return { data: JSON.parse(kept), fresh: false };
    // Past seasons are finished: their tabs are read again once a day.
    const old = this.db.exec<{ meta: string }>("SELECT meta FROM blobs WHERE k = 'archive'")[0]?.meta, day = now - Number(this.book.get('archive:at') ?? 0) >= DAY;
    const csv = (old && !day ? JSON.parse(old) : {}) as Partial<Record<Tab, string>>, want: Tab[] = [...NOW_TABS, ...(old && !day ? [] : OLD_TABS)];
    await Promise.all(want.map(async (t) => { const x = await this.out.text(tabUrl(t)); if (x) csv[t] = x; }));
    const data = readSheet(csv);
    if (!data) return null;
    const text = JSON.stringify(data);
    this.db.tx(() => {
      if (text !== kept) this.blob('sheet', text);
      if (!old || day) { this.blob('archive', JSON.stringify(Object.fromEntries(OLD_TABS.map((t) => [t, csv[t]])))); this.book.set('archive:at', String(now)); }
      this.book.set('sheet:at', String(now));
    });
    return { data, fresh: true };
  }
  private blob(k: string, meta: string, data: ArrayBuffer | null = null) { this.db.exec('INSERT INTO blobs (k, meta, data) VALUES (?, ?, ?) ON CONFLICT (k) DO UPDATE SET meta = excluded.meta, data = excluded.data', k, meta, data); }

  /** Opens a league's market, or brings its prices up to date. The same inputs give the same prices, so nothing moves unless something changed. */
  private async makeRound(race: Race, league: League, lock: number, sheet: SheetData, lineups: LineupsDoc, contracts: ContractsDoc, old: Row | undefined, log: string[]) {
    const L = sheet[league], { known, now: form } = study(sheet.history), weights = fit(known), started = L.rounds.filter((r) => r.races.some(isIn));
    const people = new Map<string, string>();
    for (const l of LEAGUES) { for (const d of sheet[l].drivers) people.set(d.key, d.name); for (const r of sheet[l].rounds) for (const x of r.races) for (const c of x.cars) people.set(c.key, c.name); }
    for (const k of form.keys()) if (!people.has(k.replace(/ /g, '-'))) people.set(k.replace(/ /g, '-'), k);
    const key = (name: string) => findKey(name, people, contracts.aliases), rate = (k: string) => score(weights, form.get(k.replace(/-/g, ' ')));

    const crews: TeamCrew[] = [], field: Entrant[] = [];
    for (const l of LEAGUES) for (const t of rules.teams.filter((x) => x.league === l && !withdrawn(teamName(x.name)))) {
      const inIt = lineups.rounds[race.round]?.[l]?.teams[t.name]?.drivers ?? [], hired = available(contracts.contracts, t.name, race, this.races, this.season_.season), team = teamName(t.name);
      const all = [...inIt.map((d) => ({ name: d.name, id: d.discordId })), ...hired.map((c) => ({ name: c.driver, id: c.discordId }))].map((d) => ({ ...d, key: key(d.name) }));
      crews.push({ team, league: l, drivers: all.filter((d, i) => all.findIndex((x) => x.key === d.key && (x.id || !d.id)) === i) });
      if (l !== league) continue;
      // A team that hasn't sent a lineup yet is expected to bring its main drivers. They count in the prices, but nobody can bet on them.
      const who = inIt.length ? inIt.map((d) => d.name) : hired.filter((c) => roleOn(c, race.date) === 'main').slice(0, 2).map((c) => c.driver);
      for (const name of who) { const k = key(name); if (!field.some((d) => d.key === k)) field.push({ key: k, name, team, score: rate(k), sure: inIt.length > 0 || !!this.trial }); }
    }
    if (!old && field.filter((d) => d.sure).length < this.s.minDrivers) {
      // Lineups come in through the week, so this is only worth a message once the usual reminder has gone out.
      if (lock - this.out.now() < 2 * DAY) this.tell(`few:${race.round}:${league}`, `too few ${leagueName(league)} lineups are in for a Round ${race.round} market. It opens by itself once there are ${this.s.minDrivers} drivers.`);
      return;
    }
    const plan = await loadPlan({ kv: this.out.kv } as Deps, race.round).catch(() => null), shape = L.rounds.find((r) => r.round === race.round)?.races.map((r) => r.kind) ?? (plan?.format === 'sprint' ? ['sprint', 'sprint'] as const : ['feature'] as const);
    const later = this.races.filter((r) => r.date > race.date).flatMap((r) => L.rounds.find((x) => x.round === r.round)?.races.map((x) => x.kind) ?? ['feature' as const]);
    const cars = started.flatMap((r) => r.races.filter(isIn)), winners = [...new Set(started.filter((r) => r.round < race.round).flatMap((r) => r.races.flatMap((x) => x.cars.filter((c) => c.place === 1).map((c) => c.key))))];
    // Championship: anyone on points or in this round. How often they turn up is their share of this season's races, near 1 for this round's drivers.
    const times = new Map<string, number>(), wins = new Map<string, number>();
    for (const x of cars) for (const c of x.cars) { times.set(c.key, (times.get(c.key) ?? 0) + 1); if (c.place === 1) wins.set(c.key, (wins.get(c.key) ?? 0) + 1); }
    const racers = [...L.drivers.map((d) => ({ key: d.key, team: d.team, pts: d.pts })), ...field.filter((f) => !L.drivers.some((d) => d.key === f.key)).map((f) => ({ key: f.key, team: f.team, pts: 0 }))]
      .map((d) => { const here = field.find((f) => f.key === d.key), n = times.get(d.key) ?? 0; return { ...d, team: here?.team ?? d.team, wins: wins.get(d.key) ?? 0, score: rate(d.key), starts: Math.min(1, (n + (here ? 1 : 0)) / (cars.length + 1)) }; })
      .filter((d) => (d.starts > 0 || d.pts > 0) && !withdrawn(d.team));
    const doc: RoundDoc = old?.doc ?? { track: race.track ?? `Round ${race.round}`, date: race.date, markets: [], ids: [], field: [], made: '', races: shape.length, opened: this.out.now(), version: 0 };
    const input = { league, races: [...shape], field, weights, outs: outsRate(cars.map((x) => ({ results: Object.fromEntries(x.cars.map((c) => [c.key, c.place])) }))), table: L.drivers.map((d) => d.key), winners, seed: this.season_.season * 1000 + race.round * 10 + (league === 'L1' ? 1 : 2), settings: this.s,
      title: { racers, teams: Object.fromEntries(L.teams.map((t) => [t.name, t.pts])), teamWins: Object.fromEntries(teamWins(L).team), later, scale: sheet.scale, names: Object.fromEntries(people) } };
    // Call-outs from the Motorhome (hub.ts). Without any, the question of who may bet on what is the same as before.
    const duels = JSON.parse((await this.out.kv.get(`hub:pairs:${this.s.mode}`).catch(() => null)) || 'null') as { round: number; pairs: Record<League, [string, string][]> } | null;
    if (duels?.round === race.round && duels.pairs[league]?.length) Object.assign(input, { called: duels.pairs[league] });
    const made = hash(JSON.stringify(input));
    this.blobIf('crews', JSON.stringify(crews)); this.blobIf('loud', (await this.out.kv.get(`hub:loud:${this.s.mode}`).catch(() => null)) || 'null');
    if (made === doc.made) return;
    if (this.rows(race.round).find((x) => x.league === league)?.state !== old?.state) return; // called off or locked while we looked
    const { markets, sims } = makeBoard({ ...input, old: doc.markets });
    const now = this.out.now(), ids = [...doc.ids, ...markets.flatMap((m) => m.options.map((o) => o.id)).filter((id, i, a) => !doc.ids.includes(id) && a.indexOf(id) === i)];
    this.db.tx(() => {
      this.keepSims(league, sims);
      const row: Row = { round: race.round, league, state: 'open', lock, doc: { ...doc, date: race.date, markets, ids, field: field.map((d) => d.key), made, races: shape.length, version: doc.version + 1 } };
      this.save(row);
      this.book.event(this.name, race.round, league, old ? 'repriced' : 'opened', now, { weights, drivers: field.map((d) => [d.key, Math.round(d.score * 1000) / 1000, d.sure ? 1 : 0]) });
      if (!old) {
        this.book.grantAll(this.name, race.round, now);
        this.book.post(`open:${this.name}:${race.round}:${league}`, this.channel, openPost(race.round, league, row.doc, lock, this.s, !!this.trial), now);
      }
    });
    this.tableCache = null;
    log.push(`market R${race.round} ${league}: ${old ? 'repriced' : 'opened'}, ${markets.length} questions, weights ${weights.a}/${weights.b}/${weights.front}`);
  }
  private blobIf(k: string, meta: string) { if (this.db.exec<{ meta: string }>('SELECT meta FROM blobs WHERE k = ?', k)[0]?.meta !== meta) this.blob(k, meta); }

  /** The simulated races are kept, so a parlay priced after a restart is priced from the same ones. */
  private keepSims(league: League, s: Sims) {
    this.db.exec('DELETE FROM blobs WHERE k LIKE ?', `runs:${league}%`);
    for (const [race, r] of Object.entries(s.races)) { const all = new Uint8Array(r.place.length + r.outs.length); all.set(r.place); all.set(r.outs, r.place.length); this.blob(`runs:${race}`, JSON.stringify({ drivers: r.drivers, n: r.n, before: s.before[race] }), all.buffer as ArrayBuffer); }
    const t = s.seasons[league]; if (t) { const all = new Uint8Array(t.n * 2); all.set(t.driver); all.set(t.team, t.n); this.blob(`runs:${league}.T`, JSON.stringify({ drivers: t.drivers, teams: t.teams, n: t.n }), all.buffer as ArrayBuffer); }
    this.sims.clear();
  }
  private loadSims(legs: string[]): Sims | null {
    const want = [...new Set(legs.map((l) => parseLeg(l)?.race ?? ''))].sort(), id = want.join(), had = this.sims.get(id);
    if (had) return had;
    const out: Sims = { n: 0, races: {}, seasons: {}, before: {} };
    for (const race of want) {
      const b = this.db.exec<{ meta: string; data: ArrayBuffer }>('SELECT meta, data FROM blobs WHERE k = ?', `runs:${race}`)[0];
      if (!b) return null;
      const m = JSON.parse(b.meta), d = new Uint8Array(b.data);
      out.n = m.n;
      if (race.endsWith('T')) out.seasons[race.slice(0, 2) as League] = { drivers: m.drivers, teams: m.teams, n: m.n, driver: d.subarray(0, m.n), team: d.subarray(m.n) } satisfies SeasonRuns;
      else { out.races[race] = { drivers: m.drivers, n: m.n, place: d.subarray(0, m.n * m.drivers.length), outs: d.subarray(m.n * m.drivers.length) }; out.before[race] = m.before; }
    }
    this.sims.clear(); this.sims.set(id, out);
    return out;
  }

  /** Moves the lock with /delay and /raceweek, and closes each league when its qualifying starts. Once closed it stays closed. */
  private async lockRounds(now: number, log: string[]) {
    for (const r of this.rows().filter((x) => x.state === 'open')) {
      const race = this.races.find((x) => x.round === r.round);
      if (!race) { this.cancel(r.round, r.league, 'the round is no longer on the calendar'); this.tell(`off:${r.round}:${r.league}`, `Round ${r.round} is no longer on the calendar, so I called its ${leagueName(r.league)} market off and gave everyone their coins back.`); continue; }
      const lock = await this.lockAt(race, r.league);
      if (this.rows(r.round).find((x) => x.league === r.league)?.state !== 'open') continue; // called off while we looked
      if (now < r.lock) { if (lock !== r.lock || race.date !== r.doc.date) { r.lock = lock; r.doc.date = race.date; this.save(r); } }
      if (now >= r.lock) this.close(r, now, log);
    }
  }
  private close(r: Row, now: number, log: string[]) {
    const bets = this.book.bets(this.name, { round: r.round, status: 'open' }).filter((b) => (JSON.parse(b.legs) as string[]).some((l) => l.startsWith(r.league)));
    let back = 0;
    for (const b of bets) {
      // Someone who bet as a spectator and then got the drive, or joined the team, gets that bet back.
      const crew = this.crewOf({ id: b.user, name: this.db.exec<{ name: string }>('SELECT name FROM players WHERE book = ? AND user = ?', this.name, b.user)[0]?.name ?? '' });
      const why = against(JSON.parse(b.legs), crew, this.s.driversMayBackRivals);
      if (why) { this.book.refund(b, why, now); back++; }
    }
    this.db.tx(() => { r.state = 'locked'; this.save(r); this.book.event(this.name, r.round, r.league, 'locked', now, { bets: bets.length, refunded: back }); });
    log.push(`market R${r.round} ${r.league}: locked, ${bets.length} bets${back ? `, ${back} given back` : ''}`);
  }

  // ---------- A test round ----------
  /**
   * Hidden mode only: a whole round in a few minutes, to see that everything works. It is the next round with today's prices, in a book of its own that counts
   * for nothing. Betting is open for ten minutes, then the race is made up and paid out by the same code as a real one. Drivers from teams with no lineup yet can be bet on.
   */
  async startTrial(): Promise<Reply<{ lock: number; round: number }>> {
    if (this.s.mode !== 'hidden') return no('Test rounds are only for hidden mode.');
    if (this.trial && this.rows().some((r) => r.state === 'open' || r.state === 'locked')) return no('A test round is already on.');
    if (this.busy) return no('The market is busy. Try again in a minute.');
    const now = this.out.now(), race = raceOnOrAfter(new Date(now).toISOString().slice(0, 10), this.races);
    if (!race) return no('There is no round left this season to test with.');
    this.endTrial();
    // The real round's simulated races are kept in the same place, so a test never runs beside it.
    if (now >= this.opensAt(race) - DAY || this.rows().some((r) => r.state === 'open' || r.state === 'locked')) return no(`Round ${race.round} is about to open or already open, so there can't be a test now.`);
    this.busy = true;
    try {
      const [sheet, lineups, contracts] = await Promise.all([this.sheet(now, SHEET_WAIT), this.out.file<LineupsDoc>('src/data/lineups.json'), this.out.file<ContractsDoc>('src/data/contracts.json')]);
      if (!sheet) return no("I can't read the workbook, so I can't work out any prices. Try again in a few minutes.");
      if (!lineups || !contracts) return no("I can't read the lineups or contracts. Try again in a few minutes.");
      const lock = this.out.now() + TRIAL_BETS;
      this.trial = { id: now.toString(36), at: now, lock }; this.tableCache = null;
      for (const league of LEAGUES) await this.makeRound(race, league, lock, sheet.data, lineups, contracts, undefined, []);
      if (!this.rows().length) { this.trial = null; return no(`There are fewer than ${this.s.minDrivers} drivers to bet on in both leagues.`); }
      this.book.set('trial', JSON.stringify(this.trial));
      return { ok: true, lock, round: race.round };
    } catch (e) { this.trial = null; throw e; } finally { this.busy = false; }
  }
  /** Closes betting on the test now. Its race is run a minute later. */
  hurryTrial(): Reply {
    const open = this.trial ? this.rows().filter((r) => r.state === 'open') : [], now = this.out.now();
    if (!open.length) return no('No test round is open for betting.');
    this.trial!.lock = now; this.book.set('trial', JSON.stringify(this.trial));
    for (const r of open) { r.lock = now; this.save(r); }
    this.trialStep([]);
    return { ok: true };
  }
  /** Puts the test away: everyone is back in the real market. */
  endTrial() { this.trial = null; this.book.set('trial', ''); this.tableCache = null; }
  /** Moves a test round on. Nothing here waits for the network, so whoever looks next does it. */
  trialStep(log: string[]) {
    if (!this.trial || this.busy) return;
    const now = this.out.now();
    if (now >= this.trial.at + DAY) { this.endTrial(); return; }
    for (const r of this.rows()) if (r.state === 'open' && now >= r.lock) this.close(r, now, log);
    if (now >= this.trial.lock + TRIAL_RACE) for (const r of this.rows()) if (r.state === 'locked') { const facts = this.madeUp(r); if (facts) this.payOut(r, facts, hash(JSON.stringify(facts)), now, log); }
  }
  /** A result out of the simulated races the prices came from, picked at random. One driver doesn't turn up, so that bets on him are given back. */
  private madeUp(r: Row): NonNullable<RoundDoc['facts']> | null {
    const ids = Array.from({ length: r.doc.races }, (_, i) => `${r.league}.${i}`), T = `${r.league}.T`, title = r.doc.markets.some((m) => m.id.startsWith(T)), s = this.loadSims([...ids.map((id) => `${id}:new:y`), ...(title ? [`${T}:drv:x`] : [])]);
    if (!s) return null;
    const run = Math.floor(Math.random() * s.n), races: Record<string, RaceFact> = {}, won: string[] = [...(s.before[ids[0]] ?? [])];
    const order = ids.map((id) => { const x = s.races[id], m = x.drivers.length; return { m, last: m - x.outs[run], cars: x.drivers.map((key, k) => ({ key, at: x.place[run * m + k] })).sort((a, b) => a.at - b.at) }; });
    const safe = new Set(order.map((o) => o.cars[0].key)), could = order[0].cars.filter((c) => !safe.has(c.key)), away = could[Math.floor(Math.random() * Math.min(10, could.length))]?.key;
    order.forEach((o, i) => { let n = 0; races[ids[i]] = { place: Object.fromEntries(o.cars.filter((c) => c.key !== away).map((c) => [c.key, c.at > o.last ? 'DNF' as const : ++n])), before: [...new Set(won)].sort() }; won.push(o.cars[0].key); });
    const t = s.seasons[r.league];
    return { races, ...(t ? { title: { driver: t.drivers[t.driver[run]], team: teamKey(t.teams[t.team[run]]) } } : {}) };
  }

  // ---------- Paying out ----------
  private factsOf = (rows: Row[]) => {
    const titles: Facts['titles'] = {};
    for (const r of rows) if (r.doc.facts?.title) titles[r.league] = r.doc.facts.title;
    return (round: number): Facts => ({ races: Object.assign({}, ...rows.filter((r) => r.round === round).map((r) => r.doc.facts?.races ?? {})), titles });
  };
  /** The workbook's results for a round, if they are all there. */
  private factsFrom(sheet: SheetData, r: Row): { facts: NonNullable<RoundDoc['facts']>; who: NonNullable<RoundDoc['who']>; tied?: RoundDoc['tied'] } | null {
    const L = sheet[r.league], round = L.rounds.find((x) => x.round === r.round);
    if (!roundIsIn(round)) return null;
    const races: Record<string, RaceFact> = {}, before: string[] = L.rounds.filter((x) => x.round < r.round).flatMap((x) => x.races.flatMap((y) => y.cars.filter((c) => c.place === 1).map((c) => c.key)));
    round!.races.forEach((x, i) => { races[`${r.league}.${i}`] = { place: Object.fromEntries(x.cars.map((c) => [c.key, c.place])), before: [...new Set(before)].sort() }; before.push(x.cars.find((c) => c.place === 1)!.key); });
    const who = Object.fromEntries(round!.races.flatMap((x) => x.cars.map((c) => [c.key, { name: c.name, team: teamName(c.team) }])));
    // The season is over when its last round is in.
    const off = new Set(this.rows().filter((x) => x.league === r.league && x.state === 'cancelled').map((x) => x.round)), last = Math.max(...this.races.map((x) => x.round).filter((n) => !off.has(n))) === r.round;
    if (!last || !L.drivers.length || !L.teams.length) return { facts: { races }, who };
    const { title, tied } = this.season(L, r);
    return { facts: { races, title }, who, tied };
  }
  /** Season champions: most points, then most race wins in this league. Level on both is for an administrator (decide), and that title waits. */
  private season(L: LeagueData, r: Row): { title: TitleFact; tied: NonNullable<RoundDoc['tied']> } {
    const wins = teamWins(L), tied: NonNullable<RoundDoc['tied']> = {};
    const one = (kind: 'driver' | 'team', list: { key: string; name: string; pts: number; wins: number }[]) => {
      const top = champions(list), said = this.book.get(`champion:${this.name}:${r.league}:${kind}`);
      if (top.length === 1) return top[0].key;
      const pick = top.find((x) => x.key === said); if (pick) return pick.key;
      tied[kind] = top.map(({ key, name }) => ({ key, name })); return null;
    };
    const title = { driver: one('driver', L.drivers.map((d) => ({ ...d, wins: wins.driver.get(d.key) ?? 0 }))), team: one('team', L.teams.map((t) => ({ key: teamKey(t.name), name: t.name, pts: t.pts, wins: wins.team.get(t.name) ?? 0 }))) };
    return { title, tied };
  }
  /** An administrator says who takes a title that points and wins can't settle. Pays it out there and then. */
  decide(league: League, name: string): Reply<{ name: string }> {
    const r = this.rows().reverse().find((x) => x.league === league && x.state === 'settled' && x.doc.tied && (x.doc.tied.driver || x.doc.tied.team));
    if (!r?.doc.facts?.title || 'off' in r.doc.facts.title) return no(`No ${leagueName(league)} title is waiting for a decision.`);
    const t = r.doc.tied!, find = (l?: { key: string; name: string }[]) => l?.find((x) => x.key === keyOf(name) || x.key === teamKey(name)), kind = find(t.driver) ? 'driver' : 'team', who = find(t.driver) ?? find(t.team);
    if (!who) return no(`Pick one of those who are level: ${[...(t.driver ?? []), ...(t.team ?? [])].map((x) => x.name).join(', ')}.`);
    const facts = { ...r.doc.facts, title: { ...r.doc.facts.title, [kind]: who.key } };
    this.db.tx(() => { this.book.set(`champion:${this.name}:${league}:${kind}`, who.key); r.doc.tied = { ...t, [kind]: undefined }; this.payOut(r, facts, hash(JSON.stringify(facts)), this.out.now(), []); });
    return { ok: true, name: who.name };
  }
  /** Pays rounds whose results are final, and puts right any already paid whose results have changed since. */
  private settle(sheet: SheetData, now: number, log: string[]) {
    for (const r of this.rows()) {
      if (!(r.state === 'locked' || r.state === 'settled') || now < this.finalAt(r.doc.date) || this.season_.provisionalRound === r.round) continue;
      const read = this.factsFrom(sheet, r);
      if (!read) { if (r.state === 'locked') this.tell(`late:${r.round}:${r.league}`, `${leagueName(r.league)} results for Round ${r.round} aren't in the workbook yet. I'll pay out once they are.`); continue; }
      const { facts, who, tied } = read, id = hash(JSON.stringify(facts));
      if (r.doc.paidOn === id) { const named = JSON.stringify(r.doc.who) === JSON.stringify(who); if (r.doc.seen?.hash !== id || !named) { if (r.doc.seen?.hash !== id) r.doc.seen = { hash: id, at: now }; r.doc.who = who; this.save(r); } continue; }
      // Someone may be halfway through typing them in, so they have to read the same for an hour.
      if (r.doc.seen?.hash !== id) { r.doc.seen = { hash: id, at: now }; this.save(r); continue; }
      if (now - r.doc.seen.at < STEADY) continue;
      r.doc.tied = tied; r.doc.who = who;
      for (const [kind, who] of Object.entries(tied ?? {})) this.tell(`tie:${r.league}:${kind}`, `${who!.map((x) => x.name).join(' and ')} are level on points and on race wins for the ${leagueName(r.league)} ${kind === 'driver' ? "drivers'" : "teams'"} title, so I haven't paid out bets on it. Once it is decided, use \`/marketadmin\` with "Name a champion".`);
      this.payOut(r, facts, id, now, log);
    }
  }
  private payOut(r: Row, facts: NonNullable<RoundDoc['facts']>, id: string, now: number, log: string[], state: State = 'settled') {
    const again = r.state === 'settled', was = r.doc.facts;
    this.db.tx(() => {
      r.doc.facts = facts; r.doc.paidOn = id; r.state = state; this.save(r);
      const changed = this.book.settleAll(this.name, this.factsOf(this.rows()), now, r.round);
      this.book.event(this.name, r.round, r.league, state === 'cancelled' ? 'cancelled' : again ? 'corrected' : 'paid', now, { results: facts, ...(again ? { was } : {}), bets: changed.map((b) => [b.id, b.status, b.paid]) });
      this.tableCache = null;
      const table = this.book.table(this.name), rows = this.rows(r.round), done = rows.every((x) => x.state === 'settled' || x.state === 'cancelled');
      if (again) { if (changed.length) this.book.post(`fixed:${this.name}:${r.round}:${r.league}:${id}`, this.channel, fixedPost(r.round, r.league, changed.length, JSON.stringify(was?.races) === JSON.stringify(facts.races)), now); }
      else if (done && rows.some((x) => x.state === 'settled')) {
        const top = `top:${this.name}`, was = this.book.get(top) ?? undefined; if (table[0]) this.book.set(top, table[0].user);
        this.book.post(`paid:${this.name}:${r.round}`, this.channel, paidPost(r.round, rows.map((x) => x.doc), this.book.bets(this.name, { round: r.round }), table, was, this.s, !!this.trial), now);
      }
      log.push(`market R${r.round} ${r.league}: ${state === 'cancelled' ? 'called off' : again ? 'corrected' : 'paid out'}, ${changed.length} bets`);
    });
  }
  /** Calls a league's round off: bets on it come back, and parlays go on without it. */
  cancel(round: number, league: League, why: string): boolean {
    const r = this.rows(round).find((x) => x.league === league);
    if (!r || r.state === 'cancelled') return false;
    const races = Object.fromEntries(Array.from({ length: r.doc.races }, (_, i) => [`${league}.${i}`, { off: true as const }]));
    this.payOut(r, { races }, `off:${why}`, this.out.now(), [], 'cancelled');
    return true;
  }

  // ---------- People ----------
  private crewOf(u: { id: string; name: string }): Crew & { mine: boolean } {
    const crews = JSON.parse(this.db.exec<{ meta: string }>("SELECT meta FROM blobs WHERE k = 'crews'")[0]?.meta ?? '[]') as TeamCrew[];
    // By Discord account; by name only for a driver whose account isn't on record.
    const mine = crews.filter((c) => c.drivers.some((d) => d.id === u.id || (!d.id && d.key === keyOf(u.name)))), keys = [...new Set(mine.flatMap((c) => c.drivers.map((d) => d.key)))];
    const rows = this.current();
    return { mine: mine.length > 0, keys, teams: mine.map((c) => c.team), racing: (race) => { const f = rows.find((r) => r.league === race.slice(0, 2))?.doc.field ?? []; return keys.filter((k) => f.includes(k)); } };
  }
  /** A driver only gets in as a showman, once the Motorhome says who they are. Everybody who doesn't race is always welcome. */
  private shut(u: { id: string; name: string }): boolean { const l = JSON.parse(this.db.exec<{ meta: string }>("SELECT meta FROM blobs WHERE k = 'loud'")[0]?.meta || 'null') as string[] | null; return !!l && this.crewOf(u).mine && !l.includes(u.id); }
  /** Can this person take part? Members only; in hidden mode, administrators only. */
  async allowed(p: Person | null): Promise<Reply<{ admin: boolean }>> {
    if (!p) return no('Join the AFO Discord server first.', 403);
    if (!this.roleCache || this.out.now() - this.roleCache.at > 10 * MIN) this.roleCache = { at: this.out.now(), list: await this.out.roles() };
    const named = (n: string) => this.roleCache!.list.filter((r) => r.name.trim().toLowerCase() === n.trim().toLowerCase()).map((r) => r.id), has = (ids: string[]) => ids.some((x) => p.roles.includes(x));
    const boss = (x?: string) => !!x && (BigInt(x) & 8n) !== 0n, admin = boss(p.permissions) || has(named(this.out.names.admin)) || this.roleCache.list.some((r) => boss(r.permissions) && p.roles.includes(r.id));
    if (this.s.mode !== 'open' && !admin) return no('This is not open yet.', 403);
    if (!admin && !has(named(this.out.names.member))) return no('You need the Member role on the AFO Discord server. Press Verify there first.', 403);
    return { ok: true, admin };
  }
  /** At most `most` of something a minute for each person. */
  private slow(id: string, most: number) { const now = this.out.now(), h = (this.hits.get(id) ?? []).filter((t) => now - t < MIN); if (this.hits.size > 2000) this.hits.clear(); h.push(now); this.hits.set(id, h); return h.length > most; }

  // ---------- What people see and do ----------
  private limits() { const { minStake, maxStake, maxPicks, roundCoins } = this.s; return { minStake, maxStake, maxPicks, roundCoins }; }
  /** The board everyone sees. No names of players in it. */
  board() {
    const rows = this.current(), shown = (o: Option) => ({ id: o.id, label: o.label, short: o.short, q: Math.round(clamp(o.q, this.s) * 1000) / 10, odds: oddsOf(o.q, this.s), n: this.numberOf(o.id, rows), driver: o.driver, team: o.team });
    const next = raceOnOrAfter(new Date(this.out.now()).toISOString().slice(0, 10), this.races);
    return { ...(this.trial ? { trial: true } : {}), round: rows[0]?.round ?? null, track: rows[0]?.doc.track ?? null, limits: this.limits(), next: next ? { round: next.round, track: next.track, opens: this.opensAt(next) } : null, results: this.results(rows),
      leagues: rows.map((r) => ({ league: r.league, state: this.isOpen(r) ? 'open' : r.state === 'open' ? 'locked' : r.state, lock: r.lock, due: this.dueAt(r), markets: this.isOpen(r) || r.state !== 'cancelled' ? r.doc.markets.map((m) => ({ id: m.id, kind: m.kind, title: m.title, options: m.options.map(shown), ...(m.called ? { called: true } : {}) })) : [] })) };
  }
  /**
   * The newest results that have been paid on: the facts the bets were settled by, so what people read is what they were paid by, corrections included.
   * Public, so it holds only what a results sheet does: names, teams and places.
   */
  private results(now: Row[]) {
    const at = now.some((r) => r.state === 'settled') ? now[0].round : this.db.exec<{ n: number | null }>("SELECT MAX(round) AS n FROM rounds WHERE book = ? AND state = 'settled'", this.name)[0]?.n;
    if (at == null) return null;
    const rows = (at === now[0]?.round ? now : this.rows(at)).filter((r) => r.state === 'settled');
    return { round: at, track: rows[0].doc.track, leagues: rows.map((r) => ({ league: r.league, races: Object.keys(r.doc.facts?.races ?? {}).sort().flatMap((id) => {
      const f = r.doc.facts!.races[id]; if ('off' in f) return [];
      const board = r.doc.markets.find((m) => m.id === `${id}:win`)?.options.map((o) => ({ key: o.id.split(':')[2], name: o.short, team: o.team ?? '' })) ?? [], who = (k: string) => { const d = r.doc.who?.[k] ?? board.find((x) => x.key === k); return { name: d?.name ?? k.replace(/-/g, ' '), team: d?.team ?? '' }; };
      const cars = Object.entries(f.place), names = (l: string[]) => l.map((k) => who(k).name);
      return [{ top: cars.flatMap(([k, p]) => (typeof p === 'number' ? [{ place: p, ...who(k) }] : [])).sort((a, b) => a.place - b.place).slice(0, 10), out: names(cars.filter(([, p]) => p === 'DNF').map(([k]) => k)), away: names(board.map((d) => d.key).filter((k) => !(k in f.place))) }];
    }) })) };
  }
  private pickRow(id: string) { const rows = this.current(), l = parseLeg(id), row = rows.find((r) => r.league === l?.league), option = row?.doc.markets.flatMap((m) => m.options).find((o) => o.id === id); return { row, option }; }
  /** Finds the picks on the open board and prices them for this person. */
  quote(u: { id: string; name: string }, legs: string[]): Reply<{ q: number; odds: number; sub: Record<number, number>; options: Option[]; round: number }> {
    if (!Array.isArray(legs) || !legs.length || legs.length > this.s.maxPicks || legs.some((l) => typeof l !== 'string' || l.length > 200)) return no(legs?.length > this.s.maxPicks ? `A parlay can have ${this.s.maxPicks} picks at most.` : 'Pick something first.');
    const found = legs.map((l) => this.pickRow(l));
    if (found.some((f) => f.row && !this.isOpen(f.row))) return no('Betting on this has closed.', 409);
    if (found.some((f) => !f.option)) return no('One of these picks is no longer on offer.', 409);
    if (this.shut(u)) return no(LOCKED, 403);
    const why = against(legs, this.crewOf(u), this.s.driversMayBackRivals);
    if (why) return no(why, 403);
    const options = found.map((f) => f.option!), p = price(options, options.length > 1 ? this.loadSims(legs) : null, this.s);
    return p.ok ? { ...p, options, round: found[0].row!.round } : no(p.error);
  }
  /** Places a bet. `odds` is what the person was shown: if the price has moved since, they are asked again rather than given another one. */
  bet(u: { id: string; name: string }, x: { legs: string[]; stake: number; odds: number; key: string; source: 'site' | 'discord' }): Reply<{ bet: object; coins: number; again?: true }> & { odds?: number } {
    if (typeof x.key !== 'string' || !/^[\w-]{8,64}$/.test(x.key)) return no('Something was missing from that bet. Please try again.');
    // A repeat of a bet already taken gets the same answer, even after the lock.
    if (!Array.isArray(x.legs) || x.legs.length > this.s.maxPicks) return no('Pick something first.');
    const before = this.db.exec<BetRow>('SELECT * FROM bets WHERE book = ? AND user = ? AND key = ?', this.name, u.id, x.key)[0];
    if (!before && this.slow(`bet:${u.id}`, 12)) return no('Slow down a little, then try again.', 429);
    let order: { odds: number; q: number; sub: Record<number, number>; options: Option[]; round: number };
    if (before) order = { odds: before.odds, q: before.q, sub: {}, options: x.legs.map((id) => ({ id, label: '', short: '', q: 0 })), round: before.round };
    else {
      const q = this.quote(u, x.legs);
      if (!q.ok) return q;
      if (q.odds !== x.odds) return { ...no('The price has just moved. Check it and place the bet again.', 409), odds: q.odds };
      order = q;
    }
    this.enter(u);
    const p = this.book.place(this.name, { user: u.id, name: u.name, round: order.round, key: x.key, legs: order.options.map((o) => ({ id: o.id, label: o.label })), stake: x.stake, odds: order.odds, q: order.q, sub: order.sub, source: x.source }, this.out.now());
    if (!p.ok) return no(p.error);
    this.tableCache = null;
    return { ok: true, bet: this.shown(p.bet), coins: p.coins, ...(p.again ? { again: true as const } : {}) };
  }
  coins(u: { id: string; name: string }) { this.enter(u); return this.book.balance(this.name, u.id); }
  private enter(u: { id: string; name: string }) { const c = this.current(); this.book.join(this.name, u.id, u.name, c.some((r) => r.state === 'open') ? c[0].round : null, this.out.now()); }
  private shown(b: BetRow) { return { id: b.id, round: b.round, labels: JSON.parse(b.labels) as string[], outs: b.outs ? JSON.parse(b.outs) as (string | null)[] : null, stake: b.stake, odds: b.odds, q: Math.round(b.q * 1000) / 10, status: b.status, paid: b.paid, at: b.at, note: b.dead }; }
  /**
   * How somebody's newest finished round came out. Season title bets are only settled with the season, so those from earlier rounds count in the round that settled them.
   */
  private over(bets: BetRow[]): Over | null {
    const round = this.db.exec<{ n: number | null }>("SELECT MAX(round) AS n FROM rounds WHERE book = ? AND state IN ('settled', 'cancelled')", this.name)[0]?.n;
    if (round == null) return null;
    const season = (b: BetRow) => { const outs = JSON.parse(b.outs ?? '[]') as (string | null)[]; return b.round !== round && b.status !== 'open' && (JSON.parse(b.legs) as string[]).some((l, i) => l.slice(2, 4) === '.T' && outs[i]); };
    const older = bets.filter(season), all = [...bets.filter((b) => b.round === round), ...older], done = all.filter((b) => b.status !== 'open'), n = (s: BetRow['status']) => all.filter((b) => b.status === s).length, sum = (f: (b: BetRow) => number) => done.reduce((t, b) => t + f(b), 0);
    return { round, stake: sum((b) => b.stake), back: sum((b) => b.paid), won: n('won'), lost: n('lost'), off: n('void'), open: n('open'), ...(older.length ? { season: older.length } : {}) };
  }
  me(u: { id: string; name: string }) {
    this.enter(u);
    const bets = this.book.bets(this.name, { user: u.id });
    const crew = this.crewOf(u), ids = crew.mine ? this.current().flatMap((r) => r.doc.markets.flatMap((m) => m.options.map((o) => o.id))) : [], rows = this.rows_();
    return { ok: true as const, ...(this.shut(u) ? { locked: LOCKED } : {}), name: u.name, coins: this.book.balance(this.name, u.id), place: rows.findIndex((r) => r.user === u.id) + 1, players: rows.length, over: this.over(bets), bets: bets.reverse().slice(0, 60).map((b) => this.shown(b)), barred: ids.filter((id) => against([id], crew, this.s.driversMayBackRivals)) };
  }
  private rows_() { if (!this.tableCache || this.out.now() - this.tableCache.at > MIN) this.tableCache = { at: this.out.now(), rows: this.book.table(this.name) }; return this.tableCache.rows; }
  /** The coin table, and past seasons'. Names only: no account ever leaves here. */
  table() {
    const past = this.s.resetEachSeason && this.s.mode === 'open' ? this.db.exec<{ book: string }>('SELECT DISTINCT book FROM players').map((r) => r.book).filter((b) => /^s\d+$/.test(b) && b !== this.name) : [];
    const plain = (rows: ReturnType<Book['table']>) => rows.slice(0, 200).map(({ name, coins, right, of }) => ({ name, coins, right, of }));
    const paid = this.db.exec<{ n: number | null }>("SELECT MAX(round) AS n FROM rounds WHERE book = ? AND state = 'settled'", this.name)[0]?.n ?? null;
    return { ...(this.trial ? { trial: true } : {}), season: this.season_.season, after: paid, rows: plain(this.rows_()), past: past.map((b) => ({ season: Number(b.slice(1)), rows: plain(this.book.table(b)) })).sort((a, b) => b.season - a.season) };
  }
  /** Everyone's bets on this round, once every league in the bet has locked. Before that, nothing. */
  locked() {
    if (!this.s.showBetsAfterLock) return { bets: [] };
    const rows = this.current(), shut = new Set(rows.filter((r) => !this.isOpen(r)).map((r) => r.league as string)), names = new Map(this.rows_().map((r) => [r.user, r.name]));
    if (!shut.size) return { bets: [] };
    return { bets: this.book.bets(this.name, { round: rows[0].round }).filter((b) => (JSON.parse(b.legs) as string[]).every((l) => shut.has(l.slice(0, 2)))).slice(-300).map((b) => { const { id, at, note, ...x } = this.shown(b); return { ...x, name: names.get(b.user) ?? 'Someone' }; }) };
  }
  /** One pick by its number, for Discord. */
  byNumber(league: League, n: number): string | undefined { return this.current().find((r) => r.league === league)?.doc.ids[n]; }
  private numberOf(id: string, rows: Row[]): string { const l = id.slice(0, 2) as League; return `${l[1]}${(rows.find((r) => r.league === l)?.doc.ids.indexOf(id) ?? -1).toString(36)}`; }

  // ---------- Posts for the timer to send ----------
  /** Hands out posts that are waiting. Each is marked as taken first, so two timers can't both send it. */
  takePosts() {
    return this.db.tx(() => {
      const list = this.db.exec<{ id: string; channel: string; body: string }>("SELECT id, channel, body FROM outbox WHERE state = 'wait' ORDER BY at LIMIT 5");
      for (const p of list) this.db.exec("UPDATE outbox SET state = 'taken', tries = tries + 1 WHERE id = ?", p.id);
      return list.map((p) => ({ ...p, body: JSON.parse(p.body) }));
    });
  }
  sentPost(id: string, ok: boolean, error = '') {
    this.db.exec('UPDATE outbox SET state = ? WHERE id = ?', ok ? 'sent' : 'wait', id);
    const p = this.db.exec<{ tries: number; channel: string }>('SELECT tries, channel FROM outbox WHERE id = ?', id)[0];
    if (ok || !p) return;
    if (p.tries >= 3 && p.channel !== 'admins') this.tell(`channel:${p.channel}`, `I can't post in #${p.channel} (${error.slice(0, 150)}). Check that the channel exists and that I can post there. I'll keep trying for a few hours.`);
    if (p.tries >= 60) this.db.exec("UPDATE outbox SET state = 'failed' WHERE id = ?", id);
  }

  // ---------- Website sign-in ----------
  addCode(c: { id: string; user: string; name: string; challenge: string }) { this.db.exec('INSERT INTO codes (id, user, name, challenge, exp) VALUES (?, ?, ?, ?, ?)', c.id, c.user, c.name, c.challenge, this.out.now() + 2 * MIN); }
  /** Swaps a one-time code for a session. The code is gone after the first try, right or wrong. */
  takeCode(id: string, challenge: string, session: string, exp: number): Reply<{ name: string }> {
    const c = this.db.exec<{ user: string; name: string; challenge: string; exp: number }>('SELECT * FROM codes WHERE id = ?', id)[0];
    this.db.exec('DELETE FROM codes WHERE id = ?', id);
    if (!c || c.exp < this.out.now() || c.challenge !== challenge) return no('That sign-in has expired. Please try again.', 401);
    this.db.exec('INSERT INTO sessions (id, user, name, exp, checked) VALUES (?, ?, ?, ?, ?)', session, c.user, c.name, exp, this.out.now());
    return { ok: true, name: c.name };
  }
  /** Who a session belongs to. Discord is asked again every ten minutes, so leaving the server or losing the role ends it. */
  async who(session: string): Promise<Reply<{ id: string; name: string }>> {
    const s = this.db.exec<{ user: string; name: string; exp: number; checked: number }>('SELECT * FROM sessions WHERE id = ?', session)[0];
    if (!s || s.exp < this.out.now()) return no('Please sign in again.', 401);
    if (this.slow(`all:${s.user}`, 90)) return no('Slow down a little, then try again.', 429);
    if (this.out.now() - s.checked < 10 * MIN) return { ok: true, id: s.user, name: s.name };
    const p = await this.out.member(s.user), a = await this.allowed(p);
    if (!a.ok) { this.signOut(session); return no(a.error, 401); }
    this.db.exec('UPDATE sessions SET checked = ?, name = ? WHERE id = ?', this.out.now(), p!.name, session);
    return { ok: true, id: s.user, name: p!.name };
  }
  signOut(session?: string) { if (session) this.db.exec('DELETE FROM sessions WHERE id = ?', session); else { this.db.exec('DELETE FROM sessions'); this.db.exec('DELETE FROM codes'); } }

  /** For /marketadmin. */
  status() {
    const rows = this.current(), now = this.out.now(), next = this.races.find((r) => this.opensAt(r) > now), bad = this.book.audit(this.name);
    return { mode: this.s.mode, trial: !!this.trial, book: this.name, players: this.rows_().length, rounds: rows.map((r) => ({ round: r.round, league: r.league, state: r.state, lock: r.lock, bets: this.book.bets(this.name, { round: r.round }).filter((b) => (JSON.parse(b.legs) as string[]).some((l) => l.startsWith(r.league))).length })), opens: next ? this.opensAt(next) : null, sheet: Number(this.book.get('sheet:at') ?? 0), audit: bad };
  }
}

// ---------- The Durable Object ----------
export type MarketEnv = { DISCORD_BOT_TOKEN: string; GUILD_ID: string; GITHUB_TOKEN: string; GITHUB_REPO: string; GITHUB_BRANCH: string; PENDING: KVNamespace; MEMBER_ROLE_NAME?: string; ADMIN_ROLE_NAME?: string; SITE_URL: string };
export const displayName = (m: { nick?: string | null; user: { username: string; global_name?: string | null } }) => (m.nick || m.user.global_name || m.user.username).replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 40) || 'Someone';

function outside(env: MarketEnv): Outside {
  const discord = (path: string) => fetch(`https://discord.com/api/v10/guilds/${env.GUILD_ID}${path}`, { headers: { authorization: `Bot ${env.DISCORD_BOT_TOKEN}` }, signal: AbortSignal.timeout(6000) });
  const kv = env.PENDING;
  return {
    now: Date.now,
    text: async (url) => { try { const r = await fetch(url, { signal: AbortSignal.timeout(15_000) }); if (r.ok) return await r.text(); await r.body?.cancel(); return null; } catch { return null; } },
    file: async <T>(path: string) => { try { const r = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/contents/${path}?ref=${env.GITHUB_BRANCH}`, { headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github.raw+json', 'user-agent': 'joao-contracts', 'x-github-api-version': '2022-11-28' }, signal: AbortSignal.timeout(10_000) }); return r.ok ? ((await r.json()) as T) : null; } catch { return null; } },
    kv: { get: (k) => kv.get(k), put: (k, v, o) => kv.put(k, v, o), delete: (k) => kv.delete(k) },
    roles: async () => { const r = await discord('/roles'); if (!r.ok) throw new Error(`Discord roles lookup failed (${r.status}).`); return r.json(); },
    member: async (id) => { const r = await discord(`/members/${id}`); if (r.status === 404) return null; if (!r.ok) throw new Error(`Discord member lookup failed (${r.status}).`); const m = (await r.json()) as any; return { id, name: displayName(m), roles: m.roles }; },
    names: { member: env.MEMBER_ROLE_NAME || 'Member', admin: env.ADMIN_ROLE_NAME || 'Administrator' },
  };
}

/** Only this bot's own code can reach it: a Durable Object has no address of its own. Calls are { op, ... } in, JSON out. */
export class MarketHub {
  private engine: Engine;
  constructor(state: DurableObjectState, env: MarketEnv) {
    setLinks(env.SITE_URL);
    const sql = state.storage.sql;
    // Transactions inside one another become part of the outermost one.
    let deep = false;
    this.engine = new Engine({ exec: <T>(q: string, ...v: any[]) => sql.exec(q, ...v).toArray() as T[], tx: <T>(work: () => T) => { if (deep) return work(); deep = true; try { return state.storage.transactionSync(work); } finally { deep = false; } } }, outside(env));
  }
  async fetch(req: Request): Promise<Response> {
    try { return Response.json(await call(this.engine, await req.json())); } catch (e: any) {
      console.error('market failed', e);
      return Response.json({ ok: false, status: 500, error: 'Something went wrong on our side. Please try again.' });
    }
  }
}
type Call = { op: string; [k: string]: any };
export async function call(e: Engine, c: Call): Promise<unknown> {
  // Calls with a session come from the website; those with a person, from Discord, which has already said who they are.
  const user = async (): Promise<Reply<{ id: string; name: string }>> => { if (c.session) return e.who(c.session); const p = c.person as Person, a = await e.allowed(p); return a.ok ? { ok: true, id: p.id, name: p.name } : a; };
  if (c.op !== 'tick') e.trialStep([]);
  switch (c.op) {
    case 'tick': { const log = await e.tick(); return { log, posts: e.takePosts() }; }
    case 'sent': e.sentPost(c.id, c.sent, c.error); return { ok: true };
    case 'code': { const p = c.person as Person | null, a = await e.allowed(p); if (!a.ok) return a; e.addCode({ id: c.id, user: p!.id, name: p!.name, challenge: c.challenge }); return { ok: true }; }
    case 'session': return e.takeCode(c.id, c.challenge, c.session, c.exp);
    case 'logout': e.signOut(c.session); return { ok: true };
    case 'board': case 'table': case 'locked': if (e.s.mode !== 'open') { const u = await user(); if (!u.ok) return u; } return { ok: true, ...(c.op === 'board' ? e.board() : c.op === 'table' ? e.table() : e.locked()) };
  }
  const u = await user();
  if (!u.ok) return u;
  switch (c.op) {
    case 'me': return e.me(u);
    case 'quote': { const q = e.quote(u, c.legs); return q.ok ? { ok: true, q: Math.round(q.q * 1000) / 10, odds: q.odds, labels: q.options.map((o) => o.label), coins: e.coins(u) } : q; }
    case 'bet': return e.bet(u, { legs: c.legs, stake: c.stake, odds: c.odds, key: c.key, source: c.session ? 'site' : 'discord' });
    // Discord names picks by number (market-discord.ts).
    case 'numbers': return { ok: true, legs: (c.numbers as string[]).map((n) => e.byNumber(`L${n[0]}` as League, parseInt(n.slice(1), 36)) ?? null) };
    // Only in hidden mode, where nobody but administrators gets this far.
    case 'trial': return trial(e, c.action);
    case 'admin': {
      const a = await e.allowed(c.person); if (!a.ok || !a.admin) return no('Only administrators can do this.', 403);
      if (c.action === 'cancel') return { ok: true, done: LEAGUES.filter((l) => (c.league === 'both' || c.league === l) && e.cancel(c.round, l, `called off by an administrator`)) };
      if (c.action === 'champion') return c.league === 'both' ? no('Say which league.') : e.decide(c.league, String(c.champion ?? ''));
      if (String(c.action).startsWith('trial')) return trial(e, c.action);
      if (c.action === 'signout') { e.signOut(); return { ok: true }; }
      return { ok: true, ...e.status() };
    }
  }
  return no('Unknown request.');
}
async function trial(e: Engine, action: string): Promise<Reply> {
  if (e.s.mode !== 'hidden') return no('Test rounds are only for hidden mode.');
  if (action === 'trial') return e.startTrial();
  if (action === 'trialrun') return e.hurryTrial();
  if (action === 'trialend') { e.endTrial(); return { ok: true }; }
  return no('Unknown request.');
}
