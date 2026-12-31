// Paddock Market's books: coins, bets and who has been paid what. Runs on the SQLite inside the market's Durable Object (market.ts), and on Node's own
// SQLite in tests. Every change to coins is a new line in `ledger`, which can't be edited or deleted; a balance is always the sum of its lines.
// Nothing here waits for the network, so each step happens completely or not at all, one at a time.
import { returns, settle, type Facts, type Outcome } from '../../src/lib/market/markets';

type Value = string | number | null | ArrayBuffer;
export type Db = { exec<T = Record<string, any>>(query: string, ...values: Value[]): T[]; tx<T>(work: () => T): T };
export type BetRow = { id: number; book: string; user: string; round: number; key: string; legs: string; labels: string; stake: number; odds: number; q: number; sub: string; status: Status; paid: number; outs: string | null; dead: string | null; source: string; at: number; done: number | null };
type Status = 'open' | 'won' | 'lost' | 'void';
export type Order = { user: string; name: string; round: number; key: string; legs: { id: string; label: string }[]; stake: number; odds: number; q: number; sub: Record<number, number>; source: 'site' | 'discord' };
export type Limits = { roundCoins: number; minStake: number; maxStake: number; maxBetsPerRound: number };

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS players (book TEXT, user TEXT, name TEXT, at INTEGER, PRIMARY KEY (book, user)) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS ledger (id INTEGER PRIMARY KEY, book TEXT NOT NULL, user TEXT NOT NULL, round INTEGER, kind TEXT NOT NULL, amount INTEGER NOT NULL, bet INTEGER, ref TEXT NOT NULL UNIQUE, note TEXT, at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS ledger_user ON ledger (book, user)`,
  `CREATE TRIGGER IF NOT EXISTS ledger_no_edit BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT, 'the ledger is append only'); END`,
  `CREATE TRIGGER IF NOT EXISTS ledger_no_delete BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT, 'the ledger is append only'); END`,
  // The last line of defence: whatever the code above it does, nobody goes below nothing.
  `CREATE TRIGGER IF NOT EXISTS ledger_not_below_zero BEFORE INSERT ON ledger WHEN NEW.amount < 0 BEGIN SELECT RAISE(ABORT, 'not enough coins') WHERE (SELECT COALESCE(SUM(amount), 0) FROM ledger WHERE book = NEW.book AND user = NEW.user) + NEW.amount < 0; END`,
  `CREATE TABLE IF NOT EXISTS bets (id INTEGER PRIMARY KEY, book TEXT NOT NULL, user TEXT NOT NULL, round INTEGER NOT NULL, key TEXT NOT NULL, legs TEXT NOT NULL, labels TEXT NOT NULL, stake INTEGER NOT NULL, odds INTEGER NOT NULL, q REAL NOT NULL, sub TEXT NOT NULL, status TEXT NOT NULL, paid INTEGER NOT NULL DEFAULT 0, outs TEXT, dead TEXT, source TEXT NOT NULL, at INTEGER NOT NULL, done INTEGER, UNIQUE (book, user, key))`,
  `CREATE TABLE IF NOT EXISTS rounds (book TEXT, round INTEGER, league TEXT, state TEXT NOT NULL, lock_at INTEGER NOT NULL, doc TEXT NOT NULL, PRIMARY KEY (book, round, league)) WITHOUT ROWID`,
  // What happened and when: opened, locked, paid out, corrected, called off. Never edited.
  `CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, book TEXT, round INTEGER, league TEXT, kind TEXT NOT NULL, at INTEGER NOT NULL, data TEXT)`,
  `CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS blobs (k TEXT PRIMARY KEY, meta TEXT NOT NULL, data BLOB)`,
  `CREATE TABLE IF NOT EXISTS outbox (id TEXT PRIMARY KEY, channel TEXT NOT NULL, body TEXT NOT NULL, state TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user TEXT NOT NULL, name TEXT NOT NULL, exp INTEGER NOT NULL, checked INTEGER NOT NULL) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS codes (id TEXT PRIMARY KEY, user TEXT NOT NULL, name TEXT NOT NULL, challenge TEXT NOT NULL, exp INTEGER NOT NULL) WITHOUT ROWID`,
];
export type Placed = { ok: true; bet: BetRow; coins: number; again?: true } | { ok: false; error: string };

export class Book {
  constructor(private db: Db, private limits: Limits) { for (const s of SCHEMA) db.exec(s); }

  balance(book: string, user: string): number { return this.db.exec<{ n: number }>('SELECT COALESCE(SUM(amount), 0) AS n FROM ledger WHERE book = ? AND user = ?', book, user)[0].n; }
  /** Adds a line unless one with this `ref` exists, so doing the same thing twice changes nothing. */
  private line(book: string, user: string, round: number | null, kind: string, amount: number, bet: number | null, ref: string, at: number, note: string | null = null) {
    this.db.exec('INSERT INTO ledger (book, user, round, kind, amount, bet, ref, note, at) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM ledger WHERE ref = ?)', book, user, round, kind, amount, bet, ref, note, at, ref);
  }
  private grant(book: string, user: string, round: number, now: number) { this.line(book, user, round, 'round', this.limits.roundCoins, null, `round:${book}:${round}:${user}`, now); }

  /** Someone's first visit in a book, or a new display name. They get the coins of the round that is on. */
  join(book: string, user: string, name: string, round: number | null, now: number) {
    this.db.tx(() => {
      const was = this.db.exec<{ name: string }>('SELECT name FROM players WHERE book = ? AND user = ?', book, user)[0];
      if (!was) this.db.exec('INSERT INTO players (book, user, name, at) VALUES (?, ?, ?, ?)', book, user, name, now);
      else if (was.name !== name) this.db.exec('UPDATE players SET name = ? WHERE book = ? AND user = ?', name, book, user);
      if (round !== null) this.grant(book, user, round, now);
    });
  }
  /** Everyone's coins for a round. Safe to run again. */
  grantAll(book: string, round: number, now: number) {
    this.db.tx(() => { for (const { user } of this.db.exec<{ user: string }>('SELECT user FROM players WHERE book = ?', book)) this.grant(book, user, round, now); });
  }

  place(book: string, o: Order, now: number): Placed {
    const no = (error: string): Placed => ({ ok: false, error }), L = this.limits, legs = JSON.stringify(o.legs.map((l) => l.id));
    return this.db.tx(() => {
      const again = this.db.exec<BetRow>('SELECT * FROM bets WHERE book = ? AND user = ? AND key = ?', book, o.user, o.key)[0];
      if (again) return again.legs === legs && again.stake === o.stake ? { ok: true, bet: again, coins: this.balance(book, o.user), again: true } : no('That bet was already placed. Start a new one.');
      if (!Number.isSafeInteger(o.stake) || o.stake < L.minStake) return no(`The smallest bet is ${L.minStake} coins.`);
      if (o.stake > L.maxStake) return no(`The most you can put on one bet is ${L.maxStake} coins.`);
      const coins = this.balance(book, o.user);
      if (coins < o.stake) return no(`You have ${coins} coins, so you can't bet ${o.stake}.`);
      const mine = this.db.exec<{ legs: string; stake: number }>('SELECT legs, stake FROM bets WHERE book = ? AND user = ? AND round = ?', book, o.user, o.round);
      if (mine.length >= L.maxBetsPerRound) return no(`That's ${L.maxBetsPerRound} bets this round, which is the limit.`);
      // The limit is for the same picks however many times they are placed, and in whatever order.
      const same = (x: string) => JSON.stringify((JSON.parse(x) as string[]).sort()), on = mine.filter((b) => same(b.legs) === same(legs)).reduce((t, b) => t + b.stake, 0);
      if (on + o.stake > L.maxStake) return no(`You already have ${on} coins on that. The most is ${L.maxStake}.`);
      this.db.exec('INSERT INTO bets (book, user, round, key, legs, labels, stake, odds, q, sub, status, source, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        book, o.user, o.round, o.key, legs, JSON.stringify(o.legs.map((l) => l.label)), o.stake, o.odds, o.q, JSON.stringify(o.sub), 'open', o.source, now);
      const bet = this.db.exec<BetRow>('SELECT * FROM bets WHERE book = ? AND user = ? AND key = ?', book, o.user, o.key)[0];
      this.line(book, o.user, o.round, 'bet', -o.stake, bet.id, `bet:${bet.id}`, now);
      return { ok: true, bet, coins: coins - o.stake };
    });
  }

  /** What a bet has paid so far, corrections included. Read from the ledger, never from the bet. */
  private paid(bet: number): { sum: number; lines: number } { return this.db.exec<{ sum: number; lines: number }>("SELECT COALESCE(SUM(amount), 0) AS sum, COUNT(*) AS lines FROM ledger WHERE bet = ? AND kind <> 'bet'", bet)[0]; }
  /**
   * Brings a bet's payments to what they should be, by paying the difference. Run it as often as you like: once it is right, there is no difference.
   * Taking coins back never leaves anyone below nothing; whatever they no longer have is written off, and noted.
   */
  private bring(b: BetRow, status: Status, pay: number, outs: (Outcome | null)[] | null, now: number, dead: string | null = null): boolean {
    const { sum, lines } = this.paid(b.id), due = pay - sum;
    let short = 0, change = due;
    if (due < 0) { const have = this.balance(b.book, b.user); change = Math.max(due, -have); short = change - due; }
    if (change || short) this.line(b.book, b.user, b.round, lines ? 'correction' : status === 'void' ? 'refund' : 'win', change, b.id, `bet:${b.id}:${lines + 1}`, now, short ? `${short} written off` : null);
    const text = outs && JSON.stringify(outs);
    if (b.status === status && b.paid === pay && b.outs === text) return false;
    this.db.exec('UPDATE bets SET status = ?, paid = ?, outs = ?, dead = COALESCE(?, dead), done = ? WHERE id = ?', status, pay, text, dead, now, b.id);
    return b.status !== status || b.paid !== pay;
  }

  bets(book: string, where: { user?: string; round?: number; status?: Status } = {}): BetRow[] {
    const parts = ['book = ?'], values: Value[] = [book];
    for (const [k, v] of Object.entries(where)) if (v !== undefined) { parts.push(`${k} = ?`); values.push(v); }
    return this.db.exec<BetRow>(`SELECT * FROM bets WHERE ${parts.join(' AND ')} ORDER BY id`, ...values);
  }
  /** Settles what can be settled. `again`: a round whose results changed, so its finished bets are worked out once more. Returns the bets that changed. */
  settleAll(book: string, factsOf: (round: number) => Facts, now: number, again?: number): BetRow[] {
    return this.db.tx(() => {
      const todo = this.db.exec<BetRow>("SELECT * FROM bets WHERE book = ? AND dead IS NULL AND (status = 'open' OR round = ?) ORDER BY id", book, again ?? -1), changed: BetRow[] = [];
      for (const b of todo) {
        const r = settle({ legs: JSON.parse(b.legs), stake: b.stake, sub: JSON.parse(b.sub) }, factsOf(b.round));
        if (r.status === 'open') { if (b.status === 'open' && JSON.stringify(r.outs) !== b.outs && r.outs.some(Boolean)) this.db.exec('UPDATE bets SET outs = ? WHERE id = ?', JSON.stringify(r.outs), b.id); continue; }
        if (this.bring(b, r.status, r.pay, r.outs, now)) changed.push({ ...b, status: r.status, paid: r.pay });
      }
      return changed;
    });
  }
  /** Gives a bet's stake back for good, whatever the results say. */
  refund(b: BetRow, why: string, now: number) { this.db.tx(() => this.bring(b, 'void', b.stake, null, now, why)); }

  /** Coins of everyone in a book, with what they have on open bets counted as still theirs, so the table gives nobody's bets away. */
  table(book: string): { user: string; name: string; coins: number; right: number; of: number }[] {
    const rows = this.db.exec<{ user: string; name: string; coins: number }>('SELECT p.user AS user, p.name AS name, COALESCE(SUM(l.amount), 0) AS coins FROM players p LEFT JOIN ledger l ON l.book = p.book AND l.user = p.user WHERE p.book = ? GROUP BY p.user, p.name', book);
    const tally = new Map(this.db.exec<{ user: string; held: number; right: number; of: number }>("SELECT user, SUM(CASE WHEN status = 'open' THEN stake ELSE 0 END) AS held, SUM(status = 'won') AS right, SUM(status IN ('won', 'lost')) AS of FROM bets WHERE book = ? GROUP BY user", book).map((r) => [r.user, r]));
    return rows.map((r) => { const t = tally.get(r.user); return { ...r, coins: r.coins + (t?.held ?? 0), right: t?.right ?? 0, of: t?.of ?? 0 }; }).sort((a, b) => b.coins - a.coins || b.right - a.right || a.name.localeCompare(b.name));
  }
  /** Checks the books against themselves: every balance, stake and payout. An empty list is a clean bill of health. */
  audit(book: string): string[] {
    const bad: string[] = [];
    for (const r of this.db.exec<{ user: string; n: number }>('SELECT user, SUM(amount) AS n FROM ledger WHERE book = ? GROUP BY user', book)) if (r.n < 0) bad.push('a balance is below nothing');
    const lines = this.db.exec<{ bet: number; staked: number; paid: number; off: number }>("SELECT bet, SUM(CASE WHEN kind = 'bet' THEN amount ELSE 0 END) AS staked, SUM(CASE WHEN kind <> 'bet' THEN amount ELSE 0 END) AS paid, SUM(note IS NOT NULL) AS off FROM ledger WHERE book = ? AND bet IS NOT NULL GROUP BY bet", book), of = new Map(lines.map((l) => [l.bet, l]));
    for (const b of this.bets(book)) {
      const l = of.get(b.id);
      if (l?.staked !== -b.stake) bad.push(`bet ${b.id}: the stake doesn't match`);
      if (l && l.paid !== b.paid && !l.off) bad.push(`bet ${b.id}: paid ${l.paid}, should be ${b.paid}`);
      if (b.paid > Math.max(b.stake, returns(b.stake, b.odds), ...(Object.values(JSON.parse(b.sub)) as number[]).map((o) => returns(b.stake, o)))) bad.push(`bet ${b.id}: paid more than it could`);
    }
    return bad;
  }
  event(book: string, round: number, league: string, kind: string, now: number, data: unknown = null) { this.db.exec('INSERT INTO events (book, round, league, kind, at, data) VALUES (?, ?, ?, ?, ?, ?)', book, round, league, kind, now, data === null ? null : JSON.stringify(data)); }
  events(book: string) { return this.db.exec<{ round: number; league: string; kind: string; at: number; data: string | null }>('SELECT round, league, kind, at, data FROM events WHERE book = ? ORDER BY id', book); }

  get(k: string): string | null { return this.db.exec<{ v: string }>('SELECT v FROM meta WHERE k = ?', k)[0]?.v ?? null; }
  set(k: string, v: string) { this.db.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, v); }
  /** Queues a Discord post. The same id is only ever posted once. */
  post(id: string, channel: string, body: unknown, now: number) { this.db.exec("INSERT INTO outbox (id, channel, body, state, at) VALUES (?, ?, ?, 'wait', ?) ON CONFLICT (id) DO NOTHING", id, channel, JSON.stringify(body), now); }
}
