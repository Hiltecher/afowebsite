// Joao Contracts: the AFO contracts bot. All Discord logic lives here, with storage and network passed in,
// so tests can drive it without Discord, GitHub or Cloudflare (tests/contracts-bot.test.ts).
//
// Flow for every move:  Manager proposes (/sign, /release, /move)  ->  driver accepts (signings only)  ->  board approves
//   -> the bot re-checks the rules against the latest contracts.json, commits it to GitHub, and Cloudflare Pages rebuilds afoleague.uk.
import { check, cleanName, formatContract, inForce, norm, roleOn, samePerson, type Contract, type Proposal, type Race, type Role, type Rules } from '../../src/lib/contract-rules';
import rulesJson from '../../src/data/contract-rules.json';
import season from '../../src/data/season5.json';

export const rules = rulesJson as unknown as Rules;
export const races: Race[] = (season.calendar as any[]).filter((c) => c.type === 'race').map((c) => ({ round: c.round, date: c.date, track: c.track }));
const colors = season.teamColors as Record<string, string>;
const display = (season as any).displayNames as Record<string, string>;
const teamName = (t: string) => display[t] ?? t;
const colour = (t: string) => parseInt((colors[teamName(t)] ?? colors[t] ?? '#ff0000').replace('#', ''), 16);

export type ContractsDoc = { season: number; updated: string; aliases: Record<string, string[]>; contracts: Contract[]; [k: string]: unknown };
export type Pending = {
  id: string;
  proposal: Proposal;
  by: string;                 // Discord id of the manager who proposed it
  driverId?: string;          // Discord id of the driver who must accept (signings)
  stage: 'driver' | 'board';
  /** One line describing the move, shown on the card. */
  summary: string;
  created: string;
};
export type Deps = {
  kv: { get(key: string): Promise<string | null>; put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>; delete(key: string): Promise<void> };
  github: { read(): Promise<{ doc: ContractsDoc; sha: string }>; write(doc: ContractsDoc, sha: string, message: string): Promise<void> };
  editOriginal(token: string, body: unknown): Promise<void>;
  defer(work: Promise<unknown>): void;
  now(): Date;
  /** managerRoleIds: roles allowed to propose moves. boardRoleIds: extra board roles; members with Administrator or Manage Server are always board. */
  config: { managerRoleIds: string[]; boardRoleIds: string[]; siteUrl: string };
};

// ---------- Discord shapes (only what we use) ----------
type User = { id: string; username: string; global_name?: string | null };
type Member = { user: User; nick?: string | null; roles: string[]; permissions?: string };
type Option = { name: string; type: number; value?: string | number | boolean; focused?: boolean; options?: Option[] };
export type Interaction = {
  type: number; token: string; guild_id?: string;
  member?: Member;
  data?: { name?: string; options?: Option[]; custom_id?: string; resolved?: { users?: Record<string, User>; members?: Record<string, Omit<Member, 'user'>> } };
  message?: { id: string };
};

const EPHEMERAL = 64;
const reply = (content: string, ephemeral = true) => ({ type: 4, data: { content, flags: ephemeral ? EPHEMERAL : 0, allowed_mentions: { parse: [] } } });
const opts = (i: Interaction) => Object.fromEntries((i.data?.options ?? []).map((o) => [o.name, o.value])) as Record<string, any>;
const ADMINISTRATOR = 1n << 3n, MANAGE_GUILD = 1n << 5n;
const isBoard = (m: Member | undefined, d: Deps) => {
  if (!m) return false;
  const perms = BigInt(m.permissions ?? '0');
  return (perms & ADMINISTRATOR) !== 0n || (perms & MANAGE_GUILD) !== 0n || m.roles.some((r) => d.config.boardRoleIds.includes(r));
};
const isManager = (m: Member | undefined, d: Deps) => !!m && (m.roles.some((r) => d.config.managerRoleIds.includes(r)) || isBoard(m, d));
const today = (d: Deps) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(d.now());
const leagueOf = (team: string) => rules.teams.find((t) => t.name === team)?.league;
const nameOf = (i: Interaction, userId: string, override?: string) => {
  if (override?.trim()) return override.trim();
  const m = i.data?.resolved?.members?.[userId];
  const u = i.data?.resolved?.users?.[userId];
  return cleanName(m?.nick || u?.global_name || u?.username || '') || 'Unknown driver';
};
const newId = () => Math.random().toString(36).slice(2, 10);
const termText = (c: Pick<Contract, 'rounds' | 'until' | 'fromSeason'>) => c.rounds?.length ? `Round ${c.rounds.join(', ')}`
  : c.fromSeason && c.fromSeason !== c.until ? `Seasons ${c.fromSeason} to ${c.until}`
  : c.fromSeason ? `Season ${c.fromSeason}` : `End of Season ${c.until}`;

function card(p: Pending, title: string, footer: string, extra: { name: string; value: string }[] = []) {
  if (p.proposal.kind === 'sign') {
    const c = p.proposal.contract;
    return {
      title, color: colour(c.team), description: p.summary,
      fields: [
        { name: 'Driver', value: `${c.driver}${p.driverId ? ` (<@${p.driverId}>)` : ''}`, inline: true },
        { name: 'Team', value: teamName(c.team), inline: true },
        { name: 'Role', value: c.role === 'loan' ? `Loan from ${c.loanFrom}` : c.role, inline: true },
        { name: 'Term', value: termText(c), inline: true },
        { name: 'Release clause', value: c.clause || 'none', inline: true },
        { name: 'Proposed by', value: `<@${p.by}>`, inline: true },
        ...extra,
      ],
      footer: { text: footer },
    };
  }
  return { title, color: 0xff0000, description: p.summary, fields: [{ name: 'Proposed by', value: `<@${p.by}>`, inline: true }, ...extra], footer: { text: footer } };
}
const buttons = (pid: string, stage: Pending['stage']) => [{
  type: 1, components: stage === 'driver'
    ? [{ type: 2, style: 3, label: 'Accept', custom_id: `acc:${pid}` }, { type: 2, style: 4, label: 'Decline', custom_id: `dec:${pid}` }, { type: 2, style: 2, label: 'Withdraw', custom_id: `wd:${pid}` }]
    : [{ type: 2, style: 3, label: 'Approve (board)', custom_id: `app:${pid}` }, { type: 2, style: 4, label: 'Reject (board)', custom_id: `rej:${pid}` }, { type: 2, style: 2, label: 'Withdraw', custom_id: `wd:${pid}` }],
}];
const verdictLines = (v: { errors: string[]; warnings: string[] }) => [...v.errors.map((e) => `• ${e}`), ...v.warnings.map((w) => `⚠️ ${w}`)].join('\n');

async function save(d: Deps, p: Pending) { await d.kv.put(`p:${p.id}`, JSON.stringify(p), { expirationTtl: 60 * 60 * 24 * 14 }); }
async function load(d: Deps, id: string) { const s = await d.kv.get(`p:${id}`); return s ? (JSON.parse(s) as Pending) : null; }

/** Find the driver's in-force contract with a team, by Discord id or name. */
function findContract(doc: ContractsDoc, team: string, who: { driver: string; discordId?: string }, date: string) {
  return doc.contracts.find((c) => c.team === team && inForce(c, date, races, doc.season)
    && (samePerson(c, who, doc.aliases) || (!!who.discordId && c.discordId === who.discordId)));
}

// ---------- entry point ----------
export async function handle(i: Interaction, d: Deps): Promise<unknown> {
  if (i.type === 1) return { type: 1 }; // PING
  if (i.type === 4) return autocomplete(i, d);
  if (i.type === 2) return command(i, d);
  if (i.type === 3) return button(i, d);
  return reply('Unsupported interaction.');
}

async function autocomplete(i: Interaction, d: Deps) {
  const focused = (i.data?.options ?? []).find((o) => o.focused);
  const q = norm(String(focused?.value ?? ''));
  if (focused?.name === 'name') {
    // Drivers on record, so managers can pick someone who has left the server.
    const team = String(opts(i).team ?? '');
    const { doc } = await d.github.read();
    const date = today(d);
    const seen = new Set<string>();
    const out: { name: string; value: string }[] = [];
    for (const c of doc.contracts) {
      if (team && c.team !== team) continue;
      if (i.data?.name !== 'contract' && !inForce(c, date, races, doc.season)) continue;
      if (!norm(c.driver).includes(q) || seen.has(c.driver)) continue;
      seen.add(c.driver);
      out.push({ name: `${c.driver} (${teamName(c.team)})`.slice(0, 100), value: c.driver });
    }
    return { type: 8, data: { choices: out.sort((a, b) => a.name.localeCompare(b.name)).slice(0, 25) } };
  }
  const choices = rules.teams.filter((t) => norm(t.name).includes(q)).slice(0, 25).map((t) => ({ name: `${teamName(t.name)} (${t.league})`, value: t.name }));
  return { type: 8, data: { choices } };
}

async function command(i: Interaction, d: Deps) {
  const name = i.data?.name;
  const o = opts(i);
  const date = today(d);

  if (name === 'contract') {
    const { doc } = await d.github.read();
    const userId = o.driver as string | undefined;
    if (!userId && !o.name) return reply('Pick a driver, or type their name in the name option.');
    const who = { driver: nameOf(i, userId ?? '', o.name), discordId: userId };
    const mine = doc.contracts.filter((c) => samePerson(c, who, doc.aliases) || (userId && c.discordId === userId));
    if (!mine.length) return reply(`No contracts on record for ${who.driver}.`);
    const lines = mine.sort((a, b) => (a.signed < b.signed ? 1 : -1)).map((c) => {
      const state = c.status === 'rumoured' ? 'rumoured' : c.status !== 'ended' && (c.fromSeason ?? doc.season) > doc.season ? `signed for Season ${c.fromSeason}` : inForce(c, date, races, doc.season) ? 'in force' : c.status === 'ended' ? `ended ${c.ended}` : 'finished';
      return `• \`${c.id}\` **${teamName(c.team)}**, ${roleOn(c, date)}, ${termText(c)}, release clause: ${c.clause ?? 'none'} (${state})${c.gardeningLeave?.length ? `, sits out R${c.gardeningLeave.join(', R')}` : ''}`;
    });
    return reply(`**${who.driver}**\n${lines.join('\n')}\n${d.config.siteUrl}/transfers`);
  }

  if (!isManager(i.member, d)) return reply('Only team managers and the board can propose contract moves.');
  const by = i.member!.user.id;

  if (name === 'sign') {
    const team = String(o.team ?? '');
    const league = leagueOf(team);
    if (!league) return reply(`"${team}" is not a registered team. Pick one from the list.`);
    const role = o.role as Role;
    const driverId = String(o.driver);
    const starts = o.starts ? Number(o.starts) : undefined;
    const contract: Proposal & { kind: 'sign' } = {
      kind: 'sign',
      contract: {
        driver: nameOf(i, driverId, o.name), discordId: driverId, team, league, role, signed: date,
        ...(role === 'one-off' || (role === 'loan' && o.round) ? { rounds: [Number(o.round)] } : { until: Number(o.until ?? 5) }),
        clause: (o.clause as string | undefined)?.trim() || null,
        ...(role === 'loan' ? { loanFrom: o.loan_from as string } : {}),
      },
    };
    const { doc } = await d.github.read();
    const c0 = contract.contract;
    let extension = false;
    if (starts && starts > doc.season) {
      c0.fromSeason = starts;
      if (!o.until) c0.until = starts;
    } else if (!c0.rounds) {
      // Signing a driver you already have for longer = an extension: a new contract from the season after the current one ends.
      const here = doc.contracts.find((c) => c.team === team && !c.rounds?.length && inForce(c, date, races, doc.season)
        && (samePerson(c, c0, doc.aliases) || c.discordId === driverId));
      const ends = here?.until ?? doc.season;
      if (here && (c0.until ?? 0) > ends) { c0.fromSeason = ends + 1; extension = true; }
    }
    const v = check(contract, doc.contracts, rules, races, doc.season, doc.aliases);
    if (!v.ok) return reply(`This signing can't go ahead:\n${verdictLines(v)}`);
    const p: Pending = { id: newId(), proposal: contract, by, driverId, stage: 'driver', created: date, summary: formatContract(contract.contract, doc.season) };
    await save(d, p);
    return {
      type: 4, data: {
        content: `<@${driverId}>, ${teamName(team)} want to ${extension ? 'extend your contract' : c0.fromSeason ? `sign you for Season ${c0.fromSeason}` : 'sign you'}. Press **Accept** to agree. Your acceptance is your proof of consent (9.1) and sets the signing date.`,
        embeds: [card(p, extension ? 'Proposed extension' : 'Proposed signing', 'Step 1 of 2: waiting for the driver', v.warnings.length ? [{ name: 'Notes', value: verdictLines(v) }] : [])],
        components: buttons(p.id, 'driver'), allowed_mentions: { users: [driverId] },
      },
    };
  }

  if (name === 'release' || name === 'move') {
    const team = String(o.team ?? '');
    const driverId = o.driver ? String(o.driver) : undefined;
    if (!driverId && !o.name) return reply('Pick the driver, or choose their name from the name option (for drivers who have left the server).');
    const { doc } = await d.github.read();
    const who = { driver: nameOf(i, driverId ?? '', o.name), discordId: driverId };
    const c = findContract(doc, team, who, date);
    if (!c) return reply(`${who.driver} has no contract in force with ${teamName(team)}. If the name on record differs, add it with the name option.`);
    const proposal: Proposal = name === 'release'
      ? { kind: 'release', contractId: c.id, date, reason: String(o.reason ?? 'Mutual agreement'), byTeam: o.by === 'team' }
      : { kind: 'move', contractId: c.id, date, role: o.role as Role };
    const v = check(proposal, doc.contracts, rules, races, doc.season, doc.aliases);
    if (!v.ok) return reply(`This can't go ahead:\n${verdictLines(v)}`);
    const summary = proposal.kind === 'release'
      ? `${teamName(c.team)} release ${c.driver}. Reason: ${proposal.reason}.`
      : `${teamName(c.team)} move ${c.driver} to ${(proposal as any).role} driver.`;
    const p: Pending = { id: newId(), proposal, by, stage: 'board', created: date, summary };
    await save(d, p);
    return { type: 4, data: { embeds: [card(p, name === 'release' ? 'Proposed release' : 'Proposed role change', 'Waiting for the board')], components: buttons(p.id, 'board'), allowed_mentions: { parse: [] } } };
  }

  if (name === 'ruling') {
    if (!isBoard(i.member, d)) return reply('Only the board can make rulings.');
    const id = String(o.contract_id ?? '');
    const decision = String(o.decision);
    d.defer((async () => {
      const msg = await commit(d, `Contracts: board ruling on ${id} (${decision})`, (doc) => {
        const c = doc.contracts.find((x) => x.id === id);
        if (!c) throw new Error(`No contract ${id}.`);
        if (decision === 'confirm') { c.status = 'active'; delete c.note; }
        else { c.status = 'ended'; c.ended = date; c.endReason = String(o.note ?? 'Voided by the board'); delete c.note; }
        c.approvedBy = i.member!.user.username;
        return `${c.driver} / ${teamName(c.team)}: ${decision === 'confirm' ? 'confirmed' : 'voided'}.`;
      });
      await d.editOriginal(i.token, { content: msg });
    })());
    return { type: 5, data: { flags: EPHEMERAL } };
  }

  return reply('Unknown command.');
}

async function button(i: Interaction, d: Deps) {
  const [action, pid] = String(i.data?.custom_id ?? '').split(':');
  const p = await load(d, pid);
  if (!p) return { type: 7, data: { content: 'This proposal has expired or was already settled.', components: [] } };
  const user = i.member?.user.id ?? '';

  if (action === 'wd') {
    if (user !== p.by && !isBoard(i.member, d)) return reply('Only the manager who proposed this (or the board) can withdraw it.');
    await d.kv.delete(`p:${pid}`);
    return { type: 7, data: { embeds: [card(p, 'Withdrawn', `Withdrawn by ${i.member?.user.username}`)], components: [] } };
  }

  if (action === 'acc' || action === 'dec') {
    if (p.stage !== 'driver' || user !== p.driverId) return reply('Only the driver being signed can answer this.');
    if (action === 'dec') {
      await d.kv.delete(`p:${pid}`);
      return { type: 7, data: { content: '', embeds: [card(p, 'Declined', 'The driver declined')], components: [] } };
    }
    if (p.proposal.kind === 'sign') p.proposal.contract.signed = today(d); // consent date (3.7.3)
    p.stage = 'board';
    await save(d, p);
    return { type: 7, data: { content: '', embeds: [card(p, 'Accepted by the driver', 'Step 2 of 2: waiting for the board')], components: buttons(pid, 'board') } };
  }

  if (action === 'app' || action === 'rej') {
    if (p.stage !== 'board') return reply('The driver has not accepted yet.');
    if (!isBoard(i.member, d)) return reply('Only the board can approve or reject moves.');
    if (action === 'rej') {
      await d.kv.delete(`p:${pid}`);
      return { type: 7, data: { embeds: [card(p, 'Rejected by the board', `Rejected by ${i.member?.user.username}`)], components: [] } };
    }
    const approver = i.member!.user.username;
    d.defer((async () => {
      try {
        let leave: number[] | undefined;
        await commit(d, '', (doc) => {
          const v = check(p.proposal, doc.contracts, rules, races, doc.season, doc.aliases);
          if (!v.ok) throw new Error(verdictLines(v));
          const n = Math.max(0, ...doc.contracts.map((c) => Number(c.id.split('-')[1]) || 0)) + 1;
          if (p.proposal.kind === 'sign') {
            const c: Contract = { id: `s${doc.season}-${String(n).padStart(3, '0')}`, ...p.proposal.contract, status: 'active', approvedBy: approver };
            if (v.gardeningLeave) c.gardeningLeave = leave = v.gardeningLeave;
            doc.contracts.push(c);
            return `Contracts: ${teamName(c.team)} sign ${c.driver} (${c.role}), approved by ${approver}`;
          }
          const c = doc.contracts.find((x) => x.id === (p.proposal as any).contractId)!;
          if (p.proposal.kind === 'release') {
            c.status = 'ended'; c.ended = p.proposal.date;
            c.endReason = p.proposal.byTeam ? `Released by the team: ${p.proposal.reason}` : p.proposal.reason;
            return `Contracts: ${c.driver} leaves ${teamName(c.team)}, approved by ${approver}`;
          }
          c.moves = [...(c.moves ?? []), { date: p.proposal.date, role: p.proposal.role }];
          return `Contracts: ${teamName(c.team)} move ${c.driver} to ${p.proposal.role}, approved by ${approver}`;
        });
        await d.kv.delete(`p:${pid}`);
        const extra = leave ? [{ name: 'Sparks Law', value: `Gardening leave: must sit out Round ${leave.join(', ')}.` }] : [];
        await d.editOriginal(i.token, { embeds: [card(p, '✅ Official', `Approved by ${approver}. On ${d.config.siteUrl.replace(/^https?:\/\//, '')}/transfers within a few minutes.`, extra)], components: [] });
      } catch (e: any) {
        await d.editOriginal(i.token, { embeds: [card(p, 'Blocked when approving', 'Nothing was recorded. Fix the problem and propose again.', [{ name: 'Why', value: String(e?.message ?? e).slice(0, 1000) }])], components: buttons(pid, 'board') });
      }
    })());
    return { type: 6 }; // deferred update: the message is edited when GitHub has the change
  }
  return reply('Unknown button.');
}

/** Read contracts.json, apply a change, write it back. Retries once if someone else wrote in between. */
async function commit(d: Deps, message: string, change: (doc: ContractsDoc) => string): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    const { doc, sha } = await d.github.read();
    const msg = change(doc);
    doc.updated = today(d);
    try {
      await d.github.write(doc, sha, message || msg);
      return msg;
    } catch (e: any) {
      if (attempt === 0 && /409|conflict|does not match/i.test(String(e?.message))) continue;
      throw e;
    }
  }
}
