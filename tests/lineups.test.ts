// Drives /lineup and friends with fake Discord, KV and GitHub.
import { describe, it, expect, beforeEach } from 'vitest';
import { handle, type Deps, type ContractsDoc, type Interaction } from '../contracts-bot/src/bot';
import { lockOf } from '../contracts-bot/src/raceweek';
import { londonTime, type LineupsDoc } from '../src/lib/lineup-rules';
import { rosterFromRows } from '../src/lib/roster';
import type { Contract, League, Role, Start } from '../src/lib/contract-rules';
import commands from '../contracts-bot/commands.json';

const con = (id: string, driver: string, team: string, league: League, role: Role, more: Partial<Contract> = {}): Contract =>
  ({ id, driver, team, league, role, signed: '2026-10-01', until: 5, clause: null, status: 'active', discordId: `d-${id}`, ...more });
let contracts: Contract[], doc: LineupsDoc, store: Map<string, string>, commits: string[], edits: any[], work: Promise<unknown>[];
let posts: { id: string; title: string; body: any }[], sent: any[], starts: Start[] | null, broken: boolean, race409: number;

function deps(now = '2027-01-05T12:00:00Z', config: Partial<Deps['config']> = {}): Deps {
  return {
    kv: { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v), delete: async (k) => void store.delete(k) },
    github: { read: async () => ({ doc: { season: 5, updated: '', aliases: {}, contracts: structuredClone(contracts) } as ContractsDoc, sha: 'c' }), write: async (d) => { contracts = d.contracts; } },
    lineups: {
      read: async () => ({ doc: structuredClone(doc), sha: String(commits.length) }),
      write: async (d, sha, m) => { if (race409-- > 0 || sha !== String(commits.length)) throw new Error('GitHub write failed (409 conflict).'); doc = structuredClone(d); commits.push(m); },
    },
    roster: async () => rosterFromRows([['x'], ['DRIVER', 'LEAGUE', 'TEAM', 'CAR #', 'GUID'], ['Ann One', 'L1', 'KV Group', '7', '76561198000000001'], ['Bob Two', 'L1', 'KV Group', '9', '1798054981']]),
    starts: async () => starts,
    editOriginal: async (_t, b) => void edits.push(b), defer: (p) => void work.push(p), now: () => new Date(now),
    config: { managerRoleIds: ['mgr-role'], boardRoleIds: ['board'], siteUrl: 'https://afoleague.uk', ...config },
    discord: {
      roles: async () => [], members: async () => [], member: async () => null, setRoles: async () => {}, followup: async () => {}, post: async () => {},
      open: async (_c, title, body) => { if (broken) throw new Error('Discord refused the post (403)'); const id = `t${posts.length + 1}`; posts.push({ id, title, body }); return { channel: id, message: id }; },
      edit: async (c, _m, body) => { posts.find((p) => p.id === c)!.body = body; }, send: async (c, body) => void sent.push({ c, body }), remove: async (c) => { posts = posts.filter((p) => p.id !== c); }, react: async () => {}, rename: async () => {},
    },
  };
}
const who = (id: string, ...roles: string[]) => ({ user: { id, username: id }, roles });
const manager = who('m1', 'mgr-role'), board = who('angel', 'board');
const slash = (name: string, by: any, o: Record<string, any>, focused?: string): Interaction => ({ type: focused ? 4 : 2, token: 't', member: by, data: { name, options: Object.entries(o).map(([k, v]) => ({ name: k, type: 3, value: v, focused: k === focused })), resolved: {} } });
const run = async (i: Interaction, d = deps()) => { const r: any = await handle(i, d); await Promise.all(work); return r.type === 4 ? r.data.content : edits.at(-1).content ?? edits.at(-1); };
const kv = (o: Record<string, any>, d?: Deps) => run(slash('lineup', manager, { team: 'KV Group', ...o }), d);

beforeEach(() => {
  contracts = [
    con('1', 'Ann One', 'KV Group', 'L1', 'main'), con('2', 'Bob Two', 'KV Group', 'L1', 'main'), con('3', 'Cat Three', 'KV Group', 'L1', 'reserve'),
    con('4', 'Cat Three', 'K2 Vortex', 'L2', 'main', { discordId: 'd-3' }), con('5', 'Dan Four', 'Manthex', 'L1', 'main', { gardeningLeave: [7] }),
    con('6', 'Eve Five', 'Manthex', 'L1', 'one-off', { until: undefined, rounds: [6] }), con('7', 'Fay Six', 'Manthex', 'L1', 'one-off', { until: undefined, rounds: [8] }),
  ];
  doc = { season: 5, rounds: {}, bans: [] }; store = new Map(); commits = []; edits = []; work = []; posts = []; sent = []; starts = []; broken = false; race409 = 0;
});

describe('lock time', () => {
  it('is 24 hours before League 1 starts, in GMT and BST', async () => {
    expect((await lockOf(deps(), { round: 7, date: '2027-01-09' })).toISOString()).toBe('2027-01-08T18:00:00.000Z');
    expect(londonTime('2026-07-04', '19:00').toISOString()).toBe('2026-07-04T18:00:00.000Z');
  });
});

describe('/lineup', () => {
  it('saves a lineup, opens one post, and a change replaces it in place', async () => {
    expect(await kv({ driver1: '1', driver2: '2' })).toMatch(/KV Group.*Ann One and Bob Two/);
    expect(posts).toHaveLength(1);
    expect(posts[0].title).toBe('League 1: Season 5 | Round 7 @ Indianapolis');
    await kv({ driver1: 'ann', driver2: 'cat three' });
    expect(posts).toHaveLength(1);
    const text = posts[0].body.embeds[0].description;
    expect(text).toContain('✅ **KV Group**: Ann One and Cat Three');
    expect(text).not.toContain('Bob Two');
    expect(posts[0].body.embeds[0].footer.text).toBe('1 of 12 teams in');
    expect(commits.every((c) => c.startsWith('[CF-Pages-Skip]'))).toBe(true);
  });
  it('refuses non-managers, strangers, Sparks Law leave, finished and future one-offs, and duplicates', async () => {
    expect(await run(slash('lineup', who('x'), { team: 'KV Group', driver1: '1' }))).toMatch(/Only team managers/);
    expect(await kv({ driver1: 'Dan Four' })).toMatch(/Nobody called "Dan Four".*You can enter: Ann One, Bob Two, Cat Three/);
    expect(await run(slash('lineup', manager, { team: 'Manthex', driver1: '5' }))).toMatch(/sit out Round 7/);
    expect(await run(slash('lineup', manager, { team: 'Manthex', driver1: '6' }))).toMatch(/Nobody/);
    expect(await run(slash('lineup', manager, { team: 'Manthex', driver1: '7' }))).toMatch(/Nobody/);
    expect(await kv({ driver1: '1', driver2: '1' })).toMatch(/twice/);
    expect(await kv({})).toMatch(/Pick at least one driver/);
    expect(await kv({ driver1: '1', round: 6 })).toMatch(/already been run/);
    expect(commits).toHaveLength(0);
  });
  it('allows both leagues in one round as a note, and counts the 5-round limit', async () => {
    await run(slash('lineup', manager, { team: 'K2 Vortex', driver1: '4' }));
    starts = [1, 2].map((round) => ({ league: 'L1' as const, round, driver: 'Cat Three' }));
    const ok = await kv({ driver1: '3' });
    expect(ok).toMatch(/✅/); expect(ok).toMatch(/also racing in League 2/); expect(ok).toMatch(/round 3 of 5/);
    starts = [1, 2, 3, 4, 5].map((round) => ({ league: 'L1' as const, round, driver: 'Cat Three' }));
    expect(await kv({ driver1: '3' })).toMatch(/used all 5/);
    starts = null;
    expect(await kv({ driver1: '3' })).toMatch(/✅[\s\S]*wasn't checked/);
  });
  it('blocks a driver already entered by another team in the league', async () => {
    contracts.push(con('8', 'Ann One', 'Manthex', 'L1', 'loan', { discordId: 'd-1', loanFrom: 'KV Group' }));
    await kv({ driver1: '1' });
    expect(await run(slash('lineup', manager, { team: 'Manthex', driver1: '8' }))).toMatch(/already in KV Group's lineup/);
  });
  it('retries when two managers write at once, and keeps the lineup if Discord refuses the post', async () => {
    race409 = 2; broken = true;
    expect(await kv({ driver1: '1' })).toMatch(/✅[\s\S]*saved, but I couldn't update the lineup post/);
    expect(doc.rounds[7].L1!.teams['KV Group'].drivers[0].name).toBe('Ann One');
  });
  it('offers only drivers who can race that round', async () => {
    const r: any = await handle(slash('lineup', manager, { team: 'KV Group', driver1: '' }, 'driver1'), deps());
    expect(r.data.choices.map((c: any) => c.name)).toEqual(['Ann One', 'Bob Two', 'Cat Three']);
    const t: any = await handle(slash('lineup', manager, { team: 'kv' }, 'team'), deps());
    expect(t.data.choices[0].value).toBe('KV Group');
  });
  it('stops new reserves an hour before qualifying (3.1), but not main drivers, drivers already entered, or an administrator', async () => {
    await kv({ driver1: '1', driver2: '2' });
    const at = (t: string) => deps(`2027-01-09T${t}:00Z`);
    expect(await kv({ driver1: '1', driver2: '3' }, at('16:59'))).toMatch(/needs the Race Director's approval/);
    expect(await kv({ driver1: '1', driver2: '3' }, at('17:01'))).toMatch(/too late to bring in Cat Three.*1 hour before qualifying \(3\.1\)/);
    expect(await kv({ driver1: '2' }, at('17:30'))).toMatch(/needs the Race Director's approval/);
    expect(await run(slash('lineup', board, { team: 'KV Group', driver1: '1', driver2: '3' }), at('17:30'))).toMatch(/needs the Race Director's approval/);
    doc.rounds[7].L1!.teams['KV Group'].drivers = [{ name: 'Cat Three', discordId: 'd-3' }];
    expect(await kv({ driver1: '3', driver2: '1' }, at('17:30'))).toMatch(/needs the Race Director's approval/);
  });
  it('records a team sitting out', async () => {
    await kv({ not_racing: true });
    expect(posts[0].body.embeds[0].description).toContain('**KV Group**: not racing');
  });
});

describe('after the lock', () => {
  const late = '2027-01-08T19:00:00Z';
  const press = (id: string, by: any) => ({ type: 3, token: 't', member: by, data: { custom_id: id } }) as Interaction;
  it('asks the board, changes nothing until approved, then marks it late', async () => {
    await kv({ driver1: '1', driver2: '2' });
    expect(await kv({ driver1: '1', driver2: '3' }, deps(late))).toMatch(/needs the Race Director's approval/);
    expect(doc.rounds[7].L1!.teams['KV Group'].drivers[1].name).toBe('Bob Two');
    const [ok, no] = sent[0].body.components[0].components.map((c: any) => c.custom_id);
    expect(((await handle(press(ok, manager), deps(late))) as any).data.content).toMatch(/Only the board/);
    await handle(press(ok, board), deps(late)); await Promise.all(work);
    expect(doc.rounds[7].L1!.teams['KV Group']).toMatchObject({ late: true, approvedBy: 'angel', drivers: [{ name: 'Ann One' }, { name: 'Cat Three' }] });
    expect(posts[0].body.embeds[0].description).toContain('Cat Three (late change)');
    expect(((await handle(press(no, board), deps(late))) as any).data.content).toMatch(/already settled/);
  });
  it('re-checks at approval', async () => {
    await kv({ driver1: '1' }, deps(late));
    doc.bans.push({ name: 'Ann One', discordId: 'd-1', league: 'L1', round: 7, kind: 'race', by: 'x' });
    await handle(press(sent[0].body.components[0].components[0].custom_id, board), deps(late)); await Promise.all(work);
    expect(JSON.stringify(edits.at(-1))).toMatch(/blocked.*race ban/);
    expect(doc.rounds[7].L1!.teams['KV Group']).toBeUndefined();
  });
});

describe('board commands', () => {
  it('/ban blocks a race ban, notes a quali ban, and can be removed', async () => {
    expect(await run(slash('ban', manager, { driver: 'd-1', league: 'L1', kind: 'race' }))).toMatch(/Only the board/);
    await kv({ driver1: '1' });
    expect(await run(slash('ban', board, { driver: 'd-1', league: 'L1', kind: 'race' }))).toMatch(/in KV Group's lineup/);
    expect(posts[0].body.embeds[0].fields[0].value).toContain('Ann One: race ban');
    expect(await kv({ driver1: '1' })).toMatch(/has a race ban/);
    await run(slash('ban', board, { driver: 'd-1', league: 'L1', kind: 'quali' }));
    expect(doc.bans).toHaveLength(1);
    expect(await kv({ driver1: '1' })).toMatch(/✅[\s\S]*qualifying ban/);
    expect(await run(slash('ban', board, { driver: 'd-1', league: 'L1', kind: 'remove' }))).toMatch(/Removed/);
    expect(doc.bans).toHaveLength(0);
  });
  it('/entrylist gives Steam IDs and catches bad ones and contracts that ended since', async () => {
    await kv({ driver1: '1', driver2: '2' });
    contracts[1].status = 'ended'; contracts[1].ended = '2027-01-05';
    const t = await run(slash('entrylist', board, { league: 'L1' }));
    expect(t).toContain('76561198000000001  Ann One (KV Group, #7)');
    expect(edits.at(-1).embeds[0].description).toMatch(/7  Ann One: KV_7_PST\n.*90  Bob Two: KV_90_PST/);
    expect(t).toMatch(/Bob Two has no valid Steam ID/); expect(t).toMatch(/Bob Two has no contract/); expect(t).toMatch(/Manthex haven't sent/);
  });
  it('/lineups-open opens both leagues once and pings managers only then', async () => {
    await run(slash('lineups-open', board, {}));
    expect(posts.map((p) => p.title.slice(0, 8))).toEqual(['League 1', 'League 2']);
    expect(await run(slash('lineups-open', board, {}))).toMatch(/already open/);
    expect(posts).toHaveLength(2);
    expect(await run(slash('lineups', who('x'), {}))).toMatch(/League 1 lineups[\s\S]*League 2 lineups/);
  });
});

describe('contract approvals', () => {
  it('needs an administrator, and never the proposer or the driver', async () => {
    store.set('p:z', JSON.stringify({ id: 'z', proposal: { kind: 'release', contractId: '1', date: '2027-01-05', reason: 'x', byTeam: true, by: 'team' }, by: 'angel', driverId: 'drv', stage: 'board', summary: 's', created: '2027-01-05' }));
    const go = async (by: any) => (await handle({ type: 3, token: 't', member: by, data: { custom_id: 'app:z' } } as Interaction, deps(undefined, { adminRoleIds: ['admin'] }))) as any;
    expect((await go(who('mod', 'board'))).data.content).toMatch(/Only administrators/);
    expect((await go({ ...who('mod2'), permissions: String(1 << 5) })).data.content).toMatch(/Only administrators/);
    expect((await go(who('angel', 'admin'))).data.content).toMatch(/your own deal/);
    expect((await go(who('drv', 'admin'))).data.content).toMatch(/your own deal/);
    expect((await go({ ...who('mano'), permissions: String(1 << 3) })).type).toBe(6);
  });
});

it('every command fits Discord limits and required options come first', () => {
  for (const c of commands as any[]) {
    expect(c.description.length).toBeLessThanOrEqual(100);
    const req = (c.options ?? []).map((o: any) => !!o.required);
    expect(req).toEqual([...req].sort((a, b) => Number(b) - Number(a)));
    for (const o of c.options ?? []) expect(o.description.length, `${c.name}.${o.name}`).toBeLessThanOrEqual(100);
  }
});
