// Every question the press can ask, by what has to be true before it is a fair one. The biggest story comes first.
//
// Each question: what is asked, then four answers from a true sportsman to a full showman. They are what a driver with some media training would say
// into a microphone. A showman is sure of himself and lets people know it; he doesn't tell jokes.
// No question claims more than the results show: they don't say why somebody retired or whose fault it was, so neither do we.
//
// {track} {next} {team} {name} are filled in; {place} and {before} are finishing positions ("fifth"), {Place} and {Before} the same with a capital.
import type { Story } from './press';

export type Line = [ask: string, sportsman: string, leans: string, leansShow: string, showman: string];
export type Topic = 'call' | 'result' | 'mate' | 'rival' | 'title' | 'form' | 'career' | 'future' | 'next' | 'season';
export type Situation = {
  id: string; topic: Topic; /** In plain words, for whoever reads the list. */ label: string;
  /** Big news is asked about before anything else. */ big?: true;
  when: (s: Story) => boolean;
  /** Who {name} is. He may answer back. */ who?: (s: Story) => { key: string; name: string } | undefined;
  /** {team}, if the question names one. */ team?: (s: Story) => string | undefined;
  lines: Line[];
};

const p = (s: Story) => (s.place === 'DNF' ? 99 : s.place), out = (s: Story) => s.place === 'DNF';
const was = (s: Story) => (typeof s.before === 'number' ? s.before : null);
const climbed = (s: Story) => !out(s) && was(s) !== null && was(s)! - p(s) >= 6, dropped = (s: Story) => !out(s) && was(s) !== null && p(s) - was(s)! >= 7;
const best = (s: Story) => !!s.best && !out(s) && p(s) > 3, plain = (s: Story) => !out(s) && p(s) > 3 && !climbed(s) && !dropped(s) && !best(s) && !s.firstPoints;
const call = (s: Story) => (s.call && s.call.won !== null ? s.call : undefined);
const inIt = (s: Story) => call(s), mate = (s: Story) => s.mate, above = (s: Story) => s.above, below = (s: Story) => s.below;

export const SITUATIONS: Situation[] = [
  // ---------- Call-outs and the belt ----------
  { id: 'belt-took', topic: 'call', label: 'Won the belt', big: true, when: (s) => call(s)?.belt === 'took', who: inIt, lines: [
    ['You beat {name} and took the belt. How does that feel?', "Credit to {name}, who drove really well. I'm just happy it came our way.", "It's a nice one to have. The hard part is keeping it.", "I felt I had the pace all weekend, so I'm not surprised.", "I said I'd win it, and I did. Now everyone knows who they have to beat."],
    ['The belt is yours after {track}. What did it take to beat {name}?', 'Everything I had. {name} made me earn it.', 'A clean race and some patience. It came together at the right time.', 'I stuck to my plan. When I do that, the results follow.', 'The better driver on the day won. It really is that simple.'],
    ['You leave {track} with the belt. Who do you expect to come for it first?', 'Anyone who wants a fair fight is welcome.', "I'd imagine {name} will want another go, and that's fine by me.", "I don't mind who it is. I'll be ready.", "They can form a queue. I'm not planning on giving it back."],
  ] },
  { id: 'belt-kept', topic: 'call', label: 'Kept the belt', big: true, when: (s) => call(s)?.belt === 'kept', who: inIt, lines: [
    ['{name} came for your belt and you kept it. How close was it?', '{name} pushed me hard and made me work for it. A lot of respect.', "Happy to keep it. It doesn't get any easier.", 'I was confident going in, and I think that showed.', "A lot of people want it. I haven't seen anyone who can take it yet."],
    ['Another call-out, and the belt stays with you. Does it add pressure?', 'A little, but it also makes the races more fun.', 'You get used to it. I try to drive the same race either way.', 'I enjoy it. I drive better when something is at stake.', 'The pressure is on whoever has to beat me.'],
    ['What would you say to {name} after that one?', 'Well driven. I hope we do it again.', "Good fight. I know they'll be back stronger.", 'It was a good effort, but I had it under control.', "Come back when you're quicker. I'll still have the belt."],
  ] },
  { id: 'belt-lost', topic: 'call', label: 'Lost the belt', big: true, when: (s) => call(s)?.belt === 'lost', who: inIt, lines: [
    ['The belt has gone to {name}. How do you feel about that?', '{name} was the better driver today and deserves it. Congratulations.', "It hurts, but we'll look at what went wrong and come back.", "I'd like a rematch soon. I know I'm quicker than that.", "It's only on loan. {name} knows I'll be back for it."],
    ['You came to {track} with the belt and leave without it. What went wrong?', 'Nothing much. {name} simply did a better job.', "We weren't at our best, and at this level that's enough.", "It got away from me today. It won't happen often.", 'One bad day. Ask me again when I have it back.'],
    ['Will you ask {name} for a rematch?', "If they'd like one. They've earned the right to choose.", 'At some point, yes. First I need to be quicker.', "Definitely. I don't like how that one ended.", "They'd better say yes. Everyone will be watching."],
  ] },
  { id: 'call-won', topic: 'call', label: 'Won a call-out', big: true, when: (s) => !!call(s) && !call(s)!.belt && call(s)!.won === true, who: inIt, lines: [
    ['You finished ahead of {name} in your call-out. What did you make of it?', 'It was a good fight. {name} is very tough to beat.', "I'm pleased with that one. We did our homework.", "I was sure of my pace before the race, and that's how it went.", 'I told everyone what would happen. {name} might think twice next time.'],
    ['The call-out with {name} went your way. Did it change how you raced?', 'Not really. I wanted it to be fair, and it was.', 'I knew where {name} was the whole time, let me put it like that.', 'It gave me something extra. I like having a target.', 'It made me quicker. People should call me out more often.'],
    ['You came out on top against {name} at {track}. Would you do it again?', "Any time. It's great to race someone you respect.", 'Yes, but I think it would be closer next time.', "Yes, and I'd expect the same result.", 'Of course. I just wonder if {name} would.'],
    ['What was the difference between you and {name} this time?', 'Very little. On another day it goes the other way.', "We made fewer mistakes, I think. That's often what decides it.", 'I was stronger when it mattered.', 'Pace. I had more of it.'],
  ] },
  { id: 'call-lost', topic: 'call', label: 'Lost a call-out', big: true, when: (s) => !!call(s) && !call(s)!.belt && call(s)!.won === false, who: inIt, lines: [
    ['{name} finished ahead of you in your call-out. What did you make of it?', '{name} did a better job today. Fair play.', "We weren't quick enough. We'll go away and work on it.", "I don't think that showed our real pace. I'd like to go again.", "They can enjoy it, because I won't let it happen twice."],
    ['The call-out went to {name}. Do you regret taking it on?', 'Not at all. I learned a lot from racing them.', "No. You can't win them all, but you should still show up.", "No, I'd do it again tomorrow. I back myself every time.", 'The only thing I regret is the result, and I can fix that.'],
    ['What did {name} have at {track} that you were missing?', 'A bit of everything, to be honest. They deserved it.', "Consistency, probably. That's on us to improve.", 'Not much. It was closer than the result says.', 'A good day. They needed one to beat me.'],
    ['Is this the end of it with {name}, or is there more to come?', "We shook hands, and I'm happy to leave it there.", "I'm sure we'll meet again on track.", "There's more to come. I don't like leaving things like this.", 'It has only just started.'],
  ] },
  { id: 'belt-idle', topic: 'call', label: 'Holds the belt, but nobody raced for it', when: (s) => !!s.belt && !s.call, lines: [
    ['You hold the belt, but nobody raced you for it at {track}. Is that a relief?', 'I would have liked a race for it. Hopefully next time.', "I can't complain, but a belt should be fought for.", "I'd rather defend it. That's what it's there for.", 'I think people are choosing their moment. I can understand why.'],
    ['Who would you like to see come for your belt?', "Anyone who fancies it. I'd enjoy the race.", 'Someone close to me in the championship would make sense.', "Whoever thinks they're quicker than me.", 'The best driver out there. I want it to mean something when I win.'],
    ['How long do you plan on holding on to that belt?', 'As long as I deserve it, and not a day longer.', 'One race at a time. Nobody keeps it forever.', 'For a good while. I feel comfortable with it.', 'Until the end of the season, and then we can talk about the next one.'],
  ] },

  // ---------- The result ----------
  { id: 'first-win', topic: 'result', label: 'First win of the season', big: true, when: (s) => p(s) === 1 && s.wins === 1, lines: [
    ['Your first win of the season, at {track}. What does it mean to you?', 'This is for the whole team. They never stopped believing in me.', "It's been a long time coming. I'm really proud of today.", 'I knew we could do this. Today we showed it.', 'I came here to win races, and now people can see why.'],
    ["You're a race winner this season. When did you believe it was going to happen?", "Not until the flag. I've seen too many races change on the last lap.", 'Quite late. I was trying hard not to think about it.', 'From early on. The car felt right and so did I.', 'Before the start. I arrived here to win.'],
    ['A win at {track}. Who do you want to thank?', 'Everyone in the team, and the other drivers for a fair race.', 'The people who stuck with me when it was harder.', "My team. They gave me the tools, and I knew I'd do the rest.", 'Myself, for once. I never doubted I had this in me.'],
    ['Does a win at {track} change what you expect from this season?', 'No, we stay humble. It was one very good day.', 'It gives us confidence, but the next one starts from zero.', 'It does. Now we know what we can do.', 'It should change what everyone else expects.'],
  ] },
  { id: 'win-again', topic: 'result', label: 'Won two rounds in a row', big: true, when: (s) => p(s) === 1 && (s.winRun ?? 0) >= 2, lines: [
    ['You have won back to back. What is working so well?', "The team. I'm getting a car I can trust, and that's everything.", "Lots of small things. We don't want to change much right now.", "I'm in a really good place, and it shows in the results.", "Me. I'm driving better than I ever have."],
    ['Two rounds in a row now. Can you make it three?', "I'd love to, but everyone behind me wants to stop that.", "We'll try. The margins are smaller than people think.", 'Why not? We have the pace and the momentum.', "I'd put my name down for it now."],
    ["People are starting to say you're the one to beat. Do you agree?", "That's kind, but there are many quick drivers here.", 'Right now, maybe. It can change in a week.', "If you look at the last few races, it's hard to argue.", 'I have thought so for a while. Good to see people catching up.'],
  ] },
  { id: 'win', topic: 'result', label: 'Won again', big: true, when: (s) => p(s) === 1 && s.wins > 1 && (s.winRun ?? 0) < 2, lines: [
    ['Another win, this time at {track}. Can anyone stop you at the moment?', "It's much closer than it looks. Everyone behind me is pushing hard.", 'We had a good day, but we take it one race at a time.', "When we get everything right, we're very hard to beat.", "Right now, I don't think so. Anyone who wants to win has to get past me."],
    ["You're back on the top step. Did you miss it?", 'I did. It makes you appreciate how hard it is.', "Of course. That's why we put in all the hours.", 'I did, but I never felt far away from it.', "It's where I belong. I was only away for a short while."],
    ['Where was the race at {track} won?', 'In the preparation. The team had us ready.', "By staying out of trouble. That sounds easy, but it's not.", 'In the first half. After that I could manage it.', 'On pace. Nobody had an answer for it.'],
    ['How does this win compare to your last one?', "Every one of them is special. I don't rank them.", 'It was harder. The others keep getting better.', 'This one felt more complete. I was in control.', 'Same result, same driver. I could get used to it.'],
    ['You made that look easy. Was it?', 'Not at all. I was pushed the whole way.', 'It never is. It only looks that way from outside.', 'It was a good, controlled race. That comes from hard work.', "When I'm on form, it can be."],
  ] },
  { id: 'first-podium', topic: 'result', label: 'First podium of the season', big: true, when: (s) => (p(s) === 2 || p(s) === 3) && s.podiums === 1, lines: [
    ['Your first podium of the season, at {track}. How does it feel?', "It's a great feeling, and it's down to everyone in the team.", "Very happy, but there's still more to find.", 'We belong up here. I hope people start to see that.', "It's where I should be every week. This is only the start."],
    ['{Place} at {track}. Did you see that coming?', "Honestly, no. The race came to us and I'm very grateful.", 'We hoped for it. Hoping and doing are two different things.', "I thought it was possible. We've had the pace for a while.", "Yes. I'm more surprised that it took this long."],
    ['You have your podium. Is a win next?', "I'll enjoy this one first. The two or three best drivers here are very strong.", "That's the dream. We need a few more steps.", "That's the target now. I don't see why not.", "Yes. I didn't come this far for a small trophy."],
  ] },
  { id: 'podium-run', topic: 'result', label: 'On the podium several rounds running', big: true, when: (s) => (p(s) === 2 || p(s) === 3) && (s.podiumRun ?? 0) >= 2, lines: [
    ['You keep finding the podium. What is the secret?', 'A strong team and a lot of respect out on track.', 'Consistency. We bring the car home and take what is there.', "I'm getting the most out of the car every time.", "No secret. I'm simply one of the best out there."],
    ['Podiums are becoming a habit. Is it frustrating not to win?', 'Not at all. I know how many people would love to be here.', 'A little, but these points count just as much in the end.', "Yes, a bit. I know there's a win in me.", "Very. I'm not collecting second and third places."],
    ['On the podium again. What is missing for the top step?', 'The winner did a better job. I need to learn from that.', 'A couple of tenths and a bit of luck.', "Not much. If it falls our way once, we'll win.", 'Nothing is missing. My turn is coming.'],
  ] },
  { id: 'podium', topic: 'result', label: 'On the podium', big: true, when: (s) => (p(s) === 2 || p(s) === 3) && s.podiums > 1 && (s.podiumRun ?? 0) < 2, lines: [
    ['{Place} at {track}. Are you happy with that?', 'Really happy. The ones ahead were just better today.', "Good points for the championship, so I'll take it.", "I'm a bit disappointed, to be honest. I think we had the pace to win.", "I'm not here for podiums. I'm here to win."],
    ['Back on the podium at {track}. How important was that?', 'Very. The team needed it as much as I did.', 'It settles things down. Now we build on it.', "Important, but I always knew we'd be back.", "More important for the others. They know I'm back."],
    ['Talk us through that podium. What was the key moment?', 'A clean start, and drivers around me who left room.', 'Keeping calm when it got busy around me.', 'When I saw the podium was on, I went for it.', 'There was no key moment. I was quick from start to finish.'],
    ['Did you have more in hand at {track}?', "No, that was everything. I'm very pleased with it.", "Maybe a little, but it wasn't worth the risk.", 'I think so. I had to be sensible at the end.', "Yes. Next time I'll use it."],
  ] },
  { id: 'fourth', topic: 'result', label: 'Just missed the podium', big: true, when: (s) => p(s) === 4, lines: [
    ['Fourth at {track}, one place off the podium. Does it sting?', 'A bit, but the three ahead earned it.', "Yes and no. It's still a strong result.", 'It does. The podium was right there.', 'It does, because I was quicker than fourth.'],
    ['The podium was one place away. What would you do differently?', "Not much. I'm happy with how we raced.", "There were a few small moments. We'll go through them.", "I'd push harder earlier. I left it too late.", 'Nothing. Next time that place is mine.'],
    ['Is fourth a good result or a missed chance?', "A good result. I'll never complain about fourth in this field.", 'Good points, with a small feeling of what if.', 'A missed chance. We should have been on the podium.', "A missed chance. I don't race for fourth."],
  ] },
  { id: 'dnf-again', topic: 'result', label: 'Out of the race twice in a row', big: true, when: (s) => out(s) && s.before === 'DNF', lines: [
    ['Two rounds in a row without a finish. How do you stay positive?', "My team makes it easy. We're in this together.", "You focus on the next one. There's nothing else to do.", "I know the results will come. The pace hasn't gone anywhere.", 'I remember how good I am. Bad luck runs out.'],
    ['Another race that ended early. What do you need right now?', 'A clean, quiet race. I owe that to everyone.', 'A finish. We start from there and build up again.', 'One normal weekend. The rest will take care of itself.', 'One race without trouble, and people will remember who I am.'],
    ['How much are these early exits costing you?', "It hurts the team most, and that's what bothers me.", 'Points, mainly. We still have time to put it right.', 'A lot. We would be much higher up without them.', "Enough to give the others a chance. That won't last."],
  ] },
  { id: 'dnf', topic: 'result', label: "Didn't finish", big: true, when: (s) => out(s) && s.before !== 'DNF', lines: [
    ['Your race at {track} ended early. How are you feeling?', "I'm sorry for the team. They deserved a better result.", "That's racing. We reset and we go again.", "It's frustrating, because I think we had a lot more to show.", 'I think a few people were relieved to see me out of it.'],
    ['No finish at {track}. How long does that stay with you?', "Not long. Others have worse days, and it's still a privilege to race.", 'An evening, maybe. Then you look at the next one.', "Until the next race. I'll use it.", "It doesn't. I know what I can do, with or without a result."],
    ['You had to watch the end of the race at {track}. What was that like?', 'Difficult, but I enjoyed seeing some good racing.', 'Not nice. You think about where you could have been.', 'Hard. I kept thinking that should be me out there.', "Frustrating. I saw nothing I couldn't have beaten."],
    ['What can you take away from a day like {track}?', 'That I need to give the team more in return.', "There's always something. Even short races teach you a bit.", 'That we were competitive while it lasted.', 'That it takes a bad day to stop me.'],
    ['How do you bounce back from a race like that?', 'With hard work, and by saying sorry where I need to.', 'You look at what happened, learn, and move on.', "By going quicker next time. That's the best answer.", 'By winning. Nobody remembers this one after that.'],
  ] },
  { id: 'first-points', topic: 'result', label: 'First points of the season', big: true, when: (s) => !!s.firstPoints && p(s) > 3, lines: [
    ['Your first points of the season, at {track}. How big is that?', 'Huge for the whole team. They have been so patient with me.', "It's a relief. Now we can build on it.", 'Big, but I always knew they would come.', "It's a start. I didn't come here for one good Saturday."],
    ["You're on the board. Does a weight come off your shoulders?", "A little. Mostly I'm happy for the people around me.", 'Yes. You try not to think about it, but you do.', 'Not really. I never doubted it would happen.', "The weight is on the others now. I'm coming."],
    ['{Place}, and your first points. What was different at {track}?', 'The help I got. A lot of people gave me good advice.', 'We kept it simple and it paid off.', 'Not much. This time the result matched the pace.', 'This time everyone got to see it.'],
  ] },
  { id: 'climb', topic: 'result', label: 'Much better than last time', big: true, when: (s) => climbed(s) && p(s) > 4 && !s.firstPoints, lines: [
    ['From {before} last time to {place} at {track}. What changed?', 'The team did a brilliant job. I just had to drive it.', 'We put in a lot of work after the last one, and it paid off.', 'Not much. This is where we should have been all along.', 'People were quick to write me off. I hope they were watching today.'],
    ['That was a big step up from last time. Did you need it?', "We all did. It's a nice reward for the team.", "Yes. The last one wasn't good enough.", "I wanted it. I knew the last result wasn't us.", 'I needed people to stop asking about the last one.'],
    ['Is {place} at {track} closer to your real level?', 'I hope so, but I still have a lot to learn.', "I think it's a fair picture of where we are.", "Yes, and there's more to come.", 'My real level is higher than that. Wait and see.'],
  ] },
  { id: 'drop', topic: 'result', label: 'Much worse than last time', big: true, when: dropped, lines: [
    ['{Before} last time, {place} at {track}. What do you take from today?', "That one's on me. I owe the team a better race.", "A difficult day. We'll look at it and move on.", "One bad race doesn't change what we can do.", "People can write me off if they like. I'll answer them on track."],
    ['A tougher day than last time. Can you explain it?', "I didn't do a good enough job. It's as simple as that.", 'Not yet. We need to sit down and look at it.', "It just wasn't our track. The pace is still there.", "Even good drivers have an off day. I'm due a very good one."],
    ['Are you worried after {track}?', "No, but I'm disappointed for the team.", 'Not worried. We just need to find the reason.', "Not at all. We've shown what we can do.", 'Me? No. The others should enjoy it while it lasts.'],
  ] },
  { id: 'best', topic: 'result', label: 'Best result of the season so far', big: true, when: (s) => best(s) && p(s) > 4 && !climbed(s) && !s.firstPoints, lines: [
    ['{Place} at {track} is your best result of the season. How do you feel?', 'Grateful. So many people have helped me get here.', 'Pleased. We keep moving in the right direction.', "Good, and I don't think it will be my best for long.", "Like I'm only getting started."],
    ['Your best finish so far. Where did it come from?', 'From the drivers I race with. They push me to be better.', 'From doing the simple things well, lap after lap.', "It's been coming. We've been close a few times.", 'From me. I put a lot into this.'],
    ['You have set yourself a new best at {track}. What is the next target?', "To do it again. That's harder than doing it once.", 'A little higher each time. No need to rush.', "The podium. I think we're close.", "The top step. There's no point aiming lower."],
  ] },
  { id: 'sprint-up', topic: 'result', label: 'Second sprint much better than the first', when: (s) => !!s.sprint && num(s.sprint[0]) - num(s.sprint[1]) >= 5, lines: [
    ['The second sprint went much better than the first. What did you find?', "The team turned it around for me. I'm very thankful.", 'We made a small change and it helped a lot.', 'I found my rhythm. After that it felt normal again.', 'I found out how the others drive. Then I drove past them.'],
    ['Two very different sprints at {track}. Which one was the real you?', 'Both. I take the good days with the bad.', 'Somewhere in between, I think.', "The second one. That's how it should look.", 'The second. The first was a warm-up.'],
    ['How do you reset between two races on the same night?', 'I listen to my team. They keep me calm.', 'Deep breath, quick look at what went wrong, and go.', "I forget the first one. I know I'm quick.", "I get annoyed. It turns out that's good for me."],
  ] },
  { id: 'sprint-down', topic: 'result', label: 'First sprint much better than the second', when: (s) => !!s.sprint && num(s.sprint[1]) - num(s.sprint[0]) >= 5, lines: [
    ['A strong first sprint, but the second was harder. What happened?', "Others raised their game and I couldn't follow.", "We lost our way a little. It's something to look at.", 'It got messy. On pace alone it should have been better.', "The first race was the real me. The second won't happen again."],
    ['Do you go home from {track} thinking about the first sprint or the second?', 'Both. The first makes me smile, the second makes me work.', "The second, unfortunately. That's how racing drivers are.", 'The first. That shows what we can do.', 'The first. Everyone else should think about it too.'],
    ['What did the second sprint at {track} teach you?', 'To stay humble. Things change quickly here.', 'That we need to be good for the whole night.', 'That I need to be tougher when it gets busy.', 'That people are desperate to beat me.'],
  ] },
  { id: 'sprint-good', topic: 'result', label: 'In the points in both sprints', when: (s) => !!s.sprint && num(s.sprint[0]) <= 10 && num(s.sprint[1]) <= 10, lines: [
    ['Points in both sprints at {track}. Is that the perfect night?', 'Close to it. The team gave me a great car twice.', "It's a very solid night. We'll take that every time.", 'Nearly. There was a bit more in it.', "Perfect would be winning both. I'm working on it."],
    ['Two races, two points finishes. What pleases you most?', 'The clean racing. Everyone gave each other space.', "The consistency. One good race can be luck, two isn't.", 'That I had the pace both times.', 'That there was no answer to me in either of them.'],
    ['Do sprint weekends suit you?', 'I enjoy them. More racing is good for everyone.', "They're intense, but it seems to be going well.", 'Yes. I get up to speed quickly.', 'Short races, no time to hide. Of course they suit me.'],
  ] },
  { id: 'points', topic: 'result', label: 'In the points', when: (s) => plain(s) && p(s) > 4 && p(s) <= 10, lines: [
    ['{Place} at {track}, and in the points. Are you satisfied?', 'Yes. Good points, and clean racing with everyone around me.', "We'll take it. There's still a step to find.", "It's a decent result, but I know I can do better than that.", "Points are nice, but I'm not here to finish {place}. I should be at the front."],
    ['Good points from {track}. What was the best part of your race?', 'The battles. Everyone was fair, and that makes it fun.', "Bringing it home. It wasn't an easy one.", 'My pace in clear air. That looked very good.', 'The moments when I went past people.'],
    ['Was {place} the most you could get at {track}?', 'I think so. The cars ahead were simply quicker.', 'Probably. Maybe one place more on a perfect day.', "No, there was more. We didn't show all of it.", 'Not even close. You will see.'],
    ['How do you turn a points finish into a podium?', 'By learning from the drivers who are already there.', 'Step by step. We need a bit more in every area.', "We're close. One clean start and we're in that fight.", 'You put me near the front and wait.'],
    ['How would you rate your race at {track}?', 'The team did very well. I can still do better.', 'Seven out of ten. Solid, with things to work on.', 'Eight. I got a lot out of it.', "A ten for me. The result doesn't tell the whole story."],
    ['Who impressed you at {track}?', 'Several drivers did. The level keeps going up.', "Whoever wins always does something right, so I'd start there.", 'I was busy with my own race, and I was happy with it.', 'I did. I drove really well.'],
  ] },
  { id: 'eleventh', topic: 'result', label: 'Just missed the points', when: (s) => p(s) === 11 && !dropped(s), lines: [
    ['Eleventh at {track}, one place from a point. How does that feel?', "That's racing. Well done to whoever got it.", "A little painful, but it shows we're close.", 'Annoying. We were good enough for more.', "I don't race for one point anyway. I race for a lot more."],
    ['So close to the points at {track}. Where did that last place go?', 'Tenth drove a better race than I did. No excuses.', "In small mistakes. We'll add them up tonight.", 'It was there for me. I should have taken it.', "It was mine, and I'll take it back next time."],
    ['Does finishing eleventh make you hungrier for the next one?', 'It does, but in a good way. I enjoy the challenge.', 'Yes. You always want to put that right.', 'Definitely. We should be well inside the top ten.', 'I never needed a reason. The next one will look very different.'],
  ] },
  { id: 'outside', topic: 'result', label: 'Outside the points', when: (s) => plain(s) && p(s) > 11, lines: [
    ['{Place} at {track}. What do you need to get into the points?', "The others are doing a better job, so it's up to me to improve.", "A cleaner weekend. The pace isn't far away.", "We're quicker than the result shows. It will come.", "Not much. Give me one clean race and I'll be in there."],
    ['A long evening at {track}. What kept you going?', 'The people around me. You never want to let them down.', 'You always race someone, whatever the position.', 'Knowing that I can do much better than this.', 'Pride. I never stop racing, wherever I am.'],
    ['What was the hardest part of the race at {track}?', 'Seeing how quick the others are. I have work to do.', "Being stuck in traffic. It's hard to show your pace.", 'Knowing there was more in the car.', 'Watching people celebrate places that should be mine.'],
    ['Were there any positives for you at {track}?', 'Yes, I had some good, fair fights and learned from them.', 'A few. We finished, and we know more than before.', "My pace was better than {place}. That's a positive.", 'Yes. Nobody sees me coming now.'],
    ['What are you working on after {track}?', 'Myself, first of all. The team is doing its part.', 'The start and the first laps. We lose too much there.', 'Putting a whole race together. The speed is there.', 'Making sure this is the last time you ask me that.'],
    ['Is it hard to stay patient when the results are not there?', "No, I'm just happy to be racing with this group.", 'Sometimes, but you have to trust the work.', "Yes, because I know what we're capable of.", "I'm not patient. I expect better, and I'll get it."],
  ] },

  // ---------- Team mate ----------
  { id: 'one-two', topic: 'mate', label: 'First and second for the team', big: true, when: (s) => !!s.mate && !!s.teamBest && s.teamBest[0] + s.teamBest[1] === 3, who: mate, team: (s) => s.team, lines: [
    ['First and second for {team} at {track}. How special is that?', "It doesn't get better. {name} and I both wanted this for the team.", 'Very special. Days like this are rare, so we enjoy it.', "It shows what this team can do when it's on form.", 'It tells everyone who the best team here is.'],
    ['You and {name} finished one and two. What does that say about {team}?', 'That everyone in this team works incredibly hard.', "That we're doing a lot of things right just now.", 'That we should be fighting for everything this season.', 'That the others have a problem.'],
  ] },
  { id: 'mate-double', topic: 'mate', label: 'Both team cars in the points', when: (s) => !!s.mate && !!s.teamBest && s.teamBest[0] + s.teamBest[1] > 3 && s.teamBest.every((x) => x <= 10), who: mate, team: (s) => s.team, lines: [
    ['Both {team} cars in the points at {track}. Is that worth more to you than your own result?', "Yes. It's a team sport, and {name} drove really well.", "It's what we ask of ourselves every week.", "It's great for the team. I also want to be the one in front.", "It's nice, but I look at my own result first."],
    ['How do you and {name} help each other over a weekend?', "We share everything. I wouldn't be here without that.", 'We compare notes. It saves us both a lot of time.', 'We push each other. That makes both of us quicker.', 'I set the pace and {name} tries to follow.'],
    ['{team} are scoring with both cars. How far can this team go?', "As far as we go together. That's the strength of it.", 'We take it race by race, but it looks promising.', 'A long way. Not many teams have two cars up there.', "All the way. I'm not here to make up the numbers."],
  ] },
  { id: 'mate-ahead', topic: 'mate', label: 'Beat the team mate', when: (s) => s.mate?.ahead === true, who: mate, lines: [
    ['You finished ahead of {name} this time. Who leads this team?', "We don't look at it like that. {name} helps me as much as I help them.", '{name} is very quick. Today it just went my way.', "I'll let the results speak for themselves.", 'I think everyone can see who is leading this team.'],
    ['How important is it to beat {name}?', "It isn't, really. I'd rather we both had a good day.", "Every driver looks at the other car first. I'm no different.", "Important. It's the only fair comparison you get.", "Very. It's the same car, so there are no excuses."],
    ['What is it like to have {name} on the other side of the garage?', 'A pleasure. I learn something from them every week.', "Good. We're honest with each other, and that helps.", 'It keeps me sharp. I want to stay ahead.', 'Good for the team, and a useful reminder of how quick I am.'],
    ['Where did you make the difference against {name} at {track}?', 'It was small things. {name} could easily have been ahead.', 'I had a cleaner race, I think. Nothing more than that.', 'Over the long run. I was stronger there.', 'Everywhere, if you look closely.'],
  ] },
  { id: 'mate-behind', topic: 'mate', label: 'Beaten by the team mate', when: (s) => s.mate?.ahead === false, who: mate, lines: [
    ['{name} finished ahead of you this time. Who leads this team?', "{name} did a great job today, and that's good for all of us.", "We both want the team to score. I'll be closer next time.", 'It was one race. Over a season, I back myself.', "Today doesn't change anything. I know who the quicker driver is."],
    ['What can you learn from {name} after {track}?', "A lot. I'll be asking plenty of questions tonight.", "We'll compare our races. There's always something in it.", 'A few details. The main things I already do well.', "How it feels to finish in front of me. It won't happen often."],
    ['Does it bother you when {name} is ahead?', "Not at all. We're team mates first.", "A little. Any driver who says no isn't telling you everything.", 'Yes, and it makes me work harder.', "It does. I'm not here to follow anyone."],
    ['How do you hit back at {name} next time?', "I don't see it that way. I just want to do better myself.", "By preparing well. The gap wasn't that big.", 'By being quicker from the start. I know I can.', "By finishing where you're used to seeing me: in front."],
  ] },
  { id: 'mate-score-up', topic: 'mate', label: 'Well ahead of the team mate over the season', when: (s) => !!s.duel && s.duel.me - s.duel.them >= 3, who: mate, lines: [
    ['You have finished ahead of {name} in most rounds this season. Is it settled?', 'No. {name} can turn that around at any time.', 'Nothing is settled until the last race.', "It's a good record, and I want to keep it going.", 'I think it was settled a while ago.'],
    ['Would you like {name} to be closer to you?', "Yes, for the team. I'll help where I can.", 'It would help us both. You need that push.', "I wouldn't say no, but I'm enjoying it as it is.", "They're welcome to try."],
    ['Are you the number one driver in this team?', "We don't have numbers. We both drive for the same badge.", "That's for the team to say, not me.", 'My results make a good case for it.', 'Yes. I thought that was clear by now.'],
  ] },
  { id: 'mate-score-down', topic: 'mate', label: 'Well behind the team mate over the season', when: (s) => !!s.duel && s.duel.them - s.duel.me >= 3, who: mate, lines: [
    ['{name} has been ahead of you in most rounds this season. How do you respond?', 'By giving credit. {name} has been excellent.', "By working on my own races. I know where I'm losing out.", "By turning it around. There's still time.", 'By reminding people who I am. It starts at the next race.'],
    ['Is {name} the hardest team mate you could have?', 'Probably, and also one of the best for me.', 'They set a high bar, which is what you want.', "They're strong, but I haven't shown everything yet.", "We'll see who is saying that by the end of the season."],
    ['What do you say to people who think {name} is the quicker of the two?', "So far this season, they're right.", "The results say so. It's up to me to change them.", "That it's a long season.", 'That they should keep watching.'],
  ] },

  // ---------- The same driver again ----------
  { id: 'rival-front', topic: 'rival', label: 'Finished right behind the same driver again', when: (s) => s.near?.ahead === false, who: (s) => s.near, lines: [
    ['You finished right behind {name} again. Is this becoming a rivalry?', 'A friendly one. I have a lot of time for {name}.', 'We do keep finding each other. It makes for good races.', "For me it is. I'm tired of looking at the back of that car.", "Yes. {name} should enjoy being in front while it lasts."],
    ['{name} was just ahead of you once more. What will it take to get past?', 'A better race from me. {name} gives nothing away.', "Patience. We're very evenly matched.", "One good chance. I won't miss it.", 'Not much. I have worked out where {name} is weak.'],
    ['Do you look for {name} on track these days?', "I notice them, because we're always in the same place.", 'You learn how somebody races. That helps.', "Yes. That's my target at the moment.", 'No. They will be looking for me soon enough.'],
  ] },
  { id: 'rival-behind', topic: 'rival', label: 'Finished right ahead of the same driver again', when: (s) => s.near?.ahead === true, who: (s) => s.near, lines: [
    ['{name} was right behind you again at the flag. How do you deal with that?', 'By racing fairly. {name} always does the same.', 'You keep an eye on the mirrors and do your own thing.', "I'm used to it, and I know I can hold them off.", 'They can follow me as long as they like. Getting past is something else.'],
    ['You and {name} keep ending up together. Do you enjoy it?', 'I do. Those are the races you remember.', "Most of the time. It's hard work, though.", 'I enjoy it more when I finish ahead, like this time.', "I do. I'm not sure {name} does."],
  ] },

  // ---------- The championship ----------
  { id: 'champion', topic: 'title', label: 'Won the championship', big: true, when: (s) => !!s.leads && s.left === 0, lines: [
    ["You're the champion. What goes through your mind?", 'Everyone who helped me. This belongs to all of them.', "I can't quite believe it yet. Ask me tomorrow.", 'All the work that went into it. We earned this.', 'That the best driver won. I always believed it would be me.'],
    ['Champion. Which moment of the season will stay with you?', 'The good fights with great drivers. They made me better.', 'The difficult days. We got through them together.', 'The moment I knew nobody was going to catch us.', 'This one. And I plan on having another next season.'],
  ] },
  { id: 'finale', topic: 'title', label: 'The season is over', big: true, when: (s) => !s.leads && s.left === 0, lines: [
    ['The season is over. How will you remember it?', 'With a smile. I raced against wonderful people.', 'As a season where I learned a lot.', 'As the season that showed what I can do.', 'As the one before my big one.'],
    ['That was the last race of the season. What would you like to change for the next one?', 'I want to give the team more to celebrate.', 'More consistency. We had good days, but not enough of them.', 'My position in the table. I should be higher.', "The name at the top. It's time it was mine."],
    ['What was your best moment of the season?', 'The atmosphere. This league is full of good people.', "There were a few. I'm proud of how we kept going.", 'Whenever we showed our real pace.', "It hasn't come yet. Wait for next season."],
  ] },
  { id: 'leads-close', topic: 'title', label: 'Leads, with someone close behind', when: (s) => !!s.leads && s.left > 0 && !!s.below && s.below.gap <= 15, who: below, lines: [
    ['You lead the championship, but {name} is close. Does that worry you?', "No, it's a good fight. {name} deserves to be there.", 'You keep an eye on it, but I look at my own races.', "I'd rather be in front than behind. I like our position.", '{name} has to beat me. I only have to be myself.'],
    ['How do you keep {name} behind you until the end?', "By driving cleanly and hoping it's enough.", 'By scoring every time. Titles are won on the bad days.', 'By beating them on track. Then nobody has to do any sums.', "By winning. It's the only plan I have."],
    ['Is this a two-way fight with {name} now?', "I'd never count anybody out. Many can still win this.", "It's starting to look that way, but there's time left.", 'It might be, and I like my chances.', 'If {name} can keep up, then yes.'],
  ] },
  { id: 'leads', topic: 'title', label: 'Leads the championship', when: (s) => !!s.leads && s.left > 0, lines: [
    ['You lead the championship. How confident are you?', "There's a long way to go, and there are a lot of good drivers behind me.", 'I try not to look at the table. We focus on the next race.', "We're in front for a reason. I like our chances.", "It's mine to lose, and I don't plan on losing it."],
    ['Everyone is chasing you now. Does it feel different?', "It's an honour, and I try to set a good example.", 'A little. You think more about finishing.', 'It feels right. I have worked for this.', "It feels normal. That's where I expect to be."],
    ['What does it take to stay at the top of the table?', 'A great team, and respect for everyone behind you.', 'Turning up prepared every single time.', 'Belief. You have to know you can win any race.', "Being the best. There's no trick to it."],
    ['Do you race differently when you lead the championship?', "I give more room. There's more to lose for everyone.", "Maybe a little. You don't need to win every fight.", 'No. Attacking is what got me here.', 'No. The others race differently when they see me.'],
  ] },
  { id: 'above', topic: 'title', label: 'Close behind somebody in the table', when: (s) => !!s.above && s.above.gap > 0 && s.above.gap <= 25 && s.left > 0, who: above, lines: [
    ['{name} is right ahead of you in the championship. Can you catch them?', '{name} is having a great season. It will take my best to get there.', "It's possible, if we stay consistent.", 'Yes, I think we have the pace to do it.', 'I will. {name} should be checking the mirrors.'],
    ['How much do you think about the gap to {name} in the standings?', "Not much. I'd rather look at my own driving.", 'I know what it is. I try not to think about it in the car.', 'Quite a lot. I want that place.', "I don't need to. It will be gone soon."],
    ['What would it mean to finish the season ahead of {name}?', 'A lot, because I rate {name} very highly.', 'It would be a good sign that we improved.', 'It would be the least I expect of myself.', 'It would mean things are as they should be.'],
    ['Where will you make up the points on {name}?', "Wherever they come. {name} doesn't make many mistakes.", 'By scoring every week. Small gains add up.', 'In the next race, if I have my way.', 'Everywhere. Pick a track.'],
  ] },
  { id: 'chased', topic: 'title', label: 'Somebody is close behind in the table', when: (s) => !s.leads && !!s.below && s.below.gap <= 10 && s.left > 0 && s.points > 0, who: below, lines: [
    ['{name} is close behind you in the standings. Do you feel the pressure?', "It's healthy. {name} is a very good driver.", 'A little pressure is fine. It keeps you honest.', "Not really. I'm looking ahead, not behind.", 'No. {name} is behind me for a reason.'],
    ['How do you stay ahead of {name} in the table?', "By improving as quickly as they do, and that's not easy.", "By finishing races. That's half the job.", 'By beating them when we meet on track.', 'The same way I got ahead of them: by being quicker.'],
    ['Do you see {name} as a direct rival this season?', 'As a colleague I enjoy racing against, more than a rival.', 'The table says so. It should be a good fight.', 'Yes, and I intend to win that one.', "I'm fighting people further up. {name} is a detail."],
  ] },

  // ---------- Form ----------
  { id: 'run', topic: 'form', label: 'Four or more top tens in a row', when: (s) => s.run >= 4, lines: [
    ['That is {run} top tens in a row. What is behind it?', 'A great team behind me, and fair racing around me.', "Keeping it clean. You can't score if you don't finish.", "I'm driving really well at the moment, and I know it.", "There's no secret. I'm one of the best drivers out there."],
    ["You're always in the top ten these days. Do you still get nervous?", 'Every time. It means it matters to me.', "Before the start, yes. After that you're too busy.", "Not much. I trust what I'm doing.", 'No. I leave that to the people around me.'],
    ['Top ten for {run} rounds in a row. When does that become normal?', "Never. I don't take a single one for granted.", 'It helps, but you start again every week.', "It's getting there. The next step is the podium.", "It's normal. For me, at least."],
  ] },
  { id: 'no-points', topic: 'form', label: 'No points after three or more rounds', when: (s) => s.rounds >= 3 && s.points === 0, lines: [
    ["You're still waiting for your first points. What keeps you going?", "I enjoy racing with this group, and I'm learning from all of them.", 'We keep working. The result will come.', "I know what I can do. It's only a matter of time.", "When it comes, it won't be a single point. People will remember it."],
    ['How close are those first points now?', 'Closer than before, thanks to a lot of help.', 'Close enough to keep pushing.', "Very close. One clean race and we're there.", 'So close that people should start to worry.'],
    ['What would a first point mean to you?', 'It would be for the team. They deserve it more than I do.', 'It would show that the work pays off.', 'Proof of something I already know.', "It would be the first of many. I'm not celebrating one."],
  ] },

  // ---------- Where he is in his career ----------
  { id: 'opener', topic: 'career', label: 'The first round of the season', when: (s) => s.round === 1, lines: [
    ['The first round is done. What did it tell you about this season?', 'That we have great drivers here. It will be a joy.', 'Not too much. One race never tells the full story.', 'That we can be a factor this year.', 'That the others will have to deal with me.'],
    ['What is your goal for the season after {track}?', 'To race fairly, and get better every week.', "To score regularly. We'll see where that leads.", 'To fight near the front. I think we can.', 'The title. I see no reason to say anything else.'],
    ['How does it feel to be racing again?', 'Wonderful. I missed the people as much as the driving.', "Good. It takes a lap or two, and then it's all back.", 'Great. I have been waiting for this.', 'It feels like I never left. The others may feel differently.'],
  ] },
  { id: 'first-race', topic: 'career', label: 'First race of the season for this driver', when: (s) => s.rounds === 1 && (s.round ?? 1) > 1, lines: [
    ['Your first race of the season, at {track}. How did it go?', "Everyone made me feel welcome. I'm grateful for that.", "There was a lot to take in. I'll be better next time.", 'I think I showed that I belong here.', 'Good. Now people know my name.'],
    ['You joined the season late. What surprised you most?', 'How friendly and fair everyone is.', 'The level. You get punished for every mistake.', "How quickly I felt at home. I'm ready for more.", 'Nothing. I knew what I could do in this field.'],
    ['What do you want to achieve before the season ends?', "I'd like to repay the team for this chance.", 'To improve every race and see where I end up.', "Some strong results. I'm not here just to take part.", 'I want everyone to wish I had joined sooner.'],
  ] },
  { id: 'new-team', topic: 'career', label: 'First race for a new team', big: true, when: (s) => !!s.newTeam, team: (s) => s.newTeam, lines: [
    ['Your first race for {team}. How was it?', 'They welcomed me with open arms. I want to pay them back.', "Good. New people and new habits, but we'll get there.", "Very good. I think we're a strong match.", 'They signed me for a reason, and they will see it soon.'],
    ['You have changed teams. What does {team} give you?', "A great group of people. I'm lucky to be here.", 'A fresh start. Sometimes you need one.', 'A real chance to show what I can do.', 'A team that knows what it has in me.'],
    ['How long will you need to settle in at {team}?', "They're making it easy for me. I just want to help.", "A race or two. It's mostly about details.", 'Not long. I already feel comfortable.', "I'm settled. The results will show it."],
  ] },
  { id: 'old-ahead', topic: 'rival', label: 'Finished ahead of a team he used to drive for', big: true, when: (s) => s.old?.ahead === true, team: (s) => s.old!.team, lines: [
    ['You finished ahead of both {team} cars at {track}. Your old team. Is that a special feeling?', "It's a strange one. I still have friends there.", 'A little, yes. Any driver would say so.', "It's a good feeling. I wanted to show them something.", "Very. I hope they were watching."],
    ['What do you think they said at {team} when you finished ahead at {track}?', "I hope they were happy for me. I'd be happy for them.", "Probably that they'd like to be ahead next time.", 'That they remember how quick I am.', 'That they made a mistake.'],
    ['Do you race harder against {team} than against others?', 'No. I give them the same respect as everybody.', "I try not to. But you do notice the colours.", 'Maybe a little. It means something.', "Yes. I won't pretend otherwise."],
  ] },
  { id: 'old-behind', topic: 'rival', label: 'Finished behind a team he used to drive for', when: (s) => s.old?.ahead === false, team: (s) => s.old!.team, lines: [
    ['Both {team} cars finished ahead of you at {track}. Your old team. Does that sting?', 'No. They did well, and they deserve it.', "A bit. You'd rather see it the other way round.", "It does, and I'll use it.", "It stings. I know I'm quicker than that."],
    ['Do you ever regret leaving {team}?', "No, but I'll always be thankful to them.", "You think about it sometimes. Then you get back to work.", "No. I know where I'm going.", "No. Look again at the end of the season."],
  ] },
  { id: 'settling', topic: 'career', label: 'Two to four races into a new team', when: (s) => (s.since ?? 0) >= 2 && (s.since ?? 0) <= 4, team: (s) => s.team, lines: [
    ['You have done a few races for {team} now. Is it what you expected?', 'Better. They have been wonderful to me.', "Mostly. We're still finding our way with each other.", "Yes. I came here to move forward, and I am.", "I expected to be quick here, and I am."],
    ['How are you getting on with everyone at {team}?', 'Very well. It already feels like home.', 'Well. You need some time to know who does what.', 'Well. They see that I want to win.', "Fine. I'm not here to make friends, but it helps."],
  ] },
  { id: 'back', topic: 'career', label: 'Back after missing a round', when: (s) => (s.missed ?? 0) >= 1, lines: [
    ["You're back after missing out last time. Did you miss it?", "Very much. I'm thankful the seat was still there.", "I did. Watching isn't the same.", 'Yes, and I came back with a point to prove.', 'I think the race missed me more.'],
    ['How did it feel to be back in the car at {track}?', 'Like coming home. Everyone was very kind.', 'A little rusty at first, then fine.', 'Good. I picked it up again straight away.', 'Like I had never been away. The others noticed, I think.'],
    ['Was it hard to get back up to speed after time away?', 'Yes, but the team helped me a lot.', 'It takes a few laps to trust yourself again.', 'Less than I expected. The pace was there.', "No. You don't forget how to be quick."],
  ] },
  { id: 'reserve', topic: 'career', label: 'Raced as a reserve or a one-off', when: (s) => !!s.reserve, team: (s) => s.team, lines: [
    ['You got the call to race for {team} at {track}. How do you prepare for that?', "You stay ready and stay grateful. It's their car and their trust.", "You do your laps like everyone else, and hope you're needed.", "I'm always prepared. I knew my chance would come.", 'I prepare as if the seat is mine. Maybe one day it will be.'],
    ['Would you like to do this every week?', "I'd love to, but I respect the drivers who have the seats.", "Of course. For now I take every chance I'm given.", "Yes. I think I showed that I'm ready.", 'Yes, and after {track} somebody should be asking me.'],
    ['What did you want to show {team} at {track}?', 'That they can count on me to bring the car home.', 'That I can do a solid job when they need one.', "That I'm quick enough for a full-time seat.", "What they're missing when I'm not in the car."],
  ] },
  { id: 'both', topic: 'career', label: 'Raced in both leagues on the same night', when: (s) => !!s.both, lines: [
    ['You raced in both leagues at {track}. How do you do it?', 'With a lot of help. Two teams looked after me tonight.', 'You need water, food and some discipline.', "I love racing, so for me one race isn't enough.", "One league wasn't enough to keep me busy."],
    ['Two leagues, one night. Which is the tougher?', 'Both. There are excellent drivers in each of them.', "They're different. It's hard to compare the cars.", "I felt strong in both, so that's hard to say.", 'You should ask the drivers who had to race me twice.'],
    ['Does racing twice in one night help or hurt you?', 'It helps. I learn from twice as many people.', 'A bit of both. You know the track, but you get tired.', "It helps. I'm fully warmed up by the second one.", 'It hurts the others. They have to do it all again.'],
  ] },

  // ---------- What comes next ----------
  { id: 'rumour', topic: 'future', label: 'Linked with another team in public', big: true, when: (s) => !!s.rumour, team: (s) => s.rumour, lines: [
    ["You've been linked with {team}. What can you tell us?", "I have a lot of respect for my team, so I'll keep that private.", "There's always talk at this time. I focus on driving.", "It's nice to be wanted. We'll see what happens.", "Good drivers get linked with teams. You will hear when there's news."],
    ['Did the talk about {team} distract you at {track}?', 'No. I owe my team my full attention.', 'Not once the lights went out.', 'No. If anything it gave me a boost.', 'No. I can drive and be in demand at the same time.'],
    ['What would you look for in a move to {team}?', "I'd rather not say while I have a job to do here.", 'The same as anywhere: good people and a clear plan.', "A car that can win. I'm ready for that.", 'A team that builds around me.'],
  ] },
  { id: 'signed', topic: 'future', label: 'Has a deal for next season', when: (s) => !!s.future, team: (s) => s.future, lines: [
    ['Your future is settled, with {team} next season. How does that help you?', "I'm grateful for the trust. It lets me focus on racing.", "It's one thing less to think about.", 'It helps. We can start planning something big.', 'It helps {team} most of all. They have their driver.'],
    ['Why is {team} the right place for you next season?', 'Because of the people. That matters most to me.', "We want the same things, and we're honest with each other.", 'Because I believe we can win together.', 'Because they understand how good I am.'],
    ['What can people expect from you and {team} next season?', 'Hard work and fair racing.', "Progress. We'll set our targets when the time comes.", 'More than people think. Remember I said that.', "Trophies. I didn't sign to finish tenth."],
  ] },
  { id: 'unsigned', topic: 'future', label: 'No deal for next season, with four rounds or fewer left', when: (s) => !!s.free && s.left > 0 && s.left <= 4, lines: [
    ['You have no deal for next season yet. Does that worry you?', 'No. I want to finish this job properly first.', 'You think about it, but good races are the best answer.', "No. I'm sure my results will be noticed.", 'No. The teams should worry about someone else getting there first.'],
    ['What are you looking for next season?', 'Good people, and a place where I can help.', 'A stable team where I can keep improving.', 'A car I can fight at the front with.', 'A team that wants to win as much as I do. They know where to find me.'],
    ['Are you driving for your seat in these last races?', "I'm driving for my team, as I always do.", 'In a way, everyone is at this point.', "I'm showing what I can do. That should be enough.", "I'm giving people a last chance to sign me."],
  ] },
  { id: 'break', topic: 'next', label: 'A break before the next round', when: (s) => !!s.next && (s.wait ?? 0) >= 14, lines: [
    ["There's a break before {next}. How will you spend it?", 'With friends and family. They put up with a lot of racing.', 'Some rest, and then some laps. In that order.', 'Practising. I want to come back stronger.', 'Practising. The others should do the same, because they will need it.'],
    ['Does the break come at a good time for you?', "Yes, for everyone. We've all earned it.", "I think so. It's a good moment to look back and reset.", "I'd rather keep racing. We have momentum.", 'It comes at a good time for the people chasing me.'],
    ['What do you want to be better at after the break?', "Helping the team. There's always more I can do.", "My consistency. That's where the points are.", 'Turning good pace into big results.', 'Winning by more. I have the pace for it.'],
  ] },
  { id: 'next', topic: 'next', label: 'The next race', when: (s) => !!s.next, lines: [
    ['{next} is next. What can we expect from you there?', 'A clean race, and hopefully a good fight with everyone.', "We'll prepare well and see where that puts us.", "We're going there to fight at the front.", "I'd keep an eye on me if I were you. I'm going there to win."],
    ['How do you feel about {next}?', "I'm looking forward to it. It's a great place to race.", 'Good. We have some ideas to try.', 'Very good. I think it suits me.', "Confident. The others won't be happy to see me there."],
    ['What will be the key at {next}?', 'Respect. If we all race fairly, it will be a great show.', 'Staying out of trouble and being there at the end.', 'Being brave at the right moment.', 'Finding a way to beat me.'],
    ['How do you prepare for {next}?', 'By listening to people who know the track better than I do.', 'Lots of laps, and a bit of homework.', "I know what I need. I'll be ready.", 'A few laps. The rest is talent.'],
    ['What would be a good result for you at {next}?', 'A finish, and no bent cars. The rest is a bonus.', 'Solid points. Anything more is welcome.', 'A result that shows where we should be.', "First. I'm not going to pretend otherwise."],
  ] },
  { id: 'season', topic: 'season', label: 'The season so far', when: (s) => (s.rounds ?? 0) >= 2 && s.left > 0, lines: [
    ['How would you sum up your season so far?', "I'm grateful. The team has given me everything I need.", "Ups and downs, but we're moving in the right direction.", "I think I've shown what I can do.", "I've surprised a lot of people. I haven't surprised myself."],
    ['Are you a better driver now than at the start of the season?', 'I hope so. I had very good teachers out there.', 'In some areas. In others I still have work to do.', "Yes, and I think it's easy to see.", 'I was good then too. Now more people know it.'],
    ['Which race this season would you like to do again?', 'One of the close ones, just for the fun of it.', 'The one where I made the most mistakes. I would fix them.', 'One that got away. I know how it should have ended.', "None. The others would like to do them again, I'm sure."],
    ['What do you enjoy most about racing in this league?', 'The people. We race hard and then laugh about it.', 'The competition. It keeps getting closer.', 'The chance to test myself against good drivers.', 'Finishing ahead of them.'],
    ['What kind of driver do you want to be known as?', 'A fair one. I want people to enjoy racing me.', 'A reliable one, who gets the job done.', 'A quick one, who never gives up a place easily.', 'The one everybody has to beat.'],
  ] },

  // ---------- Needs the starting grid, which the bot does not have yet (Story.start) ----------
  { id: 'charge', topic: 'result', label: 'Gained eight places or more in the race', big: true, when: (s) => !!s.start && !out(s) && s.start - p(s) >= 8, lines: [
    ['You started {start} and finished {place}. Talk us through that.', 'A lot of fair drivers let me race. I have to thank them.', 'We kept our heads, and places kept coming to us.', 'The car was quick, and so was I. It was fun.', 'I drove past everyone I saw. It was that kind of day.'],
    ['Did you enjoy coming through the field at {track}?', 'Very much, and I hope the others did too.', "Yes, but I'd rather start further up.", "I did. That's when I'm at my best.", 'I did. I felt like I could have passed anyone.'],
    ['What if you had started further forward at {track}?', "You never know. I'm very happy with how it went.", "Then it might have been a podium fight. That's our homework.", 'Then we would be talking about a much bigger result.', 'Then nobody would have seen me again.'],
  ] },
  { id: 'pole-win', topic: 'result', label: 'Won from pole', big: true, when: (s) => s.start === 1 && p(s) === 1, lines: [
    ['Pole and the win at {track}. Is that the perfect weekend?', "It's close, and it belongs to the whole team.", "It's as good as it gets. It won't always be like this.", 'It is. We got everything right.', "It's what I came to do. I like it when a plan works."],
    ['You led from the front at {track}. Is it harder than it looks?', 'Much harder. The drivers behind never let me relax.', 'It is. You only have yourself to race.', 'A little, but I felt in control.', "Not when you're the quickest. The view is nice too."],
  ] },
  { id: 'pole-lost', topic: 'result', label: "Started on pole but didn't win", big: true, when: (s) => s.start === 1 && p(s) > 1, lines: [
    ['You started first at {track}, but the win got away. What happened?', 'Somebody did a better job. Congratulations to them.', "We didn't have the same pace in the race. We'll look at why.", 'It slipped away. We were quick enough to win.', "That was my race. I'll make sure of the next one."],
    ['How much does it hurt to lose a race from pole?', 'It hurts, but I can only respect the winner.', 'A fair bit. You go through it all again in your head.', 'A lot. That was my race.', "It hurts, and that's bad news for everyone at the next one."],
    ['Does pole at {track} still count for something?', 'It does for the team. They built a very quick car.', 'Yes. It shows that the speed is there.', "It shows we're the ones to watch.", 'It counts as a warning.'],
  ] },
  { id: 'slid', topic: 'result', label: 'Lost eight places or more in the race', big: true, when: (s) => !!s.start && !out(s) && p(s) - s.start >= 8, lines: [
    ['You started {start} and finished {place}. Where did it go wrong?', 'I made it hard for myself. The others raced fairly.', 'We lost ground early and never got it back.', "We were better than that. It just wouldn't come together.", "It wasn't my day. Don't get used to it."],
    ['Qualifying went well at {track}, the race less so. What do you focus on?', 'Doing right by my team. They gave me a good start.', "Race pace. That's where the points are.", "The good part. We know that we're quick.", "Next time I won't give anybody a chance."],
    ['Was it tough to watch the others come past?', 'It was, but they earned those places.', 'Yes. You try to hold on and save what you can.', 'Very tough. I knew I should be ahead of them.', "Yes, and I'll be taking every one of those places back."],
  ] },
];
function num(x: number | 'DNF') { return x === 'DNF' ? 24 : x; }

/** What an ordinary press question does to how a driver gets on with his team. Only questions that are about the team or his place in it. */
export const BONDS: Record<string, [number, number, number, number]> = {
  'one-two': [2, 1, 1, 0], 'mate-double': [2, 1, 0, -1], 'mate-ahead': [1, 1, 0, -1], 'mate-behind': [1, 1, 0, -1], 'mate-score-up': [1, 1, 0, -1], 'mate-score-down': [1, 1, 0, -1],
  'new-team': [2, 1, 1, 0], settling: [2, 1, 1, 0], 'old-ahead': [0, 0, 1, 1], 'old-behind': [0, 0, 1, 1], rumour: [2, 1, -1, -2], signed: [2, 1, 1, 0], unsigned: [1, 1, 0, -1], reserve: [1, 1, 0, 0],
};
