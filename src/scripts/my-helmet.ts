// "Your helmet" in the Motorhome: a driver drops in his helmet file, sees it on his own car, and sends it to an administrator. His team has nothing to do.
// The heavy parts (reading skins, drawing in 3D) are only fetched once he has chosen a file.
import { badge, el, type Art } from './hub';
import type { Mine } from '../../contracts-bot/src/helmets';
import type { Lid } from './own-helmet';
import type { Item, Skin } from './skin-files';
import type { Uplink } from './up';
import { SHAPES } from '../lib/helmet-file';
import { VIEWS } from '../lib/garage';
import { teamKey as teamKeyOf } from '../lib/market/names';
import season from '../data/season5.json';

type Car = Mine['cars'][number];
/** What he chose. `sure`: the file says which shape it is for. `picked`: he said so himself. Otherwise it goes on the shape his car wears now. */
type Chosen = Lid & { sure: boolean; picked?: true };
type Made = { helmet: Blob[]; shots?: Blob[]; why?: string };
/** Where the answers come from: the bot, or the demo (my-helmet-demo.ts). */
export type Desk = {
  load(): Promise<Mine | { ok: false; error: string }>;
  /** Reads what he dropped. */ open(items: Item[]): Promise<Chosen>;
  /** Draws it on his car. */ draw(c: Car, lid: Chosen, says: (text: string, share: number) => void): Promise<Made>;
  send(c: Car, lid: Lid, made: Made, says: (text: string, share: number) => void): Promise<void>;
  /** Only in the demo: a made-up helmet, and playing the administrator. */ sample?(): Promise<Chosen>; decide?(c: Car, yes: boolean): void;
};

/** The real thing. */
export function desk(base: string, ask: () => Promise<Mine | { ok: false; error: string }>): Desk {
  const api = new URL(base, location.href).origin, links = new Map<string, Uplink>(), skins = new Map<string, Promise<Skin>>(), models = new Map<string, Promise<Blob | null>>(); let shapes: Promise<any> | undefined;
  const link = async (c: Car) => { let l = links.get(c.key); if (!l) { l = (await import('./up')).uplink(api, c.key); links.set(c.key, l); } return l; };
  return {
    load: ask,
    open: async (items) => (await import('./own-helmet')).find(items),
    async draw(c, lid, says) {
      const up = await link(c), [{ put, shapeOf }, { findSkins, readZip }, { helmetFor }] = await Promise.all([import('./own-helmet'), import('./skin-files'), import('./helmet')]);
      says('Fetching your car.', 0);
      if (!skins.has(c.version)) skins.set(c.version, up.get(`skin?v=${c.version}`, c.size, (s) => says('Fetching your car.', s * 0.5)).then(readZip).then((x) => findSkins(x)[0]).catch((e) => { skins.delete(c.version); throw e; }));
      const plain = await skins.get(c.version)!; if (!lid.sure && !lid.picked) lid.model = await shapeOf(plain);
      const skin = await put(plain, lid, c.league), lids = await (shapes ??= up.call('shapes').catch(() => { shapes = undefined; throw new Error("The helmet shapes didn't load. Please try again."); }));
      says('Drawing your helmet.', 0.55); await new Promise((r) => setTimeout(r, 30));
      const helmet = await helmetFor(lids, skin, (season.teamColors as Record<string, string>)[c.team] ?? '#ff0000'); if (!helmet) throw new Error("The helmet couldn't be drawn. Try another file.");
      try {
        if (!models.has(c.league)) models.set(c.league, up.model(c.league).catch((e) => { models.delete(c.league); throw e; }));
        says('Drawing your car.', 0.6); const file = await models.get(c.league)!; if (!file) throw new Error("the car's shape isn't loaded yet");
        return { helmet, shots: await (await import('./car')).carFor(file, c.league, skin, lids, (s) => says('Drawing your car.', 0.6 + s * 0.4)) };
      } catch (e: any) { console.warn(e); return { helmet, why: String(e?.message ?? e) }; } // the helmet is what matters: an administrator can draw the car later
    },
    async send(c, lid, made, says) {
      const up = await link(c), { packLid } = await import('./own-helmet'); says('Sending.', 0);
      const version = await up.send(await packLid(lid, c), undefined, (s) => says('Sending.', s * 0.6)), helmet = await up.pictures(made.helmet, version); says('Sending.', 0.75);
      await up.post('submit', { version, model: lid.model, base: c.version, helmet, shots: made.shots && (await up.pictures(made.shots, version)) });
    },
  };
}

const league = (l: string) => (l === 'L2' ? 'League 2' : 'League 1'), nameOf = (c: Car) => `${c.team}${c.number ? ` #${c.number}` : ''}`;
export function helmetTab(a: Art, key: string, d: Desk): HTMLElement {
  const box = el('div', 'hm'), now = a.drivers[key]; let mine: Mine | null = null, urls: string[] = [], working = false;
  /** What he has chosen, for which car. The file is kept, so he can put the same one on his other car. */
  let car: Car | null = null, lid: Chosen | null = null, made: Made | null = null, last: Chosen | null = null, sentTo = '', side = 0, problem = '';
  const see = (b: Blob) => { const u = URL.createObjectURL(b); urls.push(u); return u; }, clean = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };
  const pic = (src: string, cls: string, alt = '') => { const i = el('img', cls); i.src = src; i.alt = alt; i.decoding = 'async'; return i; };
  const button = (t: string, f: () => void, cls = 'mh-b') => { const b = el('button', cls, t); b.type = 'button'; b.addEventListener('click', f); return b; };
  const row = (...k: (Node | false | null | undefined)[]) => el('div', 'mh-row', ...k), trouble = () => (problem ? (() => { const p = el('p', 'hm-bad', problem); p.setAttribute('role', 'alert'); return p; })() : null);
  const draw = (...k: (Node | false | null | undefined)[]) => { const h = el('h2', 'display', 'Your helmet'); h.tabIndex = -1; box.replaceChildren(el('section', 'mh-sec', h, ...k)); };
  addEventListener('beforeunload', (e) => { if (working && box.isConnected) e.preventDefault(); });

  async function load() { draw(el('p', 'mh-hint', 'One moment.')); const r = await d.load(); if (!r.ok) { problem = r.error; draw(trouble(), row(button('Try again', () => { problem = ''; void load(); }))); return; } mine = r; home(); }
  /** His cars, and what is going on with each. */
  function home() {
    clean(); car = lid = made = null; side = 0; const m = mine!;
    if (!m.cars.length) return draw(el('p', 'mh-hint', m.none.length ? `${m.none.map((n) => n.team).join(' and ')} ${m.none.length > 1 ? "haven't" : "hasn't"} got a car in the Garage yet. You can put your helmet on once there is one.` : 'You need a race seat to put your own helmet on a car.'));
    draw(m.late ? el('p', 'mh-hint', `The deadline for this round has passed, so a new helmet goes on after the race.`) : null, trouble(), ...m.cars.map((c) => {
      const w = c.waiting, state = w?.state === 'sent' ? 'Waiting for an admin to check it.' : w?.state === 'late' ? 'Approved. It goes on your car after the next race.' : w?.state === 'no' ? 'An admin asked for a change:' : c.unsure ? 'Is this your car?' : c.own ? 'This is the one you sent in.' : 'This is the one on your car now.';
      const lids = w && w.state !== 'no' ? [w.helmet[3], w.helmet[0]] : c.own?.helmet?.[3] ? [c.own.helmet[3], c.own.helmet[0]] : now ? [now.kit.lid.front ?? now.kit.lid.left] : [];
      const x = el('article', 'mh-item hm-car', el('div', 'mh-head', badge(a, c.team), el('div', '', el('p', '', nameOf(c)), el('small', '', league(c.league)))), lids[0] && (w || !c.unsure) ? el('div', 'hm-now', ...lids.map((s) => pic(s, ''))) : null, c.unsure && !w && c.look ? pic(c.look, 'hm-which', `${nameOf(c)} from the side`) : null, el('p', 'hm-state', state), w?.why ? el('p', 'hm-why', `"${w.why}"`) : null, choose(c, w && w.state !== 'no' ? 'Send a different one' : 'Choose your helmet file'), last && sentTo && sentTo !== c.id && !w ? row(button('Use the one you just sent', () => void look(c, last!), 'mh-link')) : null, d.decide && w?.state === 'sent' ? el('div', 'hm-demo', el('b', '', 'Demo: play the admin'), row(button('Approve it', () => { d.decide!(c, true); void load(); }), button('Ask for a change', () => { d.decide!(c, false); void load(); }, 'mh-b no'))) : null);
      x.style.setProperty('--team', a.teams[teamKeyOf(c.team)]?.bg ?? '#ff0000'); return x;
    }));
  }
  /** The way in for a file: a button on a phone, and a place to drop it on a computer. */
  function choose(c: Car, text: string) {
    const input = el('input'), label = el('label', 'hm-drop', el('b', '', text), el('span', '', 'A .dds or .png, like rss_helmet.dds or helmet_2019.dds. A .zip of your skin works too.'), input), start = (get: () => Promise<Item[]>) => { problem = ''; get().then((x) => d.open(x)).then((l) => look(c, l)).catch((e) => { problem = String(e?.message ?? e); mine ? home() : void load(); box.querySelector('.hm-bad')?.scrollIntoView({ block: 'center' }); }); };
    input.type = 'file'; input.className = 'sr-only'; input.addEventListener('change', () => { const f = [...(input.files ?? [])]; input.value = ''; if (f.length) start(async () => (await import('./skin-files')).readPicked(f)); });
    for (const t of ['dragenter', 'dragover']) label.addEventListener(t, (e) => { e.preventDefault(); label.classList.add('on'); }); label.addEventListener('dragleave', () => label.classList.remove('on'));
    label.addEventListener('drop', (e) => { e.preventDefault(); label.classList.remove('on'); const got = [...(e.dataTransfer?.items ?? [])].filter((x) => x.kind === 'file').map((x) => ({ entry: x.webkitGetAsEntry(), file: x.getAsFile() })); if (got.length) start(async () => { const { readDrop, readPicked } = await import('./skin-files'), out: Item[] = []; for (const g of got) out.push(...(g.entry?.isDirectory ? await readDrop(g.entry) : readPicked([g.file!]))); return out; }); });
    return d.sample ? el('div', '', label, row(button('Try it with a made-up helmet', () => void d.sample!().then((l) => look(c, l))))) : label;
  }
  function wait(text: string, share: number) { let m = box.querySelector<HTMLElement>('.hm-wait'); if (!m) { const says = el('p', '', ''), bar = el('div', 'hm-bar', el('i')); says.setAttribute('role', 'status'); m = el('div', 'hm-wait', says, bar); draw(m); } m.querySelector('p')!.textContent = text; m.querySelector('i')!.style.width = `${Math.round(share * 100)}%`; }
  /** On his car, before he sends it. */
  async function look(c: Car, l: Chosen) {
    clean(); car = c; lid = l; made = null; working = true; problem = ''; box.querySelector('.hm-wait')?.remove(); wait('Reading your helmet.', 0); box.scrollIntoView({ block: 'start' });
    try { made = await d.draw(c, l, wait); working = false; ready(); } catch (e: any) { working = false; problem = String(e?.message ?? e); home(); }
  }
  function ready() {
    clean(); const c = car!, m = made!, sides = [['Front', 3], ['Left', 0], ['Right', 1], ['Back', 4]] as const, big = pic(see(m.helmet[sides[side][1]]), 'hm-big', `Your helmet, ${sides[side][0].toLowerCase()}`), tabs = el('div', 'hm-sides'), shot = (v: (typeof VIEWS)[number]) => m.shots?.[VIEWS.indexOf(v)];
    sides.forEach(([name, n], i) => { const b = el('button', '', pic(see(m.helmet[n]), ''), el('span', '', name)); b.type = 'button'; b.setAttribute('aria-pressed', String(i === side)); b.addEventListener('click', () => { side = i; big.src = b.querySelector('img')!.src; big.alt = `Your helmet, ${name.toLowerCase()}`; tabs.querySelectorAll('button').forEach((x, j) => x.setAttribute('aria-pressed', String(i === j))); }); tabs.append(b); });
    const kind = el('fieldset', 'hm-kind', el('legend', '', lid!.sure ? 'Helmet shape' : 'Which helmet is it painted for?'), ...SHAPES.map((s) => { const b = button(s.name, () => { if (lid!.model !== s.model) void look(c, { ...lid!, model: s.model, picked: true }); }, 'hm-shape'); b.setAttribute('aria-pressed', String(lid!.model === s.model)); return b; }), el('small', '', 'If the design looks scrambled, try the other one.'));
    const front = shot('front'), stage = el('div', 'hm-stage', big); stage.style.setProperty('--team', a.teams[teamKeyOf(c.team)]?.bg ?? '#ff0000');
    draw(el('p', 'mh-hint', `This is how it will look on ${nameOf(c)}.`), el('div', 'hm-look', el('div', '', stage, tabs), el('div', '', front ? el('div', 'hm-cars', pic(see(front), '', 'Your car from the front, with this helmet'), pic(see(shot('right')!), '', 'Your car from the side, with this helmet')) : el('p', 'hm-why', `Your car couldn't be drawn here (${m.why}). The helmet itself is fine.`), kind, trouble(),
      row(button('Send it in', () => void send()), button('Choose another file', () => { problem = ''; home(); }, 'mh-link')), el('p', 'hm-small', c.waiting?.state === 'sent' ? 'It takes the place of the one that is waiting.' : 'An admin checks it first. Nothing else on your car changes.'))));
    box.querySelector('h2')?.focus({ preventScroll: true });
  }
  async function send() {
    const c = car!, l = lid!, m = made!; working = true; problem = ''; draw(); wait('Sending.', 0); box.scrollIntoView({ block: 'start' });
    try { await d.send(c, l, m, wait); working = false; last = l; sentTo = c.id; await load(); } catch (e: any) { working = false; problem = String(e?.message ?? e); ready(); }
  }
  void load(); return box;
}
