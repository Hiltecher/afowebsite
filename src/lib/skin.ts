// What makes a skin zip acceptable. Shared by the upload page (which builds the zip) and the bot (which checks it again).
import { entries, type Entry } from './pack';

export const CARS = { L1: 'rss_formula_rss_3_v6_2026', L2: 'rss_formula_rss_4_2024' } as const;
export const MAX_ZIP = 200_000_000, MAX_FILES = 400, MAX_PICTURE = 1_500_000;
/** Stop well inside Cloudflare's 10 GB free storage. */
export const MAX_STORED = 9_000_000_000;
/** Only what a skin is made of. Programs and scripts are never passed on to drivers. */
export const ALLOWED = ['dds', 'png', 'jpg', 'jpeg', 'json', 'ini', 'kn5', 'txt'];
/** Working files and Windows leftovers, dropped without a word. */
export const JUNK = /(^|\/)(thumbs\.db|desktop\.ini|\.ds_store|__macosx(\/.*)?)$|\.(psd|xcf|pdn|bak|ai|afphoto|zip|rar|7z)$/i;
export const ext = (n: string) => n.slice(n.lastIndexOf('.') + 1).toLowerCase();
export const slug = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
export const rootOf = (car: string, folder: string) => `content/cars/${car}/skins/${folder}/`;

/** A skin's version: changes when any file in it does. */
export async function versionOf(list: Pick<Entry, 'name' | 'crc' | 'size'>[]): Promise<string> {
  const text = list.map((e) => `${e.name}|${e.crc}|${e.size}`).sort().join('\n');
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...hash.slice(0, 4)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Why a zip can't be used as this car's skin, or null if it's fine. */
export function problem(list: Uint8Array, zipSize: number, car: string, folder: string, needPicture = true): string | null {
  const es = entries(list), root = rootOf(car, folder), names = es.map((e) => e.name);
  if (zipSize > MAX_ZIP) return `That skin is ${Math.round(zipSize / 1e6)} MB zipped. The limit is ${MAX_ZIP / 1e6} MB.`;
  if (!es.length) return 'That skin is empty.';
  if (es.length > MAX_FILES) return `That skin has ${es.length} files. The limit is ${MAX_FILES}.`;
  if (names.some((n) => !n.startsWith(root) || n.includes('..') || n.includes('\\') || n.endsWith('/'))) return 'The files in that zip are not laid out as they should be.';
  if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return 'That zip has the same file twice.';
  const odd = names.find((n) => !ALLOWED.includes(ext(n)));
  if (odd) return `Skins can't include ${odd.slice(root.length)}.`;
  if (!names.some((n) => ext(n) === 'dds')) return 'There are no textures (.dds files) in that skin.';
  for (const f of ['ui_skin.json', ...(needPicture ? ['preview.jpg'] : [])]) if (!names.includes(root + f)) return `That skin has no ${f}.`;
  return null;
}
