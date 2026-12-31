# Car pictures

Draws a league car with a team's skin on a clear background, from any angle.

1. `export.py <car>.kn5 web/l1` turns the car (RSS 3 2026 for League 1, RSS 4 2024 for League 2) into shapes and textures.
2. `skin.py "l1|<skin folder>|web/<name>"` reads a skin, its driver's helmet, and the league's Siratus tyres (`extension/tyres/Soft.dds` in League 1; the skin's own `RSS4_Tire.dds` in League 2).
3. Bundle `car.ts` into `web/car.js` with esbuild, serve `web/`, then `shot.py "out.png=car=l1&skin=<name>&az=35"`. `az` turns the car (35 front corner, 90 side, 0 head on, 150 rear), `el` is the height of the camera.

The cars, helmet shapes and skins belong to their makers. Never put them, or anything in `web/`, in this repository: only the pictures go on the site.

## New liveries draw themselves
The upload page (`src/pages/garage/upload.astro`) draws a car in the manager's browser with `src/scripts/car.ts`, which does the same as `car.ts` here. It gets the car's shape from the bot, which keeps it privately (KV `car:L1` and `car:L2`) and only hands it to upload links.

`bundle.py` makes those files from `export.py`'s output. They only change when a league moves to a new car: run `export.py`, then `bundle.py`, use `/garage` with "Upload my skins folders" in Discord and drop the `afo-car-….bin` files on that page. Cars without pictures of their latest livery can be drawn from the same page with "Draw them now". Never commit the `.bin` files.

## The garage

`garage/room.py` (Blender, `pip install bpy`) renders the pit garage from the spot the `front` pictures are taken from, with that league's car there only as a shadow and a reflection. `web/l1/idx.npz` holds that car's points `p` and triangles `i`. Run it for `l1` and `l2`, then `garage/plates.py` turns each pair of renders into `src/assets/garage/l?-room.webp` and `l?-paint.avif`. Only needed again if the league changes cars.

## The wind tunnel

`tunnel/tunnel.py` renders the team pages' wind tunnel, from the spot the `right` and `empty` pictures are taken from. Run it for `l1` and `l2`, then `tunnel/plates.py` writes the picture, the masks for the team's paint and lights, and where the logos go into `src/assets/tunnel`. `src/components/WindTunnel.astro` puts a team's car, colour and logo in, so nothing here is run again when a livery or a logo changes. The people are from Microsoft Rocketbox (MIT licence, github.com/microsoft/Microsoft-Rocketbox), cloned next to `web/`. None of their files are kept here, only the pictures.

## The Motorhome's rooms

`motorhome/` renders the pictures a driver or a team boss sees in the Motorhome: the room (`room.py`, tall for phones and wide), the press in front of him (`press.py`) and the paddock outside (`outside.py`, also the view through the room's door, so it comes first). `motorhome/all.sh` runs them all and writes `src/assets/motorhome`: each picture, a mask of everywhere the team's paint shows, and `at.json`, which says where things are in the picture. `src/scripts/room.ts` puts in the colour, the logo, the car on the laptop, the next race on the calendar and the helmets, so nothing here is run again when any of those change.

- `kit.py` has the materials, lights and people, `hands.py` poses people beyond their animations: a grip that closes round what is held, a flat thing on the fingers with the thumb over its edge, hands on the knees, heads and eyes.
- `CROPS=1 press.py x 8 .5 <out>` (or `outside.py`) renders a close picture of every hand with something in it instead. Look at them all after moving anybody.
- The people are from Microsoft Rocketbox (MIT licence, github.com/microsoft/Microsoft-Rocketbox), cloned into the folder the scripts are run from. None of their files are kept here, only the pictures.

## The drivers

`driver/` makes the pictures at the top of the driver pages: the driver in his team's race suit, without his helmet, in seven poses (`public/drivers`). The page puts his own helmet on top (`src/components/directory/DriverStage.astro`), and `src/lib/suits.ts` picks the pose from his name.

1. `plates.py 1120 64` (Blender, `POSE=hips` and so on) reads the game's driver model, poses him (`scene.py`), gives him a HANS device (`hans.py`) and renders layers: light, shine, rim light, and which dot of the suit's paint file shows where.
2. `atlas.py` finds where the paint file sits on the body, and `suitpaint.py` paints a suit in a team's colours for teams whose skins have none.
3. `teams.py public/drivers hips` dresses him for every team.
4. `kit.py <this folder> afo-driver-suits.bin <gloves .dds> <stock suit .dds>...` packs those layers for the upload page (4 MB). Send it once: `/garage` with "Upload my skins folders" in Discord, then choose or drop the file on that page. The bot keeps it privately (KV `driver:suits`). Only needed again if the poses or the model change. Never commit it.
5. `fronts.py` draws helmets facing the camera (`-f.webp` in `public/helmets`).

### New suits draw themselves

When a livery is uploaded, `src/scripts/suit.ts` dresses the driver in the skin's suit (`2016_Suit_DIFF.dds`, and `2016_Gloves_DIFF.dds` if there is one) in the manager's browser. Once approved, the pictures are kept with the car (`suit` in `src/data/garage.json`) and `suitOf` in `src/lib/suits.ts` prefers them to `public/drivers`.

- **No suit in the skin, a plain one, or one that comes with the game or the cars:** the pictures stay as they are. A team that has none yet gets a suit in its colour, with its name, and its logo if the site has it.
- **Who wears it:** the driver named in the skin, and otherwise everyone at the team, going by its newest season car. SKY CLAN's suits have the drivers' names on them (`OWN` in `suits.ts`), so there only the named driver changes.
- **A one-off livery** never changes the suit.
- **A browser that can't draw it:** the livery still goes in, and "Draw them now" on the skins page draws the suit later.

5. **Rivals:** `lead`, `shadow` and `aside` are the poses on the posters of two rivals (`TOP=1.50 BOT=.42 AR=.95 POSE=lead plates.py 1000 56`, then `teams.py` as above). `helmets.py` draws every helmet from the front (`-f`) and from behind (`-b`), `plains.py` paints the team-colour ones, and `night.py` makes the haze behind them. `src/lib/shadow.ts` says who stands in front. `aside` is for helmets with no picture from behind.

The driver model and the suits' paint files stay out of this repository, like the cars. Only the pictures go on the site.
