// The head to head as HTML strings: the build draws the first one and the browser draws the rest (src/scripts/duel.ts).
import type { Duel, Person, Side } from './duel';

export const esc = (s: string | number) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const times = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const fin = (p: number | 'DNF') => (p === 'DNF' ? 'DNF' : p);
const tidy = (n: number) => Math.round(n * 10) / 10;

/** The result in a sentence. Also what a screen reader hears when the driver is changed. */
export function verdict(d: Duel): string {
  const n = d.meetings.length, [a, b] = [d.a.name, d.b.name];
  if (!n) return !d.b.races ? `${b} has not raced yet.` : `${a} and ${b} have never started the same race.`;
  const top = d.ahead > d.behind ? a : b, hi = Math.max(d.ahead, d.behind);
  const line = !hi ? `${a} and ${b} have shared ${times(n, 'race')}, and neither finished.`
    : d.ahead === d.behind ? `Level: ${a} and ${b} have each finished ahead ${hi === 1 ? 'once' : `${hi} times`} in ${n} races.`
      : n === 1 ? `${top} finished ahead in the only race they have shared.` : `${top} finished ahead in ${hi} of the ${n} races they have shared.`;
  const both = hi && d.level ? ` In ${d.level === 1 ? 'one' : d.level}, neither finished.` : '';
  // The latest run, folded into the first sentence when it's the leader's own.
  const s = d.streak && d.streak.n >= 2 && d.streak.n < n ? d.streak : null, ran = s && (s.side === 'a' ? a : b);
  return (s && d.ahead !== d.behind && ran === top ? line.replace(/\.$/, `, including the last ${s.n}.`) + both : line + both + (s ? ` ${ran} was ahead in the last ${s.n}.` : ''));
}

const half = (p: Person, score: number, helmet: string, side: string, met: boolean) => {
  const name = `<span class="display">${esc(p.name)}</span>`;
  return `<div class="dl-half dl-${side} ${p.ink ? 'dl-ink' : ''}" style="background-color:${esc(p.color)}"><img src="${esc(helmet)}" alt="" width="358" height="400" loading="lazy" decoding="async" />
<div class="dl-who">${met ? `<p class="num dl-score">${score}</p>` : ''}<p class="dl-name">${side === 'b' && p.page ? `<a href="${esc(p.page)}">${name}</a>` : name}</p><p class="dl-sub">${esc(p.sub)}</p></div></div>`;
};
type Cell = string | number | null;
const rows = (d: Duel, list: [string, Cell, Cell, 'a' | 'b' | null][]) => list.filter(([, a, b]) => a !== null || b !== null).map(([what, a, b, best]) =>
  `<div><dt>${esc(what)}</dt><dd class="num ${best === 'b' ? 'dl-low' : ''}"><span class="sr-only">${esc(d.a.name)}: </span>${a ?? 'None'}</dd><dd class="num ${best === 'a' ? 'dl-low' : ''}"><span class="sr-only">${esc(d.b.name)}: </span>${b ?? 'None'}</dd></div>`).join('');
const less = (a: number | null, b: number | null) => (a === b ? null : b === null || (a !== null && a < b) ? 'a' : 'b');
const more = (a: number, b: number) => (a === b ? null : a > b ? 'a' : 'b');

const FIRST = 5;
/** `helmet` is this page's driver, looking right at the other one. */
export function view(d: Duel, helmet: string, season: number): string {
  const { a, b } = d.sides, list = [...d.meetings].reverse(), mean = (s: Side) => s.average?.toFixed(1) ?? null;
  const race = (m: Duel['meetings'][number]) => `<tr><th scope="row">${m.href ? `<a href="${esc(m.href)}">${esc(m.label)}</a>` : `<b>${esc(m.label)}</b>`}<span>${esc(m.when)}</span></th><td><span class="num ${m.winner === 'a' ? 'dl-won' : ''}">${fin(m.a)}</span></td><td><span class="num ${m.winner === 'b' ? 'dl-won' : ''}">${fin(m.b)}</span></td></tr>`;
  const table = (rows: typeof list, head: boolean) => `<table class="dl-races"><thead${head ? '' : ' class="sr-only"'}><tr><th scope="col">Race</th><th scope="col">${esc(d.a.name)}</th><th scope="col">${esc(d.b.name)}</th></tr></thead><tbody>${rows.map(race).join('')}</tbody></table>`;
  const n = list.length, p = d.points, facts: Parameters<typeof rows>[1] = [
    ['Best finish', a.best, b.best, less(a.best, b.best)], ['Average finish', mean(a), mean(b), less(a.average, b.average)],
    ...(a.dnfs + b.dnfs ? [['DNFs', a.dnfs, b.dnfs, less(a.dnfs, b.dnfs)] as [string, Cell, Cell, 'a' | 'b' | null]] : []),
    [`Points in Season ${season}, ${p?.rounds === 1 ? 'the round' : `the ${p?.rounds} rounds`} both started`, p && tidy(p.a), p && tidy(p.b), p && more(p.a, p.b)],
    ...(d.a.elo && d.b.elo ? [['ELO rating now', d.a.elo, d.b.elo, more(d.a.elo, d.b.elo)] as [string, Cell, Cell, 'a' | 'b' | null]] : []),
  ];
  return `<div class="dl-face">${half(d.a, d.ahead, helmet, 'a', n > 0)}${half(d.b, d.behind, d.b.helmet, 'b', n > 0)}</div>
<div class="dl-body"><p class="dl-say">${esc(verdict(d))}</p>${d.rival ? `<p class="dl-more"><a href="/rivalries/${esc(d.rival.id)}">Their teams' rivalry: ${esc(d.rival.title)}</a></p>` : ''}
<dl class="dl-rows">${rows(d, facts)}</dl>
${n ? table(list.slice(0, FIRST), true) : ''}${n > FIRST ? `<details><summary>${n - FIRST === 1 ? 'The other race' : `The other ${n - FIRST} races`}</summary>${table(list.slice(FIRST), false)}</details>` : ''}</div>`;
}
