import { describe, expect, it } from 'vitest';
import { toHtml, htmlToText } from '../src/lib/discordmd';

describe('inline formatting', () => {
  it('converts bold, italic, underline, strike and code', () => {
    expect(toHtml('**b** *i* _i2_ __u__ ~~s~~ `c`')).toBe('<p><strong>b</strong> <em>i</em> <em>i2</em> <u>u</u> <s>s</s> <code>c</code></p>');
  });
  it('does not italicise snake_case words or stray asterisks', () => {
    expect(toHtml('snake_case_name and 2 * 3 * 4')).toBe('<p>snake_case_name and 2 * 3 * 4</p>');
  });
  it('keeps formatting characters inside code literal', () => {
    expect(toHtml('`**not bold**`')).toBe('<p><code>**not bold**</code></p>');
  });
  it('shows spoiler text rather than hiding it', () => {
    expect(toHtml('||reveal||')).toBe('<p>reveal</p>');
  });
});

describe('safety', () => {
  it('escapes HTML so a message cannot inject markup', () => {
    const html = toHtml('<script>alert(1)</script> <img src=x onerror=alert(1)>');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;script&gt;');
  });
  it('only links http(s) URLs', () => {
    expect(toHtml('[x](javascript:alert(1))')).not.toContain('<a ');
    expect(toHtml('[x](https://afoleague.uk)')).toContain('href="https://afoleague.uk"');
  });
  it('opens links safely in a new tab', () => {
    expect(toHtml('https://afoleague.uk')).toContain('rel="noopener noreferrer"');
  });
  it('strips @everyone and @here', () => {
    expect(toHtml('hi @everyone and @here')).toBe('<p>hi  and </p>');
  });
});

describe('links', () => {
  it('auto-links bare URLs without swallowing trailing punctuation', () => {
    expect(toHtml('see https://afoleague.uk/news.')).toContain('>https://afoleague.uk/news</a>.');
  });
  it('does not italicise underscores inside URLs', () => {
    const html = toHtml('https://example.com/a_b_c');
    expect(html).not.toContain('<em>');
    expect(html).toContain('a_b_c');
  });
  it('formats markdown link text and <url> forms', () => {
    expect(toHtml('[**bold**](https://x.test)')).toContain('<strong>bold</strong></a>');
    expect(toHtml('<https://x.test/p>')).toContain('href="https://x.test/p"');
  });
});

describe('Discord tokens', () => {
  const r = { user: (id: string) => (id === '1' ? 'Mano' : undefined), role: (id: string) => (id === '2' ? 'Marshals' : undefined), channel: (id: string) => (id === '3' ? 'results' : undefined) };
  it('resolves user, role and channel mentions', () => {
    const html = toHtml('<@1> <@!1> <@&2> <#3>', r);
    expect(html).toContain('@Mano');
    expect(html).toContain('@Marshals');
    expect(html).toContain('#results');
  });
  it('falls back to a generic label when a name is unknown', () => {
    expect(htmlToText(toHtml('<@9> <@&9> <#9>'))).toBe('@user @role #channel');
  });
  it('turns custom emoji into images with :name: alt text', () => {
    const html = toHtml('<:podium:123456789012345678> <a:wow:987654321098765432>');
    expect(html).toContain('emojis/123456789012345678.webp');
    expect(html).toContain('emojis/987654321098765432.gif');
    expect(htmlToText(html)).toBe(':podium: :wow:');
  });
  it('renders <t:unix:style> as a UK-time <time> element', () => {
    const unix = Date.parse('2026-11-14T19:00:00Z') / 1000;
    const html = toHtml(`<t:${unix}:t>`);
    expect(html).toContain('<time datetime="2026-11-14T19:00:00.000Z">19:00</time>');
  });
  it('shows summer timestamps in BST', () => {
    const unix = Date.parse('2026-07-04T18:00:00Z') / 1000;
    expect(toHtml(`<t:${unix}:t>`)).toContain('>19:00<');
  });
});

describe('blocks', () => {
  it('maps # headings to h2 and ## / ### to h3', () => {
    expect(toHtml('# A\n## B\n### C')).toBe('<h2>A</h2>\n<h3>B</h3>\n<h3>C</h3>');
  });
  it('groups list items and keeps ul/ol apart', () => {
    expect(toHtml('- a\n- b\n\n1. x\n2. y')).toBe('<ul><li>a</li><li>b</li></ul>\n<ol><li>x</li><li>y</li></ol>');
  });
  it('makes paragraphs on blank lines and <br> on single newlines', () => {
    expect(toHtml('a\nb\n\nc')).toBe('<p>a<br>b</p>\n<p>c</p>');
  });
  it('handles > quotes, >>> multi-line quotes and -# subtext', () => {
    expect(toHtml('> one\n> two')).toBe('<blockquote>one<br>two</blockquote>');
    expect(toHtml('>>> one\ntwo\n\nthree')).toBe('<blockquote>one<br>two<br><br>three</blockquote>');
    expect(toHtml('-# small print')).toBe('<p class="subtext">small print</p>');
  });
  it('renders fenced code blocks literally', () => {
    expect(toHtml('before\n```js\nconst a = **1**;\n```\nafter')).toBe('<p>before</p>\n<pre><code>const a = **1**;</code></pre>\n<p>after</p>');
  });
});
