// The head to head on a driver's page: fetches the results file when it's about to be needed, fills the list and keeps the address in step.
import { duel, find, met, type Book } from '../lib/driver/duel';
import { esc, verdict, view } from '../lib/driver/duelView';

const root = document.querySelector<HTMLElement>('[data-duel]');
if (root) {
  const part = <T extends HTMLElement>(p: string) => root.querySelector<T>(`[data-${p}]`)!;
  const me = root.dataset.duel!, pick = part<HTMLSelectElement>('pick'), shown = part('view'), say = part('say'), note = part('note'), copy = part<HTMLButtonElement>('copy');
  let now = root.dataset.first!, file: Promise<Book | null> | undefined;

  const options = (book: Book) => {
    const m = met(book, me), mine = find(book, me), others = book.people.filter((_, i) => i !== mine);
    const group = (label: string, list: typeof others) => (list.length ? `<optgroup label="${label}">${list.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}${m.has(p.id) ? ` (${m.get(p.id)})` : ''}</option>`).join('')}</optgroup>` : '');
    pick.innerHTML = group('Raced each other (races)', others.filter((p) => m.has(p.id))) + group('Never in the same race', others.filter((p) => !m.has(p.id)));
    pick.value = now;
  };
  const load = () => (file ??= fetch('/drivers/results.json').then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((b: Book) => { options(b); note.textContent = ''; return b; })
    .catch(() => { file = undefined; note.textContent = "The results didn't load. Check your connection and pick again."; return null; }));

  /** Draw a head to head. `save`: put it in the address too. */
  const show = async (id: string, save: boolean) => {
    const book = await load();
    if (!book) { pick.value = now; return; }
    const d = duel(book, me, id);
    if (!d) { note.textContent = "That driver isn't on record, so here is another."; return; }
    now = d.b.id; pick.value = now; note.textContent = '';
    shown.innerHTML = view(d, root.dataset.helmet!, book.season);
    root.querySelectorAll('[data-vs]').forEach((a) => (a.getAttribute('data-vs') === now ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    if (save) { say.textContent = verdict(d); history.replaceState(null, '', address()); }
  };
  const address = () => `${location.pathname}?vs=${encodeURIComponent(now)}#head-to-head`;

  pick.addEventListener('change', () => show(pick.value, true));
  root.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest('[data-vs]');
    if (a && !(e as MouseEvent).ctrlKey && !(e as MouseEvent).metaKey) { e.preventDefault(); show(a.getAttribute('data-vs')!, true); }
  });
  copy.hidden = false;
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(location.origin + address()); copy.textContent = 'Copied'; } catch { history.replaceState(null, '', address()); note.textContent = 'The link is in the address bar.'; }
    setTimeout(() => { copy.textContent = 'Copy link'; }, 2000);
  });

  const asked = new URLSearchParams(location.search).get('vs');
  if (asked) show(asked, false).then(() => { if (location.hash === '#head-to-head') root.scrollIntoView(); });
  else new IntersectionObserver((e, o) => { if (e.some((x) => x.isIntersecting)) { o.disconnect(); load(); } }, { rootMargin: '800px' }).observe(root);
}
