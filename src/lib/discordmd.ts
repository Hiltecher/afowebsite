// Discord-flavoured markdown to safe HTML. Pure functions, no I/O.
// Everything is HTML-escaped first, so message text can never inject markup.

export type Resolver = {
  user?: (id: string) => string | undefined;
  role?: (id: string) => string | undefined;
  channel?: (id: string) => string | undefined;
};

const TZ = 'Europe/London';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** HTML back to plain text (titles, summaries). Emoji images keep their :name: text. */
export function htmlToText(html: string): string {
  return html
    .replace(/<img[^>]*alt="([^"]*)"[^>]*>/g, '$1')
    .replace(/<br\s*\/?>|<\/(?:p|h\d|li|div|blockquote|pre)>/g, ' ') // line and block ends become spaces, not nothing
    .replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .trim();
}

const STAMP: Record<string, Intl.DateTimeFormatOptions> = {
  t: { hour: '2-digit', minute: '2-digit' },
  T: { hour: '2-digit', minute: '2-digit', second: '2-digit' },
  d: { day: '2-digit', month: '2-digit', year: 'numeric' },
  D: { day: 'numeric', month: 'long', year: 'numeric' },
  f: { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' },
  F: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' },
  R: { day: 'numeric', month: 'long', year: 'numeric' }, // "relative" cannot work on a static page
};
function stamp(unix: number, style = 'f') {
  const d = new Date(unix * 1000);
  const text = d.toLocaleString('en-GB', { ...(STAMP[style] ?? STAMP.f), timeZone: TZ });
  return `<time datetime="${d.toISOString()}">${esc(text)}</time>`;
}

const link = (url: string, innerHtml: string) =>
  `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${innerHtml}</a>`;

/** Inline formatting on text that has already been HTML-escaped. */
const fmt = (s: string) =>
  s
    .replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/__(.+?)__/g, '<u>$1</u>')
    .replace(/~~(.+?)~~/g, '<s>$1</s>')
    .replace(/\|\|(.+?)\|\|/g, '$1') // spoilers cannot be hidden on a static page, so just show the text
    .replace(/\*(?!\s)(.+?)(?<!\s)\*/g, '<em>$1</em>')
    .replace(/(?<![\w])_(?!\s)(.+?)(?<!\s)_(?![\w])/g, '<em>$1</em>');

/** Swap code, mentions, emoji, timestamps and links for placeholders so later passes cannot mangle them. */
function protect(raw: string, r: Resolver) {
  const store: string[] = [];
  const put = (html: string) => `\u0000${store.push(html) - 1}\u0000`;
  let s = raw.replace(/\r\n?/g, '\n');

  s = s.replace(/```(?:[\w+-]*\n)?([\s\S]*?)```/g, (_m, code: string) =>
    `\n${put(`<pre><code>${esc(code.replace(/\n$/, ''))}</code></pre>`)}\n`);
  s = s.replace(/`([^`\n]+)`/g, (_m, code: string) => put(`<code>${esc(code)}</code>`));

  s = s.replace(/<@!?(\d+)>/g, (_m, id: string) => put(`<span class="mention">@${esc(r.user?.(id) ?? 'user')}</span>`));
  s = s.replace(/<@&(\d+)>/g, (_m, id: string) => put(`<span class="mention">@${esc(r.role?.(id) ?? 'role')}</span>`));
  s = s.replace(/<#(\d+)>/g, (_m, id: string) => put(`<span class="mention">#${esc(r.channel?.(id) ?? 'channel')}</span>`));
  s = s.replace(/<(a?):(\w{2,32}):(\d+)>/g, (_m, anim: string, name: string, id: string) =>
    put(`<img class="emoji" src="https://cdn.discordapp.com/emojis/${id}.${anim ? 'gif' : 'webp'}?size=48" alt=":${esc(name)}:" width="24" height="24">`));
  s = s.replace(/<t:(-?\d+)(?::([tTdDfFR]))?>/g, (_m, unix: string, style?: string) => put(stamp(Number(unix), style)));
  s = s.replace(/<(https?:\/\/[^\s>]+)>/g, (_m, url: string) => put(link(url, esc(url))));
  s = s.replace(/@(everyone|here)\b/g, '');

  s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, text: string, url: string) => put(link(url, fmt(esc(text)))));
  s = s.replace(/https?:\/\/[^\s<>\u0000]+/g, (m) => {
    const tail = m.match(/[.,;:!?)\]]+$/)?.[0] ?? '';
    const url = tail ? m.slice(0, -tail.length) : m;
    return put(link(url, esc(url))) + tail;
  });

  const restore = (t: string) => {
    let prev: string;
    do { prev = t; t = t.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => store[Number(i)]); } while (t !== prev);
    return t;
  };
  return { s, restore, store };
}

export function toHtml(md: string, r: Resolver = {}): string {
  const { s, restore, store } = protect(md, r);
  const cell = (t: string) => fmt(esc(t));
  const out: string[] = [];
  let para: string[] = [];
  let list: { tag: 'ul' | 'ol'; items: string[] } | null = null;
  let quote: string[] | null = null;

  const flush = () => {
    if (para.length) { out.push(`<p>${para.join('<br>')}</p>`); para = []; }
    if (list) { out.push(`<${list.tag}>${list.items.map((i) => `<li>${i}</li>`).join('')}</${list.tag}>`); list = null; }
    if (quote) { out.push(`<blockquote>${quote.join('<br>')}</blockquote>`); quote = null; }
  };

  const lines = s.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) { flush(); continue; }
    let m: RegExpMatchArray | null;

    const only = line.trim().match(/^\u0000(\d+)\u0000$/);
    if (only && store[Number(only[1])].startsWith('<pre>')) { flush(); out.push(line.trim()); continue; } // fenced code block
    if (/^>>> ?/.test(line)) {
      flush();
      const rest = [line.replace(/^>>> ?/, ''), ...lines.slice(i + 1)];
      out.push(`<blockquote>${rest.map(cell).join('<br>')}</blockquote>`);
      break;
    }
    if ((m = line.match(/^> ?(.*)$/))) {
      if (!quote) { flush(); quote = []; }
      quote.push(cell(m[1]));
      continue;
    }
    if ((m = line.match(/^(#{1,3}) +(.+)$/))) {
      flush();
      const lvl = m[1].length === 1 ? 2 : 3;
      out.push(`<h${lvl}>${cell(m[2])}</h${lvl}>`);
      continue;
    }
    if ((m = line.match(/^-# +(.+)$/))) { flush(); out.push(`<p class="subtext">${cell(m[1])}</p>`); continue; }
    if ((m = line.match(/^\s*[-*] +(.+)$/))) {
      if (!list || list.tag !== 'ul') { flush(); list = { tag: 'ul', items: [] }; }
      list.items.push(cell(m[1]));
      continue;
    }
    if ((m = line.match(/^\s*\d+\. +(.+)$/))) {
      if (!list || list.tag !== 'ol') { flush(); list = { tag: 'ol', items: [] }; }
      list.items.push(cell(m[1]));
      continue;
    }
    if (list || quote) flush();
    para.push(cell(line));
  }
  flush();
  return restore(out.join('\n'));
}
