// Joining AFO: the Verify button in #non-verified, and the driver signup form in #driver-signup.
// Public details go to src/data/drivers.json. Steam IDs stay in KV ("steam:<discord id>"), because the repo is public.
import { isAdmin, isBoard, opts, reply, type Deps, type Interaction } from './bot';
import { commitTo, Half, later, plainly, trouble } from './answer';
import { recheckDriver } from './server';
import { cleanName, norm, samePerson } from '../../src/lib/contract-rules';
import { flagOf, NAME_LENGTH, parseNation, parseSteam, properName, type DriversDoc, type DriverRecord } from '../../src/lib/driver-rules';

const RED = 0xe2001a, DAY = 86_400_000;
/** Discord accounts younger than this wait for an admin. */
export const NEW_ACCOUNT_DAYS = 7;
export const JOIN_COMMANDS = ['join-setup', 'driver'];
export const JOIN_BUTTONS = ['vf', 'vfa', 'vfr', 'su'];
const VERIFY_CHANNEL = 'non-verified', SIGNUP_CHANNEL = 'driver-signup';
const created = (id: string) => Number((BigInt(id) >> 22n) + 1420070400000n);
const button = (custom_id: string, label: string, style = 3) => ({ type: 2, style, label, custom_id });
const row = (...components: unknown[]) => [{ type: 1, components }];

/** Channel mention if it exists, plain text otherwise. */
const channel = async (d: Deps, name: string) => { const id = await d.discord!.channelId(name).catch(() => null); return id ? `<#${id}>` : `#${name}`; };
async function memberRole(d: Deps) {
  const want = (d.config.memberRoleName ?? 'Member').toLowerCase();
  const r = (await d.discord!.roles()).find((x) => x.name.trim().toLowerCase() === want);
  if (!r) throw new Error(`There is no role named "${d.config.memberRoleName ?? 'Member'}".`);
  return r.id;
}
// ---------- Commands ----------
export async function joinCommand(i: Interaction, d: Deps) {
  if (!d.discord || !d.drivers) return reply('Joining is not set up on this Worker.');
  const name = i.data!.name, o = opts(i);
  if (!isAdmin(i.member, d)) return reply('Only administrators can use this command.');
  if (name === 'driver') return later(i, d, () => edit(d, o), { check: 'their details on the website\'s drivers page' });
  return later(i, d, async () => {
    const verify = o.panel === 'verify', where = verify ? VERIFY_CHANNEL : SIGNUP_CHANNEL;
    await d.discord!.post(where, verify
      ? { embeds: [{ title: 'Welcome to Assetto Formula Open', color: RED, description: `Press **Verify** to see the rest of the server.\n\nWant to race? Once you're in, fill in the signup form in ${await channel(d, SIGNUP_CHANNEL)}.` }], components: row(button('vf', 'Verify')) }
      : { embeds: [{ title: 'Sign up to race', color: RED, description: "Press the button and fill in the form. You'll need your Steam profile link or friend code.\n\nOnce you're signed up, team managers can sign you. Your car number comes from your team. Press the button again any time to change your details." }], components: row(button('su', 'Sign up to race')) });
    return `Posted in ${await channel(d, where)}. Pin it there so it stays easy to find.`;
  }, { check: 'the channel' });
}

/** Admin: add or fix someone's details. Anything left out stays as it is. */
async function edit(d: Deps, o: Record<string, any>) {
  const id = String(o.driver), { doc } = await d.drivers!.read(), old = doc.drivers.find((x) => x.discordId === id);
  if (!old && !(o.name && o.steam && o.nationality)) return 'They have not signed up yet, so I need at least a name, Steam ID and nationality.';
  const r = await save(d, id, {
    name: o.name ?? old!.name,
    steam: o.steam ?? (await d.kv.get(`steam:${id}`)) ?? '', nation: o.nationality ?? old!.nation,
  }, true);
  if ('error' in r) return r.error;
  const call = r.renamed || !!o.name, why = call ? await rename(d, id, r.driver.name) : null;
  return `Saved: ${line(r.driver)}${!call ? '' : why ? `\nI couldn't change their name on the server: ${why}` : '\nTheir name on the server is changed too.'}`;
}

// ---------- Buttons ----------
export async function joinButton(i: Interaction, d: Deps, action: string, id: string) {
  if (!d.discord || !d.drivers) return reply('Joining is not set up on this Worker.');
  const me = i.member!.user.id;
  if (action === 'su') return form(d, me);
  if (action === 'vf') return later(i, d, () => verify(i, d), { check: 'whether you can see the rest of the server', again: 'Press Verify again in a minute. If it keeps happening, message an administrator.' });

  if (!isBoard(i.member, d)) return reply('Only admins can let people in.');
  const who = i.member!.user.username;
  if (action === 'vfr') {
    await d.kv.put(`vf:${id}`, 'no', { expirationTtl: 60 * 60 * 24 * 30 });
    return { type: 7, data: { content: `<@${id}> was not let in (${who}).`, embeds: [], components: [], allowed_mentions: { parse: [] } } };
  }
  return later(i, d, async () => {
    await d.discord!.addRole(id, await memberRole(d), `Verified by ${who}`);
    await d.kv.delete(`vf:${id}`).catch((e) => console.error('could not clear the wait', e)); // it runs out by itself
    return { content: `✅ <@${id}> was let in by ${who}.`, embeds: [], components: [], allowed_mentions: { parse: [] } };
  }, { update: true, check: 'their roles', failed: (why) => ({ content: `Couldn't let <@${id}> in: ${why}`, allowed_mentions: { parse: [] } }) });
}

async function verify(i: Interaction, d: Deps): Promise<string> {
  const { user, roles } = i.member!, role = await memberRole(d), signup = await channel(d, SIGNUP_CHANNEL);
  if (roles.includes(role)) return `You're already verified. To race, sign up in ${signup}.`;
  const age = d.now().getTime() - created(user.id);
  if (age < NEW_ACCOUNT_DAYS * DAY) {
    const waiting = 'Your Discord account is very new, so an admin will take a quick look before letting you in. You don\'t need to do anything else.';
    if (await d.kv.get(`vf:${user.id}`)) return waiting;
    await d.discord!.post('admins', {
      embeds: [{ title: 'New account wants to join', color: RED, description: `<@${user.id}> (${user.username})\nDiscord account made <t:${Math.floor(created(user.id) / 1000)}:R>.` }],
      components: row(button(`vfa:${user.id}`, 'Let them in'), button(`vfr:${user.id}`, "Don't", 4)), allowed_mentions: { parse: [] },
    });
    await d.kv.put(`vf:${user.id}`, 'waiting', { expirationTtl: 60 * 60 * 24 * 30 });
    return waiting;
  }
  await d.discord!.addRole(user.id, role, 'Pressed Verify');
  return `You're in, welcome to AFO! To race, sign up in ${signup}.`;
}

// ---------- Signup form ----------
type Answers = { name: string; steam: string; nation: string };
async function form(d: Deps, me: string) {
  // Bring back what they typed if the last try was refused, or their current details.
  // A form can't wait: if this takes too long or fails, it opens empty.
  const [draft, { doc }, steam] = await Promise.race([Promise.all([d.kv.get(`sud:${me}`), d.drivers!.read(), d.kv.get(`steam:${me}`)]), new Promise<[null, { doc: { drivers: DriverRecord[] } }, null]>((r) => setTimeout(() => r([null, { doc: { drivers: [] } }, null]), 1300))])
    .catch((e) => { console.error('could not fill in the form', e); return [null, { doc: { drivers: [] as DriverRecord[] } }, null] as const; });
  const old = doc.drivers.find((x) => x.discordId === me);
  const v: Partial<Answers> = draft ? JSON.parse(draft) : old ? { name: old.name, steam: steam ?? '', nation: flagOf(old.nation) } : {};
  const input = (custom_id: keyof Answers, label: string, placeholder: string, max_length: number) =>
    ({ type: 1, components: [{ type: 4, style: 1, custom_id, label, placeholder, required: true, max_length, ...(v[custom_id] ? { value: v[custom_id]!.slice(0, max_length) } : {}) }] });
  return { type: 9, data: { custom_id: 'su', title: old ? 'Change your details' : 'Sign up to race', components: [
    input('name', 'Driver name', 'First and last name, for results and this server', 32),
    input('steam', 'Steam profile link or friend code', 'Steam > your name > Profile, then copy the link', 150),
    input('nation', 'Nationality', 'e.g. Italy', 40),
  ] } };
}

export async function joinModal(i: Interaction, d: Deps) {
  if (i.data?.custom_id !== 'su' || !d.discord || !d.drivers) return reply('Unknown form.');
  const me = i.member!.user.id, a = {} as Answers;
  for (const r of ((i.data as any).components ?? []) as { components: { custom_id: keyof Answers; value: string }[] }[]) for (const c of r.components) a[c.custom_id] = String(c.value ?? '').trim();
  const keep = () => d.kv.put(`sud:${me}`, JSON.stringify(a), { expirationTtl: 60 * 60 });
  return later(i, d, async () => {
    const r = await save(d, me, a).catch(async (e) => { await keep().catch(() => {}); throw e; });
    if ('error' in r) {
      await keep();
      return { content: `Not saved yet. ${r.error}\nPress the button to fix it; your answers are kept.`, components: row(button('su', 'Try again', 1)), allowed_mentions: { parse: [] } };
    }
    await d.kv.delete(`sud:${me}`).catch(() => {}); // it runs out by itself
    let note = '';
    // New here, a new name, or still called something else: from now on he goes by his driver name.
    const { nick, user } = i.member!, called = nick || user.global_name || user.username;
    if (r.renamed || !samePerson({ driver: called }, { driver: r.driver.name })) {
      const why = await rename(d, me, r.driver.name);
      if (!why) note = `\nYour name on this server is now **${r.driver.name}**.`;
      else await trouble(d, i, `<@${me}> signed up as ${r.driver.name}, but still has their old name on the server. ${why}`).catch(() => {});
    }
    if (r.isNew) {
      // The button is on every card, so the form is always at the bottom of the channel.
      await d.discord!.post(SIGNUP_CHANNEL, { content: `✅ <@${me}> is ready to race: ${line(r.driver)}\nTeam managers can sign them with \`/sign\`.`, components: row(button('su', 'Sign up to race', 2)), allowed_mentions: { parse: [] } })
        .catch((e) => { note += "\n(I couldn't post it in the signup channel, but you're saved.)"; console.error('signup card failed', e); return trouble(d, i, `<@${me}> is signed up, but the card isn't in #${SIGNUP_CHANNEL}. ${plainly(e)}`); });
    }
    return `${r.isNew ? "You're signed up" : 'Your details are updated'}: ${line(r.driver)}\nSteam: ${r.steamName ? `**${r.steamName}** (${r.steam})` : r.steam}. If that isn't your account, press the button again and correct it.${note}`;
  }, { check: 'your name on the website\'s drivers page', again: 'Press the button again in a few minutes. Your answers are kept.' });
}
const line = (x: DriverRecord) => `**${x.name}** ${flagOf(x.nation)}`;

/** Calls them by their driver name on the server. Returns why not, if it can't: being signed up matters more. */
async function rename(d: Deps, id: string, name: string): Promise<string | null> {
  try { await d.discord!.nick(id, name.slice(0, NAME_LENGTH), 'Their driver name from the signup'); return null; } catch (e) { console.error('could not rename', e); return plainly(e); }
}
/** renamed: they are new, or the name isn't what it was. */
type Saved = { driver: DriverRecord; steam: string; steamName?: string; isNew: boolean; renamed: boolean };
async function save(d: Deps, id: string, a: Answers, byAdmin = false): Promise<Saved | { error: string }> {
  // Everyone gets a first and last name. An administrator can still keep somebody known by one name.
  const name = properName(cleanName(a.name)) ?? (byAdmin ? cleanName(a.name).replace(/[@#`*_~|<>\\]/g, '').trim() : '');
  if (norm(name).length < 3 || !/\p{L}/u.test(name)) return { error: `Please give a first and last name, like Alex Morgan: letters only, no numbers or gamer tags, and no longer than ${NAME_LENGTH} characters. It's your name in results and on this server.` };
  const nation = parseNation(a.nation) ?? (/^[a-z]{2}(-[a-z]{3})?$/.test(a.nation) ? a.nation : null);
  if (!nation) return { error: `I don't know the nationality "${a.nation.slice(0, 40)}". Use the country's name, like Italy.` };

  // Steam: check the ID is a real profile. If Steam can't be reached, a well-formed ID is accepted.
  const p = parseSteam(a.steam);
  if ('error' in p) return p;
  const found = await (d.steam?.(p) ?? Promise.resolve(null)).catch((e) => { console.error('steam lookup failed', e); return null; });
  if (found === 'none') return { error: "Steam doesn't have a profile with that ID. Check it, or paste your Steam profile link." };
  const steam = found?.id ?? ('id' in p ? p.id : null);
  if (!steam) return { error: "I couldn't look up that custom Steam link. Paste your friend code instead (Steam > Friends > Add a Friend)." };
  const owner = await d.kv.get(`steamof:${steam}`);
  if (owner && owner !== id) return { error: 'That Steam account is already signed up by someone else. If it is yours, ask an admin.' };

  let driver!: DriverRecord, isNew = false, renamed = true;
  await commitTo(d.drivers!, (doc) => {
    const k = doc.drivers.findIndex((x) => x.discordId === id);
    isNew = k < 0; renamed = isNew || doc.drivers[k].name !== name;
    driver = { discordId: id, name, nation, since: k < 0 ? d.now().toISOString().slice(0, 10) : doc.drivers[k].since };
    if (k >= 0 && JSON.stringify(doc.drivers[k]) === JSON.stringify(driver)) return null;
    if (isNew) doc.drivers.push(driver); else doc.drivers[k] = driver;
    return `Drivers: ${name} ${isNew ? 'signed up' : 'updated'}`;
  }, "the website's drivers page");
  let before: string | null = null;
  try {
    before = await d.kv.get(`steam:${id}`);
    if (before && before !== steam) await d.kv.delete(`steamof:${before}`);
    await d.kv.put(`steam:${id}`, steam);
    await d.kv.put(`steamof:${steam}`, id);
  } catch (e) { console.error(e); throw new Half(`The name and nationality are saved, but the Steam ID isn't: ${plainly(e)} Please send it again in a few minutes.`); }
  // He may be in a lineup that is waiting for this.
  if (before !== steam) await recheckDriver(d, id, name).catch((e) => console.error('could not queue the server check', e));
  return { driver, steam, steamName: found?.name, isNew, renamed };
}

/** Look a Steam account up on its public profile page: its ID and name, "none" if there is no such profile, null if unsure. */
export async function steamLookup(fetcher: typeof fetch, p: { id: string } | { vanity: string }): Promise<{ id: string; name: string } | 'none' | null> {
  const res = await fetcher(`https://steamcommunity.com/${'id' in p ? `profiles/${p.id}` : `id/${encodeURIComponent(p.vanity)}`}?xml=1`, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) return null;
  const x = await res.text(), id = x.match(/<steamID64>(\d{17})<\/steamID64>/)?.[1];
  if (id) return { id, name: (x.match(/<steamID>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/steamID>/)?.[1] ?? '').replace(/[@`*_~|<>\\]/g, '').slice(0, 40) };
  return /<error>/.test(x) && /could not be found/i.test(x) ? 'none' : null;
}
