import { describe, expect, it } from 'vitest';
import { home, spoken, things, type Told } from '../src/lib/hub/things';

const team = (name: string, o: Partial<Told['teams'][number]> = {}): Told['teams'][number] => ({ name, press: [], rumours: [], trials: [], ...o });
const driver = (o: Partial<NonNullable<Told['driver']>> = {}): NonNullable<Told['driver']> => ({ key: 'ada', press: [], calls: [], talks: [], trials: [], seats: [{ team: 'Northstar' }], ...o });
const by = (v: Told, more = {}) => Object.fromEntries(things(v, { page: '/drivers/ada/', team: (t: string) => `/teams/${t.toLowerCase()}/`, ...more }).map((t) => [t.id, t]));

describe("the things in the Motorhome's room", () => {
  it('shows a driver six things, in order, and no numbers when nothing is waiting', () => {
    const all = things({ driver: driver(), teams: [] }, { page: '/drivers/ada/', team: () => '/teams/northstar/' });
    expect(all.map((t) => t.label)).toEqual(['Press pen', 'Call-outs', 'Moves', 'The feed', 'Your team', 'Your page']); expect(all.every((t) => t.n === 0)).toBe(true);
    expect(all.map((t) => t.tab ?? t.href)).toEqual(['press', 'calls', 'moves', 'feed', '/teams/northstar/', '/drivers/ada/']);
  });
  it('his helmet opens the place to change it when he has a race seat, his own or on loan, and his page when he is a reserve', () => {
    const of = (role: string) => by({ driver: driver({ seats: [{ team: 'Northstar', role }] }), teams: [] }).page; for (const r of ['main', 'loan']) expect(of(r)).toMatchObject({ label: 'Your helmet', tab: 'helmet', n: 0 }); expect(of('reserve')).toMatchObject({ label: 'Your page', href: '/drivers/ada/' });
  });
  it('counts only what waits for him, not what he asked of others', () => {
    const t = by({ driver: driver({ press: [1, 2], calls: [{ state: 'asked', b: { key: 'ada' } }, { state: 'asked', b: { key: 'bo' } }, { state: 'on', b: { key: 'ada' } }], talks: [{ state: 'asked', from: 'boss' }, { state: 'asked', from: 'driver' }], trials: [{ state: 'asked', from: 'boss' }, { state: 'on', from: 'boss' }] }), teams: [] }, { feed: 4 });
    expect([t.press.n, t.calls.n, t.moves.n, t.feed.n]).toEqual([2, 1, 2, 4]);
  });
  it('gives a boss his drivers and his moves, and no call-outs', () => {
    const t = by({ driver: null, teams: [team('Redline', { press: [1], rumours: [{ state: 'waiting' }, { state: 'cold' }], trials: [{ state: 'asked', from: 'driver' }, { state: 'asked', from: 'boss' }, { state: 'done', from: 'boss' }] })] });
    expect(t.calls).toBeUndefined(); expect(t.press).toMatchObject({ n: 1, tab: 'press' }); expect(t.moves).toMatchObject({ label: 'Moves', tab: 'moves', n: 3 });
    expect(t.team).toMatchObject({ n: 0, href: '/teams/redline/' }); expect(t.page).toMatchObject({ label: 'Your drivers', tab: 'drivers' });
  });
  it('adds up both jobs of a driver who is also a boss, and keeps his own page', () => {
    const t = by({ driver: driver({ press: [1], talks: [{ state: 'asked', from: 'boss' }] }), teams: [team('Redline', { press: [1], rumours: [{ state: 'waiting' }] })] });
    expect([t.press.n, t.moves.n]).toEqual([2, 2]); expect(t.team).toMatchObject({ label: 'Your drivers', tab: 'drivers' }); expect(t.page.href).toBe('/drivers/ada/');
  });
  it('never has two things that open the same', () => {
    for (const v of [{ driver: driver(), teams: [] }, { driver: null, teams: [team('Redline')] }, { driver: driver(), teams: [team('Redline')] }, { driver: null, teams: [team('Redline'), team('Other')] }, { driver: null, teams: [] }]) { const to = things(v, { page: '/drivers/ada/', team: (n) => `/teams/${n}/` }).map((t) => t.tab ?? t.href); expect(new Set(to).size).toBe(to.length); }
  });
  it('leaves the laptop and the helmet alone when there is nothing to open', () => {
    const t = things({ driver: driver({ seats: [] }), teams: [] }).map((x) => x.id); expect(t).toEqual(['press', 'calls', 'moves', 'feed']); expect(things({ driver: null, teams: [] }).map((x) => x.id)).toEqual(['moves', 'feed']);
  });
  it('knows whose room it is, and says it in words', () => {
    expect(home({ driver: driver(), teams: [team('Redline')] })).toBe('Northstar'); expect(home({ driver: null, teams: [team('Redline')] })).toBe('Redline'); expect(home({ driver: null, teams: [] })).toBeUndefined();
    const next = { track: 'Spa', date: '9 January' }; expect(spoken({ id: 'calls', label: 'Call-outs', n: 1 }, next)).toBe('Call-outs, 1 waiting. Next race: Spa, 9 January'); expect(spoken({ id: 'feed', label: 'The feed', n: 3 }, next)).toBe('The feed, 3 new'); expect(spoken({ id: 'team', label: 'Your team', n: 0 }, next)).toBe('Your team');
  });
});
