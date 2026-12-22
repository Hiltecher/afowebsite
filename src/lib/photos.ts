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
import inforwardZandvoort from '../assets/photos/inforward-zandvoort.jpg';
import northstar from '../assets/photos/northstar-sepang.jpg';
import bankedSepang from '../assets/photos/banked-sepang.jpg';
import sepang from '../assets/photos/sepang-flag.jpg';
import kvJeddah from '../assets/photos/kv-jeddah-pack.jpg';
import insideways from '../assets/photos/insideways-jeddah.jpg';
import grandstand from '../assets/photos/vauxhall-istanbul-stand.jpg';
import above from '../assets/photos/inforward-miami-above.jpg';
import marylandMiami from '../assets/photos/maryland-miami.jpg';
import mantis from '../assets/photos/mantis-dubai.jpg';
import jaap from '../assets/seasons/jaap-wagenvoort.jpg';
import jorge from '../assets/seasons/jorge-caro.jpg';
import ryan from '../assets/seasons/ryan-hawk.jpg';
import auge from '../assets/seasons/auge-rimkunas.jpg';
import petar from '../assets/seasons/petar-prentic.jpg';
import evan from '../assets/seasons/evan-pardy.jpg';
import { slug } from './sheet';

export type Photo = { src: ImageMetadata; alt: string; pos?: string };

// Give each page a photo of its own where possible: check who uses one (search for photos.<name>) before using it again.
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
  inforwardZandvoort: { src: inforwardZandvoort, alt: "Inforward Racing's number 1 car head-on, riding the orange kerb at Zandvoort", pos: '50% 62%' },
  northstar: { src: northstar, alt: "Northstar Racing's number 81 car in front of the Sepang hillside", pos: '50% 62%' },
  bankedSepang: { src: bankedSepang, alt: "Banked GP's number 76 car in evening light at Sepang, palm trees behind", pos: '55% 62%' },
  sepang: { src: sepang, alt: "Banked GP's car passing the Malaysian flag painted on the hillside at Sepang", pos: '50% 62%' },
  kvJeddah: { src: kvJeddah, alt: "KV Group's number 90 car leading a queue of cars through a Jeddah corner", pos: '50% 60%' },
  insideways: { src: insideways, alt: "Insideways Racing's number 5 and 63 cars nose to tail at Jeddah", pos: '50% 62%' },
  grandstand: { src: grandstand, alt: "888 Vauxhall's number 6 car below a full grandstand at Istanbul Park", pos: '52% 60%' },
  above: { src: above, alt: "Inforward Racing's number 87 car from above at Miami, against the turquoise run-off", pos: '50% 45%' },
  marylandMiami: { src: marylandMiami, alt: "Maryland Simsport's number 95 car passing Assetto Formula Open boards at Miami", pos: '52% 60%' },
  mantis: { src: mantis, alt: "Mantis GP's number 21 car turning in at Dubai", pos: '50% 58%' },
} satisfies Record<string, Photo>;

/** Teams whose livery is clearly visible in a photo (matched by team-name slug). */
const byTeam: Record<string, Photo> = {
  'inforward-racing': photos.inforward,
  'banked-gp': photos.bankedSepang,
  'vega-sport-gp': photos.vega,
  'fox-esports': photos.valencia,
  'maryland-simsport': photos.marylandMiami,
  'kv-group': photos.kvJeddah,
  '888-vauxhall': photos.grandstand,
  'northstar-racing': photos.northstar,
  'insideways-racing': photos.insideways,
  'mantis-gp': photos.mantis,
  'clark-7-motorsport': photos.night,
};
export const teamPhoto = (team: string): Photo | undefined => byTeam[slug(team)];

/** Photos taken at a circuit on the calendar, matched by track name. */
const byTrack: Record<string, Photo> = { bahrain: photos.banked, miami: photos.marylandMiami, istanbul: photos.istanbul, jeddah: photos.kvJeddah, sepang: photos.sepang };
export const trackPhoto = (track: string): Photo | undefined => byTrack[track.trim().toLowerCase()];

/** Drivers' own cars in Season 3, for history pages and stories about them (matched by driver-name slug). */
const byDriver: Record<string, Photo> = {
  'jaap-wagenvoort': { src: jaap, alt: "Jaap Wagenvoort's number 1 Sonny GP car in Season 3", pos: '55% 55%' },
  'jorge-caro': { src: jorge, alt: "Jorge Caro's blue Blue Ridge Racing car in Season 3", pos: '50% 68%' },
  'ryan-hawk': { src: ryan, alt: "Ryan Hawk's yellow and black KV Group car in Season 3", pos: '50% 50%' },
  'auge-rimkunas': { src: auge, alt: "Auge Rimkunas's dark red Out for Blood car in Season 3", pos: '50% 50%' },
  'petar-prentic': { src: petar, alt: "Petar Prentic's yellow and black KV Group car in Season 3", pos: '50% 62%' },
  'evan-pardy': { src: evan, alt: "Evan Pardy's blue Blue Ridge Racing car in Season 3", pos: '50% 55%' },
};
export const driverPhoto = (name: string): Photo | undefined => byDriver[slug(name)];
