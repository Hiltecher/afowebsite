// What the market says about time left and about winning and losing. Shared, so that the website and Discord always say the same.
const s = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const num = (n: number) => n.toLocaleString('en-GB');

/** Shown on a slip with two or more picks. */
export const PARLAY_RULE = 'Every pick has to come in. One miss and the bet loses.';

/** Time left, as somebody would say it: days and hours when it is far off, minutes and seconds in the last hour. */
export function timeLeft(ms: number): string {
  const t = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(t / 86_400), h = Math.floor(t / 3600) % 24, m = Math.floor(t / 60) % 60, sec = t % 60;
  if (d) return `${s(d, 'day')}${h ? ` ${s(h, 'hour')}` : ''}`;
  if (h) return `${s(h, 'hour')}${m ? ` ${m} min` : ''}`;
  return m ? `${m} min ${String(sec).padStart(2, '0')} sec` : `${sec} sec`;
}

/** Why a finished parlay paid what it did, or null if every pick came in. */
export function parlayWhy(b: { status: string; labels: string[]; outs: (string | null)[] | null }): string | null {
  const n = b.labels.length, of = (x: string) => b.outs?.filter((o) => o === x).length ?? 0, lost = of('lost'), off = of('void');
  if (n < 2 || !b.outs) return null;
  if (b.status === 'lost' && lost) return lost === n ? 'Every pick missed.' : `${lost} of ${n} picks missed, so the whole bet lost.`;
  if (b.status === 'won' && off) return `${s(off, 'pick')} didn't count, so it paid on the other${n - off === 1 ? '' : ` ${n - off}`}.`;
  if (b.status === 'void') return "None of these picks counted.";
  return null;
}

/** Somebody's round once it is settled (Engine.over). `season`: season title bets from earlier rounds that were settled with it. */
export type Over = { round: number; stake: number; back: number; won: number; lost: number; off: number; open: number; season?: number };
/** What a round came to, in plain words. Null if they had no bets on it. `coins`: how an amount is written. */
export function overall(o: Over, coins = (n: number) => `${num(n)} ${n === 1 ? 'coin' : 'coins'}`): { head: string; says: string } | null {
  const net = o.back - o.stake, counted = o.won + o.lost, all = counted + o.off, on = `Round ${o.round}`, rest: string[] = [];
  if (!all && !o.open) return null;
  if (!all) return { head: 'Nothing settled yet', says: `You have ${s(o.open, 'bet')} on ${on} still open.` };
  if (counted) {
    rest.push(`You bet ${num(o.stake)} on ${on} and got ${o.back ? num(o.back) : 'nothing'} back.`);
    rest.push(counted === 1 ? (o.won ? 'Your bet came in.' : "Your bet didn't come in.") : o.won ? `${o.won === counted ? `All ${counted}` : `${o.won} of ${counted}`} bets came in.` : `None of your ${counted} bets came in.`);
    if (o.off) rest.push(`${s(o.off, 'more bet', 'more bets')} didn't count, so you got those coins back.`);
  } else rest.push(all === 1 ? `Your bet on ${on} didn't count, so you got ${num(o.back)} back.` : `None of your bets on ${on} counted, so you got all ${num(o.back)} back.`);
  if (o.season) rest.push('Season title bets from earlier rounds are in here too.');
  if (o.open) rest.push(`${s(o.open, 'bet is', 'bets are')} still open and not counted here.`);
  return { head: !counted ? 'You got your coins back' : net > 0 ? `You won ${coins(net)} overall` : net < 0 ? `You lost ${coins(-net)} overall` : 'You broke even', says: rest.join(' ') };
}
