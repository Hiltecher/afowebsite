// The words and numbers on each AFO Wrapped slide, worked out from one driver's year.
import { YEAR, type Story } from './wrapped';
import { ordinal } from './profiles';
export const n = (x: number) => x.toLocaleString('en-GB');

export function tell(d: Story, drivers: number) {
  const the = (t: string) => (/\bGP\b/.test(t) ? `the ${t}` : t);
  const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  const first = d.name.split(' ')[0], s = d.server;
  const race = (c: number) => `${n(c)} race${c === 1 ? '' : 's'}`;
  const hours = s ? Math.round(s.mins / 60) : 0;
  const secs = (ms: number) => (ms / 1000).toFixed(3);
  const b = d.best, v = d.rival;
  const bestLine = b ? [`Season ${b.season}.`, b.beat ? `You finished ahead of ${b.beat} ${b.beat === 1 ? 'driver' : 'drivers'}${b.scalp ? `, ${b.scalp} included` : ''}.` : '', b.count > 1 ? `You did it ${b.count === 2 ? 'twice' : `${b.count} times`} this year.` : ''].filter(Boolean).join(' ') : '';
  const rivalLine = !v ? '' : v.ahead * 2 > v.met ? `You came out ahead in ${v.ahead} of your ${v.met} races together.` : v.ahead * 2 === v.met ? `And after ${v.met} races together, it's dead level.` : `${YEAR + 1} is your chance to settle it.`;
  const charge = s?.charge && s.charge.from - s.charge.to >= 3 ? s.charge : null, hasLaps = !!s && s.laps >= 20;
  const time = s ? (hours >= 2 ? `That's ${n(hours)} hours at the wheel since March` : `That's ${n(s.mins)} minutes at the wheel since March`) : '';
  const present = d.everyRound && d.races >= 6 ? ' You never missed one.' : '';
  const blink = !!s?.close && s.close.ms <= 100;
  const more = d.lapsRank === 1 ? ' Nobody did more.' : d.lapsRank && d.lapsRank <= Math.ceil(drivers / 3) ? ` Only ${d.lapsRank - 1} ${d.lapsRank === 2 ? 'driver' : 'drivers'} did more.` : '';
  const extras = s ? ([['Pole', 'Poles', s.poles], ['Fastest lap', 'Fastest laps', s.fastest], ['Lap led', 'Laps led', s.led]] as const).filter(([, , v]) => v > 0) : [];
  const tally = ([['Win', 'Wins', d.wins], ['Podium', 'Podiums', d.podiums], ['Top 10', 'Top 10s', d.top10], ['Point', 'Points', d.points]] as const).filter(([, , v]) => v > 0);
  const hasTally = tally.length > 0;
  // The rating line, only for years that ended clearly higher than they began.
  const up = d.elo && d.elo.gain >= 10 && d.elo.line.length > 2 ? d.elo : null;
  const line = up ? (() => { const lo = Math.min(...up.line), hi = Math.max(...up.line), w = 1000 / (up.line.length - 1); return up.line.map((v, i) => `${(i * w).toFixed(1)},${(280 - ((v - lo) / Math.max(1, hi - lo)) * 260).toFixed(1)}`).join(' '); })() : '';
  const team = `background-color:${d.color};color:${d.textOn === 'ink' ? '#000' : '#fff'}`, dark = 'background-color:#000;color:#fff', white = 'background-color:#fff;color:#000', red = 'background-color:#ff0000;color:#000';
  // A red team already fills half the slides, so the league's red steps aside for them.
  const [cr, cg, cb] = [1, 3, 5].map((i) => parseInt(d.color.slice(i, i + 2), 16)), reddish = cr > 150 && cg < 70 && cb < 70, pop = reddish ? white : red;
  // Team colours too dark to read on black turn white there.
  const bright = cr * 0.299 + cg * 0.587 + cb * 0.114 < 70 ? '#fff' : d.color;
  const card = { name: d.name, team: d.team, number: d.number, color: d.color, ink: d.textOn === 'ink', helmet: d.helmet.left, trait: d.trait.name, year: YEAR,
    stats: ([[d.races === 1 ? 'Race' : 'Races', n(d.races)], d.wins ? [d.wins === 1 ? 'Win' : 'Wins', n(d.wins)] : null, d.podiums ? [d.podiums === 1 ? 'Podium' : 'Podiums', n(d.podiums)] : null, d.best ? ['Best finish', ordinal(d.best.pos)] : null, d.points ? ['Points', n(d.points)] : null, s && s.laps ? ['Laps driven', n(s.laps)] : null, d.elo ? ['Peak ELO', n(d.elo.peak)] : null] as ([string, string] | null)[]).filter(Boolean).slice(0, 6), url: `afoleague.uk/wrapped/${d.id}` };
  return { the, list, first, s, race, secs, extras, tally, up, line, team, dark, red, white, pop, bright, bestLine, rivalLine, charge, hasLaps, time, present, blink, more, hasTally, card };
}
