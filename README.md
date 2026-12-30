# Assetto Formula Open (AFO) website

The league site for Assetto Formula Open: standings, calendar, results, drivers, teams, ELO ratings, the trophy room, league history and the Pit Wall news.
Built with [Astro](https://astro.build) and Tailwind, deployed on Cloudflare Pages at https://afoleague.uk.

## How it works

The site is **static**. Nothing is fetched while a visitor browses (apart from the race countdown, which runs in their browser). At **build time** it reads three sources and turns them into pages. New data appears when the site is rebuilt.

| Source | Used for | Code |
|---|---|---|
| Standings + Library workbook (Google Sheet `1OW82UbQovJ-DF8Gfc730uNKFx8AicFDFJ4iBG5gQqXE`) | Standings, constructors, results, points scale, ELO, rosters, past champions, the Season 1-4 archives | `src/lib/sheet.ts` (tab ids in the `GID` map) |
| Season 5 entry-list workbook (Google Sheet `1Y8FivjMrGyKsdcXpnfoearUAtoFw2CF16WQkkzLlt0w`) | Car numbers, flags, team nationality (matched to drivers by Steam ID) | `getEntries()` in `src/lib/sheet.ts` |
| Discord news channel | The Pit Wall (news list, articles, home page strip) | `src/lib/news.ts`, `src/lib/discordmd.ts` |
| Files in `src/data/` | Calendar, session times, team colours, renames, logos, written stories, contracts | see "Editing content" |

Both sheets must stay shared as "anyone with the link can view": the site reads them as CSV with no API key.

Code map: `src/lib/live.ts` builds the home page data, `src/lib/profiles.ts` the driver and team profiles, `src/lib/history.ts` the History section.

### What is automatic

- Standings, results, ELO, champions, trophies, driver pages and team pages all update from the sheet.
- **Team stories** (`/teams/<team>`): a written story for teams with more than 8 races on record, plus a live "After round N..." line and a season-by-season finishes strip. Teams below the threshold get a generated one-line intro.
- **History** (`/history`): season records, former teams and legends. Legends are chosen by rule (`LEGEND` in `src/lib/history.ts`): a driver with a title, 5+ wins or 10+ podiums; a team with a constructors' title, 5+ wins or 2+ top-three seasons. Anyone who qualifies appears automatically.
- **Line-ups**: once two of a team's drivers have started a race this season, drivers who haven't started are hidden until they do.
- **ELO movement** (`/elo`): the arrows show each driver's rank change over the latest round, for drivers who raced in it. The sheet keeps no rank history, so `src/lib/elo.ts` replays every race from the sheet's own tabs using the method described on the ELO tab, and `src/lib/eloMove.ts` only uses the result if the replay first reproduces the sheet's ratings for every driver. If the ELO tab is stale, a new same-person alias isn't in `ALIAS` in `src/lib/elo.ts`, or the method changes, the arrows are hidden and the build log says `[elo] movement hidden`.
- **Renamed teams** keep their history through `teamAliases` in `src/data/season5.json`.

### What is still manual

- A written story for a team that has just passed 8 races (`src/data/teamBios.json`), and stories for new legends (`src/data/legends.json`; legends without one get a generated summary).
- The calendar, team colours, renames and aliases (`src/data/season5.json`), and team logos.
- Season rollover: see the checklist below.

## News from Discord

Stories come from the news channel. The loader (`getNews()` in `src/lib/news.ts`) calls Discord's REST API with a read-only bot at build time, so there is no bot to keep running.

- Only posts written by members with the **Media** role are published. The role is checked per author.
- Custom and standard emoji, pings (`@user`, `@role`, `#channel`, `@everyone`) and credit lines that were only a ping are removed from the title and the text. Bold, lists, links and images are kept. The first line is the headline.
- Images are downloaded into the build (Discord's image links expire), saved under `public/news-media/` (git-ignored) and copied into the site at the end of the build.
- Edits and deletions in Discord show up on the next build.
- The loader reads the 50 most recent messages. Older posts drop off once more than that have been posted.
- If the Discord variables are missing, news is simply switched off and the build still succeeds. If Discord is configured but the call fails, `SHEET_STRICT=1` fails the build.

Variables (a local `.env` file, and Cloudflare Pages build variables for production; the token is a secret):

```
DISCORD_TOKEN=            # bot token. Never commit it.
DISCORD_GUILD_ID=         # the AFO server
DISCORD_NEWS_CHANNEL_ID=  # channel to read
DISCORD_MEDIA_ROLE_ID=    # only posts by this role are published
```

The bot needs View Channel and Read Message History on the news channel, and the **Message Content Intent** switched on in the Discord Developer Portal. To try the feature without Discord, run with `NEWS_MOCK=1` (it serves `tests/fixtures/discord.json`).

## AFO Wrapped

`/wrapped` asks "Which driver are you?" and gives everyone who raced in 2026 a present in their team's colours. It unwraps into their year in Christmas scenes, with a card to save or share. The drawings are small components in `src/components/wrapped/`. The home page banner is `<Wrapped />` in `src/pages/index.astro`: delete that line to take it down, and the pages keep working.

- Results, rivals, team-mates and points come from the sheet, so they update with it. ELO is left out if the replay stops matching the sheet.
- Laps, hours, poles, fastest laps, laps led and closest finishes are in `src/data/wrapped-2026.json`, read once from the race servers on 24 December 2026. They cover sessions since 4 March, the oldest the servers still hold. The Sheet always wins: a charge or close finish only shows if the Sheet has the same drivers finishing in that place.
- `src/lib/wrapped.ts` does the counting, `src/lib/wrappedCopy.ts` the wording. For next year, change `YEAR` and `SEASONS`, add the seasons' circuits to `CIRCUIT`, and make a new data file.

## Title calculator

`/title-calculator` shows who can still win the drivers' and teams' titles in each league, what they need, and lets people pick the results to come and share them as a link. It runs from the sheet, so it moves on by itself when a round's results are in, and into a new season with the rest of the site.

- **Points** start from the Standings and Constructors totals (penalties included). Picked races add the Points tab's scale on top. Which rounds are left, and whether each is a feature or two sprints, comes from the Results tab's column headers, so those need to be there from the start of the season. A calendar round with no column counts at the most it could be worth and can't be picked yet.
- **Order:** points, then most race wins that season in that league, sprints included. Teams use their drivers' wins for that team. If wins are level too, the page says so and names nobody.
- **Who can be picked, and for which team:** the lineup if it's in, then a deal for that round, then the season's contract, then the sheet. League 1 mains can't be picked in League 2, nor anyone banned or on Sparks Law leave that round.
- **"Champion" and "Can't win" are exact** on points and wins, and hold whatever the results. While a round is half typed in, neither is shown.
- **Code:** `src/lib/title/title.ts` has the maths (pure), `data.ts` reads the sheet, `link.ts` the address, `words.ts` and `view.ts` the page. `tests/title.test.ts` checks the maths against every possible result of small seasons.
- **To work on it without the sheet:** `NODE_OPTIONS="--import ./scripts/demo-sheet.mjs" npx astro dev` runs the whole site on an invented season (`DEMO_ROUNDS=9` picks how far in). It won't run on Cloudflare.

## Race Centre (live timing)

`/race-centre` shows the next round and its lineups, and switches to live timing by itself while anyone is on a race server: tower, track map, gaps, sectors, tyres, and a card for the driver you tap. After a race the order stays up, marked unofficial, until the Sheet has that round.

- **Where it comes from.** The bot's Worker holds one live hub (`contracts-bot/src/live.ts`, a Durable Object, free plan). It logs in to both race servers with the bot's account (`SERVER_USERNAME`, `SERVER_PASSWORD`), listens to the same live feed as Emperor's own timing page (`/api/race-control`), and passes an update a second to everyone watching. However many people watch, each race server sees one connection. Outside race nights it hangs up a minute after the last viewer leaves, and only answers pages on afoleague.uk and its previews.
- **What leaves the hub** is decided in `src/lib/racecentre/feed.ts`. Steam IDs, chat and pings never do.
- **Race gaps** are worked out from the cars: how long ago the car ahead was where you are now. **The map** draws itself from cars on track, so a new circuit needs one lap by anyone before it appears.
- **Up or down on the own best lap** (qualifying and practice) is timed from the car itself, against that driver's own best lap at the same point of the track. It needs the full feed, and somebody watching when the best lap was driven. Nothing shows on out laps, in the pits, or past ten seconds. Emperor sends deltas too, but not what their sign means, so they aren't used.
- **The 107% line** (qualifying and practice) is the fastest best lap in the timing times 1.07. Drivers over it, or with no time yet, are below the line. With everyone inside it stays under the last driver.
- **Places since the start, stops, and laps since the last stop** (races) come from what the hub saw (`src/lib/racecentre/note.ts`). The starting order is read off the grid while the cars stand still, so the bot's five-minute job keeps the hub listening on race nights, from 15 minutes before League 1 qualifying until 3½ hours after it, whether anyone is watching or not. On any other day somebody has to have the page open before the lights go out. A stop counts when the car stands still in the pits for two seconds, not when it drives through. On the official feed only a change of tyre proves a stop. Anything not seen for certain stays blank. The hub keeps these through a nap or a restart.
- **Names, numbers, colours and helmets** come from the site's own data. The server's spelling is only used for guests.
- **To look at it without a race:** open a preview with `/race-centre?demo=race`, `qualifying`, `practice`, `official` or `empty`. The demo doesn't run on afoleague.uk.
- `liveUrl` in `src/data/season5.json` is the hub's address. Empty it to take the Race Centre out of the menu. The menu link turns red from half an hour before League 1 qualifying until League 2's race is over.
- Emperor's live feed isn't a documented API, so an update on their side could change it. Results and points still come from the Sheet.

## Stream overlays

`/overlay` has the links for OBS and a preview; it is not in the menu. `/overlay/grid/?league=1` (or `2`) is the starting grid: a page of 1920 by 1080 that plays each time OBS shows the source, and is see-through before and after. Title, two drivers at a time from the back of the grid to the front, with the cars from above running down the middle, pole on its own, then the whole grid.

- **The order** is qualifying, remembered by the live hub (`src/lib/racecentre/quali.ts`). It follows the session while it runs ("Provisional grid") and stands still from the moment the server moves on, so the race, a reversed grid or somebody leaving can't change it. Only a new qualifying in which somebody sets a time replaces it. Results older than 12 hours are not shown. Grid penalties are not in it.
- **Who wears and drives what** is put together when the site is built (`src/lib/overlay/data.ts`) and matched in the browser (`grid.ts`): the team comes from the race server, so a reserve gets the right suit and car.
- **The drivers move.** Each helmet has one of eight movements and a second one for when the driver beside him has the same, so two on screen never move alike. They are taken from clips Mano filmed of himself. A movement is a film of about two seconds, his body and his helmet apart (`public/overlay/move`), put together frame by frame in the browser before he comes on (`src/scripts/overlay/film.ts`). A film is named after the suit or helmet picture it belongs to, so a new one has none and shows as a still picture until it is filmed: the movements are written as moments in time in `scripts/cars/driver/moves/`, `anim.py` renders them (only again if the driver model or a movement changes), `films.py` dresses them. The rendering can run on a PC with a graphics card (`scripts/cars/driver/pc`): `job.py` turns a movement into a list of numbers, the PC renders it, and `dress.py` reads the frames it packs.
- Options: `row` (seconds per row), `board` (seconds the whole grid stays), `view=board`, `demo`.

`/overlay/intro/?league=1` is the race intro for the commentators to talk over, about 80 seconds: title, a globe with the season's tracks that turns to tonight's, that track in 3D (one lap, its three sectors, the DRS zones in League 1), the season so far, stats, both championships, the title fight and tonight's times. It is drawn when the site is built, from the sheet (`src/lib/overlay/intro.ts`, tested), and always for the next round. A part with nothing true to say is left out, and the title fight waits while a round's results are still being typed in. Options: `pace` (for the parts after the track), `scene`.

- **The globe** (`src/scripts/overlay/globe.ts`) needs `at` and `on` for the track in `src/data/track-facts.json`. The map is `src/data/world.json`, made by `scripts/tracks/world.py`.
- **The 3D track** (`src/scripts/overlay/track.ts`) is drawn from `src/data/track-3d.json`, which `scripts/tracks/lines.py` reads out of the game's track folders: the road with its heights, sector lines, DRS zones, trees. Only lines and numbers are kept, nothing of the track's model. A new track needs one line in that script; until then, or on a computer without WebGL, the flat map stands in.

Overlays have to run in the browser inside OBS, which was Chrome 103 up to OBS 30. A test keeps newer CSS out of them.

## The Motorhome

The drivers' own area at `/motorhome`, and the team bosses'. The switch is `mode` in `src/data/hub.json`: `off` (nothing exists), `hidden` (administrators only, in a test book that never counts, and nobody else gets a message) or `open` (in the menu, for every member). Going from hidden to open starts with an empty book.

Four things live there, and each one ends somewhere else in the league. The rules are in `src/lib/hub/engine.ts` (no AI anywhere), the written questions and answers in `src/lib/hub/press.ts`.

- **Moves.** A driver tells team bosses, or everyone, that he is open to offers, or links himself with a team. The team's boss answers. Talks lead to the usual `/sign`; once that contract is in `contracts.json` the rumour shows as a done deal. Two weeks without an answer and it goes cold. Public ones show on `/transfers` and the driver's page. Who approached whom stays private.
- **Showman and sportsman** (`perks` in `hub.json`, rules in `src/lib/hub/fame.ts`). From 15 either way on the bar a driver is on a side. Showmen can start call-outs, jump in on quotes from their own league and get the one-on-one with Loose Wheelnut. Sportsmen earn belt challenges, can look for a seat in private, can walk away from a call-out without a story, and CCB News ask for their verdict and their driver of the day. In the middle there is nothing.
- **Trials.** Switched off (`trials` in `hub.json`) until each practice server has a spare car for whoever is on one: the servers only keep cars for the drivers in the lineups. A driver or a boss asks for one. While it is on, the bot reads that league's practice times every five minutes from the server's official web API. After ten laps the boss gets his best lap next to the team's own drivers'. The server doesn't say when a lap was driven, so his best time in that practice session counts even if it was set just before the trial.
- **Call-outs.** One per driver, league and round, until that league's qualifying. They show in the Race Centre and are always on offer as a head to head in Paddock Market. They are settled once results are final: an hour after reports close, and never while the round is `provisionalRound`. Two sprints: more races ahead, then the better finish. Each league has a belt that goes to whoever beats the holder; turning down two in a row costs the holder the belt.
- **Press pen.** Two questions after each round, picked by what the results show, for six days. Every answer has a tone, which moves the driver along the bar from sportsman to showman. The bar shows after three answers, and his pose on his driver page follows it at the next build. A driver can put an answer in his own words; administrators can take a quote, or only the answer to it, down under "What people have said", a link at the bottom of their Motorhome that only they see. Whoever said it is told. A driver who is named may answer back once.

**Private messages.** The bot tells people in Discord when something is waiting in their Motorhome: at most one message every six hours (`messageHours` in `hub.json`) with everything in it, except a call-out, which goes out at once. Whoever has been in his Motorhome since doesn't get it at all. A button under every message turns them off and on; so do `/messages`, which also works in the private chat with the bot, and a link at the bottom of the Motorhome. The bot can't read what people type, so there is no `!disable`. After changing `DM_COMMANDS` in `contracts-bot/src/messages.ts`, open `/setup` once.

**Paddock Talk** (`/paddock`, and "The feed" in the Motorhome) is what everybody sees of those answers: posts by six outlets the league made up, CCB News and AFO Sports among them. The outlets are invented, the quotes never are, and every place that shows a post says so.

- The bot only says what sort of story a quote is and whose turn it is (`src/lib/hub/desk.ts`). The posts are put together in the browser from public data alone (`feed.ts`), so the same data always gives the same feed. Nobody can post or comment, and there are no likes. Every post has its date and time, and a line shows where the new ones stop, by when that browser last opened the feed.
- A post is a headline and the facts around it (`src/lib/hub/wire.ts`). A ready-made answer has a headline of its own in `says.ts`, one per answer, that never says more than the answer does. Somebody's own words are quoted under "has spoken about ..." and never summed up. The facts are results, standings and contracts (`facts.ts`). The bot keeps them as they were on the day (`fact` documents), so an old post doesn't change when the table does. CCB News gets the whole story, the others one or two facts, Purple Sector makes a list of numbers, and Loose Wheelnut is the pundit with an opinion about them (`wheelnut.ts`, with its own rules at the top): on its own, or under every second or third story of somebody else. Who covers what, and the lines that aren't built from facts, are in `outlets.ts`.
- Swearing and slurs are stopped before they are posted (`clean.ts`): whoever wrote it is asked to change it. It is a word list in the languages of the grid, it sees through swapped letters and spaces, and names of drivers and teams are always fine. It can't tell when somebody is unkind in clean words, so taking a quote down stays.
- Call-outs, belts, rumours, offers, new team bosses and transfers are posts too, from 13 December 2026 on (`BEGAN` in `engine.ts`). Nothing is ever thrown away: the page starts with the newest 150 quotes and what happened around them, and asks for the pages before that when somebody scrolls on (`/hub/api/older`). A transfer never says why, or whose idea it was, and one that ended for a private reason isn't there at all.
- "What people have said" is for administrators: the words as they were said, and under them how the press told it. Taking a quote down also takes down the answers to it, the questions that repeat it and the messages with it in them. "Use plain wording" keeps the quote and drops everything written around it.

- The photos are the drivers' own suits and helmets (`src/lib/hub/art.ts`). The pose goes with the story (`src/lib/hub/poses.ts`): nobody cheers after a bad evening. Words from an old team come with that team's suit.

**The room.** Whoever signs in stands in his own motorhome, in his team's colours, and the things in it are the only menu: the red numbers on them say what is waiting, and no two things open the same. The pictures come from `scripts/cars/motorhome`, `src/lib/hub/things.ts` says what each thing opens, and without pictures it is a plain list.

**What kind of boss a team has** (from endless patience to ruthless) is at the top of the team's page, on `/teams`, on the Season 6 line-ups and under an approach in the Motorhome, once that boss has answered two questions.

Signing in lasts 14 days, in every tab of that browser; Discord is asked again every ten minutes whether he is still a member.

Who is who goes by Discord account only, never by name: drivers from the contracts and signups, bosses from `/manager`. A driver with no account on record can't take part. Everything is kept in a Durable Object (`contracts-bot/src/hub.ts`), nothing in this repo. The public address (`/hub/api/public`) holds names, teams and quotes, and no accounts.

**To try it:** on any preview, `/motorhome/?demo` runs the same rules in the browser with the real grid and invented accounts. A few drivers and bosses have already said something in it, so that the feed isn't empty (`src/scripts/hub-demo.ts`). What you do there shows on that preview's other pages in the same tab. It doesn't run on afoleague.uk.

## Contracts and transfers

`/transfers` lists every signing, release and role change this season, the rumour mill (moves the board hasn't ruled on), and every team's contracts. Team and driver pages show the same contracts. It all comes from **`src/data/contracts.json`**. The rules that both the site and the bot use are in `src/lib/contract-rules.ts`, and the numbers you can change (seat limits, Sparks Law settings, the team list) are in `src/data/contract-rules.json`.

The file is written by **Joao Contracts**, a Discord bot that runs as a Cloudflare Worker in `contracts-bot/`. Discord calls it over HTTP, so there is no bot process to keep online. Every approved move is a commit to `main`, so the site rebuilds itself and the git history is the audit trail.

### How a move works

1. A member with the **Manager** role runs `/sign` (or `/release`, `/move`) in Discord. The bot checks the rules first and refuses on the spot if the driver is still under contract elsewhere, the team's seats are full, the round has passed, and so on.
2. For a signing, the driver presses **Accept**. That is the proof of consent (rulebook 9.1) and the signing date (3.7.3).
3. An **administrator** presses **Approve**. It can't be the person who proposed the move or the driver in it. The bot checks the rules again against the latest file, adds Sparks Law gardening leave where it applies, and commits `contracts.json`. The site shows the move within a few minutes.

From step 1 until it is settled, a proposed signing shows as **Rumoured** on `/transfers` and the team and driver pages (`proposal` holds the bot's proposal id). Approval turns the rumour into the contract; a decline, rejection, withdrawal or 14 days without an answer removes it.

`/contract @driver` shows anyone a driver's contracts and their ids. `/ruling` (administrators only) confirms or voids a rumoured contract. `/eligibility` (board only) lists who sits out the next round under Sparks Law and every League 2 driver's League 1 round count; run it before each round.

### Rules the bot enforces (rulebook revised 21 Dec 2026)

- **Sparks Law (3.7), same league only.** After Round 3, a driver who broke a contract and signs for another team in the same league sits out the next round. One-offs and loans count too (3.7.4), and a one-off can't cover the banned round. Breaking means the driver asked to leave or it was mutual; the team letting him go, or a release clause whose condition was met, isn't a break (3.7.5). `/release` asks who is ending it and records it as `endedBy`. Only the driver's latest contract to end in that league counts, so hopping through the other league doesn't wash a break away (3.9.6), and a break already punished isn't punished twice.
- **Release clauses (3.7.6).** "Release clause" as the reason is refused unless the clause names a specific event; "Mutual agreement" or "any time" don't count.
- **One-offs (3.7.4).** No limit on how often a team uses the same stand-in (the 2-per-team limit was dropped in rulebook v2.5).
- **League eligibility (3.9).** A League 1 main can't race in League 2 in any role. A League 1 reserve can, without ending his League 1 contract (3.9.5). A driver who races in League 2 may race at most 5 League 1 rounds a season outside a League 1 main contract, counted per driver for the whole season from the **Results tabs** of the live workbook (a position or DNF in any race of a round = one round). Rounds raced as a League 1 main don't count. If the Results tabs can't be read in time, the bot warns the board instead of blocking. Qualifying-only appearances aren't in the Results tabs, so the board adds those by hand.

### Lineups

Managers run `/lineup`, pick the team, and choose from that team's contracted drivers. Each league has one post per round in the registration forum, which the bot edits in place, so a change replaces the old lineup instead of adding a message.

- **Lock:** 24 hours before League 1 starts (set by `/raceweek`, 18:00 UK by default). After that `/lineup` posts a request in the round's thread, and a board member approves or rejects it.
- **Blocked:** a driver with no contract for that team and round, Sparks Law leave, a race ban, the same driver in two teams of one league, a League 1 main in League 2, or a League 2 driver past the 5-round limit. Racing in both leagues in one round is allowed (3.9.3) and shown as a note.
- **Board commands:** `/lineups-open` opens the posts and pings managers, `/entrylist` lists names and Steam IDs (from the Driver Roster tab) with anything to fix, `/ban` records race and qualifying bans. `/lineups` is open to everyone.
- Data: `src/data/lineups.json`, rules: `src/lib/lineup-rules.ts`, Discord side: `contracts-bot/src/lineups.ts`. Lineup commits carry `[CF-Pages-Skip]` so they don't rebuild the site.
- The bot needs View Channel, Send Messages (create posts), Send Messages in Threads and Read Message History in the registration forum.

### Lineups to the race servers

A lineup that passes the rules goes onto its Emperor server by itself, within about five minutes of `/lineup` (or of a late change being approved). Changes made together go in as one update. #logs gets a card with what changed, **Undo** and **Restart practice now**; the manager is told privately when their driver can join. `/server` (administrators) checks a round and sends it by hand.

- **What stops a lineup:** `/lineup` refuses anyone without a contract for that team and round, on Sparks Law leave, with a race ban, in two teams, a League 1 main in League 2, or past the 5-round limit. The server step checks those again. Then that team's cars stay as they are, and #logs and the manager are told why. Rules that aren't in `lineup-rules.ts` aren't checked.
- **No Steam ID:** the reply to `/lineup` names anyone without one straight away. On the server only that driver waits: his team mate goes in, and the car kept for him stays as it is (or is emptied, if the driver in it has moved or is banned). If neither driver has one, the team's cars stay as they are. Filling in the signup form, or `/driver`, sends the lineup's league to be checked again, and the manager who sent it is told when he's in. This needs his Discord account on his contract. Otherwise his Steam ID has to go in the Driver Roster tab.
- **Too few cars:** a driver who can race goes before one who is waiting, and #logs and the manager are told who was left out.
- **Hourly check:** at 20 to each hour, both servers are compared with the next round's lineups, and any difference is put right for teams that have sent one. That undoes changes made by hand on the server. To keep one, press **Undo** on the card in #logs. It posts only when something changed or there's a new problem. It doesn't run while updates are paused, during qualifying or a race, or from three hours before a league's qualifying until the next day.
- **Which round:** only the next one. A lineup entered early waits until the round before it has been run (the morning after race day).
- **After an undo,** that team's lineup isn't sent again until they send a new one. If a send doesn't check out, automatic updates for that league pause until an administrator runs `/server`.

- **Cars are fixed.** Only the driver's name and Steam ID change. Skins, numbers, teams and grid slots are never touched. A driver goes in their own car (the name in the skin, from the Garage), or the one they already have or last had, and otherwise in lineup order. A team sitting out keeps its cars, with nobody in them. A team with no lineup is left alone.
- **How it talks to the server:** `contracts-bot/src/emperor.ts` logs in, exports the championship and imports it again, as a browser would. This isn't an official Emperor feature, so an update there can break it. If it does, use `/entrylist` and type the drivers in.
- **Safety:** it only writes to the championship in `src/data/server-sync.json`, never while qualifying or a race is running. It keeps a backup (KV `srvb:`, 30 days), reads the list back, and compares it, results included. **Undo** swaps the same drivers back.
- **Skins** (`contracts-bot/src/server-skins.ts`, rules in `src/lib/server-skins.ts`): every car wears its season skin from the Garage in every round to come, and a special livery only in the round it was sent in for. Cars are matched on team and number; the driver's name in a skin's config file only decides when nothing else can. `/server` with **Skins, trial run on the test copy** sends the list to the hidden BOT TEST championship (`copies` in `server-sync.json`), checks it and puts that back. **Skins** posts the real list in #logs with a Send button. Once a league has been sent, new skins go along with the next lineup update, or go on just before a practice restart that is waiting for an empty server, so there is one restart for both. With neither, the bot looks at :50, once a day and whenever the Garage or the round changes. The safety is the same as for drivers. **Undo** leaves those cars alone until somebody runs the command again.
  - The server keeps skins in a main list and again per round, and a round's own entry wins when its car model is the real one. Rounds nobody has set up hold `any_car_model` and `random_skin`; those are filled in from the main list, with that car's own pit and ballast, so two cars never end up in one pit.
- **Practice:** a running practice keeps the list it started with. If nobody is on, the bot restarts it straight after an update. Otherwise it waits until the server has been empty for two checks, five minutes apart, so nobody is cut off, and several changes share one restart. **Restart practice now** on the card does it at once (it asks first if anyone is on). It only restarts practice for the next round, never during qualifying or a race. New drivers can't join until then.
- **New season:** put each league's new championship id (it's in the page address) in `server-sync.json`, or the bot keeps writing to the old one.
- **Test mode:** `test: true` in `server-sync.json` only allows a championship called BOT TEST. Hidden copies are on both servers: `d9443a7c-902e-4fe5-aee8-80b6ca4420c8` (League 1) and `a439984d-d82d-4e4a-a880-979e987c4b7a` (League 2).
- **Login:** the bot has its own account on each server, with the same username and password on both, stored as `SERVER_USERNAME` and `SERVER_PASSWORD`. `/setup` says whether it can log in.

### Which rules the bot enforces (rulebook 2.5, checked 24 December 2026)

| Rule | Where |
|---|---|
| 3.1 two drivers a team; new reserves at least 1 hour before qualifying (administrators can still ask) | `/lineup` |
| 3.1.1 three reserves, two main seats | `/sign`, `/move` |
| 3.7 to 3.7.7 Sparks Law, vague release clauses, league hops | `/sign`, `/release`, `/lineup`, race server |
| 3.8 liveries by Thursday 23:59 GMT. Late ones go in the night after the round; late specials for that round are refused | `/livery`, uploads |
| 3.9.1 to 3.9.6 league eligibility and the 5-round limit | `/sign`, `/move`, `/lineup`, race server |
| 5.4 race bans, and season bans in both leagues (`/ban`). A banned driver also comes off the race server. Strikes aren't counted | `/ban`, `/lineup`, race server |
| 9.1 contract format, consent, "release clause is none" | `/sign` |
| Loans: only the team holding the driver can lend him; the approver is asked to check it agreed | `/sign` |
| 1.4.1 feature race of 14 to 18 laps (a note, not a block) | `/raceweek` |

Left to people: 3.2 to 3.6 (ownership, mergers, votes, two rounds without a finisher), 3.10 (spirit of the rules), 1.7 (promotion), 2.9 (107%), and everything decided from driving or behaviour (sections 4, 5 except bans, 6, 7, 8 and 9.2).

### #logs and #admins

The bot's routine posts go in #logs: lineups going onto the servers (and ones that were stopped), practice restarts, livery requests and team manager changes. #admins only gets what needs someone to step in: a server update or practice restart that failed, a new Discord account waiting to be let in, a race week nobody has set up, and a stream the bot can't find. If there is no #logs channel, those posts go in #admins.

### Who can change a team

`/lineup`, `/sign`, `/release`, `/move` and `/livery` only work for the people listed as that team's managers, and for administrators. The list holds Discord account ids, so nicknames don't matter. It is in KV (`managers`), not in this repo.

- **Administrators** use `/manager`: show, add, remove, or load many teams at once (`KV Group=@name; Banked GP=@name, @name`), which shows who it found before saving. Changes are noted in #logs.
- A team can have several managers, and a person several teams. A team with nobody listed can only be changed by administrators.
- The Manager role no longer lets someone change a team once a list is saved. Until then it works as before, and lineups aren't sent to the race servers.

### Joining and driver signup

- **Verify:** the button in #non-verified gives the Member role at once. Discord accounts under 7 days old (`NEW_ACCOUNT_DAYS` in `join.ts`) wait for a click from an admin in #admins.
- **Signup:** the button in #driver-signup opens a form for name, Steam and nationality. Steam accepts a profile link, friend code or ID and is checked against the profile page; one Steam account per person. Pressing it again edits the details. The name has to be a first and last name (`properName` in `src/lib/driver-rules.ts`), and the bot gives it to them as their nickname on the server.
- **Car numbers** aren't part of signup. They belong to a team's two cars for the season, whoever drives, and come from the entry list.
- **Admins:** `/join-setup` posts either button in its channel, `/driver` adds or corrects someone's details.
- **Data:** name and nationality are in `src/data/drivers.json`, which fills in missing flags on the driver pages. Steam IDs stay in KV (`steam:<discord id>`), because this repo is public. `/sign` uses the signed-up name and `/entrylist` the signed-up Steam ID.
- The bot needs Manage Roles, with its own role above Member, and Manage Nicknames (`/setup` checks this). Discord lets nobody rename the server's owner, or someone whose role is above the bot's: then #logs says so.

### The Garage

`/garage` shows every car with its skin; each team page shows its own cars. Data is in `src/data/garage.json`, pictures in `public/garage`, and the zips in the `afo-liveries` R2 bucket as `skins/<version>.zip` (public at files.afoleague.uk). The bot keeps all three up to date. No AI or paid service is involved.

- **New liveries:** a manager runs `/livery` and gets a private link (24 hours) to `/garage/upload`. The page checks and packs the skin in the browser, and the Worker stores it. #logs gets a post with the picture and **Approve** / **Reject**. Approving commits `garage.json`, so the site rebuilds, and the manager is told by DM. The link has to fit in a Discord button (512 characters), so only what says which car it is goes in it; one that is still too long goes in the message instead. If the link can't be made or Discord turns the answer down, the manager is told in plain words and #logs gets a line saying why.
- **Helmets:** the upload page also draws the driver's helmet from the skin (`src/scripts/helmet.ts`), on the shape that skin wears in the game. It uploads three pictures (facing left, facing right, small), the admin card shows it, and approving puts it on the driver page, team page and The Grid. A skin with no helmet of its own gets one in full team colour with the logo on the forehead and an AFO visor strip, `public/helmets/plain-<team>-l/r/s.webp`; a team with no plain one yet gets `plain-l/r/s.webp`. The helmet belongs to the driver named in the skin's `ui_skin.json` (saved as `driver` in `garage.json`), one-off liveries included; the car's number only decides when that name isn't a driver we know. A driver who changes teams keeps the last helmet they had until the new team sends one in. If a helmet can't be drawn, the old one stays. The shapes belong to the mods' makers: they live in the Worker's private KV under `helmet:shapes`, are only sent to upload links, and must not be added to this repo. To replace them, use `/garage`, **upload skins folders**, and drop `afo-helmet-shapes.json` on the page.
- **A driver's own helmet** ("Your helmet" in the Motorhome, `src/scripts/my-helmet.ts`): only for race seats, main or on loan. Reserves take over a main driver's car as it is. The Motorhome says who he is, `contracts-bot/src/helmets.ts` hands him a signed key for his own car, and his browser shows the helmet on it before he sends it. Only the helmet file is uploaded (`helmets/<version>.zip`). #logs gets **Approve** / **Reject**; approving puts the file into the skin as it is in the Garage at that moment (`refit`), so nothing else on the car changes, and tells the driver and his team by DM. The 3.8 deadline holds here too.
  - It is kept with the car (`own` in `garage.json`). A later `/livery` or skins drop gets it put back on, for as long as he has a race seat there.
  - Two shapes: RSS (`rss_helmet.dds`) and Bell (`helmet_2019.dds`). Changing shape also changes `[DRIVER3D_MODEL]` in the skin's `ext_config.ini`, and nothing else in it.
  - Whose car it is: the driver named in the skin. If that is nobody who races there now, he picks from the cars no team-mate has.
  - On a preview it is a demo with a made-up helmet (`src/components/hub/demo-helmet`).
- **Drivers in their race suits** (top of each driver page): pictures in `public/drivers`, one per team and pose, with the driver's own helmet put on by the page. `src/lib/suits.ts` picks a pose from the driver's name, so it never changes. A team nobody has drawn yet gets the AFO suit of its league. A new livery brings its own suit: the upload page draws it in the manager's browser, and approving the livery puts it on the driver pages (the rules are in `scripts/cars/README.md`).
- **Many skins at once:** `/garage action:drop` (administrators) gives a link (12 hours) that takes whole `skins` folders. It only picks up folders listed in `garage.json`, and goes live without approval.
- **Track mods:** `/track` sets a round's link. **Permanent post:** `/garage action:post` puts it in #content; the bot then reminds drivers there once a round, after lineups lock. **Remove a car:** `/garage action:remove`.
- **Install in Content Manager** is an `acmanager://install?url=` link, shown on Windows only. Zips are laid out as `content/cars/<car>/skins/<folder>`. Several cars come from the Worker's `/pack?v=<version>-<version>`, which joins the zips as it sends them (`src/lib/pack.ts`).
- **"Get what's new"** compares each car's `version` with what the browser last downloaded (saved on that device only).
- **A car shows a download only when `ready` is true**, and the site links to the Garage only once at least one car is ready.
- **Limits** are in `src/lib/skin.ts`: 200 MB a skin, 9 GB in total (R2 is free up to 10 GB). Old versions and abandoned uploads are cleared daily.
- **Names inside a skin:** a livery sent with `/livery` gets its team, number and name (`Team 11`, or `Team 11 Halloween`) written into `ui_skin.json`. `drivername` stays what the team wrote, because it says whose helmet is painted on it.
- Keep a car's `folder` the same when its livery changes: Content Manager then replaces the old skin, and the server's entry list stays right. `/entrylist` lists the car and skin folder for each driver.

### Race week

An administrator runs `/raceweek` with the format and laps, checks the preview, and presses **Post and schedule**. That posts attendance (with the four reactions) and opens both lineup posts. Nothing goes out for a round before that. Running it again edits the attendance post and the schedule without pinging anyone. The bot then does the rest on a five-minute timer (`contracts-bot/src/raceweek.ts`):

| When (UK time, for an 18:00 / 19:30 start) | What | Where |
|---|---|---|
| Monday 12:00, only if the round isn't set up | Asks for `/raceweek` | #admins |
| Thursday 18:00 | Pings managers if teams have no lineup | lineup posts |
| Friday 18:00 | Lineups locked | lineup posts |
| 17:30 and 19:15 | Briefing ping for each league | #announcements |
| From 20 minutes before each start | Stream link, once it is on YouTube | #live |
| 21:00 Saturday to 23:59 Sunday | Report window opens, then closes | #reports |

- `/delay` pushes a league back on race day: it moves the pings still to come, edits attendance and posts in #server-status. `/live` posts a stream by hand if the bot can't find it (it tells #admins after 25 minutes).
- Streams are matched by title, so keep "Round 7 Season 5 | League 1" in it. League 2 titles need the round and "League 2".
- Start times default to 18:00 and 19:30 UK time (rulebook 2.5), the same as `sessions` in `season5.json`. AFO keeps to BST all year (19:00 and 20:30 BST), so for rounds between the last Sundays of March and October both need to be an hour later on a UK clock. Lineups lock 24 hours before League 1's start.
- Plans live in KV (`rw:<round>`), because they hold the server password and this repo is public.
- `/setup` lists any channel permission the bot is missing.

### How the bot is set up

- **Discord:** the *Joao Contracts* application (id `1584245816187682858`) in the Discord Developer Portal. Its *Interactions Endpoint URL* points at the Worker.
- **Cloudflare:** the `joao-contracts` Worker, built from `contracts-bot/` in this repo by Workers Builds (root directory `contracts-bot`, deploy command `npx wrangler deploy`), so a push to `main` redeploys it. Pending proposals live in the KV namespace `joao-contracts-pending`.
- **Answers (`contracts-bot/src/answer.ts`):** every command, button and form goes through `handle()`, which answers within Discord's 3 seconds or says "thinking" and fills it in later. Work known to take a while uses `later()`. Both always end in an answer, and a fault leaves a line in #logs. Throw `Say` for a plain answer, and `Half` when part of it went through; anything else reads "Something went wrong, so nothing was changed", so don't throw after a change has been saved. Save to GitHub with `commitTo()`. Messages are kept inside Discord's limits by `guard()`. `tests/answers.test.ts` breaks each outside service under every command: add new commands there.
- **Settings:** `contracts-bot/wrangler.toml` holds the app id, server id and `MANAGER_ROLE_NAME` (members with that role can propose moves). Members with the Administrator permission, or the role in `ADMIN_ROLE_NAME`, approve contract moves. Members with **Administrator** or **Manage Server** are the board, for everything else; add extra board roles in `BOARD_ROLE_IDS`.
- **Secrets** (Cloudflare dashboard, the Worker's Settings, Variables and Secrets; never in a file): `DISCORD_PUBLIC_KEY`, `DISCORD_BOT_TOKEN`, `GITHUB_TOKEN` (a fine-grained token for this repo only, with Contents: Read and write), and `SERVER_USERNAME` and `SERVER_PASSWORD` (the bot's account on the race servers).
- **Commands:** open `https://<worker url>/setup` once, and again after changing `commands.json`. It registers the slash commands on the server and says whether it found the Manager role. `/ruling` is hidden from non-admins; to show it to other board roles, use Server Settings, Integrations, Joao Contracts.

### Editing by hand

Fix mistakes directly in `contracts.json` and push. Each contract has an `id`, `driver`, `team`, `league`, `role` (`main`, `reserve`, `one-off`, `loan`), `signed`, either `until` (last season) or `rounds`, `clause`, and `status` (`active`, `ended`, `rumoured`). Optional: `ended`, `endReason` and `endedBy` (`team`, `driver`, `mutual` or `clause`; records without it are read from `endReason`, and an unknown one counts as broken), `moves` (role changes), `gardeningLeave` (rounds), `loanFrom`, `fromSeason` (deals signed ahead for a later season), `note` (shown for rumours), `discordId`. Rumoured contracts never count towards seats or conflicts.

## Paddock Market

A predictions game with play coins. They can't be bought, sold, sent to anyone or swapped for anything. It runs itself: nothing needs doing from one round to the next.

- **The switch:** `mode` in `src/data/market.json`, for the website and the bot together. `off`: no pages, commands or addresses exist. `hidden`: administrators only (checked by the bot, not the page), posts go to #admins, and its coins are kept apart and never count. `open`: everyone with the Member role. Push the change, wait for both deploys, then open `/setup` so that the commands follow.
- **A test round** (hidden mode only): "Start a test round" on the page, or `/marketadmin`. It is the next round at today's prices, open for ten minutes, then a race is made up and paid out by the same code as a real one, in a book of its own that counts for nothing. It can't be started from the day before a round opens until that round is paid out.
- **The week:** a league opens on the Monday of race week at 18:00, once last round's results are in the workbook and 8 drivers are in declared lineups. It locks at that league's qualifying (`/raceweek` and `/delay` move it). It pays out after the report window closes and the results have read the same for an hour, unless the round is `provisionalRound` in `season5.json`. If something is missing, #admins is told once and it carries on by itself when it can.
- **Prices** (`src/lib/market/pricing.ts`) come from ELO and form over the last five races. How much each counts is worked out again from every past race each time results arrive. `tests/market-pricing.test.ts` checks them against every race on record.
- **Season titles** go to the most points, then the most race wins in that league (`champions` in `src/lib/market/titles.ts`). Level on both, bets on that title wait until an administrator uses `/marketadmin`, "Name a champion".
- **On the page:** a countdown to betting closing (in a test, on to the made-up race), then when to expect the coins: once the report window closes and the results have read the same for an hour (`dueAt` in `market.ts`). After that, the top ten of each race, and what you won or lost with every pick marked. The results shown are the ones the bets were settled by, so they change only when the bets do, and stay up as "last round" once the next one opens. The wording shared with Discord is in `src/lib/market/words.ts`.
- **Corrections:** change the result in the workbook. Bets on that round are worked out again and the difference is paid or taken back; nobody goes below nothing. Every change is a new line in a ledger that can't be edited.
- **Settings** in the same file: coins a round, stakes, `resetEachSeason`, `showBetsAfterLock`, `driversMayBackRivals`, the `channel` it posts in and the `emoji` it shows as a coin (words are used if the server has none by that name).
- **`/marketadmin`:** how it is doing (it checks its own books), call off a round and give coins back, name a champion, sign everyone out of the website.
- **Sign-in** on the website needs the secret `DISCORD_CLIENT_SECRET` on the Worker, and `https://<worker url>/market/callback` as a redirect in the Discord Developer Portal (OAuth2).
- **Where it lives:** one Durable Object, `MarketHub`. `market-book.ts` is the coins and bets, `market.ts` the weekly work, `market-web.ts` the website's side, `market-discord.ts` Discord's.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Install dependencies (Node 22, see `.node-version`) |
| `npm run dev` | Dev server at http://localhost:4321 |
| `npm run build` | Production build to `dist/` |
| `npm test` | Unit tests: sheet parsers, records, history rules, news loader (`tests/`) |

## Deploying and rebuilding

- Pushing to `main` deploys to Cloudflare Pages (build command `npm run build`, output `dist`). Other branches get preview URLs.
- **Automatic rebuilds:** `.github/workflows/weekly-rebuild.yml` ("Rebuild on sheet change") runs every 30 minutes. It fingerprints every workbook tab the site reads (`scripts/sheet-fingerprint.ts`) and calls a Cloudflare Pages deploy hook only when the data has changed, so results, standings, ELO and rivalries go live within about half an hour of a sheet update. Every Sunday at 21:00 UTC it rebuilds regardless, which also picks up new Discord news, and it can be run any time from the repo's Actions tab ("Run workflow"). The repo is public, so the runs are free; Cloudflare only builds when something changed. It needs the GitHub secret **`CF_DEPLOY_HOOK`**: create a deploy hook for `main` in Cloudflare (Pages project, Settings, Builds) and save its URL as that secret. Without it, runs finish with a warning and nothing is rebuilt.
- Builds on Cloudflare Pages are strict automatically (it sets `CF_PAGES=1`); `SHEET_STRICT=1` does the same for any other build. A tab that cannot be read, or a missing header, then fails the build instead of quietly publishing sample data, and Cloudflare keeps serving the last good deploy. Local builds stay lenient so you can work offline.

### When tabs are recreated

The loaders address tabs by their numeric id (`gid`) in the `GID` map in `src/lib/sheet.ts`. If someone copies, re-imports or recreates the workbook, every tab gets a new id and every read fails with HTTP 400 ("unable to open the file"). To get the current ids, open `https://docs.google.com/spreadsheets/d/<workbook id>/htmlview` and read each tab's name and `gid` from the page, then update the map. Builds on Cloudflare fail rather than publish blanks, so the last good site stays up in the meantime.

### When the sheet layout changes

Loaders find tables by their header row (`POS`, `DRIVER`, `RANK`, ...), not by position, so adding rows or columns is fine. Renaming or removing a header, or a tab, is what breaks things; with `SHEET_STRICT=1` the build fails and names the tab.

## Editing content

- **Calendar, session times, team colours, renames, aliases:** `src/data/season5.json` (`calendar`, `sessions`, `teamColors`, `displayNames`, `teamAliases`).
- **Team stories:** `src/data/teamBios.json`, keyed by team name, a list of paragraphs. Shown only once a team has more than 8 races (`MIN_BIO_RACES` in `src/lib/profiles.ts`).
- **Legend stories:** `src/data/legends.json` (`teams` and `drivers`, keyed by name).
- **Team logos:** drop the PNG in `src/assets/logos/` and add the team to `src/data/logos.json`. Logos render as a flat white (or black, on light team colours) silhouette on the team colour; add `"colour": true` to keep the logo's own artwork.
- **Drivers, teams, numbers, flags:** edit the workbooks, not the repo.
- **News:** post in the Discord news channel as a Media-role member.

### Pictures, podiums and trophies

- **Trophies** (`public/trophies`, `src/components/Trophy.astro`) are three pictures drawn once: gold for drivers, silver for constructors, and an empty plinth. The engraving is text on top, so a new champion in the archive tabs needs no new picture.
- **Podiums** (`src/lib/podium.ts`) work out "First win", "3rd win" and so on from every race on record.
- **The Pit Wall** (`src/lib/newsdesk.ts`) sorts the news channel into stories, race weeks and transfer round-ups by headline. A story posted without a picture gets a photo of the driver, team or track it names.
- **Line-ups:** a driver whose contract has ended leaves their team on the site even if the sheet still lists them, and a driver with a live contract appears even if the sheet doesn't (`src/lib/profiles.ts`).
- **A driver's name spelled wrongly on the sheet** can be corrected in `driverNames` in `season5.json`.

## Starting a new season

1. In `src/data/season5.json`: new calendar and session times, team colours, `displayNames` and `teamAliases` for renamed teams. Add logos for new teams.
2. Check the workbook tabs still match (new season tab ids go in the `GID` map in `src/lib/sheet.ts`) and that the entry-list workbook id in `ENTRY_SHEET` points at the new season.
3. Season number: the code and copy refer to "Season 5" in places (for example the "After round N of Season 5" line in `src/lib/profiles.ts` and the sample data). Search for `Season 5` and `season5` and update them.
4. Add team stories for teams that have just passed 8 races, and legend stories for new legends.
5. Run `npm test` and a `SHEET_STRICT=1 npm run build` before pushing.

## Brand

Red, white and black. League 1 is red, League 2 is `#00ffb7`, gold is reserved for trophies. Fonts are Big Shoulders Display and Barlow. Tokens live in `src/styles/global.css`.
