// Driver Roster tab (name, Steam ID, car number) for the bot's /entrylist. Worker-safe: no Node APIs.
import { parseCsv } from './starts';
import type { SheetDriver } from './driver-rules';

export type RosterEntry = { name: string; guid: string; number: string; league: string; team: string };
const URL_ = 'https://docs.google.com/spreadsheets/d/1OW82UbQovJ-DF8Gfc730uNKFx8AicFDFJ4iBG5gQqXE/export?format=csv&gid=88425858';

export function rosterFromRows(rows: string[][]): RosterEntry[] {
  const h = rows.findIndex((r) => r[0]?.trim() === 'DRIVER');
  if (h < 0) return [];
  const head = rows[h].map((c) => c.trim());
  const at = (r: string[], k: string) => r[head.indexOf(k)]?.trim() ?? '';
  return rows.slice(h + 1).filter((r) => r[0]?.trim())
    .map((r) => ({ name: at(r, 'DRIVER'), guid: at(r, 'GUID'), number: at(r, 'CAR #'), league: at(r, 'LEAGUE'), team: at(r, 'TEAM') }));
}

/** The roster, or null if the tab can't be read. */
export async function loadRoster(fetcher: typeof fetch = fetch, timeoutMs = 5000): Promise<RosterEntry[] | null> {
  try {
    const res = await fetcher(URL_, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const out = rosterFromRows(parseCsv(await res.text()));
    return out.length ? out : null;
  } catch (e) {
    console.error('[roster] could not read the Driver Roster tab', e);
    return null;
  }
}

const ENTRY_URLS = [482645064, 64158555].map((g) => `https://docs.google.com/spreadsheets/d/1Y8FivjMrGyKsdcXpnfoearUAtoFw2CF16WQkkzLlt0w/export?format=csv&gid=${g}`);
/** Drivers in an entry-list tab. A Steam ID always follows its driver's name; race drivers have their number two cells before it. */
export function entriesFromRows(rows: string[][]): SheetDriver[] {
  const out: SheetDriver[] = [];
  for (const r of rows) r.forEach((c, k) => {
    if (k > 0 && /^7656\d{13}$/.test(c.trim()) && r[k - 1]?.trim()) out.push({ name: r[k - 1].trim(), guid: c.trim(), number: k === 6 && /^\d+$/.test(r[3]?.trim() ?? '') ? r[3].trim() : '' });
  });
  return out;
}
/** Everyone in the Driver Roster and both entry-list tabs, or null if any can't be read (a number might then look free when it isn't). */
export async function loadEntries(fetcher: typeof fetch = fetch, timeoutMs = 6000): Promise<SheetDriver[] | null> {
  try {
    const [roster, ...tabs] = await Promise.all([loadRoster(fetcher, timeoutMs), ...ENTRY_URLS.map(async (u) => {
      const res = await fetcher(u, { signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return entriesFromRows(parseCsv(await res.text()));
    })]);
    if (!roster || tabs.some((t) => !t.length)) return null;
    // The entry list is the newer source, so a number there replaces an old one in the roster.
    const list = tabs.flat(), current = new Set(list.filter((x) => x.number).map((x) => x.guid));
    return [...list, ...roster.map((r) => ({ name: r.name, guid: r.guid, number: current.has(r.guid) ? '' : r.number }))];
  } catch (e) {
    console.error('[roster] could not read the entry list', e);
    return null;
  }
}
