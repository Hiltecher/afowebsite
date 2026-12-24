// Which circuit a race was at. Season 5's Results tabs name the circuit. The older archives only name the Grand Prix, so those are listed here.
import type { TeamRace } from './sheet';

// Seasons 3 and 4 are filed by Grand Prix, Season 5 by circuit. One name per circuit, or a track counts twice.
const CIRCUIT: Record<number, Record<string, string>> = {
  3: { Australian: 'Albert Park', British: 'Donington', Dutch: 'Zandvoort', Hungarian: 'the Hungaroring', Austrian: 'the Red Bull Ring', Bahrain: 'Bahrain', Italian: 'Imola' },
  4: { Australian: 'Albert Park', 'United States': 'Miami', Turkish: 'Istanbul', Canadian: 'Montreal', British: 'Donington', French: 'Le Mans', Japanese: 'Suzuka', Dutch: 'Zandvoort', Spanish: 'Valencia', German: 'the Nürburgring' },
};
type Where = Pick<TeamRace, 'label' | 'season'>;
/** Where a race was: "Round 6 Silverstone" and Season 4's "Round 7 British GP S1" become Silverstone and Donington. */
export const place = (r: Where) => {
  const name = r.label.replace(/^Round \d+ /, '').replace(/ (R\d|S\d|Final)$/, '').trim();
  return CIRCUIT[r.season]?.[name.replace(/ GP$/, '')] ?? name;
};
/** The circuit, or null where the record only says "German GP": the same country can mean two circuits, so those races aren't counted by track. */
export const circuit = (r: Where) => { const p = place(r); return / GP$/.test(p) || !/^Round \d+ /.test(r.label) ? null : p; };
