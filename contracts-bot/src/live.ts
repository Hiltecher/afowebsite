// The Race Centre's live hub. One Durable Object listens to both race servers and passes what it hears to everyone watching,
// so a hundred viewers cost the race servers the same as one. It listens while somebody has the page open, and by itself on race nights,
// so the starting order and every stop are known even if nobody was there for them.
// Each league is heard the best way its server allows. The full way is the server's own live socket: map, speed, gear, sectors at once. It only opens
// where Emperor has turned off "Block Cross Origin Live Timings Requests". Everywhere else, and whenever the socket is lost, the servers'
// official web API is asked every couple of seconds instead, and the socket is tried again now and then.
// The page connects to wss://<worker>/live. Nothing it sends is acted on; it can only listen.
import { emperorLogin } from './emperor';
import { Feed, PER, leanUntil, type Update } from '../../src/lib/racecentre/feed';
import { sigOf, type Quali } from '../../src/lib/racecentre/quali';
import { londonTime } from '../../src/lib/lineup-rules';
import season from '../../src/data/season5.json';
import sync from '../../src/data/server-sync.json';

type League = 'L1' | 'L2';
const LEAGUES: League[] = ['L1', 'L2'];
const EVERY = 1000, SESSION = 5000, LINGER = 60_000, QUIET = 20_000, MAX_VIEWERS = 500;
/** basic.json may be asked for once a second, leaderboard.json 5 times in 20 seconds; Emperor would rather we asked for that one twice a minute. */
const BASIC = 2000, BASIC_IDLE = 5000, BOARD = 30_000, BOARD_SOON = 6000, RUN = 20_000, WAIT = 8000;
/** A server that says no to the socket is asked again after this long. A lost socket is given this long to come back before the API steps in. */
const REFUSED = 600_000, GRACE = 10_000;
const DAY = 86_400_000;
export const LIVE_ORIGINS = /^https:\/\/((www\.)?afoleague\.uk|([a-z0-9-]+\.)?afowebsite\.pages\.dev)$|^http:\/\/localhost:\d+$/;

const place = (round: number) => (season.calendar as { type: string; round?: number; track?: string }[]).find((c) => c.type === 'race' && c.round === round)?.track;
const sleep = (t: number) => new Promise((r) => setTimeout(r, t));
/** When each round's League 1 qualifying starts. */
const QUALI = (season.calendar as { type: string; date?: string }[]).filter((c) => c.type === 'race' && c.date).map((c) => londonTime(c.date!, season.sessions.league1.quali).getTime());
/** Race nights: from 15 minutes before League 1 qualifying until League 2 is over. */
const EARLY = 15 * 60_000, NIGHT = 3.5 * 3600_000;
export const raceNight = (t: number) => QUALI.some((q) => t >= q - EARLY && t < q + NIGHT);
/** How long one call from the five-minute job keeps the hub listening: past the next one, so a late job leaves no gap. */
const KEEP = 11 * 60_000;
const today = (t: number) => Math.floor(t / DAY);

type Link = { feed: Feed; ws: WebSocket | null; opening: boolean; heard: number; retry: number; wait: number; sent: number; line: number; lineSent: number; lastSaved: string; noted: string; gridded: string;
  /** When the socket was lost. */
  lost: number;
  /** Official feed: the login, when the full page was last asked for, and misses in a row. */
  cookie: string; boardAt: number; misses: number };
type LiveEnv = { SERVER_USERNAME?: string; SERVER_PASSWORD?: string; VERSION?: { id: string } };

export class LiveHub {
  private viewers = new Set<WebSocket>();
  private links: Record<League, Link>;
  private timer: ReturnType<typeof setInterval> | null = null;
  private empty = 0;
  /** Listening until then with nobody watching (race nights). */
  private until = 0;
  /** Messages heard today, counted against the free allowance. */
  private count = { day: 0, n: 0 };
  private counted = 0;
  /** Until then the sockets stay shut and the API does the work, which costs next to nothing. */
  private lean: number | null = null;
  /** Official feed: when the current run of asking began, or 0. */
  private run = 0;
  private born = Date.now();

  constructor(private state: DurableObjectState, private env: LiveEnv) {
    const link = (): Link => ({ feed: new Feed(place), ws: null, opening: false, heard: 0, retry: 0, wait: 2000, sent: 0, line: 0, lineSent: 0, lastSaved: '', noted: '', gridded: '', lost: 0, cookie: '', boardAt: 0, misses: 0 });
    this.links = { L1: link(), L2: link() };
    // What it learned before it last slept: the shape of the track, the last race, and the start and stops of the race that may still be on.
    state.blockConcurrencyWhile(async () => {
      this.count = (await state.storage.get<{ day: number; n: number }>('count')) ?? this.count;
      for (const l of LEAGUES) {
        const f = this.links[l].feed, line = await state.storage.get<{ key: string; line: Feed['line'] }>(`line:${l}`), last = await state.storage.get<Feed['last']>(`last:${l}`), note = await state.storage.get<Feed['memory']['note']>(`note:${l}`);
        if (line) { f.line = line.line; f.lineKey = line.key; }
        if (last) { f.last = last; this.links[l].lastSaved = last.key; }
        const quali = await state.storage.get<Quali>(`quali:${l}`);
        if (quali) { f.quali = quali; this.links[l].gridded = sigOf(quali); }
        if (note) { f.memory.note = note; this.links[l].noted = f.memory.sig(); }
      }
    });
  }

  async fetch(req: Request): Promise<Response> {
    const keep = new URL(req.url).pathname === KEEP_PATH;
    if (!keep && req.headers.get('upgrade') !== 'websocket') return new Response('This address is for the Race Centre page.', { status: 426 });
    // An object that is being watched keeps running the code it started with. When a newer bot sends a viewer here, it starts again with the
    // new code, and the pages reconnect by themselves. Never while a race or qualifying is on.
    const newest = req.headers.get('x-bot-version'), busy = LEAGUES.some((l) => { const s = this.links[l].feed.session; return s?.live && s.kind !== 'practice'; });
    if (newest && this.env.VERSION && newest !== this.env.VERSION.id && !busy && Date.now() - this.born > 120_000) {
      console.log('live: starting again with the new version');
      for (const l of LEAGUES) this.shut(l);
      await this.state.storage.put('count', this.count); await this.state.storage.sync();
      this.state.abort('new version');
    }
    if (keep) {
      this.until = Date.now() + KEEP;
      if (!this.timer) { console.log('live: race night, listening'); this.timer = setInterval(() => this.beat(), EVERY); }
      this.beat();
      return new Response('Listening.');
    }
    if (this.viewers.size >= MAX_VIEWERS) return new Response('Full', { status: 503 });
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    server.accept();
    this.viewers.add(server);
    const gone = () => { this.viewers.delete(server); if (!this.viewers.size) this.empty = Date.now(); };
    server.addEventListener('close', gone); server.addEventListener('error', gone);
    for (const l of LEAGUES) this.send(server, this.picture(l, true));
    if (!this.timer) this.timer = setInterval(() => this.beat(), EVERY);
    this.beat();
    return new Response(null, { status: 101, webSocket: client });
  }

  private send(ws: WebSocket, u: Update) { try { ws.send(JSON.stringify(u)); } catch { this.viewers.delete(ws); } }
  private all(u: Update) { const s = JSON.stringify(u); for (const ws of this.viewers) { try { ws.send(s); } catch { this.viewers.delete(ws); } } }
  private picture(l: League, line: boolean): Update {
    const { feed } = this.links[l], s = feed.session, now = Date.now(), last = feed.last && Date.now() - feed.last.at < 2 * DAY ? feed.last : null;
    return { t: 'session', league: l, session: s && { ...s, elapsed: s.elapsed + now - s.at, at: now }, last, line: line ? feed.outline() : null, quali: feed.quali };
  }

  private beat() {
    const now = Date.now();
    if (this.count.day !== today(now)) this.count = { day: today(now), n: 0 };
    if (now - this.counted > 30_000) { this.counted = now; this.state.waitUntil(this.state.storage.put('count', this.count)); }
    const lean = leanUntil(now, this.count.n, QUALI);
    if (lean && !this.lean) { console.log(`live: official feed only until ${new Date(lean).toISOString()}, after ${this.count.n} messages`); for (const l of LEAGUES) this.shut(l); }
    this.lean = lean;
    if (!this.viewers.size && now - this.empty > LINGER && now > this.until) { this.sleep(); return; }
    if (now - this.run > RUN * 3) { this.run = now; this.state.waitUntil(this.state.storage.setAlarm(now)); }
    for (const l of LEAGUES) {
      const k = this.links[l];
      if (!lean && !k.ws && !k.opening && now >= k.retry) this.state.waitUntil(this.open(l));
      if (k.ws && now - k.heard > (k.feed.session?.live ? QUIET : QUIET * 6)) this.drop(l, 'went quiet');
      if (!k.feed.session) continue;
      if (!k.ws) { if (k.misses <= 2 && now - k.sent >= SESSION) this.tell(l); continue; }
      if (now - k.sent >= SESSION) {
        // The track goes out again only when more of it is known, and at most every 15 seconds.
        const line = k.feed.lineAt !== k.line && now - k.lineSent > 15_000;
        if (line) { k.line = k.feed.lineAt; k.lineSent = now; this.save(l); }
        k.sent = now; this.all(this.picture(l, line));
        this.keep(l);
      }
      if (k.feed.session.live) this.all({ t: 'cars', league: l, cars: k.feed.cars() });
    }
  }
  /** The last race is kept, so its order is still there tomorrow. So are the start and the stops of this one, each time they change. */
  private keep(l: League) { const k = this.links[l], last = k.feed.last, sig = k.feed.memory.sig(), grid = sigOf(k.feed.quali); if (grid !== k.gridded) { k.gridded = grid; this.state.waitUntil(this.state.storage.put(`quali:${l}`, k.feed.quali)); } if (sig !== k.noted) { k.noted = sig; if (sig) this.state.waitUntil(this.state.storage.put(`note:${l}`, k.feed.memory.note)); } if (last && last.key !== k.lastSaved) { k.lastSaved = last.key; this.state.waitUntil(this.state.storage.put(`last:${l}`, last)); } }

  /**
   * Official feed. Cloudflare allows 50 outside requests per run, so the asking is done in runs of 20 seconds, one after the other,
   * each woken by an alarm. A run counts as one request against the day's allowance.
   */
  async alarm() {
    if (!this.timer) { this.run = 0; return; }
    const begun = (this.run = Date.now());
    this.count.n += PER;
    await Promise.all(LEAGUES.map(async (l) => {
      while (this.timer && Date.now() - begun < RUN) {
        const t = Date.now(), k = this.links[l];
        if (k.ws || k.opening || t - k.lost < GRACE) { await sleep(1000); continue; }
        await this.ask(l);
        const every = k.misses ? Math.min(RUN, 2000 * 2 ** k.misses) : k.feed.session?.live ? BASIC : BASIC_IDLE;
        await sleep(Math.max(500, every - (Date.now() - t)));
      }
    }));
    if (this.timer) { this.run = Date.now(); await this.state.storage.setAlarm(Date.now()); } else this.run = 0;
  }

  /** Passes the picture on the moment it is known, so nothing waits for the next beat. */
  private tell(l: League) { if (!this.timer) return; this.links[l].sent = Date.now(); this.all(this.picture(l, false)); this.keep(l); }

  private async ask(l: League) {
    const k = this.links[l], base = (sync.servers as Record<string, { url: string }>)[l].url;
    const get = async (page: string) => {
      const res = await fetch(`${base}/api/live-timings/${page}.json`, { redirect: 'manual', signal: AbortSignal.timeout(WAIT), headers: { cookie: k.cookie } });
      if (res.status === 429) { await res.body?.cancel(); return null; } // asked too soon: the next one will do
      if (!res.ok) { await res.body?.cancel(); k.cookie = ''; throw new Error(`${page} answered ${res.status}`); }
      return (await res.json()) as Record<string, unknown>;
    };
    try {
      if (!this.env.SERVER_USERNAME || !this.env.SERVER_PASSWORD) throw new Error('no login set');
      k.cookie ||= await emperorLogin(fetch, base, this.env.SERVER_USERNAME, this.env.SERVER_PASSWORD);
      let more = !k.feed.session?.lite;
      if (!more) { const j = await get('basic'); if (k.ws) return; if (j) { more = k.feed.basic(j, Date.now()); this.tell(l); } }
      const since = Date.now() - k.boardAt;
      if (since > (more ? BOARD_SOON : BOARD)) { k.boardAt = Date.now(); const j = await get('leaderboard'); if (k.ws) return; if (j) { k.feed.board(j, Date.now()); this.tell(l); } }
      k.misses = 0;
    } catch (e) {
      k.misses++;
      console.log(`live ${l}: ${String((e as Error)?.message ?? e)} (${k.misses} in a row)`);
      if (k.misses === 3) this.all({ t: 'down', league: l });
    }
  }

  private save(l: League) { const f = this.links[l].feed; this.state.waitUntil(this.state.storage.put(`line:${l}`, { key: f.lineKey, line: f.line })); }

  private async open(l: League) {
    const k = this.links[l], base = (sync.servers as Record<string, { url: string }>)[l].url;
    k.opening = true;
    try {
      if (!this.env.SERVER_USERNAME || !this.env.SERVER_PASSWORD) throw new Error('no login set');
      const cookie = await emperorLogin(fetch, base, this.env.SERVER_USERNAME, this.env.SERVER_PASSWORD);
      const res = await Promise.race([fetch(`${base}/api/race-control`, { headers: { upgrade: 'websocket', cookie } }), sleep(WAIT).then(() => { throw new Error('the socket took too long'); })]);
      const ws = res.webSocket;
      if (res.status === 403) { await res.body?.cancel(); k.retry = Date.now() + REFUSED; console.log(`live ${l}: the server won't open the full feed, using the official one`); return; }
      if (!ws) throw new Error(`no live socket (${res.status}, ${res.headers.get('server') ?? 'no server name'}): ${(await res.text()).replace(/\s+/g, ' ').slice(0, 200)}`);
      ws.accept();
      if (!this.timer || this.lean) { ws.close(); return; } // everyone left, or it is saving the allowance
      k.ws = ws; k.heard = Date.now(); k.wait = 2000; k.sent = 0; k.misses = 0; console.log(`live ${l}: full feed`);
      ws.addEventListener('message', (e) => {
        k.heard = Date.now(); this.count.n++;
        if (typeof e.data === 'string' && k.feed.take(e.data, k.heard) === 'session' && !k.sent) { k.sent = k.heard; this.all(this.picture(l, true)); }
      });
      const end = () => { if (k.ws === ws) this.drop(l, 'closed'); };
      ws.addEventListener('close', end); ws.addEventListener('error', end);
    } catch (e) {
      this.drop(l, String((e as Error)?.message ?? e));
    } finally { k.opening = false; }
  }

  private drop(l: League, why: string) {
    const k = this.links[l], ws = k.ws;
    if (ws) k.lost = Date.now();
    k.ws = null; k.retry = Date.now() + k.wait; k.wait = Math.min(60_000, k.wait * 2);
    try { ws?.close(); } catch { /* already gone */ }
    console.log(`live ${l}: ${why}, trying again`);
  }

  /** Closes the socket and leaves the picture up. */
  private shut(l: League) { const k = this.links[l], ws = k.ws; if (ws && k.feed.session) this.save(l); k.ws = null; k.retry = 0; k.boardAt = 0; k.lost = 0; k.misses = 0; try { ws?.close(); } catch { /* already gone */ } }
  private hang(l: League) { this.shut(l); this.links[l].feed.session = null; }

  private sleep() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.state.waitUntil(this.state.storage.put('count', this.count));
    console.log(`live: nobody watching, hanging up. ${this.count.n} messages today`);
    for (const l of LEAGUES) this.hang(l);
  }
}

const KEEP_PATH = '/keep';
/** Called every five minutes by the bot. Only the bot can reach this address: visitors only ever get as far as /live. */
export async function listen(hub: DurableObjectNamespace | undefined, version: string | undefined, now: number): Promise<string | null> {
  if (!hub || !raceNight(now)) return null;
  const call = () => hub.get(hub.idFromName('hub2')).fetch(new Request(`https://hub${KEEP_PATH}`, { headers: version ? { 'x-bot-version': version } : {} }));
  // The first call can find an old version, which starts again with the new one.
  const res = await call().catch(() => call());
  return res.ok ? null : `live: could not start listening (${res.status})`;
}

/** The way in: the site only, and only to listen. */
export function live(req: Request, hub: DurableObjectNamespace | undefined, version?: string): Response | Promise<Response> {
  if (!hub) return new Response('Live timing is not set up.', { status: 503 });
  if (!LIVE_ORIGINS.test(req.headers.get('origin') ?? '')) return new Response('Not from here.', { status: 403 });
  const headers = new Headers(req.headers); headers.delete('x-bot-version'); if (version) headers.set('x-bot-version', version);
  return hub.get(hub.idFromName('hub2')).fetch(new Request(req, { headers })).catch(() => new Response('Starting again. Try once more.', { status: 503 }));
}
