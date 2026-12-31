// Data for the constructors' points chart on the standings page: each team's running total after every round raced.
import type { Row } from './sheet';

export type Series = { name: string; color: string; pos: number; totals: number[] };
export type Chart = { rounds: { round: number; track: string }[]; series: Series[]; max: number };

/**
 * Running points per team. totals[0] is 0 (before round 1), then one value per raced round. A round counts as
 * raced once any team has points recorded for it; a sprint weekend is one round (its sessions are summed in the sheet).
 */
export function cumulative(teams: Pick<Row, 'name' | 'color' | 'pos' | 'rounds'>[]): Chart {
  const all = teams[0]?.rounds ?? [];
  const raced = all.filter((r) => teams.some((t) => t.rounds?.find((x) => x.round === r.round)?.pts != null));
  const series = [...teams].sort((a, b) => a.pos - b.pos).map((t) => {
    let sum = 0;
    const totals = [0, ...raced.map((r) => (sum += t.rounds?.find((x) => x.round === r.round)?.pts ?? 0))];
    return { name: t.name, color: t.color, pos: t.pos, totals: totals.map((v) => Math.round(v * 10) / 10) };
  });
  return { rounds: raced.map((r) => ({ round: r.round, track: r.track })), series, max: Math.max(0, ...series.flatMap((s) => s.totals)) };
}

/**
 * Spread label positions (0 at the top, 1 at the bottom) so neighbours are at least `gap` apart, keeping their
 * order and staying inside 0..1. Used for the team names at the right-hand end of the lines.
 */
export function dodge(ys: number[], gap: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y || a.i - b.i);
  const out = order.map((o) => o.y);
  for (let k = 1; k < out.length; k++) out[k] = Math.max(out[k], out[k - 1] + gap);
  const over = out.length ? out[out.length - 1] - 1 : 0;
  if (over > 0) {
    out[out.length - 1] = 1;
    for (let k = out.length - 2; k >= 0; k--) out[k] = Math.min(out[k], out[k + 1] - gap);
  }
  if (out[0] < 0) { // more labels than fit: share the height evenly
    const step = out.length > 1 ? 1 / (out.length - 1) : 0;
    out.forEach((_, k) => (out[k] = k * step));
  }
  const res = new Array<number>(ys.length);
  order.forEach((o, k) => (res[o.i] = out[k]));
  return res;
}
