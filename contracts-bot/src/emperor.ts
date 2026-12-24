// Talks to the Emperor server websites the way a browser does: log in, export a championship, import it again.
// Emperor has no official way to change a driver list, so an update on their side can break this. Every answer is checked.
import { guard, type Target } from '../../src/lib/server-list';
import type { League } from '../../src/lib/contract-rules';

export type ServerClient = {
  target(l: League): Target | null;
  /** A qualifying or race session is running (looping practice doesn't count). */
  racing(l: League): Promise<boolean>;
  read(l: League): Promise<string>;
  write(l: League, text: string): Promise<void>;
};
type Settings = Record<string, { url: string; championship: string | null; test: boolean }>;
const WAIT = 12_000;

export function emperor(fetcher: typeof fetch, servers: Settings, user?: string, password?: string): ServerClient {
  const cookies = new Map<string, Promise<string>>();
  const target = (l: League): Target | null => { const s = servers[l]; return s?.championship ? { url: s.url, championship: s.championship, test: s.test !== false } : null; };
  const need = (l: League) => { const t = target(l); if (!t) throw new Error(`${l === 'L1' ? 'League 1' : 'League 2'}'s server isn't switched on yet.`); return t; };

  async function login(url: string): Promise<string> {
    if (!user || !password) throw new Error("The bot's server login isn't set up yet (SERVER_USERNAME and SERVER_PASSWORD in Cloudflare).");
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
  const cookie = (url: string) => { if (!cookies.has(url)) cookies.set(url, login(url)); return cookies.get(url)!; };

  return {
    target,
    async racing(l) {
      const res = await fetcher(`${need(l).url}/healthcheck.json`, { signal: AbortSignal.timeout(WAIT) });
      const j = res.ok ? ((await res.json()) as { EventIsCritical?: boolean }) : {};
      if (typeof j.EventIsCritical !== 'boolean') throw new Error("I couldn't tell whether a race is running, so nothing was sent.");
      return j.EventIsCritical;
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
      const form = new FormData();
      form.append('ChampionshipFile', new File([text], 'championship.json', { type: 'application/json' }));
      const res = await fetcher(`${t.url}/championship/import`, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(WAIT), headers: { cookie: await cookie(t.url) }, body: form });
      // Success sends you to the championship. Anything else is a refusal, or a page saying what went wrong.
      if (res.status < 300 || res.status >= 400 || !(res.headers.get('location') ?? '').includes(t.championship)) throw new Error(`The race server refused the new list (${res.status}). The bot's account may not have permission to import championships.`);
    },
  };
}
