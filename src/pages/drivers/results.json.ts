// Every race's finishing order in one small file, fetched by the head to head on the driver pages when someone gets that far.
import type { APIRoute } from 'astro';
import { getBook } from '../../lib/driver/data';

export const GET: APIRoute = async () => new Response(JSON.stringify(await getBook()), { headers: { 'Content-Type': 'application/json' } });
