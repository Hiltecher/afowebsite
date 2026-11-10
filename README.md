# Assetto Formula Open (AFO) website

The league site for Assetto Formula Open: standings, calendar, results, drivers, teams, ELO ratings and the trophy room.
Built with [Astro](https://astro.build) and Tailwind, deployed on Cloudflare Pages at https://afoleague.uk.

## How the data works

The site is **static**. At build time it reads two Google Sheets as CSV (no API key; both must stay shared so "anyone with the link can view") and turns them into pages. Nothing updates until the site is rebuilt.

| Source | Used for | Code |
|---|---|---|
| Standings + Library workbook (`1OW82UbQovJ-DF8Gfc730uNKFx8AicFDFJ4iBG5gQqXE`) | Standings, constructors, results, points scale, ELO, rosters, past champions | `src/lib/sheet.ts` (tab ids in the `GID` map) |
| Season 5 entry-list workbook (`1Y8FivjMrGyKsdcXpnfoearUAtoFw2CF16WQkkzLlt0w`) | Car numbers, flags, team nationality (matched to drivers by Steam ID) | `getEntries()` in `src/lib/sheet.ts` |
| `src/data/season5.json` | Calendar, session times, team colours, Discord and YouTube links, sample fallback data | `src/lib/season.ts` |
| `src/data/teams.json` | Team logos only (matched by team-name slug) | `src/lib/profiles.ts` |

Loaders (`src/lib/sheet.ts`) return `null` when a tab cannot be read; pages then fall back to sample data or an "not available" message. `src/lib/live.ts` builds the homepage data, `src/lib/profiles.ts` builds driver and team profiles.

### When the sheet layout changes

Loaders find tables by their header row (`POS`, `DRIVER`, `RANK`, ...), not by position, so adding rows or columns is fine. Renaming or removing a header is what breaks things.

Set the build variable **`SHEET_STRICT=1`** (done on the Cloudflare Pages production build) so any failed or malformed tab fails the build instead of quietly publishing sample data. Cloudflare keeps serving the last good deploy when a build fails. Local builds stay lenient so you can work offline.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Install dependencies (Node 22, see `.node-version`) |
| `npm run dev` | Dev server at http://localhost:4321 |
| `npm run build` | Production build to `dist/` |
| `npm test` | Unit tests for the sheet parsers and helpers (`tests/`) |

## Deploying

Pushing to `main` deploys to Cloudflare Pages (build command `npm run build`, output `dist`). Other branches get preview URLs. Because data is read at build time, new results appear after the next deploy; a scheduled rebuild (Pages deploy hook called from a GitHub Action) is the intended way to keep it current.

## Editing content

- **Calendar, session times, team colours:** `src/data/season5.json`.
- **News articles:** Markdown files in `src/pages/news/` (title, pubDate, author, summary in the front matter). The folder is empty on purpose: the Pit Wall, the news page and the hero's race-control list all show an empty state until articles exist, and a Discord bot integration is planned to fill it.
- **Team logos:** drop the image in `public/` and add `"logo": "/FILE.png"` for the team in `src/data/teams.json`.
- **Drivers, teams, numbers, flags:** edit the workbooks, not the repo.

## Brand

Red, white and black. League 1 is red, League 2 is `#00ffb7`, gold is reserved for trophies. Tokens live in `src/styles/global.css`.
