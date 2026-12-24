// Talks to the Emperor server websites the way a browser does: log in, export a championship, import it again.
// Emperor has no official way to change a driver list, so an update on their side can break this. Every answer is checked.
import { guard, type Target } from '../../src/lib/server-list';
import type { League } from '../../src/lib/contract-rules';

export type ServerClient = {
  target(l: League): Target | null;
  /** racing: a qualifying or race session is running. practice: this server is looping practice for a championship round. */
  state(l: League): Promise<{ racing: boolean; practice: boolean; drivers: number }>;
  read(l: League): Promise<string>;
  write(l: League, text: string): Promise<void>;
  /** What the running session is on, and for how long. */
  session(l: League): Promise<{ track: string; layout: string; elapsed: number }>;
  /** Start practice for a round again. It loads the driver list as it is now. Anyone on the server is disconnected. */
  startPractice(l: League, round: string): Promise<void>;
};
type Settings = Record<string, { url: string; championship: string | null; test: boolean }>;
const WAIT = 12_000;
/** The file holds every result of the season: 5 MB by Round 6, and it grows. Uploading it takes far longer than a page. */
const UPLOAD = 90_000;

/** Log in like a browser and return the cookies. Also used by the live hub (live.ts). */
export async function emperorLogin(fetcher: typeof fetch, url: string, user: string, password: string): Promise<string> {
  const res = await fetcher(`${url}/login`, {
    method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(WAIT),
    headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ Username: user, Password: password }).toString(),
  });
  if (res.status >= 500) throw new Error(`The race server answered ${res.status}.`);
  if (res.status < 300 || res.status >= 400) throw new Error("The race server didn't accept the bot's username or password.");
  if ((res.headers.get('location') ?? '').includes('new-password')) throw new Error("The bot's server account needs its password set first. Log in as the bot once in a browser, then put that password in Cloudflare.");
  const jar = (res.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
  if (!jar) throw new Error("The race server logged the bot in but didn't remember it.");
  return jar;
}

export function emperor(fetcher: typeof fetch, servers: Settings, user?: string, password?: string, settle = 3000): ServerClient {
  const cookies = new Map<string, Promise<string>>();
  // Off until the bot has its own login, so nothing is queued or promised before then.
  const target = (l: League): Target | null => { const s = servers[l]; return s?.championship && user && password ? { url: s.url, championship: s.championship, test: s.test !== false } : null; };
  const need = (l: League) => { const t = target(l); if (!t) throw new Error(`${l === 'L1' ? 'League 1' : 'League 2'}'s server isn't switched on yet. It needs a championship in server-sync.json, and SERVER_USERNAME and SERVER_PASSWORD in Cloudflare.`); return t; };

  const cookie = (url: string) => { if (!cookies.has(url)) cookies.set(url, emperorLogin(fetcher, url, user!, password!)); return cookies.get(url)!; };

  return {
    target,
    async state(l) {
      const res = await fetcher(`${need(l).url}/healthcheck.json`, { signal: AbortSignal.timeout(WAIT) });
      const j = res.ok ? ((await res.json()) as { EventIsCritical?: boolean; EventIsPractice?: boolean; EventIsChampionship?: boolean; EventInProgress?: boolean; NumConnectedDrivers?: number }) : {};
      if (typeof j.EventIsCritical !== 'boolean' || typeof j.NumConnectedDrivers !== 'number') throw new Error("I couldn't tell what the race server is doing, so I left it alone.");
      return { racing: j.EventIsCritical, practice: !!(j.EventInProgress && j.EventIsPractice && j.EventIsChampionship), drivers: j.NumConnectedDrivers };
    },
    async session(l) {
      const t = need(l);
      const res = await fetcher(`${t.url}/api/live-timings/leaderboard.json`, { redirect: 'manual', signal: AbortSignal.timeout(WAIT), headers: { cookie: await cookie(t.url) } });
      if (!res.ok) throw new Error(`The race server wouldn't show its live timing (${res.status}).`);
      const j = (await res.json()) as { Track?: string; TrackConfig?: string; ElapsedMilliseconds?: number };
      return { track: j.Track ?? '', layout: j.TrackConfig ?? '', elapsed: j.ElapsedMilliseconds ?? Infinity };
    },
    async startPractice(l, round) {
      const t = need(l);
      // Not ".../restart": that one starts the race itself.
      const res = await fetcher(`${t.url}/championship/${t.championship}/event/${round}/practice`, { redirect: 'manual', signal: AbortSignal.timeout(WAIT), headers: { cookie: await cookie(t.url) } });
      if (res.status >= 400) throw new Error(`The race server refused to restart practice (${res.status}). The bot's account may not have permission.`);
      await new Promise((r) => setTimeout(r, settle));
    },
    async read(l) {
      const t = need(l);
      const res = await fetcher(`${t.url}/championship/${t.championship}/export`, { redirect: 'manual', signal: AbortSignal.timeout(WAIT), headers: { cookie: await cookie(t.url) } });
      if (res.status === 404) throw new Error("The championship isn't on the server any more.");
      const text = res.ok ? await res.text() : '';
      if (!text.startsWith('{')) throw new Error(`The race server wouldn't give me the championship (${res.status}). The bot's account may not have permission to export it.`);
      guard(text, t);
      return text;
    },
    async write(l, text) {
      const t = need(l);
      guard(text, t);
      const jar = await cookie(t.url); // before the clock starts
      const form = new FormData();
      form.append('ChampionshipFile', new File([text], 'championship.json', { type: 'application/json' }));
      // As one block, so the server is told the size up front instead of being fed a stream.
      const whole = new Response(form), type = whole.headers.get('content-type')!, body = await whole.arrayBuffer();
      const from = Date.now();
      const res = await fetcher(`${t.url}/championship/import`, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(UPLOAD), headers: { cookie: jar, 'content-type': type }, body })
        .catch((e) => { throw e?.name === 'TimeoutError' ? new Error("The race server took too long to save the list, so I don't know if it did.") : e; });
      console.log(`${l} server: sent ${(text.length / 1e6).toFixed(1)} MB in ${Date.now() - from} ms`);
      // Success sends you to the championship. Anything else is a refusal, or a page saying what went wrong.
      if (res.status < 300 || res.status >= 400 || !(res.headers.get('location') ?? '').includes(t.championship)) throw new Error(`The race server refused the new list (${res.status}). The bot's account may not have permission to import championships.`);
    },
  };
}
