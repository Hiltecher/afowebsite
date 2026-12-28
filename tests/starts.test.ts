import { describe, expect, it, vi } from 'vitest';
import { loadStarts } from '../src/lib/starts';

const page = () => new Response('nothing here');
describe('reading the Results tabs', () => {
  it('asks once more when Google stumbles, and gives up politely after that', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let n = 0; expect(await loadStarts((async () => (n++ < 2 ? new Response('busy', { status: 503 }) : page())) as any, 2000)).toEqual([]); expect(n).toBe(4);
    n = 0; expect(await loadStarts((async () => { n++; return new Response('busy', { status: 503 }); }) as any, 2000)).toBeNull(); expect(n).toBe(4);
  });
  it('a slow first answer is dropped halfway and asked for again, all within the time', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {}); let n = 0; const from = Date.now();
    const slow = ((_u: string, o: any) => (n++ < 2 ? new Promise((_, no) => o.signal.addEventListener('abort', () => no(new Error('timed out')))) : Promise.resolve(page()))) as any;
    expect(await loadStarts(slow, 1000)).toEqual([]); expect(Date.now() - from).toBeLessThan(1000);
  });
});
