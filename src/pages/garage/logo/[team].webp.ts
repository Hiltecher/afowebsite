// A team's logo cut to its edges in the one colour its shirts and sign carry (or its own colours, for the few that keep them). Used by Workshop.astro.
import type { APIRoute } from 'astro';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import manifest from '../../../data/logos.json';
import { getProfiles } from '../../../lib/profiles';

type Logo = { file: string; colour?: boolean };
export async function getStaticPaths() {
  return ((await getProfiles())?.teams ?? []).filter((t) => (manifest as Record<string, Logo>)[t.name]).map((t) => ({ params: { team: t.id }, props: { logo: (manifest as Record<string, Logo>)[t.name], ink: t.textOn === 'ink' } }));
}
export const GET: APIRoute = async ({ props }) => {
  const { logo, ink } = props as { logo: Logo; ink: boolean };
  const cut = await sharp(readFileSync(join(process.cwd(), 'src/assets/logos', logo.file))).ensureAlpha().trim().resize(480, 300, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });
  if (!logo.colour) for (let i = 0; i < cut.data.length; i += 4) cut.data[i] = cut.data[i + 1] = cut.data[i + 2] = ink ? 12 : 250;
  return new Response(new Uint8Array(await sharp(cut.data, { raw: cut.info }).webp({ quality: 88 }).toBuffer()), { headers: { 'content-type': 'image/webp' } });
};
