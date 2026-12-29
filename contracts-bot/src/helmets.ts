// A driver's own helmet, sent in from the Motorhome ("Your helmet") without going through his team.
//
// The Motorhome says who he is, and this hands him a signed key for his own car. His browser fetches that car's skin, shows him the helmet on it,
// and sends only the helmet file. An administrator approves it in #logs, and then it is put into the skin that is in the Garage at that moment
// (refit), so nothing else on the car can change. It stays his: a livery that comes in later gets the helmet put back on (stillHis).
// Only race seats have this. Reserves take over a main driver's car as it is.
import { isAdmin, races, reply, rules, teamName, today, type Deps, type Interaction } from './bot';
import { commitTo, later as thinking, plainly, Say } from './answer';
import { listing, type Bucket } from './garage';
import { lateFor, sign, title } from './liveries';
import { loadManagers } from './managers';
import { crc32, ending, entries, header, without, type Listing } from '../../src/lib/pack';
import type { Car, GarageDoc } from '../../src/lib/garage';
import { VIEWS } from '../../src/lib/garage';
import { askFor, carsOf, fileFor, FILES, iniBytes, iniText, MAX_HELMET, modelIn, seatsAt, SHAPES, type Own } from '../../src/lib/helmet-file';
import { norm, samePerson } from '../../src/lib/contract-rules';
import { MAX_STORED, rootOf, versionOf } from '../../src/lib/skin';

const RED = 0xe2001a, GREEN = 0x1a9b4b, DAY = 86_400_000, KEY_HOURS = 3, MAX_INI = 200_000;
export const HELMET_BUTTONS = ['hma', 'hmr'];
export const helmetZip = (version: string) => `helmets/${version}.zip`;
/** What a driver's key is for. Signed, like an upload link. */
export type HelmetKey = { mode: 'helmet'; car: string; /** His name on the site. */ who: string };
/** The one helmet that is waiting for a car. A new one takes its place. */
type Waiting = {
  id: string; car: string; who: string; /** His Discord account. */ by: string; sent: string; admin?: true;
  /** sent: an administrator has to look at it. late: approved, and it goes in after round `after` (3.8). no: turned down. */
  state: 'sent' | 'late' | 'no'; after?: number; ok?: string; why?: string;
  version: string; crc: number; size: number; model: string; /** The car's skin when he sent it: the pictures show that one. */ base: string;
  helmet: string[]; shots?: string[]; /** It changes which shape the car's helmet has. */ reshaped?: true;
};
const waitKey = (car: string) => `waiting/${car}.json`;
export const isWaiting = (key: string) => key.startsWith('waiting/');
async function waitingFor(b: Bucket, car: string): Promise<Waiting | null> { const o = await b.get(waitKey(car)); return o && JSON.parse(new TextDecoder().decode(await o.arrayBuffer())); }
const keep = (b: Bucket, w: Waiting) => b.put(waitKey(w.car), JSON.stringify(w));

// ---------- Putting it on the car ----------
const sameFile = (root: string, name: string) => (n: string) => n.toLowerCase() === (root + name).toLowerCase();
/** The skin's ext_config.ini, which says what shape the helmet has. */
async function iniOf(b: Bucket, l: Listing, root: string): Promise<{ name: string; text: string }> {
  const e = entries(l.list).find((e) => sameFile(root, 'ext_config.ini')(e.name)); if (!e) return { name: `${root}ext_config.ini`, text: '' };
  if (e.size > MAX_INI || e.packed > MAX_INI) throw new Say("That car's ext_config.ini is too large to read.");
  const head = new DataView(await (await b.get(l.key, { range: { offset: e.at, length: 30 } }))!.arrayBuffer()), at = e.at + 30 + head.getUint16(26, true) + head.getUint16(28, true);
  const raw = await (await b.get(l.key, { range: { offset: at, length: Math.max(1, e.packed) } }))!.arrayBuffer();
  const data = !e.size ? new Uint8Array() : e.method === 8 ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw') as any)).arrayBuffer()) : new Uint8Array(raw);
  return { name: e.name, text: iniText(data) };
}
/** The skin with his helmet in it, as a new zip in the bucket. The skin's other files are copied as they are, packed and all. */
export async function refit(b: Bucket, version: string, car: Pick<Car, 'car' | 'folder' | 'league'>, own: Own): Promise<{ version: string; size: number }> {
  const [skin, lid] = await Promise.all([listing(b, `skins/${version}.zip`), listing(b, helmetZip(own.version))]);
  if (!skin) throw new Say("That car's skin isn't in the Garage any more.");
  if (!lid) throw new Say(`${own.by}'s helmet file has gone, so it has to be sent in again.`);
  const root = rootOf(car.car, car.folder), name = root + fileFor(own.model), had = entries(skin.list).filter((e) => sameFile(root, fileFor(own.model))(e.name)), ini = await iniOf(b, skin, root), text = askFor(ini.text, own.model, car.league);
  if (had.length === 1 && had[0].crc === own.crc && had[0].size === own.size && text === null) return { version, size: skin.size };
  const file = entries(lid.list)[0], conf = text === null ? null : iniBytes(text);
  const rest = without(skin, (n) => sameFile(root, fileFor(own.model))(n) || (!!conf && n === ini.name)), lines = [...rest.lines], small: Uint8Array[] = [];
  let at = rest.end;
  const add = (f: { name: string; crc: number; size: number; packed: number; method: number }) => { const h = header(f); lines.push(header(f, at)); at += h.length + f.packed; return h; };
  if (conf) small.push(add({ name: ini.name, crc: crc32(conf), size: conf.length, packed: conf.length, method: 0 }), conf);
  small.push(add({ ...file, name }));
  const listBytes = lines.reduce((n, x) => n + x.length, 0), list = new Uint8Array(listBytes); lines.reduce((n, x) => { list.set(x, n); return n + x.length; }, 0);
  const next = await versionOf(entries(list)), total = at + listBytes + 22, key = `skins/${next}.zip`;
  if (await b.head(key)) return { version: next, size: total };
  const { readable, writable } = typeof FixedLengthStream === 'undefined' ? new TransformStream<Uint8Array, Uint8Array>() : new FixedLengthStream(total);
  const copy = async (from: string, offset: number, length: number) => { const o = length ? await b.get(from, { range: { offset, length } }) : null; if (o) await o.body.pipeTo(writable, { preventClose: true }); else if (length) throw new Error(`${from} has gone`); };
  const write = async (...parts: Uint8Array[]) => { const w = writable.getWriter(); for (const p of parts) await w.write(p); w.releaseLock(); };
  await Promise.all([
    b.put(key, readable, { httpMetadata: { contentType: 'application/zip', cacheControl: 'public, max-age=31536000, immutable', contentDisposition: `attachment; filename="AFO ${car.folder.replace(/[^\w ,-]/g, '')}.zip"` } }),
    (async () => {
      try {
        for (const r of rest.copy) await copy(skin.key, r.offset, r.length);
        await write(...small);
        await copy(lid.key, lid.dataEnd - file.packed, file.packed); // his zip holds one file, so its data ends where the file list starts
        await write(list, ending(lines.length, listBytes, at)); await writable.close();
      } catch (e) { await writable.abort(e).catch(() => {}); throw e; }
    })(),
  ]);
  return { version: next, size: total };
}

// ---------- Whose car it is ----------
/** The contracts, read once for each thing the bot is asked. */
const read = new WeakMap<Deps, ReturnType<Deps['github']['read']>>();
const contracts = (d: Deps) => { let r = read.get(d); if (!r) { r = d.github.read(); read.set(d, r); r.catch(() => read.delete(d)); } return r; };
const seated = async (d: Deps, team: string, league: string) => { const { doc } = await contracts(d); return { aliases: doc.aliases ?? {}, names: seatsAt(team, league, { contracts: doc.contracts, aliases: doc.aliases ?? {} }, { date: today(d), races, season: doc.season }, teamName) }; };
const isIn = (names: string[], who: string, aliases: Record<string, string[]>) => names.some((n) => samePerson({ driver: n }, { driver: who }, aliases));
/** The helmet to put back on when a new livery comes in for this car: its driver's own, as long as he still has a race seat there. If the contracts can't be read, it stays. */
export async function stillHis(d: Deps, car?: Car): Promise<Own | undefined> {
  if (!car?.own || car.kind !== 'season') return undefined;
  const s = await seated(d, car.team, car.league).catch(() => null);
  return !s || isIn(s.names, car.own.by, s.aliases) ? car.own : undefined;
}

/** What "Your helmet" shows a driver: his cars, what is waiting for each, and a key for each. */
export type Mine = { ok: true; late?: number; cars: { id: string; league: 'L1' | 'L2'; team: string; number: string; version: string; car: string; folder: string; size: number; key: string; /** Nobody has said which of these is his. */ unsure?: true; /** The car, so that he can tell. */ look?: string; own?: { since: string; helmet?: string[] }; waiting?: Pick<Waiting, 'state' | 'after' | 'why' | 'sent' | 'helmet'> & { shot?: string } }[]; none: { team: string; league: string }[] };
export async function mine(d: Deps, him: { id: string; name: string; admin: boolean; seats: { team: string; league: 'L1' | 'L2'; role: string }[] }): Promise<Mine | { ok: false; error: string; status: number }> {
  if (!d.garage || !d.bucket || !d.secret) return { ok: false, error: 'Helmets are not set up yet.', status: 503 };
  const { doc } = await d.garage.read(), out: Mine = { ok: true, cars: [], none: [], ...(!him.admin && lateFor(d) ? { late: lateFor(d) } : {}) };
  for (const s of him.seats) {
    const { names, aliases } = await seated(d, s.team, s.league); if (!isIn(names, him.name, aliases)) continue;
    const all = carsOf(him.name, s, doc, names, aliases), sent = await Promise.all(all.map(async (c) => { const w = await waitingFor(d.bucket!, c.id); return w && samePerson({ driver: w.who }, { driver: him.name }, aliases) ? w : null; }));
    const one = sent.findIndex((w) => w && w.state !== 'no'), cars = one < 0 ? all : [all[one]]; // once he has sent one in, he has said which car is his
    if (!cars.length) out.none.push({ team: s.team, league: s.league });
    for (const c of cars) {
      const w = sent[all.indexOf(c)];
      out.cars.push({ id: c.id, league: c.league, team: c.team, number: c.number, version: c.version, car: c.car, folder: c.folder, size: c.size, ...(cars.length > 1 ? { unsure: true as const, ...(c.shots ? { look: c.shots[VIEWS.indexOf('right')] } : {}) } : {}), ...(c.own && c.own.by === him.name ? { own: { since: c.own.since, ...(c.helmet ? { helmet: c.helmet } : {}) } } : {}),
        ...(w ? { waiting: { state: w.state, sent: w.sent, helmet: w.helmet, ...(w.after ? { after: w.after } : {}), ...(w.why ? { why: w.why } : {}), ...(w.shots ? { shot: w.shots[VIEWS.indexOf('front')] } : {}) } } : {}),
        key: await sign(d, { mode: 'helmet', car: c.id, who: him.name, id: him.id, by: him.id, exp: d.now().getTime() + KEY_HOURS * 3_600_000, ...(him.admin ? { admin: true as const } : {}) }) });
    }
  }
  return out;
}

// ---------- Sending it (called by the Motorhome, through liveries.ts) ----------
type Up = { json: (x: unknown) => Response; no: (error: string, status?: number) => Response; b64: (s: string) => Uint8Array; ticket: (x: { key: string; upload: string; size: number; version: string; exp: number }) => Promise<string>; opened: (s: string) => Promise<{ key: string; upload: string; size: number; version: string } | null>; stored: () => Promise<number>; pics: (version: string, x: unknown, count: number) => Promise<string[] | undefined>; part: number };
/** The one file in a helmet's zip, if that is all it holds and it is for this car. */
const theFile = (list: Uint8Array, car: Car) => { const es = entries(list), root = rootOf(car.car, car.folder); return es.length === 1 && FILES.some((f) => es[0].name === root + f) ? es[0] : null; };
export async function helmetStep(d: Deps, step: string, t: HelmetKey & { by: string; admin?: true }, x: any, up: Up): Promise<Response> {
  const b = d.bucket!, { doc } = await d.garage!.read(), car = doc.cars.find((c) => c.id === t.car);
  if (!car) return up.no("That car isn't in the Garage any more. Go back and try again.");
  if (step === 'start') {
    const size = Number(x.size); let list: Uint8Array; if (!(size > 0 && size <= MAX_HELMET)) return up.no(`A helmet can be up to ${MAX_HELMET / 1e6} MB zipped. Save it smaller and try again.`);
    try { list = up.b64(String(x.list)); } catch { return up.no('That helmet could not be read.'); }
    if (!theFile(list, car)) return up.no('That helmet could not be read.');
    const version = await versionOf(entries(list)); if (await b.head(helmetZip(version))) return up.json({ version, have: true });
    if ((await up.stored()) + size > MAX_STORED) return up.no('The Garage storage is full. Ask an admin to remove some old liveries.', 507);
    const u = await b.createMultipartUpload(helmetZip(version), { httpMetadata: { contentType: 'application/zip' } });
    return up.json({ version, partSize: up.part, ticket: await up.ticket({ key: u.key, upload: u.uploadId, size, version, exp: d.now().getTime() + 3_600_000 }) });
  }
  const check = async (version: string) => { const l = /^[0-9a-f]{8}$/.test(version) ? await listing(b, helmetZip(version)).catch(() => null) : null, f = l && l.size <= MAX_HELMET + 1000 ? theFile(l.list, car) : null; return f && (await versionOf(entries(l!.list))) === version ? f : null; };
  if (step === 'finish') {
    const k = await up.opened(String(x.ticket)); if (!k || !k.key.startsWith('helmets/') || !Array.isArray(x.parts)) return up.no('That upload has expired. Please start again.', 403);
    await b.resumeMultipartUpload(k.key, k.upload).complete(x.parts);
    if (!(await check(k.version))) { await b.delete(k.key); return up.no("That helmet didn't upload correctly. Please try again."); }
    return up.json({ version: k.version });
  }
  if (step === 'submit') {
    const f = await check(String(x.version)), model = String(x.model); if (!f) return up.no("That helmet didn't finish uploading.");
    const s = await seated(d, car.team, car.league); if (!isIn(s.names, t.who, s.aliases)) return up.no(`You don't have a race seat at ${car.team} any more.`, 403);
    const l = await listing(b, `skins/${car.version}.zip`), now = l ? modelIn((await iniOf(b, l, rootOf(car.car, car.folder))).text) : null;
    if (!SHAPES.some((y) => y.model === model) && model !== now) return up.no("That helmet is painted for a shape the league's cars don't use.");
    if (!f.name.endsWith(`/${fileFor(model)}`)) return up.no('That helmet could not be read.');
    const helmet = await up.pics(String(x.version), x.helmet, 5); if (!helmet) return up.no('The pictures are missing. Please try again.');
    const shots = await up.pics(String(x.version), x.shots, VIEWS.length), after = t.admin ? undefined : lateFor(d);
    const w: Waiting = { id: `${Date.parse(d.now().toISOString()).toString(36)}${String(x.version).slice(0, 4)}`, car: car.id, who: t.who, by: t.by, sent: d.now().toISOString(), state: 'sent', version: String(x.version), crc: f.crc, size: f.size, model, base: x.base === car.version ? car.version : '', helmet, ...(shots ? { shots } : {}), ...(after ? { after } : {}), ...(now && now !== model ? { reshaped: true as const } : {}), ...(t.admin ? { admin: true as const } : {}) };
    const had = await waitingFor(b, car.id); await keep(b, w);
    try { await d.discord!.post('logs', card(w, car)); } catch (e) { await (had ? keep(b, had) : b.delete(waitKey(car.id))); throw e; }
    return up.json({ ok: true, ...(after ? { after } : {}) });
  }
  return up.no('Unknown step.', 404);
}

// ---------- Approval ----------
const LINK = 'https://afoleague.uk/garage', button = (custom_id: string, label: string, style: number) => ({ type: 2, style, label, custom_id });
function card(w: Waiting, car: Car, state?: { text: string; ok: boolean }) {
  return {
    embeds: [{
      title: `Helmet: ${w.who}, ${car.team}${car.number ? ` #${car.number}` : ''}`, color: state ? (state.ok ? GREEN : 0x777777) : RED, url: LINK, image: { url: w.helmet[3] },
      description: [w.after ? `**Late for Round ${w.after} (3.8):** once approved, it goes in after that round.` : '', `Sent by <@${w.by}> from the Motorhome. Only the helmet on this car changes.`, w.reshaped ? `The car's helmet also changes shape, to ${SHAPES.find((s) => s.model === w.model)?.name ?? w.model}.` : ''].filter(Boolean).join('\n'),
      ...(state ? { footer: { text: state.text } } : {}),
    }, ...[w.helmet[0], w.helmet[4], ...(w.shots ? [w.shots[VIEWS.indexOf('front')]] : [])].map((url) => ({ url: LINK, image: { url } }))],
    components: state ? [] : [{ type: 1, components: [button(`hma:${w.car}:${w.id}`, 'Approve', 3), button(`hmr:${w.car}:${w.id}`, 'Reject', 4)] }],
    allowed_mentions: { parse: [] },
  };
}
const dm = (d: Deps, to: string, content: string) => d.discord!.dm(to, { content, allowed_mentions: { parse: [] } });
const tell = (d: Deps, w: Waiting, content: string) => dm(d, w.by, content).then(() => '', () => " I couldn't message them, so let them know.");
/** Puts an approved helmet on the car as it is in the Garage now. The website rebuilds itself. */
async function putOn(d: Deps, w: Waiting, who: string): Promise<string> {
  const { doc } = await d.garage!.read(), car = doc.cars.find((c) => c.id === w.car); if (!car) throw new Say("That car isn't in the Garage any more, so the helmet has nowhere to go.");
  const s = await seated(d, car.team, car.league); if (!isIn(s.names, w.who, s.aliases)) throw new Say(`${w.who} doesn't have a race seat at ${car.team} any more, so nothing was changed.`);
  const own: Own = { by: w.who, version: w.version, crc: w.crc, size: w.size, model: w.model, since: today(d) }, fit = await refit(d.bucket!, car.version, car, own);
  await commitTo(d.garage!, (doc: GarageDoc) => {
    const c = doc.cars.find((c) => c.id === w.car); if (!c || c.version !== car.version) throw new Say('A new livery for this car went in at the same moment. Press Approve again.');
    const fresh = w.shots && w.base === car.version; // his pictures show the car with the livery it still has
    if (fresh) { c.shots = w.shots; c.drawn = fit.version; }
    if (c.suited === car.version) c.suited = fit.version; // the race suit in it is the same
    Object.assign(c, { version: fit.version, size: fit.size, updated: today(d), helmet: w.helmet, driver: w.who, own });
    return `Garage: ${w.who}'s own helmet on ${title(c)}, approved by ${who}`;
  }, 'the Garage');
  await d.bucket!.delete(waitKey(w.car)).catch((e) => console.error('could not clear the helmet request', e));
  const note = await tell(d, w, `✅ Your helmet is ${w.ok ? 'on your car now' : 'approved. It\'s on your car'}: **${title(car)}**. It shows in the Garage and on your page in a couple of minutes, and stays on when your team sends in a new livery. The other drivers see it once they've got the car from ${d.config.siteUrl}/garage`);
  // His team hears about it. There is nothing for them to do.
  const list = await loadManagers(d).catch(() => null), key = rules.teams.find((t) => norm(teamName(t.name)) === norm(car.team) || norm(t.name) === norm(car.team))?.name;
  for (const id of new Set((key && list?.[key]) || [])) if (id !== w.by) await dm(d, id, `${w.who} has put a new helmet on **${title(car)}**. You don't need to do anything. If you send in a new livery, this helmet stays on.`).catch(() => {});
  return note;
}
const GONE = { content: 'This helmet has already been settled, or the driver has sent a newer one.', components: [], embeds: [] };
const theOne = async (d: Deps, car: string, id: string) => { const w = /^[\p{L}\p{N}-]{1,80}$/u.test(car) ? await waitingFor(d.bucket!, car) : null; return w && w.id === id && w.state !== 'no' ? w : null; };
const carOf = async (d: Deps, id: string) => (await d.garage!.read()).doc.cars.find((c) => c.id === id);

export async function helmetButton(i: Interaction, d: Deps, action: string, car: string, id: string) {
  if (!d.garage || !d.bucket || !d.discord) return reply('The Garage is not set up on this Worker.');
  if (!isAdmin(i.member, d)) return reply('Only administrators can approve or reject a helmet.');
  if (action === 'hmr') return { type: 9, data: { custom_id: `hmr:${car}:${id}`, title: 'Reject this helmet', components: [{ type: 1, components: [{ type: 4, style: 2, custom_id: 'why', label: 'What needs changing? The driver sees this', required: true, max_length: 500 }] }] } };
  const who = i.member!.user.username;
  return thinking(i, d, async () => {
    const w = await theOne(d, car, id), c = await carOf(d, car); if (!w || !c) return GONE;
    const race = w.after ? races.find((r) => r.round === w.after) : undefined;
    if (race && race.date >= today(d)) {
      if (w.state !== 'late') await keep(d.bucket!, { ...w, state: 'late', ok: who });
      const note = w.ok ? '' : await tell(d, w, `✅ Your helmet for **${title(c)}** is approved. It came in after the deadline for Round ${w.after} (3.8), so it goes on your car after that round.`);
      return card(w, c, { ok: true, text: `Approved by ${w.ok ?? who}. It goes in after Round ${w.after}.${note}` });
    }
    return card(w, c, { ok: true, text: `Approved by ${who}.${await putOn(d, w, who)}` });
  }, { update: true, check: 'the Garage', failed: (why, half) => ({ content: `${half ? '⚠️' : "Couldn't approve this yet:"} ${why}${half ? '' : ' Try again.'}` }) });
}
export async function helmetModal(i: Interaction, d: Deps, car: string, id: string) {
  if (!d.bucket || !d.discord) return reply('The Garage is not set up on this Worker.');
  if (!isAdmin(i.member, d)) return reply('Only administrators can approve or reject a helmet.');
  const why = String((i.data as any).components?.[0]?.components?.[0]?.value ?? '').trim().slice(0, 500), who = i.member!.user.username;
  return thinking(i, d, async () => {
    const w = await theOne(d, car, id), c = await carOf(d, car); if (!w || !c) return GONE;
    await keep(d.bucket!, { ...w, state: 'no', why });
    const note = await tell(d, w, `Your helmet for **${title(c)}** needs a change before it can go on the car:\n> ${why.replace(/\n/g, '\n> ')}\nFix it and send it again: ${d.config.siteUrl}/motorhome/`);
    return card(w, c, { ok: false, text: `Rejected by ${who}: ${why}${note}` });
  }, { update: true, check: 'whether the driver heard about it', failed: (e) => ({ content: `Couldn't reject this yet: ${e} Try again.` }) });
}

// ---------- Every night ----------
/** Helmets that were approved after the deadline go on once that round has been run (3.8). Then: which files the ones still waiting need, and which requests are too old. */
export async function nightly(d: Deps, keys: { key: string; uploaded: Date }[]): Promise<{ on: number; used: string[]; old: string[] }> {
  const used: string[] = [], old: string[] = []; let on = 0;
  for (const k of keys) {
    const w = await waitingFor(d.bucket!, k.key.slice(8, -5)); if (!w) continue;
    const race = races.find((r) => r.round === w.after);
    if (w.state === 'late' && (!race || race.date <= today(d))) try { await putOn(d, w, w.ok!); on++; continue; } catch (e) { console.error(`late helmet ${w.car} failed`, e); if (e instanceof Say && /race seat|any more/.test(e.message)) { old.push(k.key); await tell(d, w, `Your helmet didn't go on the car: ${plainly(e)}`); continue; } }
    if (d.now().getTime() - k.uploaded.getTime() > 21 * DAY) old.push(k.key); else used.push(helmetZip(w.version), ...w.helmet, ...(w.shots ?? []));
  }
  return { on, used, old };
}
