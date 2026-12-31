// Driver signup rules: Steam IDs and nationalities. Pure functions, shared by the bot and the website.
// No car numbers here: they belong to a team's cars for the whole season, whoever drives them.
import { norm } from './contract-rules';

/** Public record (src/data/drivers.json). Steam IDs are not here: the repo is public, so the bot keeps those in KV. */
export type DriverRecord = { discordId: string; name: string; nation: string; since: string };
export type DriversDoc = { drivers: DriverRecord[]; [k: string]: unknown };
/** Someone in the entry list, with their Steam ID. */
export type SheetDriver = { name: string; guid: string };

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

/** Discord allows no more than this in a nickname. */
export const NAME_LENGTH = 32;
const SMALL = new Set(['van', 'von', 'de', 'der', 'den', 'di', 'da', 'del', 'la', 'le', 'dos', 'du', 'bin', 'al']);
/**
 * A driver's name as it should show everywhere: first and last name, letters only. null if it isn't one ("Tabon_208", "Speedy").
 * Typed all in small letters or all in capitals, it gets its capitals back. Otherwise the driver knows best how it is written.
 */
export function properName(typed: string): string | null {
  const name = typed.normalize('NFC').replace(/[’`´]/g, "'").replace(/\s+/g, ' ').trim(), words = name.split(' ');
  if (name.length > NAME_LENGTH || !words.every((w) => /^['\p{L}][\p{L}\p{M}'.-]*$/u.test(w))) return null;
  if (words.filter((w) => (w.match(/\p{L}/gu) ?? []).length >= 2).length < 2) return null;
  if (name !== name.toLowerCase() && name !== name.toUpperCase()) return name;
  return words.map((w, i) => { const l = w.toLowerCase(); return i > 0 && i < words.length - 1 && (SMALL.has(l) || l === "'t") ? l : l.replace(/(^|[-'])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase()); }).join(' ');
}
