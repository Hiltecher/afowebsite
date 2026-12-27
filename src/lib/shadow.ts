// Who stands in front on a poster of two rivals, and how much light reaches the one behind him.
// The one with the upper hand is in front: this season's score, then all time, then the championship. The closer the score, the more light the other gets.
export type Score = { a: number; b: number };
const lead = (s?: Score) => (s ? Math.sign(s.a - s.b) : 0);
/** True when `a` stands in front. Dead level on everything: `a` does. */
export const aLeads = (now: Score, all?: Score, place?: { a: number | null; b: number | null }) => (lead(now) || lead(all) || Math.sign((place?.b ?? 99) - (place?.a ?? 99))) >= 0;
/** 0 is right in his shadow, 1 is level with him. */
export const light = (s: Score) => { const hi = Math.max(s.a, s.b); return hi ? Math.round((Math.min(s.a, s.b) / hi) * 100) / 100 : 1; };
/** On a call-out the one who was called out is in front, unless the other has the belt. Once it is settled, the winner is. */
export const callFront = (c: { a: { key: string }; b: { key: string }; winner?: string | null; holds?: string | null }): 'a' | 'b' => ((c.winner ? c.winner : c.holds) === c.a.key ? 'a' : 'b');
