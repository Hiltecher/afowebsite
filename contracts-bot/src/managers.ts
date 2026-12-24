// Who may act for which team: /lineup, /sign, /release, /move and /livery.
//
// The list ties each team to Discord account ids, so nicknames don't matter. It lives in KV ("managers"), not in the public repo,
// and only administrators can change it (/manager). Administrators can act for any team. A team with nobody listed is theirs alone.
// Until the first list is saved, anyone with the Manager role can act, as before, and lineups aren't sent to the race servers.
import { isAdmin, isManager, newId, opts, reply, rules, teamName, type Deps, type Interaction } from './bot';
import { norm } from '../../src/lib/contract-rules';

const KEY = 'managers', EPHEMERAL = 64;
export const MANAGER_COMMANDS = ['manager'];
export type Managers = Record<string, string[]>;
type Draft = { teams: Managers };

export const loadManagers = async (d: Deps): Promise<Managers | null> => { const s = await d.kv.get(KEY); return s ? JSON.parse(s) : null; };

/** Why this person can't act for this team, or null if they can. */
export async function notTheirs(i: Interaction, d: Deps, team: string): Promise<string | null> {
  if (isAdmin(i.member, d)) return null;
  const list = await loadManagers(d);
  if (list ? list[team]?.includes(i.member?.user.id ?? '') : isManager(i.member, d)) return null;
  return list ? `You aren't listed as a manager of ${teamName(team)}, so nothing was changed. If you should be, ask an administrator to add you with \`/manager\`.` : 'Only team managers can do this.';
}
/** Can this person act for any team at all? */
export async function managesAny(i: Interaction, d: Deps): Promise<boolean> {
  if (isAdmin(i.member, d)) return true;
  const list = await loadManagers(d), me = i.member?.user.id ?? '';
  return list ? Object.values(list).some((ids) => ids.includes(me)) : isManager(i.member, d);
}
/** The teams to offer someone. */
export async function teamsFor(i: Interaction, d: Deps) {
  if (isAdmin(i.member, d)) return rules.teams;
  const list = await loadManagers(d), me = i.member?.user.id ?? '';
  return list ? rules.teams.filter((t) => list[t.name]?.includes(me)) : rules.teams;
}

const teamKey = (s: string) => rules.teams.find((t) => [t.name, teamName(t.name)].some((n) => norm(n) === norm(s)))?.name;
const at = (ids: string[] | undefined) => (ids?.length ? ids.map((x) => `<@${x}>`).join(', ') : '⚠️ nobody, so only administrators');
const lines = (list: Managers) => (['L1', 'L2'] as const).map((l) => `**League ${l === 'L1' ? 1 : 2}**\n${rules.teams.filter((t) => t.league === l).map((t) => `${teamName(t.name)}: ${at(list[t.name])}`).join('\n')}`).join('\n\n');
const quiet = { allowed_mentions: { parse: [] as string[] } };
const log = (d: Deps, content: string) => d.discord?.post('admins', { content, ...quiet }).catch((e) => console.error('could not log the manager change', e));

export async function managerCommand(i: Interaction, d: Deps) {
  if (!isAdmin(i.member, d)) return reply('Only administrators can change who manages a team.');
  const o = opts(i), by = `<@${i.member!.user.id}>`;
  if (o.action === 'load') {
    if (!o.text) return reply('Paste the list in the text option, like: `KV Group=@name; Camber Powerhouse=@name, @name`.');
    d.defer(preview(d, String(o.text)).catch((e) => ({ content: `That didn't work, so nothing was changed: ${String(e?.message ?? e).slice(0, 300)}` })).then((b) => d.editOriginal(i.token, { ...b, ...quiet })));
    return { type: 5, data: { flags: EPHEMERAL } };
  }
  const list = await loadManagers(d);
  if (o.action === 'list') return { type: 4, data: { flags: EPHEMERAL, embeds: [{ title: 'Team managers', color: 0xe2001a, description: list ? lines(list) : 'No list saved yet, so anyone with the Manager role can act for any team. Load one with the load action.' }], ...quiet } };
  const team = teamKey(String(o.team ?? '')), person = o.person ? String(o.person) : '';
  if (!team) return reply(o.team ? `"${o.team}" is not a registered team. Pick one from the list.` : 'Pick the team.');
  if (!person) return reply('Pick the person.');
  // The first name added would lock every other manager out, so the list starts with all the teams at once.
  if (!list) return reply("There's no list yet. Load every team first with the load action, then add or remove people here.");
  const now = list[team] ?? [], has = now.includes(person);
  if (o.action === 'add' ? has : !has) return reply(`<@${person}> ${has ? 'already manages' : "isn't listed for"} ${teamName(team)}.`);
  const next = o.action === 'add' ? [...now, person] : now.filter((x) => x !== person);
  await d.kv.put(KEY, JSON.stringify({ ...list, [team]: next }));
  d.defer(Promise.resolve(log(d, `${by} ${o.action === 'add' ? `made <@${person}> a manager of` : `removed <@${person}> as a manager of`} **${teamName(team)}**. Now: ${at(next)}.`)));
  return reply(`Done. **${teamName(team)}** is managed by ${at(next)}.`);
}

/** Read "Team=person, person; Team=person" and show who that is, before anything is saved. A person can be a mention, id, name on record or username. */
async function preview(d: Deps, text: string) {
  const [members, { doc }, signups] = await Promise.all([d.discord!.members(), d.github.read(), d.drivers?.read().catch(() => null) ?? null]);
  const here = new Map(members.filter((m) => !m.user.bot).map((m) => [m.user.id, m])), teams: Managers = {}, bad: string[] = [];
  const records = [...doc.contracts.map((c) => ({ name: c.driver, id: c.discordId })), ...(signups?.doc.drivers ?? []).map((x) => ({ name: x.name, id: x.discordId }))];
  const find = (who: string): string | string[] => {
    const id = who.match(/^<?@?!?(\d{15,20})>?$/)?.[1];
    if (id) return here.has(id) ? id : [];
    const w = who.replace(/^@/, '').toLowerCase(), uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x && here.has(x)))];
    const all = [...here.values()];
    // Usernames are unique on Discord. Then names on record, then what they call themselves here.
    for (const hit of [uniq(all.filter((m) => m.user.username.toLowerCase() === w).map((m) => m.user.id)), uniq(records.filter((r) => norm(r.name) && norm(r.name) === norm(who)).map((r) => r.id)),
      uniq(all.filter((m) => [m.nick, m.user.global_name].some((n) => n && n.toLowerCase() === w)).map((m) => m.user.id))]) if (hit.length) return hit.length === 1 ? hit[0] : hit;
    return [];
  };
  for (const part of text.split(';').map((x) => x.trim()).filter(Boolean)) {
    const [t, people = ''] = part.split('=').map((x) => x.trim()), team = teamKey(t);
    if (!team) { bad.push(`"${t.slice(0, 60)}" isn't a registered team.`); continue; }
    teams[team] ??= [];
    for (const who of people.split(',').map((x) => x.trim()).filter(Boolean)) {
      const f = find(who);
      if (typeof f === 'string') { if (!teams[team].includes(f)) teams[team].push(f); } else bad.push(f.length ? `${teamName(team)}: "${who}" could be ${f.map((x) => `<@${x}>`).join(' or ')}. Use their username.` : `${teamName(team)}: I can't find "${who}" on this server.`);
    }
  }
  if (!Object.keys(teams).length) return { content: `Nothing to save.\n${bad.map((b) => `• ${b}`).join('\n')}`.slice(0, 1990) };
  const all = { ...(await loadManagers(d)), ...teams }, id = newId();
  await d.kv.put(`mgr:${id}`, JSON.stringify({ teams } satisfies Draft), { expirationTtl: 3600 });
  const show = (x: string) => { const m = here.get(x); return `<@${x}>${m ? ` (${m.user.username})` : ''}`; };
  return {
    content: 'Check these are the right people. Nothing is saved yet.',
    embeds: [{ title: 'Team managers', color: 0xe2001a, description: rules.teams.map((t) => `**${teamName(t.name)}**: ${all[t.name]?.length ? all[t.name].map(show).join(', ') : '⚠️ nobody, so only administrators'}`).join('\n').slice(0, 4000), ...(bad.length ? { fields: [{ name: 'To fix', value: bad.map((b) => `• ${b}`).join('\n').slice(0, 1024) }] } : {}) }],
    components: [{ type: 1, components: [{ type: 2, style: 3, label: 'Save', custom_id: `mgrok:${id}` }, { type: 2, style: 2, label: 'Cancel', custom_id: `mgrno:${id}` }] }],
  };
}

export async function managerButton(i: Interaction, d: Deps, action: string, id: string) {
  if (!isAdmin(i.member, d)) return reply('Only administrators can change who manages a team.');
  const s = await d.kv.get(`mgr:${id}`), done = (content: string) => ({ type: 7, data: { content, embeds: [], components: [] } });
  if (!s) return done('This has expired. Run /manager again.');
  await d.kv.delete(`mgr:${id}`);
  if (action === 'mgrno') return done('Cancelled. Nothing was changed.');
  const { teams } = JSON.parse(s) as Draft, first = !(await loadManagers(d));
  await d.kv.put(KEY, JSON.stringify({ ...(await loadManagers(d)), ...teams }));
  d.defer(Promise.resolve(log(d, `<@${i.member!.user.id}> ${first ? 'set up the team managers list' : 'updated the team managers list'} (${Object.keys(teams).length} teams). See it with \`/manager\`.`)));
  return done(`Saved ${Object.keys(teams).length} teams. From now on, only the people listed (and administrators) can change a team.`);
}
