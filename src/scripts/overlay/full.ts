// Starting grid, full screen: each row fills the picture, cut on the diagonal, and slams shut over the one before.
import { rowsOf, type Slot } from '../../lib/overlay/grid';
import { el, gap, img, lap, logo, man, squeeze } from './parts';

export type Show = { all: Slot[]; each: number; title: string; where: string; pause: (ms: number) => Promise<boolean> };

const half = (s: Slot, side: 'l' | 'r') => {
  const h = el('div', `half ${side}${s.ink ? ' ink' : ''}${s.pos > 9 ? ' two' : ''}`), cut = el('div', 'cut'), bar = el('div', 'f-bar'), who = el('div', 'who'), time = el('div', 'f-time'); h.style.setProperty('--team', s.color);
  cut.append(el('b', 'f-pos', String(s.pos))); if (s.logo) cut.append(logo(s, 'f-mark'));
  cut.append(man(s, 'man f-man')); if (s.nose) cut.append(img(s.nose, 'f-car'));
  who.append(el('strong', '', s.name), el('span', '', s.team));
  time.append(el('strong', '', s.time ? lap(s.time) : 'No time')); const under = s.gap !== null ? gap(s.gap) : s.pos === 1 && s.time ? 'Pole' : ''; if (under) time.append(el('span', '', under));
  bar.append(who, time); cut.append(bar); h.append(cut); return h;
};

export async function full(at: HTMLElement, { all, each, title, where, pause }: Show) {
  const open = el('div', 'f-title'), words = el('h1'), foot = el('div', 'f-foot');
  for (const w of title.split(' ')) { const line = el('span'); line.append(el('i', '', w)); words.append(line); }
  foot.append(img('/afologo.png'), el('p', '', where)); open.append(words, foot); at.replaceChildren(open);
  if (!(await pause(3600))) return false;
  for (const r of rowsOf(all)) {
    const row = el('div', `f-row${r.length < 2 ? ' solo' : ''}`); row.append(...r.map((s, i) => half(s, i ? 'r' : 'l'))); at.append(row); squeeze(row);
    if (!(await pause(620))) return false;
    [...at.children].forEach((c) => { if (c !== row) c.remove(); }); // covered by now
    if (!(await pause(each - 620))) return false;
  }
  return true;
}
