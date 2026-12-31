// Liveries: /livery (managers), /track and /garage (administrators), and the uploads behind them.
//
// /livery gives a manager a private, signed link to afoleague.uk/garage/upload. That page packs the skin in the browser and
// sends it here in pieces, straight into the afo-liveries bucket as skins/<version>.zip. An administrator then approves it in
// #logs, which updates src/data/garage.json, and the website rebuilds itself. No AI and no paid service is involved.
import { isAdmin, leagueOf, opts, races, reply, teamName, today, type Deps, type Interaction } from './bot';
import { commitTo, Half, later as thinking, plainly, Say, trouble } from './answer';
import { listing, type Bucket } from './garage';
import { helmetStep, helmetZip, isWaiting, nightly, refit, stillHis, type HelmetKey } from './helmets';
import { managesAny, notTheirs } from './managers';
import { entries } from '../../src/lib/pack';
import { kit, teamCars, VIEWS, type Car, type GarageDoc } from '../../src/lib/garage';
import { norm, raceOnOrAfter } from '../../src/lib/contract-rules';
import { POSE_NAMES } from '../../src/lib/poses';
import { CARS, MAX_PICTURE, MAX_STORED, MAX_ZIP, problem, slug, versionOf } from '../../src/lib/skin';

const RED = 0xe2001a, GREEN = 0x1a9b4b, DAY = 86_400_000;
const LINK_HOURS = 24, DROP_HOURS = 12, KEEP_DAYS = 2, PART = 16 * 1024 * 1024;
/** Discord refuses the whole message if a button's link is longer than this. */
const MAX_LINK = 512;
export const LIVERY_COMMANDS = ['livery', 'track', 'garage'];
export const LIVERY_BUTTONS = ['lva', 'lvr'];
const CONTENT_CHANNEL = 'content', POST_KEY = 'garage:post', SHAPES_KEY = 'helmet:shapes', MAX_SHAPES = 8e6, MAX_CAR_PART = 4e6, SUITS_KEY = 'driver:suits', MAX_SUITS = 12e6;
const partKey = (car: string, build: string, n: number) => `car:${car}:${build}:${n}`;
const button = (custom_id: string, label: string, style: number) => ({ type: 2, style, label, custom_id });
const linkButton = (label: string, url: string) => [{ type: 1, components: [{ type: 2, style: 5, label, url }] }];

type LinkCar = Omit<Car, 'version' | 'size' | 'updated'>;
/** What an upload link is for. Signed into the link itself, so nobody can change it. */
export type Target = { id: string; by: string; exp: number; /** Sent by an administrator, who may go past the deadline. */ admin?: true } & (
  | { mode: 'livery'; car: LinkCar; replaces?: string; round?: number }
  | { mode: 'drop'; /** Their username, for the save's message. */ name: string }
  | HelmetKey);
type Pending = { target: Extract<Target, { mode: 'livery' }>; version: string; size: number; image: string; sent: string; helmet?: string[] | null; driver?: string; /** The car drawn from the skin, one picture per view. */ shots?: string[]; /** The driver in its race suit, one per pose. Null: it has no suit of its own. */ suit?: string[] | null;
  /** Too late for this round (3.8), so it goes in once the round has been run. ok: who has approved it already. */ after?: number; ok?: string; /** Which helmet of the driver's own its pictures were drawn with. */ own?: string };
type Ticket = { key: string; upload: string; size: number; version: string; exp: number };

// ---------- Signed links and tickets ----------
const b64 = (b: Uint8Array) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const hmac = (d: Deps) => crypto.subtle.importKey('raw', new TextEncoder().encode(`garage:${d.secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
export async function sign(d: Deps, x: Target | Ticket): Promise<string> {
  const body = new TextEncoder().encode(JSON.stringify(x));
  return `${b64(body)}.${b64(new Uint8Array(await crypto.subtle.sign('HMAC', await hmac(d), body)))}`;
}
async function open<T extends { exp: number }>(d: Deps, s: string | null): Promise<T | null> {
  try {
    const [body, sig] = String(s).split('.').map(unb64);
    if (!d.secret || !(await crypto.subtle.verify('HMAC', await hmac(d), sig, body))) return null;
    const x = JSON.parse(new TextDecoder().decode(body)) as T;
    return x.exp > d.now().getTime() ? x : null;
  } catch { return null; }
}
const randomId = () => b64(crypto.getRandomValues(new Uint8Array(9)));

const commit = async (d: Deps, change: (doc: GarageDoc) => string): Promise<GarageDoc> => (await commitTo(d.garage!, change, 'the Garage')).doc;

// ---------- Commands ----------
export async function liveryCommand(i: Interaction, d: Deps) {
  if (!d.garage || !d.bucket || !d.discord || !d.secret) return reply('The Garage is not set up on this Worker.');
  const name = i.data!.name, o = opts(i);
  if (name === 'livery') return (await managesAny(i, d)) ? thinking(i, d, () => livery(i, d, o), { harmless: true, again: 'Try `/livery` again in a minute, and if it happens twice, tell an admin.' }) : reply('Only team managers can send in a livery.');
  if (!isAdmin(i.member, d)) return reply('Only administrators can use this command.');
  return thinking(i, d, () => (name === 'track' ? track(d, o) : garage(i, d, o)), { check: 'the Garage', harmless: o.action === 'drop' });
}

export async function garageAutocomplete(i: Interaction, d: Deps) {
  const q = norm(String((i.data?.options ?? []).find((o) => o.focused)?.value ?? ''));
  const cars = d.garage ? (await d.garage.read()).doc.cars : [];
  return { type: 8, data: { choices: cars.map((c) => ({ name: title(c).slice(0, 100), value: c.id })).filter((c) => norm(c.name).includes(q)).slice(0, 25) } };
}
export const title = (c: Pick<Car, 'team' | 'number' | 'kind' | 'label'>) => `${c.team}${c.number ? ` #${c.number}` : ''}, ${c.label ?? (c.kind === 'reserve' ? 'reserve car' : 'season car')}`;

const folderOf = (id: string) => `AFO_${id.replace(/-/g, '_')}`;
/** The link has to be short, so what can be worked out again is left out of it, and filled in when it comes back. */
const slim = ({ folder, car, ...c }: LinkCar) => ({ ...c, ...(folder === folderOf(c.id) ? {} : { folder }), ...(car === CARS[c.league] ? {} : { car }) }) as LinkCar;
const whole = (c: LinkCar): LinkCar => ({ ...c, folder: c.folder ?? folderOf(c.id), car: c.car ?? CARS[c.league] });

/** Work out which car a livery is for, or say why it can't be. */
export function aim(doc: GarageDoc, team: string, league: 'L1' | 'L2', o: { number: string; type: string; round?: number; name?: string }, date: string, admin: boolean):
  { error: string } | { car: LinkCar; replaces?: string; round?: number } {
  const raw = String(o.number).replace(/^#/, '').trim();
  if (!/^\d{1,3}$/.test(raw)) return { error: `"${raw.slice(0, 20)}" isn't a car number.` };
  const mine = teamCars(team, doc.cars).filter((c) => c.league === league), same = (c: Car) => c.number !== '' && Number(c.number) === Number(raw);
  const number = mine.find(same)?.number ?? raw, base = { league, team, number, car: CARS[league] };
  const make = (kind: Car['kind'], label?: string) => {
    const id = slug(`${team} ${number} ${label ?? (kind === 'reserve' ? 'reserve' : '')}`), old = doc.cars.find((c) => c.id === id);
    // Updating a car keeps its folder name, so Content Manager replaces the old skin and the server's entry list stays right.
    return { ...base, id, kind, ...(label ? { label } : {}), folder: old?.folder ?? folderOf(id) };
  };
  const taken = doc.cars.find((c) => c.league === league && norm(c.team) !== norm(team) && c.kind === 'season' && same(c));
  if (taken && o.type !== 'special' && !mine.some(same)) return { error: `${taken.team} already run number ${number} in this league.` };

  if (o.type === 'special') {
    const race = races.find((r) => r.round === Number(o.round));
    if (!race) return { error: 'Pick the round this special livery is for.' };
    if (race.date < date) return { error: `Round ${race.round} has already been run.` };
    const label = String(o.name ?? '').replace(/[@#`*_~|<>\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40) || `${race.track} special`;
    return { car: make('special', label), round: race.round };
  }
  if (o.type === 'reserve') return { car: make('reserve') };
  const season = mine.filter((c) => c.kind === 'season'), hit = season.find(same), blank = season.find((c) => !c.number);
  if (hit) { // only what says which car it is: all of this goes in the link, which has to stay short
    const { id, league, team, number, kind, label, folder, car } = hit;
    return { car: { id, league, team, number, kind, ...(label ? { label } : {}), folder, car } };
  }
  if (blank) return { car: { ...make('season'), folder: blank.folder }, replaces: blank.id };
  if (season.length >= 2 && !admin) return { error: `${team}'s season cars are ${season.map((c) => `#${c.number}`).join(' and ')}. Pick one of those, or ask an admin if a number has changed.` };
  return { car: make('season') };
}

/** 3.8: liveries are due by 23:59 GMT on the Thursday before a Saturday round. The round it is now too late for, if any. */
export function lateFor(d: Deps): number | undefined {
  const race = raceOnOrAfter(today(d), races);
  return race && d.now().getTime() >= Date.parse(`${race.date}T00:00:00Z`) - DAY ? race.round : undefined;
}
const LATE = 'Liveries are due by 23:59 GMT on the Thursday before the round (3.8)';

async function livery(i: Interaction, d: Deps, o: Record<string, any>) {
  const key = String(o.team ?? ''), league = leagueOf(key);
  if (!league) return `"${key}" is not a registered team. Pick one from the list.`;
  const no = await notTheirs(i, d, key);
  if (no) return no;
  const { doc } = await d.garage!.read();
  const t = aim(doc, teamName(key), league, o as any, today(d), isAdmin(i.member, d));
  if ('error' in t) return t.error;
  const admin = isAdmin(i.member, d), late = admin ? undefined : lateFor(d);
  if (late && t.round === late) return `It's too late for a Round ${late} special. ${LATE}.`;
  const token = await sign(d, { mode: 'livery', id: randomId(), by: i.member!.user.id, exp: d.now().getTime() + LINK_HOURS * 3_600_000, ...(admin ? { admin: true as const } : {}), ...t, car: slim(t.car) });
  const url = `${d.config.siteUrl}/garage/upload/#${token}`, short = url.length <= MAX_LINK; // a special with a long name can go over
  return {
    content: `**${title(t.car)}**${t.round ? `, for Round ${t.round}` : ''}\nOpen the link and drop in the skin folder or a .zip. It's private to you and works for ${LINK_HOURS} hours. An admin checks it before drivers get it.${late && !t.round ? `\n\n${LATE}, so this one takes effect after Round ${late}.` : ''}${short ? '' : `\n\n<${url}>`}`,
    components: short ? linkButton('Upload the livery', url) : [], allowed_mentions: { parse: [] },
  };
}

/** The track mod drivers need for a round, shown at the top of the Garage. */
async function track(d: Deps, o: Record<string, any>) {
  const race = races.find((r) => r.round === Number(o.round));
  if (!race) return `There is no Round ${o.round} on the calendar.`;
  if (o.link === undefined) return 'Give the link to the track mod.';
  let url: URL;
  try { url = new URL(String(o.link)); } catch { return `"${String(o.link).slice(0, 100)}" isn't a link.`; }
  if (url.protocol !== 'https:') return 'That link needs to start with https://.';
  await commit(d, (doc) => {
    const r = (doc.rounds[race.round] ??= {});
    r.track = { name: String(o.name ?? race.track).slice(0, 60), url: url.href, ...(o.note ? { note: String(o.note).slice(0, 200) } : {}) };
    return `Garage: Round ${race.round} track link`;
  });
  return `Saved. It shows in the Garage for Round ${race.round} (${race.track}) in a couple of minutes.`;
}

async function garage(i: Interaction, d: Deps, o: Record<string, any>) {
  if (o.action === 'drop') {
    const token = await sign(d, { mode: 'drop', id: randomId(), by: i.member!.user.id, name: i.member!.user.username, exp: d.now().getTime() + DROP_HOURS * 3_600_000 });
    return { content: `Open the link on the PC with your skins and drop in your **skins** folders. It works for ${DROP_HOURS} hours. Don't share it: whatever is uploaded goes straight into the Garage.`, components: linkButton('Open the skins drop', `${d.config.siteUrl}/garage/upload/#${token}`) };
  }
  if (o.action === 'post') {
    const body = {
      content: `**Every AFO skin is in one place: ${d.config.siteUrl}/garage**\n\nPress **Install in Content Manager** and it does the rest, or download the zip and drag it onto Content Manager. Next time, you only get what's new.\n\nThis round's special liveries and track mod are at the top of the page.`,
      components: linkButton('Open the Garage', `${d.config.siteUrl}/garage`), allowed_mentions: { parse: [] },
    };
    const at = await d.discord!.open(CONTENT_CHANNEL, 'AFO skins and track mods: the Garage', body);
    await d.kv.put(POST_KEY, at.channel).catch((e) => { throw new Half(`It's posted in <#${at.channel}>, but the bot couldn't make a note of where, so it won't remind drivers there. ${plainly(e)} Delete that post and try again later.`); });
    return `Posted: <#${at.channel}>. Pin it, and the bot will remind drivers there once a round, when lineups lock.`;
  }
  if (!o.car) return 'Pick the car to remove.';
  let gone: Car | undefined;
  await commit(d, (doc) => {
    gone = doc.cars.find((c) => c.id === o.car);
    if (!gone) throw new Say('That car is not in the Garage, so nothing was changed.');
    drop(doc, gone.id);
    return `Garage: removed ${title(gone)}`;
  });
  return `Removed ${title(gone!)}. It leaves the Garage in a couple of minutes.`;
}
/** What an upload says about the helmet: new pictures, null for none of its own, or nothing at all if it couldn't be drawn (the old one stays). */
const wear = (h: string[] | null | undefined, driver?: string) => (h === undefined ? {} : { helmet: h ?? undefined, driver: h ? driver : undefined });
/** The driver's name inside the skin, which says whose helmet it is. */
const nameIn = (x: unknown) => (typeof x === 'string' && x.replace(/[@#`*_~|<>\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40)) || undefined;
/** The pictures drawn from the skin. If this one couldn't be drawn, the old ones stay up until an administrator draws it (they no longer count as this version). */
const paintjob = (shots: string[] | undefined, version: string, old?: Car): Pick<Car, 'shots' | 'drawn'> => (shots ? { shots, drawn: version } : old?.shots ? { shots: old.shots, drawn: old.drawn } : {});
/** The race suit that came with a skin. None of its own, or not drawn: the car keeps the pictures it had, and `suited` says whether anyone has looked. */
const dressed = (suit: string[] | null | undefined, version: string, old?: Car): Pick<Car, 'suit' | 'suited'> => ({ ...(suit ?? old?.suit ? { suit: suit ?? old?.suit } : {}), ...(suit !== undefined ? { suited: version } : old?.suited ? { suited: old.suited } : {}) });
function drop(doc: GarageDoc, id: string) {
  doc.cars = doc.cars.filter((c) => c.id !== id);
  for (const r of Object.values(doc.rounds)) if (r.specials) r.specials = r.specials.filter((x) => x !== id);
}

// ---------- Approval ----------
const pendingKey = (id: string) => `pending/${id}.json`;
async function load(d: Deps, id: string): Promise<Pending | null> {
  const o = /^[\w-]{6,20}$/.test(id) ? await d.bucket!.get(pendingKey(id)) : null;
  return o && JSON.parse(new TextDecoder().decode(await o.arrayBuffer()));
}
/** Embeds with the same link are shown by Discord as one card with several pictures. */
const CARD_LINK = 'https://afoleague.uk/garage';
function card(p: Pending, state?: { text: string; ok: boolean }) {
  const { car, round } = p.target;
  return {
    embeds: [{
      title: title(car), color: state ? (state.ok ? GREEN : 0x777777) : RED, url: CARD_LINK, image: { url: p.shots?.[0] ?? p.image },
      description: [round ? `For Round ${round}.` : '', p.after ? `**Late for Round ${p.after} (3.8):** once approved, it goes in after that round.` : '', `Sent by <@${p.target.by}>, ${Math.max(1, Math.round(p.size / 1e6))} MB.`, p.shots ? '' : "The car couldn't be drawn in their browser, so this is their own picture. Once it's approved, use `/garage` (Upload my skins folders) and press Draw them now."].filter(Boolean).join(' '),
      ...(state ? { footer: { text: state.text } } : {}),
    }, ...(p.shots ? [4, 5].map((n) => ({ url: CARD_LINK, image: { url: p.shots![n] } })) : []), ...(p.suit ? [{ description: "The race suit for the team's driver pages.", image: { url: p.suit[0] } }] : []), ...(p.helmet ? [{ description: p.driver ? `The helmet for ${p.driver}'s page.` : "The helmet for the driver's page.", image: { url: p.helmet[0] } }] : [])],
    components: state ? [] : [{ type: 1, components: [button(`lva:${p.target.id}`, 'Approve', 3), button(`lvr:${p.target.id}`, 'Reject', 4)] }],
    allowed_mentions: { parse: [] },
  };
}
const tell = (d: Deps, p: Pending, text: string) => d.discord!.dm(p.target.by, { content: text, allowed_mentions: { parse: [] } }).then(() => '', () => " I couldn't message them, so let them know.");

/** Put an approved livery in the Garage. The website rebuilds itself. */
async function publish(d: Deps, id: string, p: Pending, who: string, i?: Interaction): Promise<string> {
  const { car, round, replaces } = p.target;
  const was = (await d.garage!.read()).doc.cars.find((c) => c.id === (replaces ?? car.id)), own = car.kind === 'season' ? await stillHis(d, was) : undefined;
  // A driver who sent in his own helmet keeps it, whatever the new skin has.
  const fit = own ? await refit(d.bucket!, p.version, car, own) : p, shots = own && p.own !== own.version ? undefined : p.shots;
  await commit(d, (doc) => {
    const old = doc.cars.find((c) => c.id === (replaces ?? car.id));
    if (old?.own?.version !== was?.own?.version) throw new Say("This car's driver got a new helmet at the same moment. Press Approve again.");
    if (replaces) drop(doc, replaces);
    const lid = own ? { helmet: old?.helmet, driver: own.by, own } : p.helmet === undefined && car.kind !== 'special' ? { helmet: old?.helmet, driver: old?.driver } : wear(p.helmet, p.driver);
    const next: Car = { ...car, version: fit.version, size: fit.size, updated: today(d), image: p.image, ready: true, ...lid, ...paintjob(shots, fit.version, old), ...(car.kind === 'special' ? {} : dressed(p.suit, fit.version, old)) }, k = doc.cars.findIndex((c) => c.id === car.id);
    if (k >= 0) doc.cars[k] = next; else doc.cars.push(next);
    if (round) { const r = (doc.rounds[round] ??= {}); r.specials = [...new Set([...(r.specials ?? []), car.id])]; }
    return `Garage: ${title(car)}${round ? ` for Round ${round}` : ''}, approved by ${who}`;
  });
  // It is in the Garage now, whatever happens to the request it came from.
  await d.bucket!.delete(pendingKey(id)).catch((e) => { console.error('could not clear the livery request', e); return i && trouble(d, i, `the livery is in the Garage, but its request is still open. Don't approve it again. ${plainly(e)}`); });
  return tell(d, p, `✅ Your livery for **${title(car)}** is ${p.ok ? 'in' : 'approved. It\'s in'} the Garage in a couple of minutes: ${d.config.siteUrl}/garage`);
}

export async function liveryButton(i: Interaction, d: Deps, action: string, id: string) {
  if (!d.garage || !d.bucket || !d.discord) return reply('The Garage is not set up on this Worker.');
  if (!isAdmin(i.member, d)) return reply('Only administrators can approve or reject a livery.');
  if (action === 'lvr') return { type: 9, data: { custom_id: `lvr:${id}`, title: 'Reject this livery', components: [{ type: 1, components: [{ type: 4, style: 2, custom_id: 'why', label: 'What needs changing? The manager sees this', required: true, max_length: 500 }] }] } };
  const who = i.member!.user.username;
  return thinking(i, d, async () => {
    const p = await load(d, id);
    if (!p) return SETTLED;
    const race = p.after ? races.find((r) => r.round === p.after) : undefined;
    if (race && race.date >= today(d)) { // late: keep it, and let the nightly job put it in once the round has been run
      if (!p.ok) await d.bucket!.put(pendingKey(id), JSON.stringify({ ...p, ok: who }));
      const note = p.ok ? '' : await tell(d, p, `✅ Your livery for **${title(p.target.car)}** is approved. It came in after the deadline for Round ${p.after} (3.8), so it goes in the Garage after that round.`);
      return card(p, { ok: true, text: `Approved by ${p.ok ?? who}. It goes in after Round ${p.after}.${note}` });
    }
    const note = await publish(d, id, p, who, i);
    return card(p, { ok: true, text: `Approved by ${who}.${note}` });
  }, { update: true, check: 'the Garage', failed: (why, half) => ({ content: `${half ? '⚠️' : "Couldn't approve this yet:"} ${why}${half ? '' : ' Try again.'}` }) });
}
const SETTLED = { content: 'This livery has already been settled.', components: [] };

export async function liveryModal(i: Interaction, d: Deps, id: string) {
  if (!d.bucket || !d.discord) return reply('The Garage is not set up on this Worker.');
  if (!isAdmin(i.member, d)) return reply('Only administrators can approve or reject a livery.');
  const why = String((i.data as any).components?.[0]?.components?.[0]?.value ?? '').trim().slice(0, 500), who = i.member!.user.username;
  return thinking(i, d, async () => {
    const p = await load(d, id);
    if (!p) return SETTLED;
    await d.bucket!.delete(pendingKey(id));
    const note = await tell(d, p, `Your livery for **${title(p.target.car)}** needs a change before it can go in the Garage:\n> ${why.replace(/\n/g, '\n> ')}\nFix it and use \`/livery\` again.`);
    return card(p, { ok: false, text: `Rejected by ${who}: ${why}${note}` });
  }, { update: true, check: 'whether the manager heard about it', failed: (e) => ({ content: `Couldn't reject this yet: ${e} Try again.` }) });
}

// ---------- Uploads (called by the page at /garage/upload) ----------
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, x-ticket, content-type', 'access-control-allow-methods': 'GET, POST, PUT', 'access-control-max-age': '86400' };
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' } });
const no = (error: string, status = 400) => json({ error }, status);
const zipKey = (version: string) => `skins/${version}.zip`;
/** The car this upload is for: the link's own, or the one a drop names. */
async function carFor(d: Deps, t: Exclude<Target, { mode: 'helmet' }>, id: unknown) {
  if (t.mode === 'livery') return t.car;
  return (await d.garage!.read()).doc.cars.find((c) => c.id === id) ?? null;
}
async function stored(b: Bucket) {
  let n = 0, cursor: string | undefined;
  do { const r = await b.list({ cursor }); n += r.objects.reduce((a, o) => a + o.size, 0); cursor = r.truncated ? r.cursor : undefined; } while (cursor);
  return n;
}
/** Read a stored zip's file list and check it is a proper skin for this car. */
async function inspect(d: Deps, version: string, car: Pick<Car, 'car' | 'folder'>, needPicture: boolean): Promise<{ size: number } | { error: string }> {
  const l = /^[0-9a-f]{8}$/.test(version) ? await listing(d.bucket!, zipKey(version)) : null;
  if (!l) return { error: "That skin didn't finish uploading." };
  const bad = problem(l.list, l.size, car.car, car.folder, needPicture);
  if (bad) return { error: bad };
  return (await versionOf(entries(l.list))) === version ? { size: l.size } : { error: "That skin didn't upload correctly. Please try again." };
}

async function picsOf(b: Bucket, files: string, version: string, h: unknown, count: number): Promise<string[] | undefined> {
  if (!Array.isArray(h) || h.length !== count) return undefined;
  for (const x of h) if (typeof x !== 'string' || !x.startsWith(`${files}/pics/${version}-`) || !(await b.head(x.slice(files.length + 1)))) return undefined;
  return h as string[];
}
const helmetOf = async (b: Bucket, files: string, version: string, h: unknown) => (h === null ? null : picsOf(b, files, version, h, Array.isArray(h) && h.length === 3 ? 3 : 5)); // three from an upload page that was opened before the front and the back were added
// One short is an upload page from before the last view was added. The website makes do with the others until the car is drawn again.
const shotsOf = (b: Bucket, files: string, version: string, x: unknown) => picsOf(b, files, version, x, Array.isArray(x) && x.length === VIEWS.length - 1 ? x.length : VIEWS.length);

/** One picture per pose, null for a skin with no suit of its own, undefined if it wasn't drawn. */
const suitOf = async (b: Bucket, files: string, version: string, x: unknown) => (x === null ? null : picsOf(b, files, version, x, POSE_NAMES.length));

export async function uploads(req: Request, url: URL, d: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (!d.garage || !d.bucket || !d.discord || !d.secret) return no('Uploads are not set up yet.', 503);
  const b = d.bucket, step = url.pathname.slice(4);

  if (step === 'part' && req.method === 'PUT') {
    const k = await open<Ticket>(d, req.headers.get('x-ticket')), n = Number(url.searchParams.get('n')), size = Number(req.headers.get('content-length'));
    if (!k || !(n >= 1 && n <= Math.ceil(k.size / PART)) || !req.body || !(size > 0 && size <= PART)) return no('That upload has expired. Please start again.', 403);
    const part = await b.resumeMultipartUpload(k.key, k.upload).uploadPart(n, req.body);
    return json({ part });
  }
  const t = await open<Target>(d, (req.headers.get('authorization') ?? '').replace(/^Bearer /, ''));
  if (!t) return no('This link has expired or isn\'t right. Use the command in Discord again to get a new one.', 403);
  if (t.mode === 'livery') t.car = whole(t.car);

  if (step === 'info' && req.method === 'GET') {
    if (t.mode === 'livery') return json({ mode: t.mode, car: t.car, round: t.round, title: title(t.car), sent: !!(await b.head(pendingKey(t.id))), own: await stillHis(d, (await d.garage.read()).doc.cars.find((c) => c.id === (t.replaces ?? t.car.id))) });
    if (t.mode === 'helmet') return no('Unknown step.', 404);
    return json({ mode: t.mode, cars: await Promise.all((await d.garage.read()).doc.cars.map(async (c) => (c.own ? { ...c, own: await stillHis(d, c) } : c))), suits: !!(await d.kv.getBytes?.(SUITS_KEY)) });
  }
  if (step === 'picture' && req.method === 'PUT') {
    const v = url.searchParams.get('v') ?? '', body = new Uint8Array(await req.arrayBuffer());
    const kind = body[0] === 0xff && body[1] === 0xd8 ? 'jpg' : String.fromCharCode(...body.subarray(8, 12)) === 'WEBP' ? 'webp' : null;
    if (!/^[0-9a-f]{8}$/.test(v) || !kind || body.length > MAX_PICTURE) return no("That picture can't be used.");
    const key = `pics/${v}-${randomId()}.${kind}`; // a new name each time, so nobody can swap a picture that is already approved
    await b.put(key, body, { httpMetadata: { contentType: kind === 'jpg' ? 'image/jpeg' : 'image/webp', cacheControl: 'public, max-age=31536000, immutable' } });
    return json({ image: `${(await d.garage.read()).doc.files}/${key}` });
  }
  // The helmet shapes belong to the mods' makers, so they are only handed to upload links and never published.
  if (step === 'shapes' && req.method === 'GET') {
    const s = await d.kv.get(SHAPES_KEY);
    return s ? new Response(s, { headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'private, max-age=3600' } }) : no('No helmet shapes yet.', 404);
  }
  if (step === 'shapes' && req.method === 'POST' && t.mode === 'drop') {
    const s = await req.text();
    let n = 0;
    try { const x = JSON.parse(s); n = Object.values(x.models as object).flat().length && Object.keys(x.mesh).length && Object.keys(x.models).length; } catch { /* not the file */ }
    if (!n || s.length > MAX_SHAPES) return no("That isn't the helmet shapes file.");
    await d.kv.put(SHAPES_KEY, s);
    return json({ helmets: n });
  }
  // What the driver is dressed with (scripts/cars/driver/kit.py). Same rule.
  if (step === 'suits' && req.method === 'GET') {
    const s = await d.kv.getBytes?.(SUITS_KEY);
    return s ? new Response(s, { headers: { ...CORS, 'content-type': 'application/octet-stream', 'cache-control': 'private, max-age=3600' } }) : no('No race suits yet.', 404);
  }
  if (step === 'suits' && req.method === 'PUT' && t.mode === 'drop') {
    const s = await req.arrayBuffer();
    let ok = false;
    try { const n = new DataView(s).getUint32(0, true), x = JSON.parse(new TextDecoder().decode(new Uint8Array(s, 4, n))); ok = x.v === 1 && POSE_NAMES.every((p) => x.poses[p]); } catch { /* not the file */ }
    if (!ok || s.byteLength > MAX_SUITS || !d.kv.putBytes) return no("That isn't the race suits file.");
    await d.kv.putBytes(SUITS_KEY, s);
    return json({ poses: POSE_NAMES.length });
  }
  // The cars' shapes, for drawing a livery. Same rule: private, and only for upload links. Kept in pieces, because one store entry can't hold a whole car.
  if (step === 'car' && req.method === 'GET') {
    const l = url.searchParams.get('l') ?? '', n = Number(url.searchParams.get('n')), now = l in CARS ? await d.kv.get(`car:${l}`) : null;
    if (!now) return no('No car shape yet.', 404);
    const { build, of } = JSON.parse(now) as { build: string; of: number };
    if (!url.searchParams.has('n')) return json({ build, of });
    const part = n >= 1 && n <= of ? await d.kv.getBytes?.(partKey(l, url.searchParams.get('b') ?? '', n)) : null;
    return part ? new Response(part, { headers: { ...CORS, 'content-type': 'application/octet-stream', 'cache-control': 'private, max-age=86400' } }) : no('That car shape has just been replaced. Refresh the page.', 404);
  }
  if (step === 'car' && req.method === 'PUT' && t.mode === 'drop') {
    const l = url.searchParams.get('l') ?? '', b = url.searchParams.get('b') ?? '', n = Number(url.searchParams.get('n')), body = await req.arrayBuffer();
    if (!(l in CARS) || !/^[0-9a-f]{8}$/.test(b) || !(Number.isInteger(n) && n >= 1 && n <= 9) || !body.byteLength || body.byteLength > MAX_CAR_PART) return no("That isn't a car shape file.");
    await d.kv.putBytes!(partKey(l, b, n), body);
    return json({ ok: true });
  }
  // A driver's own helmet, to put on a new livery before it is drawn. Skins are public, so this is no secret.
  if (step === 'helmet' && req.method === 'GET') {
    const v = url.searchParams.get('v') ?? '', o = /^[0-9a-f]{8}$/.test(v) ? await b.get(helmetZip(v)) : null;
    return o ? new Response(o.body, { headers: { ...CORS, 'content-type': 'application/zip', 'content-length': String(o.size) } }) : no('That helmet has just been replaced. Refresh the page.', 404);
  }
  // A skin that is already in the Garage, for drawing it again.
  if (step === 'skin' && req.method === 'GET' && t.mode !== 'livery') {
    const v = url.searchParams.get('v') ?? '', o = /^[0-9a-f]{8}$/.test(v) ? await b.get(zipKey(v)) : null;
    return o ? new Response(o.body, { headers: { ...CORS, 'content-type': 'application/zip', 'content-length': String(o.size) } }) : no('That skin has just been replaced. Refresh the page.', 404);
  }
  if (req.method !== 'POST') return no('Unknown step.', 404);
  const x = (await req.json().catch(() => ({}))) as any;
  if (t.mode === 'helmet') {
    const files = (await d.garage.read()).doc.files;
    return helmetStep(d, step, t, x, { json, no, b64: unb64, part: PART, ticket: (k) => sign(d, k), opened: (k) => open<Ticket>(d, k), stored: () => stored(b), pics: (v, p, n) => picsOf(b, files, v, p, n) });
  }

  if (step === 'start') {
    const car = await carFor(d, t, x.id), size = Number(x.size);
    if (!car) return no('That car is not in the Garage.');
    if (!(size > 0 && size <= MAX_ZIP)) return no(`Skins can be up to ${MAX_ZIP / 1e6} MB zipped.`);
    let list: Uint8Array;
    try { list = unb64(String(x.list)); } catch { return no('That skin could not be read.'); }
    const bad = problem(list, size, car.car, car.folder, t.mode === 'livery'); // a few of this season's skins have no picture of their own
    if (bad) return no(bad);
    const version = await versionOf(entries(list));
    if (await b.head(zipKey(version))) return json({ version, have: true });
    if ((await stored(b)) + size > MAX_STORED) return no('The Garage storage is full. Ask an admin to remove some old liveries.', 507);
    const up = await b.createMultipartUpload(zipKey(version), { httpMetadata: {
      contentType: 'application/zip', cacheControl: 'public, max-age=31536000, immutable',
      contentDisposition: `attachment; filename="AFO ${title(car).replace(/[^\w ,-]/g, '')}.zip"`,
    } });
    return json({ version, partSize: PART, ticket: await sign(d, { key: up.key, upload: up.uploadId, size, version, exp: d.now().getTime() + 3 * 3_600_000 }) });
  }
  if (step === 'finish') {
    const k = await open<Ticket>(d, String(x.ticket)), car = await carFor(d, t, x.id);
    if (!k || !car || !Array.isArray(x.parts)) return no('That upload has expired. Please start again.', 403);
    await b.resumeMultipartUpload(k.key, k.upload).complete(x.parts);
    const seen = await inspect(d, k.version, car, t.mode === 'livery').catch(() => ({ error: "That skin didn't upload correctly. Please try again." }));
    if ('error' in seen) { await b.delete(k.key); return no(seen.error); }
    return json({ version: k.version, size: seen.size });
  }
  if (step === 'submit' && t.mode === 'livery') {
    if (await b.head(pendingKey(t.id))) return no('This livery has already been sent. An admin will look at it soon.', 409);
    const seen = await inspect(d, String(x.version), t.car, true), files = (await d.garage.read()).doc.files;
    if ('error' in seen) return no(seen.error);
    const pic = String(x.image);
    if (!pic.startsWith(`${files}/pics/${x.version}-`) || !(await b.head(pic.slice(files.length + 1)))) return no('The picture is missing. Please try again.');
    const after = t.admin ? undefined : lateFor(d);
    if (after && t.round === after) return no(`It's too late for a Round ${after} special. ${LATE}.`);
    const p: Pending = { target: t, version: String(x.version), size: seen.size, image: pic, sent: d.now().toISOString(), ...(after && !t.round ? { after } : {}) };
    const h = await helmetOf(b, files, p.version, x.helmet);
    const driver = nameIn(x.driver);
    // A one-off livery only brings a helmet when it says whose it is.
    if (h !== undefined && (t.car.kind !== 'special' || (h && driver))) { p.helmet = h; if (h) p.driver = driver; }
    const shots = await shotsOf(b, files, p.version, x.shots);
    if (shots) p.shots = shots;
    if (t.car.kind !== 'special') { const suit = await suitOf(b, files, p.version, x.suit); if (suit !== undefined) p.suit = suit; }
    if (typeof x.own === 'string') p.own = x.own;
    await b.put(pendingKey(t.id), JSON.stringify(p));
    try { await d.discord.post('logs', card(p)); } catch (e) { await b.delete(pendingKey(t.id)); throw e; }
    return json({ ok: true });
  }
  if (step === 'drop' && t.mode === 'drop') {
    const got = new Map<string, { size: number; version: string; image?: string; helmet?: string[]; driver?: string; shots?: string[]; drawn?: string; suit?: string[]; suited?: string; own?: undefined }>(), { doc: now } = await d.garage.read(), bad: string[] = [];
    for (const c of (Array.isArray(x.cars) ? x.cars : []).slice(0, 40)) {
      const car = now.cars.find((y) => y.id === c.id), seen = car && (await inspect(d, String(c.version), car, false));
      if (!car || !seen || 'error' in seen) { bad.push(String(c.id)); continue; }
      const pic = String(c.image ?? ''), ok = pic.startsWith(`${now.files}/pics/${c.version}-`) && (await b.head(pic.slice(now.files.length + 1)));
      got.set(car.id, { size: seen.size, version: String(c.version), ...(ok ? { image: pic } : {}), ...paintjob(await shotsOf(b, now.files, String(c.version), c.shots), String(c.version)), ...(car.kind === 'special' ? {} : dressed(await suitOf(b, now.files, String(c.version), c.suit), String(c.version))), ...(car.kind === 'special' && !nameIn(c.driver) ? {} : wear(await helmetOf(b, now.files, String(c.version), c.helmet), nameIn(c.driver))) });
    }
    for (const [id, n] of got) { // a driver's own helmet stays on
      const car = now.cars.find((c) => c.id === id)!, own = await stillHis(d, car); if (!own) { if (car.own) got.set(id, { ...n, own: undefined }); continue; }
      const fit = await refit(b, n.version, car, own), { helmet: _h, driver: _d, shots, drawn, ...rest } = n;
      got.set(id, { ...rest, ...fit, ...(shots && x.cars.find((c: any) => c.id === id)?.own === own.version ? { shots, drawn: drawn && fit.version } : {}), ...(n.suited ? { suited: fit.version } : {}) });
    }
    if (got.size) await commit(d, (doc) => {
      for (const c of doc.cars) { const n = got.get(c.id); if (n) Object.assign(c, n, { ready: true }, c.ready && n.version !== c.version ? { updated: today(d) } : {}); }
      return `Garage: ${got.size} skin${got.size === 1 ? '' : 's'} uploaded by ${t.name}`;
    });
    return json({ saved: [...got.keys()], bad });
  }
  // All the pieces are in: use this car shape from now on.
  if (step === 'carset' && t.mode === 'drop') {
    const { l, build, of } = x;
    if (!(l in CARS) || !/^[0-9a-f]{8}$/.test(build) || !(Number.isInteger(of) && of >= 1 && of <= 9)) return no("That isn't a car shape file.");
    for (let n = 1; n <= of; n++) if (!(await d.kv.getBytes?.(partKey(l, build, n)))) return no(`Part ${n} of ${of} is missing.`);
    await d.kv.put(`car:${l}`, JSON.stringify({ build, of }));
    return json({ ok: true });
  }
  // Pictures drawn afterwards, for cars that had none of their latest livery or its race suit.
  if (step === 'drawn' && t.mode === 'drop') {
    const { doc: now } = await d.garage.read(), got = new Map<string, { version: string; more: Partial<Car> }>();
    for (const c of (Array.isArray(x.cars) ? x.cars : []).slice(0, 40)) {
      const car = now.cars.find((y) => y.id === c.id && y.version === c.version);
      if (!car) continue;
      const shots = await shotsOf(b, now.files, car.version, c.shots), suit = car.kind === 'special' ? undefined : await suitOf(b, now.files, car.version, c.suit);
      if (shots || suit !== undefined) got.set(car.id, { version: car.version, more: { ...(shots ? { shots, drawn: car.version } : {}), ...(suit !== undefined ? dressed(suit, car.version) : {}) } });
    }
    const saved: string[] = [];
    if (got.size) await commit(d, (doc) => {
      saved.length = 0;
      for (const c of doc.cars) { const n = got.get(c.id); if (n && n.version === c.version) { Object.assign(c, n.more); saved.push(c.id); } }
      return `Garage: ${got.size} car${got.size === 1 ? '' : 's'} drawn by ${t.name}`;
    });
    return json({ saved });
  }
  return no('Unknown step.', 404);
}

// ---------- Timed jobs ----------
/** Nightly, after racing: put in approved liveries that missed the deadline for the round just run (3.8). */
async function publishLate(d: Deps): Promise<number> {
  let n = 0, cursor: string | undefined;
  const keys: string[] = [];
  do { const r = await d.bucket!.list({ cursor }); keys.push(...r.objects.map((o) => o.key).filter((k) => k.startsWith('pending/'))); cursor = r.truncated ? r.cursor : undefined; } while (cursor);
  for (const k of keys) {
    const id = k.slice(8, -5), p = await load(d, id), race = p?.ok && p.after ? races.find((r) => r.round === p.after) : undefined;
    if (!p?.ok || (race && race.date > today(d))) continue;
    try { await publish(d, id, p, p.ok); n++; } catch (e) { console.error(`late livery ${id} failed`, e); }
  }
  return n;
}

/** Daily: delete zips and pictures nothing uses any more (old versions, rejected or abandoned uploads), after a couple of days' grace. */
export async function sweep(d: Deps): Promise<string> {
  if (!d.garage || !d.bucket) return 'Garage: not set up.';
  const late = await publishLate(d);
  const { doc } = await d.garage.read(), now = d.now().getTime(), all: { key: string; uploaded: Date }[] = [];
  let cursor: string | undefined;
  do { const r = await d.bucket.list({ cursor }); all.push(...r.objects); cursor = r.truncated ? r.cursor : undefined; } while (cursor);
  const lids = await nightly(d, all.filter((x) => isWaiting(x.key))), after = lids.on ? (await d.garage.read()).doc : doc;
  const used = new Set([...lids.used.map((x) => x.replace(`${doc.files}/`, '')), ...[...doc.cars, ...after.cars].flatMap((c) => [zipKey(c.version), ...(c.own ? [helmetZip(c.own.version)] : []), ...[c.image ?? '', ...(c.helmet ?? []), ...(c.shots ?? []), ...(c.suit ?? [])].map((x) => x.replace(`${doc.files}/`, ''))])]), dead: string[] = [...lids.old];
  for (const o of all.filter((x) => x.key.startsWith('pending/'))) {
    if (now - o.uploaded.getTime() > 21 * DAY) { dead.push(o.key); continue; }
    const p = await load(d, o.key.slice(8, -5));
    if (p) { used.add(zipKey(p.version)); for (const x of [p.image, ...(p.helmet ?? []), ...(p.shots ?? []), ...(p.suit ?? [])]) used.add(x.replace(`${doc.files}/`, '')); }
  }
  dead.push(...all.filter((x) => /^(skins|pics|helmets)\/./.test(x.key) && !used.has(x.key) && now - x.uploaded.getTime() > KEEP_DAYS * DAY).map((x) => x.key));
  for (let k = 0; k < dead.length; k += 900) await d.bucket.delete(dead.slice(k, k + 900));
  return `Garage: deleted ${dead.length} old files${late ? `, put in ${late} late liveries` : ''}${lids.on ? `, and ${lids.on} late helmets` : ''}.`;
}

/** The once-a-round reminder in the Garage post, or null if there is nothing to say yet. */
export async function reminder(d: Deps, round: number): Promise<{ channel: string; text: string } | null> {
  const channel = await d.kv.get(POST_KEY);
  if (!channel || !d.garage) return null;
  const { doc } = await d.garage.read(), k = kit(round, doc.rounds), extra = (k.specials ?? []).map((id) => doc.cars.find((c) => c.id === id)).filter((c) => c?.ready);
  if (!doc.cars.some((c) => c.ready)) return null;
  const race = races.find((r) => r.round === round)!, teams = [...new Set(extra.map((c) => c!.team))];
  return { channel, text: `**Round ${round}, ${race.track}: get your skins before race day.**\n${teams.length ? `Special liveries this round: ${teams.join(', ')}.\n` : ''}${k.track ? `Track mod: <${k.track.url}>\n` : ''}${d.config.siteUrl}/garage` };
}
