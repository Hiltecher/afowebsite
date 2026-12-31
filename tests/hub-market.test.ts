// A call-out agreed in the Motorhome is always on offer in Paddock Market, and changes nothing else there.
import { expect, it } from 'vitest';
import { World } from './helpers/market';
import { call } from '../contracts-bot/src/market';
const markets = async (w: World, e: any) => { for (let i = 0; i < 2; i++) await call(e, { op: 'tick' }); return e.current().find((r: any) => r.league === 'L1').doc.markets as any[]; };
it('puts called out pairs first, whoever they are, and reprices once', async () => {
  const a = new World(); a.at('2026-11-09T19:00:00Z'); const plain = await markets(a, a.engine()), field = plain.find((m) => m.kind === 'win').options.map((o: any) => o.id.split(':')[2]), pair = [field[0], field.at(-1)];
  expect(plain.some((m) => m.called)).toBe(false); expect(plain.some((m) => m.kind === 'h2h' && m.id.includes(pair[0]) && m.id.includes(pair[1]))).toBe(false);
  const b = new World(); b.at('2026-11-09T19:00:00Z'); b.kv.set('hub:pairs:open', JSON.stringify({ round: 2, pairs: { L1: [pair, ['nobody', field[1]]], L2: [] } })); const e = b.engine(), with_ = await markets(b, e), hit = with_.filter((m) => m.called);
  expect(hit.length).toBeGreaterThan(0); for (const m of hit) expect(m.options.map((o: any) => o.driver).length).toBe(2); expect(with_.filter((m) => m.kind === 'h2h')[0].called).toBe(true); expect(with_.filter((m) => !m.called).map((m) => m.id)).toEqual(expect.arrayContaining(plain.filter((m) => m.kind !== 'h2h').map((m) => m.id)));
  const v = (e.current()[0] as any).doc.version; b.time += 11 * 60_000; await call(e, { op: 'tick' }); expect((e.current()[0] as any).doc.version).toBe(v);
  b.kv.set('hub:pairs:hidden', b.kv.get('hub:pairs:open')!); // a test in hidden mode has a list of its own
});
it('lets a driver in only as a showman once the Motorhome says who they are, and everybody else always', async () => {
  const w = new World(); w.at('2026-11-09T19:00:00Z'); const e: any = w.engine(); await markets(w, e);
  const crews = JSON.parse(e.db.exec("SELECT meta FROM blobs WHERE k = 'crews'")[0].meta) as { drivers: { id?: string }[] }[], ids = crews.flatMap((c) => c.drivers.map((d) => d.id)).filter(Boolean) as string[], u = (id: string) => ({ id, name: 'x' });
  expect(ids.length).toBeGreaterThan(1); expect(e.me(u(ids[0])).locked).toBeUndefined();
  const v = new World(); v.at('2026-11-09T19:00:00Z'); v.kv.set('hub:loud:open', JSON.stringify([ids[0]])); const f: any = v.engine(), m = await markets(v, f), leg = m.find((x) => x.kind === 'win').options[5].id;
  expect(f.me(u(ids[0])).locked).toBeUndefined(); expect(f.me(u(ids[1])).locked).toMatch(/showman/); expect(f.me(u('42')).locked).toBeUndefined(); expect(f.quote(u(ids[1]), [leg])).toMatchObject({ ok: false, status: 403 }); expect(f.quote(u('42'), [leg]).ok).toBe(true);
});
