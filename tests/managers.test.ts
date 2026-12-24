// Only a team's own managers (and administrators) can change that team.
import { describe, it, expect, beforeEach } from 'vitest';
import { handle, type Deps, type ContractsDoc, type Interaction } from '../contracts-bot/src/bot';
import commands from '../contracts-bot/commands.json';
import rules from '../src/data/contract-rules.json';

const id = (n: number) => String(100000000000000000n + BigInt(n));
const A = id(1), J = id(2), P = id(3), T1 = id(4), T2 = id(5), GONE = id(6);
const m = (i: string, username: string, nick?: string) => ({ user: { id: i, username, global_name: nick ?? null }, nick: nick ?? null, roles: [] });
let store: Map<string, string>, work: Promise<unknown>[], edits: any[], posts: any[], doc: any, garageReads: number;
const con = (n: string, driver: string, team: string, discordId: string) => ({ id: n, driver, team, league: 'L1', role: 'main', signed: '2026-10-01', until: 5, clause: null, status: 'active', discordId });
const deps = (): Deps => ({
  kv: { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v), delete: async (k) => void store.delete(k) },
  github: { read: async () => ({ doc: structuredClone(doc) as ContractsDoc, sha: 'c' }), write: async (d) => { doc = d; } },
  lineups: { read: async () => ({ doc: { season: 5, rounds: {}, bans: [] }, sha: '1' }), write: async () => {} },
  drivers: { read: async () => ({ doc: { drivers: [{ name: 'Nam Khánh Nguyễn', discordId: P }] }, sha: 'd' }), write: async () => {} } as any,
  garage: { read: async () => { garageReads++; return { doc: { files: '', pack: '', cars: [], rounds: {} } as any, sha: 'g' }; }, write: async () => {} } as any,
  bucket: {} as any, secret: 's', roster: async () => [], starts: async () => [], editOriginal: async (_t, b) => void edits.push(b), defer: (p) => void work.push(p), now: () => new Date('2027-01-05T12:00:00Z'),
  config: { managerRoleIds: ['mgr'], boardRoleIds: ['board'], adminRoleIds: ['adm'], siteUrl: 'x' },
  discord: { members: async () => [m(A, 'tonio', 'Antoine'), m(J, 'jaapwgt', 'Jaap'), m(P, 'nam_k', 'Nam'), m(T1, 'deethief', 'Dan'), m(T2, 'other', 'Dan'), { user: { id: id(9), username: 'abot', bot: true }, roles: [] }], roles: async () => [], post: async (c: string, b: any) => void posts.push({ c, ...b }), open: async () => ({ channel: 't', message: 't' }) } as any,
});
const by = (i: string, ...roles: string[]) => ({ user: { id: i, username: i }, roles }), adm = by(id(8), 'adm'), antoine = by(A, 'mgr');
const run = async (name: string, who: any, o: Record<string, any> = {}, focused?: string) => {
  const r: any = await handle({ type: focused ? 4 : 2, token: 't', member: who, channel: { id: 'c', name: 'signings' }, data: { name, options: Object.entries(o).map(([k, v]) => ({ name: k, type: 3, value: v, focused: k === focused })), resolved: { users: { [J]: { id: J, username: 'jaapwgt' } } } } } as Interaction, deps());
  await Promise.all(work);
  return focused ? r.data.choices.map((c: any) => c.value) : r.type === 5 ? edits.at(-1) : r.data;
};
const press = async (custom_id: string, who: any = adm) => { const r: any = await handle({ type: 3, token: 't', member: who, data: { custom_id } } as Interaction, deps()); await Promise.all(work); return r.data.content; };
const set = (x: Record<string, string[]>) => store.set('managers', JSON.stringify(x)), saved = () => JSON.parse(store.get('managers')!);
const tries: [string, Record<string, any>][] = [['lineup', { driver1: '1' }], ['sign', { driver: J, role: 'reserve', until: 5 }], ['release', { reason: 'x', by: 'mutual', name: 'Ann One' }], ['move', { role: 'reserve', name: 'Ann One' }], ['livery', { number: '7', type: 'season' }]];

beforeEach(() => { store = new Map(); work = []; edits = []; posts = []; garageReads = 0; doc = { season: 5, updated: '', aliases: {}, contracts: [con('1', 'Ann One', 'Manthex', 'a1'), con('2', 'Eliot Vega', 'KV Group', J)] }; });

describe('who can change a team', () => {
  it.each(tries)('/%s: refuses another team, whatever roles they have, and changes nothing', async (name, o) => {
    set({ 'KV Group': [A], Manthex: [J] });
    for (const who of [antoine, by(A, 'mgr', 'board')]) {
      const before = JSON.stringify([...store]);
      expect((await run(name, who, { team: 'Manthex', ...o })).content).toMatch(/aren't listed as a manager of Manthex, so nothing was changed/);
      expect(JSON.stringify([...store])).toBe(before);
    }
  });
  it.each(tries)('/%s: lets the listed manager (with no role) and an administrator through', async (name, o) => {
    set({ Manthex: [A] });
    for (const who of [by(A), adm]) expect((await run(name, who, { team: 'Manthex', ...o })).content ?? '').not.toMatch(/listed as a manager|Only team managers/);
  });
  it('turns away a Manager who is on no team, and leaves a team with nobody listed to administrators', async () => {
    set({ 'KV Group': [A], Manthex: [] });
    for (const [n, o] of tries) expect((await run(n, by(J, 'mgr'), { team: 'KV Group', ...o })).content).toMatch(/Only (team )?managers|aren't listed/i);
    expect((await run('lineup', antoine, { team: 'Manthex', driver1: '1' })).content).toMatch(/aren't listed/);
  });
  it('offers people only their own teams, and administrators all of them', async () => {
    set({ 'KV Group': [A], 'K2 Vortex': [A], Manthex: [J] });
    for (const [n] of tries) expect((await run(n, antoine, { team: '' }, 'team')).sort()).toEqual(['K2 Vortex', 'KV Group']);
    expect(await run('lineup', adm, { team: '' }, 'team')).toHaveLength(rules.teams.length);
    expect(await run('squad', antoine, { team: '' }, 'team')).toHaveLength(rules.teams.length);
  });
  it('works as before until a list is saved', async () => {
    expect((await run('lineup', antoine, { team: 'Manthex', driver1: '1' })).content).toMatch(/✅/);
    expect((await run('lineup', by(A), { team: 'Manthex', driver1: '1' })).content).toMatch(/Only team managers/);
  });
});

describe('/manager', () => {
  it('is for administrators, buttons included', async () => {
    set({ Manthex: [J] });
    expect((await run('manager', by(A, 'mgr', 'board'), { action: 'add', team: 'Manthex', person: A })).content).toMatch(/Only administrators/);
    store.set('mgr:q', JSON.stringify({ teams: { Manthex: [A] } }));
    expect(await press('mgrok:q', antoine)).toMatch(/Only administrators/);
    expect(saved()).toEqual({ Manthex: [J] });
    expect(commands.find((c) => c.name === 'manager')!.default_member_permissions).toBe('0');
  });
  it('adds and removes people, noting each change in #admins', async () => {
    set({ 'KV Group': [A] });
    expect((await run('manager', adm, { action: 'add', team: 'KV Group', person: J })).content).toMatch(/Done/);
    expect(saved()['KV Group']).toEqual([A, J]);
    expect((await run('manager', adm, { action: 'add', team: 'KV Group', person: J })).content).toMatch(/already manages/);
    await run('manager', adm, { action: 'remove', team: 'KV Group', person: J });
    expect(saved()['KV Group']).toEqual([A]);
    expect(posts.map((p) => p.c)).toEqual(['admins', 'admins']); expect(posts[0].allowed_mentions.parse).toEqual([]);
    expect((await run('manager', adm, { action: 'list' })).embeds[0].description).toMatch(new RegExp(`KV Group.*<@${A}>[\\s\\S]*nobody`));
  });
  it("won't start a list with one team, which would lock everyone else out", async () => {
    expect((await run('manager', adm, { action: 'add', team: 'KV Group', person: J })).content).toMatch(/Load every team first/);
    expect(store.size).toBe(0);
  });
  it('loads many teams: usernames, names on record and mentions, saving only when confirmed', async () => {
    const r = await run('manager', adm, { action: 'load', text: `KV Group=Tonio; k2 vortex=<@${A}>; Manthex=@jaapwgt, Eliot Vega; Redwing Racing=Nam Khánh Nguyễn` });
    expect(r.embeds[0].fields).toBeUndefined(); expect(r.embeds[0].description).toContain(`<@${A}> (tonio)`); expect(store.has('managers')).toBe(false);
    expect(await press(r.components[0].components[0].custom_id)).toMatch(/Saved 4 teams/);
    expect(saved()).toEqual({ 'KV Group': [A], 'K2 Vortex': [A], Manthex: [J], 'Redwing Racing': [P] });
    expect(posts.at(-1).content).toMatch(/set up the team managers list/);
  });
  it('says who it could not place instead of guessing, and Cancel saves nothing', async () => {
    const r = await run('manager', adm, { action: 'load', text: `KV Group=Dan; Manthex=nobody; Nope=tonio; K2 Vortex=${GONE}` });
    expect(r.embeds[0].fields[0].value).toMatch(/"Dan" could be .* or [\s\S]*can't find "nobody"[\s\S]*"Nope"|"Nope"/);
    expect(r.embeds[0].fields[0].value).toContain(GONE);
    expect(await press(r.components[0].components[1].custom_id)).toMatch(/Cancelled/);
    expect(store.has('managers')).toBe(false);
  });
});
