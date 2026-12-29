// How the bot answers, in one place, so nobody is ever left looking at "Joao Contracts is thinking...".
//
//   handle() in bot.ts runs everything through inTime(): a slow command is answered with "thinking" in time and filled in afterwards.
//   later() is for work that is known to take a while: it always ends in an answer, and a fault also leaves a line in #logs.
//   commitTo() saves to GitHub, and checks whether a save that seemed to fail went through after all.
//   guard() keeps every message inside Discord's limits, because Discord turns down the whole message for one thing that is too long.
import type { Deps, Interaction } from './bot';

const EPHEMERAL = 64, quiet = { allowed_mentions: { parse: [] as string[] } };
/** Discord gives up on a command after 3 seconds, and the trip there and back is part of that. Cloudflare stops everything 30 seconds after the first reply. */
export const LIMIT = { reply: 1800, options: 2200, work: 18_000, last: 11_000, look: 1000 };

// ---------- What went wrong, in plain words ----------
/** An answer, not a fault: shown as it is, and nothing goes in #logs. */
export class Say extends Error {}
/** Part of it went through. The message says which part, so "nothing was changed" is left out. */
export class Half extends Error {}

/** No links, keys or Steam IDs in what people or #logs get to read. */
export const scrub = (s: string) => s.replace(/https?:\S+/g, '(link)').replace(/\b(Bearer|Bot)\s+[\w.-]{8,}/g, '(key)').replace(/7656119\d{10}/g, '(Steam ID)').replace(/@(everyone|here)/g, '$1').slice(0, 300);
export function plainly(e: any): string {
  const s = String(e?.message ?? e ?? ''), code = Number(s.match(/\((\d{3})\b/)?.[1] ?? 0);
  const said = e instanceof Say || e instanceof Half ? s
    : /^GitHub/.test(s) && [401, 403].includes(code) ? `GitHub, where the league's files are kept, turned the bot away (${code}). An administrator needs to check its key.`
    : /^GitHub/.test(s) && code ? `GitHub, where the league's files are kept, isn't working properly (${code}).`
    : /^KV |KV (GET|PUT|DELETE|LIST)/i.test(s) ? "The bot's own store isn't answering."
    : e?.name === 'TimeoutError' && !e.known ? 'Something took too long to answer.'
    : e instanceof SyntaxError ? "Something sent back an answer I couldn't read."
    : e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError ? 'Something unexpected went wrong inside the bot.'
    : s.replace(/\s*[:.]?\s*[{<][\s\S]*$/, '') || 'Something unexpected went wrong.'; // what Discord or a web page sent back is no use to anybody
  const t = scrub(said).trim();
  return /[.!?]$/.test(t) ? t : `${t}.`;
}
/** Call another service. If it doesn't answer, the reason names it. */
export async function reach<T>(service: string, go: () => Promise<T>): Promise<T> {
  try { return await go(); } catch (e: any) {
    const slow = e?.name === 'TimeoutError' || e?.name === 'AbortError';
    throw Object.assign(new Error(slow ? `${service} took too long to answer.` : `${service} couldn't be reached.`), { name: slow ? 'TimeoutError' : 'Error', known: true });
  }
}
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const BUTTONS: Record<string, string> = {
  acc: 'Accept', dec: 'Decline', wd: 'Withdraw', app: 'Approve', rej: 'Reject', lapp: 'Approve, for a late lineup', lrej: 'Reject, for a late lineup', vf: 'Verify', vfa: 'Let them in', vfr: "Don't let them in", su: 'Sign up',
  lva: 'Approve, for a livery', lvr: 'Reject, for a livery', hma: 'Approve, for a helmet', hmr: 'Reject, for a helmet', rwgo: 'Post and schedule', rwno: 'Cancel, for race week', mgrok: 'Save, for team managers', mgrno: 'Cancel, for team managers', pm: 'Paddock Market', dmoff: 'Turn these messages off', dmon: 'Turn them back on',
  srvgo: 'Send to server', srvno: 'Cancel, for the server', srvun: 'Undo', srvbk: 'Restore backup', srvrs: 'Restart practice now', srvry: 'Restart anyway',
};
const tidy = (x: unknown) => String(x ?? '').replace(/[@#`*_~|<>\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
function named(i: Interaction) {
  const id = String(i.data?.custom_id ?? '').split(':')[0], o = Object.fromEntries((i.data?.options ?? []).map((x) => [x.name, x.value]));
  if (!i.data?.name) return `The **${BUTTONS[id] ?? tidy(id)}** ${i.type === 5 ? 'form' : 'button'}`;
  return `\`/${i.data.name}\`${['action', 'team', 'number', 'type', 'league', 'round'].map((k) => tidy(o[k])).filter(Boolean).map((x) => ` ${x}`).join(',')}`;
}
/** A line in #logs, so the owner hears about it too. Never holds anybody up, and never fails. */
export async function trouble(d: Deps, i: Interaction, why: string) {
  if (!d.discord) return;
  await d.discord.post('logs', { content: `⚠️ ${named(i)} went wrong for <@${(i.member?.user ?? i.user)?.id}>: ${scrub(why)}`, ...quiet }).catch((e) => console.error('could not log it', e));
}

// ---------- Answering ----------
type Body = { content?: string; [k: string]: unknown };
type How = {
  /** The button's own message changes, instead of a new private one. */ update?: boolean;
  /** Where to look when it isn't clear whether it went through, as in "Check <this>". */ check?: string;
  /** What to do after a fault. */ again?: string;
  /** Only looks something up, so it can't leave anything half done. */ harmless?: boolean;
  /** The message to put up after a fault, when plain text isn't enough. */ failed?: (why: string, half: boolean) => Body;
};
const AGAIN = 'Try again in a few minutes, and if it keeps happening, tell an administrator.';
const words = (e: any, again: string) => (e instanceof Say ? e.message : e instanceof Half ? `⚠️ ${plainly(e)}` : `Something went wrong, so nothing was changed: ${plainly(e)} ${again}`);
const asBody = (x: Body | string): Body => (typeof x === 'string' ? { content: x, ...quiet } : x);

/** Only the person who pressed sees this, and the message with the button stays as it is. */
const whisper = (d: Deps, i: Interaction, content: string) => d.discord?.followup(i.token, { content, flags: EPHEMERAL, ...quiet }).catch((e) => console.error('could not whisper', e));
/** Fill in the message someone is waiting on. If Discord turns it down, they get a plain sentence instead. */
async function answer(d: Deps, i: Interaction, body: Body, instead: string, update = false) {
  const no = await d.editOriginal(i.token, body);
  if (!no) return;
  if (update) await whisper(d, i, instead); else await d.editOriginal(i.token, { content: instead, components: [], ...quiet });
  await trouble(d, i, no);
}
/** Still going after a while: say so, in case the bot runs out of time. If it does finish, the real answer takes this one's place. */
async function orSaySo(d: Deps, i: Interaction, finish: Promise<unknown>, update: boolean, text?: string, check = 'whether it went through') {
  let timer: ReturnType<typeof setTimeout>;
  const slow = await Promise.race([finish.then(() => false), new Promise<true>((r) => { timer = setTimeout(() => r(true), LIMIT.work); })]);
  clearTimeout(timer!);
  if (!slow) return;
  const say = text ?? `This is taking longer than it should, and it may still go through. Check ${check} in a few minutes before you try again.`;
  await (update ? whisper(d, i, say) : d.editOriginal(i.token, { content: say, ...quiet }));
  await trouble(d, i, 'it took too long.');
  await Promise.race([finish, pause(LIMIT.last)]);
}
/** Say "thinking" now, do the work, then answer. Whatever happens, there is an answer. */
export function later(i: Interaction, d: Deps, work: () => Promise<Body | string>, how: How = {}) {
  const { update = false, check = 'whether it went through', again = AGAIN } = how;
  const finish = Promise.resolve().then(work).then(
    (x) => answer(d, i, asBody(x), how.harmless ? `Discord wouldn't let me show the answer, so nothing was changed. ${again}` : `That's done, but Discord wouldn't let me show the answer. Check ${check} before you try again.`, update),
    async (e) => {
      if (!(e instanceof Say)) console.error(e);
      const text = words(e, again);
      await answer(d, i, how.failed?.(e instanceof Say ? e.message : plainly(e), e instanceof Half) ?? { content: text, ...(update ? {} : { components: [] }), ...quiet }, text, update);
      if (!(e instanceof Say)) await trouble(d, i, plainly(e));
    });
  d.defer(orSaySo(d, i, finish, update, how.harmless ? `This is taking too long, so nothing was changed. ${again}` : undefined, check));
  return update ? { type: 6 } : { type: 5, data: { flags: EPHEMERAL } };
}

type Reply = { type: number; data?: Body & { flags?: number; choices?: unknown } };
/** Run a command, button or form. A quick one is answered straight away. A slow one gets "thinking" before Discord gives up, and is filled in after. */
export async function inTime(i: Interaction, d: Deps, run: () => Promise<unknown>): Promise<unknown> {
  const done = Promise.resolve().then(run).then((x) => x as Reply, (e): Reply => {
    if (!(e instanceof Say)) { console.error(e); d.defer(trouble(d, i, plainly(e))); }
    return { type: 4, data: { content: words(e, AGAIN), flags: EPHEMERAL, ...quiet } };
  });
  let timer: ReturnType<typeof setTimeout>;
  const first = await Promise.race([done, new Promise<null>((r) => { timer = setTimeout(() => r(null), LIMIT.reply); })]);
  clearTimeout(timer!);
  if (first) return first;
  const component = i.type === 3;
  d.defer(orSaySo(d, i, done.then(async (x) => {
    if (x.type === 5 || x.type === 6) return; // it has its own way of answering
    if (x.type === 9) return whisper(d, i, 'That form took too long to open. Press the button again.');
    const { flags = 0, ...data } = x.data ?? {}, mine = !!(flags & EPHEMERAL), lost = "Discord wouldn't let me show the answer. Check whether it went through before you try again.";
    if (x.type === 7) return answer(d, i, data, lost, true);
    if (component) return d.discord?.followup(i.token, x.data).catch(async (e) => { await whisper(d, i, lost); await trouble(d, i, plainly(e)); });
    if (mine) return answer(d, i, data, lost);
    // Meant for everybody in the channel, but "thinking" was private.
    try { await d.discord!.followup(i.token, data); await d.editOriginal(i.token, { content: 'Posted below.', ...quiet }); }
    catch (e) { await d.editOriginal(i.token, { content: `I couldn't post it here: ${plainly(e)} Please try again.`, ...quiet }); await trouble(d, i, plainly(e)); }
  }), component));
  return component ? { type: 6 } : { type: 5, data: { flags: EPHEMERAL } };
}
/** The list under an option while somebody types. Empty is better than an error, and it can't wait. */
export async function options(run: () => Promise<unknown>): Promise<unknown> {
  const none = { type: 8, data: { choices: [] } };
  let timer: ReturnType<typeof setTimeout>;
  try { return await Promise.race([run(), new Promise((r) => { timer = setTimeout(() => r(none), LIMIT.options); })]); }
  catch (e) { console.error('autocomplete failed', e); return none; } finally { clearTimeout(timer!); }
}

// ---------- Saving to GitHub ----------
type Store<T> = { read(): Promise<{ doc: T; sha: string }>; write(doc: T, sha: string, message: string): Promise<void> };
/** Read a file, change it, write it back. Tries again if somebody else saved in between. `change` gives the save's message, or null for nothing to do. `check`: where to look if it can't tell. */
export async function commitTo<T>(store: Store<T>, change: (doc: T) => string | null, check: string): Promise<{ doc: T; message: string | null }> {
  for (let attempt = 0; ; attempt++) {
    const { doc, sha } = await store.read(), message = change(doc);
    if (message === null) return { doc, message };
    try { await store.write(doc, sha, message); return { doc, message }; } catch (e: any) {
      if (/409|conflict|does not match/i.test(String(e?.message))) { if (attempt < 4) continue; throw new Error("Somebody else kept saving at the same moment."); }
      // No answer isn't the same as "no": look whether it was saved.
      if (e?.name === 'TimeoutError') await pause(LIMIT.look);
      const now = await store.read().catch(() => null);
      if (!now) throw new Half(`GitHub stopped answering while I was saving, so I can't tell whether it went through. Check ${check} before you try again.`);
      if (JSON.stringify(now.doc) === JSON.stringify(doc)) return { doc, message };
      throw e;
    }
  }
}

// ---------- Discord's limits ----------
const cut = (s: unknown, n: number) => { const t = String(s ?? ''); return t.length <= n ? t : `${t.slice(0, n - 1).replace(/[\uD800-\uDBFF]$/, '')}…`; };
/** Text in pieces of at most n, split between lines. A code block that is split is closed and opened again. */
export function pieces(text: string, n: number): string[] {
  const out: string[] = []; let cur: string | null = null, open = false;
  for (const line of text.split('\n').flatMap((l) => (l.length > n - 10 ? l.match(new RegExp(`[\\s\\S]{1,${n - 10}}`, 'g'))! : [l]))) {
    if (cur !== null && cur.length + line.length + 1 > n - 8) { out.push(open ? `${cur}\n\`\`\`` : cur); cur = open ? '```' : null; }
    cur = cur === null ? line : `${cur}\n${line}`;
    if ((line.match(/```/g)?.length ?? 0) % 2) open = !open;
  }
  return [...out, cur ?? ''];
}
const MAX_LINK = 512, MAX_EMBEDS = 6000;
const size = (e: any) => [e.title, e.description, e.footer?.text, e.author?.name, ...(e.fields ?? []).flatMap((f: any) => [f.name, f.value])].reduce((n, s) => n + String(s ?? '').length, 0);
/** Embeds in groups Discord will take in one message: ten at most, and 6,000 characters between them. */
export function pages<E>(embeds: E[]): E[][] {
  const out: E[][] = [[]]; let n = 0;
  for (const e of embeds) { const k = size(e); if (out.at(-1)!.length && (out.at(-1)!.length === 10 || n + k > MAX_EMBEDS - 200)) { out.push([]); n = 0; } out.at(-1)!.push(e); n += k; }
  return out;
}
function part(c: any): any {
  if (c.components) return { ...c, components: c.components.slice(0, 5).map(part) };
  if (c.type === 2) return { ...c, label: cut(c.label, 80) };
  if (c.type === 3) return { ...c, ...(c.placeholder ? { placeholder: cut(c.placeholder, 150) } : {}), options: c.options.slice(0, 25).map((o: any) => ({ ...o, label: cut(o.label, 100), ...(o.description ? { description: cut(o.description, 100) } : {}) })) };
  if (c.type === 4) return { ...c, label: cut(c.label, 45), ...(c.placeholder ? { placeholder: cut(c.placeholder, 100) } : {}) };
  return c;
}
/** A message as Discord will take it. Too much text moves into a card under it, and a link too long for a button goes in the text. Nothing is lost unless even that is full. */
export function fit<T>(body: T): T {
  if (!body || typeof body !== 'object') return body;
  const b: any = { ...body };
  if (Array.isArray(b.choices)) return { ...b, choices: b.choices.slice(0, 25).map((c: any) => ({ ...c, name: cut(c.name, 100) })) };
  if (Array.isArray(b.components)) {
    const long: string[] = [];
    b.components = b.components.slice(0, 5).map((r: any) => (r.components ? { ...r, components: r.components.filter((c: any) => { if (!(c.url?.length > MAX_LINK)) return true; long.push(`<${c.url}>`); return false; }) } : r)).filter((r: any) => !r.components || r.components.length).map(part);
    const more = long.filter((u) => !String(b.content ?? '').includes(u));
    if (more.length) b.content = [b.content, ...more].filter(Boolean).join('\n\n');
  }
  if (b.title && b.custom_id) return { ...b, title: cut(b.title, 45) }; // a form
  if (Array.isArray(b.embeds)) {
    b.embeds = pages(b.embeds.map((e: any) => ({ ...e, ...(e.title ? { title: cut(e.title, 256) } : {}), ...(e.description ? { description: cut(e.description, 4096) } : {}), ...(e.footer ? { footer: { ...e.footer, text: cut(e.footer.text, 2048) } } : {}),
      ...(e.fields ? { fields: e.fields.slice(0, 25).map((f: any) => ({ ...f, name: cut(f.name, 256), value: cut(f.value, 1024) })) } : {}) })))[0];
  }
  if (String(b.content ?? '').length > 2000) {
    const [first, ...rest] = pieces(b.content, 2000), over = pieces(rest.join('\n'), 4000).map((description) => ({ description }));
    b.content = first; b.embeds = pages([...over, ...(b.embeds ?? [])])[0];
  }
  return b;
}
const GUARDED = Symbol('guarded');
/** The same tools, with every message kept inside Discord's limits on its way out. */
export function guard(d: Deps): Deps {
  if ((d as any)[GUARDED]) return d;
  const x = d.discord;
  return {
    ...d, [GUARDED]: true, editOriginal: (t, b) => d.editOriginal(t, fit(b)),
    ...(x ? { discord: { ...x, followup: (t, b) => x.followup(t, fit(b)), post: (c, b) => x.post(c, fit(b)), open: (c, t, b) => x.open(c, cut(t, 100), fit(b)), edit: (c, m, b) => x.edit(c, m, fit(b)), send: (c, b) => x.send(c, fit(b)), dm: (u, b) => x.dm(u, fit(b)), rename: (c, n) => x.rename(c, cut(n, 100)) } } : {}),
  } as Deps;
}
/** For one command: `note` puts a line in #logs from anywhere in it.
 *  The Google Sheets are read politely: a command carries on without them and says what it couldn't check. #logs hears it once per command. */
export function forOne(i: Interaction, d: Deps): Deps {
  let told = false;
  const seen = <T>(x: T | null): T | null => { if (x === null && !told) { told = true; d.defer(trouble(d, i, "a Google Sheet couldn't be read, so part of the answer may be missing.")); } return x; };
  return { ...d, note: (why) => trouble(d, i, why), ...(d.starts ? { starts: async (ms) => seen(await d.starts!(ms)) } : {}), ...(d.roster ? { roster: async () => seen(await d.roster!()) } : {}), ...(d.entries ? { entries: async () => seen(await d.entries!()) } : {}) };
}
export const fitReply = (r: any) => (r?.data ? { ...r, data: fit(r.data) } : r);
