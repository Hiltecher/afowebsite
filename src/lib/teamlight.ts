// The colour a team's lights shine in, in the wind tunnel and behind its drivers.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import logos from '../data/logos.json';

/** The team's own colour, or a brighter shade of it when it's too dark to glow. */
const lit = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 2, c = hi - lo;
  if (l >= 0.42 || c === 0) return hex;
  const h = (hi === r ? (g - b) / c + 6 : hi === g ? (b - r) / c + 2 : (r - g) / c + 4) % 6, s = c / (1 - Math.abs(2 * l - 1));
  return `hsl(${Math.round(h * 60)} ${Math.round(Math.max(s, 0.7) * 100)}% 45%)`;
};
// A nearly black team lights up in its logo's colour, if the logo has one.
const ink = async (team: string, color: string) => {
  const file = (logos as Record<string, { file: string; colour?: boolean }>)[team];
  if (!file?.colour || Math.max(...[1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))) > 40) return;
  const { data } = await sharp(readFileSync(join(process.cwd(), 'src/assets/logos', file.file))).resize(48, 48, { fit: 'inside' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < data.length; i += 4) { const px = [data[i], data[i + 1], data[i + 2]]; if (data[i + 3] > 128 && Math.max(...px) - Math.min(...px) > 90) { n++; px.forEach((v, k) => { sum[k] += v; }); } }
  return n > 20 ? `#${sum.map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join('')}` : undefined;
};
export const lights = async (team: string, color: string) => lit((await ink(team, color)) ?? color);
