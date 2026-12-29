// What a headline can say about an answer. The bot works this out, because it knows every question and every answer; the browser only prints it.
import { heard } from './desk';
import { saysOf } from './says';
import { th } from './words';

/** What somebody spoke about, for when they used their own words. By question, without its number. */
export const TOPIC: Record<string, string> = Object.fromEntries(`
belt-took: winning the belt | belt-kept: defending the belt | belt-lost: losing the belt to {name} | call-won: the call-out with {name} | call-lost: the call-out with {name} | belt-idle: holding the belt
first-win: a first win of the season | win-again: back-to-back wins | win: winning at {track} | first-podium: a first podium of the season | podium-run: a run of podiums | podium: the podium at {track}
fourth: missing out on the podium at {track} | dnf-again: a second early exit in a row | dnf: an early exit at {track} | first-points: a first points finish of the season | climb: the step forward at {track} | drop: a difficult race at {track} | best: a best result of the season
sprint-up: the two sprints at {track} | sprint-down: the two sprints at {track} | sprint-good: scoring in both sprints at {track} | points: scoring points at {track} | eleventh: missing out on a point at {track} | outside: the race at {track}
one-two: a one-two for the team | mate-double: scoring with both cars | mate-ahead: racing team mate {name} | mate-behind: racing team mate {name} | mate-score-up: racing team mate {name} | mate-score-down: racing team mate {name} | rival-front: the battles with {name} | rival-behind: the battles with {name}
champion: winning the championship | finale: the season | leads-close: the title fight with {name} | leads: leading the championship | above: the fight with {name} in the championship | chased: the fight with {name} in the championship | run: a run of top tens | no-points: the wait for a first points finish
opener: the opening round | first-race: a first race of the season | new-team: the move to {team} | old-ahead: racing against former team {team} | old-behind: racing against former team {team} | settling: life at {team} | back: returning to the car | reserve: stepping in for {team} | both: racing in both leagues
rumour: the links with {team} | signed: next season with {team} | unsigned: next season | break: the break between rounds | next: the next round | season: the season so far | charge: the drive through the field at {track} | pole-win: winning from pole at {track} | pole-lost: the race at {track} | slid: the race at {track}
back-backed: the support of the team boss | back-pushed: the team boss's comments | back-soft: the team boss's comments | back-hard: the team boss's comments | back-broken: leaving {team} | back-after: the new boss of {team} | back-new: new {team} boss {name} | back-back: the return of {name} to {team}
back-handed: handing {team} over to {name} | back-stood: running {team} | back-joined: the move from {old} to {team} | back-signed: signing for {team} | back-rookie: a first contract in the league | back-ahead: the move to {team} next season | back-own: driving for {team} next season | back-stays: staying with {team} | back-dropped: leaving {team}
`.trim().split(/\n|\|/).map((x) => { const i = x.indexOf(':'); return [x.slice(0, i).trim(), x.slice(i + 1).trim()]; }));
export const BOSS_TOPIC: Record<string, string> = Object.fromEntries(`
took: taking charge of {team} | returned: returning to {team} | first: a first round in charge | drives: running and driving for the team | ex-good: former driver {name} | ex-bad: former driver {name} | ex-high: former driver {name} | ex-low: former driver {name} | released: letting {name} go | gone: the exit of {name}
signed: the signing of {name} | ahead: signing {name} for next season | leaving: losing {name} to {other} | stays: keeping {name} | cold: {name}'s comments | linked: the reports about {name} | open: {name} being open to offers | warm: {name}'s comments | win: {name}'s win at {track} | podium: {name}'s podium at {track} | double: scoring with both cars at {track}
out: the race at {track} | dry: the team's recent form | even: the race at {track} | safe: the future of {name} | looking: the team's plans for next season | keep: the future of {name} | target: the team's target in the Constructors' Championship | above: the fight with {above} | below: the fight with {below} | break: the break between rounds | style: running a team
`.trim().split(/\n|\|/).map((x) => { const i = x.indexOf(':'); return [x.slice(0, i).trim(), x.slice(i + 1).trim()]; }));

const fits = (t: string, s: Record<string, string | undefined>) => [...t.matchAll(/\{(\w+)\}/g)].every(([, k]) => s[k]);
const put = (t: string, s: Record<string, string | undefined>) => t.replace(/\{(\w+)\}/g, (_m, k: string) => s[k] ?? '');
type Asked = { on: string; q: string; text: string; boss?: boolean; name?: string; team?: string; track?: string; target?: number };
/** `line`: what a ready-made answer comes down to. `topic`: what the question was about, for when somebody used his own words. */
export function headline(a: Asked): { line?: string; topic?: string } {
  const { pick: n, gaps: g }: { pick: number; gaps: Record<string, string | undefined> } = heard(a.on, a.q, a.text, a.boss), s = { ...g, track: g.track || a.track || undefined, name: a.name ?? g.name, mine: a.team, team: g.team ?? a.team, ...(a.target ? { aim: th(a.target) } : {}) };
  const line = n < 0 ? undefined : saysOf(a.on, n, a.boss), topic = (a.boss ? BOSS_TOPIC : TOPIC)[a.on.replace(/-\d+$/, '')];
  return line && fits(line, s) ? { line: put(line, s) } : topic && fits(topic, s) ? { topic: put(topic, s) } : {};
}
