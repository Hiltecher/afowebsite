// The title calculator in the browser: taps in, picks and the address out. The rules are in src/lib/title/.
import { decode, encode, type Read } from '../lib/title/link';
import { blocked, fill, firstGap, placeOf, put, table } from '../lib/title/title';
import { esc, leagueOf, PARTS, pickable, raceName, render, type Data, type Part, type State } from '../lib/title/view';
import { ordinal } from '../lib/title/words';

const root = document.querySelector<HTMLElement>('[data-title]'), json = document.querySelector('[data-title-data]')?.textContent;
if (root && json) {
  const d = JSON.parse(json) as Data, part = (p: string) => root.querySelector<HTMLElement>(`[data-part="${p}"]`)!, msg = part('msg'), note = part('note');
  const drawn = Object.fromEntries(PARTS.map((p) => [p, ''])) as Record<Part, string>;
  let s: State;

  const draw = () => {
    const html = render(d, s), on = (document.activeElement as HTMLElement | null)?.dataset?.k;
    for (const p of PARTS) if (html[p] !== drawn[p]) { part(p).innerHTML = drawn[p] = html[p]; part(p).hidden = !html[p]; }
    root.style.setProperty('--lg', leagueOf(d, s).color); root.classList.toggle('tc-two', s.league === 'L2');
    part('picks').hidden = !html.places; part('needs').hidden = !html.needs;
    // Redrawing drops the keyboard's place, so put it back.
    if (on && (document.activeElement as HTMLElement | null)?.dataset?.k !== on) root.querySelector<HTMLElement>(`[data-k="${CSS.escape(on)}"]`)?.focus({ preventScroll: true });
  };
  const say = (text: string, loud = false) => { msg.textContent = text; msg.classList.toggle('sr-only', !loud); };
  const league = () => leagueOf(d, s), race = () => pickable(league()).find((r) => r.id === s.race) ?? pickable(league())[0];
  const gap = (from = 0) => { const r = race(); return r ? firstGap(r, s.picks[s.league], from) : -1; };
  /** Straight to the first race that still has a place open. */
  const settle = () => { const l = league(), open = pickable(l).find((r) => firstGap(r, s.picks[l.id]) >= 0) ?? pickable(l)[0]; s.league = l.id; s.race = open?.id ?? ''; s.at = gap(); s.who = ''; };
  const save = () => { try { history.replaceState(null, '', `${location.pathname}${location.search}${encode(d.season, d.leagues, s)}`); } catch { /* the page works without it */ } };
  const changed = () => { draw(); save(); };

  const told = (r: Read) => {
    const t: string[] = [];
    if (r.problem === 'season') t.push('This link is from another season, so its picks are left out.');
    if (r.problem === 'broken') t.push("Part of this link couldn't be read.");
    if (r.run.length) t.push(`Round ${r.run.sort((a, b) => a - b).join(' and ')} ${r.run.length === 1 ? 'has' : 'have'} been run since this link was made, so the real results are used.`);
    if (r.lost) t.push(`${r.lost} ${r.lost === 1 ? 'pick no longer fits' : 'picks no longer fit'}, so ${r.lost === 1 ? 'that place is' : 'those places are'} open again.`);
    note.textContent = t.join(' '); note.hidden = !t.length;
  };
  const load = () => { const r = decode(location.hash, d.season, d.leagues); s = { league: r.league, side: r.side, picks: r.picks, race: '', at: 0, who: '', more: false, rest: false }; settle(); told(r); say(''); draw(); };

  const pick = (k: string) => {
    const l = league(), r = race(), was = s.picks[l.id], at = placeOf(was, r.id, k), name = l.drivers.find((x) => x.key === k)?.name ?? '';
    if (at >= 0) { s.picks[l.id] = put(l, was, r.id, at, null); s.at = at; say(`${name} taken out. ${ordinal(at + 1)} is next to fill.`); return changed(); }
    if (blocked(l, was, r.id, k) === 'team') { const t = l.seats[r.id][k]; return say(`${l.teams.find((x) => x.key === t)?.name ?? 'That team'} already have ${l.cars} cars in this race.`, true); }
    if (s.at < 0) return say('Every place is filled. Tap one to free it.', true);
    const spot = s.at;
    s.picks[l.id] = put(l, was, r.id, spot, k); s.at = gap(spot + 1);
    const x = table(l, 'drivers', s.picks[l.id]).find((y) => y.key === k)!;
    say(`${name}, ${ordinal(spot + 1)}. Now ${ordinal(x.pos)} on ${x.now[0]} points.`);
    changed();
  };

  root.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button[data-k]');
    if (!b || !root.contains(b) || b.disabled) return;
    const { k, league: to, side, race: r, place, driver } = b.dataset, l = league();
    if (to) { s.league = to as State['league']; s.more = s.rest = false; settle(); say(''); return changed(); }
    if (side) { s.side = side as State['side']; s.who = ''; s.rest = false; return changed(); }
    if (r) { s.race = r; s.at = gap(); say(''); return draw(); }
    if (driver) return pick(driver);
    if (place) { const i = Number(place), d1 = s.picks[l.id][race().id]?.[i]; if (d1) return pick(d1); s.at = i; say(`${ordinal(i + 1)} is next to fill.`); return draw(); }
    if (k === 'fill') {
      const id = race().id, usual = (x: string) => !l.others[id]?.includes(x), order = table(l, 'drivers', s.picks[l.id]).map((x) => x.key);
      s.picks[l.id] = fill(l, s.picks[l.id], id, [...order.filter(usual), ...order.filter((x) => !usual(x))]); s.at = gap(); say(`${raceName(race())} filled in standings order.`); return changed();
    }
    if (k === 'clear') { const { [race().id]: _, ...rest } = s.picks[l.id]; s.picks[l.id] = rest; s.at = 0; say(`${raceName(race())} cleared.`); return changed(); }
    if (k === 'reset') { s.picks[l.id] = {}; settle(); note.hidden = true; say('All picks cleared.'); return changed(); }
    if (k === 'more') { s.more = !s.more; return draw(); }
    if (k === 'rest') { s.rest = !s.rest; return draw(); }
    if (k === 'next') { const all = pickable(l); s.race = all[all.indexOf(race()) + 1]?.id ?? s.race; s.at = gap(); say(''); draw(); part('races').scrollIntoView({ block: 'start' }); part('races').querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true }); return; }
    if (k === 'see') part('result').scrollIntoView({ block: 'start' });
  });
  root.addEventListener('change', (e) => { const t = e.target as HTMLElement; if (t instanceof HTMLSelectElement && t.id === 'tc-who') { s.who = t.value; draw(); } });

  // Sharing: the phone's own share sheet where there is one, otherwise copy, otherwise show the address to copy by hand.
  const share = root.querySelector<HTMLButtonElement>('[data-share]')!, copied = part('copied');
  share.addEventListener('click', async () => {
    save();
    const url = location.href, touch = matchMedia('(pointer: coarse)').matches;
    try { if (touch && navigator.share) { await navigator.share({ title: 'AFO title calculator', url }); return; } } catch (e) { if ((e as Error).name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); copied.textContent = 'Link copied.'; }
    catch { copied.innerHTML = `<input readonly aria-label="Link to copy" value="${esc(url)}" />`; copied.querySelector('input')!.select(); }
  });
  window.addEventListener('hashchange', load);
  load();
}
