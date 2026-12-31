// A made-up helmet on a real car, for trying "Your helmet" on a preview. Drawn by the page's own code. Only built for previews.
import type { APIRoute } from 'astro';
import { readFileSync } from 'node:fs';
const at = (n: string) => `data:image/webp;base64,${readFileSync(`src/components/hub/demo-helmet/${n}.webp`).toString('base64')}`;
export const GET: APIRoute = () => new Response(JSON.stringify({ car: 'northstar-racing-81', helmet: ['left', 'right', 'small', 'front', 'back'].map(at), front: at('car-front'), right: at('car-right') }), { headers: { 'content-type': 'application/json' } });
