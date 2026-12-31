// What a showman can say when he joins in on what somebody else said. It has to answer what was said, so the lines go by what the question was about and by
// whether the other one was modest about it (`calm`) or not (`loud`). `any`: fits whatever was said about it, so it is also there for words of somebody's own.
// The number is the tone. A line with a gap that can't be filled is left out. `<`: only for somebody who wasn't ahead of him in that race.
// Written the way a driver would say it to a camera: cheeky, never nasty, and never about somebody who lost a seat or didn't finish.
import type { Answer, Tone } from './press';
import { hash } from './words';

type Set3 = { loud: string[]; calm: string[]; any: string[] };
const DRIVER: Record<string, Set3> = {
  win: {
    loud: ["2 They're good when everything goes their way. I'd like to see them do it with me next to them.", "2 They should enjoy it, because I'm coming for the next one.", "1 It was a good win. I wouldn't call it more than that yet."],
    calm: ["1 They're being too modest. I know how quick they were, and I still think I can beat them.", "2 That was very polite. I'd have been a lot louder about it, and I will be when it's my turn.", "1 Fair play to them. I'd like to make the next one a bit harder."],
    any: ["1 They won at {track} and they deserved it. I want the next one.", "2 Everybody is talking about who won at {track}. I'm thinking about who wins at {next}."],
  },
  duel: {
    loud: ["2 They beat one driver. There are plenty of us left, and I'm one of them.", "2 I haven't had my turn yet, so I wouldn't celebrate too much.", "1 Those are big words after one race. I'd like to hear them on the grid next to me."],
    calm: ["1 Well raced by both of them. I'd like a go as well.", "2 They sound very friendly for a winner. I hope they stay that friendly when I've beaten them.", "1 I like how they took that. I'd still like to be the one who ends it."],
    any: ["1 I watched that one closely, and I think I know how to beat them.", "2 I'd have won that one, and I think they know it."],
  },
  duelLost: {
    loud: ["2 They lost that one, and I'd be asking myself how before I said anything else.", "1 They've had their go. Somebody else should get the next one."],
    calm: ["1 That's a good way to take it. I'd still want to win it back straight away.", "2 They took that better than I would have. Then again, I don't plan on losing one."],
    any: ["2 I'd have made that one a lot closer.", "1 I think they'll be back, and I'd like to race them when they are."],
  },
  belt: {
    loud: ["2 If they want a challenger, they should keep their phone on this week.", "2 It's easy to feel good about a belt when nobody has come for it, and I'm thinking about it."],
    calm: ["1 They're right, a belt should be raced for. I'd be happy to help with that.", "2 That was nicely said. I still think the belt would look better on me."],
    any: ["2 I've been thinking about that belt, and I've got a good place for it in my motorhome.", "1 Somebody has to go and get it, and I wouldn't mind if that was me."],
  },
  podium: {
    loud: ["1 A podium is a good result. I'd wait a bit before I said the rest of that.", "2 They can keep the podium. I'm after the step they didn't get."],
    calm: ["<1 They drove well, and I'd like to be the one up there next time.", "2 They sound very happy with that. I wouldn't be, unless it was the win.", "1 That's fair, it was a good drive. I'd like to see them in my mirrors next time."],
    any: ["1 There are three places up there, and I want one of them at {next}.", "<2 I'd have fancied my chances for that podium too."],
  },
  points: {
    loud: ["2 The way they talk, you'd think they had won the race.", "1 I like the confidence. The results have to come with it, though.", "2 If they should be at the front, I'm still waiting to see them there."],
    calm: ["1 That's a fair way to look at it. I'd want a lot more than that.", "2 They're happy with that result. I'd have been annoyed all evening."],
    any: ["1 They had a decent evening at {track}. I'm planning a better one at {next}.", "1 It's very close in this league, and I know I can finish ahead of them."],
  },
  up: {
    loud: ["2 One good race, and they've already forgotten the one before.", "1 They did well, and I'd like to see it twice before I get excited."],
    calm: ["1 They earned that one. I hope they enjoyed it, because I want that place next time.", "2 They're being very humble about it. I'd have told everybody twice."],
    any: ["1 They're getting quicker, and I've noticed.", "2 They've found some pace. They'll need a bit more to stay ahead of me."],
  },
  bad: {
    loud: ["1 I hear that from somebody every week. I'd like to see it on track.", "2 If there's that much more to come, I hope I'm next to them when it does."],
    calm: ["1 They took that well. It's a tough league, and that's why I like it.", "2 They're handling it better than I would. I'd have been in a bad mood all week."],
    any: ["1 Everybody has a race like that. You just have to be quicker the next time.", "2 I hope they have a better one at {next}, as long as they have it behind me."],
  },
  mate: {
    loud: ["1 I'm not sure their team mate sees it the same way.", "2 They can work out who's quicker in that team. I want to be ahead of both of them."],
    calm: ["1 It's nice that they get on so well. I'd still like to beat the pair of them.", "2 It all sounds very friendly in that team. I'd be trying to beat the other car every single week."],
    any: ["1 That team has two good drivers, and I want to finish ahead of both.", "2 I've got my eye on both of those cars."],
  },
  fight: {
    loud: ["1 I'd like to hear what the other one says about that.", "2 They're so busy with each other that they won't see me coming."],
    calm: ["1 They race each other really well. I wouldn't mind getting in between them.", "2 They're very friendly, the two of them. I'd like to go and spoil that."],
    any: ["1 It's been a good fight to watch, and I'd like to be part of it.", "2 They can keep fighting each other. It makes my life a lot easier."],
  },
  leader: {
    loud: ["2 The season isn't over yet, so I'd wait with the party.", "1 They've been very good this season. I still think they can be caught."],
    calm: ["1 They know it isn't won yet, and so does everybody else.", "2 They sound a little careful to me. I'd be careful too in their place."],
    any: ["1 Everybody wants to catch them, and I'm one of them.", "2 It must be nice up there. I'd like to make it a bit less comfortable at {next}."],
  },
  champion: {
    loud: ["1 They won it, so they can say what they like today.", "2 They should enjoy it this winter. I want it next season."],
    calm: ["1 That was well said, and they deserved it. I'll be back for it next season.", "2 It was a nice speech. I've started working on mine."],
    any: ["1 Congratulations to all of them. I know exactly what I have to do now.", "2 This season was theirs, and I'd like the next one."],
  },
  season: {
    loud: ["1 I've heard that before, and I'd like to see the results that go with it.", "2 I remember some of those races a bit differently."],
    calm: ["2 I like racing them as well. I like beating them even more.", "1 That's a kind way to look at it. I've got a longer list of things I want to put right."],
    any: ["1 It's been a good season to be part of, and I want more out of it than I've had so far.", "2 They'll remember this season, and I'd like them to remember me in it."],
  },
  opener: {
    loud: ["2 It's very early to be talking like that, and I'm planning to change their mind.", "1 Everybody feels quick after the first round. We'll see who still says it in a month."],
    calm: ["1 I agree, it's too early to say much. I just know that I want to be at the front.", "2 Everybody is still being nice to each other. Give it a few weeks."],
    any: ["1 It's a long season, and I'm only getting warmed up.", "2 I saw enough in that race to know where I can beat them."],
  },
  debut: {
    loud: ["2 Welcome to the league. They'll find out soon enough how hard it is.", "1 I like that they aren't shy. It makes me want to race them."],
    calm: ["1 It's good to have them here. I won't be that friendly on track.", "2 That's a sweet answer. They should wait until they've raced me."],
    any: ["1 The first race is the easy one, because nobody knows what to expect from you.", "2 There's always room for another quick driver, as long as it's behind me."],
  },
  back: {
    loud: ["2 We managed without them, and I'd got used to the extra space.", "1 It's good to see them back. I haven't slowed down in the meantime."],
    calm: ["1 I'm glad they're back, because it's a better race with them in it.", "2 They can have a few laps to get used to it again. After that I'm coming."],
    any: ["1 It's good that they're back. Now I'd like to race them properly."],
  },
  reserve: {
    loud: ["2 If they want a seat, they'll have to come and take it from somebody. It won't be mine.", "1 That's how a reserve should think. They'll have to beat a few of us first."],
    calm: ["1 That's a hard job, and I respect it. I like to know where I'm sitting every week.", "2 They're very patient about it. I'd have been knocking on every door in the paddock."],
    any: ["1 I'd like to see what they can do over a whole season."],
  },
  both: {
    loud: ["2 They did two races in one night, and they've still got the energy to talk.", "1 I'd like to race them on a night when they've only got one to think about."],
    calm: ["1 I respect that, because one race is hard enough when you do it properly.", "2 They did well to get through both. I'd have wanted to win both."],
    any: ["2 I'd put everything into one race and try to win it."],
  },
  ex: {
    loud: ["2 I think they enjoyed that a little too much.", "1 I'd have said the same, to be honest. It must have felt good."],
    calm: ["2 They're being very polite about it. I'd have waved on the way past.", "1 That's a classy answer. I'm not sure I'd have managed that."],
    any: ["1 There's always a bit extra in those races, and I like watching them."],
  },
  free: {
    loud: ["2 If a team is looking for somebody quick, they should ring me first.", "1 There are a few of us with a point to prove, so there might be a queue."],
    calm: ["1 That's the right attitude. The good seats don't come to you, though.", "2 They're very relaxed about it. I'd want it sorted before somebody like me takes the seat."],
    any: ["1 There are only so many good seats, and everybody wants one."],
  },
  linked: {
    loud: ["2 If they're that popular, I'd like to see the list.", "1 Every season somebody is about to sign for everybody. I'll believe it when it's done."],
    calm: ["1 They're not saying much, and I think that tells you enough.", "2 When a driver goes that quiet, there's usually something in it."],
    any: ["2 I'm a bit surprised that team didn't ring me first.", "1 It's a good seat, so I understand why people are talking about it."],
  },
  signed: {
    loud: ["2 A signature won't make them any quicker.", "1 They sound very sure about it. I'll see them on track next season."],
    calm: ["1 I'm happy for them. They've got one thing less to worry about, and I've got one more car to beat.", "2 I'm happy for them, and I hope they like the view of my rear wing."],
    any: ["1 That's one seat gone for next season. It makes the rest of it more interesting.", "2 They'll need that car to be quick next season, because I will be."],
  },
  joined: {
    loud: ["2 A new suit won't make them any quicker. I'll wait and see what they do on track.", "1 They sound very sure of themselves. I like that, and I'd like to test it."],
    calm: ["1 I hope it works out for them. I'll still be trying to get past that car.", "2 They're being very nice about their new team. I'll be less nice to it at {next}."],
    any: ["1 It looks like a good move on paper, and we'll find out on track.", "2 I don't mind which car they're in, as long as it's behind mine."],
  },
  stays: {
    loud: ["2 They're staying, so at least I know where to find them.", "1 They sound very pleased with that deal. I'd want to see it on track as well."],
    calm: ["1 It's nice to see somebody stay where they're happy. I'll keep trying to beat them there.", "2 That's a loyal answer. I hope their team is ready for me next season."],
    any: ["1 They know that team by now, so there are no excuses left."],
  },
  next: {
    loud: ["2 If they want to win there, they'll have to get past me first.", "1 Everybody sounds confident before a race. I'd like to hear it again afterwards."],
    calm: ["1 A clean race sounds good to me. I'd just like to be in front in it.", "2 They can have the clean race, and I'll take the win."],
    any: ["1 I've had {next} in my diary for weeks.", "2 I'm looking forward to {next} as well, and I think I'll enjoy it more than they will."],
  },
  pause: {
    loud: ["1 They're not the only one who'll be practising.", "2 They can do as many laps as they want. I'll still be ready for them."],
    calm: ["2 They should have a good rest. I'll do some of their laps for them.", "1 I'm glad somebody is enjoying the break. I'd race tomorrow if I could."],
    any: ["1 I don't like breaks. I'd race tomorrow if I could."],
  },
  office: {
    loud: ["1 I think that's a talk for behind closed doors.", "2 They've got a lot to talk about over there. I'm getting on with the racing."],
    calm: ["1 That was a very grown-up answer. I'm not sure mine would have been.", "2 They're being very diplomatic. I'd love to know what they said with the door closed."],
    any: ["1 They can sort that out between them. I want to talk about racing.", "2 I don't mind what goes on in that team, as long as their cars are behind mine."],
  },
  solo: {
    loud: ["1 That's a big thing to say out loud. I'll be watching that one closely.", "2 They're so busy with each other that they've forgotten about me."],
    calm: ["2 They got a one-on-one with Loose Wheelnut and stayed polite. I'd have used it better.", "1 That's a respectful answer. I hope it's still that friendly after the race."],
    any: ["1 I'll see both of them at {next}.", "2 I think I can beat the two of them on the same evening."],
  },
  verdict: {
    loud: ["1 I'd have gone for the other one.", "2 They picked one of those two. I'd have picked me."],
    calm: ["1 I'd have gone for the other one.", "2 That's a very careful answer. I'd have picked me, and I'm not even in it."],
    any: ["1 It's a hard one to call, and I'd like to be close enough to see it."],
  },
  verdictSelf: {
    loud: ["1 They were asked about two other drivers, and they still ended up talking about themselves. I respect that a lot.", "2 If they're in front of both of those, they'll still have me to deal with."], calm: [],
    any: ["1 It's a hard one to call, and I'd like to be close enough to see it."],
  },
  /** He is one of the two it was about. */
  verdictMe: {
    loud: [], calm: [],
    any: ["2 They can back whoever they like. I'm going to win it.", "1 It's nice that people are talking about it. I can't wait to get started.", "2 I don't need anybody to back me, because I know what I can do.", "1 I'll remember who they went for."],
  },
  day: {
    loud: ["2 I didn't know we were allowed to pick ourselves. I'd have won it a few times by now.", "1 At least they're honest about it."],
    calm: ["1 That's a fair choice. I'd like to hear my own name next time.", "2 It was a good drive, but they should have watched mine a bit more closely."],
    any: ["1 There were a few good drives at {track}, and I'd like to think mine was one of them."],
  },
  other: { loud: [], calm: [], any: ["2 They can say what they like, and I'll still try to finish ahead of them.", "1 I've read what they said, and I'd like to talk about it again after the next race."] },
};
const BOSS: Record<string, Set3> = {
  boss: {
    loud: ["2 It's easy to say that from the pit wall. Their drivers still have to get past me.", "1 That boss expects a lot. I'd love to know what the drivers think of it."],
    calm: ["1 That's a very patient boss. I'm not sure I'd be that patient.", "2 It sounds like a lovely place to work. It won't help them much against me on track."],
    any: ["2 I don't mind what the plan is over there, as long as their cars finish behind mine.", "1 I'll keep an eye on that team at {next}."],
  },
  drives: {
    loud: ["1 Running a team and driving for it is a lot of work. I'm happy with just the driving.", "2 They can be the boss all week. On race day they're just another car to get past."],
    calm: ["1 I respect anybody who does both jobs. I've got my hands full with one.", "2 They sound very fair about it. I'd probably give myself the better car."],
    any: ["2 They've got two jobs and I've got one, so I know who has more time to practise."],
  },
  rivals: {
    loud: ["1 That's a strong thing to say about another team. We'll see who's right in a few rounds.", "2 They can look up or down the table as much as they like. I'll be in the way."],
    calm: ["1 That's a polite way to talk about a rival. I'd have had a bit more to say.", "2 They sound very respectful. I'd still like to see their cars in my mirrors."],
    any: ["1 It's close between the teams, and every point I score helps us."],
  },
  pause: {
    loud: ["1 I'm glad I'm not the one who has to show them my laps.", "2 They can practise as much as they want. I'll still be ready for them."],
    calm: ["1 That sounds like a nice break. I'd race tomorrow if I could.", "2 They should get some rest. They'll need it when we start again."],
    any: ["1 I'm counting the days until we race again."],
  },
  warm: {
    loud: ["1 That's how a boss talks when things are going well.", "2 It all sounds very cosy over there. I'd like to see how cosy it is after a bad race."],
    calm: ["1 It sounds like they get on well. I'd still like to beat them.", "2 That's all very sweet. I'll try to spoil the mood at {next}."],
    any: ["1 It's good for a team when the driver and the boss get on."],
  },
  staying: {
    loud: ["1 They sound very happy with that. I'll find out on track if they're right.", "2 They kept the same driver, so at least I know what to expect."],
    calm: ["1 It's good when that works out for both. I'll keep trying to beat them.", "2 That's very loyal of the two of them. I hope they're still this happy after {next}."],
    any: ["1 They know each other by now, so there are no excuses left."],
  },
  target: {
    loud: ["1 I like a boss who says it out loud. Now the drivers have to go and do it.", "2 That's a big target, and I'd like to be one of the reasons they miss it."],
    calm: ["1 That's a careful target, and I'd have aimed higher.", "2 With a target like that they should be fine, as long as they don't meet me too often."],
    any: ["1 It's good to know what they're aiming for. It tells me who I have to beat."],
  },
  looking: {
    loud: ["2 If they want somebody quick, they know where to find me.", "1 That's going to be a busy phone this week."],
    calm: ["1 They're being careful about it, and I'd still keep an eye on that team.", "2 They don't have to look very far, because I'm right here."],
    any: ["1 I think a few drivers will have read that twice."],
  },
  about: {
    loud: ["1 I wouldn't want to read that about myself in the news.", "2 If a boss said that about me, they'd get their answer on track."],
    calm: ["1 That was a kind answer. I'm not sure I'd have been that kind.", "2 I'd like to hear a boss talk about me like that. I'd have it printed on my helmet."],
    any: ["1 I'd like to hear what they would say about me."],
  },
  promise: { loud: [], calm: ["1 That's a brave thing to say in public, and I'll remember it.", "2 Everybody has read that now, so they'd better mean it."], any: ["1 I'd want that from my boss as well."] },
  signing: {
    loud: ["2 If that's the best driver they could get, they can't have asked me.", "1 They sound very happy with that. I'll find out on track how good a deal it was."],
    calm: ["1 It sounds like a good signing. I'll give them a proper welcome on track.", "2 I'm happy for them. I'd have been more expensive."],
    any: ["1 That's an interesting line-up, and I'm looking forward to racing them."],
  },
  new: {
    loud: ["1 A new boss always wants to change everything. I'll wait and see.", "2 They can change whatever they like. I'm still going to be a problem for them."],
    calm: ["1 It sounds like a sensible start. I hope it goes well for them, just not when I'm around.", "2 They sound very relaxed for somebody with a new job. I'd like to change that at {next}."],
    any: ["1 A new boss needs a while to settle in, and I plan to use that."],
  },
  good: {
    loud: ["2 If they expect that every week, I'm going to disappoint them.", "1 They want more than that, and I understand it, because so do I."],
    calm: ["1 They should enjoy it. It won't be that easy at {next}.", "2 They're very proud over there, and they've earned it. I'd like to spoil the next one."],
    any: ["1 That team is quick at the moment, and I like a challenge."],
  },
  bad: {
    loud: ["1 I'm glad I don't have to be in that meeting.", "2 They can have a long talk about it. I'll take the points in the meantime."],
    calm: ["1 It's good that they stick together. The rest of us won't wait for them, though.", "2 They're staying very calm. I'd like to give them something to worry about."],
    any: ["1 I think they'll be back, and I'll be ready when they are."],
  },
  other: { loud: [], calm: [], any: ["2 They can say what they like, as long as their cars finish behind mine.", "1 I've read what they said, and I'd like to talk about it again after the next race."] },
};
const ids = (m: Record<string, string>) => new Map(Object.entries(m).flatMap(([k, l]) => l.split(' ').map((id) => [id, k] as const)));
const OF = ids({
  win: 'first-win win-again win pole-win', duel: 'belt-took belt-kept call-won', duelLost: 'belt-lost call-lost', belt: 'belt-idle', podium: 'first-podium podium-run podium', points: 'fourth first-points sprint-good points run', up: 'climb best sprint-up charge',
  bad: 'drop slid eleventh outside sprint-down pole-lost no-points old-behind', mate: 'one-two mate-double mate-ahead mate-score-up mate-behind mate-score-down', fight: 'rival-front rival-behind above chased', leader: 'leads leads-close', champion: 'champion', season: 'season finale', opener: 'opener', debut: 'first-race', back: 'back', reserve: 'reserve', both: 'both', ex: 'old-ahead',
  free: 'unsigned', linked: 'rumour', signed: 'signed back-ahead back-own', joined: 'new-team settling back-joined back-signed back-rookie', stays: 'back-stays', next: 'next', pause: 'break', office: 'back-backed back-pushed back-soft back-hard back-after back-handed back-stood back-new back-back', solo: 'solo', verdict: 'verdict', day: 'day',
}), OF_BOSS = ids({ boss: 'style', drives: 'drives', rivals: 'above below', pause: 'break', warm: 'warm', staying: 'stays', target: 'target', looking: 'looking', about: 'ex-good ex-bad ex-high ex-low cold linked leaving open safe keep', signing: 'signed ahead', new: 'took returned first', good: 'win podium double', bad: 'out dry even' });
/** Where the race is what it's about, so that how the two of them did there belongs in the answer. */
const RACED = /^(win|podium|points|up|bad|fight|leader|season|opener|debut|back)$/;
/** Nobody gets to be clever about a race that ended early or a seat that is gone. */
const NEVER = /^(dnf|dnf-again|back-dropped|back-broken|released|gone|jump)$/;

export type Heard = {
  id: string; /** Which question it was. */ on?: string; boss?: boolean; tone: Tone; /** In his own words, so we don't know what it says. */ own?: boolean; safe?: boolean;
  /** He is one of the two the verdict was about. */ me?: boolean; /** They drive for the same team. */ mates?: boolean; track?: string; next?: string;
  /** In that race he finished ahead of the one who spoke, or behind. */ race?: 'ahead' | 'behind'; /** The same in the championship. */ table?: 'ahead' | 'behind';
};
/** Up to four things to say, or none when this isn't something to joke about. `who`: two drivers don't get the same ones. The same words always give the same list. */
export function jumpsFor(h: Heard, who: string): Answer[] {
  const base = (h.on ?? '').replace(/-\d+$/, ''); if (NEVER.test(base)) return [];
  const all = h.boss ? BOSS : DRIVER, kind = h.boss ? (h.safe ? 'promise' : OF_BOSS.get(base) ?? 'other') : h.me ? 'verdictMe' : base === 'verdict' && h.tone === 2 ? 'verdictSelf' : OF.get(base) ?? 'other', s = h.mates ? all.other : all[kind], seed = hash(`${h.id}:${who}`);
  const put = (t: string): Answer | undefined => { const m = /^(<)?([12]) (.*)$/.exec(t)!, gaps = { track: h.track, next: h.next } as Record<string, string | undefined>; if ((m[1] && h.race === 'ahead') || [...m[3].matchAll(/\{(\w+)\}/g)].some(([, k]) => !gaps[k])) return undefined; return { text: m[3].replace(/\{(\w+)\}/g, (_x, k: string) => gaps[k]!), tone: Number(m[2]) as Tone }; };
  const turn = (l: string[]) => { const x = l.map(put).filter((a): a is Answer => !!a); return x.map((_, i) => x[(seed + i) % x.length]); };
  // What the results say, which always makes sense. Not about a verdict or a driver of the day, where it isn't about the two of them.
  const at = h.track, next = h.next, pick = (...l: string[]) => put(l[(seed >>> 5) % l.length]), mine = h.boss || (!RACED.test(kind) && !(kind === 'other' && !h.boss)) ? undefined : at && next && h.race === 'ahead' ? pick('1 I finished ahead of them at {track}, and I\'d like to do it again at {next}.', '2 I was in front of them at {track}, so they know what the back of my car looks like.', '1 I had a good look at them in my mirrors at {track}. I hope to see them there again.') : at && next && h.race === 'behind' && kind !== 'win' ? pick('1 They were ahead of me at {track}, and I want to change that at {next}.', '2 They got me at {track}, and they won\'t get me at {next}.', '1 I was behind them at {track}, so I know exactly where I can catch them.') : !at && h.table ? put(h.table === 'ahead' ? '1 I\'m ahead of them in the championship, and I plan to keep it that way.' : '2 They\'re ahead of me in the championship, and I\'m working on that.') : undefined;
  const said = h.own ? [] : turn(h.tone > 0 ? s.loud : s.calm), any = turn(s.any), out: Answer[] = [], add = (a?: Answer) => { if (a && out.length < 4 && !out.some((o) => o.text === a.text)) out.push(a); };
  for (const a of said.slice(0, 2)) add(a); add(any[0]); add(mine); for (const a of [...any, ...said]) add(a); for (const a of turn(all.other.any)) if (out.length < 3) add(a);
  return out.sort((a, b) => a.tone - b.tone);
}
/** Every line, for the tests. */
export const ALL = { driver: DRIVER, boss: BOSS, of: OF, ofBoss: OF_BOSS, never: NEVER };
