// In-game photography. Imported through Astro's asset pipeline so each file is resized and served as WebP.
import lola from '../assets/photos/lola-nurburgring.jpg';
import inforward from '../assets/photos/inforward-bahrain.jpg';
import banked from '../assets/photos/banked-bahrain-dusk.jpg';
import vega from '../assets/photos/vega-dubai.jpg';
import valencia from '../assets/photos/fox-valencia-battle.jpg';
import night from '../assets/photos/rokit-bahrain-night.jpg';
import thrustmaster from '../assets/photos/thrustmaster-nurburgring.jpg';
import maryland from '../assets/photos/maryland-suzuka.jpg';
import zandvoort from '../assets/photos/fox-zandvoort.jpg';
import miami from '../assets/photos/inforward-miami.jpg';
import vauxhall from '../assets/photos/vauxhall-istanbul.jpg';
import istanbul from '../assets/photos/maryland-istanbul-battle.jpg';
import crash from '../assets/photos/kv-istanbul-crash.jpg';
import { slug } from './sheet';

export type Photo = { src: ImageMetadata; alt: string; pos?: string };

export const photos = {
  night: { src: night, alt: 'A car under floodlights at night in Bahrain', pos: '50% 40%' },
  inforward: { src: inforward, alt: "Inforward Racing's number 71 car on the exit of a Bahrain corner", pos: '50% 55%' },
  banked: { src: banked, alt: "Banked GP's number 76 car at Bahrain in the evening light", pos: '50% 60%' },
  vega: { src: vega, alt: "Vega Sport Grand Prix's number 38 car cornering at Dubai", pos: '50% 55%' },
  valencia: { src: valencia, alt: 'FOX eSports and 888 Vauxhall cars racing side by side at Valencia', pos: '40% 60%' },
  thrustmaster: { src: thrustmaster, alt: 'A number 47 car turning in at the Nürburgring', pos: '45% 55%' },
  lola: { src: lola, alt: "KV Motorsport's Lola in front of a blurred Ferris wheel at the Nürburgring", pos: '50% 70%' },
  maryland: { src: maryland, alt: "Maryland Simsport's car at Suzuka with the Ferris wheel behind", pos: '70% 50%' },
  zandvoort: { src: zandvoort, alt: "FOX eSports' number 97 car through the dunes at Zandvoort", pos: '50% 60%' },
  miami: { src: miami, alt: "Inforward Racing's number 87 car riding the kerb at Miami", pos: '50% 60%' },
  vauxhall: { src: vauxhall, alt: "888 Vauxhall's number 6 car at Istanbul Park", pos: '52% 62%' },
  istanbul: { src: istanbul, alt: "Maryland Simsport's number 95 car leading 888 Vauxhall's number 6 past the grandstand at Istanbul Park", pos: '40% 65%' },
  crash: { src: crash, alt: 'A crash involving a KV Group car at Istanbul Park, one car flipping into the air as another drives past', pos: '45% 60%' },
} satisfies Record<string, Photo>;

/** Teams whose livery is clearly visible in a photo (matched by team-name slug). */
const byTeam: Record<string, Photo> = {
  'inforward-racing': photos.inforward,
  'banked-gp': photos.banked,
  'vega-sport-gp': photos.vega,
  'fox-esports': photos.zandvoort,
  'maryland-simsport': photos.maryland,
  'kv-group': photos.lola,
  '888-vauxhall': photos.vauxhall,
};
export const teamPhoto = (team: string): Photo | undefined => byTeam[slug(team)];

/** Photos taken at a circuit on the calendar, matched by track name. */
const byTrack: Record<string, Photo> = { bahrain: photos.banked, miami: photos.miami, istanbul: photos.istanbul };
export const trackPhoto = (track: string): Photo | undefined => byTrack[track.trim().toLowerCase()];
