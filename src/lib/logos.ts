// Team logos live in src/assets/logos and are listed in src/data/logos.json (team name -> file).
// Each logo sits on a square tile. At build time we measure the mark's pixels and pick the tile:
// the team colour when the mark stays legible on it, otherwise black or white, whichever reads best.
// Most logos are shown as flat white (or black, on light team colours) silhouettes straight on the team colour;
// "colour": true keeps a logo's own artwork (still on the team colour). Optional tile override: "bg": "#hex" | "light" | "dark".
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import manifest from '../data/logos.json';
import { slug, teamColor } from './sheet';

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/logos/*.{png,jpg,jpeg,webp,svg}', { eager: true });
const byFile = new Map(Object.entries(files).map(([path, m]) => [path.split('/').pop()!.toLowerCase(), m.default]));

export type TeamLogo = { src: ImageMetadata; tile: string; light: boolean; colour: boolean; bg?: string };

const lin = (c: number) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (r: number, g: number, b: number) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const rgb = (hex: string) => { const h = hex.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]; };

/** Opaque pixels of a logo as relative luminances, downsampled. */
async function marks(file: string): Promise<number[]> {
  try {
    const { data } = await sharp(readFileSync(join(process.cwd(), 'src/assets/logos', file)))
      .resize(96, 96, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const out: number[] = [];
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 128) out.push(lum(data[i], data[i + 1], data[i + 2]));
    return out;
  } catch { return []; }
}

/** Share of the mark that reads clearly (>= 3:1) against a tile of this luminance. */
const legible = (px: number[], tile: number) => px.length ? px.filter((p) => contrast(p, tile) >= 3).length / px.length : 0;

const bySlug = new Map<string, TeamLogo>();
for (const [team, cfg] of Object.entries(manifest as Record<string, { file: string; bg?: string; colour?: boolean }>)) {
  const src = byFile.get(cfg.file.toLowerCase());
  if (!src) continue;
  const px = await marks(cfg.file);
  const team$ = teamColor(team);
  const candidates = [team$, '#000000', '#ffffff'];
  let tile = candidates[0];
  if (cfg.bg?.startsWith('#')) tile = cfg.bg;
  else if (cfg.bg === 'light') tile = '#ffffff';
  else if (cfg.bg === 'dark') tile = '#000000';
  else if (legible(px, lum(...rgb(team$))) < 0.9) {
    tile = candidates.slice(1).sort((a, b) => legible(px, lum(...rgb(b))) - legible(px, lum(...rgb(a))))[0];
  }
  bySlug.set(slug(team), { src, tile, light: lum(...rgb(tile)) > 0.5, colour: !!cfg.colour, bg: cfg.bg ? tile : undefined });
}

export const teamLogo = (team: string): TeamLogo | undefined => bySlug.get(slug(team));
