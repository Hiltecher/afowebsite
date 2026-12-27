// Paddock Market in Discord: /market, /bets and, for administrators, /marketadmin. Everything a person does here only they can see.
// A slip being put together lives in the message's own buttons (picks by number, stake, price), so nothing is stored until the bet is placed.
// Every value that comes back is checked again by the market itself, against the account Discord says pressed the button.
import { opts, reply, type Deps, type Interaction } from './bot';
import { displayName, settings, type Mode } from './market';
import { cash, colour, leagueName, linkButton, num, plain, siteUrl, times, withCoins } from './market-posts';
import { overall, PARLAY_RULE, parlayWhy } from '../../src/lib/market/words';
import list from '../market-commands.json';

export const MARKET_COMMANDS = ['market', 'bets', 'marketadmin'];
/** What /setup registers: nothing while the market is off, and for administrators only while it is hidden. */
export const marketCommands = (mode: Mode = settings.mode): object[] => (mode === 'off' ? [] : mode === 'hidden' ? list.map((c) => ({ ...c, default_member_permissions: '0' })) : list);

/** The server's coin emoji, found by name (market.json, "emoji"). Looked up once an hour, or ten minutes after a miss, so adding it later just works. */
let found: { until: number; text: string | null } | null = null;
export async function coinEmoji(d: Deps): Promise<string | null> {
  const now = d.now().getTime();
  if (found && now < found.until) return found.text;
  const got = await d.discord?.emojis?.().catch(() => null) ?? null, list = Array.isArray(got) ? got : null, e = list?.find((x) => x.name?.toLowerCase() === settings.emoji.toLowerCase() && x.available !== false && /^\d+$/.test(x.id));
  found = { until: now + (e ? 60 : 10) * 60_000, text: e ? `<${e.animated ? 'a' : ''}:${e.name}:${e.id}>` : null };
  return found.text;
}
export const forgetEmoji = () => { found = null; };

const HOURS = (ms: number) => `<t:${Math.floor(ms / 1000)}:R>`;
type Option = { id: string; n: string; label: string; short: string; q: number; odds: number };
type Board = { ok: true; trial?: boolean; round: number | null; track: string; next: { round: number; track: string; opens: number } | null; leagues: { league: 'L1' | 'L2'; state: string; lock: number; markets: { id: string; kind: string; title: string; options: Option[] }[] }[] };
type Bet = { round: number; labels: string[]; outs: (string | null)[] | null; stake: number; odds: number; status: string; paid: number; note: string | null };

const row = (...components: object[]) => ({ type: 1, components });
const btn = (custom_id: string, label: string, style = 2) => ({ type: 2, style, label, custom_id });
const select = (custom_id: string, placeholder: string, options: { label: string; value: string; description?: string; default?: boolean }[]) => row({ type: 3, custom_id, placeholder, options: options.slice(0, 25) });
/** A new private message for a command or a public post's button; otherwise the private message being used changes. */
const show = (fresh: boolean, data: object) => ({ type: fresh ? 4 : 7, data: { content: '', embeds: [], components: [], ...data, ...(fresh ? { flags: 64 } : {}), allowed_mentions: { parse: [] } } });
const person = (i: Interaction) => ({ id: i.member!.user.id, name: displayName(i.member!), roles: i.member!.roles, permissions: i.member!.permissions });
const once = () => { const b = crypto.getRandomValues(new Uint8Array(6)); return [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); };

/** The kinds of question a league has, as one menu each. */
function groups(b: Board, league: string) {
  const out = new Map<string, { title: string; options: Option[] }>();
  for (const m of b.leagues.find((l) => l.league === league)?.markets ?? []) {
    const race = m.id.split(':')[0].slice(3), many = b.leagues.some((l) => l.markets.some((x) => x.id.includes('.1:')));
    const k = m.kind === 'title' ? m.id.split(':')[1] : `${m.kind}${race}`, title = m.kind === 'h2h' ? `Who finishes ahead${many ? `, race ${+race + 1}` : ''}` : m.kind === 'yn' ? `Yes or no${many ? `, race ${+race + 1}` : ''}` : m.title;
    const g = out.get(k) ?? { title, options: [] }; out.set(k, g);
    for (const o of m.options) if (!g.options.some((x) => x.n === o.n)) g.options.push(o);
  }
  return out;
}

async function start(i: Interaction, d: Deps, fresh: boolean, league: string | null, legs = '', note = '') {
  const b = (await d.market!({ op: 'board', person: person(i) })) as Board | { ok: false; error: string };
  if (!b.ok) return fresh ? reply(b.error) : show(false, { content: b.error });
  const open = b.leagues.filter((l) => l.state === 'open');
  if (!open.length) return show(fresh, { content: `${b.leagues.length ? `Betting on Round ${b.round} has closed.` : 'No market is open yet.'}${b.next && b.next.round !== b.round ? b.next.opens > d.now().getTime() ? ` Round ${b.next.round}, ${b.next.track}, opens ${HOURS(b.next.opens)}.` : ` Round ${b.next.round}, ${b.next.track}, opens once enough lineups are in.` : ''}`, components: [row(btn('pm:mine', 'My bets'), linkButton('Open the website'))] });
  const at = open.find((l) => l.league === league) ?? open[0], other = open.find((l) => l !== at), g = groups(b, at.league), n = legs ? legs.split('.').length : 0;
  return show(fresh, {
    embeds: [{ title: n ? `Add to your ${n}-pick slip` : `Round ${b.round}, ${b.track}: ${leagueName(at.league)}`, color: colour(at.league), description: `${b.trial ? 'This is a test. Nothing in it counts.\n\n' : ''}${note ? `${note}\n\n` : ''}What do you want to bet on? Locks ${HOURS(at.lock)}.` }],
    components: [select(`pm:kind:${at.league}:${legs}`, 'Pick a question', [...g].map(([k, x]) => ({ label: x.title, value: k }))), row(...(other ? [btn(`pm:lg:${other.league}:${legs}`, leagueName(other.league))] : []), ...(n ? [btn(`pm:slip:${legs}`, 'Back to my slip')] : [btn('pm:mine', 'My bets')]), linkButton('Open the website'))],
  });
}
async function choices(i: Interaction, d: Deps, league: string, kind: string, legs: string) {
  const b = (await d.market!({ op: 'board', person: person(i) })) as Board | { ok: false; error: string };
  if (!b.ok) return show(false, { content: b.error });
  const g = groups(b, league).get(kind);
  if (!g) return start(i, d, false, league, legs);
  return show(false, {
    embeds: [{ title: g.title, color: colour(league), description: 'The chance, and what a bet pays.' }],
    components: [select(`pm:pick:${league}:${legs}`, 'Choose', g.options.map((o) => ({ label: (kind.startsWith('win') || kind.startsWith('pod') || kind === 'drv' || kind === 'team' ? o.short : o.label).slice(0, 100), value: o.n, description: `${o.q < 10 ? o.q.toFixed(1) : Math.round(o.q)}%, pays ${times(o.odds)}` }))), row(btn(`pm:lg:${league}:${legs}`, 'Back'))],
  });
}
const STAKES = [10, 25, 50, 100, 150, 250, 500];
async function slip(i: Interaction, d: Deps, numbers: string, want?: number, note = '') {
  const p = person(i), got = await d.market!({ op: 'numbers', person: p, numbers: numbers.split('.') });
  if (!got.ok) return show(false, { content: got.error });
  if (got.legs.includes(null)) return start(i, d, false, null, '', 'One of those picks is no longer on offer.');
  const legs = got.legs as string[], q = await d.market!({ op: 'quote', person: p, legs }), rest = numbers.split('.').slice(0, -1).join('.');
  if (!q.ok) return show(false, { embeds: [{ title: "That doesn't work", color: 0xffffff, description: q.error }], components: [row(...(rest ? [btn(`pm:slip:${rest}`, 'Undo the last pick')] : []), btn(`pm:lg:${legs[0].slice(0, 2)}:${rest}`, 'Pick something else'))] });
  const most = Math.min(q.coins, settings.maxStake), stake = Math.max(0, Math.min(want ?? 100, most)), can = stake >= settings.minStake, amounts = [...new Set([...STAKES.filter((x) => x <= most), ...(most >= settings.minStake ? [most, stake] : [])])].sort((a, b) => a - b);
  return show(false, {
    embeds: [{
      title: q.labels.length > 1 ? `${q.labels.length}-pick parlay` : 'Your bet', color: colour(legs[0].slice(0, 2)),
      description: `${note ? `**${note}**\n\n` : ''}${(q.labels as string[]).map((l) => `• ${plain(l)}`).join('\n')}\n${q.labels.length > 1 ? `\n${PARLAY_RULE}\n` : ''}\n${q.q < 10 ? q.q.toFixed(1) : Math.round(q.q)}% chance, pays ${times(q.odds)}\n\n${can ? `**${cash(stake)}** pays **${cash(Math.round((stake * q.odds) / 100))}** if it comes in. You have ${cash(q.coins)}.` : `You have ${cash(q.coins)}, and the smallest bet is ${cash(settings.minStake)}.`}`,
    }],
    components: [
      ...(can ? [select(`pm:stake:${numbers}`, 'Stake', amounts.map((x) => ({ label: x === most && x === q.coins ? `All ${num(x)} coins` : `${num(x)} coins`, value: String(x), default: x === stake })))] : []),
      row(...(can ? [btn(`pm:go:${once()}:${stake}:${q.odds}:${numbers}`, 'Confirm', 4)] : []), ...(q.labels.length < settings.maxPicks ? [btn(`pm:lg:${legs[0].slice(0, 2)}:${numbers}`, 'Add a pick')] : []), btn('pm:drop', 'Cancel')),
    ],
  });
}
const MARK: Record<string, string> = { won: '✅', lost: '❌', void: '➖' };
async function mine(i: Interaction, d: Deps, fresh: boolean) {
  const m = await d.market!({ op: 'me', person: person(i) });
  if (!m.ok) return fresh ? reply(m.error) : show(false, { content: m.error });
  const why = (b: Bet) => { const x = parlayWhy(b); return x ? `\n${x}` : ''; };
  const line = (b: Bet) => `${b.status === 'open' ? `**${cash(b.stake)}** pays **${cash(Math.round((b.stake * b.odds) / 100))}**` : b.status === 'won' ? `Won **${cash(b.paid)}** from ${cash(b.stake)}` : b.status === 'void' ? `${cash(b.stake)} given back${b.note ? `. ${b.note}` : ''}` : `Lost ${cash(b.stake)}`}\n${b.labels.map((l, k) => `${MARK[b.outs?.[k] ?? ''] ?? '•'} ${plain(l)}`).join('\n')}${why(b)}`, sum = m.over ? overall(m.over, cash) : null;
  const open = (m.bets as Bet[]).filter((b) => b.status === 'open'), done = (m.bets as Bet[]).filter((b) => b.status !== 'open'), cut = (l: Bet[], n: number) => l.slice(0, n).map(line).join('\n\n') + (l.length > n ? `\n\nAnd ${l.length - n} more on the website.` : '');
  return show(fresh, { embeds: [{ title: 'Your bets', color: 0xff0000, description: `You have **${cash(m.coins)}**. ${m.place ? `Number ${m.place} of ${m.players}.` : ''}\n\n${sum ? `**Round ${m.over.round}: ${sum.head}.** ${sum.says}\n\n` : ''}${open.length ? `**Open bets**\n${cut(open, 8)}` : 'No open bets.'}${done.length ? `\n\n**Finished**\n${cut(done, 5)}` : ''}`.slice(0, 4000) }], components: [row(btn('pm:new:', 'Bet', 4), linkButton('The coin table'))] });
}

export const marketCommand = async (i: Interaction, d: Deps) => withCoins(await command(i, d), await coinEmoji(d));
export const marketButton = async (i: Interaction, d: Deps) => withCoins(await button(i, d), await coinEmoji(d));

async function command(i: Interaction, d: Deps) {
  const name = i.data!.name, o = opts(i);
  if (name === 'market') return start(i, d, true, (o.league as string) ?? null);
  if (name === 'bets') return mine(i, d, true);
  const ask = () => d.market!({ op: 'admin', person: person(i), action: o.action, round: Number(o.round), league: o.league ?? 'both', champion: o.champion });
  if (o.action === 'trial') { // the workbook has to be read first, which can take longer than Discord waits
    d.defer(ask().then((r) => (r.ok ? `The test round is open until ${HOURS(r.lock)}. Bet with \`/market\` or at ${siteUrl()}. The made-up race runs a minute after that, and nothing counts.` : r.error), () => 'Something went wrong on our side. Please try again.').then((content) => d.editOriginal(i.token, { content, allowed_mentions: { parse: [] } })));
    return { type: 5, data: { flags: 64 } };
  }
  const r = await ask();
  if (!r.ok) return reply(r.error);
  if (o.action === 'trialrun') return reply('Betting on the test is closed. The made-up race runs in a minute.');
  if (o.action === 'trialend') return reply('The test round is put away.');
  if (o.action === 'cancel') return reply(!o.round ? 'Say which round to call off.' : r.done.length ? `Round ${o.round} is called off for ${r.done.map(leagueName).join(' and ')}. Everyone's coins on it are back.` : `There is no market to call off for Round ${o.round}.`);
  if (o.action === 'champion') return reply(`${plain(r.name)} takes the title. Bets on it are settled.`);
  if (o.action === 'signout') return reply('Everyone is signed out of the market on the website.');
  return reply([
    `**Paddock Market** is ${r.mode === 'open' ? 'open to members' : 'hidden: administrators only, with coins that never count'}.${r.trial ? ' **A test round is on.**' : ''} ${r.players} ${r.players === 1 ? 'player' : 'players'}.`,
    ...r.rounds.map((x: any) => `• Round ${x.round}, ${leagueName(x.league)}: ${x.state === 'cancelled' ? 'called off' : x.state === 'settled' ? 'paid out' : x.state}, ${x.bets} bets, ${x.state === 'open' ? 'locks' : 'locked'} ${HOURS(x.lock)}`),
    ...(r.opens ? [`Next opening: ${HOURS(r.opens)}`] : []), `Workbook last read: ${r.sheet ? HOURS(r.sheet) : 'not yet'}`,
    r.audit.length ? `⚠️ The books don't add up:\n${r.audit.slice(0, 10).join('\n')}` : 'The books add up.',
  ].join('\n').slice(0, 1990));
}

async function button(i: Interaction, d: Deps) {
  const [, action, a = '', b = '', c = '', e = ''] = String(i.data?.custom_id ?? '').split(':'), value = String((i.data as { values?: string[] }).values?.[0] ?? '');
  // The buttons on public posts open a private message; so does "Bet" anywhere, once.
  const isPublic = !((((i.message as { flags?: number }) ?? {}).flags ?? 0) & 64);
  if (action === 'new') return start(i, d, isPublic, a || null);
  if (action === 'mine') return mine(i, d, isPublic);
  if (action === 'lg') return start(i, d, false, a, b);
  if (action === 'kind') return choices(i, d, a, value, b);
  if (action === 'pick') return slip(i, d, [...new Set([...b.split('.').filter(Boolean), value])].join('.'));
  if (action === 'slip') return slip(i, d, a);
  if (action === 'stake') return slip(i, d, a, Number(value));
  if (action === 'drop') return show(false, { content: 'No bet was placed.', components: [row(btn('pm:new:', 'Start again', 4), btn('pm:mine', 'My bets'))] });
  if (action === 'go') {
    const p = person(i), got = await d.market!({ op: 'numbers', person: p, numbers: e.split('.') });
    if (!got.ok) return show(false, { content: got.error });
    const r = await d.market!({ op: 'bet', person: p, legs: got.legs, stake: Number(b), odds: Number(c), key: a });
    if (!r.ok) return r.odds ? slip(i, d, e, Number(b), 'The price has just moved.') : show(false, { embeds: [{ title: "That bet didn't go through", color: 0xffffff, description: r.error }], components: [row(btn('pm:new:', 'Start again', 4), btn('pm:mine', 'My bets'))] });
    return show(false, { embeds: [{ title: 'Bet placed', color: 0xff0000, description: `${(r.bet.labels as string[]).map((l) => `• ${plain(l)}`).join('\n')}\n\n**${cash(r.bet.stake)}** pays **${cash(Math.round((r.bet.stake * r.bet.odds) / 100))}** if it comes in. You have ${cash(r.coins)} left.` }], components: [row(btn('pm:new:', 'Another bet', 4), btn('pm:mine', 'My bets'))] });
  }
  return reply('That button is out of date. Use /market.');
}
