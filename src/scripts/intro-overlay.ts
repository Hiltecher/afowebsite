// Plays the race intro (/overlay/intro). Everything on it was drawn when the site was built, so it needs nothing from the race servers.
import { fetched, fit, onAir, squeeze } from './overlay/parts';

export function introOverlay(root: HTMLElement) {
  const ask = new URLSearchParams(location.search), league = /2/.test(ask.get('league') ?? '') ? 'L2' : 'L1', $ = (s: string) => root.querySelector<HTMLElement>(s)!;
  const PACE = Math.min(60, Math.max(4, Number(ask.get('pace')) || 9)) * 1000, only = ask.get('scene');
  root.dataset.league = league; if (ask.has('solid')) root.dataset.solid = ''; fit(root);
  const back = $('.back'), swipe = $('.swipe'), reel = $(`[data-reel="${league}"]`); root.querySelectorAll('[data-reel]').forEach((r) => r !== reel && r.remove()); reel.hidden = false;
  const all = [...reel.querySelectorAll<HTMLElement>('.scene')], scenes = only ? all.filter((s) => s.dataset.scene === only) : all;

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
  const show = (s: HTMLElement | null, mine: number) => { all.forEach((x) => x.classList.toggle('on', x === s)); if (s) { squeeze(s, '[data-fit], .who strong, .who span, .n-won strong, .c-who strong, .k-name strong'); count(s, mine); } };
  const clear = () => { run++; all.forEach((x) => x.classList.remove('on')); back.classList.remove('on'); swipe.classList.remove('go'); };
  const play = async () => {
    clear(); const mine = run, pause = (t: number) => new Promise<boolean>((r) => setTimeout(() => r(run === mine), t));
    await Promise.all([fetched(scenes.flatMap((s) => [...s.querySelectorAll('img')].map((i) => i.src))), document.fonts.ready]);
    if (run !== mine || !scenes.length) return;
    for (const s of scenes) {
      wipe(); if (!(await pause(430))) return; // the bars cover the picture now
      back.classList.add('on'); show(s, mine);
      if (only) return;
      if (!(await pause(PACE * Number(s.dataset.for ?? 1)))) return;
    }
    wipe(); if (!(await pause(430))) return;
    show(null, mine); back.classList.remove('on');
  };
  onAir(() => void play(), clear);
}
