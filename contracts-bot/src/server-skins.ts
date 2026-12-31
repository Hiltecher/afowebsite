// Skins on the race servers: every car wears what the Garage says (src/lib/server-skins.ts has the rules).
//
// An administrator looks first: /server with "skins" posts the list in #logs, and nothing changes until somebody presses Send. From
// then on the bot keeps that league right by itself: it looks once a day, and within the hour when the Garage or the round changes.
// Undo leaves those cars alone from then on. Sends are backed up, read back and compared, like the drivers' (server.ts). No AI.
import { isAdmin, newId, races, reply, rules, teamName, today, type Deps, type Interaction } from './bot';
import { later, plainly, trouble } from './answer';
import { startOf } from './raceweek';
import { applySkins, misnamed, planSkins, toCome, undoSkins, type SkinChange, type SkinInput } from '../../src/lib/server-skins';
import { apply, verify } from '../../src/lib/server-list';
import type { League, Race } from '../../src/lib/contract-rules';
import sync from '../../src/data/server-sync.json';
import { badCard, button, bullets, GREEN, GREY, leagueName, LOGS, plain, queueRestart, RED, row, where } from './server';

const HOUR = 3600, DAY = 24 * HOUR, LOOK_AT = 50, QUIET = 3 * HOUR;
type Offer = { league: League; round: number; changes: SkinChange[] };
type Held = string[];
const on = (l: League) => `srvk:${l}`, heldKey = (l: League) => `srvkh:${l}`, seenKey = (l: League) => `srvkv:${l}`;
const mark = (c: SkinChange) => `${c.event}|${c.seat}|${c.to}`;

const span = (ns: number[]) => { const s = [...new Set(ns)].sort((a, b) => a - b), run = s.length > 2 && s.at(-1)! - s[0] === s.length - 1; return `Round${s.length > 1 ? 's' : ''} ${run ? `${s[0]} to ${s.at(-1)}` : s.length > 1 ? `${s.slice(0, -1).join(', ')} and ${s.at(-1)}` : s[0]}`; };
/** One line per car and change: the same change in several rounds is said once. */
export function skinLines(cs: SkinChange[]): string[] {
  const seen = new Map<string, SkinChange[]>();
  for (const c of cs) { const k = `${c.seat}|${c.to}`; seen.set(k, [...(seen.get(k) ?? []), c]); }
  return [...seen.values()].map((g) => {
    const from = [...new Set(g.map((c) => c.from).filter((f) => f !== g[0].to && f !== 'random_skin'))], rounds = g.map((c) => c.round).filter(Boolean);
    const at = [...(g.some((c) => !c.event) ? ['main list'] : []), ...(rounds.length ? [span(rounds)] : g.some((c) => c.event) ? ['every round to come'] : [])].join(', ');
    return `**${g[0].team}** ${from.length ? `${from.map((f) => `\`${f}\``).join(', ')} ➜ ` : ''}\`${g[0].to}\` (${at})`;
  });
}
const clip = (xs: string[], max: number) => { const out: string[] = []; let n = 0; for (const x of xs) { if ((n += x.length + 3) > max - 20) { out.push(`and ${xs.length - out.length} more`); break; } out.push(x); } return out; };
const field = (name: string, xs: string[]) => (xs.length ? [{ name, value: bullets(clip(xs, 1000)) }] : []);

const asked = (race: Race, league: League, text: string, doc: SkinInput['doc'], aliases: SkinInput['aliases']): SkinInput => ({ text, league, doc, rounds: races.filter((r) => r.round >= race.round).map((r) => r.round), teams: rules.teams.filter((t) => t.league === league).map((t) => t.name), names: sync.teams, aliases, label: teamName });
/** From three hours before qualifying the server is left alone. */
const quiet = async (d: Deps, race: Race, l: League) => d.now().getTime() >= (await startOf(d, race, l)).getTime() - QUIET * 1000;

/** The skins that can go along with a lineup that's being sent anyway. None until a league has been sent once. */
export async function dueSkins(d: Deps, race: Race, league: League, text: string, doc: SkinInput['doc'] | null, aliases: SkinInput['aliases']): Promise<SkinChange[]> {
  if (!doc || !(await d.kv.get(on(league))) || (await quiet(d, race, league))) return [];
  const keep = JSON.parse((await d.kv.get(heldKey(league))) ?? '[]') as Held;
  return planSkins(asked(race, league, text, doc, aliases)).changes.filter((c) => !keep.includes(mark(c)));
}
/** Remember what was sent, for its Undo button. */
export async function keepSkins(d: Deps, race: Race, league: League, changes: SkinChange[]): Promise<string> {
  const id = newId();
  await d.kv.put(`srvs-skin:${id}`, JSON.stringify({ league, round: race.round, changes } satisfies Offer), { expirationTtl: 7 * DAY });
  return id;
}
export const skinField = (cs: SkinChange[]) => `**Skins**\n${clip(skinLines(cs), 1500).join('\n')}`;

async function look(d: Deps, race: Race, league: League) {
  const [text, { doc }, { doc: cdoc }, held] = await Promise.all([d.server!.read(league), d.garage!.read(), d.github.read(), d.kv.get(heldKey(league))]);
  const input = asked(race, league, text, doc, cdoc.aliases), p = planSkins(input), keep = JSON.parse(held ?? '[]') as Held;
  return { ...p, input, text, all: p.changes, changes: p.changes.filter((c) => !keep.includes(mark(c))), aliases: cdoc.aliases };
}
type Look = Awaited<ReturnType<typeof look>>;

const card = (d: Deps, o: Offer, id: string, w: Look, first: boolean, changed = false) => ({
  content: changed ? 'Something changed since this was posted, so nothing was sent. Here is the new version. Please check it and press Send again.' : '',
  embeds: [{
    title: `Skins for the ${where(d, o.league)}`, color: RED, description: clip(skinLines(o.changes), 3800).join('\n'),
    fields: [...field('Notes', w.notes), ...field("Config files that don't name who has the car now", misnamed(w.wears, w.aliases).map((x) => `${teamName(x.team)} ${x.car.number}: ${x.car.driver ? `says ${x.car.driver}` : 'no name'}, ${x.driver} has it`))],
    footer: { text: `Drivers, numbers and results don't change.${first ? ` Once this is sent, the bot keeps ${leagueName(o.league)}'s skins right by itself.` : ''}` },
  }],
  components: row(button(`skgo:${id}`, 'Send to server', 3), button(`skno:${id}`, 'Cancel', 2)), allowed_mentions: { parse: [] as string[] },
});

/** /server with "skins": post what would change, with a button. By hand, everything counts again, also what was undone before. */
export async function offerSkins(d: Deps, race: Race, league: League): Promise<string> {
  if (!d.server?.target(league) || !d.discord || !d.garage) return `${leagueName(league)}'s server isn't switched on yet.`;
  const w = await look(d, race, league), first = !(await d.kv.get(on(league)));
  if (!w.all.length) {
    if (first) await d.kv.put(on(league), '1');
    return `Every car on the ${where(d, league)} already wears the right skin. The bot keeps it that way from here.${w.notes.length ? `\n\n${bullets(clip(w.notes, 1500))}` : ''}`;
  }
  const o: Offer = { league, round: race.round, changes: w.all }, id = newId();
  await d.kv.put(`srvs-skin:${id}`, JSON.stringify(o), { expirationTtl: 3 * DAY });
  await d.discord.post(LOGS, card(d, o, id, w, first));
  return `Skins to change for ${new Set(w.all.map((c) => c.seat)).size} cars on the ${where(d, league)}. Check and send them in #logs.`;
}

/** The same list, sent to the hidden BOT TEST copy, read back, and put back as it was. The real championship isn't touched, and nothing is switched on. */
export async function trySkins(d: Deps, race: Race, league: League): Promise<string> {
  const copy = d.serverCopy;
  if (!copy?.target(league)?.test || !d.garage) return `There is no test copy for ${leagueName(league)}.`;
  if ((await copy.state(league)).racing) return 'A qualifying or race session is running on that server. Try again when it has finished.';
  const w = await look({ ...d, server: copy }, race, league);
  if (!w.all.length) return `Every car on ${leagueName(league)}'s test copy already wears the right skin, so there is nothing to try.${w.notes.length ? `\n\n${bullets(clip(w.notes, 1500))}` : ''}`;
  const next = applySkins(w.text, w.all);
  await copy.write(league, next);
  const saved = await copy.read(league), bad = verify(next, saved), again = planSkins({ ...w.input, text: saved }).changes.length;
  const was = apply(w.text, []); // a clean copy of what was there
  await copy.write(league, was);
  const back = verify(was, await copy.read(league));
  const good = !bad.length && !again && !back.length;
  return `${good ? '✅ **It works on' : '⚠️ **It did not go right on'} ${leagueName(league)}'s test copy.** ${new Set(w.all.map((c) => c.seat)).size} cars got their skin. ${good ? 'The server saved exactly what was sent, nothing else changed, and the copy is back as it was.' : `${[...bad, ...(again ? [`${again} skins still differ`] : []), ...back.map((b) => `after putting it back, ${b}`)].join('; ')}.`} The real championship wasn't touched.\n\n${clip(skinLines(w.all), 1100).join('\n')}${w.notes.length ? `\n\n${bullets(clip(w.notes, 300))}` : ''}`;
}

/** Back up, send, read back, compare, and line up a practice restart if the round that's running is affected. */
async function send(d: Deps, league: League, id: string, text: string, changes: SkinChange[]): Promise<{ bad: string[]; practice: string }> {
  if ((await d.server!.state(league)).racing) throw new Error('A qualifying or race session is running on that server. Nothing was sent. Try again when it has finished.');
  const next = applySkins(text, changes), now = toCome(text)[0];
  await d.kv.put(`srvb:${id}`, text, { expirationTtl: 30 * DAY });
  await d.server!.write(league, next);
  const saved = await d.server!.read(league).catch((e) => { throw new Error(`The skins were sent, but I couldn't read them back to check (${plainly(e)}). Please look at the server.`); });
  const bad = verify(next, saved);
  const running = !!now && changes.some((c) => c.event === now.id || (!c.event && !now.list.includes(c.seat)));
  return { bad, practice: bad.length ? '' : running ? (await queueRestart(d, league)).text : "**Practice:** the round that's running now isn't affected." };
}
const sent = (title: string, changes: SkinChange[], practice: string, undoId?: string) => plain(title, `${clip(skinLines(changes), 3300).join('\n')}\n\nRead back and checked. Drivers and results are unchanged.\n\n${practice}`, GREEN, undoId ? row(button(`skun:${undoId}`, 'Undo', 2)) : []);
const wrong = (d: Deps, league: League, round: number, id: string, bad: string[], by: string) => badCard(d, { league, round, changes: [], why: 'skins' }, id, bad, by);

export async function skinButton(i: Interaction, d: Deps, action: string, id: string) {
  if (!isAdmin(i.member, d)) return reply('Only administrators can change the race servers.');
  const key = `srvs-skin:${id}`, raw = await d.kv.get(key), by = i.member!.user.username;
  if (!raw || !d.server) return { type: 7, data: { components: [] } };
  const o = JSON.parse(raw) as Offer, race = races.find((r) => r.round === o.round)!, title = `Skins for the ${where(d, o.league)}`;
  await d.kv.delete(key); // a second press finds nothing to do
  if (action === 'skno') return { type: 7, data: plain(`${title}: cancelled`, `Cancelled by ${by}. The server wasn't changed.`) };
  let there = false;
  return later(i, d, async () => {
    try {
      if (action === 'skun') {
        const back = undoSkins(o.changes), n = `${id}u`;
        const held = JSON.parse((await d.kv.get(heldKey(o.league))) ?? '[]') as Held;
        await d.kv.put(heldKey(o.league), JSON.stringify([...new Set([...held, ...o.changes.map(mark)])]));
        if (!back.length) return plain(`${title}: nothing to undo`, 'There was no skin on those cars before.');
        const r = await send(d, o.league, n, await d.server!.read(o.league), back); there = true;
        return r.bad.length ? await wrong(d, o.league, o.round, n, r.bad, by) : sent(`✅ ${title}: undone by ${by}`, back, `The bot leaves these cars alone now. \`/server\` with skins offers them again.\n\n${r.practice}`);
      }
      if (race.date < today(d)) return plain(`${title}: too late`, `Round ${o.round} has been run since. Run \`/server\` again.`);
      const w = await look(d, race, o.league);
      if (JSON.stringify(w.all) !== JSON.stringify(o.changes)) {
        if (!w.all.length) return plain(`${title}: nothing to send`, 'Every car already wears the right skin.');
        const now = { ...o, changes: w.all };
        await d.kv.put(key, JSON.stringify(now), { expirationTtl: 3 * DAY });
        return card(d, now, id, w, !(await d.kv.get(on(o.league))), true) as unknown as ReturnType<typeof plain>;
      }
      const r = await send(d, o.league, id, w.text, o.changes); there = true;
      if (r.bad.length) return await wrong(d, o.league, o.round, id, r.bad, by);
      await d.kv.put(on(o.league), '1'); await d.kv.delete(heldKey(o.league));
      await d.kv.put(key, raw, { expirationTtl: 7 * DAY });
      return sent(`✅ ${title}: sent by ${by}`, o.changes, r.practice, id);
    } catch (e) {
      console.error('skins failed', e);
      const why = plainly(e);
      await trouble(d, i, why);
      if (there) return plain(`⚠️ ${title}: sent, but not finished`, `The server has the new skins, but the bot couldn't tidy up after it: ${why}`, RED);
      await d.kv.put(key, raw, { expirationTtl: DAY });
      return plain(`⚠️ ${title}`, why, RED, row(button(`${action}:${id}`, action === 'skun' ? 'Try undo again' : 'Try again', 1), ...(action === 'skgo' ? [button(`skno:${id}`, 'Cancel', 2)] : [])));
    }
  }, { update: true, check: 'the championship on the server' });
}

/** On the five-minute timer, ten minutes after the hourly look at the drivers. Off until an administrator has sent a league's skins once. */
export async function skinsTick(d: Deps, race: Race, l: League): Promise<string> {
  const late = d.now().getUTCMinutes() - LOOK_AT;
  if (late < 0 || late >= 5 || !d.server?.target(l) || !d.garage || !d.discord || !(await d.kv.get(on(l)))) return '';
  return update(d, race, l);
}

/** A restart is waiting and the server has just emptied: put new skins on first, so that restart is the only one. */
export async function skinsBeforeRestart(d: Deps, race: Race, l: League): Promise<string> {
  return d.garage && (await d.kv.get(on(l))) ? update(d, race, l) : '';
}

async function update(d: Deps, race: Race, l: League): Promise<string> {
  if ((await quiet(d, race, l)) || (await d.kv.get(`srvp:${l}`))) return '';
  const { doc } = await d.garage!.read(), seen = JSON.stringify([today(d), race.round, doc.rounds, doc.cars.filter((c) => c.league === l).map((c) => [c.id, c.folder, c.ready])]);
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seen)))].slice(0, 8).join('.');
  if ((await d.kv.get(seenKey(l))) === hash) return '';
  if ((await d.server!.state(l)).racing) return 'a race is running, left alone';
  const w = await look(d, race, l), title = `Skins for the ${where(d, l)}`;
  if (w.changes.length) {
    const id = newId(), r = await send(d, l, id, w.text, w.changes);
    if (r.bad.length) { await d.discord!.post('admins', await wrong(d, l, race.round, id, r.bad, 'the bot')); return `sent, but ${r.bad.join(', ')}`; }
    const undoId = await keepSkins(d, race, l, w.changes);
    await d.discord!.post(LOGS, sent(`✅ ${title}: updated from the Garage`, w.changes, `${w.notes.length ? `${bullets(clip(w.notes, 400))}\n\n` : ''}${r.practice}`, undoId));
  }
  await d.kv.put(seenKey(l), hash, { expirationTtl: 2 * DAY });
  return w.changes.length ? `${w.changes.length} changed` : 'all right';
}
