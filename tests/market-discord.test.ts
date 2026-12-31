// Paddock Market in Discord, driven through the bot the way Discord drives it.
import { beforeEach, describe, expect, it } from 'vitest';
import { World } from './helpers/market';
import { call, type Engine } from '../contracts-bot/src/market';
import { handle, type Deps } from '../contracts-bot/src/bot';
import { forgetEmoji, marketCommands } from '../contracts-bot/src/market-discord';
import { marketTick } from '../contracts-bot/src/market-tick';
import shipped from '../src/data/market.json';

let w: World, e: Engine, d: Deps, sent: { channel: string; body: any }[], broken: string | null;
beforeEach(async () => {
  w = new World(); e = w.engine(); sent = []; broken = null; forgetEmoji(); w.at('2026-11-09T18:01:00Z');
  d = { market: (x) => call(e, x).then((r) => JSON.parse(JSON.stringify(r))), discord: { post: async (channel: string, body: any) => { if (channel === broken) throw new Error('No text channel'); sent.push({ channel, body }); } } as any, config: { managerRoleIds: [], boardRoleIds: [], siteUrl: '' }, kv: {} as any, github: {} as any, editOriginal: async () => {}, defer: () => {}, now: () => new Date(w.time) };
  await marketTick(d);
});
const who = (id: string, roles = ['r-member']) => ({ user: { id, username: id }, roles, permissions: '0' });
const cmd = (name: string, id = 'u', o: Record<string, any> = {}, roles?: string[]) => handle({ type: 2, token: 't', member: who(id, roles), data: { name, options: Object.entries(o).map(([k, v]) => ({ name: k, type: 3, value: v })) } } as any, d) as Promise<any>;
const press = (custom_id: string, value?: string, id = 'u', flags = 64) => handle({ type: 3, token: 't', member: who(id), message: { id: 'm', flags }, data: { custom_id, values: value ? [value] : undefined } } as any, d) as Promise<any>;
const buttons = (r: any) => r.data.components.flatMap((c: any) => c.components) as any[];
const named = (r: any, label: string) => buttons(r).find((b) => b.label === label), menu = (r: any, start: string) => buttons(r).find((b) => b.custom_id?.startsWith(start));

describe('/market', () => {
  it('posts once per league, pings nobody, and its Bet button opens a private slip', async () => {
    expect(sent.map((s) => s.channel)).toEqual(['paddock-market', 'paddock-market']); expect(sent.every((s) => JSON.stringify(s.body.allowed_mentions) === '{"parse":[]}' && !/@everyone|@here|<@&/.test(JSON.stringify(s.body)))).toBe(true);
    const r = await press(sent[0].body.components[0].components[0].custom_id, undefined, 'u', 0); expect(r).toMatchObject({ type: 4, data: { flags: 64 } });
  });
  it('goes from question to parlay to placed bet, and a double click places it once', async () => {
    let r = await cmd('market'); expect(r.data.flags).toBe(64); r = await press(menu(r, 'pm:kind').custom_id, 'win0'); expect(menu(r, 'pm:pick').options.length).toBe(23);
    r = await press(menu(r, 'pm:pick').custom_id, menu(r, 'pm:pick').options[0].value); expect(r.type).toBe(7); expect(r.data.embeds[0].title).toBe('Your bet'); expect(named(r, 'Confirm')).toBeTruthy();
    r = await press(named(r, 'Add a pick').custom_id); r = await press(named(r, 'League 2').custom_id); r = await press(menu(r, 'pm:kind').custom_id, 'h2h0'); r = await press(menu(r, 'pm:pick').custom_id, menu(r, 'pm:pick').options[0].value); expect(r.data.embeds[0].title).toBe('2-pick parlay');
    r = await press(menu(r, 'pm:stake').custom_id, '50'); const go = named(r, 'Confirm').custom_id; expect(go.length).toBeLessThanOrEqual(100);
    const [a, b] = await Promise.all([press(go), press(go)]); expect([a, b].map((x) => x.data.embeds[0].title)).toEqual(['Bet placed', 'Bet placed']); expect(e.book.bets('s5').length).toBe(1); expect(e.coins({ id: 'u', name: 'u' })).toBe(200);
    const mine = await cmd('bets'); expect(mine.data.embeds[0].description).toContain('You have **200 coins**'); expect(mine.data.embeds[0].description).toContain('**Open bets**');
  });
  it('keeps every button and menu inside Discord\'s limits, for every question and a full parlay', async () => {
    for (const l of ['L1', 'L2']) { const first = await cmd('market', 'u', { league: l }); for (const k of menu(first, 'pm:kind').options) { const r = await press(menu(first, 'pm:kind').custom_id, k.value), m = menu(r, 'pm:pick'); expect(m.options.length).toBeLessThanOrEqual(25); expect(new Set(m.options.map((o: any) => o.value)).size).toBe(m.options.length); for (const o of m.options) { expect(o.label.length).toBeLessThanOrEqual(100); expect(o.value.length).toBeLessThanOrEqual(100); } } }
    let r = await press('pm:slip:1zz.1zy.1zx.1zw.1zv'); expect(r.data.embeds[0].description).toContain('no longer on offer'); r = await press(`pm:go:${'a'.repeat(12)}:500:10000:1zz.1zy.1zx.1zw.1zv`); expect(r.data.embeds[0].title).toBe("That bet didn't go through"); expect(`pm:go:${'a'.repeat(12)}:500:10000:1zz.1zy.1zx.1zw.1zv`.length).toBeLessThan(100);
  });
  it('says the parlay rule with two picks or more, and only then', async () => { const [l1, l2] = e.board().leagues, a = l1.markets[0].options[0], b = l2.markets[0].options[0], RULE = 'Every pick has to come in. One miss and the bet loses.'; expect((await press('pm:pick:L1:', a.n)).data.embeds[0].description).not.toContain(RULE); const two = (await press('pm:pick:L1:' + a.n, b.n)).data.embeds[0]; expect(two.title).toBe('2-pick parlay'); expect(two.description).toContain(`\n\n${RULE}\n\n`); });
  it('marks every pick and says what the round came to, as the website does', async () => {
    const m = e.board().leagues[0].markets, [a, b] = m[0].options, h = e.board().leagues[1].markets[0].options[0], bet = async (legs: string[], key: string) => { const q = (await d.market!({ op: 'quote', person: { id: 'u', name: 'u', roles: ['r-member'] }, legs })) as any; expect((await d.market!({ op: 'bet', person: { id: 'u', name: 'u', roles: ['r-member'] }, legs, stake: 50, odds: q.odds, key }) as any).ok).toBe(true); return q.odds; };
    const pays = await bet([a.id], 'dis-key-1'); await bet([b.id, h.id], 'dis-key-2'); const key = (o: any) => o.id.split(':')[2].replace(/-/g, ' '), all = (l: number, first: any) => [key(first), ...e.board().leagues[l].markets[0].options.map(key).filter((k) => k !== key(first))], order = (l: number, first: any) => Object.fromEntries(all(l, first).map((k, i) => [k, i + 1]));
    expect((await cmd('bets')).data.embeds[0].description).not.toMatch(/overall/);
    w.book.rounds[2] = { L1: [order(0, a), order(0, a)], L2: [order(1, h), order(1, h)] }; w.at('2026-11-14T20:00:00Z'); await e.tick(); w.at('2026-11-16T00:30:00Z'); await e.tick(); for (let i = 0; i < 3; i++) { w.time += 3600_000; await e.tick(); }
    const text = (await cmd('bets')).data.embeds[0].description, back = Math.round(pays / 2); expect(text).toContain(`**Round 2: You ${back > 100 ? 'won' : 'lost'} ${Math.abs(back - 100)} coin`); expect(text).toContain('1 of 2 bets came in.'); expect(text).toContain(`❌ ${b.label}\n✅ ${h.label}\n1 of 2 picks missed, so the whole bet lost.`); expect(text).toContain(`✅ ${a.label}`);
  });
  it('checks a tampered button like any other bet', async () => { const o = e.board().leagues[0].markets[0].options[0]; const bad = await press(`pm:go:aaaaaaaaaaaa:100:99999:${o.n}`); expect(bad.data.embeds[0].description).toContain('The price has just moved'); expect((await press(`pm:go:bbbbbbbbbbbb:9999:${o.odds}:${o.n}`)).data.embeds[0].title).toBe("That bet didn't go through"); expect(e.book.bets('s5')).toEqual([]); });
  it('shows picks that cannot go together, and lets you undo the last', async () => { const [a, b] = e.board().leagues[0].markets[0].options; const r = await press('pm:pick:L1:' + a.n, b.n); expect(r.data.embeds[0].description).toBe("Those picks can't all come in."); expect(named(r, 'Undo the last pick').custom_id).toBe(`pm:slip:${a.n}`); });
  it('needs the Member role; /marketadmin needs an administrator', async () => { expect((await cmd('bets', 'x', {}, [])).data.content).toMatch(/Member role/); expect((await press('pm:pick:L1:', e.board().leagues[0].markets[0].options[0].n)).data.embeds[0].title).toBe('Your bet'); expect((await cmd('marketadmin', 'x', { action: 'status' })).data.content).toBe('Only administrators can do this.'); expect((await cmd('marketadmin', 'x', { action: 'status' }, ['r-admin'])).data.content).toContain('The books add up.'); });
  it('tells #admins once if its channel is missing, and posts when it is there', async () => { w = new World(); e = w.engine(); w.at('2026-11-09T18:01:00Z'); broken = 'paddock-market'; sent.length = 0; for (let i = 0; i < 8; i++) { await marketTick(d); w.time += 300_000; } expect(sent.length).toBe(1); expect(sent[0].channel).toBe('admins'); broken = null; await marketTick(d); expect(sent.length).toBe(3); });
});
describe('the coin', () => {
  const list = [{ id: '1', name: 'other' }, { id: '123', name: 'AFOcoin' }];
  it('shows the server\'s coin, found by name and looked up once', async () => { let n = 0; (d.discord as any).emojis = async () => { n++; return list; }; forgetEmoji(); for (let i = 0; i < 3; i++) expect((await cmd('bets')).data.embeds[0].description).toContain('You have **<:AFOcoin:123> 250**'); expect(n).toBe(1); w.lineups.rounds = {}; });
  it('uses it in public posts, and a name can never fake one', async () => { (d.discord as any).emojis = async () => list; forgetEmoji(); w = new World(); e = w.engine(); w.at('2026-11-09T18:01:00Z'); sent.length = 0; await marketTick(d); expect(sent[0].body.embeds[0].description).toContain('Everyone gets <:AFOcoin:123> 250 for the round'); const { plain, withCoins } = await import('../contracts-bot/src/market-posts'); expect(withCoins(plain('[[999]] @everyone <@1>'), 'X')).not.toMatch(/X 999|<@1>/); });
  it('falls back to words when it is missing, switched off by Discord, or can\'t be read', async () => { for (const f of [async () => [], async () => [{ ...list[1], available: false }], async () => { throw new Error('403'); }]) { (d.discord as any).emojis = f; forgetEmoji(); expect((await cmd('bets')).data.embeds[0].description).toContain('**250 coins**'); } });
});
describe('the switch', () => {
  it('is one of three things', () => expect(['off', 'hidden', 'open']).toContain(shipped.mode));
  it('registers nothing when off, administrators only when hidden', () => { expect(marketCommands('off')).toEqual([]); expect(marketCommands('hidden').every((c: any) => c.default_member_permissions === '0')).toBe(true); expect(marketCommands('open').length).toBe(3); });
  it('off: the commands and buttons mean nothing to the bot', async () => { d.market = undefined; d.kv = { get: async () => null } as any; expect((await cmd('marketadmin', 'x', {}, [])).data.content).not.toMatch(/market/i); expect(JSON.stringify(await handle({ type: 3, token: 't', member: who('u'), data: { custom_id: 'pm:new:L1' } } as any, { ...d, kv: { get: async () => null } as any }))).not.toMatch(/market/i); });
});
