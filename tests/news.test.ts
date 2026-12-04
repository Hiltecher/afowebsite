import { afterEach, describe, expect, it, vi } from 'vitest';
import fixture from './fixtures/discord.json';
import { cleanContent, buildPost, fixtureFetch, getNewsWith, loadNews, type Deps, type Fixture, type Message, type NewsConfig } from '../src/lib/news';

const F = fixture as unknown as Fixture;
const cfg: NewsConfig = { token: 'SECRET-TOKEN', channelId: 'c', guildId: 'g', roleId: 'mock-media-role' };
const deps = (over: Partial<Deps> = {}): Deps => ({
  fetch: fixtureFetch(F),
  saveImage: async (a) => `/news-media/${a.id}.png`,
  sleep: async () => {},
  ...over,
});
const env = { DISCORD_TOKEN: 'SECRET-TOKEN', DISCORD_GUILD_ID: 'g', DISCORD_NEWS_CHANNEL_ID: 'c', DISCORD_MEDIA_ROLE_ID: 'mock-media-role' };

afterEach(() => { delete process.env.SHEET_STRICT; vi.restoreAllMocks(); });

describe('loadNews: who gets published', () => {
  it('keeps only media-role authors, newest first', async () => {
    const posts = await loadNews(cfg, deps());
    const titles = posts.map((p) => p.title);
    expect(titles[0]).toBe('Istanbul preview: who has the pace?');
    expect(titles[1]).toBe('Round 2 report: Miami');
    expect(titles[2]).toMatch(/^Welcome to Season 5/);
    expect(posts).toHaveLength(3);
  });
  it('drops members without the role, bots, non-message types and authors who left', async () => {
    const posts = await loadNews(cfg, deps());
    const text = JSON.stringify(posts);
    expect(text).not.toContain('reset the lobby');
    expect(text).not.toContain('sign-ups close');
    expect(text).not.toContain('left the server');
  });
  it('looks each author up once', async () => {
    const f = vi.fn(fixtureFetch(F));
    await loadNews(cfg, deps({ fetch: f as any }));
    const lookups = f.mock.calls.filter(([u]) => String(u).includes('/members/'));
    const ids = lookups.map(([u]) => String(u).split('/').pop());
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('sends the bot token only in the Authorization header', async () => {
    const f = vi.fn(fixtureFetch(F));
    await loadNews(cfg, deps({ fetch: f as any }));
    for (const [url, init] of f.mock.calls) {
      expect(String(url)).not.toContain('SECRET-TOKEN');
      expect((init as any).headers.Authorization).toBe('Bot SECRET-TOKEN');
    }
  });
});

describe('post content', () => {
  it('splits the headline from the body and builds the summary', async () => {
    const [p] = await loadNews(cfg, deps());
    expect(p.title).toBe('Istanbul preview: who has the pace?');
    expect(p.summary).toMatch(/^Grids are tight after Miami\./);
    expect(p.html).not.toContain('Istanbul preview');
    expect(p.html).toContain('<strong>tight</strong>');
    expect(p.html).toContain('<li>Qualifying 19:00</li>');
  });
  it('removes pings from the article text, keeping the sentence around them', async () => {
    const [p] = await loadNews(cfg, deps());
    expect(p.html).not.toContain('mention');
    expect(p.html).not.toContain('@Marshals');
    expect(p.html).not.toContain('<#');
    expect(p.html).toContain('Results are in');
  });
  it('uses the server nickname, then display name', async () => {
    const posts = await loadNews(cfg, deps());
    expect(posts[0].author).toBe('Mano M');
    expect(posts[1].author).toBe('Marshal Two');
  });
  it('formats the date in UK time and builds stable article URLs', async () => {
    const [p] = await loadNews(cfg, deps());
    expect(p.frontmatter.pubDate).toBe('11 November 2026');
    expect(p.url).toBe('/news/istanbul-preview-who-has-the-pace-000106');
    expect((await loadNews(cfg, deps()))[0].slug).toBe(p.slug);
  });
  it('keeps the whole message as the body when there is no short headline', async () => {
    const posts = await loadNews(cfg, deps());
    const long = posts[2];
    expect(long.title.length).toBeLessThanOrEqual(121);
    expect(long.title.endsWith('…')).toBe(true);
    expect(long.html).toContain('mark the calendar now');
  });
  it('titles come out as plain text, not HTML', async () => {
    const posts = await loadNews(cfg, deps());
    expect(posts[1].title).toBe('Round 2 report: Miami');
    expect(posts[1].html).toContain('<blockquote>The gap is eight points now.</blockquote>');
    expect(posts[1].html).not.toContain('class="emoji"');
    expect(posts[1].html).not.toMatch(/<@|&lt;@|:\w+:/);
  });
  it('drops custom emoji and pings from the headline, and skips ping-only messages', () => {
    const mk = (content: string) => ({ id: '123456', type: 0, content, timestamp: '2026-11-01T00:00:00Z', author: { id: 'u', username: 'x' } }) as Message;
    const p = buildPost(mk('# <:logo:1397173299259379843> RACEWEEK IN MIAMI <:logo:1397173299259379843>\n\nBody text.'), 'x', {}, [])!;
    expect(p.title).toBe('RACEWEEK IN MIAMI');
    expect(p.slug).toBe('raceweek-in-miami-123456');
    expect(buildPost(mk('<@&1463300516900769792>'), 'x', {}, [])).toBeNull();
  });
  it('skips messages with no text, since they have no title', () => {
    const m = { id: '1', type: 0, content: '  ', timestamp: '2026-11-01T00:00:00Z', author: { id: 'u', username: 'x' } } as Message;
    expect(buildPost(m, 'x', {}, [])).toBeNull();
  });
});

describe('images', () => {
  it('keeps images only, with Discord’s dimensions and alt text', async () => {
    const [p] = await loadNews(cfg, deps());
    expect(p.images).toEqual([{ src: '/news-media/a1.png', width: 1600, height: 900, alt: 'Istanbul Park from the air' }]);
  });
  it('drops an image when the download fails, without losing the post', async () => {
    const [p] = await loadNews(cfg, deps({ saveImage: async () => null }));
    expect(p.images).toEqual([]);
    expect(p.title).toBe('Istanbul preview: who has the pace?');
  });
});

describe('failure handling', () => {
  it('returns nothing, without failing, when Discord is not configured, even under SHEET_STRICT', async () => {
    process.env.SHEET_STRICT = '1';
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(getNewsWith({})).resolves.toEqual([]);
    await expect(getNewsWith({ ...env, DISCORD_TOKEN: '' })).resolves.toEqual([]);
  });
  const down = async () => new Response('{}', { status: 500 });
  it('falls back to no stories when the API fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(getNewsWith(env, deps({ fetch: down as any }))).resolves.toEqual([]);
  });
  it('fails the build under SHEET_STRICT=1, and the error never contains the token', async () => {
    process.env.SHEET_STRICT = '1';
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const err = await getNewsWith(env, deps({ fetch: down as any })).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(String(err.message)).toContain('HTTP 500');
    expect(String(err.message)).not.toContain('SECRET-TOKEN');
  });
  it('treats a failing member lookup (not 404) as an error rather than hiding posts', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const base = fixtureFetch(F);
    const flaky = (async (u: any, i: any) => (String(u).includes('/members/') ? new Response('{}', { status: 403 }) : base(u, i))) as typeof fetch;
    await expect(loadNews(cfg, deps({ fetch: flaky }))).rejects.toThrow(/HTTP 403/);
  });
  it('retries once after a rate limit', async () => {
    const base = fixtureFetch(F);
    let first = true;
    const limited = (async (u: any, i: any) => {
      if (first && String(u).includes('/messages')) { first = false; return new Response(JSON.stringify({ retry_after: 0.2 }), { status: 429 }); }
      return base(u, i);
    }) as typeof fetch;
    const sleep = vi.fn(async () => {});
    const posts = await loadNews(cfg, deps({ fetch: limited, sleep }));
    expect(sleep).toHaveBeenCalledOnce();
    expect(posts.length).toBe(3);
  });
});

describe('cleanContent', () => {
  it('strips custom and unicode emoji, pings and credit lines', () => {
    const out = cleanContent('# <:logo:1397173299259379843> TITLE \ud83c\udfce\ufe0f\n\nGood news <@123> and <@&456> today \ud83d\ude80 for everyone.\n*poster by <@1> * <@&2>*\n@everyone');
    expect(out).toBe('# TITLE\n\nGood news and today for everyone.');
  });
});

describe('summaries', () => {
  it('keep a space where lines break', () => {
    const m = { id: '123456', type: 0, content: '# Title\n\nFirst line.\nSecond line.', timestamp: '2026-11-01T00:00:00Z', author: { id: 'u', username: 'x' } } as Message;
    expect(buildPost(m, 'x', {}, [])!.summary).toBe('First line. Second line.');
  });
});
