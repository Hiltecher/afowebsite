import { describe, it, expect, beforeEach } from 'vitest';
import { handle, type Deps, type Interaction } from '../contracts-bot/src/bot';
import { steamLookup } from '../contracts-bot/src/join';
import { flagOf, parseNation, parseSteam, properName, type DriversDoc } from '../src/lib/driver-rules';
import { entriesFromRows, loadEntries } from '../src/lib/roster';
import seed from '../src/data/drivers.json';

const DISCORD = (days: number) => String((BigInt(Date.parse('2026-12-22T12:00:00Z') - days * 86400000 - 1420070400000)) << 22n);
const OLD = DISCORD(400), NEW = DISCORD(2);
let store: Map<string, string>, doc: DriversDoc, posts: { c: string; b: any }[], edits: any[], work: Promise<unknown>[], given: string[], n409: number, steam: any, called: string[], noNick: string;
const d: Deps = {
  kv: { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v), delete: async (k) => void store.delete(k) },
  github: { read: async () => ({ doc: { season: 5, updated: '', aliases: {}, contracts: [] }, sha: '' }), write: async () => {} },
  drivers: { read: async () => ({ doc: structuredClone(doc), sha: 'x' }), write: async (x) => { if (n409-- > 0) { doc.drivers.push({ discordId: 'z', name: 'Quick One', nation: 'it', since: '' }); throw new Error('409 conflict'); } doc = structuredClone(x); } },
  steam: async (p) => (typeof steam === 'function' ? steam(p) : steam), starts: async () => [],
  editOriginal: async (_t, b) => void edits.push(b), defer: (p) => void work.push(p), now: () => new Date('2026-12-22T12:00:00Z'),
  config: { managerRoleIds: ['mgr'], boardRoleIds: ['board'], adminRoleIds: ['admin'], siteUrl: '' },
  discord: { roles: async () => [{ id: 'mem', name: 'Member' }], members: async () => [], member: async () => null, setRoles: async () => {}, followup: async () => {}, post: async (c, b) => void posts.push({ c, b }), open: async () => ({ channel: '', message: '' }), edit: async () => {}, send: async () => {}, remove: async () => {}, react: async () => {}, rename: async () => {}, addRole: async (u, r) => void given.push(`${u}:${r}`), nick: async (u, n) => { if (noNick) throw new Error(noNick); called.push(`${u}:${n}`); }, channelId: async () => null },
};
const who = (id: string, ...roles: string[]) => ({ user: { id, username: 'u' }, roles });
const press = (custom_id: string, by: any) => handle({ type: 3, token: 't', member: by, data: { custom_id } } as Interaction, d) as any;
const slash = (name: string, by: any, o: any = {}) => handle({ type: 2, token: 't', channel: { id: '1', name: 'signings' }, member: by, data: { name, options: Object.entries(o).map(([k, v]) => ({ name: k, type: 3, value: v })), resolved: { users: { [OLD]: { id: OLD, username: 'nick99' } } } } } as Interaction, d) as any;
const settle = async () => { await Promise.all(work); work = []; return edits.at(-1); };
const submit = async (a: any, by = who(OLD)) => { const f = { name: 'Patrick Manh', steam: '76561199824331647', nation: 'Vietnam', ...a }; await handle({ type: 5, token: 't', member: by, data: { custom_id: 'su', components: Object.entries(f).map(([custom_id, value]) => ({ components: [{ custom_id, value }] })) } } as any, d); return (await settle()).content as string; };
beforeEach(() => { store = new Map(); doc = { drivers: [] }; posts = []; edits = []; work = []; given = []; n409 = 0; steam = null; called = []; noNick = ''; });

describe('verify', () => {
  it('lets an established account straight in, once', async () => {
    const r = await press('vf', who(OLD)); expect(r.data.flags).toBe(64);
    expect((await settle()).content).toMatch(/You're in/); expect(given).toEqual([`${OLD}:mem`]);
    await press('vf', who(OLD, 'mem')); expect((await settle()).content).toMatch(/already verified/); expect(given).toHaveLength(1);
  });
  it('holds a new account for an admin, asks once, and only admins decide', async () => {
    await press('vf', who(NEW)); await settle(); await press('vf', who(NEW)); expect((await settle()).content).toMatch(/very new/);
    expect(given).toEqual([]); expect(posts).toHaveLength(1); expect(posts[0].c).toBe('admins');
    expect((await press(`vfa:${NEW}`, who('x'))).data.content).toMatch(/Only admins/);
    await press(`vfa:${NEW}`, who('a', 'board')); await settle(); expect(given).toEqual([`${NEW}:mem`]);
  });
});
describe('signup', () => {
  it('opens a form, saves, and keeps the Steam ID out of the public file', async () => {
    const f = await press('su', who(OLD)); expect(f.type).toBe(9); expect(f.data.components).toHaveLength(3);
    for (const c of f.data.components) expect(c.components[0].label.length).toBeLessThanOrEqual(45);
    steam = { id: '76561199824331647', name: 'pat' };
    const t = await submit({});
    expect(t).toMatch(/signed up: \*\*Patrick Manh\*\* 🇻🇳/); expect(t).not.toMatch(/#\d/); expect(t).toMatch(/\*\*pat\*\*/);
    expect(JSON.stringify(doc)).not.toContain('7656'); expect(store.get(`steam:${OLD}`)).toBe('76561199824331647');
    expect(posts[0].c).toBe('driver-signup'); expect(JSON.stringify(posts)).not.toContain('7656');
    expect(await submit({ nation: 'uk' })).toMatch(/updated/); expect(posts).toHaveLength(1); expect(doc.drivers).toHaveLength(1);
  });
  it('calls a new driver by the name he signed up with, on the server too', async () => {
    const tag = { user: { id: OLD, username: 'tabon_208' }, roles: [] };
    expect(await submit({ name: 'brian lowry' }, tag)).toMatch(/signed up: \*\*Brian Lowry\*\*[\s\S]*Your name on this server is now \*\*Brian Lowry\*\*/); expect(called).toEqual([`${OLD}:Brian Lowry`]); expect(doc.drivers[0].name).toBe('Brian Lowry');
    await submit({ name: 'Brian Lowry', nation: 'uk' }, { ...tag, nick: 'Brian Lowry #71' } as any); expect(called).toHaveLength(1); // only his nationality changed, and he already goes by it
    await submit({ name: 'Brian Lowry' }, tag); expect(called).toHaveLength(2); // signed up long ago, still under his gamer tag
    await submit({ name: 'Brian Lowry-Smith' }, { ...tag, nick: 'Brian Lowry' } as any); expect(called.at(-1)).toBe(`${OLD}:Brian Lowry-Smith`);
  });
  it('is still signed up if Discord refuses the name, and the administrators hear about it', async () => {
    noNick = "Discord won't let me rename them."; expect(await submit({})).toMatch(/signed up: \*\*Patrick Manh\*\*/); expect(doc.drivers).toHaveLength(1);
    const told = posts.find((p) => p.c === 'logs'); expect(told?.b.content).toMatch(/signed up as Patrick Manh, but still has their old name/); expect(told?.b.content).toMatch(/won't let me rename/);
  });
  it('wants a first and last name', async () => {
    for (const name of ['Tabon_208', 'Tabon', 'Tabon 208', 'xX Speedy_Xx', 'B L', 'Maximiliano Alessandro Montgomery-Smythe']) { expect(await submit({ name })).toMatch(/first and last name/); expect(properName(name)).toBeNull(); }
    expect(doc.drivers).toEqual([]); expect(called).toEqual([]);
    for (const [typed, is] of [['BRIAN LOWRY', 'Brian Lowry'], ['mike van doorn', 'Mike van Doorn'], ['talut çiftçi', 'Talut Çiftçi'], ['Jean-Éric D’Arc', "Jean-Éric D'Arc"], ['eliott roeckel-zimpfer', 'Eliott Roeckel-Zimpfer'], ["martijn van 't land", "Martijn van 't Land"]]) expect(properName(typed)).toBe(is);
    for (const x of seed.drivers) expect(properName(x.name), x.name).toBe(x.name.replace(/[’`´]/g, "'").normalize('NFC')); // everybody already signed up has one
  });
  it('explains what is wrong and keeps the answers', async () => {
    expect(await submit({ steam: '7656119965240790' })).toMatch(/16 digits, but it should have 17/);
    expect((await press('su', who(OLD))).data.components[0].components[0].value).toBe('Patrick Manh');
    expect(await submit({ nation: 'Narnia' })).toMatch(/don't know the nationality/);
    steam = 'none'; expect(await submit({})).toMatch(/doesn't have a profile/); steam = null;
    expect(doc.drivers).toEqual([]);
  });
  it('one Steam account per person, freed when they change it', async () => {
    await submit({}); expect(await submit({}, who('222222222222222222'))).toMatch(/already signed up by someone else/);
    await submit({ steam: '76561198370695279' }); expect(await submit({}, who('222222222222222222'))).toMatch(/signed up/);
  });
  it('two people signing up at the same moment both get in', async () => {
    n409 = 1; expect(await submit({})).toMatch(/signed up/);
    expect(doc.drivers.map((x) => x.name)).toEqual(['Quick One', 'Patrick Manh']);
  });
  it('/driver is admin only and changes just what is given; /sign uses the registered name', async () => {
    await submit({});
    expect((await slash('driver', who('m', 'board'), { driver: OLD, name: 'Pat Manh' })).data.content).toMatch(/Only administrators/);
    await slash('driver', who('a', 'admin'), { driver: OLD, name: 'Pat Manh' }); expect((await settle()).content).toMatch(/Saved: \*\*Pat Manh\*\* 🇻🇳/); expect(called.at(-1)).toBe(`${OLD}:Pat Manh`);
    const r = await slash('sign', who('m', 'mgr'), { driver: OLD, team: 'Clark 7 Motorsport', role: 'main' });
    expect(r.data.embeds[0].description).toContain('signs Pat Manh');
  });
});
describe('reading what people type', () => {
  it('Steam IDs, using real mistakes from the channel', () => {
    expect(parseSteam('https: 76561199012183812')).toEqual({ id: '76561199012183812' });
    expect(parseSteam('https://steamcommunity.com/profiles/76561199012183812/')).toEqual({ id: '76561199012183812' });
    expect(parseSteam('https://steamcommunity.com/id/fg08/')).toEqual({ vanity: 'fg08' });
    expect(parseSteam('1061552534')).toEqual({ id: '76561199021818262' }); // Lennox Mangold's friend code and his ID in the entry list
    expect(parseSteam('once i get to the pc')).toHaveProperty('error');
  });
  it('countries', () => {
    for (const [t, c] of [['Italian', 'it'], ['🇮🇹', 'it'], [':flag_sv:', 'sv'], ['El Salvador', 'sv'], ['uk', 'gb'], ['Scottish', 'gb-sct'], ['🏴󠁧󠁢󠁥󠁮󠁧󠁿', 'gb-eng'], ['Türkiye', 'tr'], ['Czech Republic', 'cz'], ['saudi arabia', 'sa'], ['USA', 'us']]) expect(parseNation(t), t).toBe(c);
    expect(flagOf('gb-sct')).toBe('🏴󠁧󠁢󠁳󠁣󠁴󠁿'); expect(flagOf('it')).toBe('🇮🇹');
  });
  it('the entry list, with reserves, and refuses a half-read one', async () => {
    const r = [['', '', 'Clark 7 Motorsport\n(Ryan Hawk)', '9', '🇩🇪', 'Ben Mertes', '76561199773512143', '', '', 'Aanaa Adam', '76561199317620059']];
    expect(entriesFromRows(r)).toEqual([{ name: 'Ben Mertes', guid: '76561199773512143' }, { name: 'Aanaa Adam', guid: '76561199317620059' }]);
    expect(await loadEntries((async (u: string) => (String(u).includes('64158555') ? new Response('', { status: 500 }) : new Response('A B,76561199773512143'))) as any)).toBeNull();
  });
  it('Steam profile pages', async () => {
    const f = (x: string) => (async () => new Response(x)) as any;
    expect(await steamLookup(f('<profile><steamID64>76561199012183812</steamID64><steamID><![CDATA[KW]]></steamID></profile>'), { id: '1' })).toEqual({ id: '76561199012183812', name: 'KW' });
    expect(await steamLookup(f('<response><error><![CDATA[The specified profile could not be found.]]></error></response>'), { id: '1' })).toBe('none');
    expect(await steamLookup(f('<html>busy</html>'), { id: '1' })).toBeNull();
  });
  it('the seeded driver list is sound', () => {
    expect(JSON.stringify(seed)).not.toMatch(/7656119\d/); expect(new Set(seed.drivers.map((x) => x.discordId)).size).toBe(seed.drivers.length);
    for (const x of seed.drivers) expect(flagOf(x.nation), x.name).not.toBe('');
  });
});
