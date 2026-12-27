import { describe, expect, it } from 'vitest';
import { bossTodo, home, spoken, things, type Told } from '../src/lib/hub/things';

const team = (name: string, o: Partial<Told['teams'][number]> = {}): Told['teams'][number] => ({ name, press: [], rumours: [], trials: [], ...o });
const driver = (o: Partial<NonNullable<Told['driver']>> = {}): NonNullable<Told['driver']> => ({ key: 'ada', press: [], calls: [], talks: [], trials: [], seats: [{ team: 'Northstar' }], ...o });
const by = (v: Told, more = {}) => Object.fromEntries(things(v, { page: '/drivers/ada/', team: (t: string) => `/teams/${t.toLowerCase()}/`, ...more }).map((t) => [t.id, t]));

describe("the things in the Motorhome's room", () => {
  it('shows a driver six things, in order, and no numbers when nothing is waiting', () => {
    const all = things({ driver: driver(), teams: [] }, { page: '/drivers/ada/', team: () => '/teams/northstar/' });
    expect(all.map((t) => t.label)).toEqual(['Press pen', 'Call-outs', 'Moves', 'The feed', 'Your team', 'Your page']); expect(all.every((t) => t.n === 0)).toBe(true);
    expect(all.map((t) => t.tab ?? t.href)).toEqual(['press', 'calls', 'moves', 'feed', '/teams/northstar/', '/drivers/ada/']);
  });
  it('counts only what waits for him, not what he asked of others', () => {
    const t = by({ driver: driver({ press: [1, 2], calls: [{ state: 'asked', b: { key: 'ada' } }, { state: 'asked', b: { key: 'bo' } }, { state: 'on', b: { key: 'ada' } }], talks: [{ state: 'asked', from: 'boss' }, { state: 'asked', from: 'driver' }], trials: [{ state: 'asked', from: 'boss' }, { state: 'on', from: 'boss' }] }), teams: [] }, { feed: 4 });
    expect([t.press.n, t.calls.n, t.moves.n, t.feed.n]).toEqual([2, 1, 2, 4]);
  });
  it('gives a boss his team, the transfers and his drivers, and no call-outs', () => {
    const t = by({ driver: null, teams: [team('Redline', { press: [1], rumours: [{ state: 'waiting' }, { state: 'cold' }], trials: [{ state: 'asked', from: 'driver' }, { state: 'asked', from: 'boss' }, { state: 'done', from: 'boss' }] })] });
    expect(t.calls).toBeUndefined(); expect(t.moves).toMatchObject({ label: 'Transfers', href: '/transfers', n: 0 }); expect(t.press).toMatchObject({ n: 1, tab: 'team:Redline' });
    expect(t.team).toMatchObject({ n: 3, tab: 'team:Redline' }); expect(t.page).toMatchObject({ label: 'Your drivers', tab: 'team:Redline' });
  });
  it('sends a driver who is also a boss to his own questions first', () => {
    const teams = [team('Redline', { press: [1] })];
    expect(by({ driver: driver({ press: [1] }), teams }).press).toMatchObject({ n: 2, tab: 'press' }); expect(by({ driver: driver(), teams }).press).toMatchObject({ n: 1, tab: 'team:Redline' });
    expect(by({ driver: driver(), teams: [team('Redline')] }).press).toMatchObject({ n: 0, tab: 'press' }); expect(by({ driver: driver(), teams }).team.tab).toBe('team:Redline');
  });
  it('opens the busier of two teams', () => {
    const quiet = team('Quiet'), loud = team('Loud', { rumours: [{ state: 'waiting' }] }); expect(by({ driver: null, teams: [quiet, loud] }).team).toMatchObject({ tab: 'team:Loud', n: 1 }); expect(by({ driver: null, teams: [quiet, team('Other')] }).team.tab).toBe('team:Quiet'); expect(bossTodo(quiet)).toBe(0);
  });
  it('leaves the laptop and the helmet alone when there is nothing to open', () => {
    const t = things({ driver: driver({ seats: [] }), teams: [] }).map((x) => x.id); expect(t).toEqual(['press', 'calls', 'moves', 'feed']); expect(things({ driver: null, teams: [] }).map((x) => x.id)).toEqual(['moves', 'feed']);
  });
  it('knows whose room it is, and says it in words', () => {
    expect(home({ driver: driver(), teams: [team('Redline')] })).toBe('Northstar'); expect(home({ driver: null, teams: [team('Redline')] })).toBe('Redline'); expect(home({ driver: null, teams: [] })).toBeUndefined();
    const next = { track: 'Spa', date: '9 January' }; expect(spoken({ id: 'calls', label: 'Call-outs', n: 1 }, next)).toBe('Call-outs, 1 waiting. Next race: Spa, 9 January'); expect(spoken({ id: 'feed', label: 'The feed', n: 3 }, next)).toBe('The feed, 3 new'); expect(spoken({ id: 'team', label: 'Your team', n: 0 }, next)).toBe('Your team');
  });
});
