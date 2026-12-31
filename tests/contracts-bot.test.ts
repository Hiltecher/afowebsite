// Drives the Joao Contracts bot through whole moves with fake Discord, KV and GitHub.
import { describe, it, expect, beforeEach } from 'vitest';
import { handle, syncRumours, type Deps, type ContractsDoc, type Interaction } from '../contracts-bot/src/bot';
import seed from './fixtures/contracts-s5.json';

const MANAGER = 'role-manager', BOARD = 'role-board';
let store: Map<string, string>, doc: ContractsDoc, commits: string[], edits: unknown[], work: Promise<unknown>[];

function deps(day = '2026-12-21T12:00:00Z'): Deps {
  return {
    kv: { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v), delete: async (k) => void store.delete(k) },
    github: {
      read: async () => ({ doc: structuredClone(doc), sha: String(commits.length) }),
      write: async (d, sha, msg) => { if (sha !== String(commits.length)) throw new Error('409 conflict'); doc = structuredClone(d); commits.push(msg); },
    },
    editOriginal: async (_t, body) => void edits.push(body),
    defer: (p) => void work.push(p),
    now: () => new Date(day),
    config: { managerRoleIds: [MANAGER], boardRoleIds: [BOARD], adminRoleIds: [BOARD], siteUrl: 'https://afoleague.uk' },
  };
}
const member = (id: string, roles: string[]) => ({ user: { id, username: id }, roles });
const slash = (name: string, by: ReturnType<typeof member>, options: Record<string, unknown>, users: Record<string, string> = {}): Interaction => ({
  type: 2, token: 'tok', member: by, channel: { id: 'c1', name: '📝・signings' },
  data: {
    name, options: Object.entries(options).map(([k, v]) => ({ name: k, type: 3, value: v as any })),
    resolved: { users: Object.fromEntries(Object.entries(users).map(([id, n]) => [id, { id, username: n, global_name: n }])) },
  },
});
const press = (custom_id: string, by: ReturnType<typeof member>): Interaction => ({ type: 3, token: 'tok2', member: by, data: { custom_id } });
const pidOf = (res: any) => res.data.components[0].components[0].custom_id.split(':')[1];

beforeEach(() => { store = new Map(); doc = structuredClone(seed) as any; commits = []; edits = []; work = []; });

describe('Joao Contracts bot', () => {
  const manager = member('mgr', [MANAGER]);
  const board = member('mano', [BOARD]);
  const driver = member('drv', []);

  it('runs a signing end to end: propose, driver accepts, board approves, commit', async () => {
    const d = deps();
    const res: any = await handle(slash('sign', manager, { driver: 'drv', team: 'Clark 7 Motorsport', role: 'reserve', until: 5, clause: 'Mutual agreement' }, { drv: 'New Kid' }), d);
    expect(res.type).toBe(4);
    expect(res.data.embeds[0].description).toBe('Clark 7 Motorsport signs New Kid as a reserve driver (League 2) for the rest of Season 5. Release clause is Mutual agreement.');
    const pid = pidOf(res);

    // Someone else can't accept for the driver, and the board can't approve before the driver has.
    expect((await handle(press(`acc:${pid}`, manager), d) as any).data.content).toMatch(/Only the driver/);
    expect((await handle(press(`app:${pid}`, board), d) as any).data.content).toMatch(/not accepted yet/);

    const accepted: any = await handle(press(`acc:${pid}`, driver), d);
    expect(accepted.type).toBe(7);
    expect(accepted.data.components[0].components[0].custom_id).toBe(`app:${pid}`);

    // A manager can't approve; the board can.
    expect((await handle(press(`app:${pid}`, manager), d) as any).data.content).toMatch(/Only administrators/);
    expect((await handle(press(`app:${pid}`, board), d) as any).type).toBe(6);
    await Promise.all(work);

    expect(commits).toEqual(['Contracts: rumour, New Kid linked with Clark 7 Motorsport', 'Contracts: Clark 7 Motorsport sign New Kid (reserve), approved by mano']);
    const added = doc.contracts.at(-1)!;
    expect(added).toMatchObject({ driver: 'New Kid', discordId: 'drv', team: 'Clark 7 Motorsport', role: 'reserve', signed: '2026-12-21', status: 'active', approvedBy: 'mano' });
    expect(added.id).toBe('s5-128');
    expect((edits.at(-1) as any).embeds[0].title).toBe('✅ Official');
    expect(store.size).toBe(0);
  });

  it('refuses a double contract straight away, before anything is posted', async () => {
    const res: any = await handle(slash('sign', manager, { driver: 'x', team: 'Kuiper-Darkstar Racing', role: 'reserve', until: 5 }, { x: 'Beckham Littleton' }), deps());
    expect(res.data.flags).toBe(64);
    expect(res.data.content).toMatch(/still under contract with Manthex/);
    expect(store.size).toBe(0);
  });

  it('re-checks at approval time and blocks if the seat was filled meanwhile', async () => {
    const d = deps();
    const a: any = await handle(slash('sign', manager, { driver: 'a', team: 'Mantis GP', role: 'reserve', until: 5 }, { a: 'Driver A' }), d);
    const b: any = await handle(slash('sign', manager, { driver: 'b', team: 'Mantis GP', role: 'reserve', until: 5 }, { b: 'Driver B' }), d);
    const c: any = await handle(slash('sign', manager, { driver: 'c', team: 'Mantis GP', role: 'reserve', until: 5 }, { c: 'Driver C' }), d);
    const e: any = await handle(slash('sign', manager, { driver: 'e', team: 'Mantis GP', role: 'reserve', until: 5 }, { e: 'Driver E' }), d);
    for (const [res, who] of [[a, 'a'], [b, 'b'], [c, 'c'], [e, 'e']] as const) {
      await handle(press(`acc:${pidOf(res)}`, member(who, [])), d);
    }
    for (const res of [a, b, c, e]) await handle(press(`app:${pidOf(res)}`, board), d);
    await Promise.all(work);
    expect(commits.filter((c) => c.includes('approved by'))).toHaveLength(3);
    expect(JSON.stringify(edits.at(-1))).toMatch(/Blocked when approving.*the most allowed/);
  });

  it('records Sparks Law gardening leave on approval', async () => {
    const d = deps('2026-12-21T12:00:00Z');
    // Release Matt Gringo from Mantis, then sign him to Clark 7 Motorsport mid-season.
    const rel: any = await handle(slash('release', manager, { driver: 'mg', team: 'Mantis GP', reason: 'Mutual agreement', by: 'mutual' }, { mg: 'Matt Gringo' }), d);
    await handle(press(`app:${pidOf(rel)}`, board), d);
    await Promise.all(work);
    expect(doc.contracts.find((c) => c.driver === 'Matt Gringo')).toMatchObject({ status: 'ended', ended: '2026-12-21' });

    const d2 = deps('2026-12-22T12:00:00Z');
    const s: any = await handle(slash('sign', manager, { driver: 'mg', team: 'Maier GP', role: 'reserve', until: 5 }, { mg: 'Matt Gringo' }), d2);
    expect(JSON.stringify(s.data.embeds)).toMatch(/Sparks Law.*Round 7/);
    await handle(press(`acc:${pidOf(s)}`, member('mg', [])), d2);
    await handle(press(`app:${pidOf(s)}`, board), d2);
    await Promise.all(work);
    expect(doc.contracts.at(-1)).toMatchObject({ driver: 'Matt Gringo', team: 'Maier GP', gardeningLeave: [7] });
  });

  it('lets the board confirm or void a rumoured contract', async () => {
    const d = deps();
    const id = doc.contracts.find((c) => c.status === 'rumoured' && c.driver === 'Gabriel Jones')!.id;
    expect((await handle(slash('ruling', manager, { contract_id: id, decision: 'void' }), d) as any).data.content).toMatch(/Only administrators/);
    await handle(slash('ruling', board, { contract_id: id, decision: 'void', note: 'No signing posted' }), d);
    await Promise.all(work);
    expect(doc.contracts.find((c) => c.id === id)).toMatchObject({ status: 'ended', endReason: 'No signing posted' });
  });

  it('treats server admins and Manage Server members as the board', async () => {
    const d = deps();
    const admin = { user: { id: 'adm', username: 'adm' }, roles: [], permissions: String(1 << 3) };
    const id = doc.contracts.find((c) => c.status === 'rumoured')!.id;
    await handle({ ...slash('ruling', admin as any, { contract_id: id, decision: 'confirm' }) }, d);
    await Promise.all(work);
    expect(doc.contracts.find((c) => c.id === id)!.status).toBe('active');
  });

  it('only managers and the board can propose; anyone can look up a contract', async () => {
    const d = deps();
    expect((await handle(slash('sign', driver, { driver: 'drv', team: 'Clark 7 Motorsport', role: 'main' }, { drv: 'X' }), d) as any).data.content).toMatch(/Only team managers/);
    const look: any = await handle(slash('contract', driver, { driver: 'p' }, { p: 'Paul Meißner #71 🇩🇪' }), d);
    expect(look.data.content).toMatch(/SKY CLAN eSPORTS.*reserve/);
    expect(look.data.content).toMatch(/Prenticality.*rumoured/);
  });
});

describe('Joao Contracts: rumour mill', () => {
  const manager = member('mgr', [MANAGER]), board = member('mano', [BOARD]), kid = member('kid', []);
  const settle = async () => { for (let n = -1; n !== work.length;) { n = work.length; await Promise.all(work); } };
  const propose = async (d: Deps) => { const r: any = await handle(slash('sign', manager, { driver: 'kid', team: 'Clark 7 Motorsport', role: 'reserve', until: 5 }, { kid: 'New Kid' }), d); await settle(); return pidOf(r); };
  const kids = () => doc.contracts.filter((c) => c.driver === 'New Kid');

  it('shows a proposed signing as a rumour, then turns it into the contract', async () => {
    const d = deps(), pid = await propose(d);
    expect(kids()).toMatchObject([{ status: 'rumoured', proposal: pid, team: 'Clark 7 Motorsport' }]);
    const id = kids()[0].id;
    await handle(press(`acc:${pid}`, kid), d); await settle();
    expect(kids()[0].status).toBe('rumoured');
    await handle(press(`app:${pid}`, board), d); await settle();
    expect(kids()).toHaveLength(1);
    expect(kids()[0]).toMatchObject({ id, status: 'active' });
    expect(kids()[0]).not.toHaveProperty('proposal'); expect(kids()[0]).not.toHaveProperty('note');
  });
  it.each([['wd', manager], ['dec', kid]])('takes the rumour down on %s', async (a, by) => {
    const d = deps(), pid = await propose(d);
    await handle(press(`${a}:${pid}`, by), d); await settle();
    expect(kids()).toEqual([]);
  });
  it('takes it down when rejected, and /ruling leaves open proposals alone', async () => {
    const d = deps(), pid = await propose(d);
    await handle(slash('ruling', board, { contract_id: kids()[0].id, decision: 'confirm' }), d); await settle();
    expect(edits.at(-1).content).toMatch(/open proposal, so nothing was changed/); expect(kids()).toMatchObject([{ status: 'rumoured' }]);
    await handle(press(`acc:${pid}`, kid), d); await handle(press(`rej:${pid}`, board), d); await settle();
    expect(kids()).toEqual([]);
  });
  it('replaces an older hand-written rumour of the same move on approval, without doubling it before', async () => {
    doc.contracts.push({ id: 's5-900', driver: 'New Kid', team: 'Clark 7 Motorsport', league: 'L2', role: 'main', signed: '2026-12-19', clause: null, status: 'rumoured', note: 'By hand' } as any);
    const d = deps(), pid = await propose(d);
    expect(kids()).toHaveLength(1);
    await handle(press(`acc:${pid}`, kid), d); await handle(press(`app:${pid}`, board), d); await settle();
    expect(kids()).toMatchObject([{ status: 'active', role: 'reserve' }]);
  });
  it('shows no rumour of a deal that is already signed, when the same signing was proposed twice', async () => {
    const d = deps(); d.kv.list = async (p) => [...store.keys()].filter((k) => k.startsWith(p));
    const first = await propose(d), again = await propose(d); expect(kids()).toHaveLength(2);
    await handle(press(`acc:${again}`, kid), d); await handle(press(`app:${again}`, board), d); await settle(); expect(kids().map((c) => c.status).sort()).toEqual(['active', 'rumoured']);
    expect(await syncRumours(d)).toMatch(/2 open|1 open/); expect(kids()).toMatchObject([{ status: 'active' }]); expect(store.has(`p:${first}`)).toBe(true);
    const n = commits.length; await syncRumours(d); expect(commits).toHaveLength(n);
  });
  it('daily sync drops expired proposals and adds ones that predate this feature, and writes nothing when in step', async () => {
    const d = deps(); d.kv.list = async (p) => [...store.keys()].filter((k) => k.startsWith(p));
    const pid = await propose(d), saved = store.get(`p:${pid}`)!;
    store.clear(); expect(await syncRumours(d)).toMatch(/0 added, 1 dropped/); expect(kids()).toEqual([]);
    store.set(`p:${pid}`, saved); expect(await syncRumours(d)).toMatch(/1 added, 0 dropped/); expect(kids()).toHaveLength(1);
    const n = commits.length; await syncRumours(d); expect(commits).toHaveLength(n);
  });
});

describe('Joao Contracts: extensions and drivers who left the server', () => {
  const manager = member('mgr', [MANAGER]);
  const board = member('mano', [BOARD]);
  const david = member('david', []);

  it('extends a current driver into Season 6 instead of blocking it', async () => {
    const d = deps();
    const res: any = await handle(slash('sign', manager, { driver: 'david', team: 'Prenticality', role: 'main', until: 6, clause: 'Mutual agreement' }, { david: 'David Xiong' }), d);
    expect(res.data.content).toContain('extend your contract');
    expect(res.data.embeds[0].title).toBe('Proposed extension');
    const pid = pidOf(res);
    await handle(press(`acc:${pid}`, david), d);
    await handle(press(`app:${pid}`, board), d);
    await Promise.all(work);
    const c = doc.contracts.at(-1)!;
    expect(c).toMatchObject({ driver: 'David Xiong', team: 'Prenticality', fromSeason: 6, until: 6, status: 'active' });
    // His Season 5 contract is untouched.
    expect(doc.contracts.filter((x) => x.driver === 'David Xiong' && x.team === 'Prenticality' && !x.fromSeason && x.status === 'active').length).toBe(1);
  });

  it('signs a pre-contract for Season 6 with the starts option, and blocks a second team for the same season', async () => {
    const d = deps();
    const res: any = await handle(slash('sign', manager, { driver: 'david', team: 'Prenticality', role: 'main', starts: 6, clause: 'none' }, { david: 'David Xiong' }), d);
    expect(res.data.embeds[0].description).toContain('for Season 6');
    const pid = pidOf(res);
    await handle(press(`acc:${pid}`, david), d);
    await handle(press(`app:${pid}`, board), d);
    await Promise.all(work);
    const other = doc.contracts.find((c) => c.team !== 'Prenticality' && c.league === 'L2' && c.status === 'active')!.team;
    const res2: any = await handle(slash('sign', manager, { driver: 'david', team: other, role: 'reserve', starts: 6 }, { david: 'David Xiong' }), d);
    expect(res2.data.content).toContain('already signed to Prenticality for Season 6');
  });

  it('releases a driver who has left the server by name', async () => {
    const d = deps();
    const milo = doc.contracts.find((c) => c.driver === 'Milo Takahashi' && c.status === 'active' && !c.rounds?.length)!;
    const ac: any = await handle({ type: 4, token: 't', member: manager, data: { name: 'release', options: [{ name: 'team', type: 3, value: milo.team }, { name: 'name', type: 3, value: 'milo', focused: true }] } }, d);
    expect(ac.data.choices.map((c: any) => c.value)).toContain('Milo Takahashi');
    const res: any = await handle(slash('release', manager, { team: milo.team, reason: 'Left the league', by: 'team', name: 'Milo Takahashi' }), d);
    expect(res.data.embeds[0].title).toBe('Proposed release');
    await handle(press(`app:${pidOf(res)}`, board), d);
    await Promise.all(work);
    expect(doc.contracts.find((c) => c.id === milo.id)!.status).toBe('ended');
  });

  it('asks for a driver or a name', async () => {
    const res: any = await handle(slash('release', manager, { team: 'Prenticality', reason: 'x', by: 'team' }), deps());
    expect(res.data.content).toContain('name option');
  });
});

describe('Joao Contracts: Discord roles', () => {
  const board = member('mano', [BOARD]);
  const manager = member('mgr', [MANAGER]);
  const ROLES = [{ id: 'r1', name: 'LEAGUE 1' }, { id: 'r2', name: 'LEAGUE 2' }, { id: 'rd', name: 'Driver' }, { id: 'rr', name: 'Reserve' }, { id: 'other', name: 'Member' }];
  let guild: { user: { id: string; username: string; global_name?: string; bot?: boolean }; nick?: string | null; roles: string[] }[];
  let followups: unknown[];
  const withDiscord = (): Deps => ({
    ...deps(),
    discord: {
      roles: async () => ROLES,
      members: async () => structuredClone(guild),
      member: async (id) => structuredClone(guild.find((m) => m.user.id === id) ?? null),
      setRoles: async (id, roles) => { guild.find((m) => m.user.id === id)!.roles = roles; },
      followup: async (_t, b) => void followups.push(b),
    },
  });
  const active = () => doc.contracts.filter((c) => c.status === 'active' && !c.rounds?.length && !c.fromSeason && c.role === 'main');

  beforeEach(() => { followups = []; });

  it('checks, fixes and tidies roles against the contracts', async () => {
    const [a, b] = active();
    guild = [
      { user: { id: 'ua', username: 'a', global_name: a.driver }, roles: ['other'] },                       // contracted, no roles
      { user: { id: 'ub', username: 'b', global_name: `${b.driver} #12` }, roles: ['other', b.league === 'L1' ? 'r1' : 'r2', 'rd', 'rr'] }, // has an extra Reserve
      { user: { id: 'ux', username: 'nobody', global_name: 'Not A Driver' }, roles: ['rd', 'r1'] },          // no contract
      { user: { id: 'bot', username: 'joao', bot: true }, roles: ['rd'] },
    ];
    let d = withDiscord();
    await handle(slash('roles', board, { action: 'check' }), d); await Promise.all(work);
    const report = JSON.stringify(edits.at(-1));
    expect(report).toContain('are missing roles');
    expect(report).toContain('Not A Driver');
    expect(guild[0].roles).toEqual(['other']); // check changes nothing

    await handle(slash('roles', board, { action: 'fix' }), d); await Promise.all(work);
    expect(guild[0].roles.sort()).toEqual(['other', a.league === 'L1' ? 'r1' : 'r2', 'rd'].sort());
    expect(guild[1].roles).toContain('rr'); // fix never removes
    expect(doc.contracts.find((c) => c.id === a.id)!.discordId).toBe('ua'); // account linked
    expect(guild[2].roles).toEqual(['rd', 'r1']);

    await handle(slash('roles', board, { action: 'tidy' }), d); await Promise.all(work);
    expect(guild[1].roles).not.toContain('rr');
    expect(guild[1].roles).toContain('rd');
    expect(guild[2].roles).toEqual([]);
    expect(guild[3].roles).toEqual(['rd']); // bots untouched
  });

  it('only the board can run it', async () => {
    guild = [];
    const res: any = await handle(slash('roles', manager, { action: 'tidy' }), withDiscord());
    expect(res.data.content).toContain('Only the board');
  });

  it('gives a newly approved driver his roles, and takes them away on release', async () => {
    guild = [{ user: { id: 'drv', username: 'New Kid' }, roles: ['other'] }];
    const team = rulesTeams().find((t) => t.league === 'L2' && t.ok)!.name;
    const d = withDiscord();
    const res: any = await handle(slash('sign', manager, { driver: 'drv', team, role: 'reserve' }, { drv: 'New Kid' }), d);
    if (!res.data.components) throw new Error(res.data.content);
    const pid = pidOf(res);
    await handle(press(`acc:${pid}`, member('drv', [])), d);
    await handle(press(`app:${pid}`, board), d);
    await Promise.all(work);
    expect(guild[0].roles.sort()).toEqual(['other', 'r2', 'rr']);
    expect(JSON.stringify(edits.at(-1))).toContain('Added League 2, Reserve');

    work = [];
    const rel: any = await handle(slash('release', manager, { team, reason: 'Mutual agreement', by: 'mutual', driver: 'drv' }, { drv: 'New Kid' }), d);
    await handle(press(`app:${pidOf(rel)}`, board), d);
    await Promise.all(work);
    expect(guild[0].roles).toEqual(['other']);
  });

  function rulesTeams() {
    const r = require('../src/data/contract-rules.json');
    return r.teams.map((t: any) => {
      const live = doc.contracts.filter((c) => c.team === t.name && c.status === 'active' && c.role === 'reserve' && !c.fromSeason);
      return { ...t, ok: live.length < 3 };
    });
  }
});

describe('Joao Contracts: role matching', () => {
  it('never lists a member as uncontracted when a contract could be theirs', async () => {
    const { plan } = await import('../contracts-bot/src/roles');
    const c = { ...(seed as any).contracts.find((x: any) => x.status === 'active' && x.role === 'main' && !x.rounds), discordId: undefined };
    const members = [
      { user: { id: '1', username: 'a', global_name: c.driver }, roles: ['rd'] },
      { user: { id: '2', username: 'b', global_name: c.driver }, roles: ['rd'] },
    ];
    const p = plan([c], members, { main: 'rd' }, '2026-12-21', [], 5);
    expect(p.ambiguous.length).toBe(1);
    expect(p.uncontracted.length).toBe(0);
  });

  it('matches 470 members against every contract quickly', async () => {
    const { plan } = await import('../contracts-bot/src/roles');
    const members = Array.from({ length: 470 }, (_, k) => ({ user: { id: String(k), username: `user${k}`, global_name: `Some Person ${k}` }, nick: `Nick Name #${k} 🇬🇧`, roles: ['rd'] }));
    const t = performance.now();
    plan((seed as any).contracts, members, { main: 'rd' }, '2026-12-21', [], 5, (seed as any).aliases);
    expect(performance.now() - t).toBeLessThan(150);
  });
});

describe('Joao Contracts: managers keep their league role', () => {
  it('tidy leaves a manager\'s league role but takes Driver', async () => {
    const { plan } = await import('../contracts-bot/src/roles');
    const members = [{ user: { id: '9', username: 'boss', global_name: 'Team Boss Person' }, roles: ['r2', 'rd', 'mgr'] }];
    const p = plan([], members, { L2: 'r2', main: 'rd' }, '2026-12-21', [], 5, {}, ['mgr']);
    expect(p.uncontracted).toHaveLength(1);
    expect(p.uncontracted[0].roles).toEqual(['main']);
  });
});

describe('Joao Contracts: signings channel only', () => {
  it('refuses /sign outside the signings channel, even for the board', async () => {
    const i = slash('sign', member('mano', [BOARD]), { driver: 'x', team: 'Clark 7 Motorsport', role: 'reserve' }, { x: 'Someone' });
    i.channel = { id: 'c2', name: 'moderator-only' };
    const res: any = await handle(i, deps());
    expect(res.data.content).toContain('only be made in the #signings channel');
  });
});

describe('Joao Contracts: /squad', () => {
  it('lists a team with seat counts, for anyone', async () => {
    const team = (seed as any).contracts.find((c: any) => c.status === 'active' && c.role === 'main' && !c.fromSeason).team;
    const res: any = await handle(slash('squad', member('anyone', []), { team }), deps());
    expect(res.data.content).toMatch(/Main drivers \d\/2/);
    expect(res.data.content).toMatch(/Reserves \d\/3/);
  });
});

describe('Joao Contracts: transfer round-up', () => {
  it('lists one day of moves without rumours, and posts once', async () => {
    const { roundupLines, roundupMessages, postRoundup, movesTo } = await import('../contracts-bot/src/bot');
    const day = (seed as any).contracts.find((c: any) => c.status === 'active' && c.signed).signed;
    const lines = roundupLines(doc as any, day);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join('\n')).not.toMatch(/rumour/i);
    const msgs = roundupMessages(movesTo(doc as any, day), day, 'https://afoleague.uk');
    expect(msgs[0]).toMatch(/^\*\*Transfer round-up: week to /);
    expect(msgs.every((m) => m.length <= 2000)).toBe(true);
    for (const l of lines) expect(msgs.join('\n')).toContain(`• ${l}`);
    const posts: any[] = [];
    const d = { ...deps(), discord: { post: async (_c: string, b: any) => void posts.push(b) } } as any;
    expect(await postRoundup(d, day)).toMatch(/Posted/);
    expect(posts[0].allowed_mentions).toEqual({ parse: [] });
    expect(await postRoundup(d, '2001-01-01')).toMatch(/nothing was posted/);
  });
  it('posts by itself on Sundays only, once, without repeating daily round-ups, and catches a late approval', async () => {
    const { weeklyRoundup } = await import('../contracts-bot/src/bot');
    const c = (driver: string, signed: string, more: any = {}) => ({ id: driver, driver, team: 'KV Group', league: 'L1', role: 'reserve', signed, until: 5, clause: null, status: 'active', ...more });
    const kv = new Map([['roundup:2026-12-22', 'x']]), posts: string[] = [];
    let contracts = [c('Before Weekly', '2026-12-19'), c('Already Out', '2026-12-22'), c('Thu Signing', '2026-12-24'), c('Sun Signing', '2026-12-27'), c('Only Rumoured', '2026-12-26', { status: 'rumoured' }), c('Next Week', '2026-12-28')];
    const d = { ...deps(), kv: { get: async (k: string) => kv.get(k) ?? null, put: async (k: string, v: string) => void kv.set(k, v), delete: async () => {} },
      github: { read: async () => ({ doc: { season: 5, aliases: {}, contracts }, sha: '' }) }, discord: { post: async (_c: string, b: any) => void posts.push(b.content) } } as any;
    for (const day of ['2026-12-24', '2026-12-25', '2026-12-26']) expect(await weeklyRoundup(d, day)).toMatch(/Sundays/);
    expect(await weeklyRoundup(d, '2026-12-27')).toMatch(/2 moves/);
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatch(/^\*\*Transfer round-up: week to Sunday 27 December\*\*\n\n\*\*Thursday 24 December\*\*\n• .*Thu Signing[\s\S]*\*\*Sunday 27 December\*\*\n• .*Sun Signing/);
    expect(await weeklyRoundup(d, '2026-12-27')).toMatch(/No new moves/);
    contracts = [...contracts, c('Late Approval', '2026-12-26')];
    await weeklyRoundup(d, '2027-01-03');
    expect(posts).toHaveLength(2);
    expect(posts[1]).toContain('Late Approval'); expect(posts[1]).toContain('Next Week'); expect(posts[1]).not.toContain('Sun Signing');
  });
  it('splits a busy week into messages Discord accepts', async () => {
    const { roundupMessages } = await import('../contracts-bot/src/bot');
    const moves = ['2026-12-21', '2026-12-22'].map((day) => ({ day, lines: Array.from({ length: 40 }, (_, k) => `**Some Racing Team** sign **Driver Number ${k}** as a main driver`) }));
    const msgs = roundupMessages(moves, '2026-12-27', 'https://afoleague.uk');
    expect(msgs.length).toBeGreaterThan(1); expect(msgs.every((m) => m.length <= 2000)).toBe(true);
    expect(msgs.join('').match(/• /g)).toHaveLength(80); expect(msgs.every((m) => /^\*\*Transfer round-up/.test(m))).toBe(true);
  });
});

describe('Joao Contracts: Worker config', () => {
  it('keeps the KV binding at the top level of wrangler.toml (not swallowed by a [table])', async () => {
    const { readFileSync } = await import('node:fs');
    const toml = readFileSync(new URL('../contracts-bot/wrangler.toml', import.meta.url), 'utf8');
    const firstTable = toml.search(/^\[[^\]]+\]\s*$/m);
    const kv = toml.search(/^kv_namespaces\s*=/m);
    expect(kv).toBeGreaterThan(-1);
    expect(kv).toBeLessThan(firstTable);
  });

  it('records who ended a contract, and blocks a League 1 signing past the 5-round limit using the results feed', async () => {
    const manager = member('mgr', [MANAGER]), board = member('mano', [BOARD]);
    const d = deps('2026-12-21T12:00:00Z');
    const rel: any = await handle(slash('release', manager, { driver: 'mg', team: 'Mantis GP', reason: 'Wants to move', by: 'driver' }, { mg: 'Matt Gringo' }), d);
    expect(JSON.stringify(rel.data.embeds)).toMatch(/counts as breaking the contract/);
    await handle(press(`app:${pidOf(rel)}`, board), d);
    await Promise.all(work);
    expect(doc.contracts.find((c) => c.driver === 'Matt Gringo')).toMatchObject({ endedBy: 'driver', endReason: "Left at the driver's request: Wants to move" });

    const l2main = doc.contracts.find((c) => c.league === 'L2' && c.role === 'main' && c.status === 'active' && !c.rounds)!;
    const fed: Deps = { ...deps('2026-12-21T12:00:00Z'), starts: async () => [1, 2, 3, 4, 5].map((round) => ({ league: 'L1' as const, round, driver: l2main.driver })) };
    const s: any = await handle(slash('sign', manager, { driver: 'x9', team: 'Banked GP', role: 'reserve', until: 5, name: l2main.driver }, { x9: l2main.driver }), fed);
    expect(s.data.content).toMatch(/already raced 5 League 1 rounds/);
  });
});
