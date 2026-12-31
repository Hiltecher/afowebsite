// Who started which round, per league, from the Results tabs of the live workbook. Used by the Joao Contracts bot
// for the 5-round League 1 limit (rulebook 3.9.3). A position or "DNF" in any race column of a round counts as a
// start; a blank cell does not. Qualifying-only appearances are not in the Results tab, so the board adds those by hand.
// Self-contained (no import from sheet.ts) so the Worker bundle stays small and free of Node APIs. The parsing
// mirrors parseCsv / resultTable in sheet.ts: keep the two in step if the Results tab layout changes.
import type { League, Start } from './contract-rules';

const SHEET_ID = '1OW82UbQovJ-DF8Gfc730uNKFx8AicFDFJ4iBG5gQqXE';
const GID = { l1Results: 402206116, l2Results: 2114979326 } as const;

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** Results-tab layout: a DRIVER header row with "R1 Bahrain" style round headers (sprint rounds span two columns), a session row, then driver rows. */
export function resultTable(rows: string[][]) {
  const h = rows.findIndex((r) => r[0]?.trim() === 'DRIVER');
  if (h < 0) return null;
  const header = rows[h], sessions = rows[h + 1] ?? [];
  let end = 2;
  while (sessions[end]?.trim()) end++;
  const groups: { round: number; cols: number[] }[] = [];
  for (let i = 2; i < end; i++) {
    const m = header[i]?.trim().match(/^R(\d+)\b/);
    if (m) groups.push({ round: +m[1], cols: [i] });
    else if (groups.length) groups[groups.length - 1].cols.push(i);
  }
  return { groups, body: rows.slice(h + 2).filter((r) => r[0]?.trim()) };
}

export function startsFromResults(rows: string[][], league: League): Start[] {
  const RT = resultTable(rows);
  if (!RT) return [];
  const out: Start[] = [];
  for (const row of RT.body) {
    for (const g of RT.groups) {
      if (g.cols.some((i) => row[i]?.trim())) out.push({ league, round: g.round, driver: row[0].trim() });
    }
  }
  return out;
}

export const resultsCsvUrl = (league: League) =>
  `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${league === 'L1' ? GID.l1Results : GID.l2Results}`;

/** Both leagues' starts, or null if either tab can't be read in time. Google is slow now and then, so a tab that fails is asked for once more, within the same time. */
export async function loadStarts(fetcher: typeof fetch = fetch, timeoutMs = 5000): Promise<Start[] | null> {
  try {
    const by = Date.now() + timeoutMs;
    const once = async (league: League, ms: number) => {
      const res = await fetcher(resultsCsvUrl(league), { signal: AbortSignal.timeout(ms) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return startsFromResults(parseCsv(await res.text()), league);
    };
    const get = (league: League) => once(league, Math.round(timeoutMs / 2)).catch((e) => { const left = by - Date.now(); if (left < 200) throw e; return once(league, left); });
    const [l1, l2] = await Promise.all([get('L1'), get('L2')]);
    return [...l1, ...l2];
  } catch (e) {
    console.error('[starts] could not read the Results tabs', e);
    return null;
  }
}
