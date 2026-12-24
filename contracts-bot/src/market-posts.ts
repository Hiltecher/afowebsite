// What Paddock Market says in Discord: one post per league when it opens, one when a round is paid out. None of them ever pings anyone.
import { clamp, type Market } from '../../src/lib/market/markets';
import type { League } from '../../src/lib/market/data';
import type { MarketSettings, RoundDoc } from './market';
import type { BetRow } from './market-book';

const RED = 0xff0000, MINT = 0x00ffb7, GOLD = 0xffd500;
const quiet = { parse: [] as string[] };
export const num = (n: number) => n.toLocaleString('en-GB');
export const pct = (q: number) => `${Math.round(q * 100)}%`;
export const times = (odds: number) => `x${(odds / 100).toFixed(odds < 1000 ? 2 : 1)}`;
/** People choose their own names, so nothing in them may format or ping. */
export const plain = (s: string) => s.replace(/([\\*_~`|>#[\]()<@:])/g, '\\$1');
/** An amount of coins. Written as a mark that `withCoins` turns into the server's own coin, or into plain words. Names can't fake one: plain() breaks their brackets. */
export const cash = (n: number) => `[[${num(n)}]]`;
/** Puts the coin in everything a message shows as text. `emoji`: how Discord writes it (<:name:id>), or null if the server has none by that name. */
export const withCoins = <T>(body: T, emoji: string | null): T => JSON.parse(JSON.stringify(body).replace(/\[\[([\d,]+)\]\]/g, (_, n) => (emoji ? `${emoji} ${n}` : `${n} ${n === '1' ? 'coin' : 'coins'}`)));
let site = 'https://afoleague.uk';
export const setLinks = (url?: string) => { if (url) site = url; };
export const siteUrl = () => `${site}/market/`;
export const leagueName = (l: string) => (l === 'L1' ? 'League 1' : 'League 2');
export const colour = (l: string) => (l === 'L1' ? RED : MINT);
const time = (ms: number, f = 'F') => `<t:${Math.floor(ms / 1000)}:${f}>`;
const btn = (custom_id: string, label: string, style: number) => ({ type: 2, style, label, custom_id });
export const linkButton = (label: string) => ({ type: 2, style: 5, label, url: siteUrl() });

export function openPost(round: number, league: League, doc: RoundDoc, lock: number, s: MarketSettings, trial = false) {
  const win = doc.markets.find((m) => m.kind === 'win') as Market;
  return {
    allowed_mentions: quiet,
    embeds: [{
      title: `${trial ? 'TEST: ' : ''}Round ${round} market is open: ${doc.track}, ${leagueName(league)}`, color: colour(league),
      description: `${trial ? `A test for administrators. Nothing in it counts. You get ${cash(s.roundCoins)}, bets lock at ${time(lock, 't')}, and a made-up race runs a minute later.` : `Everyone gets ${cash(s.roundCoins)} for the round. Bets lock when qualifying starts, ${time(lock)}.`}\n\n**${win.title}**\n${win.options.slice(0, 5).map((o) => `${plain(o.short)}: **${pct(clamp(o.q, s))}**, pays ${times(Math.round(100 / clamp(o.q, s)))}`).join('\n')}`,
      footer: { text: "Play coins only. They can't be bought, sold or swapped for anything." },
    }],
    components: [{ type: 1, components: [btn(`pm:new:${league}`, 'Bet', 4), btn('pm:mine', 'My bets', 2), linkButton('All markets on the website')] }],
  };
}
export function paidPost(round: number, docs: RoundDoc[], bets: BetRow[], table: { user: string; name: string; coins: number }[], wasTop: string | undefined, s: MarketSettings, trial = false) {
  const name = (u: string) => plain(table.find((t) => t.user === u)?.name ?? 'Someone'), labels = (b: BetRow) => JSON.parse(b.labels) as string[], what = (b: BetRow) => (labels(b).length > 1 ? `${labels(b).length}-pick parlay` : labels(b)[0]);
  const best = <T>(l: T[], f: (x: T) => number) => (l.length ? l.reduce((a, b) => (f(b) > f(a) ? b : a)) : undefined);
  const winners = docs.flatMap((d) => Object.entries(d.facts?.races ?? {}).flatMap(([id, f]) => {
    if ('off' in f) return [];
    const key = Object.keys(f.place).find((k) => f.place[k] === 1), o = d.markets.find((m) => m.id === `${id}:win`)?.options.find((x) => x.id.endsWith(`:${key}`)), nth = d.races > 1 ? ` race ${Number(id.slice(3)) + 1}` : '';
    return o ? [`${plain(o.short)} won ${leagueName(id.slice(0, 2))}${nth} at ${pct(clamp(o.q, s))}.`] : [];
  }));
  const won = bets.filter((b) => b.status === 'won'), big = best(won, (b) => b.paid - b.stake), bold = best(won.filter((b) => b !== big), (b) => -b.q);
  const net = new Map<string, number>(); for (const b of bets) if (b.status !== 'open') net.set(b.user, (net.get(b.user) ?? 0) + b.paid - b.stake);
  const low = best([...net], ([, n]) => -n), top = table[0];
  const lines = [
    ...(trial ? ['These results are made up, and nothing here counts.', ''] : []), winners.join('\n'), '',
    ...(big ? [`**Biggest win:** ${name(big.user)}, ${plain(what(big))}, ${cash(big.paid)}`] : [bets.length ? 'Nobody won a bet this round.' : 'Nobody placed a bet this round.']),
    ...(bold ? [`**Boldest call:** ${name(bold.user)}, ${plain(what(bold))} at ${pct(bold.q)}, ${cash(bold.paid)}`] : []),
    ...(low && low[1] < 0 ? [`**Worst day:** ${name(low[0])}, ${cash(-low[1])} down`] : []),
    ...(top ? ['', `**${top.user === wasTop ? 'Still number one' : 'New number one'}:** ${plain(top.name)}, with ${cash(top.coins)}.`] : []),
  ];
  return { allowed_mentions: quiet, embeds: [{ title: `${trial ? 'TEST: ' : ''}Round ${round} is paid out`, color: GOLD, description: lines.join('\n').trim().slice(0, 4000) }], components: [{ type: 1, components: [btn('pm:mine', 'My bets', 2), linkButton('The coin table')] }] };
}
export const fixedPost = (round: number, league: League, n: number, sameResults: boolean) => ({ allowed_mentions: quiet, content: sameResults ? `The ${leagueName(league)} season title is decided, so ${n} ${n === 1 ? 'bet' : 'bets'} on it ${n === 1 ? 'is' : 'are'} settled.` : `The ${leagueName(league)} results for Round ${round} were corrected, so ${n} ${n === 1 ? 'bet was' : 'bets were'} worked out again.` });
