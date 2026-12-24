// Runs the site on a made-up season, for working without the Google Sheet. Nothing in the site refers to it:
//   NODE_OPTIONS="--import ./scripts/demo-sheet.mjs" npx astro dev      DEMO_ROUNDS=9 sets how many rounds have been run (0 to 10, default 6)
// Seasons 1 to 4 and the ELO tab are filled in too (DEMO_PAST=0 leaves them out).
// It answers the site's requests for the workbook itself, and refuses to run on Cloudflare, so it can't end up on the live site.
import { readFileSync } from 'node:fs';
import { withPast } from '../tests/fixtures/archive.mjs';
import { workbook } from '../tests/fixtures/workbook.mjs';

if (process.env.CF_PAGES || process.env.SHEET_STRICT) throw new Error('scripts/demo-sheet.mjs is for local use only');
const gids = Object.fromEntries([.../const GID = \{([\s\S]*?)\}/.exec(readFileSync(new URL('../src/lib/sheet.ts', import.meta.url), 'utf8'))[1].matchAll(/(\w+): (\d+)/g)].map((m) => [m[2], m[1]]));
const season = workbook({ rounds: Number(process.env.DEMO_ROUNDS ?? 6) }), book = process.env.DEMO_PAST === '0' ? season : withPast(season), real = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  const u = String(url?.url ?? url);
  if (!u.startsWith('https://docs.google.com/spreadsheets/')) return real(url, opts);
  const csv = book[gids[/gid=(\d+)/.exec(u)?.[1]]];
  return csv ? new Response(csv) : new Response('', { status: 404 });
};
