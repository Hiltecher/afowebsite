// What the title calculator says. Only things title.ts has worked out to be true. Plain text: whoever shows it escapes it.
import type { Line, Needs, Side, Status } from './title';

export const ordinal = (n: number) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
export const points = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`;
const list = (x: string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`);

export function badge(status: Status, over: boolean): string {
  if (status === 'champion') return 'Champion';
  if (over) return status === 'out' ? '' : 'Level on points and wins';
  return { safe: "Can't be passed, only matched", in: 'Can still win', level: 'Can only draw level', out: "Can't win" }[status];
}

/** The line at the top. `over`: no race left to score in. */
export function headline(lines: Line[], side: Side, over: boolean, picked: boolean): string {
  const champ = lines.find((l) => l.status === 'champion'), have = side === 'teams' ? 'are' : 'is';
  if (champ) return picked ? `${champ.name} ${side === 'teams' ? 'win' : 'wins'} the title` : `${champ.name} ${have} champion${side === 'teams' ? 's' : ''}`;
  const top = lines.filter((l) => l.status !== 'out');
  if (over) return `${list(top.map((l) => l.name))} are level`;
  const can = lines.filter((l) => l.status === 'in'), who = side === 'teams' ? 'team' : 'driver';
  if (can.length === 1) return `Only ${can[0].name} can still win outright`;
  return can.length === lines.length ? `Every ${who} can still win` : `${can.length || top.length} ${who}s can still win`;
}

/** Everything worth saying about one driver or team. */
export function explain(n: Needs, side: Side): string[] {
  const { me, left } = n, t = side === 'teams', has = t ? 'have' : 'has', is = t ? 'are' : 'is', M = Math.round((me.max[0] - me.now[0]) * 100) / 100, b = n.behind;
  const races = left === 1 ? 'the last race' : left === 2 ? 'both races left' : `all ${left} races left`, win = n.taken ? `taking the best places still open in ${races}` : t ? `finishing first and second in ${races}` : `winning ${races}`;
  if (me.status === 'champion') return [`${me.name} ${has} won the title. Nobody can catch ${points(me.now[0])}.`];
  if (!b && me.status !== 'in') return [];
  if (me.status === 'safe' && !M) return [`${me.name} and ${b!.name} finish level on points and wins.`];
  if (me.status === 'safe') return [`Nobody can pass ${me.name} any more. The best ${b!.name} can do is draw level on points and wins.`];
  if (me.status === 'level') return [`The best ${me.name} can do is draw level with ${b!.name} on points and wins.`];
  if (me.status === 'out') {
    const gap = Math.round((b!.now[0] - me.now[0]) * 100) / 100;
    if (!M) return [gap > 0 ? `${me.name} can't win the title. ${b!.name} ${is} ${points(gap)} ahead, with nothing left to score.` : `${me.name} can't win the title. ${b!.name} ${has} the same points and more wins.`];
    return [gap > M ? `${me.name} can't win the title. ${b!.name} ${is} ${points(gap)} ahead and only ${M} ${M === 1 ? 'is' : 'are'} left.`
      : `${me.name} can't win the title. The best result left only draws level with ${b!.name} on points, and ${b!.name} would have more wins.`];
  }
  const out: string[] = [];
  if (n.place) {
    out.push(n.place > 1 ? `${me.name} ${t ? 'win' : 'wins'} the title by finishing ${ordinal(n.place)} or better in ${races}, whatever anyone else does.` : `${me.name} ${t ? 'win' : 'wins'} the title by ${win}, whatever anyone else does.`);
    if (n.over !== undefined) out.push(n.over > 0 ? `Scoring more than ${points(n.over)} from the ${left === 1 ? 'last race' : 'races left'} is enough too.` : 'Any points at all are enough too.');
  } else {
    const h = n.help.slice(0, 3).map((r, i) => `${r.name}${i ? '' : ' to score'} ${r.points === 0 ? 'nothing' : `${r.under ? 'less than' : 'no more than'} ${points(r.points)}`}`), more = n.help.length - 3;
    out.push(`${me.name} ${t ? 'need' : 'needs'} help. Even ${win} isn't sure to be enough.`);
    out.push(`${me.name} would also need ${list(h)} from the ${left === 1 ? 'last race' : 'races left'}${more > 0 ? `, and ${more} more ${t ? 'team' : 'driver'}${more === 1 ? '' : 's'} to drop points` : ''}.`);
  }
  const e = n.earliest;
  if (e) out.push(e.next ? `${me.name} can win it at Round ${e.round}, ${e.track}, by leaving with a lead of more than ${points(e.lead)}.${e.gap > 0 ? ` The lead is ${e.gap} now.` : ''}`
    : `The earliest ${me.name} can win it is Round ${e.round}, ${e.track}, with a lead of more than ${points(e.lead)} after it.`);
  return out;
}
