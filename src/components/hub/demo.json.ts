import type { APIRoute } from 'astro';
import { demoGrid } from '../../lib/hub/art';
export const GET: APIRoute = async () => new Response(JSON.stringify(await demoGrid()), { headers: { 'content-type': 'application/json' } });
