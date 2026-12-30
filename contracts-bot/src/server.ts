// Lineups to the race servers.
//
// A lineup that passes the rules goes to its server by itself: /lineup and approved late changes join a queue, and the five-minute
// timer sends what is waiting (serverTick), so changes made together go in together. Nobody has to press anything. /server lets an
// administrator check a round and send it by hand.
//
// A driver with no Steam ID waits: his team mate goes in without him, and he follows by himself once he fills in the signup form
// (recheckDriver). Once an hour, both servers are compared with the lineups and any difference is put right (hourly).
//
// Cars are fixed for the season, so a lineup only changes the driver's name and Steam ID (src/lib/server-list.ts). Skins follow the Garage (server-skins.ts). Each send keeps a backup,
// reads the list back and compares it. No AI is involved.
import { isAdmin, loadStarts, newId, opts, races, reply, rules, teamName, today, type Deps, type Interaction } from './bot';
import { later, plainly, trouble } from './answer';
import { steamIdOf } from './lineups';
import { loadManagers } from './managers';
import { startOf } from './raceweek';
import { apply, nextRound, plan, seatsOf, split, undo, verify, type Change, type Problem, type TeamLineup } from '../../src/lib/server-list';
import { banApplies, checkLineup } from '../../src/lib/lineup-rules';
import { inForce, raceOnOrAfter, roleOn, samePerson, type League, type Race } from '../../src/lib/contract-rules';
import sync from '../../src/data/server-sync.json';
import { dueSkins, keepSkins, offerSkins, skinButton, skinField, skinsBeforeRestart, skinsTick, trySkins } from './server-skins';
import { applySkins, type SkinChange } from '../../src/lib/server-skins';

export const RED = 0xe2001a, GREEN = 0x1a9b4b, GREY = 0x6b7280;
const EPHEMERAL = 64, HOUR = 3600, DAY = 24 * HOUR;
export const SERVER_COMMANDS = ['server'];
export const SERVER_BUTTONS = ['srvgo', 'srvno', 'srvun', 'srvbk', 'srvrs', 'srvry', 'skgo', 'skno', 'skun'];
export const leagueName = (l: League) => (l === 'L1' ? 'League 1' : 'League 2');
export const bullets = (xs: string[]) => xs.map((x) => `• ${x}`).join('\n');
export const button = (custom_id: string, label: string, style: number) => ({ type: 2, style, label, custom_id });
export const row = (...b: unknown[]) => [{ type: 1, components: b }];
type Offer = { league: League; round: number; changes: Change[]; why: string };
type Sent = Offer & { by: string; at: string };

export const where = (d: Deps, l: League) => `${leagueName(l)} server${d.server?.target(l)?.test ? ' (BOT TEST copy)' : ''}`;
const who = (x: { name: string }) => x.name || '*empty*';
const lines = (cs: Change[]) => cs.map((c) => (c.from.name === c.to.name && c.to.name
  ? `**${c.team}** \`${c.skin}\`: ${c.to.name}, new Steam ID` : `**${c.team}** \`${c.skin}\`: ${who(c.from)} ➜ **${who(c.to)}**`)).join('\n');
const section = (name: string, xs: string[]) => (xs.length ? [{ name, value: bullets(xs).slice(0, 1024) }] : []);

/** Compare the round's lineups with the cars on the server now. lineupsOnly: leave every other team's cars alone, banned drivers included. */
async function work(d: Deps, race: Race, league: League, held: Record<string, string> = {}, lineupsOnly = false) {
  const [text, { doc: cdoc }, { doc }, roster, entries, shed, last] = await Promise.all([
    d.server!.read(league), d.github.read(), d.lineups!.read(), d.roster?.() ?? null, d.entries?.() ?? null,
    d.garage?.read().then((g) => g.doc, () => null) ?? null, d.kv.get(`srvh:${league}`),
  ]);
  const { aliases, contracts, season } = cdoc, cars = shed?.cars ?? [];
  const teams = rules.teams.filter((t) => t.league === league).map((t) => t.name), entered = doc.rounds[race.round]?.[league]?.teams ?? {};
  const lineups: TeamLineup[] = [], none: string[] = [], sent: Record<string, string> = {};
  // A lineup entered before the last round was run: count League 1 rounds again (3.9.3), because that round may have used one up.
  const last5 = races.filter((r) => r.date < race.date).at(-1)?.date ?? '';
  const starts = league === 'L1' && Object.values(entered).some((e) => e.at.slice(0, 10) <= last5) ? await loadStarts(d, 5000) : undefined;
  for (const team of teams) {
    const e = entered[team];
    if (!e) { none.push(teamName(team)); continue; }
    if (held[team] === e.at) continue; // an administrator undid this one: leave it until the team sends another
    sent[team] = e.at;
    // Contracts, bans and Sparks Law may have changed since the lineup went in.
    const blocked = checkLineup({ team, league, race, drivers: e.drivers, contracts, doc, rules, races, season, aliases, starts }).errors;
    lineups.push({ team, blocked, drivers: await Promise.all(e.drivers.map(async (p) => ({
      name: p.name, discordId: p.discordId, guid: (await steamIdOf(d, p, league, aliases, roster, entries)).guid,
      main: contracts.some((c) => c.team === team && samePerson(c, { driver: p.name, discordId: p.discordId }, aliases) && inForce(c, race.date, races, season) && roleOn(c, race.date) === 'main'),
    }))) });
  }
  const seats = seatsOf(split(text).classes);
  const barred = [
    ...doc.bans.filter((b) => banApplies(b, league, race.round) && (b.kind === 'race' || b.kind === 'season')).map((b) => ({ name: b.name, why: b.kind === 'season' ? 'is banned for the season' : 'has a race ban' })),
    ...contracts.filter((c) => c.league === league && c.status !== 'rumoured' && c.gardeningLeave?.includes(race.round)).map((c) => ({ name: c.driver, why: 'has to sit this round out under Sparks Law' })),
  ];
  const out = plan({
    seats, league, teams, lineups, names: sync.teams, aliases, label: teamName, barred, barredInLineupsOnly: lineupsOnly, last: JSON.parse(last ?? '{}'),
    owner: (skin) => cars.find((c) => c.league === league && c.folder === skin)?.driver,
  });
  // unread: a sheet couldn't be read, so a missing Steam ID or a used-up League 1 limit may not be what it seems.
  return { ...out, shed, aliases, text, none, seats, entered: lineups.length, sent, unread: { ids: (!!d.roster && !roster) || (!!d.entries && !entries), starts: starts === null } };
}

const cardOf = (d: Deps, race: Race, o: Offer, id: string, w: { fix: Problem[]; notes: string[]; none: string[] }, changed = false) => ({
  content: changed ? 'Something changed since this was posted, so nothing was sent. Here is the new version. Please check it and press Send again.' : '',
  embeds: [{
    title: `Round ${race.round} drivers for the ${where(d, o.league)}`, color: RED,
    description: `${lines(o.changes)}`.slice(0, 3900),
    fields: [
      ...section('To fix', w.fix.map((f) => f.text)), ...section('Notes', w.notes),
      ...(w.none.length ? [{ name: 'No lineup, so their cars stay as they are', value: w.none.join(', ').slice(0, 1024) }] : []),
    ],
    footer: { text: `Why now: ${o.why}. Cars, numbers and skins don't change.` },
  }],
  components: row(button(`srvgo:${id}`, 'Send to server', 3), button(`srvno:${id}`, 'Cancel', 2)),
  allowed_mentions: { parse: [] as string[] },
});
export const plain = (title: string, description: string, color = GREY, components: unknown[] = []) => ({ content: '', embeds: [{ title, color, description: description.slice(0, 3900) }], components, allowed_mentions: { parse: [] as string[] } });

/** Routine posts go in #logs. Only what needs somebody to step in goes in #admins. */
export const LOGS = 'logs';

/** Post the changes in #logs with a Send button. Says so, rather than posting a button, when there is nothing to send. */
export async function offerList(d: Deps, race: Race, league: League, why: string): Promise<string> {
  if (!d.server?.target(league) || !d.discord) return `${leagueName(league)}'s server isn't switched on yet.`;
  const w = await work(d, race, league);
  if (!w.entered) return `No ${leagueName(league)} team has sent a lineup for Round ${race.round}, so there is nothing to send.`;
  if (!w.changes.length) {
    await d.kv.delete(`srvp:${league}`); // looked at by hand, and right: automatic updates can carry on
    const text = `The ${where(d, league)} already matches the Round ${race.round} lineups.${w.fix.length ? `\n\n**To fix**\n${bullets(w.fix.map((f) => f.text))}` : ''}`;
    if (w.fix.length) await d.discord.post(LOGS, plain(`Round ${race.round} drivers for the ${where(d, league)}`, text, RED));
    return text;
  }
  const o: Offer = { league, round: race.round, changes: w.changes, why }, id = newId();
  await d.kv.put(`srv:${id}`, JSON.stringify(o), { expirationTtl: 3 * DAY });
  await d.discord.post(LOGS, cardOf(d, race, o, id, w));
  return `${w.changes.length} change${w.changes.length === 1 ? '' : 's'} for the ${where(d, league)}. Check and send ${w.changes.length === 1 ? 'it' : 'them'} in #logs.`;
}

export async function serverCommand(i: Interaction, d: Deps) {
  if (!isAdmin(i.member, d)) return reply('Only administrators can send drivers to the race servers.');
  const o = opts(i), league = o.league as League;
  const race = o.round ? races.find((r) => r.round === Number(o.round)) : raceOnOrAfter(today(d), races);
  if (!race || race.date < today(d)) return reply(o.round ? `Round ${o.round} isn't an upcoming round.` : 'There are no rounds left this season.');
  if (o.what === 'skins') return later(i, d, () => offerSkins(d, race, league), { check: '#logs' });
  if (o.what === 'trial') return later(i, d, () => trySkins(d, race, league), { check: 'the BOT TEST championship' });
  return later(i, d, () => offerList(d, race, league, `/server by ${i.member!.user.username}`), { check: '#logs' });
}

/** The card for a send that didn't check out. Automatic updates stop for that league until an administrator has looked. */
export async function badCard(d: Deps, o: Offer, id: string, bad: string[], by: string) {
  await d.kv.put(`srvs:${id}`, JSON.stringify({ ...o, by, at: d.now().toISOString() } satisfies Sent), { expirationTtl: HOUR });
  await d.kv.put(`srvp:${o.league}`, d.now().toISOString());
  return plain(`⚠️ ${o.why === 'skins' ? 'Skins' : `Round ${o.round} drivers`} for the ${where(d, o.league)}: check the server`, `The list was sent, but afterwards ${bad.join(', and ')}.\n\nLook at the championship on the server. **Restore backup** puts the whole championship back as it was just before this, results included. It works for an hour.\n\nAutomatic updates for ${leagueName(o.league)} are paused until an administrator sends a list with \`/server\`.`, RED, row(button(`srvbk:${id}`, 'Restore backup', 4)));
}

/** After an undo: don't send those teams' current lineups again. A new /lineup from the team, or /server, does. */
async function hold(d: Deps, o: Offer) {
  const { doc } = await d.lineups!.read(), teams = doc.rounds[o.round]?.[o.league]?.teams ?? {};
  const held = JSON.parse((await d.kv.get(`srvu:${o.league}`)) ?? '{}');
  for (const t of o.changes.flatMap((c) => [c.of, c.for])) if (t && teams[t]) held[t] = teams[t].at;
  await d.kv.put(`srvu:${o.league}`, JSON.stringify(held), { expirationTtl: 30 * DAY });
}

/** Back up, send, read back, compare. Returns what's wrong with the result, if anything. */
async function send(d: Deps, league: League, id: string, text: string, changes: Change[], skins: SkinChange[] = []): Promise<string[]> {
  if ((await d.server!.state(league)).racing) throw new Error('A qualifying or race session is running on that server. Nothing was sent. Try again when it has finished.');
  const drivers = apply(text, changes), next = skins.length ? applySkins(drivers, skins) : drivers;
  await d.kv.put(`srvb:${id}`, text, { expirationTtl: 30 * DAY });
  await d.server!.write(league, next);
  const saved = await d.server!.read(league).catch((e) => { throw new Error(`The list was sent, but I couldn't read it back to check it (${plainly(e)}). Please look at the server.`); });
  // Remember which car everyone has been in, so a regular gets theirs back after a reserve has used it.
  const last = JSON.parse((await d.kv.get(`srvh:${league}`)) ?? '{}');
  for (const c of changes) if (c.from.guid) last[c.from.guid] = c.seat;
  for (const s of seatsOf(split(saved).classes)) if (s.guid) last[s.guid] = s.id;
  await d.kv.put(`srvh:${league}`, JSON.stringify(last));
  return verify(next, saved);
}

export async function serverButton(i: Interaction, d: Deps, action: string, id: string) {
  if (!isAdmin(i.member, d)) return reply('Only administrators can send drivers to the race servers.');
  if (action.startsWith('sk')) return skinButton(i, d, action, id);
  if (action === 'srvrs' || action === 'srvry') return restartButton(i, d, id as League, action === 'srvry');
  const by = i.member!.user.username, key = action === 'srvgo' || action === 'srvno' ? `srv:${id}` : `srvs:${id}`;
  const s = await d.kv.get(key);
  if (!s || !d.server) return { type: 7, data: { components: [] } };
  const o = JSON.parse(s) as Sent, race = races.find((r) => r.round === o.round)!;
  const title = `Round ${o.round} drivers for the ${where(d, o.league)}`;
  type Card = ReturnType<typeof plain>;
  if (action === 'srvno') { await d.kv.delete(key); return { type: 7, data: plain(`${title}: cancelled`, `Cancelled by ${by}. The server wasn't changed.`) }; }

  await d.kv.delete(key); // a second press finds nothing to do
  const again = () => d.kv.put(key, s, { expirationTtl: DAY });
  let there = false; // the server has the new list, so an error after this isn't a reason to send it again
  const result = async (n: string, bad: string[], changes: Change[], done: string): Promise<Card> => {
    there = true;
    if (bad.length) return badCard(d, { ...o, changes }, n, bad, by);
    await d.kv.delete(`srvp:${o.league}`); // checked by hand and fine: automatic updates can carry on
    await d.kv.put(`srvs:${n}`, JSON.stringify({ ...o, changes, by, at: d.now().toISOString() } satisfies Sent), { expirationTtl: 7 * DAY });
    const practice = await queueRestart(d, o.league);
    const tools = [...(practice.queued ? [button(`srvrs:${o.league}`, 'Restart practice now', 2)] : []), ...(action === 'srvgo' ? [button(`srvun:${n}`, 'Undo', 2)] : [])];
    return plain(`✅ ${title}: ${done}`, `${lines(changes)}\n\nRead back and checked. Results and settings are unchanged.\n\n${practice.text}`, GREEN, tools.length ? row(...tools) : []);
  };

  return later(i, d, async (): Promise<Card> => {
    try {
      if (action === 'srvgo') {
        if (race.date < today(d)) return plain(`${title}: too late`, `Round ${o.round} has already been run. Nothing was sent.`);
        const w = await work(d, race, o.league);
        if (JSON.stringify(w.changes) !== JSON.stringify(o.changes)) {
          if (!w.changes.length) return plain(`${title}: nothing to send`, 'The server already matches the lineups.');
          await d.kv.put(key, JSON.stringify({ ...o, changes: w.changes }), { expirationTtl: 3 * DAY });
          return cardOf(d, race, { ...o, changes: w.changes }, id, w, true) as unknown as Card;
        }
        return await result(id, await send(d, o.league, id, w.text, o.changes), o.changes, `sent by ${by}`);
      }
      if (action === 'srvun') {
        // Swaps these drivers back on today's championship, so results added since are kept.
        const back = undo(o.changes);
        await hold(d, o);
        return await result(`${id}u`, await send(d, o.league, `${id}u`, await d.server!.read(o.league), back), back, `undone by ${by}`);
      }
      const backup = await d.kv.get(`srvb:${id}`);
      if (!backup) throw new Error('That backup is no longer there.');
      if ((await d.server!.state(o.league)).racing) throw new Error('A qualifying or race session is running on that server. Try again when it has finished.');
      const text = apply(backup, []);
      await d.server!.write(o.league, text);
      const bad = verify(text, await d.server!.read(o.league).catch((e) => { throw new Error(`The backup was sent, but I couldn't read the championship back to check it (${plainly(e)}). Please look at the server.`); }));
      if (!bad.length) await hold(d, o);
      return plain(bad.length ? `⚠️ ${title}: backup sent, still different` : `${title}: backup restored`, bad.length ? `After restoring, ${bad.join(', and ')}. Please check the championship by hand.` : `Restored by ${by}. The championship is as it was before the list was sent.`, bad.length ? RED : GREY);
    } catch (e) {
      console.error('server list failed', e);
      const why = plainly(e);
      await trouble(d, i, why);
      if (there) return plain(`⚠️ ${title}: sent, but not finished`, `The server has the new list, but the bot couldn't tidy up after it: ${why}\n\nCheck the championship on the server. Run \`/server\` in a few minutes to compare it with the lineups.`, RED);
      await again().catch((x) => console.error('could not keep the request', x));
      const label = action === 'srvgo' ? 'Try again' : action === 'srvun' ? 'Try undo again' : 'Try restore again';
      return plain(`⚠️ ${title}`, why, RED, row(button(`${action}:${id}`, label, 1), ...(action === 'srvgo' ? [button(`srvno:${id}`, 'Cancel', 2)] : [])));
    }
  }, { update: true, check: 'the championship on the server' });
}

// ---------- Practice ----------
// A running practice keeps the driver list it started with. The new one needs a restart, which disconnects everyone, so the bot
// waits until the server is empty. However many changes are sent meanwhile, that is one restart.
type Waiting = { since: string; empty: number; failed: number; /** Managers to tell when practice has restarted: Discord id, and their drivers. */ tell?: Record<string, string> };
const EMPTY_CHECKS = 2; // five minutes apart (the race-week timer)
const count = (n: number) => `${n} driver${n === 1 ? '' : 's'}`;
const waitKey = (l: League) => `srvr:${l}`;
const saveWait = (d: Deps, l: League, w: Waiting) => d.kv.put(waitKey(l), JSON.stringify(w), { expirationTtl: 3 * DAY });

/** After a new list has been sent: line up one restart, and say what will happen. */
export async function queueRestart(d: Deps, league: League, tell: Record<string, string> = {}): Promise<{ queued: boolean; text: string }> {
  const old = JSON.parse((await d.kv.get(waitKey(league))) ?? '{}') as Partial<Waiting>;
  const wait = (empty: number) => saveWait(d, league, { since: d.now().toISOString(), empty, failed: 0, tell: { ...old.tell, ...tell } });
  if (d.server!.target(league)?.test) return { queued: false, text: "**Practice:** left alone, because this is the test copy." };
  try {
    const s = await d.server!.state(league);
    if (!s.practice) return { queued: false, text: "**Practice:** none is running, so there's nothing to restart." };
    await wait(s.drivers ? 0 : 1);
    return { queued: true, text: s.drivers ? `**Practice:** ${count(s.drivers)} on now. It restarts with the new list once the server is empty, so nobody's session is cut short.` : '**Practice:** nobody is on, so it restarts with the new list in a few minutes.' };
  } catch (e) {
    await wait(0);
    return { queued: true, text: '**Practice:** restarts with the new list once the server is empty.' };
  }
}

/** Restart practice for the round it is running. Returns why not, if it can't. `kick`: go ahead with drivers on the server. */
async function restartPractice(d: Deps, league: League, kick: boolean): Promise<string | null> {
  const srv = d.server!;
  if (srv.target(league)?.test) return "This is the test copy, so practice isn't touched.";
  const [text, on] = await Promise.all([srv.read(league), srv.session(league)]), round = nextRound(text);
  if (!round || round.track !== on.track || round.layout !== on.layout) return "The practice that's running isn't for the next round, so I left it alone. Restart it on the server if you need to.";
  // Looked at last, so somebody who has just joined isn't thrown off.
  const s = await srv.state(league);
  if (s.racing) return 'A qualifying or race session is running, so I left it alone.';
  if (!s.practice) return "No championship practice is running, so there's nothing to restart.";
  if (s.drivers && !kick) return `${count(s.drivers)} joined just now, so I left it alone.`;
  await srv.startPractice(league, round.id);
  const after = await srv.session(league);
  if (after.elapsed > 120_000 || !(await srv.state(league)).practice) throw new Error("Practice didn't restart. The bot's account may not have permission to start events.");
  const w = JSON.parse((await d.kv.get(waitKey(league))) ?? '{}') as Partial<Waiting>;
  await d.kv.delete(waitKey(league));
  for (const [id, drivers] of Object.entries(w.tell ?? {})) await tellManager(d, { by: id }, `${leagueName(league)} practice has restarted, so ${drivers} can join now.`);
  return null;
}

/** Every five minutes: restart practice where a new list is waiting and the server has been empty for two checks. */
async function practiceTick(d: Deps, leagues: League[], race: Race, busy: League[]): Promise<string[]> {
  const log: string[] = [];
  for (const l of leagues) {
    const raw = d.server?.target(l) ? await d.kv.get(waitKey(l)) : null;
    if (!raw) continue;
    const w = JSON.parse(raw) as Waiting;
    try {
      const s = await d.server!.state(l);
      // The race loads the new list itself, and so does whatever is started next.
      if (s.racing || !s.practice) { await d.kv.delete(waitKey(l)); log.push(`${l} practice: no restart needed`); continue; }
      if (s.drivers) { if (w.empty) await saveWait(d, l, { ...w, empty: 0 }); continue; }
      // Empty for the first time: put any new skins on now, so the restart in five minutes brings them in too.
      if (w.empty + 1 < EMPTY_CHECKS && !busy.includes(l)) { const s = await skinsBeforeRestart(d, race, l).catch((e) => { console.error('skins failed', e); return plainly(e); }); if (s) log.push(`${l} skins: ${s}`); }
      if (w.empty + 1 < EMPTY_CHECKS) { await saveWait(d, l, { ...w, empty: w.empty + 1 }); continue; }
      const why = await restartPractice(d, l, false);
      if (why && /joined just now/.test(why)) { await saveWait(d, l, { ...w, empty: 0 }); continue; }
      await d.kv.delete(waitKey(l));
      await d.discord!.post(why ? 'admins' : LOGS, { content: why ? `**${leagueName(l)} practice wasn't restarted.** ${why}` : `**${leagueName(l)} practice restarted** with the new drivers. Nobody was on.`, allowed_mentions: { parse: [] } });
      log.push(`${l} practice: ${why ?? 'restarted'}`);
    } catch (e) {
      log.push(`${l} practice: ${plainly(e)}`);
      if (w.failed + 1 < 3) { await saveWait(d, l, { ...w, failed: w.failed + 1 }); continue; }
      await d.kv.delete(waitKey(l));
      await d.discord!.post('admins', { content: `**I couldn't restart ${leagueName(l)} practice**, so new drivers can't join it yet. ${plainly(e)} Please restart it on the server with **Start Practice Event**.`, allowed_mentions: { parse: [] } });
    }
  }
  return log;
}

/** "Restart practice now": straight away if the server is empty, otherwise it asks first, because everyone on it is disconnected. */
function restartButton(i: Interaction, d: Deps, league: League, sure: boolean) {
  const put = (content: string, components: unknown[] = []) => ({ content, components, allowed_mentions: { parse: [] } });
  return later(i, d, async () => {
    const s = await d.server!.state(league);
    if (s.drivers && s.practice && !sure) return put(`**${count(s.drivers)} on the ${leagueName(league)} server.** Restarting disconnects them, and they can rejoin straight away.`, row(button(`srvry:${league}`, 'Restart anyway', 4)));
    return put((await restartPractice(d, league, sure)) ?? `${leagueName(league)} practice has restarted with the new drivers.`);
  }, { update: sure, check: 'the server', failed: (why) => put(why) });
}

// ---------- Automatic updates ----------
const LATER = 'later';
type Job = { league: League; round: number; team?: string; drivers?: string; by?: string; token?: string; at: string; tries?: number; /** For the #logs post. */ why?: string };
/** Managers whose driver had no Steam ID when their lineup (sent at `at`) went in, by team, so they can be told when he's in. */
type Owed = Record<string, { by: string; at: string; drivers: string[] }>;
const joined = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0] ?? '');
const nextRace = (d: Deps) => raceOnOrAfter(today(d), races);

/** Private message to a manager: under their own command while that still works (15 minutes), otherwise a DM. */
async function tellManager(d: Deps, j: Pick<Job, 'by' | 'token'> & { at?: string }, content: string) {
  const body = { content: content.slice(0, 1900), flags: EPHEMERAL, allowed_mentions: { parse: [] } };
  try {
    if (j.token && j.at && d.now().getTime() - Date.parse(j.at) < 13 * 60_000) await d.discord!.followup(j.token, body);
    else if (j.by) await d.discord!.dm(j.by, { content: body.content, allowed_mentions: body.allowed_mentions });
  } catch (e) { console.error('could not tell the manager', e); }
}

/** A lineup has been saved. Queue it for the server, and say when it will get there. Empty when that league's server is off. */
export async function queueLineup(d: Deps, race: Race, league: League, who: { team: string; drivers: string[]; by: string; token?: string }): Promise<string> {
  // Nothing goes in by itself until the bot knows who runs which team.
  if (!d.server?.target(league) || !(await loadManagers(d))) return '';
  const next = nextRace(d);
  if (next && race.round > next.round) return `This goes on the server once Round ${race.round - 1} has been run.`;
  const j: Job = { league, round: race.round, team: who.team, drivers: joined(who.drivers), by: who.by, token: who.token, at: d.now().toISOString() };
  await d.kv.put(`srvq:${newId()}`, JSON.stringify(j), { expirationTtl: 3 * DAY });
  return "It goes on the race server within about five minutes. I'll tell you when it's there.";
}
/** Look at a league again without a new lineup, at the lock for instance. */
export async function queueCheck(d: Deps, race: Race, league: League, why?: string): Promise<void> {
  if (!d.server?.target(league) || race.round !== nextRace(d)?.round) return;
  await d.kv.put(`srvq:${newId()}`, JSON.stringify({ league, round: race.round, at: d.now().toISOString(), why } satisfies Job), { expirationTtl: 3 * DAY });
}

/** Someone signed up or changed their Steam ID: look again at the leagues that have them in the next round's lineup. */
export async function recheckDriver(d: Deps, id: string, name: string): Promise<void> {
  const race = nextRace(d), on = (['L1', 'L2'] as League[]).filter((l) => d.server?.target(l));
  if (!race || !on.length || !d.lineups) return;
  const { doc } = await d.lineups.read();
  for (const l of on) if (Object.values(doc.rounds[race.round]?.[l]?.teams ?? {}).some((e) => e.drivers.some((p) => p.discordId === id))) await queueCheck(d, race, l, `${name}'s Steam ID was added or changed.`);
}
/** What to do about drivers with no Steam ID. The form finds a driver by the Discord account on his contract, so without one it can't help. */
export function steamHelp(drivers: { name: string; discordId?: string }[], server = true): string {
  const form = drivers.filter((x) => x.discordId).map((x) => x.name);
  return [
    ...(form.length ? [`Ask ${joined(form)} to fill in the form in #driver-signup.${server ? " Once that's done they go in by themselves, so there's no need to send the lineup again." : ''}`] : []),
    ...drivers.filter((x) => !x.discordId).map((x) => `${x.name}'s contract has no Discord account on it, so the signup form won't help. Ask an administrator to put the Steam ID in the Driver Roster tab.`),
  ].join('\n');
}

/**
 * Every five minutes: send waiting lineups for the next round, one update per league, then see to practice.
 * Each league has its own timer (index.ts): one run may make 50 requests on Cloudflare's free plan, and a league can need 35.
 */
export async function serverTick(d: Deps, leagues: League[] = ['L1', 'L2']): Promise<string[]> {
  const log: string[] = [], race = nextRace(d);
  if (!d.server || !d.discord || !d.kv.list || !race || !leagues.some((l) => d.server!.target(l)) || !(await loadManagers(d))) return log;
  // Lineups sent early wait for their round to be next.
  for (const l of leagues) if (d.server.target(l) && (await d.kv.get(`srvl:${l}`)) !== String(race.round)) {
    await queueCheck(d, race, l);
    await d.kv.put(`srvl:${l}`, String(race.round));
  }
  const waiting: { key: string; job: Job }[] = [], busy: League[] = []; // busy: already talked to that server a lot in this run

  for (const key of await d.kv.list('srvq:')) { const s = await d.kv.get(key); if (s) waiting.push({ key, job: JSON.parse(s) }); }
  for (const l of leagues) {
    const mine = waiting.filter((w) => w.job.league === l), clear = () => Promise.all(mine.map((w) => d.kv.delete(w.key)));
    if (!mine.length) { const out = await hourly(d, race, l).catch((e) => { console.error('hourly check failed', e); return plainly(e); }); if (out) { log.push(`${l} hourly check: ${out}`); busy.push(l); } const skins = await skinsTick(d, race, l).catch((e) => { console.error('skins failed', e); return plainly(e); }); if (skins) log.push(`${l} skins: ${skins}`); continue; }
    if (!d.server.target(l)) { await clear(); continue; }
    busy.push(l);
    try {
      if (await d.kv.get(`srvp:${l}`)) { log.push(`${l} server: paused`); await clear(); await Promise.all(mine.filter((w) => w.job.team).map((w) => tellManager(d, w.job, `Your Round ${w.job.round} lineup is saved, but server updates are paused while an administrator checks something.`))); continue; }
      if ((await d.server.state(l)).racing) { log.push(`${l} server: a race is running, waiting`); continue; }
      log.push(`${l} server: ${await autoSend(d, race, l, mine.map((w) => w.job).filter((j) => j.round === race.round))}`);
      await clear();
    } catch (e) {
      console.error('automatic update failed', e);
      const tries = Math.max(...mine.map((w) => w.job.tries ?? 0)) + 1;
      log.push(`${l} server: ${plainly(e)} (try ${tries})`);
      if (tries < 3) { await Promise.all(mine.map((w) => d.kv.put(w.key, JSON.stringify({ ...w.job, tries }), { expirationTtl: 3 * DAY }))); continue; }
      await clear();
      await d.discord.post('admins', { content: `**I couldn't update the ${where(d, l)}** after three tries. ${plainly(e)} When it's sorted, run \`/server\` to send the lineups.`, allowed_mentions: { parse: [] } });
      await Promise.all(mine.filter((w) => w.job.team).map((w) => tellManager(d, w.job, `Your Round ${w.job.round} lineup is saved, but I couldn't reach the race server. The administrators know.`)));
    }
  }
  return [...log, ...(await practiceTick(d, leagues, race, busy))];
}

const CHECK_AT = 40, QUIET = 3 * HOUR; // minutes past the hour, away from the race-week jobs; and seconds before qualifying
/**
 * Once an hour, on the five-minute timer: is each server still what the lineups say? Puts right any difference for teams that have
 * sent one, hand edits included. Not while paused, not for a team whose lineup was undone, and not from three hours before
 * qualifying until the next round is up: results are being made then, and only a new lineup is worth an update.
 */
async function hourly(d: Deps, race: Race, l: League): Promise<string> {
  const now = d.now(), late = now.getUTCMinutes() - CHECK_AT;
  if (!d.server!.target(l) || late < 0 || late >= 5) return '';
  if (now.getTime() >= (await startOf(d, race, l)).getTime() - QUIET * 1000 || (await d.kv.get(`srvp:${l}`))) return '';
  if (!Object.keys((await d.lineups!.read()).doc.rounds[race.round]?.[l]?.teams ?? {}).length) return ''; // most of the time between rounds
  if ((await d.server!.state(l)).racing) return 'a race is running, left alone';
  return autoSend(d, race, l, [], true);
}

async function autoSend(d: Deps, race: Race, league: League, jobs: Job[], hourly = false): Promise<string> {
  const w = await work(d, race, league, JSON.parse((await d.kv.get(`srvu:${league}`)) ?? '{}'), hourly);
  if (hourly && w.unread.starts) return "the results couldn't be read, so nothing was compared";
  // Tell the admins about each problem once, and the manager every time. The hourly check doesn't report a Steam ID it couldn't look up.
  const unsure = hourly && w.unread.ids, fix = unsure ? w.fix.filter((f) => !f.steam) : w.fix;
  const seen = JSON.parse((await d.kv.get(`srvf:${league}`)) ?? '[]') as string[], key = (f: Problem) => `${race.round}|${f.text}`;
  const fresh = fix.filter((f) => !seen.includes(key(f))), now = [...new Set([...fix.map(key), ...(unsure ? seen : [])])];
  if (JSON.stringify(seen) !== JSON.stringify(now)) await d.kv.put(`srvf:${league}`, JSON.stringify(now));
  // Only the newest lineup from each team counts.
  const teams = [...new Map(jobs.filter((j) => j.team).map((j) => [j.team!, j])).values()];
  const problems = (j: Job) => w.fix.filter((f) => f.team === j.team), seated = (team: string) => joined(w.seated[team] ?? []);

  // Who is still waiting for a Steam ID, and who has just got in. A newer lineup or an undo ends the wait.
  const before = (await d.kv.get(`srvw:${league}`)) ?? '{}', owed: Owed = {}, arrived: Job[] = [];
  for (const [team, x] of Object.entries(JSON.parse(before) as Owed)) {
    if (w.sent[team] !== x.at || teams.some((j) => j.team === team)) continue;
    const isIn = (n: string) => !!w.seated[team]?.includes(n), left = x.drivers.filter((n) => !isIn(n));
    if (left.length < x.drivers.length) arrived.push({ league, round: race.round, team, by: x.by, drivers: joined(x.drivers.filter(isIn)), at: x.at });
    if (left.length) owed[team] = { ...x, drivers: left };
  }
  for (const j of teams) {
    const drivers = problems(j).filter((f) => f.steam).map((f) => f.driver!.name);
    if (j.by && w.sent[j.team!] && drivers.length) owed[j.team!] = { by: j.by, at: w.sent[j.team!], drivers };
  }
  const remember = async () => { if (JSON.stringify(owed) !== before) await d.kv.put(`srvw:${league}`, JSON.stringify(owed), { expirationTtl: 30 * DAY }); };

  const title = `Round ${race.round} drivers for the ${where(d, league)}`;
  let practice = '', out = 'already up to date';

  if (w.changes.length) {
    const id = newId(), o: Offer = { league, round: race.round, changes: w.changes, why: hourly ? 'the hourly check' : 'automatic' };
    // The cars' skins go along if any are due, so it's one update and one restart.
    const skins = await dueSkins(d, race, league, w.text, w.shed, w.aliases).catch((e) => { console.error('skins failed', e); return []; });
    const bad = await send(d, league, id, w.text, w.changes, skins).catch(async (e) => {
      // A lineup is tried again in five minutes, and this in an hour, so say so once a day at most.
      if (hourly && !(await d.kv.get(`srvx:${league}`))) {
        await d.kv.put(`srvx:${league}`, '1', { expirationTtl: DAY });
        await d.discord!.post('admins', { content: `**The hourly check couldn't update the ${where(d, league)}**, which doesn't match the lineups. ${plainly(e)} It tries again every hour.`, allowed_mentions: { parse: [] } });
      }
      throw e;
    });
    if (bad.length) {
      await d.discord!.post('admins', await badCard(d, o, id, bad, 'the bot'));
      await Promise.all(teams.map((j) => tellManager(d, j, `Your Round ${race.round} lineup went to the race server, but something didn't look right, so an administrator is checking it.`)));
      return `sent, but ${bad.join(', ')}`;
    }
    const skinId = skins.length ? await keepSkins(d, race, league, skins) : '';
    await d.kv.put(`srvs:${id}`, JSON.stringify({ ...o, by: 'the bot', at: d.now().toISOString() } satisfies Sent), { expirationTtl: 7 * DAY });
    const tell: Record<string, string> = {};
    for (const j of [...teams, ...arrived]) if (j.by && seated(j.team!)) tell[j.by] = tell[j.by] ? `${tell[j.by]}, ${seated(j.team!)}` : seated(j.team!);
    const q = await queueRestart(d, league, tell);
    let queued = q.queued;
    practice = q.text;
    // Nobody on: no reason to wait.
    if (queued && (await d.server!.state(league)).drivers === 0) {
      // These managers hear about it below, so only the ones still waiting from before are told separately.
      const all = JSON.parse((await d.kv.get(waitKey(league))) ?? '{}') as Waiting;
      await saveWait(d, league, { ...all, tell: Object.fromEntries(Object.entries(all.tell ?? {}).filter(([id]) => !tell[id])) });
      const why = await restartPractice(d, league, false).catch((e) => { console.error('practice restart failed', e); return LATER; });
      if (!why) { queued = false; practice = '**Practice:** nobody was on, so it has restarted and the new drivers can join now.'; }
      else if (why === LATER || /joined just now/.test(why)) { await saveWait(d, league, { ...all, empty: 0 }); practice = '**Practice:** it restarts with the new list once the server is empty.'; }
      else { queued = false; await d.kv.delete(waitKey(league)); practice = `**Practice:** ${why}`; }
    }
    const why = hourly ? "The hourly check found that the server didn't match the lineups, and put it right. If somebody changed it on purpose, press **Undo** and the bot leaves it until the team sends a new lineup.\n\n" : '';
    const also = [...new Set(jobs.map((j) => j.why).filter(Boolean))].map((x) => `\n\n${x}`).join('');
    await d.discord!.post(LOGS, {
      ...plain(`✅ ${title}: ${hourly ? 'put right by the hourly check' : 'updated'}`, `${why}${lines(w.changes)}${w.notes.length ? `\n${bullets(w.notes)}` : ''}${skins.length ? `\n\n${skinField(skins)}` : ''}\n\nRead back and checked. Results and settings are unchanged.\n\n${practice}${teams.length ? `\n\nSent in by ${teams.map((j) => `<@${j.by}> (${teamName(j.team!)})`).join(', ')}.` : ''}${also}`, GREEN,
        row(...(queued ? [button(`srvrs:${league}`, 'Restart practice now', 2)] : []), button(`srvun:${id}`, skinId ? 'Undo drivers' : 'Undo', 2), ...(skinId ? [button(`skun:${skinId}`, 'Undo skins', 2)] : []))),
    });
    out = `${w.changes.length} changed`;
  }
  if (fresh.length) {
    const whole = fresh.filter((f) => !f.part), part = fresh.filter((f) => f.part);
    await d.discord!.post(LOGS, plain(`${title}: ${whole.length ? 'stopped' : 'not everyone is in'}`, [
      ...(hourly ? ['Found by the hourly check.'] : []),
      ...(whole.length ? [bullets(whole.map((f) => f.text)), "Those teams' cars were left as they are."] : []),
      ...(part.length ? [bullets(part.map((f) => f.text))] : []),
    ].join('\n\n'), RED));
  }
  await remember();
  for (const j of teams) await tellManager(d, j, lineupNews(j, race, problems(j), seated(j.team!), practice));
  for (const j of arrived) await tellManager(d, { by: j.by }, `✅ ${j.drivers} ${w.seated[j.team!].length > 1 && j.drivers!.includes(' and ') ? 'are' : 'is'} on the ${leagueName(league)} server now, for ${teamName(j.team!)} in Round ${race.round}.${practice ? `\n${practice}` : ''}`);
  return out;
}

/** What a manager hears about the lineup they sent. Never says somebody is in who isn't. */
function lineupNews(j: Job, race: Race, problems: Problem[], seated: string, practice: string): string {
  const steam = problems.filter((f) => f.steam).map((f) => f.driver!), whole = problems.filter((f) => !f.part), server = `${leagueName(j.league)} server`;
  if (whole.length) return `Your Round ${race.round} lineup isn't on the race server yet:\n${bullets(whole.map((f) => f.text))}\n${steam.length === whole.length ? steamHelp(steam) : "Send `/lineup` again once that's sorted."}`;
  if (problems.length) return [
    `⚠️ Only part of ${teamName(j.team!)}'s Round ${race.round} lineup is on the ${server}.`, `**In:** ${seated}`,
    `**Not in yet:** ${problems.map((f) => `${f.driver!.name} (${f.steam ? 'no valid Steam ID' : 'no car for them on the server'})`).join(', ')}`,
    ...(practice ? [practice] : []), ...(steam.length ? [steamHelp(steam)] : []), ...(problems.some((f) => !f.steam) ? ['Ask an administrator to add the car on the server.'] : []),
  ].join('\n');
  if (j.drivers && !seated) return `Your Round ${race.round} lineup is saved, but it isn't on the race server. Send \`/lineup\` again, or ask an administrator.`;
  return `✅ ${teamName(j.team!)}'s Round ${race.round} lineup is on the ${server}${seated ? `: ${seated}` : ''}.${practice ? `\n${practice}` : ''}`;
}

/** One line per league for /setup: can the bot log in and see its championship? Changes nothing. */
export async function serverStatus(d: Deps): Promise<string> {
  return (await loadManagers(d) ? '' : 'Team managers: no list yet, so lineups are not sent to the servers. Load it with /manager.\n') + (await Promise.all((['L1', 'L2'] as League[]).map(async (l) => {
    if (!d.server?.target(l)) return `${leagueName(l)} server: not switched on (needs SERVER_USERNAME and SERVER_PASSWORD).`;
    try { return `${where(d, l)}: logged in, ${seatsOf(split(await d.server.read(l)).classes).length} cars${await d.server.state(l).then((s) => (s.racing ? ', a race is running' : `, ${s.practice ? 'practice is on' : 'no practice running'}, ${count(s.drivers)} on`))}.`; }
    catch (e) { return `${where(d, l)}: ${plainly(e)}`; }
  }))).join('\n');
}
