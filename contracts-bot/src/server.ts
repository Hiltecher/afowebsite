// Lineups to the race servers: /server, the card that goes to #admins when lineups lock, and its buttons.
//
// Cars are fixed for the season, so only the driver's name and Steam ID change (src/lib/server-list.ts). Nothing is sent until an
// administrator presses the button. Each send keeps a backup, reads the list back and compares it. No AI is involved.
import { isAdmin, newId, opts, races, reply, rules, teamName, today, type Deps, type Interaction } from './bot';
import { steamIdOf } from './lineups';
import { apply, plan, seatsOf, split, undo, verify, type Change, type TeamLineup } from '../../src/lib/server-list';
import { checkLineup } from '../../src/lib/lineup-rules';
import { inForce, raceOnOrAfter, roleOn, samePerson, type League, type Race } from '../../src/lib/contract-rules';
import sync from '../../src/data/server-sync.json';

const EPHEMERAL = 64, RED = 0xe2001a, GREEN = 0x1a9b4b, GREY = 0x6b7280, HOUR = 3600, DAY = 24 * HOUR;
export const SERVER_COMMANDS = ['server'];
export const SERVER_BUTTONS = ['srvgo', 'srvno', 'srvun', 'srvbk'];
const leagueName = (l: League) => (l === 'L1' ? 'League 1' : 'League 2');
const message = (e: any) => String(e?.message ?? e).slice(0, 300);
const bullets = (xs: string[]) => xs.map((x) => `• ${x}`).join('\n');
const button = (custom_id: string, label: string, style: number) => ({ type: 2, style, label, custom_id });
const row = (...b: unknown[]) => [{ type: 1, components: b }];
type Offer = { league: League; round: number; changes: Change[]; why: string };
type Sent = Offer & { by: string; at: string };

const where = (d: Deps, l: League) => `${leagueName(l)} server${d.server?.target(l)?.test ? ' (BOT TEST copy)' : ''}`;
const who = (x: { name: string }) => x.name || '*empty*';
const lines = (cs: Change[]) => cs.map((c) => (c.from.name === c.to.name && c.to.name
  ? `**${c.team}** \`${c.skin}\`: ${c.to.name}, new Steam ID` : `**${c.team}** \`${c.skin}\`: ${who(c.from)} ➜ **${who(c.to)}**`)).join('\n');
const section = (name: string, xs: string[]) => (xs.length ? [{ name, value: bullets(xs).slice(0, 1024) }] : []);

/** Compare the round's lineups with the cars on the server now. */
async function work(d: Deps, race: Race, league: League) {
  const [text, { doc: cdoc }, { doc }, roster, entries, cars, last] = await Promise.all([
    d.server!.read(league), d.github.read(), d.lineups!.read(), d.roster?.() ?? null, d.entries?.() ?? null,
    d.garage?.read().then((g) => g.doc.cars, () => []) ?? [], d.kv.get(`srvh:${league}`),
  ]);
  const { aliases, contracts, season } = cdoc;
  const teams = rules.teams.filter((t) => t.league === league).map((t) => t.name), entered = doc.rounds[race.round]?.[league]?.teams ?? {};
  const lineups: TeamLineup[] = [], none: string[] = [];
  for (const team of teams) {
    const e = entered[team];
    if (!e) { none.push(teamName(team)); continue; }
    // Contracts, bans and Sparks Law may have changed since the lineup went in.
    const blocked = checkLineup({ team, league, race, drivers: e.drivers, contracts, doc, rules, races, season, aliases }).errors;
    lineups.push({ team, blocked, drivers: await Promise.all(e.drivers.map(async (p) => ({
      name: p.name, discordId: p.discordId, guid: (await steamIdOf(d, p, league, aliases, roster, entries)).guid,
      main: contracts.some((c) => c.team === team && samePerson(c, { driver: p.name, discordId: p.discordId }, aliases) && inForce(c, race.date, races, season) && roleOn(c, race.date) === 'main'),
    }))) });
  }
  const seats = seatsOf(split(text).classes);
  const out = plan({
    seats, league, teams, lineups, names: sync.teams, aliases, label: teamName, last: JSON.parse(last ?? '{}'),
    owner: (skin) => cars.find((c) => c.league === league && c.folder === skin)?.driver,
  });
  return { ...out, text, none, seats, entered: lineups.length };
}

const cardOf = (d: Deps, race: Race, o: Offer, id: string, w: { fix: string[]; notes: string[]; none: string[] }, changed = false) => ({
  content: changed ? 'Something changed since this was posted, so nothing was sent. Here is the new version. Please check it and press Send again.' : '',
  embeds: [{
    title: `Round ${race.round} drivers for the ${where(d, o.league)}`, color: RED,
    description: `${lines(o.changes)}`.slice(0, 3900),
    fields: [
      ...section('To fix', w.fix), ...section('Notes', w.notes),
      ...(w.none.length ? [{ name: 'No lineup, so their cars stay as they are', value: w.none.join(', ').slice(0, 1024) }] : []),
    ],
    footer: { text: `Why now: ${o.why}. Cars, numbers and skins don't change. Nothing is sent until an administrator presses Send.` },
  }],
  components: row(button(`srvgo:${id}`, 'Send to server', 3), button(`srvno:${id}`, 'Cancel', 2)),
  allowed_mentions: { parse: [] as string[] },
});
const plain = (title: string, description: string, color = GREY, components: unknown[] = []) => ({ content: '', embeds: [{ title, color, description: description.slice(0, 3900) }], components, allowed_mentions: { parse: [] as string[] } });

/** Post the changes in #admins with a Send button. Says so, rather than posting a button, when there is nothing to send. */
export async function offerList(d: Deps, race: Race, league: League, why: string): Promise<string> {
  if (!d.server?.target(league) || !d.discord) return `${leagueName(league)}'s server isn't switched on yet.`;
  const w = await work(d, race, league);
  if (!w.entered) return `No ${leagueName(league)} team has sent a lineup for Round ${race.round}, so there is nothing to send.`;
  if (!w.changes.length) {
    const text = `The ${where(d, league)} already matches the Round ${race.round} lineups.${w.fix.length ? `\n\n**To fix**\n${bullets(w.fix)}` : ''}`;
    if (w.fix.length) await d.discord.post('admins', plain(`Round ${race.round} drivers for the ${where(d, league)}`, text, RED));
    return text;
  }
  const o: Offer = { league, round: race.round, changes: w.changes, why }, id = newId();
  await d.kv.put(`srv:${id}`, JSON.stringify(o), { expirationTtl: 3 * DAY });
  await d.discord.post('admins', cardOf(d, race, o, id, w));
  return `${w.changes.length} change${w.changes.length === 1 ? '' : 's'} for the ${where(d, league)}. Check and send ${w.changes.length === 1 ? 'it' : 'them'} in #admins.`;
}

export async function serverCommand(i: Interaction, d: Deps) {
  if (!isAdmin(i.member, d)) return reply('Only administrators can send drivers to the race servers.');
  const o = opts(i), league = o.league as League;
  const race = o.round ? races.find((r) => r.round === Number(o.round)) : raceOnOrAfter(today(d), races);
  if (!race || race.date < today(d)) return reply(o.round ? `Round ${o.round} isn't an upcoming round.` : 'There are no rounds left this season.');
  d.defer(offerList(d, race, league, `/server by ${i.member!.user.username}`).catch((e) => { console.error(e); return `Nothing was changed: ${message(e)}`; })
    .then((content) => d.editOriginal(i.token, { content: content.slice(0, 1990), allowed_mentions: { parse: [] } })));
  return { type: 5, data: { flags: EPHEMERAL } };
}

/** Back up, send, read back, compare. Returns what's wrong with the result, if anything. */
async function send(d: Deps, league: League, id: string, text: string, changes: Change[]): Promise<string[]> {
  if (await d.server!.racing(league)) throw new Error('A qualifying or race session is running on that server. Nothing was sent. Try again when it has finished.');
  const next = apply(text, changes);
  await d.kv.put(`srvb:${id}`, text, { expirationTtl: 30 * DAY });
  await d.server!.write(league, next);
  const saved = await d.server!.read(league).catch((e) => { throw new Error(`The list was sent, but I couldn't read it back to check it (${message(e)}). Please look at the server.`); });
  // Remember which car everyone has been in, so a regular gets theirs back after a reserve has used it.
  const last = JSON.parse((await d.kv.get(`srvh:${league}`)) ?? '{}');
  for (const c of changes) if (c.from.guid) last[c.from.guid] = c.seat;
  for (const s of seatsOf(split(saved).classes)) if (s.guid) last[s.guid] = s.id;
  await d.kv.put(`srvh:${league}`, JSON.stringify(last));
  return verify(next, saved);
}

export async function serverButton(i: Interaction, d: Deps, action: string, id: string) {
  if (!isAdmin(i.member, d)) return reply('Only administrators can send drivers to the race servers.');
  const by = i.member!.user.username, key = action === 'srvgo' || action === 'srvno' ? `srv:${id}` : `srvs:${id}`;
  const s = await d.kv.get(key);
  if (!s || !d.server) return { type: 7, data: { components: [] } };
  const o = JSON.parse(s) as Sent, race = races.find((r) => r.round === o.round)!;
  const title = `Round ${o.round} drivers for the ${where(d, o.league)}`;
  const put = (body: unknown) => d.editOriginal(i.token, body);
  if (action === 'srvno') { await d.kv.delete(key); return { type: 7, data: plain(`${title}: cancelled`, `Cancelled by ${by}. The server wasn't changed.`) }; }

  await d.kv.delete(key); // a second press finds nothing to do
  const again = () => d.kv.put(key, s, { expirationTtl: DAY });
  const result = async (n: string, bad: string[], changes: Change[], done: string) => {
    if (bad.length) {
      await d.kv.put(`srvs:${n}`, JSON.stringify({ ...o, changes, by, at: d.now().toISOString() } satisfies Sent), { expirationTtl: HOUR });
      return put(plain(`⚠️ ${title}: check the server`, `The list was sent, but afterwards ${bad.join(', and ')}.\n\nLook at the championship on the server. **Restore backup** puts the whole championship back as it was just before this, results included. It works for an hour.`, RED, row(button(`srvbk:${n}`, 'Restore backup', 4))));
    }
    await d.kv.put(`srvs:${n}`, JSON.stringify({ ...o, changes, by, at: d.now().toISOString() } satisfies Sent), { expirationTtl: 7 * DAY });
    return put(plain(`✅ ${title}: ${done}`, `${lines(changes)}\n\nRead back and checked. Results and settings are unchanged.`, GREEN, action === 'srvgo' ? row(button(`srvun:${n}`, 'Undo', 2)) : []));
  };

  d.defer((async () => {
    try {
      if (action === 'srvgo') {
        if (race.date < today(d)) return put(plain(`${title}: too late`, `Round ${o.round} has already been run. Nothing was sent.`));
        const w = await work(d, race, o.league);
        if (JSON.stringify(w.changes) !== JSON.stringify(o.changes)) {
          if (!w.changes.length) return put(plain(`${title}: nothing to send`, 'The server already matches the lineups.'));
          await d.kv.put(key, JSON.stringify({ ...o, changes: w.changes }), { expirationTtl: 3 * DAY });
          return put(cardOf(d, race, { ...o, changes: w.changes }, id, w, true));
        }
        return await result(id, await send(d, o.league, id, w.text, o.changes), o.changes, `sent by ${by}`);
      }
      if (action === 'srvun') {
        // Swaps these drivers back on today's championship, so results added since are kept.
        const back = undo(o.changes);
        return await result(`${id}u`, await send(d, o.league, `${id}u`, await d.server!.read(o.league), back), back, `undone by ${by}`);
      }
      const backup = await d.kv.get(`srvb:${id}`);
      if (!backup) throw new Error('That backup is no longer there.');
      if (await d.server!.racing(o.league)) throw new Error('A qualifying or race session is running on that server. Try again when it has finished.');
      const text = apply(backup, []);
      await d.server!.write(o.league, text);
      const bad = verify(text, await d.server!.read(o.league));
      return put(plain(bad.length ? `⚠️ ${title}: backup sent, still different` : `${title}: backup restored`, bad.length ? `After restoring, ${bad.join(', and ')}. Please check the championship by hand.` : `Restored by ${by}. The championship is as it was before the list was sent.`, bad.length ? RED : GREY));
    } catch (e) {
      console.error('server list failed', e);
      await again();
      const label = action === 'srvgo' ? 'Try again' : action === 'srvun' ? 'Try undo again' : 'Try restore again';
      return put(plain(`⚠️ ${title}`, message(e), RED, row(button(`${action}:${id}`, label, 1), ...(action === 'srvgo' ? [button(`srvno:${id}`, 'Cancel', 2)] : []))));
    }
  })());
  return { type: 6 };
}

/** One line per league for /setup: can the bot log in and see its championship? Changes nothing. */
export async function serverStatus(d: Deps): Promise<string> {
  return (await Promise.all((['L1', 'L2'] as League[]).map(async (l) => {
    if (!d.server?.target(l)) return `${leagueName(l)} server: not switched on.`;
    try { return `${where(d, l)}: logged in, ${seatsOf(split(await d.server.read(l)).classes).length} cars${(await d.server.racing(l)) ? ', a race is running' : ''}.`; }
    catch (e) { return `${where(d, l)}: ${message(e)}`; }
  }))).join('\n');
}
