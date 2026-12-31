// The title calculator's page, as HTML strings: the build renders the first view with these and the browser redraws the parts that change.
import type { TitleLeague } from './data';
import type { Shown } from './link';
import { blocked, needs, placeOf, pointsLeft, table, type Line, type Race } from './title';
import { badge, explain, headline, ordinal, points } from './words';

export type Dress = { color: string; ink: boolean; logo?: string; filter: string };
export type Data = { season: number; leagues: TitleLeague[]; teams: Record<string, Dress>; provisional: number | null };
export type State = Shown & { /** The race being picked, and the place the next driver goes in. */ race: string; at: number; /** Whose needs are showing. */ who: string; more: boolean; rest: boolean };
export const PARTS = ['tabs', 'head', 'races', 'places', 'pool', 'side', 'table', 'needs', 'bar'] as const;
export type Part = (typeof PARTS)[number];

export const esc = (s: string | number) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const raceName = (r: Race) => `Round ${r.round}${r.label ? `, ${r.label}` : ''}`;
export const leagueOf = (d: Data, s: Shown) => d.leagues.find((l) => l.id === s.league) ?? d.leagues[0];
export const pickable = (l: TitleLeague) => l.races.filter((r) => !r.soon);
const count = (l: TitleLeague, s: State, r: Race) => (s.picks[l.id][r.id] ?? []).filter(Boolean).length;
const btn = (k: string, body: string, attrs = '', cls = '') => `<button type="button" data-k="${esc(k)}" ${cls ? `class="${cls}" ` : ''}${attrs}>${body}</button>`;
const tile = (d: Data, team: string, cls: string) => { const t = d.teams[team]; return `<span class="${cls}" style="background:${esc(t?.color ?? '#3a3a3a')}">${t?.logo ? `<img src="${esc(t.logo)}" alt="" loading="lazy" style="filter:${esc(t.filter)}" />` : ''}</span>`; };

/** The driver the "What they need" part opens on: the best placed one who hasn't settled it either way. */
export const firstWho = (lines: Line[]) => (lines.find((l) => l.status === 'in') ?? lines[0])?.key ?? '';

export function render(d: Data, s: State): Record<Part, string> {
  const l = leagueOf(d, s), picks = s.picks[l.id], races = pickable(l), lines = table(l, s.side, picks), over = !pointsLeft(l, s.side, picks), any = Object.keys(picks).length > 0;
  const race = races.find((r) => r.id === s.race) ?? races[0], here = race ? picks[race.id] ?? [] : [], name = (k: string) => l.drivers.find((x) => x.key === k)?.name ?? k;
  const seat = (k: string) => (race && l.seats[race.id][k]) || '', teamName = (k: string) => l.teams.find((t) => t.key === k)?.name ?? '';
  const sides = (id: string) => `<div class="tc-sides" role="group" aria-label="Drivers or teams">${(['drivers', 'teams'] as const).map((x) => btn(`${id}-${x}`, x === 'drivers' ? 'Drivers' : 'Teams', `data-side="${x}" aria-pressed="${s.side === x}"`, 'tc-side')).join('')}</div>`;

  // Black band: league, then the state of the title.
  const tabs = d.leagues.length > 1 ? d.leagues.map((x) => btn(`l-${x.id}`, `<span class="display">${esc(x.name)}</span>`, `data-league="${x.id}" aria-pressed="${x.id === l.id}" style="--e:${x.color}"`, 'tc-league')).join('') : '';
  const left = pointsLeft(l, s.side), n = l.races.length, stage = !l.after.round ? 'Before the first round' : n ? `After Round ${l.after.round}, ${l.after.track}` : `Season ${d.season} is over`;
  const quiet = l.busy !== null, leader = lines[0];
  const head = `<p class="tc-kick">${any ? 'With your picks' : esc(stage)}</p><h2 class="display">${esc(quiet ? `Round ${l.busy} is still going in` : headline(lines, s.side, over, any))}</h2><p class="tc-sub">${
    quiet ? 'The results are only partly in, so nobody is called champion or out yet. Check back soon.'
      : !n ? `Final total: ${points(leader.now[0])}.`
        : any ? (over ? 'Every scoring place is picked.' : `${points(pointsLeft(l, s.side, picks))} still open for ${s.side === 'teams' ? 'a team' : 'a driver'}.`)
        : `${s.side === 'teams' ? 'A team' : 'A driver'} can still score ${points(left)} in the ${n === 1 ? 'last race' : `${n} races left`}.${l.races.some((r) => r.soon) ? ' Rounds not on the sheet yet are counted at the most they can be worth.' : ''}`}</p>`;

  const nav = races.length > 1 ? races.map((r) => { const c = count(l, s, r); return btn(`r-${r.id}`, `<b class="num">${r.round}${r.label ? `<small>${esc(r.label.replace('Sprint ', 'S'))}</small>` : ''}</b><span>${esc(r.track)}</span><i>${c ? `${c} of ${r.points.length}` : 'Empty'}</i>`, `data-race="${r.id}" aria-pressed="${r === race}" aria-label="${esc(`${raceName(r)}, ${r.track}, ${c} of ${r.points.length} places picked`)}"`, 'tc-race'); }).join('') : '';

  const places = !race ? '' : `<div class="tc-rh"><h3 class="display">${esc(raceName(race))}</h3><p>${esc(race.track)}. ${race.points.length} places score.</p></div>
    <ol class="tc-places" style="--rows:${Math.ceil(race.points.length / 2)}">${race.points.map((p, i) => { const k = here[i], on = !k && i === s.at; return `<li>${btn(`p-${i}`,
      `<b class="num">${i + 1}</b>${k ? tile(d, seat(k), 'tc-tab') : ''}<span>${k ? esc(name(k)) : on ? 'Pick a driver' : ''}</span><small>${p}</small>`,
      `data-place="${i}"${k ? '' : ` aria-pressed="${on}"`} aria-label="${esc(`${ordinal(i + 1)}, ${points(p)}: ${k ? `${name(k)}. Take out` : on ? 'empty, next to fill' : 'empty. Fill this one next'}`)}"`, k ? 'tc-place full' : 'tc-place')}</li>`; }).join('')}</ol>`;

  const order = lines.length && race ? table(l, 'drivers', picks).map((x) => x.key).filter((k) => k in l.seats[race.id]) : [], rest = race ? l.others[race.id] ?? [] : [];
  const chip = (k: string) => { const at = placeOf(picks, race.id, k), no = blocked(l, picks, race.id, k) === 'team' || (at < 0 && s.at < 0);
    return btn(`d-${k}`, `${tile(d, seat(k), 'tc-logo')}<span>${esc(name(k))}</span>${at >= 0 ? `<b class="num">${at + 1}</b>` : ''}`,
      `data-driver="${esc(k)}" aria-pressed="${at >= 0}"${no ? ' aria-disabled="true"' : ''} aria-label="${esc(`${name(k)}${seat(k) ? `, ${teamName(seat(k))}` : ''}${at >= 0 ? `, ${ordinal(at + 1)}. Take out` : ''}`)}"`, 'tc-chip'); };
  const next = race ? races[races.indexOf(race) + 1] : undefined, shown = order.filter((k) => !rest.includes(k)), hidden = order.filter((k) => rest.includes(k));
  const pool = !race ? '' : `<div class="tc-tools">${btn('fill', 'Fill in standings order', here.filter(Boolean).length === race.points.length ? 'disabled' : '', 'tc-link')}${btn('clear', 'Clear this race', here.some(Boolean) ? '' : 'disabled', 'tc-link')}${races.length > 1 ? btn('reset', 'Clear everything', any ? '' : 'disabled', 'tc-link') : ''}</div>
    <div class="tc-pool" role="group" aria-label="Drivers">${shown.map(chip).join('')}</div>
    ${hidden.length ? `${btn('more', `${s.more ? 'Hide' : 'Show'} reserves and others (${hidden.length})`, `aria-expanded="${s.more}"`, 'tc-link tc-more')}${s.more ? `<div class="tc-pool" role="group" aria-label="Reserves and others">${hidden.map(chip).join('')}</div>` : ''}` : ''}
    ${next ? btn('next', `Next: ${esc(raceName(next))}, ${esc(next.track)}`, '', 'btn btn-black tc-next') : ''}`;

  // The table. Anyone on nought with no chance is folded away.
  const row = (x: Line) => { const t = s.side === 'teams' ? x.key : (d.leagues.length && l.teams.find((q) => q.name === l.teamOf[x.key])?.key) || '', b = quiet ? '' : badge(x.status, over);
    return `<tr${!quiet && x.status === 'out' && !over ? ' class="tc-gone"' : ''}><td class="pos">${x.pos}${x.tied && x.now[0] ? '<small>=</small>' : ''}</td>${any ? `<td class="tc-mv">${x.up ? `<span aria-hidden="true">${x.up > 0 ? '▲' : '▼'}${Math.abs(x.up)}</span><span class="sr-only">${x.up > 0 ? 'up' : 'down'} ${Math.abs(x.up)}</span>` : ''}</td>` : ''}
      <td class="name"><span class="tab" style="background:${esc(d.teams[t]?.color ?? l.colors[l.teamOf[x.key]] ?? '#3a3a3a')}"></span>${esc(x.name)}${b ? `<span class="tc-badge" data-s="${x.status}">${esc(b)}</span>` : ''}</td>${any ? `<td class="gap">${x.picked ? `+${x.picked}` : ''}</td>` : ''}<td class="pts">${x.now[0]}</td></tr>`; };
  const rows = lines.filter((x) => x.now[0] > 0), zero = lines.filter((x) => !(x.now[0] > 0)), main = rows.length ? rows : lines, folded = rows.length ? zero : [], tied = main.some((x, i) => i && x.now[0] === main[i - 1].now[0]);
  const thead = `<thead><tr><th>Pos</th>${any ? '<th class="tc-mv"><span class="sr-only">Places gained or lost</span></th>' : ''}<th class="tc-n">${s.side === 'teams' ? 'Team' : 'Driver'}</th>${any ? '<th class="r">Picks</th>' : ''}<th class="r">Points</th></tr></thead>`;
  const tbl = `<table class="tower tower-light tc-tower">${thead}<tbody>${main.map(row).join('')}${s.rest ? folded.map(row).join('') : ''}</tbody></table>
    ${folded.length ? btn('rest', s.rest ? 'Hide those without a point' : `Show ${folded.length} without a point`, `aria-expanded="${s.rest}"`, 'tc-link tc-more') : ''}
    ${tied ? '<p class="tc-foot">Level on points? The one with more race wins goes ahead.</p>' : ''}`;

  const who = lines.some((x) => x.key === s.who) ? s.who : firstWho(lines), say = who && !quiet ? needs(l, s.side, picks, who) : null;
  const need = quiet || !say || !n ? '' : `<div><h2 class="display">What they need</h2><p class="tc-pick"><label for="tc-who">${s.side === 'teams' ? 'Team' : 'Driver'}</label><select id="tc-who" data-k="who">${lines.map((x) => `<option value="${esc(x.key)}"${x.key === who ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></p></div>
    <div><div class="tc-say" aria-live="polite">${explain(say, s.side).map((t) => `<p>${esc(t)}</p>`).join('')}</div><p class="tc-foot">${any ? 'With your picks counted. ' : ''}Worked out on points and wins only. Bans and who turns up aren't counted.</p></div>`;

  const bar = any && !quiet ? `<span>${lines.slice(0, 2).map((x) => `<b>${x.pos} ${esc(x.name)}</b> ${x.now[0]}`).join('<br />')}</span>${btn('see', 'See the table', '', 'btn')}` : '';
  return { tabs, head: `${head}${sides('top')}`, races: nav, places, pool, side: sides('table'), table: tbl, needs: need, bar };
}
