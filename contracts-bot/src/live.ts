// The Race Centre's live hub. One Durable Object listens to both race servers and passes what it hears to everyone watching,
// so a hundred viewers cost the race servers the same as one. It only listens while somebody has the page open.
// The page connects to wss://<worker>/live. Nothing it sends is acted on; it can only listen.
import { emperorLogin } from './emperor';
import { Feed, restUntil, type Update } from '../../src/lib/racecentre/feed';
import { londonTime } from '../../src/lib/lineup-rules';
import season from '../../src/data/season5.json';
import sync from '../../src/data/server-sync.json';

type League = 'L1' | 'L2';
const LEAGUES: League[] = ['L1', 'L2'];
const EVERY = 1000, SESSION = 5000, LINGER = 60_000, QUIET = 20_000, MAX_VIEWERS = 500;
const DAY = 86_400_000;
export const LIVE_ORIGINS = /^https:\/\/((www\.)?afoleague\.uk|([a-z0-9-]+\.)?afowebsite\.pages\.dev)$|^http:\/\/localhost:\d+$/;

/** When each round's League 1 qualifying starts. */
const QUALI = (season.calendar as { type: string; date?: string }[]).filter((c) => c.type === 'race' && c.date).map((c) => londonTime(c.date!, season.sessions.league1.quali).getTime());
const today = (t: number) => Math.floor(t / DAY);

type Link = { feed: Feed; ws: WebSocket | null; opening: boolean; heard: number; retry: number; wait: number; sent: number; line: number; lineSent: number; lastSaved: string };
type LiveEnv = { SERVER_USERNAME?: string; SERVER_PASSWORD?: string };

export class LiveHub {
  private viewers = new Set<WebSocket>();
  private links: Record<League, Link>;
  private timer: ReturnType<typeof setInterval> | null = null;
  private empty = 0;
  /** Messages heard today, counted against the free allowance. */
  private count = { day: 0, n: 0 };
  private counted = 0;
  private rest: number | null = null;

  constructor(private state: DurableObjectState, private env: LiveEnv) {
    const link = (): Link => ({ feed: new Feed(), ws: null, opening: false, heard: 0, retry: 0, wait: 2000, sent: 0, line: 0, lineSent: 0, lastSaved: '' });
    this.links = { L1: link(), L2: link() };
    // What it learned before it last slept: the shape of the track, and the last race.
    state.blockConcurrencyWhile(async () => {
      this.count = (await state.storage.get<{ day: number; n: number }>('count')) ?? this.count;
      for (const l of LEAGUES) {
        const f = this.links[l].feed, line = await state.storage.get<{ key: string; line: Feed['line'] }>(`line:${l}`), last = await state.storage.get<Feed['last']>(`last:${l}`);
        if (line) { f.line = line.line; f.lineKey = line.key; }
        if (last) { f.last = last; this.links[l].lastSaved = last.key; }
      }
    });
  }

  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('upgrade') !== 'websocket') return new Response('This address is for the Race Centre page.', { status: 426 });
    if (this.viewers.size >= MAX_VIEWERS) return new Response('Full', { status: 503 });
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    server.accept();
    this.viewers.add(server);
    const gone = () => { this.viewers.delete(server); if (!this.viewers.size) this.empty = Date.now(); };
    server.addEventListener('close', gone); server.addEventListener('error', gone);
    for (const l of LEAGUES) this.send(server, this.picture(l, true));
    if (this.rest) this.send(server, { t: 'rest', until: this.rest });
    if (!this.timer) this.timer = setInterval(() => this.beat(), EVERY);
    this.beat();
    return new Response(null, { status: 101, webSocket: client });
  }

  private send(ws: WebSocket, u: Update) { try { ws.send(JSON.stringify(u)); } catch { this.viewers.delete(ws); } }
  private all(u: Update) { const s = JSON.stringify(u); for (const ws of this.viewers) { try { ws.send(s); } catch { this.viewers.delete(ws); } } }
  private picture(l: League, line: boolean): Update {
    const { feed } = this.links[l], last = feed.last && Date.now() - feed.last.at < 2 * DAY ? feed.last : null;
    return { t: 'session', league: l, session: feed.session, last, line: line ? feed.outline() : null };
  }

  private beat() {
    const now = Date.now();
    if (this.count.day !== today(now)) this.count = { day: today(now), n: 0 };
    if (now - this.counted > 30_000) { this.counted = now; this.state.waitUntil(this.state.storage.put('count', this.count)); }
    const rest = restUntil(now, this.count.n, QUALI);
    if (rest && !this.rest) { console.log(`live: resting until ${new Date(rest).toISOString()} after ${this.count.n} messages`); for (const l of LEAGUES) this.hang(l); }
    if (rest && (!this.rest || now % 30_000 < EVERY)) this.all({ t: 'rest', until: rest });
    this.rest = rest;
    if (!this.viewers.size && now - this.empty > LINGER) { this.sleep(); return; }
    for (const l of LEAGUES) {
      const k = this.links[l];
      if (!rest && !k.ws && !k.opening && now >= k.retry) this.state.waitUntil(this.open(l));
      if (k.ws && now - k.heard > QUIET) this.drop(l, 'went quiet');
      if (!k.ws || !k.feed.session) continue;
      if (now - k.sent >= SESSION) {
        // The track goes out again only when more of it is known, and at most every 15 seconds.
        const line = k.feed.lineAt !== k.line && now - k.lineSent > 15_000;
        if (line) { k.line = k.feed.lineAt; k.lineSent = now; this.save(l); }
        k.sent = now; this.all(this.picture(l, line));
        if (k.feed.last && k.feed.last.key !== k.lastSaved) { k.lastSaved = k.feed.last.key; this.state.waitUntil(this.state.storage.put(`last:${l}`, k.feed.last)); }
      }
      if (k.feed.session.live) this.all({ t: 'cars', league: l, cars: k.feed.cars() });
    }
  }
  private save(l: League) { const f = this.links[l].feed; this.state.waitUntil(this.state.storage.put(`line:${l}`, { key: f.lineKey, line: f.line })); }

  private async open(l: League) {
    const k = this.links[l], base = (sync.servers as Record<string, { url: string }>)[l].url;
    k.opening = true;
    try {
      if (!this.env.SERVER_USERNAME || !this.env.SERVER_PASSWORD) throw new Error('no login set');
      const cookie = await emperorLogin(fetch, base, this.env.SERVER_USERNAME, this.env.SERVER_PASSWORD);
      const res = await fetch(`${base}/api/race-control`, { headers: { upgrade: 'websocket', cookie } });
      const ws = res.webSocket;
      if (!ws) throw new Error(`no live socket (${res.status}, ${res.headers.get('server') ?? 'no server name'}): ${(await res.text()).replace(/\s+/g, ' ').slice(0, 200)}`);
      ws.accept();
      if (!this.timer || this.rest) { ws.close(); return; } // everyone left, or it is resting
      k.ws = ws; k.heard = Date.now(); k.wait = 2000; k.sent = 0;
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
    k.ws = null; k.retry = Date.now() + k.wait; k.wait = Math.min(60_000, k.wait * 2);
    try { ws?.close(); } catch { /* already gone */ }
    console.log(`live ${l}: ${why}, trying again`);
    this.all({ t: 'down', league: l });
  }

  private hang(l: League) { const k = this.links[l], ws = k.ws; if (k.feed.session) this.save(l); k.ws = null; k.retry = 0; k.feed.session = null; try { ws?.close(); } catch { /* already gone */ } }

  private sleep() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.state.waitUntil(this.state.storage.put('count', this.count));
    console.log(`live: nobody watching, hanging up. ${this.count.n} messages today`);
    for (const l of LEAGUES) this.hang(l);
  }
}

/** The way in: the site only, and only to listen. */
export function live(req: Request, hub: DurableObjectNamespace | undefined): Response | Promise<Response> {
  if (!hub) return new Response('Live timing is not set up.', { status: 503 });
  if (!LIVE_ORIGINS.test(req.headers.get('origin') ?? '')) return new Response('Not from here.', { status: 403 });
  return hub.get(hub.idFromName('hub')).fetch(req);
}
