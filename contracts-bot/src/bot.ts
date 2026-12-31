// Joao Contracts: the AFO contracts bot. All Discord logic lives here, with storage and network passed in,
// so tests can drive it without Discord, GitHub or Cloudflare (tests/contracts-bot.test.ts).
//
// Flow for every move:  Manager proposes (/sign, /release, /move)  ->  driver accepts (signings only)  ->  board approves
//   -> the bot re-checks the rules against the latest contracts.json, commits it to GitHub, and Cloudflare Pages rebuilds afoleague.uk.
import { commitTo, fitReply, guard, Half, inTime, later, options, pages, plainly, Say, trouble, forOne } from './answer';
import { check, cleanName, formatContract, inForce, inLeagueTwo, isOldNews, leagueOneRounds, norm, raceOnOrAfter, roleOn, samePerson, type Contract, type EndedBy, type Proposal, type Race, type Role, type Rules, type Start } from '../../src/lib/contract-rules';
import rulesJson from '../../src/data/contract-rules.json';
import { candidates, displayNames, earned, keptLeagues, plan, roleIds, withManaged, ROLE_LABEL, type GuildMember, type RoleIds, type RoleKey } from './roles';
import season from '../../src/data/season5.json';
import { LINEUP_COMMANDS, lineupAutocomplete, lineupButton, lineupCommand } from './lineups';
import { JOIN_BUTTONS, JOIN_COMMANDS, joinButton, joinCommand, joinModal } from './join';
import type { DriversDoc, SheetDriver } from '../../src/lib/driver-rules';
import { HELMET_BUTTONS, helmetButton, helmetModal } from './helmets';
import { garageAutocomplete, LIVERY_BUTTONS, LIVERY_COMMANDS, liveryButton, liveryCommand, liveryModal } from './liveries';
import type { Bucket } from './garage';
import type { GarageDoc } from '../../src/lib/garage';
import { RACEWEEK_COMMANDS, raceweekButton, raceweekCommand } from './raceweek';
import { MESSAGE_BUTTONS, messages } from './messages';
import { SERVER_BUTTONS, SERVER_COMMANDS, serverButton, serverCommand } from './server';
import type { ServerClient } from './emperor';
import { MARKET_COMMANDS, marketButton, marketCommand } from './market-discord';
import { MANAGER_COMMANDS, managerButton, managerCommand, managesAny, notTheirs, teamsFor } from './managers';
import type { LineupsDoc } from '../../src/lib/lineup-rules';
import type { RosterEntry } from '../../src/lib/roster';

export const rules = rulesJson as unknown as Rules;
export const races: Race[] = (season.calendar as any[]).filter((c) => c.type === 'race').map((c) => ({ round: c.round, date: c.date, track: c.track }));
const colors = season.teamColors as Record<string, string>;
const display = (season as any).displayNames as Record<string, string>;
export const teamName = (t: string) => display[t] ?? t;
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
  kv: { get(key: string): Promise<string | null>; put(key: string, value: string, opts?: { expirationTtl?: number }): Promise<void>; delete(key: string): Promise<void>; list?(prefix: string): Promise<string[]>;
    /** Files, for the cars' shapes. */ getBytes?(key: string): Promise<ArrayBuffer | null>; putBytes?(key: string, value: ArrayBuffer): Promise<void> };
  github: { read(): Promise<{ doc: ContractsDoc; sha: string }>; write(doc: ContractsDoc, sha: string, message: string): Promise<void> };
  /** Race lineups (src/data/lineups.json) and the Driver Roster tab, for /lineup and /entrylist (lineups.ts). */
  lineups?: { read(): Promise<{ doc: LineupsDoc; sha: string }>; write(doc: LineupsDoc, sha: string, message: string): Promise<void> };
  /** The race servers' websites, for sending lineups to them (server.ts). */
  server?: ServerClient;
  /** The hidden test championships, for trying skins out (server-skins.ts). */
  serverCopy?: ServerClient;
  /** This league's YouTube stream for a round, once it is on the channel. */
  stream?: (round: number, league: 'L1' | 'L2') => Promise<string | null>;
  /** Signed-up drivers (src/data/drivers.json), everyone in the entry sheets, and Steam profile lookups, for join.ts. */
  drivers?: { read(): Promise<{ doc: DriversDoc; sha: string }>; write(doc: DriversDoc, sha: string, message: string): Promise<void> };
  /** The Garage (src/data/garage.json), the bucket its skins are in, and the key that signs upload links, for liveries.ts. */
  garage?: { read(): Promise<{ doc: GarageDoc; sha: string }>; write(doc: GarageDoc, sha: string, message: string): Promise<void> };
  bucket?: Bucket;
  secret?: string;
  /** Paddock Market (market.ts). Missing while it is switched off. */
  /** Whether somebody gets the Motorhome's private messages, after changing it if `on` is given. */
  messages?: (user: string, on?: boolean) => Promise<boolean>;
  market?: (ask: { op: string; [k: string]: unknown }) => Promise<any>;
  entries?: () => Promise<SheetDriver[] | null>;
  steam?: (p: { id: string } | { vanity: string }) => Promise<{ id: string; name: string } | 'none' | null>;
  roster?: () => Promise<RosterEntry[] | null>;
  /** Fill in the answer to a command. Gives back Discord's reason if it turns it down. */
  editOriginal(token: string, body: unknown): Promise<string | void>;
  /** A line in #logs about the command being answered. Not there for timed jobs. */
  note?(why: string): Promise<void>;
  defer(work: Promise<unknown>): void;
  now(): Date;
  /** managerRoleIds: roles allowed to propose moves. boardRoleIds: extra board roles; members with Administrator or Manage Server are always board. */
  config: { managerRoleIds: string[]; boardRoleIds: string[]; adminRoleIds?: string[]; managerRoleName?: string; memberRoleName?: string; registrationChannel?: string; siteUrl: string; signingsChannel?: string; newsChannel?: string };
  /** Who started which round in each league (Results tabs), for the 5-round League 1 limit (3.9.3). Null if unreadable. */
  starts?: (timeoutMs?: number) => Promise<Start[] | null>;
  /** Server access for role housekeeping. Optional so tests and older setups still run without it. */
  discord?: {
    roles(): Promise<{ id: string; name: string }[]>;
    members(): Promise<GuildMember[]>;
    member(userId: string): Promise<GuildMember | null>;
    setRoles(userId: string, roles: string[], reason: string): Promise<void>;
    followup(token: string, body: unknown): Promise<void>;
    /** Post a message in the channel with this name (no pings). */
    post(channelName: string, body: unknown): Promise<void>;
    /** Open a post in a forum channel (or a message in a text channel) and return where it is. */
    open(channelName: string, title: string, body: unknown): Promise<{ channel: string; message: string }>;
    edit(channel: string, message: string, body: unknown): Promise<void>;
    send(channel: string, body: unknown): Promise<void>;
    /** Delete a forum post this bot has just opened by mistake. */
    remove(channel: string): Promise<void>;
    addRole(userId: string, roleId: string, reason: string): Promise<void>;
    /** Change what somebody is called on the server. */
    nick(userId: string, name: string, reason: string): Promise<void>;
    channelId(name: string): Promise<string | null>;
    /** The server's own emojis. */
    emojis?(): Promise<{ id: string; name: string; animated?: boolean; available?: boolean }[]>;
    /** Private message. Fails if they don't accept messages from the server. */
    dm(userId: string, body: unknown): Promise<void>;
    react(channel: string, message: string, emoji: string): Promise<void>;
    /** Rename a forum post this bot opened. */
    rename(channel: string, name: string): Promise<void>;
  };
};
const roleNames = (rulesJson as any).discordRoles as Record<RoleKey, string>;

// ---------- Discord shapes (only what we use) ----------
type User = { id: string; username: string; global_name?: string | null };
type Member = { user: User; nick?: string | null; roles: string[]; permissions?: string };
type Option = { name: string; type: number; value?: string | number | boolean; focused?: boolean; options?: Option[] };
export type Interaction = {
  type: number; token: string; guild_id?: string;
  channel?: { id: string; name?: string };
  member?: Member; /** In a private chat there is no member, only a user. */ user?: User;
  data?: { name?: string; options?: Option[]; custom_id?: string; resolved?: { users?: Record<string, User>; members?: Record<string, Omit<Member, 'user'>> } };
  message?: { id: string };
};

const EPHEMERAL = 64;
export const reply = (content: string, ephemeral = true) => ({ type: 4, data: { content, flags: ephemeral ? EPHEMERAL : 0, allowed_mentions: { parse: [] } } });
export const opts = (i: Interaction) => Object.fromEntries((i.data?.options ?? []).map((o) => [o.name, o.value])) as Record<string, any>;
const ADMINISTRATOR = 1n << 3n, MANAGE_GUILD = 1n << 5n;
export const isBoard = (m: Member | undefined, d: Deps) => {
  if (!m) return false;
  const perms = BigInt(m.permissions ?? '0');
  return (perms & ADMINISTRATOR) !== 0n || (perms & MANAGE_GUILD) !== 0n || m.roles.some((r) => d.config.boardRoleIds.includes(r));
};
/** Administrators settle contract moves: the Administrator permission, or a role named in ADMIN_ROLE_NAME. */
export const isAdmin = (m: Member | undefined, d: Deps) => !!m
  && ((BigInt(m.permissions ?? '0') & ADMINISTRATOR) !== 0n || m.roles.some((r) => (d.config.adminRoleIds ?? []).includes(r)));
export const isManager = (m: Member | undefined, d: Deps) => !!m && (m.roles.some((r) => d.config.managerRoleIds.includes(r)) || isBoard(m, d));
export const today = (d: Deps) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(d.now());
export const leagueOf = (team: string) => rules.teams.find((t) => t.name === team)?.league;
export const nameOf = (i: Interaction, userId: string, override?: string) => {
  if (override?.trim()) return override.trim();
  const m = i.data?.resolved?.members?.[userId];
  const u = i.data?.resolved?.users?.[userId];
  return cleanName(m?.nick || u?.global_name || u?.username || '') || 'Unknown driver';
};
export const newId = () => Math.random().toString(36).slice(2, 10);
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
    : [{ type: 2, style: 3, label: 'Approve (admin)', custom_id: `app:${pid}` }, { type: 2, style: 4, label: 'Reject (admin)', custom_id: `rej:${pid}` }, { type: 2, style: 2, label: 'Withdraw', custom_id: `wd:${pid}` }],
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
export async function handle(i: Interaction, bare: Deps): Promise<unknown> {
  if (i.type === 1) return { type: 1 }; // PING
  const d = i.type === 4 ? guard(bare) : forOne(i, guard(bare));
  return fitReply(await (i.type === 4 ? options(() => autocomplete(i, d)) : inTime(i, d, () => route(i, d))));
}
async function route(i: Interaction, d: Deps): Promise<unknown> {
  if (i.type === 2) return command(i, d);
  if (i.type === 3) return button(i, d);
  if (i.type === 5) { const [a, id, more] = String(i.data?.custom_id ?? '').split(':'); return a === 'lvr' ? liveryModal(i, d, id) : a === 'hmr' ? helmetModal(i, d, id, more) : joinModal(i, d); }
  return reply('Unsupported interaction.');
}

async function autocomplete(i: Interaction, d: Deps) {
  const focused = (i.data?.options ?? []).find((o) => o.focused);
  if (i.data?.name === 'lineup' && focused?.name !== 'team') return lineupAutocomplete(i, d);
  if (i.data?.name === 'garage') return garageAutocomplete(i, d);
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
  // Commands that change a team only offer the ones this person manages.
  const mine = focused?.name === 'team' && ['sign', 'release', 'move', 'lineup', 'livery'].includes(i.data?.name ?? '') ? await teamsFor(i, d) : rules.teams;
  const choices = mine.filter((t) => norm(t.name).includes(q) || norm(teamName(t.name)).includes(q)).slice(0, 25).map((t) => ({ name: `${teamName(t.name)} (${t.league})`, value: t.name }));
  return { type: 8, data: { choices } };
}

async function command(i: Interaction, d: Deps) {
  const name = i.data?.name;
  const o = opts(i);
  const date = today(d);

  if (name === 'messages') return messages(i, d);
  if (name && LINEUP_COMMANDS.includes(name)) return lineupCommand(i, d);

  if (name && JOIN_COMMANDS.includes(name)) return joinCommand(i, d);
  if (name && LIVERY_COMMANDS.includes(name)) return liveryCommand(i, d);
  if (name && RACEWEEK_COMMANDS.includes(name)) return raceweekCommand(i, d);
  if (name && SERVER_COMMANDS.includes(name)) return serverCommand(i, d);
  if (name && MANAGER_COMMANDS.includes(name)) return managerCommand(i, d);
  if (name && d.market && MARKET_COMMANDS.includes(name)) return marketCommand(i, d);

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

  if (name === 'squad') {
    const team = String(o.team ?? '');
    const league = leagueOf(team);
    if (!league) return reply(`"${team}" is not a registered team. Pick one from the list.`);
    const { doc } = await d.github.read();
    const mine = doc.contracts.filter((c) => c.team === team && c.status !== 'rumoured');
    const live = mine.filter((c) => inForce(c, date, races, doc.season));
    const ahead = mine.filter((c) => c.status === 'active' && (c.fromSeason ?? doc.season) > doc.season);
    const extOf = (c: Contract) => ahead.find((f) => samePerson(f, c, doc.aliases) && (f.fromSeason ?? 0) > (c.until ?? doc.season));
    const row = (c: Contract) => {
      const e = c.rounds?.length ? undefined : extOf(c);
      const term = e ? `End of Season ${e.until ?? e.fromSeason} (extended)` : termText(c);
      return `• **${c.driver}**, ${term}, release clause: ${c.clause ?? 'none'}${c.gardeningLeave?.length ? `, sits out R${c.gardeningLeave.join(', R')}` : ''}`;
    };
    const byRole = (r: Role) => live.filter((c) => roleOn(c, date) === r);
    const mains = byRole('main'), reserves = byRole('reserve'), short = [...byRole('one-off'), ...byRole('loan')];
    const joining = ahead.filter((f) => !live.some((c) => samePerson(c, f, doc.aliases)));
    const lines = [
      `**${teamName(team)}** (${league === 'L1' ? 'League 1' : 'League 2'})`,
      `__Main drivers ${mains.length}/${rules.maxMains}__`, ...(mains.length ? mains.map(row) : ['• none']),
      `__Reserves ${reserves.length}/${rules.maxReserves}__`, ...(reserves.length ? reserves.map(row) : ['• none']),
      ...(short.length ? ['__One-offs and loans__', ...short.map(row)] : []),
      ...(joining.length ? [`__Joining for Season ${doc.season + 1}__`, ...joining.map((c) => `• **${c.driver}**, ${c.role}, ${termText(c)}`)] : []),
      `${d.config.siteUrl}/transfers`,
    ];
    return reply(lines.join('\n'));
  }

  const board = ['ruling', 'roles', 'eligibility', 'roundup'].includes(name ?? '') && isBoard(i.member, d);
  if (!board && !(await managesAny(i, d))) return reply('Only team managers and administrators can propose contract moves.');
  // Moves only count when made in the signings channel (Discord's own command lock doesn't apply to admins).
  const want = norm(d.config.signingsChannel ?? 'signings');
  if (['sign', 'release', 'move'].includes(name ?? '') && !norm(i.channel?.name ?? '').includes(want))
    return reply(`Contract moves can only be made in the #${d.config.signingsChannel ?? 'signings'} channel.`);
  const by = i.member!.user.id;

  if (name === 'sign') {
    const team = String(o.team ?? '');
    const league = leagueOf(team);
    if (!league) return reply(`"${team}" is not a registered team. Pick one from the list.`);
    const no = await notTheirs(i, d, team);
    if (no) return reply(no);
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
    const [{ doc }, results, signups] = await Promise.all([d.github.read(), loadStarts(d), d.drivers?.read().catch(() => null) ?? null]);
    // Use the name they signed up with, not whatever their Discord nickname is today.
    const registered = signups?.doc.drivers.find((x) => x.discordId === driverId)?.name;
    if (registered && !o.name) contract.contract.driver = registered;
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
    const v = check(contract, doc.contracts, rules, races, doc.season, doc.aliases, results);
    if (!v.ok) return reply(`This signing can't go ahead:\n${verdictLines(v)}`);
    const p: Pending = { id: newId(), proposal: contract, by, driverId, stage: 'driver', created: date, summary: formatContract(contract.contract, doc.season) };
    await save(d, p);
    // The site's rumour mill shows it until it is settled. Done after replying: Discord allows 3 seconds.
    d.defer(addRumour(d, p).catch((e) => { console.error('could not add the rumour', e); return trouble(d, i, `the proposal is up, but its rumour isn't on the website. It is tried again tonight. ${plainly(e)}`); }));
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
    const no = leagueOf(team) ? await notTheirs(i, d, team) : null;
    if (no) return reply(no);
    const driverId = o.driver ? String(o.driver) : undefined;
    if (!driverId && !o.name) return reply('Pick the driver, or choose their name from the name option (for drivers who have left the server).');
    const { doc } = await d.github.read();
    const who = { driver: nameOf(i, driverId ?? '', o.name), discordId: driverId };
    const c = findContract(doc, team, who, date);
    if (!c) return reply(`${who.driver} has no contract in force with ${teamName(team)}. If the name on record differs, add it with the name option.`);
    const proposal: Proposal = name === 'release'
      ? { kind: 'release', contractId: c.id, date, reason: String(o.reason ?? 'Mutual agreement'), byTeam: o.by === 'team', by: (['team', 'driver', 'mutual', 'clause'].includes(String(o.by)) ? o.by : 'mutual') as EndedBy }
      : { kind: 'move', contractId: c.id, date, role: o.role as Role };
    const v = check(proposal, doc.contracts, rules, races, doc.season, doc.aliases);
    if (!v.ok) return reply(`This can't go ahead:\n${verdictLines(v)}`);
    const summary = proposal.kind === 'release'
      ? `${teamName(c.team)} release ${c.driver} (${ENDED_BY[proposal.by ?? 'mutual']}). Reason: ${proposal.reason}.`
      : `${teamName(c.team)} move ${c.driver} to ${(proposal as any).role} driver.`;
    const p: Pending = { id: newId(), proposal, by, stage: 'board', created: date, summary };
    await save(d, p);
    const notes = v.warnings.length ? [{ name: 'Notes', value: verdictLines(v) }] : [];
    return { type: 4, data: { embeds: [card(p, name === 'release' ? 'Proposed release' : 'Proposed role change', 'Waiting for an administrator', notes)], components: buttons(p.id, 'board'), allowed_mentions: { parse: [] } } };
  }

  if (name === 'roles') {
    if (!isBoard(i.member, d)) return reply('Only the board can run role housekeeping.');
    const action = String(o.action ?? 'check');
    return later(i, d, () => rolesCommand(i, d, action), { check: '`/roles check`', harmless: action === 'check' });
  }

  if (name === 'eligibility') {
    if (!isBoard(i.member, d)) return reply('Only the board can run the eligibility check.');
    return later(i, d, async () => {
      const [{ doc }, starts] = await Promise.all([d.github.read(), loadStarts(d, 5000)]);
      return eligibilityLines(doc, date, starts).join('\n');
    }, { harmless: true });
  }

  if (name === 'roundup') {
    if (!isBoard(i.member, d)) return reply('Only the board can post the transfer round-up.');
    const day = String(o.date ?? date);
    if (o.action !== 'post') {
      const msgs = roundupMessages(movesTo((await d.github.read()).doc, day), day, d.config.siteUrl);
      return reply(msgs.length ? `Preview (not posted):\n\n${msgs[0]}` : `No moves in the week to ${day}, so there is nothing to post.`);
    }
    return later(i, d, () => postRoundup(d, day), { check: `#${d.config.newsChannel ?? 'news'}` });
  }

  if (name === 'ruling') {
    if (!isAdmin(i.member, d)) return reply('Only administrators can make rulings.');
    const id = String(o.contract_id ?? '');
    const decision = String(o.decision);
    return later(i, d, async () => {
      const msg = await commit(d, `Contracts: board ruling on ${id} (${decision})`, (doc) => {
        const c = doc.contracts.find((x) => x.id === id);
        if (!c) throw new Say(`There is no contract ${id}, so nothing was changed.`);
        if (c.proposal) throw new Say(`${c.driver} / ${teamName(c.team)} is an open proposal, so nothing was changed. Settle it with the buttons on its post in #signings.`);
        if (decision === 'confirm') { c.status = 'active'; delete c.note; }
        else { c.status = 'ended'; c.ended = date; c.endReason = String(o.note ?? 'Voided by the board'); delete c.note; }
        c.approvedBy = i.member!.user.username;
        return `${c.driver} / ${teamName(c.team)}: ${decision === 'confirm' ? 'confirmed' : 'voided'}.`;
      });
      let note: string | null = null;
      try {
        const { doc } = await d.github.read();
        const c = doc.contracts.find((x) => x.id === id);
        if (c) note = await syncContract(d, doc, c, undefined, `Board ruling on ${id}`);
      } catch (e) { note = await rolesLater(d, i, e); }
      return note ? `${msg}\nDiscord roles: ${note}` : msg;
    }, { check: '`/contract`' });
  }

  return reply('Unknown command.');
}

async function button(i: Interaction, d: Deps) {
  const [action, pid, more] = String(i.data?.custom_id ?? '').split(':');
  if (action === 'lapp' || action === 'lrej') return lineupButton(i, d, action, pid);
  if (JOIN_BUTTONS.includes(action)) return joinButton(i, d, action, pid);
  if (HELMET_BUTTONS.includes(action)) return helmetButton(i, d, action, pid, more);
  if (LIVERY_BUTTONS.includes(action)) return liveryButton(i, d, action, pid);
  if (action === 'rwgo' || action === 'rwno') return raceweekButton(i, d, action, pid);
  if (SERVER_BUTTONS.includes(action)) return serverButton(i, d, action, pid);
  if (MESSAGE_BUTTONS.includes(action)) return messages(i, d, action === 'dmon');
  if (action === 'pm' && d.market) return marketButton(i, d);
  if (action === 'mgrok' || action === 'mgrno') return managerButton(i, d, action, pid);
  const p = await load(d, pid);
  if (!p) return { type: 7, data: { content: 'This proposal has expired or was already settled.', components: [] } };
  const user = i.member?.user.id ?? '';

  if (action === 'wd') {
    if (user !== p.by && !isBoard(i.member, d)) return reply('Only the manager who proposed this (or the board) can withdraw it.');
    await d.kv.delete(`p:${pid}`);
    endRumour(d, p, i);
    return { type: 7, data: { embeds: [card(p, 'Withdrawn', `Withdrawn by ${i.member?.user.username}`)], components: [] } };
  }

  if (action === 'acc' || action === 'dec') {
    if (p.stage !== 'driver' || user !== p.driverId) return reply('Only the driver being signed can answer this.');
    if (action === 'dec') {
      await d.kv.delete(`p:${pid}`);
      endRumour(d, p, i);
      return { type: 7, data: { content: '', embeds: [card(p, 'Declined', 'The driver declined')], components: [] } };
    }
    if (p.proposal.kind === 'sign') p.proposal.contract.signed = today(d); // consent date (3.7.3)
    p.stage = 'board';
    await save(d, p);
    return { type: 7, data: { content: '', embeds: [card(p, 'Accepted by the driver', 'Step 2 of 2: waiting for an administrator')], components: buttons(pid, 'board') } };
  }

  if (action === 'app' || action === 'rej') {
    if (p.stage !== 'board') return reply('The driver has not accepted yet.');
    if (!isAdmin(i.member, d)) return reply('Only administrators can approve or reject moves.');
    // Nobody signs off their own deal, whether they proposed it or are the driver in it.
    if (action === 'app' && (user === p.by || user === p.driverId)) return reply("This is your own deal, so another administrator has to approve it.");
    if (action === 'rej') {
      await d.kv.delete(`p:${pid}`);
      endRumour(d, p, i);
      return { type: 7, data: { embeds: [card(p, 'Rejected by the board', `Rejected by ${i.member?.user.username}`)], components: [] } };
    }
    const approver = i.member!.user.username;
    return later(i, d, async () => {
        let leave: number[] | undefined;
        const starts = p.proposal.kind === 'sign' ? await loadStarts(d, 5000) : undefined;
        await commit(d, '', (doc) => {
          const v = check(p.proposal, doc.contracts, rules, races, doc.season, doc.aliases, starts);
          if (!v.ok) throw new Say(verdictLines(v));
          if (p.proposal.kind === 'sign') {
            const signing = p.proposal.contract;
            // The deal is done, so its rumour (and any older rumour of the same move) goes. The contract keeps the rumour's id.
            const rumour = doc.contracts.find((x) => x.proposal === p.id);
            doc.contracts = doc.contracts.filter((x) => !(x.status === 'rumoured' && (x === rumour || (!x.proposal && x.team === signing.team && samePerson(x, signing, doc.aliases)))));
            const c: Contract = { id: rumour?.id ?? nextId(doc), ...p.proposal.contract, status: 'active', approvedBy: approver };
            if (v.gardeningLeave) c.gardeningLeave = leave = v.gardeningLeave;
            doc.contracts.push(c);
            return `Contracts: ${teamName(c.team)} sign ${c.driver} (${c.role}), approved by ${approver}`;
          }
          const c = doc.contracts.find((x) => x.id === (p.proposal as any).contractId)!;
          if (p.proposal.kind === 'release') {
            c.status = 'ended'; c.ended = p.proposal.date;
            const by: EndedBy = p.proposal.by ?? (p.proposal.byTeam ? 'team' : 'mutual');
            c.endedBy = by;
            c.endReason = by === 'team' ? `Released by the team: ${p.proposal.reason}`
              : by === 'clause' ? `Release clause: ${p.proposal.reason}`
              : by === 'driver' ? `Left at the driver's request: ${p.proposal.reason}` : p.proposal.reason;
            return `Contracts: ${c.driver} leaves ${teamName(c.team)}, approved by ${approver}`;
          }
          c.moves = [...(c.moves ?? []), { date: p.proposal.date, role: p.proposal.role }];
          return `Contracts: ${teamName(c.team)} move ${c.driver} to ${p.proposal.role}, approved by ${approver}`;
        });
        // It is official now. Whatever goes wrong from here is a note on the card, not a reason to approve it twice.
        const extra = leave ? [{ name: 'Sparks Law', value: `Gardening leave: must sit out Round ${leave.join(', ')}.` }] : [];
        await d.kv.delete(`p:${pid}`).catch((e) => trouble(d, i, `it is approved, but the proposal is still open in the bot's store. Don't approve it again. ${plainly(e)}`));
        const roleNote = await syncAfter(d, p).catch((e) => rolesLater(d, i, e));
        if (roleNote) extra.push({ name: 'Discord roles', value: roleNote });
        return { embeds: [card(p, '✅ Official', `Approved by ${approver}. On ${d.config.siteUrl.replace(/^https?:\/\//, '')}/transfers within a few minutes.`, extra)], components: [] };
    }, {
      update: true, check: 'the contract with `/contract`',
      failed: (why, half) => (half ? { embeds: [card(p, 'Not sure it was saved', 'Check the contract with /contract before approving again.', [{ name: 'Why', value: why }])], components: buttons(pid, 'board') }
        : { embeds: [card(p, 'Blocked when approving', 'Nothing was recorded. Fix the problem and propose again.', [{ name: 'Why', value: why }])], components: buttons(pid, 'board') }),
    });
  }
  return reply('Unknown button.');
}

// ---------- Rumour mill: signings that are proposed but not settled ----------
const nextId = (doc: ContractsDoc) => `s${doc.season}-${String(Math.max(0, ...doc.contracts.map((c) => Number(c.id.split('-')[1]) || 0)) + 1).padStart(3, '0')}`;

/** Add a rumour for a proposed signing. False if there is one already (from this proposal, or written by hand). */
function putRumour(doc: ContractsDoc, p: Pending): boolean {
  if (p.proposal.kind !== 'sign') return false;
  const c = p.proposal.contract;
  if (doc.contracts.some((x) => x.proposal === p.id || (x.status === 'rumoured' && !x.proposal && x.team === c.team && samePerson(x, c, doc.aliases)))) return false;
  const rumour: Contract = { id: nextId(doc), ...c, status: 'rumoured', proposal: p.id, note: `Proposed${c.fromSeason ? ` for Season ${c.fromSeason}` : ''}, but not confirmed yet.` };
  if (isOldNews(rumour, doc.contracts, doc.aliases)) return false; // proposed twice, and the other one is signed
  doc.contracts.push(rumour);
  return true;
}
async function addRumour(d: Deps, p: Pending) {
  if (p.proposal.kind !== 'sign' || !(await load(d, p.id))) return; // already withdrawn
  const c = p.proposal.contract;
  await commit(d, `Contracts: rumour, ${c.driver} linked with ${teamName(c.team)}`, (doc) => (putRumour(doc, p) ? '' : null));
}
/** The deal fell through: take its rumour down. */
function endRumour(d: Deps, p: Pending, i: Interaction) {
  if (p.proposal.kind !== 'sign') return;
  const c = p.proposal.contract;
  d.defer(commit(d, `Contracts: rumour over, ${c.driver} and ${teamName(c.team)}`, (doc) => {
    const left = doc.contracts.filter((x) => x.proposal !== p.id);
    if (left.length === doc.contracts.length) return null;
    doc.contracts = left;
    return '';
  }).catch((e) => { console.error('could not remove the rumour', e); return trouble(d, i, `it is settled, but its rumour is still on the website. It comes down tonight. ${plainly(e)}`); }));
}
/** Match the rumour mill to the open proposals: adds missing ones, drops those settled or expired. Runs daily and on /setup. */
export async function syncRumours(d: Deps): Promise<string> {
  if (!d.kv.list) return 'Rumours: not available.';
  const open = (await Promise.all((await d.kv.list('p:')).map((k) => load(d, k.slice(2))))).filter((p): p is Pending => p?.proposal.kind === 'sign');
  let added = 0, dropped = 0;
  await commit(d, 'Contracts: rumour mill matched to open proposals', (doc) => {
    added = dropped = 0;
    const keep = doc.contracts.filter((c) => c.status !== 'rumoured' || !c.proposal || (open.some((p) => p.id === c.proposal) && !isOldNews(c, doc.contracts, doc.aliases)));
    dropped = doc.contracts.length - keep.length;
    doc.contracts = keep;
    for (const p of open) if (putRumour(doc, p)) added++;
    return added || dropped ? '' : null;
  });
  return `Rumours: ${open.length} open signings, ${added} added, ${dropped} dropped.`;
}

/** Read contracts.json, apply a change, write it back. */
async function commit(d: Deps, message: string, change: (doc: ContractsDoc) => string | null): Promise<string> {
  let said: string | null = null;
  await commitTo(d.github, (doc) => { said = change(doc); if (said === null) return null; doc.updated = today(d); return message || said; }, 'the contract with `/contract`');
  return said ?? ''; // nothing to change, nothing to write
}
/** The contract is saved, but the driver's Discord roles aren't right yet. */
async function rolesLater(d: Deps, i: Interaction, e: unknown): Promise<string> {
  console.error('roles not updated', e);
  await trouble(d, i, `the contract is saved, but the driver's roles aren't changed. ${plainly(e)}`);
  return `Not changed yet. ${plainly(e)} An administrator can put them right with \`/roles fix\` and \`/roles tidy\`.`;
}

// ---------- Discord roles ----------
const MAX_CHANGES = 20; // per run, to stay inside Discord's rate limits and the Worker's time limit
const labels = (ks: RoleKey[]) => ks.map((k) => ROLE_LABEL[k]).join(', ');

async function managedIds(d: Deps): Promise<RoleIds> {
  const ids = roleIds(await d.discord!.roles(), roleNames);
  const lost = (Object.keys(roleNames) as RoleKey[]).filter((k) => !ids[k]);
  if (lost.length) throw new Error(`No role named ${lost.map((k) => `"${roleNames[k]}"`).join(', ')} on the server. Check discordRoles in contract-rules.json.`);
  return ids;
}

/** After an approved move: set the driver's managed roles to what their contracts now earn. Returns a line for the card. */
async function syncAfter(d: Deps, p: Pending): Promise<string | null> {
  if (!d.discord) return null;
  const { doc } = await d.github.read();
  const prop = p.proposal;
  const c = prop.kind === 'sign'
    ? doc.contracts.filter((x) => x.team === prop.contract.team && samePerson(x, prop.contract, doc.aliases)).at(-1)
    : doc.contracts.find((x) => x.id === prop.contractId);
  if (!c) return null;
  return syncContract(d, doc, c, p.driverId, p.summary);
}

/** Set one driver's managed roles to what all their contracts now earn. Returns a line for the card. */
async function syncContract(d: Deps, doc: ContractsDoc, c: Contract, driverId: string | undefined, why: string): Promise<string | null> {
  if (!d.discord) return null;
  const ids = await managedIds(d);
  const id = driverId ?? c.discordId;
  let m: GuildMember | null = id ? await d.discord.member(id) : null;
  if (!m && !id) {
    const found = candidates(c, (await d.discord.members()).filter((x) => !x.user.bot), doc.aliases);
    m = found.length === 1 ? found[0] : null;
  }
  if (!m) return `${c.driver} isn't on the server, so no roles were changed.`;
  const date = today(d);
  const mine = doc.contracts.filter((x) => (m!.user.id === x.discordId) || samePerson(x, { driver: c.driver, discordId: c.discordId }, doc.aliases));
  const kept = keptLeagues(m, ids, d.config.managerRoleIds);
  const want = [...new Set([...earned(mine, date, races, doc.season), ...kept])].filter((k) => ids[k]);
  const before = (Object.keys(ids) as RoleKey[]).filter((k) => m!.roles.includes(ids[k]!));
  const add = want.filter((k) => !before.includes(k)), drop = before.filter((k) => !want.includes(k));
  if (!add.length && !drop.length) return 'Roles already correct.';
  await d.discord.setRoles(m.user.id, withManaged(m, ids, want), `Contract update: ${why}`.slice(0, 500));
  return [add.length ? `Added ${labels(add)}` : '', drop.length ? `Removed ${labels(drop)}` : ''].filter(Boolean).join('. ') + '.';
}

function chunks(title: string, lines: string[]) {
  if (!lines.length) return [];
  const out: { title: string; description: string; color: number }[] = [];
  let cur = '';
  for (const l of lines) {
    if ((cur + l).length > 3900) { out.push({ title: out.length ? `${title} (cont.)` : title, description: cur, color: 0xff0000 }); cur = ''; }
    cur += l + '\n';
  }
  out.push({ title: out.length ? `${title} (cont.)` : title, description: cur, color: 0xff0000 });
  return out;
}

/** Give everyone on the list their roles, one by one. If it stops halfway, it says how far it got. */
async function each<T>(todo: T[], go: (x: T) => Promise<void>, line: (x: T) => string) {
  const done: string[] = [];
  for (const x of todo) { try { await go(x); done.push(`• ${line(x)}`); } catch (e) { console.error(e); return { done, stopped: plainly(e) }; } }
  return { done, stopped: '' };
}

async function rolesCommand(i: Interaction, d: Deps, action: string) {
  if (!d.discord) throw new Error('Role housekeeping is not set up on this Worker.');
  const date = today(d);
  const { doc } = await d.github.read();
  const ids = await managedIds(d);
  const members = await d.discord.members();
  const pl = plan(doc.contracts, members, ids, date, races, doc.season, doc.aliases, d.config.managerRoleIds);
  const who = (m: GuildMember) => `${displayNames(m)[0] ?? m.user.username} (<@${m.user.id}>)`;
  const teamsOf = (cids: string[]) => [...new Set(cids.map((id) => teamName(doc.contracts.find((c) => c.id === id)!.team)))].join(' + ');

  const needAdd = pl.drivers.filter((x) => x.add.length);
  const wrong = pl.drivers.filter((x) => x.extra.length);
  const ok = pl.drivers.filter((x) => !x.add.length && !x.extra.length);

  if (action === 'check') {
    const summary = [
      `**${pl.drivers.length}** contracted drivers found on the server: **${ok.length}** have exactly the right roles.`,
      `**${needAdd.length}** are missing roles · **${wrong.length}** hold a role their contract doesn't give them.`,
      `**${pl.uncontracted.length}** members hold a driver or league role with no contract.`,
      `**${pl.missing.length}** contracts have no matching member · **${pl.ambiguous.length}** match more than one member.`,
      '',
      'Next: `/roles fix` adds the missing roles (and links Discord accounts to contracts). `/roles tidy` removes roles nobody\'s contract backs.',
    ].join('\n');
    const embeds = [
      { title: 'Role check', description: summary, color: 0xff0000 },
      ...chunks(`Missing roles (${needAdd.length})`, needAdd.map((x) => `• ${who(x.member)}, ${teamsOf(x.contractIds)}: needs **${labels(x.add)}**`)),
      ...chunks(`Roles their contract doesn't give (${wrong.length})`, wrong.map((x) => `• ${who(x.member)}, ${teamsOf(x.contractIds)}: has **${labels(x.extra)}**`)),
      ...chunks(`Roles with no contract (${pl.uncontracted.length})`, pl.uncontracted.map((x) => `• ${who(x.member)}: ${labels(x.roles)}`)),
      ...chunks(`Contracts with no member found (${pl.missing.length})`, pl.missing.map((x) => `• \`${x.id}\` ${x.driver}, ${teamName(x.team)}`)),
      ...chunks(`Contracts matching several members (${pl.ambiguous.length})`, pl.ambiguous.map((x) => `• ${x.driver}, ${teamName(x.team)}: ${x.members.join(' / ')}`)),
    ];
    // Discord takes 6,000 characters of cards in one message, so a long list goes out in several.
    const [first, ...more] = pages(embeds);
    if (more.length) d.defer((async () => { for (const embeds of more) await d.discord!.followup(i.token, { embeds, flags: EPHEMERAL, allowed_mentions: { parse: [] } }); })().catch((e) => trouble(d, i, `not all of the list could be shown. ${plainly(e)}`)));
    return { embeds: first, allowed_mentions: { parse: [] } };
  }

  if (action === 'fix') {
    // Link Discord accounts found by name to their contracts, so future syncs go by id.
    const links = pl.drivers.filter((x) => x.contractIds.some((id) => !doc.contracts.find((c) => c.id === id)!.discordId));
    if (links.length) {
      await commit(d, `Contracts: link ${links.length} Discord accounts (/roles fix by ${i.member!.user.username})`, (doc2) => {
        for (const x of links) for (const id of x.contractIds) {
          const c = doc2.contracts.find((y) => y.id === id);
          if (c && !c.discordId) c.discordId = x.member.user.id;
        }
        return '';
      });
    }
    const todo = needAdd.slice(0, MAX_CHANGES);
    const { done, stopped } = await each(todo, async (x) => {
      const keep = (Object.keys(ids) as RoleKey[]).filter((k) => x.member.roles.includes(ids[k]!));
      await d.discord!.setRoles(x.member.user.id, withManaged(x.member, ids, [...new Set([...keep, ...x.want])]), 'Contract role sync (/roles fix)');
    }, (x) => `${who(x.member)}: added ${labels(x.add)}`);
    const left = needAdd.length - done.length;
    if (stopped) await trouble(d, i, `stopped after ${done.length} of ${needAdd.length} drivers. ${stopped}`);
    return {
      content: `Added roles for **${done.length}** drivers${links.length ? ` and linked ${links.length} Discord accounts to their contracts` : ''}.${stopped ? ` ⚠️ Then it stopped: ${stopped}` : ''}${left ? ` **${left}** still to do: run \`/roles fix\` again.` : ' Everyone under contract now has their roles.'}`,
      embeds: chunks('Done', done), allowed_mentions: { parse: [] },
    };
  }

  if (action === 'tidy') {
    const jobs = [
      ...wrong.map((x) => ({ m: x.member, want: x.want, line: `${who(x.member)}: removed ${labels(x.extra)}` })),
      ...pl.uncontracted.map((x) => ({ m: x.member, want: [] as RoleKey[], line: `${who(x.member)}: removed ${labels(x.roles)}` })),
    ];
    const todo = jobs.slice(0, MAX_CHANGES);
    const { done, stopped } = await each(todo, async (j) => {
      const keep = [...j.want.filter((k) => j.m.roles.includes(ids[k]!)), ...keptLeagues(j.m, ids, d.config.managerRoleIds)];
      await d.discord!.setRoles(j.m.user.id, withManaged(j.m, ids, keep), 'No contract backs this role (/roles tidy)');
    }, (j) => j.line);
    const left = jobs.length - done.length;
    if (stopped) await trouble(d, i, `stopped after ${done.length} of ${jobs.length} members. ${stopped}`);
    return {
      content: `Removed unbacked roles from **${done.length}** members.${stopped ? ` ⚠️ Then it stopped: ${stopped}` : ''}${left ? ` **${left}** still to do: run \`/roles tidy\` again.` : ' All done.'}`,
      embeds: chunks('Done', done), allowed_mentions: { parse: [] },
    };
  }
  throw new Error(`Unknown action "${action}".`);
}

// ---------- Weekly transfer round-up (posted in #news, which the website shows on its News page) ----------
const longDate = (ymd: string) => new Date(ymd + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** One line per move on a date: signings, extensions, role changes and departures. Rumours are left out. */
const ENDED_BY: Record<EndedBy, string> = { team: 'the team let him go', driver: "at the driver's request", mutual: 'mutual', clause: 'release clause' };

/** Results-tab starts, or null when they can't be read (the checks then warn instead of blocking). */
export async function loadStarts(d: Deps, timeoutMs = 5000): Promise<Start[] | undefined> {
  if (!d.starts) return undefined;
  try { return (await d.starts(timeoutMs)) ?? undefined; } catch { return undefined; }
}

/**
 * Before a round: who is on Sparks Law gardening leave, and who is at or over the 5-round League 1 limit (3.9.3).
 * Lists every driver who races in League 2 and has started League 1 rounds outside a League 1 main contract.
 */
export function eligibilityLines(doc: ContractsDoc, date: string, starts: Start[] | undefined): string[] {
  const next = raceOnOrAfter(date, races);
  const out = [`**Eligibility check${next ? ` for Round ${next.round}${next.track ? ` (${next.track})` : ''}` : ''}**`];
  const leave = next ? doc.contracts.filter((c) => c.status !== 'rumoured' && c.status !== 'ended' && c.gardeningLeave?.includes(next.round)) : [];
  out.push('__Gardening leave (Sparks Law, 3.7)__', ...(leave.length ? leave.map((c) => `• **${c.driver}** (${teamName(c.team)}) sits out this round`) : ['• none']));
  const cap = rules.leagueOneCap;
  out.push(`__League 1 rounds outside a main contract, League 2 drivers (limit ${cap}, 3.9.3)__`);
  if (!starts) { out.push("• The Results tabs couldn't be read. Try again, or check by hand."); return out; }
  const seen = new Set<string>();
  const rows: { name: string; used: number[] }[] = [];
  for (const s of starts) {
    if (s.league !== 'L1') continue;
    const key = norm(s.driver);
    if (seen.has(key)) continue;
    seen.add(key);
    const who = doc.contracts.find((c) => samePerson(c, { driver: s.driver }, doc.aliases)) ?? { driver: s.driver };
    if (!inLeagueTwo(who, starts, doc.contracts, date, races, doc.season, doc.aliases)) continue;
    const used = leagueOneRounds(who, starts, doc.contracts, races, doc.season, doc.aliases);
    if (used.length) rows.push({ name: who.driver, used });
  }
  rows.sort((a, b) => b.used.length - a.used.length || a.name.localeCompare(b.name));
  out.push(...(rows.length ? rows.map((r) => `• **${r.name}**: ${r.used.length}/${cap} (R${r.used.join(', R')})${r.used.length > cap ? ' ❌ over the limit' : r.used.length === cap ? ' ⚠️ at the limit: no more League 1 rounds this season' : ''}`) : ['• none']));
  out.push('Qualifying-only appearances are not in the Results tabs: add those by hand.');
  return out;
}

export function roundupLines(doc: ContractsDoc, day: string): string[] {
  const out: string[] = [];
  const season = doc.season;
  for (const c of doc.contracts) {
    if (c.status === 'rumoured') continue;
    const team = `**${teamName(c.team)}**`, who = `**${c.driver}**`;
    if (c.signed === day) {
      const from = c.fromSeason ?? season;
      const ext = from > season && doc.contracts.some((x) => x !== c && x.team === c.team && x.status !== 'rumoured' && (x.fromSeason ?? season) <= season && (x.until ?? season) < from && samePerson(x, c, doc.aliases));
      if (ext) out.push(`${team} extend ${who}'s contract to ${c.until && c.until !== from ? `the end of Season ${c.until}` : `Season ${from}`}`);
      else {
        const as = c.role === 'loan' ? `on loan from ${teamName(c.loanFrom ?? '')}` : c.role === 'one-off' ? `as a one-off for Round ${(c.rounds ?? []).join(', ')}` : `as ${c.role === 'main' ? 'a main driver' : 'a reserve'}`;
        out.push(`${team} sign ${who} ${as}${from > season ? ` for Season ${from}` : ''}`);
      }
    }
    for (const m of c.moves ?? []) if (m.date === day) out.push(`${team} move ${who} to ${m.role === 'main' ? 'a main seat' : 'reserve'}`);
    if (c.status === 'ended' && c.ended === day && !c.rounds?.length) out.push(`${who} leaves ${team}`);
  }
  return out;
}

type DayMoves = { day: string; lines: string[] };
const WEEK = 7;
/** Round-ups were daily until this date, so weekly ones never look further back. */
const WEEKLY_FROM = '2026-12-21';
const shift = (ymd: string, days: number) => new Date(Date.parse(`${ymd}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
/** Moves for the days up to and including `end`, oldest first. Days with none are left out. */
export const movesTo = (doc: ContractsDoc, end: string, days = WEEK): DayMoves[] =>
  Array.from({ length: days }, (_, k) => shift(end, k - days + 1)).map((day) => ({ day, lines: roundupLines(doc, day) })).filter((x) => x.lines.length);

/** The week's round-up as Discord messages, grouped by day (split if it runs past Discord's 2000-character limit). */
export function roundupMessages(moves: DayMoves[], end: string, siteUrl: string): string[] {
  if (!moves.length) return [];
  const title = `Transfer round-up: week to ${longDate(end)}`, foot = `\nEvery contract: <${siteUrl}/transfers>`;
  const msgs: string[] = [];
  let cur = `**${title}**\n`;
  for (const { day, lines } of moves) {
    lines.forEach((l, k) => {
      const head = `\n**${longDate(day)}**`, add = `${k ? '' : head}\n• ${l}`;
      if ((cur + add + foot).length > 1900) { msgs.push(cur); cur = `**${title} (continued)**\n${head}\n• ${l}`; } else cur += add;
    });
    cur += '\n';
  }
  msgs.push(cur + foot);
  return msgs;
}

const POSTED = 'roundup:posted';
async function sendRoundup(d: Deps, moves: DayMoves[], end: string): Promise<string> {
  const messages = roundupMessages(moves, end, d.config.siteUrl);
  for (const [k, content] of messages.entries()) await d.discord!.post(d.config.newsChannel ?? 'news', { content, allowed_mentions: { parse: [] }, flags: 4 /* no link previews */ })
    .catch((e) => { throw k ? new Half(`Part ${k} of ${messages.length} of the round-up is in #${d.config.newsChannel ?? 'news'}, but the rest isn't. ${plainly(e)}`) : e; });
  const now = moves.flatMap((m) => m.lines.map((l) => `${m.day}|${l}`)), keep = shift(end, -30);
  try {
    const old = JSON.parse((await d.kv.get(POSTED)) ?? '[]') as string[];
    await d.kv.put(POSTED, JSON.stringify([...new Set([...old.filter((x) => x.slice(0, 10) >= keep), ...now])]));
  } catch (e) { throw new Half(`The round-up is posted, but the bot couldn't make a note of it, so Sunday's may repeat these moves. ${plainly(e)} Don't post it again.`); }
  return `Posted the round-up for the week to ${end} in #${d.config.newsChannel ?? 'news'} (${now.length} moves).`;
}

/** /roundup: post the seven days up to a date, whatever has been posted before. */
export async function postRoundup(d: Deps, end: string): Promise<string> {
  if (!d.discord) return 'Discord is not set up on this Worker.';
  const moves = movesTo((await d.github.read()).doc, end);
  return moves.length ? sendRoundup(d, moves, end) : `No moves in the week to ${end}, so nothing was posted.`;
}

/**
 * The timer runs this every night, and it posts on Sundays. It leaves out anything already posted, and looks back two weeks
 * so a deal approved some days after it was signed still gets its line.
 */
export async function weeklyRoundup(d: Deps, day: string): Promise<string> {
  if (!d.discord) return 'Discord is not set up on this Worker.';
  if (new Date(`${day}T12:00:00Z`).getUTCDay() !== 0) return 'The transfer round-up goes out on Sundays.';
  const posted = new Set(JSON.parse((await d.kv.get(POSTED)) ?? '[]') as string[]), moves: DayMoves[] = [];
  for (const m of movesTo((await d.github.read()).doc, day, 2 * WEEK)) {
    if (m.day < WEEKLY_FROM || (await d.kv.get(`roundup:${m.day}`))) continue; // that day had a daily round-up
    const lines = m.lines.filter((l) => !posted.has(`${m.day}|${l}`));
    if (lines.length) moves.push({ day: m.day, lines });
  }
  return moves.length ? sendRoundup(d, moves, day) : `No new moves in the week to ${day}, so nothing was posted.`;
}

export const londonToday = (now: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(now);
