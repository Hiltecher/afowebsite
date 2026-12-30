// Starting grid as one long look down the line of cars: it starts at the back and stops at pole.
import { el, fetched, gap, img, lap, logo, man, squeeze } from './parts';
import type { Show } from './full';

/** From one car to the next, and where the front car ends up on the screen. */
const STEP = 620, LEFT = 250;

export async function pan(at: HTMLElement, { all, each, title, where, pause }: Show) {
  const band = el('div', 'p-band'), line = el('div', 'p-line'), tag = el('div', 'p-tag'), text = el('div'), v = (STEP * 2) / (each / 1000);
  text.append(el('strong', '', title), el('span', '', where)); tag.append(img('/afologo.png'), text);
  all.forEach((s, i) => {
    const c = el('div', `p-car ${i % 2 ? 'far' : 'near'}${s.ink ? ' ink' : ''}${s.pos > 9 ? ' two' : ''}`), who = el('div', 'who'), box = el('b', 'p-pos', String(s.pos)); c.style.left = `${i * STEP}px`; c.style.setProperty('--team', s.color);
    who.append(el('strong', '', s.name), el('span', '', s.team), el('em', '', s.time ? (s.gap !== null ? gap(s.gap) : lap(s.time)) : 'No time'));
    c.append(box, who); if (s.side) c.append(el('i', 'p-box'), img(s.side)); line.append(c);
  });
  const start = el('i', 'p-start'); line.append(start); band.append(el('div', 'p-road'), line); at.replaceChildren(band, tag); squeeze(line, '.who strong, .who span');
  // Up to speed, along at one pace, and to a stop at the front row.
  const from = 1920 - 420 - (all.length - 1) * STEP, dist = Math.max(0, LEFT - from), up = Math.min(1.2, dist / v / 2), down = Math.min(2.4, dist / v / 2), flat = Math.max(0.01, dist / v - (up + down) / 2), T = up + flat + down, x = (n: number) => `translateX(${n}px)`;
  line.style.transform = x(from); void band.offsetWidth; band.classList.add('on'); tag.classList.add('on');
  if (!(await pause(1100))) return false;
  const move = line.animate([{ transform: x(from), easing: 'cubic-bezier(.333, 0, .667, .333)' }, { offset: up / T, transform: x(from + (v * up) / 2), easing: 'linear' }, { offset: (up + flat) / T, transform: x(from + v * (up / 2 + flat)), easing: 'cubic-bezier(.333, .667, .667, 1)' }, { transform: x(LEFT) }], { duration: T * 1000, fill: 'forwards' });
  if (!(await pause(T * 1000 + 700))) { move.cancel(); return false; }
  // Pole
  const p = all[0], pole = el('div', `p-pole${p.ink ? ' ink' : ''}`), words = el('div', 'p-words'), who = el('div', 'who'); pole.style.setProperty('--team', p.color); await fetched([p.nose, p.suit, p.lid], 1500);
  who.append(el('strong', '', p.name)); words.append(el('h2', '', 'Pole'), who, el('p', '', p.team), el('em', '', p.time ? lap(p.time) : ''));
  if (p.logo) pole.append(logo(p, 'p-mark')); pole.append(man(p, 'man p-man'), words); if (p.nose) pole.append(img(p.nose, 'p-hero')); at.append(pole); squeeze(pole);
  if (!(await pause(6000))) return false;
  pole.classList.add('off'); band.classList.remove('on'); tag.classList.remove('on');
  return pause(550);
}
