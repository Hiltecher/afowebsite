// Discord role housekeeping for Joao Contracts.
// The bot owns four roles (names in src/data/contract-rules.json, "discordRoles"):
//   League role (LEAGUE 1 / LEAGUE 2) for every driver under contract in that league,
//   Driver for main drivers, Reserve for reserves. One-offs and loans get the league role only.
// It never touches any other role.
import { cleanName, inForce, roleOn, samePerson, type Contract, type Race } from '../../src/lib/contract-rules';

export type RoleKey = 'L1' | 'L2' | 'main' | 'reserve';
export type GuildMember = { user: { id: string; username: string; global_name?: string | null; bot?: boolean }; nick?: string | null; roles: string[] };
export type RoleIds = Partial<Record<RoleKey, string>>;

export const ROLE_LABEL: Record<RoleKey, string> = { L1: 'League 1', L2: 'League 2', main: 'Driver', reserve: 'Reserve' };

/** Role ids for the configured names (case-insensitive). */
export function roleIds(guildRoles: { id: string; name: string }[], names: Record<RoleKey, string>): RoleIds {
  const out: RoleIds = {};
  for (const k of Object.keys(names) as RoleKey[]) {
    const r = guildRoles.find((g) => g.name.trim().toLowerCase() === names[k].trim().toLowerCase());
    if (r) out[k] = r.id;
  }
  return out;
}

/** The roles a set of contracts earns on a date. */
export function earned(contracts: Contract[], date: string, races: Race[], season: number): Set<RoleKey> {
  const out = new Set<RoleKey>();
  for (const c of contracts) {
    if (!inForce(c, date, races, season)) continue;
    out.add(c.league);
    const r = roleOn(c, date);
    if (r === 'main' || r === 'reserve') out.add(r);
  }
  return out;
}

export const displayNames = (m: GuildMember) => [m.nick, m.user.global_name, m.user.username].filter(Boolean).map((n) => cleanName(n!)).filter(Boolean);

/** Members a contract could belong to: by Discord id when it has one, otherwise by name. */
export function candidates(c: Pick<Contract, 'driver' | 'discordId'>, members: GuildMember[], aliases: Record<string, string[]>) {
  if (c.discordId) return members.filter((m) => m.user.id === c.discordId);
  return members.filter((m) => displayNames(m).some((n) => samePerson({ driver: n }, { driver: c.driver }, aliases)));
}

export type Plan = {
  /** Contracted drivers found in the server, with the roles to add and the managed roles they hold but shouldn't. */
  drivers: { member: GuildMember; driver: string; want: RoleKey[]; add: RoleKey[]; extra: RoleKey[]; contractIds: string[] }[];
  /** In-force contracts whose driver isn't in the server (left, or the name doesn't match anyone). */
  missing: { driver: string; team: string; id: string }[];
  /** Contracts whose name matches more than one member. */
  ambiguous: { driver: string; team: string; members: string[] }[];
  /** Members holding a managed role with no contract in force. */
  uncontracted: { member: GuildMember; roles: RoleKey[] }[];
};

const held = (m: GuildMember, ids: RoleIds) => (Object.keys(ids) as RoleKey[]).filter((k) => m.roles.includes(ids[k]!));

export function plan(contracts: Contract[], members: GuildMember[], ids: RoleIds, date: string, races: Race[], season: number, aliases: Record<string, string[]> = {}): Plan {
  const people = members.filter((m) => !m.user.bot);
  const live = contracts.filter((c) => inForce(c, date, races, season));
  const byMember = new Map<string, Contract[]>();
  const out: Plan = { drivers: [], missing: [], ambiguous: [], uncontracted: [] };

  for (const c of live) {
    const found = candidates(c, people, aliases);
    if (found.length === 1) byMember.set(found[0].user.id, [...(byMember.get(found[0].user.id) ?? []), c]);
    else if (found.length === 0) out.missing.push({ driver: c.driver, team: c.team, id: c.id });
    else out.ambiguous.push({ driver: c.driver, team: c.team, members: found.map((m) => displayNames(m)[0] ?? m.user.username) });
  }

  for (const m of people) {
    const mine = byMember.get(m.user.id);
    const has = held(m, ids);
    if (!mine) {
      if (has.length) out.uncontracted.push({ member: m, roles: has });
      continue;
    }
    const want = [...earned(mine, date, races, season)].filter((k) => ids[k]);
    out.drivers.push({
      member: m, driver: mine[0].driver, want,
      add: want.filter((k) => !has.includes(k)),
      extra: has.filter((k) => !want.includes(k)),
      contractIds: mine.map((c) => c.id),
    });
  }
  return out;
}

/** A member's full role list after setting the managed roles to `want` (other roles untouched). */
export function withManaged(m: GuildMember, ids: RoleIds, want: RoleKey[]) {
  const managed = new Set(Object.values(ids));
  return [...m.roles.filter((r) => !managed.has(r)), ...want.map((k) => ids[k]!).filter(Boolean)];
}
