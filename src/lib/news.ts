// News from the AFO Discord. Fetched at build time through Discord's REST API (a read-only bot),
// so the site stays static: a fresh announcement shows up on the next scheduled rebuild.
//
// Only posts written by members with the media role are published. Role membership is looked up
// per author, because Discord does not attach roles to messages fetched over REST.
//
// Env (Cloudflare build variables + a local .env): DISCORD_TOKEN, DISCORD_GUILD_ID,
// DISCORD_NEWS_CHANNEL_ID, DISCORD_MEDIA_ROLE_ID. NEWS_MOCK=1 serves tests/fixtures/discord.json instead.
import { fail } from './sheet';
import { toHtml, htmlToText, type Resolver } from './discordmd';

const API = 'https://discord.com/api/v10';

export type NewsImage = { src: string; width: number; height: number; alt: string };
export type Post = {
  slug: string;
  url: string;
  title: string;
  summary: string;
  author: string;
  date: string; // ISO timestamp of the Discord message
  html: string;
  images: NewsImage[];
  /** Same shape the old markdown posts exposed, so the list, home and article templates stay unchanged. */
  frontmatter: { title: string; summary: string; author: string; pubDate: string };
};

export type NewsConfig = { token: string; channelId: string; guildId: string; roleId: string; limit?: number; /** Bots whose posts are news too (the Joao Contracts transfer round-up). */ trustedBots?: string[] };

export type Attachment = {
  id: string; filename: string; url: string; content_type?: string;
  width?: number; height?: number; size?: number; description?: string | null;
};
type DiscordUser = { id: string; username: string; global_name?: string | null; bot?: boolean };
export type Message = {
  id: string; type: number; content: string; timestamp: string; author: DiscordUser;
  mentions?: DiscordUser[]; attachments?: Attachment[];
};
type Member = { roles: string[]; nick?: string | null };

export type Deps = {
  fetch: typeof fetch;
  /** Downloads an attachment into the build and returns its site path, or null to skip it. */
  saveImage: (a: Attachment, messageId: string) => Promise<string | null>;
  sleep?: (ms: number) => Promise<void>;
};

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function call(cfg: NewsConfig, deps: Deps, path: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await deps.fetch(`${API}${path}`, {
      headers: { Authorization: `Bot ${cfg.token}`, 'User-Agent': 'DiscordBot (https://afoleague.uk, 1.0)' },
    });
    if (res.status === 429 && attempt === 0) {
      const retry = Number((await res.json().catch(() => ({})))?.retry_after ?? 1);
      await (deps.sleep ?? wait)(Math.min(Math.max(retry, 0.1), 10) * 1000);
      continue;
    }
    return res;
  }
}
// Errors name the endpoint and status only, never the token.
async function getJson<T>(cfg: NewsConfig, deps: Deps, path: string): Promise<T> {
  const res = await call(cfg, deps, path);
  if (!res.ok) throw new Error(`Discord API HTTP ${res.status} for ${path.replace(/\?.*/, '')}`);
  return (await res.json()) as T;
}

const slugify = (s: string) =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '') || 'post';

const clip = (s: string, n: number) => {
  if (s.length <= n) return s;
  const cut = s.slice(0, n).replace(/\s+\S*$/, '');
  return `${cut || s.slice(0, n)}…`;
};
const displayName = (u: DiscordUser) => u.global_name || u.username;
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });

/**
 * The article text without Discord furniture: custom and unicode emoji, user/role/channel pings and
 * @everyone are removed, and a line that was little more than a ping ("poster by @x") is dropped.
 */
export function cleanContent(raw: string): string {
  const PING = /<@[!&]?\d+>|<#\d+>|@(?:everyone|here)\b/g;
  const EMOJI = /<a?:\w{2,32}:\d+>|[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}\u{1F1E6}-\u{1F1FF}]/gu;
  return (raw ?? '').replace(/\r\n?/g, '\n').split('\n').flatMap((line) => {
    const hadPing = PING.test(line);
    PING.lastIndex = 0;
    let l = line.replace(PING, '').replace(EMOJI, '');
    l = l.replace(/(^|\s)[*_~|]+(?=\s|$)/g, '$1');          // markers left on their own, e.g. "poster by * *"
    if ((l.match(/\*/g) ?? []).length % 2) l = l.replace(/\*/g, '');   // an unbalanced italic/bold marker
    l = l.replace(/[ \t]+/g, ' ').replace(/^(#{1,3}) +$/, '').trimEnd();
    if (hadPing && l.replace(/[^\p{L}\p{N}]/gu, '').length < 15) return [];
    return [l];
  }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function buildPost(m: Message, author: string, resolver: Resolver, images: NewsImage[]): Post | null {
  const content = cleanContent(m.content ?? '');
  const lines = content.split('\n');
  const firstIdx = lines.findIndex((l) => l.trim());
  if (firstIdx < 0) return null; // images with no text have no title
  // The headline drops custom emoji and pings ("# <:logo:123> RACE WEEK <:logo:123>"); a line that is only a ping is not a story.
  const first = lines[firstIdx].replace(/<a?:\w{2,32}:\d+>/g, '').replace(/<@[!&]?\d+>|@(everyone|here)\b/g, '').replace(/\s+/g, ' ').trim();
  const text = (md: string) => htmlToText(toHtml(md, resolver)).replace(/\s+/g, ' ').trim();

  const longFirst = first.length > 140; // no headline line: use the start of the message and keep all of it as the body
  const title = longFirst ? clip(text(first), 120) : text(first);
  const bodyMd = longFirst ? content : lines.slice(firstIdx + 1).join('\n').trim();
  const firstPara = bodyMd.split(/\n\s*\n/).find((p) => p.trim()) ?? '';
  const summary = clip(text(firstPara), 180);
  if (!title) return null;

  const slug = `${slugify(title)}-${m.id.slice(-6)}`;
  return {
    slug,
    url: `/news/${slug}`,
    title,
    summary,
    author,
    date: m.timestamp,
    html: toHtml(bodyMd, resolver),
    images,
    frontmatter: { title, summary, author, pubDate: fmtDate(m.timestamp) },
  };
}

export async function loadNews(cfg: NewsConfig, deps: Deps): Promise<Post[]> {
  const limit = Math.min(Math.max(cfg.limit ?? 50, 1), 100);
  const messages = await getJson<Message[]>(cfg, deps, `/channels/${cfg.channelId}/messages?limit=${limit}`);

  // Role check, once per author. 404 means they have left the server, so their posts are not published.
  const members = new Map<string, Member | null>();
  const memberOf = async (id: string) => {
    if (!members.has(id)) {
      const res = await call(cfg, deps, `/guilds/${cfg.guildId}/members/${id}`);
      if (res.status === 404) members.set(id, null);
      else if (!res.ok) throw new Error(`Discord API HTTP ${res.status} for /guilds/${cfg.guildId}/members/:id`);
      else members.set(id, (await res.json()) as Member);
    }
    return members.get(id)!;
  };

  const candidates = messages.filter(
    (m) => m.type === 0 && (!m.author.bot || (cfg.trustedBots ?? []).includes(m.author.id)) && ((m.content ?? '').trim() || m.attachments?.length),
  );

  // Role and channel names are only fetched when a message actually mentions one.
  const names = { roles: new Map<string, string>(), channels: new Map<string, string>() };
  const mentionsRoles = candidates.some((m) => m.content.includes('<@&'));
  const mentionsChannels = candidates.some((m) => m.content.includes('<#'));
  const loadNames = async (kind: 'roles' | 'channels') => {
    try {
      for (const x of await getJson<{ id: string; name: string }[]>(cfg, deps, `/guilds/${cfg.guildId}/${kind}`)) names[kind].set(x.id, x.name);
    } catch (e) {
      console.warn(`[news] could not resolve ${kind} names: ${e instanceof Error ? e.message : e}`);
    }
  };
  await Promise.all([mentionsRoles && loadNames('roles'), mentionsChannels && loadNames('channels')]);

  const posts: Post[] = [];
  for (const m of candidates) {
    const trusted = m.author.bot && (cfg.trustedBots ?? []).includes(m.author.id);
    const member = trusted ? { roles: [], nick: null } : await memberOf(m.author.id);
    if (!trusted && !member?.roles.includes(cfg.roleId)) continue;

    const people = new Map((m.mentions ?? []).map((u) => [u.id, displayName(u)]));
    const resolver: Resolver = {
      user: (id) => people.get(id),
      role: (id) => names.roles.get(id),
      channel: (id) => names.channels.get(id),
    };

    const images: NewsImage[] = [];
    for (const a of m.attachments ?? []) {
      if (!a.content_type?.startsWith('image/') || !a.width || !a.height) continue;
      const src = await deps.saveImage(a, m.id);
      if (src) images.push({ src, width: a.width, height: a.height, alt: a.description || '' });
    }

    const post = buildPost(m, member!.nick || displayName(m.author), resolver, images);
    if (post) posts.push(post);
  }
  return posts.sort((a, b) => b.date.localeCompare(a.date));
}

// ---- Environment, mock mode, image download ----

type Env = Record<string, string | undefined>;
const readEnv = (): Env => {
  // Astro does not put unprefixed .env values in process.env. Load the local file (never overriding real
  // variables such as Cloudflare's); a missing file is fine.
  try { (process as any).loadEnvFile?.('.env'); } catch { /* no .env */ }
  return { ...((import.meta as any).env ?? {}), ...process.env };
};

/** The small copy of a story's picture, for lists. */
export const smallOf = (src: string) => src.replace(/(\/news-media\/\d+-\d+)\.webp$/, '$1-s.webp');

/** Saves under public/news-media (git-ignored) so Astro copies it into the site. Discord's signed URLs expire within hours, so nothing is hotlinked. */
async function saveToPublic(a: Attachment, messageId: string): Promise<string | null> {
  try {
    if (a.size && a.size > 15 * 1024 * 1024) return null;
    const { mkdir, writeFile, access } = await import('node:fs/promises');
    const { join } = await import('node:path');
    const ext = (a.filename.match(/\.(png|jpe?g|gif|webp)$/i)?.[1] ?? 'png').toLowerCase();
    const dir = join(process.cwd(), 'public', 'news-media'), id = `${messageId}-${a.id}`;
    const has = (name: string) => access(join(dir, name)).then(() => true, () => false);
    await mkdir(dir, { recursive: true });
    if (await has(`${id}-s.webp`)) return `/news-media/${id}.webp`;
    const name = `${id}-full.${ext}`;
    if (await has(name)) return `/news-media/${name}`;
    const res = await fetch(a.url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = Buffer.from(await res.arrayBuffer());
    // Posters arrive as PNGs of several megabytes. The site gets a WebP for the story and a small one for the lists (smallOf).
    if (ext !== 'gif') try {
      const { default: sharp } = await import('sharp');
      await sharp(data).resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 80 }).toFile(join(dir, `${id}.webp`));
      await sharp(data).resize({ width: 800, withoutEnlargement: true }).webp({ quality: 72 }).toFile(join(dir, `${id}-s.webp`));
      return `/news-media/${id}.webp`;
    } catch (e) { console.warn(`[news] ${a.filename} kept at full size: ${e instanceof Error ? e.message : e}`); }
    await writeFile(join(dir, name), data);
    return `/news-media/${name}`;
  } catch (e) {
    console.warn(`[news] skipped image ${a.filename}: ${e instanceof Error ? e.message : e}`);
    return null;
  }
}

export type Fixture = {
  messages: Message[];
  members: Record<string, Member>;
  roles: { id: string; name: string }[];
  channels: { id: string; name: string }[];
};
/** A stand-in for Discord's REST API that serves a fixture. Used by the tests and by NEWS_MOCK=1. */
export function fixtureFetch(f: Fixture): typeof fetch {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  return (async (input: RequestInfo | URL) => {
    const p = new URL(String(input)).pathname.replace('/api/v10', '');
    let m: RegExpMatchArray | null;
    if (/^\/channels\/[^/]+\/messages$/.test(p)) return json(f.messages);
    if ((m = p.match(/^\/guilds\/[^/]+\/members\/([^/]+)$/))) return f.members[m[1]] ? json(f.members[m[1]]) : json({ message: 'Unknown Member' }, 404);
    if (/^\/guilds\/[^/]+\/roles$/.test(p)) return json(f.roles);
    if (/^\/guilds\/[^/]+\/channels$/.test(p)) return json(f.channels);
    return json({ message: 'Not Found' }, 404);
  }) as typeof fetch;
}

// A 1x1 grey PNG standing in for downloaded images in mock builds.
const MOCK_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYGD4DwABBAEAHk9q6QAAAABJRU5ErkJggg==', 'base64');

/** Everything getNews does, with the environment and network injected so it can be tested. Never throws unless SHEET_STRICT=1. */
export async function getNewsWith(env: Env, deps?: Partial<Deps>): Promise<Post[]> {
  if (env.NEWS_MOCK === '1') {
    const fixture = (await import('../../tests/fixtures/discord.json')).default as unknown as Fixture;
    const cfg = { token: 'mock', channelId: 'mock-channel', guildId: 'mock-guild', roleId: 'mock-media-role' };
    try {
      return await loadNews(cfg, {
        fetch: fixtureFetch(fixture),
        saveImage: async (a, mid) => {
          const { mkdir, writeFile } = await import('node:fs/promises');
          const { join } = await import('node:path');
          const dir = join(process.cwd(), 'public', 'news-media');
          await mkdir(dir, { recursive: true });
          const name = `mock-${mid}-${a.id}.png`;
          await writeFile(join(dir, name), MOCK_PNG);
          return `/news-media/${name}`;
        },
        ...deps,
      });
    } catch (e) {
      fail('mock news failed', e);
      return [];
    }
  }

  const cfg = {
    token: env.DISCORD_TOKEN, channelId: env.DISCORD_NEWS_CHANNEL_ID,
    guildId: env.DISCORD_GUILD_ID, roleId: env.DISCORD_MEDIA_ROLE_ID,
    // Joao Contracts (the contracts bot) posts a weekly transfer round-up in the news channel.
    trustedBots: (env.DISCORD_NEWS_BOT_IDS ?? '1584245816187682858').split(',').map((s: string) => s.trim()).filter(Boolean),
  };
  if (!cfg.token || !cfg.channelId || !cfg.guildId || !cfg.roleId) {
    // Not configured is "feature off", not a failure: it must not break a SHEET_STRICT production build.
    console.warn('[news] Discord news is not configured (DISCORD_TOKEN, DISCORD_GUILD_ID, DISCORD_NEWS_CHANNEL_ID, DISCORD_MEDIA_ROLE_ID), so there are no stories.');
    return [];
  }
  try {
    return await loadNews(cfg as NewsConfig, { fetch, saveImage: saveToPublic, ...deps });
  } catch (e) {
    fail('could not load news from Discord', e); // throws under SHEET_STRICT=1
    return [];
  }
}

let cached: Promise<Post[]> | undefined;
/** Newest first. Memoised so the list, article and home pages share one fetch per build. */
export function getNews(): Promise<Post[]> {
  return (cached ??= getNewsWith(readEnv()));
}
