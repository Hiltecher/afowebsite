// Driver signup rules: Steam IDs, car numbers and nationalities. Pure functions, shared by the bot and the website.
import { norm, samePerson } from './contract-rules';

/** Public record (src/data/drivers.json). Steam IDs are not here: the repo is public, so the bot keeps those in KV. */
export type DriverRecord = { discordId: string; name: string; number: number | null; nation: string; since: string };
export type DriversDoc = { drivers: DriverRecord[]; [k: string]: unknown };
/** Someone in the entry sheets: used for numbers already in use and known Steam IDs. */
export type SheetDriver = { name: string; number: string; guid: string };

const STEAM_BASE = 76561197960265728n;
export const isSteam64 = (s: string) => /^7656119\d{10}$/.test(s);

/** Read whatever people paste: a Steam64 ID, a profile link, or a friend code. `vanity` needs a lookup. */
export function parseSteam(text: string): { id: string } | { vanity: string } | { error: string } {
  const t = text.trim();
  const whole = t.match(/(?<!\d)7656119\d{10}(?!\d)/);
  if (whole) return { id: whole[0] };
  const custom = t.match(/steamcommunity\.com\/id\/([\w-]+)/i);
  if (custom) return { vanity: custom[1] };
  const digits = t.replace(/[\s-]/g, '');
  if (/^7656\d+$/.test(digits)) return { error: `That Steam ID has ${digits.length} digits, but it should have 17. Copy it again, or paste your Steam profile link.` };
  if (/^\d{5,10}$/.test(digits)) return { id: String(STEAM_BASE + BigInt(digits)) }; // friend code
  return { error: "I couldn't read that Steam ID. Paste your Steam profile link, your friend code, or the 17-digit ID that starts with 7656." };
}

export const MAX_NUMBER = 999;
/** Number choices in order: "7 or 5", "14, 11, 09", "1st choice 26, 2nd choice 27". */
export function parseNumbers(text: string): number[] {
  const clean = text.replace(/\b\d+\s*(st|nd|rd|th)\b/gi, ' ').replace(/(^|\s)\d[.)]\s+/g, ' ');
  return [...new Set((clean.match(/\d+/g) ?? []).map(Number).filter((n) => n >= 1 && n <= MAX_NUMBER))];
}

type Me = { discordId: string; name: string; steam: string };
/** Who else has a number, in either league. Null if it's free (or already mine). */
export function holder(n: number, me: Me, drivers: DriverRecord[], sheet: SheetDriver[]): string | null {
  const isMe = (d: SheetDriver) => (!!d.guid && d.guid === me.steam) || samePerson({ driver: d.name }, { driver: me.name });
  // A few numbers are used in both leagues from before this check: whoever has one keeps it.
  if (drivers.some((d) => d.number === n && d.discordId === me.discordId) || sheet.some((d) => d.number !== '' && Number(d.number) === n && isMe(d))) return null;
  const rec = drivers.find((d) => d.number === n);
  if (rec) return rec.name;
  return sheet.find((d) => d.number !== '' && Number(d.number) === n)?.name ?? null;
}
export function freeNumbers(drivers: DriverRecord[], sheet: SheetDriver[], upTo = 99) {
  const used = new Set([...drivers.map((d) => d.number), ...sheet.filter((d) => d.number).map((d) => Number(d.number))]);
  return Array.from({ length: upTo }, (_, k) => k + 1).filter((n) => !used.has(n));
}

// ---------- Nationalities ----------
const HOME: Record<string, string> = { england: 'gb-eng', english: 'gb-eng', scotland: 'gb-sct', scottish: 'gb-sct', wales: 'gb-wls', welsh: 'gb-wls' };
const ALSO: Record<string, string> = {
  uk: 'gb', britain: 'gb', 'great britain': 'gb', british: 'gb', 'england britain': 'gb', usa: 'us', america: 'us', american: 'us', 'united states of america': 'us', 'the united states': 'us',
  turkey: 'tr', turkish: 'tr', turkiye: 'tr', holland: 'nl', dutch: 'nl', 'the netherlands': 'nl', czech: 'cz', 'czech republic': 'cz', korea: 'kr', 'south korea': 'kr', korean: 'kr', uae: 'ae', bosnia: 'ba',
  italian: 'it', german: 'de', french: 'fr', spanish: 'es', portuguese: 'pt', polish: 'pl', lithuanian: 'lt', romanian: 'ro', greek: 'gr', austrian: 'at', swiss: 'ch', belgian: 'be', danish: 'dk', swedish: 'se',
  norwegian: 'no', finnish: 'fi', irish: 'ie', canadian: 'ca', mexican: 'mx', brazilian: 'br', argentinian: 'ar', argentine: 'ar', chilean: 'cl', colombian: 'co', dominican: 'do', australian: 'au', 'new zealander': 'nz',
  japanese: 'jp', chinese: 'cn', vietnamese: 'vn', filipino: 'ph', indian: 'in', saudi: 'sa', russian: 'ru', ukrainian: 'ua', serbian: 'rs', montenegrin: 'me', croatian: 'hr', slovak: 'sk', slovakian: 'sk', slovenian: 'si', hungarian: 'hu', bulgarian: 'bg',
};
let names: Map<string, string> | null = null;
function byName() {
  if (names) return names;
  names = new Map();
  const dn = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
  for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
    const code = String.fromCharCode(a, b);
    if (['EU', 'EZ', 'UN', 'XA', 'XB', 'ZZ', 'UK'].includes(code)) continue;
    if (Intl.getCanonicalLocales(`und-${code}`)[0] !== `und-${code}`) continue; // retired codes, such as VD, now Vietnam's VN
    const n = dn.of(code);
    if (n && !names.has(norm(n))) names.set(norm(n), code.toLowerCase());
  }
  return names;
}
/** "Italy", "Italian", "it", "🇮🇹" or ":flag_it:" to a code such as "it" or "gb-sct". Null if not recognised. */
export function parseNation(text: string): string | null {
  const flags = [...text].map((c) => c.codePointAt(0)!).filter((c) => c >= 0x1f1e6 && c <= 0x1f1ff).map((c) => String.fromCharCode(c - 0x1f1e6 + 97)).join('');
  const tags = [...text].map((c) => c.codePointAt(0)!).filter((c) => c >= 0xe0061 && c <= 0xe007a).map((c) => String.fromCharCode(c - 0xe0000)).join('');
  if (/^gb(eng|sct|wls)$/.test(tags)) return `gb-${tags.slice(2)}`;
  const known = new Set(byName().values());
  if (flags.length >= 2 && known.has(flags.slice(0, 2))) return flags.slice(0, 2);
  const t = norm(text.replace(/:flag_(\w\w):/i, '$1').replace(/:(england|scotland|wales):/i, '$1'));
  return HOME[t] ?? ALSO[t] ?? byName().get(t) ?? (/^[a-z]{2}$/.test(t) && known.has(t) ? t : null);
}
export function flagOf(nation: string): string {
  if (nation.startsWith('gb-')) return `\u{1F3F4}${[...`gb${nation.slice(3)}`].map((c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join('')}\u{E007F}`;
  return /^[a-z]{2}$/.test(nation) ? [...nation].map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 97)).join('') : '';
}
