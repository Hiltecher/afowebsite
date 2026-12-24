// Lineups to the race servers.
//
// A lineup that passes the rules goes to its server by itself: /lineup and approved late changes join a queue, and the five-minute
// timer sends what is waiting (serverTick), so changes made together go in together. Nobody has to press anything. /server lets an
// administrator check a round and send it by hand.
//
// Cars are fixed for the season, so only the driver's name and Steam ID change (src/lib/server-list.ts). Each send keeps a backup,
// reads the list back and compares it. No AI is involved.
import { isAdmin, loadStarts, newId, opts, races, reply, rules, teamName, today, type Deps, type Interaction } from './bot';
import { steamIdOf } from './lineups';
import { loadManagers } from './managers';
import { apply, nextRound, plan, seatsOf, split, undo, verify, type Change, type Problem, type TeamLineup } from '../../src/lib/server-list';
import { banApplies, checkLineup } from '../../src/lib/lineup-rules';
import { inForce, raceOnOrAfter, roleOn, samePerson, type League, type Race } from '../../src/lib/contract-rules';
import sync from '../../src/data/server-sync.json';

const EPHEMERAL = 64, RED = 0xe2001a, GREEN = 0x1a9b4b, GREY = 0x6b7280, HOUR = 3600, DAY = 24 * HOUR;
export const SERVER_COMMANDS = ['server'];
export const SERVER_BUTTONS = ['srvgo', 'srvno', 'srvun', 'srvbk', 'srvrs', 'srvry'];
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
async function work(d: Deps, race: Race, league: League, held: Record<string, string> = {}) {
  const [text, { doc: cdoc }, { doc }, roster, entries, cars, last] = await Promise.all([
    d.server!.read(league), d.github.read(), d.lineups!.read(), d.roster?.() ?? null, d.entries?.() ?? null,
    d.garage?.read().then((g) => g.doc.cars, () => []) ?? [], d.kv.get(`srvh:${league}`),
  ]);
  const { aliases, contracts, season } = cdoc;
  const teams = rules.teams.filter((t) => t.league === league).map((t) => t.name), entered = doc.rounds[race.round]?.[league]?.teams ?? {};
  const lineups: TeamLineup[] = [], none: string[] = [];
  // A lineup entered before the last round was run: count League 1 rounds again (3.9.3), because that round may have used one up.
  const last5 = races.filter((r) => r.date < race.date).at(-1)?.date ?? '';
  const starts = league === 'L1' && Object.values(entered).some((e) => e.at.slice(0, 10) <= last5) ? await loadStarts(d, 5000) : undefined;
  for (const team of teams) {
    const e = entered[team];
    if (!e) { none.push(teamName(team)); continue; }
    if (held[team] === e.at) continue; // an administrator undid this one: leave it until the team sends another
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
    seats, league, teams, lineups, names: sync.teams, aliases, label: teamName, barred, last: JSON.parse(last ?? '{}'),
    owner: (skin) => cars.find((c) => c.league === league && c.folder === skin)?.driver,
  });
  return { ...out, text, none, seats, entered: lineups.length };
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
const plain = (title: string, description: string, color = GREY, components: unknown[] = []) => ({ content: '', embeds: [{ title, color, description: description.slice(0, 3900) }], components, allowed_mentions: { parse: [] as string[] } });

/** Routine posts go in #logs. Only what needs somebody to step in goes in #admins. */
const LOGS = 'logs';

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
  d.defer(offerList(d, race, league, `/server by ${i.member!.user.username}`).catch((e) => { console.error(e); return `Nothing was changed: ${message(e)}`; })
    .then((content) => d.editOriginal(i.token, { content: content.slice(0, 1990), allowed_mentions: { parse: [] } })));
  return { type: 5, data: { flags: EPHEMERAL } };
}

/** The card for a send that didn't check out. Automatic updates stop for that league until an administrator has looked. */
async function badCard(d: Deps, o: Offer, id: string, bad: string[], by: string) {
  await d.kv.put(`srvs:${id}`, JSON.stringify({ ...o, by, at: d.now().toISOString() } satisfies Sent), { expirationTtl: HOUR });
  await d.kv.put(`srvp:${o.league}`, d.now().toISOString());
  return plain(`⚠️ Round ${o.round} drivers for the ${where(d, o.league)}: check the server`, `The list was sent, but afterwards ${bad.join(', and ')}.\n\nLook at the championship on the server. **Restore backup** puts the whole championship back as it was just before this, results included. It works for an hour.\n\nAutomatic updates for ${leagueName(o.league)} are paused until an administrator sends a list with \`/server\`.`, RED, row(button(`srvbk:${id}`, 'Restore backup', 4)));
}

/** After an undo: don't send those teams' current lineups again. A new /lineup from the team, or /server, does. */
async function hold(d: Deps, o: Offer) {
  const { doc } = await d.lineups!.read(), teams = doc.rounds[o.round]?.[o.league]?.teams ?? {};
  const held = JSON.parse((await d.kv.get(`srvu:${o.league}`)) ?? '{}');
  for (const c of o.changes) if (c.of && teams[c.of]) held[c.of] = teams[c.of].at;
  await d.kv.put(`srvu:${o.league}`, JSON.stringify(held), { expirationTtl: 30 * DAY });
}

/** Back up, send, read back, compare. Returns what's wrong with the result, if anything. */
async function send(d: Deps, league: League, id: string, text: string, changes: Change[]): Promise<string[]> {
  if ((await d.server!.state(league)).racing) throw new Error('A qualifying or race session is running on that server. Nothing was sent. Try again when it has finished.');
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
  if (action === 'srvrs' || action === 'srvry') return restartButton(i, d, id as League, action === 'srvry');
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
    if (bad.length) return put(await badCard(d, { ...o, changes }, n, bad, by));
    await d.kv.delete(`srvp:${o.league}`); // checked by hand and fine: automatic updates can carry on
    await d.kv.put(`srvs:${n}`, JSON.stringify({ ...o, changes, by, at: d.now().toISOString() } satisfies Sent), { expirationTtl: 7 * DAY });
    const practice = await queueRestart(d, o.league);
    const tools = [...(practice.queued ? [button(`srvrs:${o.league}`, 'Restart practice now', 2)] : []), ...(action === 'srvgo' ? [button(`srvun:${n}`, 'Undo', 2)] : [])];
    return put(plain(`✅ ${title}: ${done}`, `${lines(changes)}\n\nRead back and checked. Results and settings are unchanged.\n\n${practice.text}`, GREEN, tools.length ? row(...tools) : []));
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
        await hold(d, o);
        return await result(`${id}u`, await send(d, o.league, `${id}u`, await d.server!.read(o.league), back), back, `undone by ${by}`);
      }
      const backup = await d.kv.get(`srvb:${id}`);
      if (!backup) throw new Error('That backup is no longer there.');
      if ((await d.server!.state(o.league)).racing) throw new Error('A qualifying or race session is running on that server. Try again when it has finished.');
      const text = apply(backup, []);
      await d.server!.write(o.league, text);
      const bad = verify(text, await d.server!.read(o.league));
      if (!bad.length) await hold(d, o);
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

// ---------- Practice ----------
// A running practice keeps the driver list it started with. The new one needs a restart, which disconnects everyone, so the bot
// waits until the server is empty. However many changes are sent meanwhile, that is one restart.
type Waiting = { since: string; empty: number; failed: number; /** Managers to tell when practice has restarted: Discord id, and their drivers. */ tell?: Record<string, string> };
const EMPTY_CHECKS = 2; // five minutes apart (the race-week timer)
const count = (n: number) => `${n} driver${n === 1 ? '' : 's'}`;
const waitKey = (l: League) => `srvr:${l}`;
const saveWait = (d: Deps, l: League, w: Waiting) => d.kv.put(waitKey(l), JSON.stringify(w), { expirationTtl: 3 * DAY });

/** After a new list has been sent: line up one restart, and say what will happen. */
async function queueRestart(d: Deps, league: League, tell: Record<string, string> = {}): Promise<{ queued: boolean; text: string }> {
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
async function practiceTick(d: Deps, leagues: League[]): Promise<string[]> {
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
      if (w.empty + 1 < EMPTY_CHECKS) { await saveWait(d, l, { ...w, empty: w.empty + 1 }); continue; }
      const why = await restartPractice(d, l, false);
      if (why && /joined just now/.test(why)) { await saveWait(d, l, { ...w, empty: 0 }); continue; }
      await d.kv.delete(waitKey(l));
      await d.discord!.post(why ? 'admins' : LOGS, { content: why ? `**${leagueName(l)} practice wasn't restarted.** ${why}` : `**${leagueName(l)} practice restarted** with the new drivers. Nobody was on.`, allowed_mentions: { parse: [] } });
      log.push(`${l} practice: ${why ?? 'restarted'}`);
    } catch (e) {
      log.push(`${l} practice: ${message(e)}`);
      if (w.failed + 1 < 3) { await saveWait(d, l, { ...w, failed: w.failed + 1 }); continue; }
      await d.kv.delete(waitKey(l));
      await d.discord!.post('admins', { content: `**I couldn't restart ${leagueName(l)} practice**, so new drivers can't join it yet. ${message(e)} Please restart it on the server with **Start Practice Event**.`, allowed_mentions: { parse: [] } });
    }
  }
  return log;
}

/** "Restart practice now": straight away if the server is empty, otherwise it asks first, because everyone on it is disconnected. */
function restartButton(i: Interaction, d: Deps, league: League, sure: boolean) {
  const put = (content: string, components: unknown[] = []) => d.editOriginal(i.token, { content, components, allowed_mentions: { parse: [] } });
  d.defer((async () => {
    try {
      const s = await d.server!.state(league);
      if (s.drivers && s.practice && !sure) return put(`**${count(s.drivers)} on the ${leagueName(league)} server.** Restarting disconnects them, and they can rejoin straight away.`, row(button(`srvry:${league}`, 'Restart anyway', 4)));
      const why = await restartPractice(d, league, sure);
      return put(why ?? `${leagueName(league)} practice has restarted with the new drivers.`);
    } catch (e) { console.error('practice restart failed', e); return put(message(e)); }
  })());
  return sure ? { type: 6 } : { type: 5, data: { flags: EPHEMERAL } };
}

// ---------- Automatic updates ----------
const LATER = 'later';
type Job = { league: League; round: number; team?: string; drivers?: string; by?: string; token?: string; at: string; tries?: number };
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
export async function queueCheck(d: Deps, race: Race, league: League): Promise<void> {
  if (!d.server?.target(league) || race.round !== nextRace(d)?.round) return;
  await d.kv.put(`srvq:${newId()}`, JSON.stringify({ league, round: race.round, at: d.now().toISOString() } satisfies Job), { expirationTtl: 3 * DAY });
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
  const waiting: { key: string; job: Job }[] = [];
  for (const key of await d.kv.list('srvq:')) { const s = await d.kv.get(key); if (s) waiting.push({ key, job: JSON.parse(s) }); }
  for (const l of leagues) {
    const mine = waiting.filter((w) => w.job.league === l), clear = () => Promise.all(mine.map((w) => d.kv.delete(w.key)));
    if (!mine.length) continue;
    if (!d.server.target(l)) { await clear(); continue; }
    try {
      if (await d.kv.get(`srvp:${l}`)) { log.push(`${l} server: paused`); await clear(); await Promise.all(mine.filter((w) => w.job.team).map((w) => tellManager(d, w.job, `Your Round ${w.job.round} lineup is saved, but server updates are paused while an administrator checks something.`))); continue; }
      if ((await d.server.state(l)).racing) { log.push(`${l} server: a race is running, waiting`); continue; }
      log.push(`${l} server: ${await autoSend(d, race, l, mine.map((w) => w.job).filter((j) => j.round === race.round))}`);
      await clear();
    } catch (e) {
      console.error('automatic update failed', e);
      const tries = Math.max(...mine.map((w) => w.job.tries ?? 0)) + 1;
      log.push(`${l} server: ${message(e)} (try ${tries})`);
      if (tries < 3) { await Promise.all(mine.map((w) => d.kv.put(w.key, JSON.stringify({ ...w.job, tries }), { expirationTtl: 3 * DAY }))); continue; }
      await clear();
      await d.discord.post('admins', { content: `**I couldn't update the ${where(d, l)}** after three tries. ${message(e)} When it's sorted, run \`/server\` to send the lineups.`, allowed_mentions: { parse: [] } });
      await Promise.all(mine.filter((w) => w.job.team).map((w) => tellManager(d, w.job, `Your Round ${w.job.round} lineup is saved, but I couldn't reach the race server. The administrators know.`)));
    }
  }
  return [...log, ...(await practiceTick(d, leagues))];
}

async function autoSend(d: Deps, race: Race, league: League, jobs: Job[]): Promise<string> {
  const w = await work(d, race, league, JSON.parse((await d.kv.get(`srvu:${league}`)) ?? '{}'));
  // Tell the admins about each problem once, and the manager every time.
  const seen = JSON.parse((await d.kv.get(`srvf:${league}`)) ?? '[]') as string[], now = w.fix.map((f) => `${race.round}|${f.text}`);
  const fresh = w.fix.filter((f) => !seen.includes(`${race.round}|${f.text}`));
  if (JSON.stringify(seen) !== JSON.stringify(now)) await d.kv.put(`srvf:${league}`, JSON.stringify(now));
  // Only the newest lineup from each team counts.
  const teams = [...new Map(jobs.filter((j) => j.team).map((j) => [j.team!, j])).values()];
  const stopped = (j: Job) => w.fix.filter((f) => f.team === j.team).map((f) => f.text);
  const title = `Round ${race.round} drivers for the ${where(d, league)}`;
  let practice = '', out = 'already up to date';

  if (w.changes.length) {
    const id = newId(), o: Offer = { league, round: race.round, changes: w.changes, why: 'automatic' };
    const bad = await send(d, league, id, w.text, w.changes);
    if (bad.length) {
      await d.discord!.post('admins', await badCard(d, o, id, bad, 'the bot'));
      await Promise.all(teams.map((j) => tellManager(d, j, `Your Round ${race.round} lineup went to the race server, but something didn't look right, so an administrator is checking it.`)));
      return `sent, but ${bad.join(', ')}`;
    }
    await d.kv.put(`srvs:${id}`, JSON.stringify({ ...o, by: 'the bot', at: d.now().toISOString() } satisfies Sent), { expirationTtl: 7 * DAY });
    const tell: Record<string, string> = {};
    for (const j of teams) if (j.by && j.drivers && !stopped(j).length) tell[j.by] = tell[j.by] ? `${tell[j.by]}, ${j.drivers}` : j.drivers;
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
    await d.discord!.post(LOGS, {
      ...plain(`✅ ${title}: updated`, `${lines(w.changes)}${w.notes.length ? `\n${bullets(w.notes)}` : ''}\n\nRead back and checked. Results and settings are unchanged.\n\n${practice}${teams.length ? `\n\nSent in by ${teams.map((j) => `<@${j.by}> (${teamName(j.team!)})`).join(', ')}.` : ''}`, GREEN,
        row(...(queued ? [button(`srvrs:${league}`, 'Restart practice now', 2)] : []), button(`srvun:${id}`, 'Undo', 2))),
    });
    out = `${w.changes.length} changed`;
  }
  if (fresh.length) await d.discord!.post(LOGS, plain(`${title}: stopped`, `${bullets(fresh.map((f) => f.text))}\n\nThose teams' cars were left as they are.`, RED));
  for (const j of teams) {
    const why = stopped(j);
    await tellManager(d, j, why.length ? `Your Round ${race.round} lineup isn't on the race server yet:\n${bullets(why)}\nSend \`/lineup\` again once that's sorted.`
      : `✅ ${teamName(j.team!)}'s Round ${race.round} lineup is on the ${leagueName(league)} server${j.drivers ? `: ${j.drivers}` : ''}.${practice ? `\n${practice}` : ''}`);
  }
  return out;
}

/** One line per league for /setup: can the bot log in and see its championship? Changes nothing. */
export async function serverStatus(d: Deps): Promise<string> {
  return (await loadManagers(d) ? '' : 'Team managers: no list yet, so lineups are not sent to the servers. Load it with /manager.\n') + (await Promise.all((['L1', 'L2'] as League[]).map(async (l) => {
    if (!d.server?.target(l)) return `${leagueName(l)} server: not switched on (needs SERVER_USERNAME and SERVER_PASSWORD).`;
    try { return `${where(d, l)}: logged in, ${seatsOf(split(await d.server.read(l)).classes).length} cars${await d.server.state(l).then((s) => (s.racing ? ', a race is running' : `, ${s.practice ? 'practice is on' : 'no practice running'}, ${count(s.drivers)} on`))}.`; }
    catch (e) { return `${where(d, l)}: ${message(e)}`; }
  }))).join('\n');
}
