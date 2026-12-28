// Loose Wheelnut: the one voice in the paddock with an opinion. Somebody who has watched this sport for thirty years, knows the table by heart and says
// what others only think. He's hard on people because he thinks they can do better, and he says how.
//
// Everything is still picked by rule. An opinion here is a number out of facts.ts, and then what Loose Wheelnut makes of it. Rules for new ones:
//   Write it the way somebody would say it over a pint. Mano's first rule: it can't sound like AI. So no "that's not A, that's B" in any shape, no
//   "Big talk. Small points." staccato, no question that answers itself, no neat little proverb to finish on. The tests catch the worst of it.
//   A hard word comes with a reason and with what he'd do about it. Every number has to be in the facts.
//   Hard on results, targets, titles and contracts. Never on somebody as a person, on why a race ended early, or on somebody who has just lost a seat.
//   Criticism goes up, not down: only drivers in the top eight get it. Two team mates may always be compared, by their results.
//   What somebody wrote himself is never judged, only the ready-made answers are (`tone`). "They" for everybody. No long dashes.
// What stands before the | is the opinion, and what stands after it is why.
import type { DriverFacts, PairFacts, TeamFacts } from './facts';
import { and, many, num, pts, surname, th, up } from './words';

type Take = string | false | undefined | 0 | null;
/** "van 't Land" at the start of a sentence is "Van 't Land". */
const caps = (t: string) => t.replace(/(^|\||[.?!] )(\p{Ll})/gu, (_m, a: string, b: string) => a + b.toUpperCase());
const one = (l: Take[], turn: number): string | undefined => { const all = l.filter((x): x is string => !!x); return all.length ? caps(all[turn % all.length]) : undefined; };
/** Nobody in here should be told off for being thirteenth. */
const TOP = 8;
/** What a gap comes to in every round that's left. */
const each = (gap: number, left: number) => Math.max(1, Math.ceil(gap / left));

export function driverTake(kind: string, d: DriverFacts | undefined, o: { name: string; about?: string; track: string; tone?: number }, turn: number): string | undefined {
  if (!d) return undefined;
  const s = surname(o.name), A = o.about && surname(o.about), t = o.track, pos = d.pts ? d.pos : undefined, top = !!pos && pos <= TOP, lead = d.lead, gap = lead?.[1] ?? 0, boss = lead?.[0] && surname(lead[0]), left = d.left ?? 0, togo = many(left, 'round'), next = d.next?.[0], place = typeof d.place === 'number' ? d.place : undefined, before = typeof d.before === 'number' ? d.before : undefined;
  const mate = d.mate && surname(d.mate[0]), theirs = d.mate && typeof d.mate[1] === 'number' ? d.mate[1] : undefined, wins = d.wins ?? 0, pods = d.pods ?? 0, starts = d.starts ?? 0, duel = d.duel, form = d.form, best = d.best, above = d.up && surname(d.up[0]), step = d.up?.[1] ?? 0, tone = o.tone;
  const chasing = !!pos && pos > 1 && pos <= TOP && !!boss && gap > 0 && left > 0, near = chasing && gap < 25;
  const title: Take[] = [
    pos === 1 && gap >= 20 && left > 0 && `This championship is over, and ${s} has won it.|${boss} needs about ${each(gap, left)} points a round with ${togo} left, and nothing I've seen this season tells me it's coming. My only advice would be to keep racing for wins, because I've seen bigger leads disappear when a driver starts being careful.`,
    pos === 1 && gap > 0 && gap < 20 && left > 0 && `${s} has earned that lead, and I still wouldn't sleep well on ${pts(gap)}.|One retirement gives it straight to ${boss}, with ${togo} left for that to happen in. If I were on that pit wall I'd be asking for one more win before anybody starts counting.`,
    pos === 1 && gap > 0 && starts > 2 && `I'd love to see somebody really go after ${s}.|We're ${many(starts, 'round')} in and ${boss} is the closest, ${pts(gap)} back. The quick drivers behind keep taking points off each other, which suits the leader perfectly.`,
    near && `I still give ${s} a proper chance in this championship.|${up(pts(gap))} over ${togo} is about ${each(gap, left)} a round, and one bad evening for ${boss} covers most of that.${next ? ` Finish ahead of ${boss} at ${next} and the mood in that paddock changes.` : ''}`,
    chasing && !near && !!above && above !== boss && step > 0 && step <= 20 && `I'd tell ${s} to forget about ${boss} and look one place up.|${up(pts(gap))} with ${togo} left is too much for me. ${above} is only ${pts(step)} ahead in ${th(pos! - 1)}, and I'd expect ${s} to win that fight.`,
  ];
  const sleeper: Take[] = [
    !!pos && pos > TOP && !!best && best[0] <= 8 && `I rate ${s} a lot higher than ${th(pos)} in the championship.|They ${best[0] === 1 ? 'won' : `were ${th(best[0])}`} at ${best[1]}, so I know the speed is in there.${left > 1 ? ` With ${togo} to go I'd stop looking at the table, pick one race and throw everything at it.` : ''}`,
    !!pos && pos > TOP && !!above && step > 0 && step <= 12 && left > 0 && `I think ${s} can still climb a few places this season.|${above} is only ${pts(step)} ahead, and it's tight all through that part of the table. A couple of tidy evenings would do it, and I'd be disappointed for them if it didn't happen.`,
  ];
  const contract: Take[] = [
    top && !d.future && d.until === d.season && `I'm amazed nobody has announced ${s} for next season yet.|They're ${th(pos!)} in the championship and out of contract when this one ends. Half the bosses in this league should have made that call weeks ago, and I'd love to hear their excuse.`,
    top && d.future && d.future !== d.team && `I'd have waited a bit longer if I were ${s}.|When you're ${th(pos!)} in the championship, the best offers tend to come at the end of the season. ${d.future} are getting a very good driver early, so I hope they've told them exactly what the plan is.`,
    top && d.future && d.future === d.team && `I can see why ${s} is staying at ${d.team}, although I'd have listened to a few others first.|They're ${th(pos!)} in the championship, so people would have called. I hope the team has promised to move forward with them, because that driver is ready for more.`,
  ];
  const voice: Take[] = tone === undefined ? [] : tone >= 2 ? [
    `Good on ${s} for saying that in public.|It puts a bit of pressure on, and I think some drivers go better with it.${next ? ` If they back it up at ${next} it'll look brilliant, and if they don't I'll be the first to bring it up.` : ''}`,
    top && `That's a big statement from ${s}, and I think they've got the results for it.|You don't get to ${th(pos!)} in the championship by accident. Now I'd like to see it in qualifying, because that's where a confident driver usually shows it first.`,
  ] : tone <= -2 && top ? [
    `I'd have liked a bit more from ${s} there.|Nobody gets to ${th(pos!)} in the championship by being that calm, so I'm guessing we got the polite version. I'd enjoy the other one a lot more.`,
  ] : [];
  const by: Record<string, Take[]> = {
    win: [
      wins >= 3 && `For me ${s} is the best driver in this league right now, and I'll happily argue about it.|Anybody can have one great evening. ${up(num(wins))} wins in ${many(starts, 'round')} means the starts, the tyres and the traffic are all under control, and that's a lot harder than one quick lap.`,
      chasing && !!before && before >= 6 && `What annoys me about ${s} is that a win at ${t} still leaves them ${pts(gap)} behind ${boss}.|They were ${th(before)} the round before. Turn an evening like that into a fourth or a fifth and we'd be talking about a title fight, because they clearly have the pace.`,
      wins === 1 && !!next && `I'm pleased for ${s}, and now I want to see how they deal with being expected to win.|The first one often comes when nobody is looking at you. Everybody will be looking at ${next}, and I think they're good enough to be in the fight again.`,
      !!theirs && theirs >= 5 && theirs <= 12 && `${s} won and ${mate} came ${th(theirs)}, so there's time to be found in the other car.|I'd sit the two of them down with both sets of data this week. ${mate} can get a lot closer than that, and ${d.team} need them both scoring.`,
      !!pos && pos > TOP && `I've been waiting for ${s} to do something like this.|${up(th(pos))} in the championship looks far too low for somebody who can win at ${t}.${left > 1 ? ` There's enough time left to climb a good few places if they take that into ${next ?? 'the next round'}.` : ''}`, ...title.slice(0, 4),
    ],
    podium: [
      place === 2 && pods >= 2 && `If I were ${s} I'd be a bit annoyed with second, and I mean that as a compliment.|That's ${num(pods)} podiums now, so we all know the pace is real. I'd go back over the last ten laps, find what was missing, and take it to ${next ?? 'the next one'}.`,
      !wins && pods >= 2 && `${up(num(pods))} podiums without a win is starting to bother me with ${s}.|Usually that comes down to qualifying, or to being a little too careful near the end. I'd forgive them for throwing one away if they were going for the win.`,
      !wins && left > 1 && `I've got ${s} down to win a race before this season is out.|There are ${togo} left and they're already on the podium. If I'm wrong I'll shave my head, which takes about two minutes when you're a wheelnut.`,
      pods === 1 && starts >= 3 && `I hope ${s} believes it now.|It took ${many(starts, 'round')} to get that first podium, and I think there are more in there.${next ? ` I'd write down everything they did differently at ${t} and do the same at ${next}.` : ''}`, ...title.slice(3, 4),
    ],
    points: [
      top && !!form && form.every((p) => p >= 4 && p <= 10) && `${s} has finished ${and(form.map(th))} in the last three rounds, and I think there's more to come.|They've got the race pace, so I'd be looking at qualifying. Start two rows further up and those same evenings turn into podiums.`,
      !!duel && !!mate && duel[0] - duel[1] >= 2 && duel[0] + duel[1] >= 4 && `${s} has beaten ${mate} in ${num(duel[0])} of their ${many(duel[0] + duel[1], 'round')} together, and ${d.team} should be asking why.|I rate ${mate}, so I'd start with the setups and the data. Get that second car up there and the whole team moves up the championship.`,
      !!place && place > 3 && place <= 10 && !!above && step > 0 && step <= 20 && pos! > 3 && `I thought ${th(place)} at ${t} was a better drive than people will give it credit for.|Everybody watches the front, so nobody sees the work ${s} puts in to bring those points home. ${above} is ${pts(step)} ahead in the championship, and that's who I'd be chasing now.`,
      ...title.slice(4), ...sleeper,
    ],
    after: [...title, ...contract, ...sleeper, ...voice],
    next: [!!next && !!above && step > 0 && step <= 20 && `I'll be keeping an eye on ${s} at ${next}.|${above} is ${pts(step)} ahead in the championship, so there's a place to be won straight away. I'd want them to be brave in the first few laps, before everybody settles in.`, ...title, ...voice, ...sleeper],
    call: [
      !!A && `${s} did what you have to do in a call-out and finished in front.|I hope ${A} asks for another one later in the season, because one race doesn't settle much between two drivers like that. I'd watch it again tomorrow.`, ...voice,
    ],
    beaten: [top && `If I were ${s} I'd ask for a rematch this week.|A driver who's ${th(pos!)} in the championship shouldn't leave it like that. I think they'd have a very good chance the second time, now they know what to expect.`],
    belt: [`I hope ${s} says yes to everybody who wants a go at that belt.|It's worth a bit more every time it's defended, and I'd hate to see it gather dust. I'd start with whoever has been talking the most.`, `Winning the belt was hard work, and I think keeping it will be harder.|Everybody who fancies themselves in this league is looking at ${s} now. I'd take the toughest one first, while the confidence is high.`],
    about: [
      !!A && top && (tone ?? 0) < 0 && `I think ${s} is being kinder about ${A} than they'd be with the microphone off.|They're racing for the same points, so of course they want to beat each other. I'd love to hear one of them say it.`,
      !!A && (tone ?? 0) > 0 && `I like where this is going between ${s} and ${A}.|There's a bit of needle in it, and that usually brings the best out of two good drivers.${next ? ` If they end up side by side at ${next}, I won't be looking at anything else.` : ''}`,
      ...title.slice(3), ...sleeper,
    ],
    leader: [...title.slice(0, 3), ...voice],
    champion: [`I've got nothing clever to say about ${s} today except well done.|You can pick holes in any champion, and I've tried. They were the best over a whole season, and everybody else will spend the winter working out how to beat them.`],
    // Only for somebody at the front, only for a race he finished, and never as a joke.
    quiet: [
      !!pos && pos <= 5 && !!place && place >= 8 && (!before || before < 8) && `${up(th(place))} at ${t} was poor by the standards ${s} has set, and I expect they'd tell you the same.|They're ${th(pos)} in the championship because they're usually a lot better than that, so I'd call it one bad evening and move on. Two in a row would worry me.`,
      !!pos && pos <= 5 && !!place && place >= 8 && !!before && before >= 8 && `That's two quiet rounds from ${s} now, and I'd want to know what has changed.|${up(th(before))} and then ${th(place)} is a long way off what got them to ${th(pos)} in the championship. I'd go back to the setup from their last good weekend and build it up again from there.`,
    ],
    linked: contract, future: contract, stays: contract, joined: [...contract, ...voice], heard: voice,
  };
  by.up = by.points; by.word = by.after;
  return one(by[kind] ?? [], turn);
}

export function bossTake(kind: string, t: TeamFacts, o: { team: string; tone?: number; aim?: number }, turn: number): string | undefined {
  const T = o.team, pos = t.pts ? t.pos : undefined, next = t.next?.[0], left = t.left ?? 0, togo = many(left, 'round'), tone = o.tone ?? 0, above = t.up?.[0], step = t.up?.[1] ?? 0, need = left ? each(step, left) : 0, [a, b] = t.split ?? [], A = a && surname(a[0]), B = b && surname(b[0]), all = t.pts ?? 0;
  const table: Take[] = [
    pos === 1 && left > 0 && !!t.down && `I've got a lot of time for what ${T} are doing this season.|They're ${pts(t.down[1])} clear of ${t.down[0]} with ${togo} left. The only thing I'd warn them about is easing off, because that's how teams get caught in the last two rounds.`,
    !!pos && pos > 1 && !!above && step > 0 && need <= 6 && `${T} should be looking at ${above} and thinking they can have them.|It's ${pts(step)} with ${togo} left, so about ${num(need)} a round. Get both cars into the points${next ? ` at ${next}` : ' every time'} and a good part of that is gone already.`,
    !!a && !!b && all >= 10 && a[1] / all >= .7 && `One driver is carrying ${T} at the moment, and that has to change.|${A} has scored ${a[1]} of their ${pts(all)}, and it's very hard to move up a championship like that. I rate ${B}, so I'd put the time into that side of the garage before ${next ?? 'the next round'}.`,
    !!a && !!b && all >= 10 && a[1] / all <= .6 && `What I like about ${T} is that both drivers are bringing points home.|${A} has ${a[1]} and ${B} has ${b[1]}. Teams with only one driver scoring always have a round where it goes wrong, and that's when a team like this one goes past them.`,
    !!pos && pos >= 4 && !!next && `${T} are driving me mad this season, because ${th(pos)} is miles below what they should be doing.|I've got no doubt there's more speed in that team than the points show. I'd pick one thing to fix before ${next} and leave the rest alone, because teams that change everything between two rounds usually go backwards.`,
    !!pos && pos >= 3 && left > 0 && tone < 0 && `That was a very relaxed answer from the ${T} boss.|Maybe it's different behind closed doors, and I hope so. They're ${th(pos)} with ${togo} left, and I'd be asking a bit more of everybody, because I think there's more in that team than we've seen.`,
    !!pos && pos >= 4 && tone > 0 && !!above && step > 0 && `I love hearing that kind of confidence from ${T}.|They're ${th(pos)}, ${pts(step)} behind ${above}, so the drivers now have to make their boss look clever. I think they can${next ? `, starting at ${next}` : ''}.`,
  ];
  const by: Record<string, Take[]> = {
    target: !pos || !o.aim ? [] : [
      o.aim >= pos && `${T} are aiming far too low, and somebody should tell them.|They're already ${th(pos)} in the championship and the target is ${th(o.aim)}. I know bosses like to be careful in public, but their drivers read this too, and I'd want mine to know that I expect more from them.`,
      o.aim === pos - 1 && step > 0 && need > 0 && need <= 8 && `I'd have asked for a little more than ${th(o.aim)} if I were running ${T}.|${above} is ${pts(step)} ahead with ${togo} left, which is about ${num(need)} a round. They can do that, so I'd already be looking at the team after that.`,
      o.aim === pos - 1 && step > 0 && need > 8 && `${up(th(o.aim))} would be a really good season for ${T}.|They need about ${need} points a round on ${above} from here, and that means both cars scoring every single time. I'd like to see them do it.`,
      o.aim < pos - 1 && left > 0 && `${up(th(o.aim))} is a lot to ask from ${th(pos)}, and I respect ${T} for saying it.|I can't see it myself with only ${togo} left, because they'd need both cars near the front every time. If they do it, I'll apologise on here in front of everybody.`,
    ],
    looking: [!!t.signed && !t.signed.length && `${T} are leaving it late, and I think it could cost them.|They haven't announced anybody for next season yet, and good drivers make up their minds early. If there's somebody they want to keep, I'd get that signed this week and look at the rest afterwards.`, ...table.slice(0, 5)],
    'boss-about': [
      tone >= 2 && `Some people won't like that answer, and I think the ${T} boss was right to give it.|A driver would much rather know where they stand than have to guess. I'd want to see some help go with the pressure, though, because that's how you get more out of somebody.`,
      !!pos && pos >= 4 && tone < 0 && `I like a boss who stands behind the driver, and I'd want to see a plan with it.|${T} are ${th(pos)} in the championship. By all means be patient, and then agree on two or three things that have to be better${next ? ` by ${next}` : ''}.`,
    ],
    'boss-new': [chiefTake(t, turn)],
    'boss-signed': [`I think ${T} have done well to get that signed.|The harder part starts now. Any driver needs a few rounds to settle in, so I'd keep the pressure off until they've had a couple of clean races.`, `Getting the signature is the nice day for a team boss.|After that it's down to ${T} to give them a setup they like and a team mate who shares things. I've seen good drivers disappear in teams that forgot about that.`],
    'team-good': table.slice(0, 5), boss: table,
  };
  return one(by[kind] ?? [], turn);
}

export function callTake(kind: string, x: PairFacts | undefined, o: { a: string; b: string; track: string; league: string; held: boolean }, turn: number): string | undefined {
  const a = surname(o.a), b = surname(o.b), at = o.track ? ` at ${o.track}` : '', known = x?.a.pts !== undefined && x.b.pts !== undefined && x.a.pos && x.b.pos, flip = !!known && x!.b.pos! < x!.a.pos!, hi = flip ? b : a, lo = flip ? a : b, gap = known ? Math.abs(x!.a.pts! - x!.b.pts!) : 0;
  const n = x?.duel, all = n ? n[0] + n[1] : 0, most = n ? Math.max(...n) : 0, ahead = n && n[0] > n[1] ? a : b, behind = ahead === a ? b : a, belt = o.held ? ` The ${o.league} belt is up for grabs as well, so there's a proper prize on it.` : '';
  if (kind === 'call-on') { const t = one([
    `I'm backing ${lo} in this one.|${gap ? `${hi} is ${pts(gap)} better off, so most people will go the other way.` : `There's very little between them.`} I just think ${lo} wants it a bit more, and in a call-out that counts for a lot.`,
    `I'm glad to see two drivers who actually want to race each other.|We could do with a lot more of this. I hope they give each other some room early on${at}, because I want to find out who's quicker, and I'd hate it to end in a gravel trap.`,
    n && all >= 2 && n[0] === n[1] ? `I honestly can't split ${a} and ${b}, which is why I like this one.|They've each finished ahead ${n[0] === 1 ? 'once' : n[0] === 2 ? 'twice' : `${num(n[0])} times`} this season. I think it goes to whoever qualifies better${at}, because it's hard work passing somebody who knows you're coming.` : `I think qualifying decides this one between ${a} and ${b}.|It's hard work passing somebody who knows you're coming. If I were either of them I'd spend the whole week on one quick lap${at}.`,
    gap >= 20 && `I respect ${lo} for being in this at all.|${hi} has ${pts(gap)} more this season, so ${lo} can afford to take a few risks${at}. In the other car I'd stay out of trouble and trust the pace.`,
    all >= 3 && most / all >= .7 && `The results say ${ahead}, who has finished in front in ${num(most)} of ${many(all, 'round')}.|I still wouldn't write off ${behind}. Drivers don't get into something like this unless they've found some pace, and I'd love to see where it came from.`,
  ], turn); return t && t + belt; }
  if (kind === 'call-won') return one([`Fair play to ${a}, who had to go out and do it with everybody watching.|I'd like to see it again before the season is over, though. ${b} is too good a driver to leave it at one race.`, `${a} took that one, and I think ${b} will be back for more.|If I were ${b} I'd watch the whole race again, write down every place where time went missing, and ask for a rematch.`], turn);
  if (kind === 'belt-took') return one([`I think the belt is in good hands with ${a}.|There'll be a queue for it now, and I'd take the best one first. ${b} should be in that queue as well, because I'd pay to see this one again.`], turn);
  if (kind === 'belt-kept') return one([`${a} keeps the belt, and I'm starting to wonder who can take it.|I'd like to see one of the front runners have a go next. ${b} deserves some credit for trying, because plenty of drivers haven't.`], turn);
  return undefined;
}

export function rumourTake(state: string, d: DriverFacts | undefined, t: TeamFacts | undefined, o: { name: string; team: string; next: boolean }, turn: number): string | undefined {
  const s = surname(o.name), T = o.team, pos = d?.pts ? d.pos : undefined, tp = t?.pts ? t.pos : undefined;
  if (state === 'talks') return one([`I hope ${T} and ${s} get this done quickly.|These things go wrong when they drag on, usually because somebody is waiting for a better offer. If they both want it, a week should be plenty.`], turn);
  if (state === 'done') return moveTake(o.next ? 'ahead' : 'signed', d, t, { name: o.name, team: T }, turn);
  if (state !== 'open') return undefined;
  return one([
    !!pos && pos <= TOP && `If I were ${T} I'd be all over this.|${s} is ${th(pos)} in the championship, and drivers like that don't come free very often. I'd find out this week what they want from a team, and then I'd get it signed.`,
    `I'd like ${T} to give ${s} an answer soon, whatever it is.|Waiting is the worst part for a driver, because you can't really talk to anybody else in the meantime. I think most of them would take a quick no over three weeks of silence.`,
    !!tp && tp >= 4 && `I can see ${s} working out at ${T}.|They're ${th(tp)} in the Constructors' Championship and I think they need somebody to shake things up a bit. I'd at least have the conversation.`,
  ], turn);
}
export function dealTake(state: string, d: DriverFacts | undefined, t: TeamFacts | undefined, o: { name: string; team: string; kind: 'seat' | 'stays' | 'loan' | 'once' }, turn: number): string | undefined {
  const s = surname(o.name), T = o.team, pos = d?.pts ? d.pos : undefined, tp = t?.pts ? t.pos : undefined, next = t?.next?.[0];
  if (state === 'offered') return one(o.kind === 'once' ? [
    `Racing for a team for one night is a lot harder than it looks.|Somebody else did the setup and you've got one evening to get used to it. I'd tell ${s} to say yes, stay out of trouble at the start and see what's possible from there.`,
  ] : o.kind === 'loan' ? [
    `I like loans, and I'd be happy to see more of them in this league.|The driver gets more racing and ${T} get somebody who can start straight away. I'd only make sure that everybody has agreed how much track time comes with it.`,
  ] : o.kind === 'stays' ? [
    !!pos && pos <= TOP && `If I ran ${T} I'd want ${s} to sign that before the week is out.|They're ${th(pos)} in the championship, and every other boss can read this story too. Whatever is still missing in that contract, I'd find a way to put it in.`,
    `I can see why ${T} want to keep ${s}.|A new driver costs you weeks, because you start again with the setup and with everything on the radio. If I were ${s} I'd still ask what's going to be better next time before I signed anything.`,
  ] : [
    !!pos && pos <= TOP && `If I were ${T} I'd be ringing ${s} every hour until that's signed.|They're ${th(pos)} in the championship, and now every boss in the paddock knows they're thinking about a move. Somebody else will have a better offer ready by the weekend.`,
    `I'd take a day or two over this if I were ${s}.|I'd want to know who the team mate is, who does the setups and what they expect from me by the end of the season. A team that really wants you is happy to talk about all of that.`,
    !!tp && tp >= 4 && `I'd love to know what ${T} have promised ${s}.|They're ${th(tp)} in the Constructors' Championship, so they need a good story about where the team is going. If I were the boss I'd be honest about the results and show them exactly what's changing.`,
  ], turn);
  if (state !== 'agreed') return undefined;
  return one([
    `I'd wait with the celebrations at ${T} until the ink is dry.|I've seen deals go wrong at this point because somebody forgot to read page nine. If the paperwork is in order, I think they can be very happy with ${s}.`,
    o.kind === 'seat' && `I'd have ${s} practising with the new team the minute this is official.|It takes a few weeks to get used to new people and a different setup.${next ? ` ${next} is coming up, and every evening they put in before that will help.` : ''}`,
    o.kind === 'seat' && !!tp && tp <= 3 && `This should worry a few people, because ${T} are already ${th(tp)} in the Constructors' Championship.|Teams that are doing well usually leave things as they are. I respect a boss who still goes out and looks for somebody, and I'd expect ${s} to be quick there.`,
    o.kind === 'stays' && `I think ${s} and ${T} have made the right decision here.|It isn't the most exciting story of the week, I'll give you that. Two people who already know how the other one works can get straight on with finding some time.`,
  ], turn);
}
/** His own interview with somebody before a race: what he asked about, and why. Never what he thinks of the answer. */
export function soloTake(x: PairFacts | undefined, o: { a: string; b: string; track: string }, turn: number): string {
  const s = surname(o.a), b = surname(o.b), at = o.track ? ` before ${o.track}` : '', known = !!x?.a.pts && !!x.b.pts, gap = known ? Math.abs(x!.a.pts! - x!.b.pts!) : 0, n = x?.duel, all = n ? n[0] + n[1] : 0, ahead = n && n[0] > n[1] ? s : b;
  return one([
    known && gap <= 30 && `I got ${o.a} on their own${at}, and I went straight for ${o.b}.|There's ${gap ? `only ${pts(gap)}` : 'nothing'} between them in the championship. If I were either of them I'd know exactly where the other one is on track the whole race, so I wanted to hear how ${s} sees it.`,
    !!n && all >= 2 && n[0] !== n[1] && `I had five minutes with ${o.a}${at}, and I spent all of them on ${o.b}.|${ahead} has finished in front in ${num(Math.max(...n))} of their ${many(all, 'round')} this season. That sort of thing sits in the back of your head on a Saturday evening, and I think both of them know the number.`,
    `I had one subject for ${o.a}${at}, and that was ${o.b}.|Most interviews in this paddock are about tyres and setups, and I nod off halfway through. I'd much rather hear a driver talk about the person they have to beat.`,
  ], turn)!;
}
export function claimTake(kept: boolean, o: { a: string; b: string; track: string }, turn: number): string | undefined {
  const at = o.track || 'the race';
  return one(kept ? [
    `I love it when somebody says it out loud and then goes and does it.|${o.a} would have heard about it for weeks if ${at} had gone the other way. I hope ${o.b} has an answer ready for the next round, because I want to see this again.`,
    `I'll be listening the next time ${o.a} tells me something.|Everybody could read that before ${at}, and it still came off. In the other garage I'd pin it to the wall and use it.`,
  ] : [
    `I still respect ${o.a} for saying it before ${at}.|Plenty of drivers would have given me something about taking it lap by lap. ${o.b} gets to enjoy this one, and I'd like to hear both of them again before the next round.`,
    `${o.b} has every right to enjoy that one.|If I were ${o.a} I'd shake hands, say well done and ask for another go. Nobody will remember it in a month if the next result is a good one.`,
  ], turn);
}
export function sponsorTake(what: string, d: DriverFacts | undefined, o: { name: string; brand: string; old?: string; side: 'show' | 'sport' }, turn: number): string | undefined {
  const s = surname(o.name), B = o.brand, loud = o.side === 'show', next = d?.next?.[0], pos = d?.pts ? d.pos : undefined;
  if (what === 'signed') return one(loud ? [
    `I'd read the small print twice if I were ${s}.|A brand like ${B} wants a story every single race, and they'll be on the phone on Sunday morning if there isn't one. I'd still have signed it, because a lot of people are going to see that name.`,
    `${B} have picked somebody who will give them something to work with.|I can see the posters already. ${s} has a target to hit now${next ? `, starting at ${next}` : ''}, and I'd practise for that before I did a single photo shoot.`,
  ] : [
    `I think ${B} and ${s} are a good match.|A brand like that wants somebody who turns up, brings the car home and shakes a few hands afterwards. Those contracts tend to last for years, so I'd look after this one.`,
    `${s} has done well to get ${B} on board.|They don't put their name on just anybody, and they'll expect clean races for it. I'd take that over a bigger offer from somebody who drops you after one bad evening.`,
  ], turn);
  if (what === 'bigger') return one([
    `I'd have done exactly the same as ${s}.|${o.old ?? 'The old sponsor'} took a chance on them first, and I do feel a bit sorry for the people there. When a brand like ${B} rings, though, you pick up the phone.`,
  ], turn);
  if (what === 'hit') return one([
    `${B} got what they paid for there, and I'm pleased for ${s}.|${!!pos && pos <= TOP ? `They're ${th(pos)} in the championship, so I'd expect bigger brands to have a look now.` : `It's a lot harder to do it when somebody is waiting for it.`} If I were ${s} I'd ask for a bit more money before the next target is agreed.`,
  ], turn);
  if (what === 'missed') return one([
    `I think ${B} have given up on ${s} too quickly.|One result can go wrong for a hundred reasons, and they knew that when they signed. I'd expect somebody else to call before long.`,
  ], turn);
  return one([loud ? `I'm not surprised ${B} have gone.|They wanted headlines, and ${s} has been a lot more careful with the press lately. That's a perfectly good way to go racing, and there are other sponsors who like it better.` : `I'm not surprised ${B} have gone.|They like it quiet, and ${s} has been giving the press plenty to write about. I enjoy that, and I know a few louder brands who will as well.`], turn);
}
export function openTake(d: DriverFacts | undefined, name: string, turn: number): string | undefined {
  const s = surname(name), pos = d?.pts ? d.pos : undefined;
  return one([
    !!pos && pos <= TOP && `Somebody should sign ${s} this week.|They're ${th(pos)} in the championship and they've said in public that they'll listen. I can think of a few teams in this league that would be quicker straight away.`,
    `I respect ${s} for putting a hand up.|It's a bit of a risk, because your own team reads it too. I think there's a good seat out there for a driver who's that clear about what they want.`,
  ], turn);
}
export function moveTake(kind: string, d: DriverFacts | undefined, t: TeamFacts | undefined, m: { name: string; team: string; old?: string }, turn: number): string | undefined {
  const s = surname(m.name), T = m.team, pos = t?.pts ? t.pos : undefined, his = d?.pts ? d.pos : undefined;
  const arrives: Take[] = [
    !!pos && pos >= 4 && `I like this one for ${T}.|They're ${th(pos)} in the Constructors' Championship and they could do with some fresh energy. ${s} will need a round or two to settle in, so I'd wait until the end of the season before judging it.`,
    `I'm looking forward to seeing ${s} at ${T}.|A new team can really wake a driver up. I'd give it three rounds before anybody makes up their mind, because the first one is mostly about finding out who does what.`,
    `${s} and ${T} could be a very good fit, as long as they give it some time.|The first few weeks with a new driver are always messy, because everything from the setup to the radio calls is different. I'd ignore the first result and start judging from the third.`,
    `I didn't see ${s} to ${T} coming, and I quite like that.|This league gets a bit predictable when everybody stays where they are. The hard part starts on a Saturday night, and I'll be watching how quickly they get up to speed.`,
  ];
  const strong: Take = !!pos && pos <= 3 && `That's a good team getting better, and it should worry a few people.|${T} are ${th(pos)} in the Constructors' Championship already. If ${s} feels at home quickly, the teams behind them will have to come up with something as well.`;
  if (kind === 'signed') return one([strong, ...arrives], turn);
  if (kind === 'moved') return one([!!m.old && `I've got a feeling ${m.old} are going to miss ${s}.|I can't prove it, and I'll admit it if I'm wrong. ${T} are getting a driver who wants to show people something, and I always like that in a signing.`, strong, ...arrives], turn);
  if (kind === 'ahead') return one([!!his && his <= TOP && d?.team !== T && `I'd have waited a bit longer if I were ${s}.|When you're ${th(his)} in the championship, the best offers tend to come at the end of the season. ${T} are getting a very good driver early, so I hope they've told them exactly what the plan is.`, strong,
    `I think it's smart of ${T} to get ${s} signed this early.|They can start planning now, while other teams are still making lists. I'd use that head start and get the two of them testing together as soon as they're allowed.`], turn);
  if (kind === 'deal-stays') return one([!!his && his <= TOP && `This is very good news for ${T}, because I'm sure other teams would have asked about ${s}.|They're ${th(his)} in the championship. Keeping a driver like that is half the job for a team boss, and nobody ever gets any credit for it.`,
    `I like it when a team sticks with its driver.|${s} knows the people and knows how ${T} work, and I think that's worth more than most bosses realise. Now I'd sit down together and agree on where the next bit of time is coming from.`,
    !!pos && pos >= 4 && `${T} and ${s} are carrying on together, and I'd love to know what the plan is.|The team is ${th(pos)} in the Constructors' Championship. I think they can be higher than that, if they work out where the points are going missing.`,
    `I had a feeling ${s} would stay at ${T}.|It would have been fun to see a big move, I'll admit that. For the driver it's probably the right call, because you usually get quicker in a place where people already know what you need.`,
    `${T} have kept ${s}, and now I'd like to see them ask for more.|People get comfortable when they've worked together for a while. I'd put a number on the wall for every round, say how many points we want, and talk about it afterwards every single time.`], turn);
  return undefined;
}
export function chiefTake(t: TeamFacts, turn: number): string | undefined {
  const pos = t.pts ? t.pos : undefined, T = t.team, next = t.next?.[0];
  return one([!!pos && `If I had the ${T} job, I'd start by talking to both drivers.|They're ${th(pos)} in the Constructors' Championship, and the drivers will know better than anybody why. Listen for a week, change one thing, and see what it does${next ? ` at ${next}` : ''}.`,
    !!pos && pos > 1 && !!t.up && t.up[1] > 0 && `I'm curious to see what happens at ${T} now.|They're ${pts(t.up[1])} behind ${t.up[0]} in the Constructors' Championship. I think there are points in that team that aren't coming out yet, and sometimes it takes a fresh pair of eyes to spot them.`], turn);
}
