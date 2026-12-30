// Plays the race intro (/overlay/intro). Everything on it was drawn when the site was built, so it needs nothing from the race servers.
import world from '../data/world.json';
import { fetched, fit, onAir, squeeze } from './overlay/parts';
import type { Stage } from './overlay/gl';
import { globe, type World } from './overlay/globe';
import { TIMES, track } from './overlay/track';

export function introOverlay(root: HTMLElement) {
  const ask = new URLSearchParams(location.search), league = /2/.test(ask.get('league') ?? '') ? 'L2' : 'L1', $ = (s: string) => root.querySelector<HTMLElement>(s)!;
  const PACE = Math.min(60, Math.max(4, Number(ask.get('pace')) || 9)) * 1000, only = ask.get('scene');
  root.dataset.league = league; fit(root);
  const back = $('.back'), swipe = $('.swipe'), reel = $(`[data-reel="${league}"]`); root.querySelectorAll('[data-reel]').forEach((r) => r !== reel && r.remove()); reel.hidden = false;
  const all = [...reel.querySelectorAll<HTMLElement>('.scene')], scenes = only ? all.filter((s) => s.dataset.scene === only) : all;

  // The two parts drawn in 3D. They are made while nothing is on screen yet.
  const given = (id: string) => JSON.parse(document.getElementById(id)?.textContent || 'null'), stages = new Map<HTMLElement, Stage>();
  const build = () => { for (const s of scenes) { const c = s.querySelector('canvas'); if (!c || stages.has(s)) continue; const g = s.dataset.gl === 'globe' ? globe(c, world as unknown as World, given('i-stops'), Number(root.dataset.round), given('i-track')?.line) : track(c, given('i-track'), { sectors: true, drs: s.dataset.drs !== undefined }); if (g) { stages.set(s, g); s.classList.add('solid'); } else c.remove(); } };
  const length = (s: HTMLElement) => (s.dataset.secs ? Number(s.dataset.secs) * 1000 : PACE * Number(s.dataset.for ?? 1));

  let run = 0;
  const wipe = () => { swipe.classList.remove('go'); void swipe.offsetWidth; swipe.classList.add('go'); };
  /** Numbers run up to where they stand. */
  const count = (s: HTMLElement, mine: number) => {
    const nums = [...s.querySelectorAll<HTMLElement>('[data-count]')].map((e) => ({ e, to: Number(e.dataset.count), half: Number(e.dataset.count) % 1 !== 0 })), t0 = performance.now() + 350;
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - t0) / 1100)), k = 1 - (1 - p) ** 3;
      for (const n of nums) n.e.textContent = p === 1 || run !== mine ? String(n.to) : String(Math.floor(n.to * k)) + (n.half ? '.0' : '');
      if (p < 1 && run === mine) requestAnimationFrame(tick);
    };
    if (nums.length) requestAnimationFrame(tick);
  };
  /** The words beside the 3D track change with it: facts, sectors one by one, DRS. */
  const parts = (s: HTMLElement, mine: number) => {
    if (s.dataset.gl !== 'track') return; const set = (v: string) => (s.dataset.part = v); set('facts'); if (!stages.has(s)) return;
    const has = (c: string) => s.querySelector(c), step = (t: number, v: string) => setTimeout(() => run === mine && set(v), t * 1000);
    if (has('.t-sectors')) [1, 2, 3].forEach((i) => step(TIMES.sectors + (i - 1) * TIMES.sector + (i > 1 ? 0.15 : -0.1), `s${i}`)); if (has('.t-drs')) step(has('.t-sectors') ? TIMES.drs : TIMES.sectors, 'drs');
  };
  const show = (s: HTMLElement | null, mine: number) => { all.forEach((x) => x.classList.toggle('on', x === s)); stages.forEach((g, x) => x !== s && g.stop()); if (s) { stages.get(s)?.start(); parts(s, mine); squeeze(s, '[data-fit], .who strong, .who span, .n-won strong, .c-who strong, .k-name strong'); count(s, mine); } };
  const clear = () => { run++; stages.forEach((g) => g.stop()); all.forEach((x) => x.classList.remove('on')); back.classList.remove('on'); swipe.classList.remove('go'); };
  const play = async () => {
    clear(); const mine = run, pause = (t: number) => new Promise<boolean>((r) => setTimeout(() => r(run === mine), t));
    await Promise.all([fetched(scenes.flatMap((s) => [...s.querySelectorAll('img')].map((i) => i.src))), document.fonts.ready, document.fonts.load("900 150px 'Big Shoulders Display'")]);
    if (run !== mine || !scenes.length) return;
    build(); if (ask.has('dev')) (window as any).__begun = 1;
    for (const s of scenes) {
      if (s.dataset.cut !== 'fade' || !stages.has(s)) { wipe(); if (!(await pause(430))) return; } // the bars cover the picture now
      back.classList.add('on'); show(s, mine);
      if (only) return;
      if (!(await pause(length(s)))) return;
    }
    wipe(); if (!(await pause(430))) return;
    show(null, mine); back.classList.remove('on');
  };
  onAir(() => void play(), clear);
}
