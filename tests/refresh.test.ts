import { describe, expect, it } from 'vitest';
import { feats, running } from '../src/lib/podium';
import { frontPage, kindOf, photoFor } from '../src/lib/newsdesk';
import { photos, driverPhoto } from '../src/lib/photos';
import { slug, type TeamRace } from '../src/lib/sheet';
import { smallOf, type Post } from '../src/lib/news';

const race = (season: number, league: 'L1' | 'L2', round: number, order: [string, string][], session = 'FEATURE'): TeamRace => ({
  season, league, round, race: round, track: 'X', session, label: '', results: {},
  drivers: Object.fromEntries(order.map(([n, team], i) => [n, { name: n, team, pos: i + 1 }])),
});
const post = (title: string, summary = '', images: Post['images'] = []): Post => ({ slug: title, url: `/news/${title}`, title, summary, author: 'A', date: '', html: '', images, frontmatter: { title, summary, author: 'A', pubDate: '1 December 2026' } });

describe('podium milestones', () => {
  const log = [
    race(4, 'L1', 1, [['a', 'Red'], ['b', 'Blue'], ['c', 'Green']]),
    race(5, 'L1', 1, [['b', 'Blue'], ['a', 'Red'], ['d', 'Gold']]), race(5, 'L1', 2, [['a', 'Red'], ['d', 'Gold'], ['b', 'Blue']]),
    race(5, 'L2', 1, [['a', 'Gold'], ['c', 'Green'], ['e', 'Pink']]), // listed last, run between the two League 1 rounds
  ];
  it('puts League 2 back in race order', () => expect(running(log).map((r) => r.league + r.round)).toEqual(['L11', 'L11', 'L21', 'L12']));
  it('counts wins across seasons and both leagues, up to that race', () => {
    expect(feats(log, { season: 5, league: 'L1', round: 2, session: 'FEATURE' })).toEqual({ a: ['3rd win'], d: [], b: [] });
    expect(feats(log, { season: 5, league: 'L1', round: 1, session: 'FEATURE' })).toEqual({ b: ['First win', "Team's first win"], a: [], d: ['First podium'] });
  });
  it('says nothing about a race it does not know', () => expect(feats(log, { season: 5, league: 'L1', round: 9, session: 'FEATURE' })).toEqual({}));
});

describe('front page', () => {
  it('tells stories from notices and round-ups', () => {
    expect(['Transfer round-up: Monday 21 December', "IT'S RACEWEEK IN TURKEY", "It's race day in Sepang!", 'KOWANDOH RENEWS AT FOX'].map(kindOf)).toEqual(['transfers', 'race week', 'race week', 'story']);
  });
  it('looks in the headline before the text', () => {
    expect(photoFor('Petar Prentic to Sky Clan', 'KV lose their man')).toBe(driverPhoto('Petar Prentic'));
    expect(photoFor('A big week', 'for Mantis GP')).toBe(photos.mantis);
    expect(photoFor('Headlines in the paddock')).toBeUndefined();
  });
  it('leads with a story, prefers its own picture and never repeats a photo', () => {
    const own = { src: '/x.png', width: 16, height: 9, alt: '' };
    const p = frontPage([post('Transfer round-up: today'), post('KV news'), post('More from KV'), post('Vega Sport reveal', '', [own]), post("It's race day")], 2);
    expect(p.lead?.post.title).toBe('KV news');
    expect(p.lead?.art.photo).toBe(photos.kvJeddah);
    expect(p.cards[0].art.photo).toBeUndefined();
    expect(p.cards[1].art).toEqual({ image: own });
    expect([p.transfers.length, p.notices.length, p.older.length]).toEqual([1, 1, 0]);
  });
  it('shows a tall poster whole when it leads, and swaps it for a photo on a small card', () => {
    const poster = { src: '/p.png', width: 1080, height: 1428, alt: '' };
    const p = frontPage([post('Newspaper', '', [poster]), post('News from KV', '', [poster]), post('Another newspaper', '', [poster])]);
    expect(p.lead?.art).toEqual({ image: poster });
    expect(p.cards.map((c) => c.art)).toEqual([{ photo: photos.kvJeddah }, { image: poster }]);
  });
  it('uses small copies in lists', () => {
    expect(smallOf('/news-media/12-34.webp')).toBe('/news-media/12-34-s.webp');
    expect(smallOf('/news-media/12-34-full.gif')).toBe('/news-media/12-34-full.gif');
  });
});
it('spells ß out in page addresses', () => expect(slug('Paul Meißner')).toBe('paul-meissner'));
