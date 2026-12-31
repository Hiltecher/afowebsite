// A driver's own helmet in the browser: finding it in what he drops, and putting it into a skin. The bot puts it into the real one the same way (contracts-bot/src/helmets.ts).
import { askFor, fileFor, FILES, iniBytes, iniText, modelIn, paintProblem, SHAPES } from '../lib/helmet-file';
import type { Car } from '../lib/garage';
import { ending, header } from '../lib/pack';
import { rootOf } from '../lib/skin';
import { pressed, readZip, type Item, type Skin } from './skin-files';

export type Lid = { bytes: Uint8Array; model: string };
const low = (x: Item) => x.path.slice(x.path.lastIndexOf('/') + 1).toLowerCase();

/** The skin with this helmet on its driver. */
export async function put(skin: Skin, lid: Lid, league: Car['league']): Promise<Skin> {
  const want = fileFor(lid.model), ini = skin.files.find((f) => f.path.toLowerCase() === 'ext_config.ini'), text = askFor(ini ? iniText(await ini.bytes()) : '', lid.model, league);
  const add = (path: string, b: Uint8Array): Item => ({ path, bytes: async () => b });
  return { ...skin, files: [...skin.files.filter((f) => f.path.toLowerCase() !== want && !(text !== null && f === ini)), add(want, lid.bytes), ...(text !== null ? [add(ini?.path ?? 'ext_config.ini', iniBytes(text))] : [])] };
}
/** Which shape a skin's helmet has. */
export const shapeOf = async (skin: Skin) => { const f = skin.files.find((f) => f.path.toLowerCase() === 'ext_config.ini'); return modelIn(f ? iniText(await f.bytes()) : ''); };

/** The helmet in what he dropped: a paint file, or a skin (a .zip or its folder) with one in it. `sure`: the file's name or the skin says which shape it is for. */
export async function find(items: Item[]): Promise<Lid & { sure: boolean }> {
  let all = items;
  for (const x of items) if (/\.zip$/i.test(x.path)) all = [...all, ...await readZip(new Blob([(await x.bytes()) as BlobPart])).catch(() => { throw new Error("That .zip couldn't be opened. Unzip it and choose the helmet file."); })];
  if (all.some((x) => /\.(rar|7z)$/i.test(x.path))) throw new Error("This page can't open .rar or .7z files. Unpack it first, then choose the helmet file.");
  if (all.some((x) => /\.(psd|xcf|pdn)$/i.test(x.path)) && all.length === 1) throw new Error('That is the working file. Save the helmet as a .png or .dds and choose that one.');
  const ini = all.find((x) => low(x) === 'ext_config.ini'), named = all.filter((x) => FILES.includes(low(x)));
  const asked = ini && modelIn(iniText(await ini.bytes())), fits = named.find((x) => asked && low(x) === fileFor(asked)) ?? named[0], one = fits ?? (all.filter((x) => /\.(dds|png|jpe?g)$/i.test(x.path)).length === 1 ? all.find((x) => /\.(dds|png|jpe?g)$/i.test(x.path)) : undefined);
  // The helmets of a paid mod have a layout of their own. Whoever doesn't have that mod can't see them.
  if (!fits && all.some((x) => /^helmet_202\d.*\.(dds|png|jpe?g)$/.test(low(x)))) throw new Error("This helmet is painted for ACSPRH V2, a paid mod, so drivers without it can't see it. Paint it on the Bell template (helmet_2019.dds) or the RSS one (rss_helmet.dds) and send that.");
  if (!one) throw new Error(all.length > 1 ? "I can't tell which file is the helmet. Choose only that one. It's usually called rss_helmet.dds or helmet_2019.dds." : "That isn't a helmet file. It's a .dds, .png or .jpg.");
  const bytes = await one.bytes(), bad = paintProblem(bytes); if (bad) throw new Error(bad);
  return { bytes, model: asked && low(one) === fileFor(asked) ? asked : low(one) === FILES[1] ? SHAPES[1].model : SHAPES[0].model, sure: !!fits };
}

/** His helmet as a zip of its own, for that car. */
export async function packLid(lid: Lid, car: { car: string; folder: string }): Promise<{ blob: Blob; list: Uint8Array }> {
  const f = await pressed(rootOf(car.car, car.folder) + fileFor(lid.model), lid.bytes), head = header(f), list = header(f, 0);
  return { blob: new Blob([head as BlobPart, f.body, list as BlobPart, ending(1, list.length, head.length + f.packed) as BlobPart]), list };
}
/** A driver's own helmet as the bot keeps it. */
export const unpackLid = async (zip: Blob, model: string): Promise<Lid> => ({ bytes: await (await readZip(zip))[0].bytes(), model });
