// The market's part of the five-minute timer: wake it, then send what it wants posted. The market does its own work inside its Durable Object, which has
// far more computing time than a timer does; this only carries messages to Discord.
import type { Deps } from './bot';
import { coinEmoji } from './market-discord';
import { withCoins } from './market-posts';

export async function marketTick(d: Deps): Promise<string[]> {
  if (!d.market || !d.discord) return [];
  const r = (await d.market({ op: 'tick' })) as { log?: string[]; posts?: { id: string; channel: string; body: unknown }[]; error?: string }, log = [...(r.log ?? [])];
  if (r.error) log.push(`market: ${r.error}`);
  for (const p of r.posts ?? []) {
    let error = '';
    await d.discord.post(p.channel, withCoins(p.body, await coinEmoji(d))).catch((e) => { error = String(e?.message ?? e); });
    await d.market({ op: 'sent', id: p.id, sent: !error, error });
    log.push(`market post ${p.id}: ${error || 'sent'}`);
  }
  return log;
}
