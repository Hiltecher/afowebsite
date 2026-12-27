// Loose Wheelnut: the one voice in the paddock with an opinion. A pundit, not a fan page: knows the table by heart, says what nobody else will, and
// doesn't mind being the only one who thinks so.
//
// Everything is still picked by rule. An opinion here is a number out of facts.ts, and then what Loose Wheelnut makes of it. Rules for new ones:
//   Every number has to be in the facts, and the opinion has to sound like one ("I think", "for me", or a verdict nobody takes for a result).
//   Hard on results, targets, titles and contracts. Never on somebody as a person, on why a race ended early, or on somebody who has just lost a seat.
//   Criticism goes up, not down: only drivers in the top eight get it. Further back they get somebody in their corner. Two team mates
//   may always be compared, by their results.
//   What somebody wrote himself is never judged, only the ready-made answers are (`tone`). "They" for everybody. No long dashes.
// What stands before the | is the opinion, and what stands after it is why.
import type { DriverFacts, PairFacts, TeamFacts } from './facts';
import { many, num, pts, surname, th, up } from './words';

type Take = string | false | undefined | 0 | null;
/** "van 't Land" at the start of a sentence is "Van 't Land". */
const caps = (t: string) => t.replace(/(^|\||[.?!] )(\p{Ll})/gu, (_m, a: string, b: string) => a + b.toUpperCase());
const one = (l: Take[], turn: number): string | undefined => { const all = l.filter((x): x is string => !!x); return all.length ? caps(all[turn % all.length]) : undefined; };
/** Nobody in here should be told off for being thirteenth. */
const TOP = 8;

export function driverTake(kind: string, d: DriverFacts | undefined, o: { name: string; about?: string; track: string; tone?: number }, turn: number): string | undefined {
  if (!d) return undefined;
  const s = surname(o.name), A = o.about && surname(o.about), t = o.track, pos = d.pts ? d.pos : undefined, top = !!pos && pos <= TOP, lead = d.lead, gap = lead?.[1] ?? 0, boss = lead?.[0] && surname(lead[0]), left = d.left ?? 0, togo = many(left, 'round'), next = d.next?.[0], place = typeof d.place === 'number' ? d.place : undefined, mate = d.mate && surname(d.mate[0]), theirs = d.mate && typeof d.mate[1] === 'number' ? d.mate[1] : undefined, wins = d.wins ?? 0, pods = d.pods ?? 0, starts = d.starts ?? 0, duel = d.duel;
  const title: Take[] = [
    pos === 1 && gap >= 20 && left > 0 && `It's done. Engrave the trophy.|${s} is ${pts(gap)} clear with ${togo} left, and I haven't seen one driver who looks like stopping it.`,
    pos === 1 && gap > 0 && gap < 20 && `${s} leads the championship and I'm still not sold.|${up(pts(gap))} is one bad evening. Come back to me when it's thirty.`,
    pos === 1 && gap > 0 && starts > 2 && `Everyone's being polite about this title race, so I won't be.|${s} leads, and the rest have had ${many(starts, 'round')} to do something about it. They haven't.`,
  ];
  const chase = pos && pos > 1 && pos <= TOP && lead && gap > 0 && left > 0, close = chase && gap < 25 && pos <= 4;
  const sleeper: Take = !!pos && pos > TOP && `${s} is a better driver than ${th(pos)} in the championship. Fight me.|There are names above them who should be looking over their shoulder, and they know exactly who they are.`;
  const contract: Take[] = [
    top && !d.future && d.until === d.season && `${s} is ${th(pos!)} in the championship and nobody has announced them for next season. What are the team bosses in this league doing?|Pick up the phone. If that driver is still free in a month, somebody should be embarrassed, and it isn't ${s}.`,
    top && d.future && d.future !== d.team && `I think ${d.future} is the wrong move, and I'd tell ${s} that to their visor.|You're ${th(pos!)} in the championship. You make people queue. You don't sign before the season's even finished.`,
    top && d.future && d.future === d.team && `Staying is the safe choice, and safe doesn't win titles.|${s} is ${th(pos!)} in the championship. I'd have made ${d.team} sweat a lot more than that.`,
  ];
  const voice: Take[] = o.tone === undefined ? [] : o.tone >= 2 ? [
    `Finally, somebody with a bit of bite.|${s} has said it in public, so now there's nowhere to hide.${next ? ` Win at ${next} and you're a genius. Don't, and I'm bringing this quote back.` : ''}`,
    `Is that arrogant? Probably. Good.|I'm sick of drivers apologising for wanting to win. More of this from ${s}, please.`,
  ] : o.tone <= -2 && top ? [
    `That's a press release, not an answer.|You're a racing driver, ${s}. Somebody in that paddock must annoy you. Say who.`,
    `Too nice. Far too nice.|Nobody ever won a championship by being the most reasonable person in the room. I want to hear what ${s} says when the microphone is off.`,
  ] : [];
  const by: Record<string, Take[]> = {
    win: [
      wins >= 3 && `I'm saying it. ${s} is the best driver in this league.|${up(num(wins))} wins from ${many(starts, 'round')}. If you've got a better name, bring numbers with it, because I've checked.`,
      top && chase && `${s} can win at ${t} and still be ${pts(gap)} behind ${boss}. Explain that to me.|The pace was never the problem. It's everything between the good nights. Sort that out and this is a different championship.`,
      wins === 1 && !!next && `One win. Calm down.|I've seen plenty of drivers win once. I want it again at ${next}, and then I'll call ${s} the real thing.`,
      !!theirs && theirs >= 5 && theirs <= 12 && `Same car. One of them won and the other came ${th(theirs)}.|Stop asking what the setup was. It's the driver, and ${s} has just proved it.`,
      !!pos && pos > TOP && `${s} is ${th(pos)} in the championship and has just won a race. So much for the table.|I'd take one night like that over six tidy top tens, and anyone who says they wouldn't is lying.`, ...title,
    ],
    podium: [
      place === 2 && `Second at ${t}. If I'm ${s}, I'm furious.|Everyone will say well done, and that's the problem. Nobody remembers who came second. Go home and be annoyed about it.`,
      !wins && pods >= 2 && `${up(num(pods))} podiums, no wins.|At some point ${s} has to stop collecting silverware and take a race off somebody. The pace is there. I want to see the nasty side.`,
      !wins && left > 1 && `If ${s} doesn't win a race before this season is out, I'll shave my head.|I'm a wheelnut, it won't take long. But I mean it. That win is coming.`,
      pods === 1 && starts >= 3 && `Where has that been?|First podium in ${many(starts, 'round')} for ${s}, and don't tell me they don't belong up there. Now do it again, or it was just a nice evening.`,
      close && `People talk about this title like it already belongs to ${boss}. It doesn't.|${s} is ${pts(gap)} away with ${togo} left. One bad evening at the top and everybody will pretend they saw it coming. I'm telling you now.`,
    ],
    points: [
      chase && gap >= 15 && !!place && place > 3 && `Points don't win championships. Wins do.|${s} is ${pts(gap)} behind ${boss} and came ${th(place)} at ${t}. That's not a title challenge, that's tidy bookkeeping.`,
      !!duel && !!mate && duel[0] - duel[1] >= 2 && duel[0] + duel[1] >= 4 && `${up(num(duel[0]))} to ${num(duel[1])} against ${mate}. That's not a battle.|That's a number one and a number two, and ${d.team} might as well say it out loud.`,
      !!place && place > 3 && place <= 10 && !!pos && pos > 4 && `${up(th(place))} at ${t} and nobody will talk about it, which tells you everything that's wrong with this league.|I'd rather watch ${s} scrap for ${th(place)} than watch somebody cruise to a win.`, sleeper,
    ],
    after: [
      chase && !!next && `Talk is cheap, and ${s} is ${pts(gap)} behind ${boss}.|There ${left === 1 ? 'is' : 'are'} ${togo} left. I don't want another interview. I want to see it at ${next}.`, ...title, ...contract, sleeper, ...voice,
    ],
    next: [!!next && `${next} will tell us who's serious.|Everyone's quick in an interview. I'll be watching ${s}, and I won't be watching to be polite.`, ...voice, ...title, sleeper],
    call: [
      !!A && `${s} beat ${A} and there's nothing to debate.|I don't want to hear about strategy and I don't want to hear about luck. One was ahead and one wasn't.`,
      !!A && `Somebody had to win it, and ${s} did.|But a call-out is one night. Beat ${A} over a whole season and then I'll get excited.`, ...voice,
    ],
    beaten: [top && `There's only one right answer to losing a call-out, and it's a rematch.|Not next season. Now. ${s} is ${th(pos!)} in the championship, so act like it.`],
    belt: [`If you've got the belt, you don't get quiet weeks.|${s} should be taking on anybody who asks. A belt that sits in a cupboard is a coaster.`, `I'd line up three challengers for ${s} tomorrow.|A champion who picks the moment isn't much of a champion.`],
    about: [
      !!A && top && (o.tone ?? 0) < 0 && `${s} is being far too polite about ${A}.|You're after the same piece of tarmac. Save the manners for dinner.`,
      !!A && (o.tone ?? 0) > 0 && `${s} and ${A}. There it is. That's a rivalry.|Don't calm it down and don't make them shake hands.${next ? ` Put them next to each other on the grid at ${next} and leave them to it.` : ''}`,
      chase && !!next && `Talk is cheap, and ${s} is ${pts(gap)} behind ${boss}.|I don't want another interview. I want to see it at ${next}.`, sleeper,
    ],
    leader: [...title, ...voice],
    champion: [`Best driver in the league. End of discussion.|I'll argue with anyone about anything, but not about this. ${s} earned it, and the rest of you had a whole season to stop it.`],
    // Only for somebody at the front, only for a race he finished, and never as a joke.
    quiet: [!!pos && pos <= 5 && !!place && place >= 8 && `${up(th(place))} at ${t}. For a driver who's ${th(pos)} in the championship, that's not good enough.|I'd say it to their face, and I think ${s} would agree with me. Good drivers have bad nights. Champions don't have two in a row.`,
      !!pos && pos <= 5 && !!place && place >= 8 && `No excuses from me, and I hope there are none from ${s}.|${up(th(place))} at ${t} isn't where the ${th(pos)}-best driver in the league should be finishing. Go away, be angry, and come back and win one.`],
    linked: contract, future: contract, stays: contract, joined: [...contract, ...voice], heard: voice,
  };
  by.up = by.points; by.word = by.after;
  return one(by[kind] ?? [], turn);
}

export function bossTake(kind: string, t: TeamFacts, o: { team: string; tone?: number; aim?: number }, turn: number): string | undefined {
  const T = o.team, pos = t.pts ? t.pos : undefined, next = t.next?.[0], left = t.left ?? 0, tone = o.tone ?? 0;
  const table: Take[] = [
    pos === 1 && `${T} are top, and they deserve to be.|Every other boss in this paddock should be asked one question this week: what exactly have you been doing since round one?`,
    !!pos && pos > 1 && pos <= 4 && !!t.lead && t.lead[1] > 0 && t.lead[1] <= 40 && left > 0 && `${T} are ${pts(t.lead[1])} off ${t.lead[0]}, and that's nothing.|If they're not talking about winning the whole thing, somebody needs to walk in there and flip a table.`,
    !!pos && pos >= 4 && tone > 0 && `Big talk. ${up(th(pos))} in the championship.|I love the confidence from ${T}, I really do. I'd love the points more.`,
    !!pos && pos >= 4 && !!next && `Nobody at ${T} wants to hear this, but ${th(pos)} isn't bad luck. It's where they are.|You don't fix that with a speech. You fix it at ${next}.`,
    tone < 0 && `Very calm. Very reasonable.|I'd rather hear a door slam at ${T}. Nothing ever changed in a team where everybody was comfortable.`,
  ];
  const by: Record<string, Take[]> = {
    target: !pos || !o.aim ? [] : [
      o.aim >= pos && `That's not a target, that's a comfort blanket.|${T} are already ${th(pos)}, and the plan is ${th(o.aim)}. Aim higher or don't bother telling us.`,
      o.aim === pos - 1 && `One place. That's the target?|${T} are ${th(pos)} and want to be ${th(o.aim)}. That's not ambition, that's a rounding error.`,
      o.aim < pos - 1 && left > 0 && `${T} want ${th(o.aim)}. They're ${th(pos)}.|With ${many(left, 'round')} left, I admire it and I can't see it. Prove me wrong and I'll apologise in public.`,
    ],
    looking: [!!t.signed && !t.signed.length && `${T} haven't announced a single driver for next season.|I know, I know, plenty of time. That's what every team says, right up to the day the good ones are gone.`, ...table.slice(0, 2)],
    'boss-about': [
      tone >= 2 && `That's how you run a team.|Plenty of people won't like it. But a seat isn't a birthday present, and ${T} have said in public what everyone else only says in private.`,
      !!pos && pos >= 4 && tone < 0 && `Patience is lovely. Patience is also ${th(pos)} in the championship.|If ${T} want to go forward, at some point somebody has to be uncomfortable.`,
    ],
    'boss-new': [chiefTake(t, turn)],
    'boss-signed': [`${T} have got their driver. Now the excuses are gone.|If it works, the driver gets the credit. If it doesn't, I know whose door I'm knocking on, and it isn't the driver's.`, `I don't clap for signatures.|${T} have got a name on a piece of paper. Show me the results and I'll get on my feet.`],
    'team-good': table.slice(0, 2), boss: table,
  };
  return one(by[kind] ?? [], turn);
}

export function callTake(kind: string, x: PairFacts | undefined, o: { a: string; b: string; track: string; league: string; held: boolean }, turn: number): string | undefined {
  const a = surname(o.a), b = surname(o.b), at = o.track ? ` at ${o.track}` : '', known = x?.a.pts !== undefined && x.b.pts !== undefined && x.a.pos && x.b.pos, flip = !!known && x!.b.pos! < x!.a.pos!, hi = flip ? b : a, lo = flip ? a : b, gap = known ? Math.abs(x!.a.pts! - x!.b.pts!) : 0;
  const n = x?.duel, all = n ? n[0] + n[1] : 0, most = n ? Math.max(...n) : 0, ahead = n && n[0] > n[1] ? a : b, behind = ahead === a ? b : a, belt = o.held ? ` And the ${o.league} belt is on the line, so nobody gets to say it didn't matter.` : '';
  if (kind === 'call-on') { const t = one([
    `Everyone's going to say ${hi}. I'm saying ${lo}.|Write it down. And when it happens${at}, I want the apologies in full sentences.`,
    `${a} called and ${b} answered. Now I want a winner, not a handshake.|If they come back${o.track ? ` from ${o.track}` : ''} telling me how much they respect each other, I'm switching it off.`,
    `This is what the league needs. Two drivers who said yes.|Half this grid would have found a reason to be busy, and I've got a list.`,
    gap >= 20 && `On paper that's a mismatch, and I'm backing ${lo}.|${pts(gap)} between them. ${hi} has everything to lose here, and drivers with everything to lose do strange things.`,
    all >= 3 && most / all >= .7 && `${ahead} has finished ahead in ${num(most)} of ${many(all, 'round')}. So what is ${behind} doing?|Either there's something up their sleeve or this is a very public mistake. I can't wait to find out which.`,
  ], turn); return t && t + belt; }
  if (kind === 'call-won') return one([`${a} beat ${b}, and I don't want to hear a single excuse.|No strategy, no luck, no "I was managing it". One was ahead and one wasn't.`, `${a} takes that one. Fair enough.|But a call-out is one night. Beat ${b} over a whole season and then I'll get excited.`], turn);
  if (kind === 'belt-took') return one([`New name on the belt.|Winning it was the easy part, ${a}. Now everybody wants a go, and I hope they all get one.`], turn);
  if (kind === 'belt-kept') return one([`Still ${a}'s belt, and I look down this grid and don't see who takes it.|Somebody prove me wrong. Please. Because right now nobody looks like they want it enough.`], turn);
  return undefined;
}

export function rumourTake(state: string, d: DriverFacts | undefined, t: TeamFacts | undefined, o: { name: string; team: string; next: boolean }, turn: number): string | undefined {
  const s = surname(o.name), T = o.team, pos = d?.pts ? d.pos : undefined;
  if (state === 'talks') return one([`Talks. It's always talks.|Put the pen in ${s}'s hand and stop admiring the contract. Somebody else will ring while ${T} are still choosing a font.`], turn);
  if (state === 'done') return moveTake(o.next ? 'ahead' : 'signed', d, t, { name: o.name, team: T }, turn);
  if (state !== 'open') return undefined;
  return one([
    !!pos && pos <= TOP && `${s} to ${T}? I'd have it done by tonight.|That's ${th(pos)} in the championship. If ${T} have to think about it, they don't deserve them.`,
    `If ${T} want ${s}, say so. If they don't, say that.|Silence helps nobody. There's a driver's future sitting in it.`,
  ], turn);
}
export function openTake(d: DriverFacts | undefined, name: string, turn: number): string | undefined {
  const s = surname(name), pos = d?.pts ? d.pos : undefined;
  return one([
    !!pos && pos <= TOP && `${s} is available, and ${th(pos)} in the championship. If you run a team and you haven't called, what are you doing?|All season long bosses tell me they want to win. Well, there you go.`,
    `Good. More drivers should do this.|${s} has said out loud what a lot of people on this grid only say in private messages. If you want a better seat, put your hand up.`,
  ], turn);
}
export function moveTake(kind: string, d: DriverFacts | undefined, t: TeamFacts | undefined, m: { name: string; team: string; old?: string }, turn: number): string | undefined {
  const s = surname(m.name), T = m.team, pos = t?.pts ? t.pos : undefined, his = d?.pts ? d.pos : undefined;
  const arrives: Take[] = [
    !!pos && pos >= 4 && `${T} are ${th(pos)} in the Constructors' Championship, and that's what ${s} has signed up for.|If it gets better, the driver takes the credit. If it doesn't, stop blaming drivers and look at who's running it.`,
    `${s} at ${T}. I like it more than I should.|It's a gamble, and this grid is full of teams that are too scared to gamble. Be wrong, be loud, but do something.`,
    !!pos && pos <= 3 && `${T} get stronger and everybody else stands there and watches.|If I ran one of the teams below them, I'd be calling a very uncomfortable meeting tonight.`,
  ];
  if (kind === 'signed') return one(arrives, turn);
  if (kind === 'moved') return one([!!m.old && `One of these two teams has just made a mistake, and I think it's ${m.old}.|Ask me again at the end of the season. If I'm wrong, I'll pretend this conversation never happened.`, ...arrives], turn);
  if (kind === 'ahead') return one([!!his && his <= TOP && d?.team !== T && `I think ${T} is the wrong move, and I'd tell ${s} that to their visor.|You're ${th(his)} in the championship. You make people queue. You don't sign before the season's even finished.`, ...arrives.slice(2)], turn);
  if (kind === 'deal-stays') return one([!!his && his <= TOP && `Best bit of business anybody's done in weeks.|${s} is ${th(his)} in the championship and ${T} didn't let anyone else get near them. Every other boss should be annoyed about that.`,
    `One name off the list.|If you were planning on calling ${s}, you were too slow. And being too slow is how you end up at the back.`,
    !!pos && pos >= 4 && `Same driver, same team, so where exactly is the improvement coming from?|${T} are ${th(pos)} in the Constructors' Championship. Loyalty is lovely. Now show me what changes.`,
    `${T} have kept ${s}. Sensible. Boring, but sensible.|Every season I beg somebody to do something stupid in this market, and every season they let me down.`], turn);
  return undefined;
}
export function chiefTake(t: TeamFacts, turn: number): string | undefined {
  const pos = t.pts ? t.pos : undefined;
  return one([!!pos && `No honeymoon from me.|${t.team} are ${th(pos)} in the Constructors' Championship, and that's the number this boss gets judged on${t.next ? `, starting at ${t.next[0]}` : ''}.`, !!pos && `New ideas, new energy. I've heard it all before.|${t.team} are ${th(pos)}. Move that number and I'll write the nicest things you've ever read.`], turn);
}
