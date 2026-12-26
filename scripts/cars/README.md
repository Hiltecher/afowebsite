# Car pictures

Draws a league car with a team's skin on a clear background, from any angle.

1. `export.py <car>.kn5 web/l1` turns the car (RSS 3 2026 for League 1, RSS 4 2024 for League 2) into shapes and textures.
2. `skin.py "l1|<skin folder>|web/<name>"` reads a skin, its driver's helmet, and the league's Siratus tyres (`extension/tyres/Soft.dds` in League 1; the skin's own `RSS4_Tire.dds` in League 2).
3. Bundle `car.ts` into `web/car.js` with esbuild, serve `web/`, then `shot.py "out.png=car=l1&skin=<name>&az=35"`. `az` turns the car (35 front corner, 90 side, 0 head on, 150 rear), `el` is the height of the camera.

The cars, helmet shapes and skins belong to their makers. Never put them, or anything in `web/`, in this repository: only the pictures go on the site.
