// Lineups: /lineup, /lineups, /lineups-open, /entrylist and /ban.
// Each league has one post per round in the registration channel. The bot edits it in place, so the latest lineup is
// always the only one on show. Before the lock a valid lineup counts at once; after it, a board member must approve.
import { isBoard, leagueOf, nameOf, newId, opts, races, reply, rules, teamName, today, loadStarts, type Deps, type Interaction } from './bot';
import { commitTo, later, plainly, Say, trouble } from './answer';
import { cleanName, raceOnOrAfter, roleOn, samePerson, type Contract, type League, type Race } from '../../src/lib/contract-rules';
import { lockOf, startOf } from './raceweek';
import { isSteam64, type SheetDriver } from '../../src/lib/driver-rules';
import type { RosterEntry } from '../../src/lib/roster';
import { managesAny, notTheirs } from './managers';
import { queueCheck, queueLineup, steamHelp } from './server';
import { carsFor } from '../../src/lib/garage';
import { available, BAN_LABEL, banApplies, checkLineup, pick, type BanKind, type Entry, type LineupDriver, type LineupsDoc } from '../../src/lib/lineup-rules';

const LEAGUES: League[] = ['L1', 'L2'];
const leagueName = (l: League) => (l === 'L1' ? 'League 1' : 'League 2');
const colour = (l: League) => (l === 'L1' ? 0xe2001a : 0x00ffb7);
const stamp = (t: Date, f = 'F') => `<t:${Math.floor(t.getTime() / 1000)}:${f}>`;
const bullets = (xs: string[], mark = '•') => xs.map((x) => `${mark} ${x}`).join('\n');
const list = (ds: LineupDriver[]) => (ds.length ? ds.map((d) => d.name).join(' and ') : 'not racing');

export type LatePending = { id: string; round: number; league: League; team: string; entry: Entry; proposer: string };
export const LINEUP_COMMANDS = ['lineup', 'lineups', 'lineups-open', 'entrylist', 'ban'];

function roundOf(o: Record<string, any>, d: Deps): Race | string {
  const date = today(d);
  const race = o.round ? races.find((r) => r.round === Number(o.round)) : raceOnOrAfter(date, races);
  if (!race) return o.round ? `There is no Round ${o.round} on the calendar.` : 'There are no rounds left this season.';
  if (race.date < date) return `Round ${race.round} has already been run.`;
  return race;
}

/** Read lineups.json, change it, write it back. [CF-Pages-Skip]: a lineup change doesn't need a website rebuild. */
const commit = async (d: Deps, msg: string, change: (doc: LineupsDoc) => void): Promise<LineupsDoc> => (await commitTo(d.lineups!, (doc) => { change(doc); return `[CF-Pages-Skip] ${msg}`; }, '`/lineups`')).doc;

function slot(doc: LineupsDoc, round: number, league: League) {
  const r = (doc.rounds[round] ??= {});
  return (r[league] ??= { teams: {} });
}

export function boardBody(doc: LineupsDoc, race: Race, league: League, lock: Date) {
  const teams = rules.teams.filter((t) => t.league === league);
  const entries = doc.rounds[race.round]?.[league]?.teams ?? {};
  const inn = teams.filter((t) => entries[t.name]), out = teams.filter((t) => !entries[t.name]);
  const bans = doc.bans.filter((b) => banApplies(b, league, race.round));
  return {
    content: [
      `Team managers: use \`/lineup\` to enter your drivers. Use it again to change them; the newest one replaces the old one here.`,
      `Lineups lock ${stamp(lock)} (${stamp(lock, 'R')}). After that, changes need the Race Director's approval.`,
    ].join('\n'),
    embeds: [{
      title: `${leagueName(league)} lineups: Round ${race.round}, ${race.track}`, color: colour(league),
      description: [
        ...inn.map((t) => `✅ **${teamName(t.name)}**: ${list(entries[t.name].drivers)}${entries[t.name].late ? ' (late change)' : ''}`),
        ...out.map((t) => `⬜ **${teamName(t.name)}**: no lineup yet`),
      ].join('\n'),
      ...(bans.length ? { fields: [{ name: 'Penalties this round', value: bullets(bans.map((b) => `${b.name}: ${BAN_LABEL[b.kind]}`)).slice(0, 1024) }] } : {}),
      footer: { text: `${inn.length} of ${teams.length} teams in` },
    }],
    allowed_mentions: { parse: [] as string[] },
  };
}

/** Create or update the league's post. Lineups are already saved by now, so a Discord problem is reported, not thrown. */
async function refresh(d: Deps, doc: LineupsDoc, race: Race, league: League, ping = false): Promise<{ link?: string; channel?: string; problem?: string }> {
  if (!d.discord) return { problem: 'Discord is not set up on this Worker.' };
  try {
    const lock = await lockOf(d, race);
    const body = boardBody(doc, race, league, lock);
    let board = doc.rounds[race.round]?.[league]?.board;
    if (board) {
      await d.discord.edit(board.channel, board.message, body);
    } else {
      const roles = ping ? d.config.managerRoleIds : [];
      const made = await d.discord.open(d.config.registrationChannel ?? 'registration', `${leagueName(league)}: Season ${doc.season} | Round ${race.round} @ ${race.track}`,
        { ...body, content: `${roles.map((r) => `<@&${r}>`).join(' ')}${roles.length ? '\n' : ''}${body.content}`, allowed_mentions: { parse: [], roles } });
      board = made;
      let current: LineupsDoc | undefined, lost = false;
      current = await commit(d, `Lineups: R${race.round} ${league} post opened`, (x) => {
        const s = slot(x, race.round, league);
        lost = !!s.board; // someone else opened one in the same second
        if (lost) board = s.board; else s.board = made;
      });
      if (lost) { await d.discord.remove(made.channel); }
      // A lineup may have landed while the post was being created: show the newest state.
      await d.discord.edit(board!.channel, board!.message, boardBody(current, race, league, lock));
    }
    return { link: `<#${board!.channel}>`, channel: board!.channel };
  } catch (e) {
    console.error('lineup post failed', e);
    await d.note?.(`the ${leagueName(league)} lineup post couldn't be updated. ${plainly(e)}`);
    return { problem: `I couldn't update the lineup post: ${plainly(e)}` };
  }
}

export async function lineupAutocomplete(i: Interaction, d: Deps) {
  const o = opts(i);
  const race = roundOf(o, d);
  const focused = i.data?.options?.find((x) => x.focused);
  const q = String(focused?.value ?? '').toLowerCase();
  if (typeof race === 'string' || !o.team) return { type: 8, data: { choices: [] } };
  const { doc } = await d.github.read();
  const seen: Contract[] = [];
  for (const c of available(doc.contracts, String(o.team), race, races, doc.season)) if (!seen.some((s) => samePerson(s, c, doc.aliases))) seen.push(c);
  return { type: 8, data: { choices: seen.filter((c) => c.driver.toLowerCase().includes(q)).slice(0, 25).map((c) => ({ name: c.driver.slice(0, 100), value: c.id })) } };
}

export async function lineupCommand(i: Interaction, d: Deps) {
  const name = i.data!.name!, o = opts(i);
  if (!d.lineups) return reply('Lineups are not set up on this Worker.');
  if (name === 'lineup') {
    if (!(await managesAny(i, d))) return reply('Only team managers and administrators can submit a lineup.');
    const team = String(opts(i).team ?? ''), no = leagueOf(team) ? await notTheirs(i, d, team) : null;
    if (no) return reply(no);
  }
  if (['lineups-open', 'entrylist', 'ban'].includes(name) && !isBoard(i.member, d)) return reply('Only the board can use this command.');
  const race = roundOf(o, d);
  if (typeof race === 'string') return reply(race);
  const run = name === 'lineup' ? submit : name === 'lineups' ? show : name === 'lineups-open' ? open : name === 'entrylist' ? entrylist : ban;
  return later(i, d, async () => { const r = await run(i, d, race, o); return { ...(typeof r === 'string' ? { content: r } : r), allowed_mentions: { parse: [] } }; }, { check: '`/lineups`', harmless: name === 'lineups' || name === 'entrylist' });
}

async function submit(i: Interaction, d: Deps, race: Race, o: Record<string, any>): Promise<string> {
  const team = String(o.team ?? ''), league = leagueOf(team);
  if (!league) return `"${team}" is not a registered team. Pick one from the list.`;
  const raw = [o.driver1, o.driver2].filter(Boolean).map(String);
  if (!raw.length && !o.not_racing) return 'Pick at least one driver, or set not_racing to True if your team is sitting this round out.';
  if (raw.length && o.not_racing) return 'Pick drivers or set not_racing, not both.';

  const [{ doc: cdoc }, { doc }, starts] = await Promise.all([d.github.read(), d.lineups!.read(), loadStarts(d, 5000)]);
  const squad = available(cdoc.contracts, team, race, races, cdoc.season);
  const drivers: LineupDriver[] = [];
  for (const v of raw) {
    const c = pick(squad, v, cdoc.aliases);
    if (Array.isArray(c)) {
      const names = [...new Set((c.length ? c : squad).map((x) => x.driver))].join(', ');
      return c.length ? `"${v}" matches more than one driver: ${names}. Pick one from the list.`
        : `Nobody called "${v}" has a contract with ${teamName(team)} for Round ${race.round}.${names ? ` You can enter: ${names}.` : ''} To add someone, use /sign first.`;
    }
    drivers.push({ name: c.driver, ...(c.discordId ? { discordId: c.discordId } : {}) });
  }
  const verify = (x: LineupsDoc) => checkLineup({ team, league, race, drivers, contracts: cdoc.contracts, doc: x, rules, races, season: cdoc.season, aliases: cdoc.aliases, starts: starts ?? null });
  const v = verify(doc);
  if (!v.ok) return `This lineup can't go in:\n${bullets(v.errors)}`;
  const notes = v.notes.length ? `\n${bullets(v.notes, 'ℹ️')}` : '';
  const user = i.member!.user;
  const entry: Entry = { drivers, by: user.username, at: d.now().toISOString() };

  // 3.1: reserves are confirmed at least an hour before qualifying. Administrators can still ask, and it goes to approval as usual.
  const quali = await startOf(d, race, league), before = doc.rounds[race.round]?.[league]?.teams[team]?.drivers ?? [];
  const late = drivers.filter((p) => !before.some((b) => samePerson({ driver: b.name, discordId: b.discordId }, { driver: p.name, discordId: p.discordId }, cdoc.aliases))
    && !squad.some((c) => samePerson(c, { driver: p.name, discordId: p.discordId }, cdoc.aliases) && roleOn(c, race.date) === 'main'));
  if (late.length && d.now().getTime() > quali.getTime() - 3_600_000 && !isBoard(i.member, d))
    return `It's too late to bring in ${list(late)}: reserves must be confirmed at least 1 hour before qualifying (3.1), which starts ${stamp(quali)}. If there's a good reason, ask an administrator.`;

  const lock = await lockOf(d, race);
  if (d.now() >= lock) {
    const at = await refresh(d, doc, race, league);
    if (!at.channel) return `Lineups are locked, and I couldn't post your request: ${at.problem}`;
    const without = await noSteam(d, drivers, league, cdoc.aliases);
    const p: LatePending = { id: newId(), round: race.round, league, team, entry, proposer: user.id };
    await d.kv.put(`lu:${p.id}`, JSON.stringify(p), { expirationTtl: 60 * 60 * 24 * 3 });
    await d.discord!.send(at.channel, {
      embeds: [lateCard(p, 'Late lineup change', "Waiting for the Race Director", doc.rounds[race.round]?.[league]?.teams[team], [...v.notes, ...without.map(noId)])],
      components: [{ type: 1, components: [{ type: 2, style: 3, label: 'Approve (board)', custom_id: `lapp:${p.id}` }, { type: 2, style: 4, label: 'Reject (board)', custom_id: `lrej:${p.id}` }] }],
      allowed_mentions: { parse: [] },
    });
    return `Lineups are locked, so your change needs the Race Director's approval. The request is in ${at.link}.${notes}${steamWarning(without, !!d.server?.target(league))}`;
  }

  let clash: string[] = [];
  const looking = noSteam(d, drivers, league, cdoc.aliases);
  const saved = await commit(d, `Lineups: R${race.round} ${teamName(team)}: ${list(drivers)}`, (x) => {
    clash = verify(x).errors; // another team may have entered the same driver a moment ago
    if (clash.length) throw new Say(`This lineup can't go in:\n${bullets(clash)}`);
    slot(x, race.round, league).teams[team] = entry;
  });
  const at = await refresh(d, saved, race, league);
  const server = await queueLineup(d, race, league, { team, drivers: drivers.map((x) => x.name), by: user.id, token: i.token })
    .catch((e) => { console.error('server queue failed', e); d.defer(trouble(d, i, `the lineup is saved, but it isn't lined up for the race server. Send it with \`/server\`. ${plainly(e)}`)); return "It's saved, but I couldn't line it up for the race server. Please tell an administrator."; });
  const steam = steamWarning(await looking, !!server);
  return `✅ **${teamName(team)}**, Round ${race.round} (${race.track}): **${list(drivers)}**.${notes}${server ? `\n${server}` : ''}${steam}\nYou can change it with /lineup until ${stamp(lock)}.${at.link ? ` All lineups: ${at.link}` : `\n⚠️ It's saved, but ${at.problem}`}`;
}

function lateCard(p: LatePending, title: string, footer: string, before?: Entry, notes: string[] = []) {
  return {
    title, color: colour(p.league), description: `**${teamName(p.team)}**, Round ${p.round}`,
    fields: [
      ...(before ? [{ name: 'Was', value: list(before.drivers), inline: true }] : []),
      { name: 'New lineup', value: list(p.entry.drivers), inline: true },
      { name: 'Asked by', value: `<@${p.proposer}>`, inline: true },
      ...(notes.length ? [{ name: 'Notes', value: bullets(notes).slice(0, 1024) }] : []),
    ],
    footer: { text: footer },
  };
}

export async function lineupButton(i: Interaction, d: Deps, action: string, id: string) {
  const s = await d.kv.get(`lu:${id}`);
  if (!s) return { type: 7, data: { content: 'This request has expired or was already settled.', components: [] } };
  if (!isBoard(i.member, d)) return reply('Only the board can approve or reject a late change.');
  const p = JSON.parse(s) as LatePending, who = i.member!.user.username;
  if (action === 'lrej') {
    await d.kv.delete(`lu:${id}`);
    return { type: 7, data: { embeds: [lateCard(p, 'Late change rejected', `Rejected by ${who}. The earlier lineup stands.`)], components: [] } };
  }
  return later(i, d, async () => {
    const race = races.find((r) => r.round === p.round)!;
    if (race.date < today(d)) throw new Say(`Round ${p.round} has already been run.`);
    const [{ doc: cdoc }, starts] = await Promise.all([d.github.read(), loadStarts(d, 5000)]);
    const saved = await commit(d, `Lineups: R${p.round} ${teamName(p.team)}: ${list(p.entry.drivers)} (late, approved by ${who})`, (x) => {
      const v = checkLineup({ team: p.team, league: p.league, race, drivers: p.entry.drivers, contracts: cdoc.contracts, doc: x, rules, races, season: cdoc.season, aliases: cdoc.aliases, starts: starts ?? null });
      if (!v.ok) throw new Say(v.errors.join(' '));
      slot(x, p.round, p.league).teams[p.team] = { ...p.entry, late: true, approvedBy: who };
    });
    // It counts from here. Anything that goes wrong now is a note on the card.
    const notes: string[] = [];
    await d.kv.delete(`lu:${id}`).catch((e) => trouble(d, i, `the change is approved, but the request is still open in the bot's store. ${plainly(e)}`));
    const [at, without] = await Promise.all([refresh(d, saved, race, p.league), noSteam(d, p.entry.drivers, p.league, cdoc.aliases)]);
    if (at.problem) notes.push(at.problem);
    await queueLineup(d, race, p.league, { team: p.team, drivers: p.entry.drivers.map((x) => x.name), by: p.proposer })
      .catch((e) => { console.error('server queue failed', e); notes.push("I couldn't line it up for the race server. Send it with `/server`."); return trouble(d, i, `the change is approved, but it isn't lined up for the race server. ${plainly(e)}`); });
    return { embeds: [lateCard(p, '✅ Late change approved', `Approved by ${who}`, undefined, [...notes, ...without.map(noId)])], components: [] };
  }, {
    update: true, check: '`/lineups`',
    failed: (why, half) => ({ embeds: [lateCard(p, half ? 'Not sure it was saved' : 'Late change blocked', half ? 'Check /lineups before approving again.' : 'Nothing was changed.', undefined, [why])] }),
  });
}

async function show(_i: Interaction, d: Deps, race: Race, o: Record<string, any>): Promise<string> {
  const [{ doc }, lock] = await Promise.all([d.lineups!.read(), lockOf(d, race)]);
  return LEAGUES.filter((l) => !o.league || o.league === l).map((l) => {
    const e = boardBody(doc, race, l, lock).embeds[0];
    return `**${e.title}** (${e.footer.text})\n${e.description}`;
  }).join('\n\n');
}

const open = (_i: Interaction, d: Deps, race: Race) => openBoards(d, race);

/** Open (or refresh) both leagues' lineup posts for a round. */
export async function openBoards(d: Deps, race: Race): Promise<string> {
  const out: string[] = [];
  for (const l of LEAGUES) {
    const { doc } = await d.lineups!.read();
    const had = !!doc.rounds[race.round]?.[l]?.board;
    const at = await refresh(d, doc, race, l, true);
    out.push(at.link ? `${leagueName(l)}: ${had ? 'already open, refreshed' : 'opened'} ${at.link}` : `${leagueName(l)}: couldn't open the post. ${at.problem}`);
  }
  return out.join('\n');
}

/** A driver's Steam ID: their own signup first, then the Driver Roster tab, then the entry list. */
export async function steamIdOf(d: Deps, p: LineupDriver, league: League, aliases: Record<string, string[]>, roster: RosterEntry[] | null, entries: SheetDriver[] | null) {
  const mine = (roster ?? []).filter((r) => samePerson({ driver: r.name }, { driver: p.name }, aliases));
  const entry = mine.find((x) => x.league === league && x.guid) ?? mine.find((x) => x.guid) ?? mine[0];
  const guid = [p.discordId ? await d.kv.get(`steam:${p.discordId}`) : null, entry?.guid, entries?.find((x) => x.guid && samePerson({ driver: x.name }, { driver: p.name }, aliases))?.guid].find((x) => x && isSteam64(x));
  return { guid: guid || null, entry };
}

/** Who in a lineup has no valid Steam ID. Reads the sheets only for somebody who hasn't signed up. Nobody, if it can't tell: a lineup never waits for this. */
async function noSteam(d: Deps, drivers: LineupDriver[], league: League, aliases: Record<string, string[]>): Promise<LineupDriver[]> {
  const left = async (ds: LineupDriver[], roster: RosterEntry[] | null, entries: SheetDriver[] | null) => {
    const ids = await Promise.all(ds.map((p) => steamIdOf(d, p, league, aliases, roster, entries)));
    return ds.filter((_p, k) => !ids[k].guid);
  };
  try {
    const some = await left(drivers, null, null);
    if (!some.length) return [];
    const [roster, entries] = await Promise.all([d.roster?.() ?? [], d.entries?.() ?? []]), out = await left(some, roster, entries);
    return roster && entries ? out : [];
  } catch (e) { console.error('could not check Steam IDs', e); return []; }
}
const noId = (p: LineupDriver) => `I have no valid Steam ID for ${p.name}.`;
/** For the manager. A driver who is already on the server can race without one on file, so this doesn't say he can't. */
const steamWarning = (ds: LineupDriver[], server: boolean) => (ds.length ? `\n⚠️ I have no valid Steam ID for **${list(ds)}**.${server ? " Unless they're already on the race server, they can't go on it until I do." : ''}\n${steamHelp(ds, server)}` : '');

/** Names, numbers and Steam IDs for the server's entry list, with anything still to fix. */
async function entrylist(_i: Interaction, d: Deps, race: Race, o: Record<string, any>): Promise<{ content: string; embeds?: unknown[] }> {
  const league = o.league as League;
  const [{ doc: cdoc }, { doc }, roster, entries, gdoc] = await Promise.all([d.github.read(), d.lineups!.read(), d.roster?.() ?? null, d.entries?.() ?? null, d.garage?.read().then((g) => g.doc, () => undefined)]);
  const fix: string[] = [], lines: string[] = [], skins: string[] = [];
  for (const t of rules.teams.filter((x) => x.league === league)) {
    const e = doc.rounds[race.round]?.[league]?.teams[t.name];
    if (!e) { fix.push(`${teamName(t.name)} haven't sent a lineup.`); continue; }
    // Contracts, bans and Sparks Law may have changed since the lineup went in.
    fix.push(...checkLineup({ team: t.name, league, race, drivers: e.drivers, contracts: cdoc.contracts, doc, rules, races, season: cdoc.season, aliases: cdoc.aliases }).errors);
    const numbers: (string | undefined)[] = [];
    for (const p of e.drivers) {
      const { guid, entry: r } = await steamIdOf(d, p, league, cdoc.aliases, roster, entries);
      const good = !!guid;
      if (roster && !good) fix.push(`${p.name} has no valid Steam ID. Ask them to fill in the form in #driver-signup.`);
      lines.push(`${good ? guid : 'MISSING'.padEnd(17)}  ${p.name} (${teamName(t.name)}${r?.number ? `, #${r.number}` : ''})`);
      numbers.push(r?.number);
    }
    // The car each driver takes, and its skin folder, so nobody loads in with the wrong one.
    carsFor(teamName(t.name), league, race.round, numbers, gdoc?.cars, gdoc?.rounds).forEach((c, k) => skins.push(`${(c?.number || '-').padStart(3)}  ${e.drivers[k].name}: ${c ? c.folder : 'no skin in the Garage'}`));
  }
  if (!roster) fix.unshift("The Driver Roster tab couldn't be read, so Steam IDs are missing.");
  const content = `**${leagueName(league)}, Round ${race.round} (${race.track}): ${lines.length} drivers**\n\`\`\`\n${lines.join('\n') || 'No lineups yet'}\n\`\`\`${fix.length ? `**To fix**\n${bullets(fix)}` : 'Nothing to fix.'}`;
  return { content, ...(skins.length ? { embeds: [{ title: 'Cars and skins', color: colour(league), description: `\`\`\`\n${skins.join('\n').slice(0, 3900)}\n\`\`\`` }] } : {}) };
}

async function ban(i: Interaction, d: Deps, race: Race, o: Record<string, any>): Promise<string> {
  const league = o.league as League, kind = o.kind as BanKind | 'remove';
  const { doc: cdoc } = await d.github.read();
  const id = String(o.driver);
  const name = cdoc.contracts.find((c) => c.discordId === id)?.driver ?? cleanName(nameOf(i, id));
  const who = { driver: name, discordId: id };
  let had = false;
  const saved = await commit(d, `Lineups: ${name}, R${race.round} ${league}: ${kind === 'remove' ? 'penalty removed' : BAN_LABEL[kind]}`, (x) => {
    const mine = (b: LineupsDoc['bans'][number]) => (b.kind === 'season' || kind === 'season' ? b.kind === 'season' && (kind === 'remove' || kind === 'season') : b.round === race.round && b.league === league) && samePerson({ driver: b.name, discordId: b.discordId }, who, cdoc.aliases);
    had = x.bans.some(mine);
    x.bans = x.bans.filter((b) => !mine(b));
    if (kind !== 'remove') x.bans.push({ name, discordId: id, league, round: race.round, kind, by: i.member!.user.username });
  });
  const notes: string[] = [];
  for (const l of LEAGUES) if ((l === league || kind === 'season') && saved.rounds[race.round]?.[l]?.board) { const { problem } = await refresh(d, saved, race, l); if (problem) notes.push(`⚠️ ${problem}`); }
  // A ban takes the driver off the race server too, and lifting it lets a waiting lineup in.
  for (const l of LEAGUES) if (l === league || kind === 'season' || kind === 'remove') await queueCheck(d, race, l).catch((e) => { console.error('server queue failed', e); notes.push(`⚠️ I couldn't tell the ${leagueName(l)} race server about it. Run \`/server\` to send the drivers. ${plainly(e)}`); return d.note?.(`the ${leagueName(l)} race server hasn't been told about the ban. ${plainly(e)}`); });
  const more = notes.map((n) => `\n${n}`).join('');
  if (kind === 'remove') return (had ? `Removed ${name}'s penalty for Round ${race.round}, and any season ban.` : `${name} had no penalty for Round ${race.round}.`) + more;
  const entered = LEAGUES.filter((l) => l === league || kind === 'season').flatMap((l) => Object.entries(saved.rounds[race.round]?.[l]?.teams ?? {})).find(([, e]) => e.drivers.some((x) => samePerson({ driver: x.name, discordId: x.discordId }, who, cdoc.aliases)));
  return `${name}: ${BAN_LABEL[kind]} ${kind === 'season' ? `in both leagues, from Round ${race.round}` : `for ${leagueName(league)} Round ${race.round}`}.${(kind === 'race' || kind === 'season') && entered ? ` ⚠️ He is in ${teamName(entered[0])}'s lineup, so they need to change it.` : ''}${more}`;
}
