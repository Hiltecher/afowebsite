import type { APIRoute } from 'astro';
import { art } from '../../lib/hub/art';
export const GET: APIRoute = async () => new Response(JSON.stringify(await art()), { headers: { 'content-type': 'application/json' } });
