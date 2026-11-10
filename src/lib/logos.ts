// Team logos live in src/assets/logos and are listed in src/data/logos.json (team name -> file, plus
// "bg": "light" for a logo that needs a white tile; every other logo sits on black, where white marks show).
import manifest from '../data/logos.json';
import { slug } from './sheet';

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/logos/*.{png,jpg,jpeg,webp,svg}', { eager: true });
const byFile = new Map(Object.entries(files).map(([path, m]) => [path.split('/').pop()!.toLowerCase(), m.default]));

export type TeamLogo = { src: ImageMetadata; bg: 'dark' | 'light' };
const bySlug = new Map<string, TeamLogo>();
for (const [team, cfg] of Object.entries(manifest as Record<string, { file: string; bg?: string }>)) {
  const src = byFile.get(cfg.file.toLowerCase());
  if (src) bySlug.set(slug(team), { src, bg: cfg.bg === 'light' ? 'light' : 'dark' });
}

export const teamLogo = (team: string): TeamLogo | undefined => bySlug.get(slug(team));
