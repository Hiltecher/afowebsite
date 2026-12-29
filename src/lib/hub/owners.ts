// The press and the team bosses. A driver is asked about his race; a boss is asked about decisions: seats, signings, results and targets.
// What a boss says is then put to his drivers, and what they say about it counts towards how they get on with the team.
//
// Every answer has a tone from -2 (patient) to 2 (ruthless). They are what somebody with some media training would say into a microphone: calm, realistic, no jokes.
// No question claims more than the results and the contracts show, and none is ever about private offers, approaches, talks or trials.
//
// {team} {track} {next} {name} {other} {said} {t0}..{t3} are filled in: his team, the last and the next track, the driver it is about, a team or driver next to that, what was said, and four targets ("fifth").
import { FAR, ordinal, pickFrom, type Answer, type Question, type Tone } from './press';

export type Name = { key: string; name: string };
/** A driver who used to be theirs, where he is now, and how it is going. */
export type Ex = Name & { other: string; place?: string; result?: string };
/** What the results, the contracts and what was said in public tell about a team. */
export type BossStory = {
  team: string; track: string; next?: string; left: number; /** Days until the next round. */ wait?: number;
  signed?: Name; /** Signed for next season, not for now. */ ahead?: Name; /** Has signed for somebody else for next season. */ leaving?: Name & { other: string }; stays?: Name; released?: Name; /** Went, without the team letting him go. */ gone?: Name;
  linked?: Name & { other: string }; openTo?: Name; cold?: Name & { said: string }; warm?: Name & { said: string };
  win?: Name; podium?: Name; double?: boolean; out?: boolean; /** Rounds in a row without a point. */ dry?: number;
  /** Beaten by his team mate in most rounds. */ behind?: Name & { other: string };
  /** Race seats nobody has for next season. */ seats: number; /** A main driver with nothing signed for next season. */ unsigned?: Name;
  pos?: number; above?: string; below?: string;
  /** He has just taken over. `other`: who from; he may be asked about it himself, if he drives. */ took?: { key?: string; other?: string }; /** He is back in the job. */ back?: boolean; /** He took over since the round before. */ first?: boolean; /** He drives for the team as well. */ drives?: boolean;
  exGood?: Ex; exBad?: Ex; exHigh?: Ex; exLow?: Ex;
};
export type Topic = 'boss' | 'old' | 'seat' | 'talk' | 'result' | 'mate' | 'next' | 'title' | 'season';
/** safe: a public promise about {name}'s seat. look and full: whether the team is looking for a driver for next season. target: where they will finish. */
export type Does = 'safe' | 'look' | 'full' | 'target';
export type BossSituation = {
  id: string; topic: Topic; label: string; /** Reason enough for an interview. */ big?: true; /** Not again for this many days. */ rest?: number;
  when: (s: BossStory) => boolean; who?: (s: BossStory) => (Partial<Name> & { other?: string; said?: string; place?: string; result?: string }) | undefined; /** Only for the boss it is about, not for whoever else runs the team. */ own?: true;
  does?: [Does | 0, Does | 0, Does | 0, Does | 0]; lines: [ask: string, patient: string, leans: string, leansRuthless: string, ruthless: string][];
};

export const BOSS_SITUATIONS: BossSituation[] = [
  // ---------- The job itself ----------
  { id: 'took', topic: 'boss', label: 'Has just taken over the team', big: true, own: true, when: (s) => !!s.took && !s.back, who: (s) => s.took, lines: [
    ["You've taken over at {team} from {other}. What will you change first?", 'Nothing yet. I want to listen to everyone before I touch anything.', '{other} left a good base. I want to build on that.', "A few things, and quickly. The season won't wait for us.", 'The results. Everything that gets in the way of them goes.'],
    ['{other} ran {team} before you. How do you follow that?', "With respect. {other} did a lot for this team, and I won't forget that.", "By being myself. We're different people.", "By doing it my way. That's why I'm here.", "By doing better. I didn't take this job to keep things as they were."],
    ['What did you tell the drivers when you took over at {team}?', 'That my door is open, and that I need their help.', 'That we start with a clean sheet, all of us.', "That I expect commitment, and that they'll get the same from me.", 'That nobody has a seat because of what they did for the last boss.'],
    ['Why did you want this job?', 'Because I care about the people here.', 'Because I believe there is more in this team than we have seen.', "Because I think I'm the right person for it.", 'Because I know how to win, and this team has to learn it again.'],
    ['How long do you need to turn {team} into your team?', "I don't see it as mine. Everybody here has a share in it.", 'Give me until the end of the season. Then you can judge me.', 'A few rounds. People will notice the difference.', 'I started on day one. Whoever keeps up can stay.'],
  ] },
  { id: 'returned', topic: 'boss', label: 'Is back in charge of the team', big: true, own: true, when: (s) => !!s.back, who: (s) => s.took, lines: [
    ["You're back in charge of {team}. Why did you return?", "Because I missed these people. It's as simple as that.", "Because there was still work to do, and I couldn't let it go.", 'Because I know better than anyone what this team needs.', 'Because it needs somebody who dares to decide.'],
    ['{other} looked after {team} while you were away. What did you find when you came back?', 'A team that had been well looked after. I owe {other} a thank you.', "A group that had learned a few things. That's useful.", "Work. That's fine, I like work.", "A lot I'd have done differently. We're fixing that now."],
    ['What do you do differently this time?', 'I listen more. Some distance helps you with that.', 'I try to look further ahead than the next race.', 'I decide faster.', 'I have less patience. Ask the drivers.'],
  ] },
  { id: 'first', topic: 'boss', label: 'First round in charge', big: true, own: true, when: (s) => !!s.first, lines: [
    ['{track} was your first round in charge of {team}. How was it?', 'Special. Everyone helped me through it.', 'Busy. You learn more in one night than in a week of planning.', "Good. I saw what I wanted to see, and what I didn't.", 'Useful. I know now who I can build on.'],
    ['What is harder than you expected about running {team}?', "Watching. You can't help them once the lights go out.", 'Getting everyone in the right place at the right time.', "Waiting. I'd like it all to go faster.", "Nothing. You have to be clear with people, that's all."],
  ] },
  { id: 'drives', topic: 'boss', label: 'Runs the team and drives for it', rest: 30, own: true, when: (s) => !!s.drives, lines: [
    ['You run {team} and you drive for it. Which comes first?', 'The team. If the other car needs something, it gets it.', "In the week I'm the boss, on Saturday I'm a driver. That works.", "They go together. I ask nothing I don't do myself.", 'Winning. In whichever job gets me there.'],
    ['Is it hard to judge yourself as a driver at {team}?', "Yes, so I ask the others. They're honest with me.", 'A little. I look at the same numbers as for everyone else.', 'No. I know when I was good, and when I was not.', 'No. If somebody quicker comes along, we can talk about my seat too.'],
  ] },
  // ---------- Drivers who left ----------
  { id: 'ex-good', topic: 'old', label: 'An old driver did very well', big: true, rest: 10, when: (s) => !!s.exGood, who: (s) => s.exGood, lines: [
    ['{name} finished {place} at {track} for {other}. How does it feel to see your old driver up there?', "I'm happy for {name}. Good people deserve good results.", "Mixed, if I'm honest. We always knew what {name} could do.", "It's one race. Let's see where they are at the end of the season.", 'I know what {name} can do. I also know why it ended here.'],
    ['{name} was {place} at {track}. Did {team} let a good one get away?', 'Perhaps we did. I wish them every success.', 'It was the right thing at the time. That can still hurt a little.', "No. I'd do the same again tomorrow.", 'Ask me again when it happens every week.'],
    ['Would {name} have finished {place} at {track} for {team} as well?', "I'd like to think so. I wish we had seen it here.", 'Maybe. Sometimes a driver needs a new place.', 'The chance was there. It has to come from the driver too.', '{name} had every chance here. Draw your own conclusions.'],
    ['What would you say to {name} after {track}?', 'Well done. You earned that.', "Congratulations. But don't make a habit of it against us.", 'Enjoy it. We have a race to win back next time.', 'Where was that when you drove for me?'],
  ] },
  { id: 'ex-bad', topic: 'old', label: 'An old driver had a bad race', big: true, rest: 10, when: (s) => !!s.exBad, who: (s) => s.exBad, lines: [
    ['{name} {result} at {track} for {other}. What goes through your mind when you see that?', "I feel for {name}. They'll be back, I'm sure of it.", "You don't wish that on anyone. This is a tough league.", "It isn't my concern any more. I look at our own cars.", 'That we made the right call.'],
    ['Is {name} struggling without {team}?', 'No. One result says very little. {name} is a good driver.', "A new team takes time. I'd give them that time.", 'I think {team} gave {name} more than people realise.', "I'll let the results answer that one."],
    ['After {track}, would you take {name} back?', 'The door is always open for {name}.', 'Never say never. You meet everyone twice in this paddock.', "Not now. We've moved on, and it suits us.", 'No. This team looks forward.'],
  ] },
  { id: 'ex-high', topic: 'old', label: 'An old driver is high in the championship', big: true, rest: 28, when: (s) => !!s.exHigh, who: (s) => s.exHigh, lines: [
    ['{name} is {place} in the championship with {other}. Do you miss them at {team}?', 'Of course. You always miss good people.', "Sometimes. But I'm happy with the drivers we have.", "I don't look back. It doesn't score points.", "I miss the pace. That's where it ends."],
    ["What has {other} got out of {name} that {team} couldn't?", "They've done a great job together, and I respect that.", "Timing, mostly. It's about the right place at the right moment.", "Nothing we hadn't seen ourselves already.", "Ask me when there's a trophy. There isn't one yet."],
    ['{name} is {place} in the championship. Do you take some credit for that?', "No, that's all {name}. They did the work.", 'A small part, maybe. We taught each other a lot.', 'Yes. {name} learned a good deal here.', 'Yes. Somebody had to teach them.'],
  ] },
  { id: 'ex-low', topic: 'old', label: 'An old driver is low in the championship', rest: 28, when: (s) => !!s.exLow, who: (s) => s.exLow, lines: [
    ['{name} is {place} in the championship, now with {other}. Did they leave {team} too soon?', "I don't judge that. I hope it comes good for them.", 'Hard to say. Looking back is always easy.', 'I think they know the answer to that.', "Yes. The grass isn't always greener."],
    ['{name} is {place} in the championship. Does that surprise you?', "It does. {name} is better than that, and they'll show it.", 'A little. It says how hard this league is.', 'Not really. We saw some of it ourselves.', "No. That's why there is somebody else in our car."],
  ] },
  // ---------- Who drives ----------
  { id: 'released', topic: 'seat', label: 'Let a driver go', big: true, when: (s) => !!s.released, who: (s) => s.released, lines: [
    ["You've let {name} go. Why now?", "It wasn't easy. {name} gave us a lot, and we wish them well.", 'We talked about it for a long time. It was right for both sides.', 'We need more than we were getting. It was time to act.', "This team has a standard. If you don't meet it, you make room."],
    ['What was missing with {name}?', "Nothing you could blame them for. Sometimes it just doesn't fit.", 'We wanted to go in different directions.', "Results. In the end we're all judged on them.", "Speed. There's no nicer way to say it."],
    ['What would you say to {name} today?', "Thank you. The door isn't closed.", 'Thank you, and good luck. I mean both.', "It's nothing personal. I have a team to run.", 'Prove me wrong. Somewhere else.'],
  ] },
  { id: 'gone', topic: 'seat', label: 'A driver left', big: true, when: (s) => !!s.gone, who: (s) => s.gone, lines: [
    ['{name} has left {team}. Did you see it coming?', 'We talked openly about it. I respect the decision.', 'You always know it can happen. We were prepared.', "I'd have liked more time, but we move on quickly.", 'Nobody is bigger than this team. We move on today.'],
    ['How big a loss is {name}?', 'A big one. {name} was a real part of this team.', "We'll miss them, but we have good people here.", 'Every seat can be filled. This one will be too.', "I don't see a loss. I see a free seat and plenty of interest."],
    ['What do you tell the team after {name} has gone?', 'That we look after each other, now more than ever.', 'That the work goes on, and so do we.', "That it's a chance for somebody to step up.", 'That I only want people who want to be here.'],
  ] },
  { id: 'signed', topic: 'seat', label: 'Signed a driver', big: true, when: (s) => !!s.signed, who: (s) => s.signed, lines: [
    ['{name} is your new driver. What made you choose them?', 'The person first. The results will come with time.', "A good mix of pace and attitude. That's what we were after.", 'Pace. We want to move up, and {name} helps us do that.', 'I wanted the best driver I could get, and I got them.'],
    ['How much time will {name} get to settle in?', "As much as they need. We're not in a hurry.", 'A few races. Everyone needs a little time.', 'Not much. The season is too short for that.', 'None. The points are given out from the first race.'],
    ['What do you expect from {name} at {team}?', 'To enjoy it, learn, and be part of the group.', 'Clean races and steady progress.', "Points, regularly. That's why we signed them.", "To beat the driver in the other car. That's where it starts."],
    ['How does it feel to have {name} at {team}?', 'It feels right. {name} fits in well with this group.', 'Good. We wanted {name}, and it worked out.', 'Good, but the work starts now.', 'Great for us. Bad news for everyone else.'],
  ] },
  { id: 'ahead', topic: 'seat', label: 'Signed a driver for next season', big: true, when: (s) => !!s.ahead, who: (s) => s.ahead, lines: [
    ['{name} joins {team} next season. Why so early?', "So that everyone knows where they stand. That's only fair.", 'We knew what we wanted, so there was no reason to wait.', 'Because good drivers go quickly.', 'Because I saw what I wanted, and I took it before anyone else did.'],
    ['What does {name} bring to {team} next season?', "A great attitude. That's what you build a team on.", 'Experience and pace. We need both.', "A real step forward. We're not signing people to stand still.", 'Wins. That was the whole conversation.'],
    ['What does this signing say to your current drivers?', 'That we plan ahead, and that we always talk to them first.', "That we're serious about next season.", "That there is competition here. That's healthy.", 'That every seat has to be earned.'],
    ['How does it feel to sign {name} for next season?', 'Very good. {name} will fit in well with this group.', 'Good. We wanted {name}, and {name} wanted {team}.', "Exciting. We're a better team with {name} in the car.", 'Great for us. Everyone else has a problem next season.'],
  ] },
  { id: 'leaving', topic: 'seat', label: 'A driver has signed elsewhere for next season', big: true, when: (s) => !!s.leaving, who: (s) => s.leaving, lines: [
    ['{name} is leaving {team} for {other} at the end of the season. How do you feel about that?', "I'm happy for {name}, and sad for us. It can be both.", 'I understand it. A driver has to think about the future.', "I'd have liked to keep {name}. Now I look at who comes next.", "Whoever wants to be somewhere else should be somewhere else."],
    ['{name} has signed for {other}. Did you want to keep them?', 'Very much. {name} knows that, and I respect the choice.', "Yes, but you can't hold on to everyone.", 'We knew what we could offer. {name} chose something else.', "I want drivers who want {team}. That's the end of it."],
    ['{name} drives for {other} next season. What changes at {team} until then?', 'Nothing. {name} is one of us until the last lap.', 'Very little. We all want to finish this season well.', 'I expect the same effort as before. I will be watching for that.', "The plans for next season are for the people who'll be here."],
  ] },
  { id: 'stays', topic: 'seat', label: 'Kept a driver', big: true, when: (s) => !!s.stays, who: (s) => s.stays, lines: [
    ['{name} is staying with {team}. Was that an easy decision?', 'The easiest one I had. {name} belongs here.', "Yes. We know what we have, and we're happy with it.", 'It was, once we agreed on what comes next.', 'Yes, because {name} knows what I expect.'],
    ['What do you want from {name} next season?', 'The same person, with a little more luck.', "Another step forward. I think it's in there.", 'To lead this team from the front.', "To win. Staying the same isn't enough."],
    ['Did other teams ask about {name}?', "I don't know, and I didn't need to. We trust each other.", "I'd be surprised if they hadn't noticed.", 'They can ask. The answer is signed.', 'Then they were too late.'],
  ] },
  // ---------- What people say ----------
  { id: 'cold', topic: 'talk', label: 'A driver sounds unhappy', big: true, when: (s) => !!s.cold, who: (s) => s.cold, lines: [
    ['{name} said: "{said}" Is there a problem at {team}?', "No. I'd rather have a driver who speaks up than one who hides it.", "We'll talk about it, the two of us. That's how it should be.", 'We have different views. In the end the team decides.', 'Drivers drive. I run the team.'],
    ['Did you see what {name} said? "{said}"', "I did, and I understand it. We'll sort it out together.", "I did. I'd have liked to hear it myself first.", 'I did. I expect that to be said inside these walls next time.', 'I did. {name} should let the results do the talking.'],
  ] },
  { id: 'linked', topic: 'talk', label: 'A driver is linked with another team', big: true, when: (s) => !!s.linked, who: (s) => s.linked, lines: [
    ['{name} has been linked with {other}. How do you feel about that?', "It's flattering, for {name} and for us. We'll talk.", "It happens to good drivers. I'm not worried.", "I'd rather read about our results.", "If {name} wants to go, I won't stand in the way."],
    ['Will you fight to keep {name}?', 'Of course. {name} matters a lot to us.', 'We want to keep them, and they know that.', 'Up to a point. It has to come from both sides.', "I don't beg anybody to drive for this team."],
    ['What do you say to {other}?', 'Good taste. We chose {name} for the same reasons.', 'That there are rules, and we all know them.', 'That they should look after their own team.', 'That they can have {name} when I say so.'],
  ] },
  { id: 'open', topic: 'talk', label: 'A driver told everyone they are open to offers', big: true, when: (s) => !!s.openTo, who: (s) => s.openTo, lines: [
    ['{name} is open to offers. Did they tell you first?', "We have an honest relationship. It's their career.", "Let's say it wasn't a complete surprise.", "I'd have preferred a phone call.", 'It tells me what I need to know. I can look around too.'],
    ['Do you still see a future with {name}?', "Yes, and I'll tell them so.", "I do. Listening to offers isn't the same as leaving.", "That's up to {name} now.", 'My future is with drivers who want to be here.'],
  ] },
  { id: 'warm', topic: 'talk', label: 'A driver spoke well of the team', when: (s) => !!s.warm, who: (s) => s.warm, lines: [
    ['{name} said: "{said}" What does that mean to you?', 'A lot. It says something about everyone who works here.', "It's good to hear. It goes both ways.", "It's nice. Points are nicer, but it's nice.", 'I expect it. This is a good place to be a driver.'],
    ['{name} sounds happy at {team}. What is your secret?', "We listen to each other. It's that simple.", 'Clear agreements, and then trust.', 'We win and lose together, and we hate losing.', 'I pick the right people. That saves a lot of trouble.'],
  ] },
  // ---------- Results ----------
  { id: 'win', topic: 'result', label: 'Won a race', big: true, when: (s) => !!s.win, who: (s) => s.win, lines: [
    ['{name} won for {team} at {track}. What does that mean for the team?', "Everything. I'm proud of every single person here.", 'It rewards a lot of work that nobody sees.', 'It shows where we belong.', "It's what we came here to do. Now do it again."],
    ['Who deserves the credit for the win at {track}?', "All of us. That's the beauty of it.", '{name}, who drove superbly. The team did its part too.', '{name}. This is what a top driver does for you.', '{name}, and whoever decided to put them in that car. That was me.'],
    ['Where do you go from here after winning at {track}?', 'We enjoy it tonight. Tomorrow we go back to work.', 'To {next}, with a little more belief.', "Up. We're not here for one win.", 'After the next one. One win impresses nobody.'],
  ] },
  { id: 'podium', topic: 'result', label: 'On the podium', big: true, when: (s) => !!s.podium && !s.win, who: (s) => s.podium, lines: [
    ['{name} put {team} on the podium at {track}. How happy are you?', 'Very. {name} deserved that.', 'Happy. It was a good job by everyone.', 'Happy, but I look at the steps above us.', "It's a trophy, but it's not the one I want."],
    ['Is a podium at {track} what you expected?', "You never expect it. You're thankful for it.", 'We hoped for it. We knew it was possible.', 'Yes. We have the drivers for it.', 'I expect it every week. This week we got it.'],
  ] },
  { id: 'double', topic: 'result', label: 'Both cars in the points', big: true, rest: 14, when: (s) => !!s.double && !s.win, lines: [
    ['Both {team} cars were in the points at {track}. Is that the kind of day you want?', "Yes. That's a team result, and I like those best.", 'Exactly that. Two cars, good points, no drama.', "It's what we should be doing every week.", "It's the minimum. I want them both further up."],
    ['Two cars in the points at {track}. Which driver impressed you more?', "Both. I'm not going to choose.", 'They did it in different ways, and both were good.', "The one in front. That's how racing works.", 'They know who. I told them.'],
  ] },
  { id: 'out', topic: 'result', label: 'Both cars out', big: true, when: (s) => !!s.out, lines: [
    ['Neither {team} car finished at {track}. How do you explain that?', "I won't point at anyone. We stand by each other.", "It was a bad day. We'll go through it calmly.", "I can't, and that bothers me. I want answers this week.", "I don't want explanations. I want two cars at the finish."],
    ['What did you say to your drivers after {track}?', 'That everyone has days like this, and that I trust them.', 'Not much. They felt bad enough already.', "That it can't happen twice.", "That stays between us. It wasn't a long talk."],
  ] },
  { id: 'dry', topic: 'result', label: 'Three rounds or more without a point', big: true, rest: 14, when: (s) => (s.dry ?? 0) >= 3, lines: [
    ['It has been a while since {team} scored. How worried are you?', 'Not worried. I see how hard everyone is working.', "It's not where we want to be, but we know why.", 'Worried enough to look at everything.', "Very. If nothing changes, I'll change something."],
    ['Do {team} have the right drivers to turn this around?', 'Yes. I have full faith in them.', 'I believe so. They need one good result.', 'They have to show it now.', "Ask me in two rounds. That's how long they have."],
    ['Where will the next points for {team} come from?', "From staying calm. They'll come.", 'From clean races. We give too much away.', 'From wanting it more than we did at {track}.', 'From a driver who is ready to take them. I hope I have one.'],
  ] },
  { id: 'even', topic: 'result', label: 'An ordinary round', when: (s) => !s.win && !s.podium && !s.double && !s.out, lines: [
    ['How do you look back on {track}?', 'With a lot of respect for how the team handled it.', 'There were good moments. We take those with us.', 'We left something on the table there.', 'Not good enough. Everybody here knows that.'],
    ['What did {track} teach you about {team}?', 'That we stick together.', "That we're closer than the results say.", 'That we need to be sharper.', 'Who I can rely on.'],
  ] },
  // ---------- The two drivers ----------
  { id: 'safe', topic: 'mate', label: 'One driver well behind the other', big: true, rest: 21, when: (s) => !!s.behind, who: (s) => s.behind, does: ['safe', 'safe', 0, 0], lines: [
    ["{other} has been ahead of {name} most of this season. Is {name}'s seat safe?", "Yes. {name} has my full support, and that won't change.", 'Yes, the seat is safe. We look at more than results.', "I'm not going to discuss that here.", 'No seat is safe. Not here.'],
    ['Are you happy with what {name} is showing?', "Yes. {name} stays in that car, and I'll say it as often as you like.", 'Yes. The seat is theirs, and the pace will come.', "I'd like to see more.", 'No. And {name} knows it.'],
    ['Does {name} have to worry about losing the seat?', 'Not for a second. {name} is staying.', 'No. You have my word on that.', 'Every driver should worry a little.', 'I would, if I were them.'],
  ] },
  // ---------- Next season ----------
  { id: 'looking', topic: 'next', label: 'Seats open for next season', big: true, rest: 21, when: (s) => s.seats > 0, does: ['full', 'look', 'look', 'look'], lines: [
    ['{team} still have room for next season. Are you looking for a driver?', 'Not right now. We talk to the drivers we have first.', 'Yes, quietly. The right person matters more than a quick deal.', "Yes. If you're quick and free, get in touch.", 'Yes, and I want the best one out there.'],
    ['Who are you looking for next season?', "Nobody yet. I'd like to give our own drivers the first chance.", "We're looking for somebody who fits in and wants to grow with us.", "We're looking for somebody who scores points every week.", "We're looking for a winner. Everybody else can save themselves the call."],
    ['How far along is {team} with next season?', "We're taking our time, and we're not looking around yet.", "We have ideas, and we're listening to drivers.", "We're talking to drivers. It shouldn't take long.", "We're in the market, and we intend to win there too."],
  ] },
  { id: 'keep', topic: 'next', label: 'A driver without a deal for next season', rest: 14, when: (s) => !!s.unsigned, who: (s) => s.unsigned, lines: [
    ['{name} has no deal for next season yet. Do you want to keep them?', 'Very much. {name} knows that.', "I'd like to. We'll sit down soon.", 'That depends on the last races.', 'I want the best driver in that car. If that is {name}, fine.'],
    ['What does {name} have to do to stay at {team}?', 'Nothing special. Just be themselves.', "Keep doing what they're doing. We'll find each other.", "Score. It's not complicated.", "Convince me. That hasn't happened yet."],
  ] },
  // ---------- The table ----------
  { id: 'target', topic: 'title', label: 'Where the team will finish', big: true, rest: 90, when: (s) => (s.pos ?? 0) >= 3 && s.left > 0 && s.left <= 6, does: ['target', 'target', 'target', 'target'], lines: [
    ["Where will {team} finish in the constructors' championship?", "{T0}, where we are now. I'd sign for that.", '{T1}. That would be real progress.', '{T2}. We have what it takes.', '{T3}. Anything less and I have to ask questions.'],
    ['What is the target for {team} in the last rounds?', "To hold on to {t0}. That's a good season for us.", "{T1} place. It's realistic if we stay clean.", '{T2} place. I have told both drivers.', '{T3} place, and I expect everyone to believe it.'],
  ] },
  { id: 'above', topic: 'title', label: 'The team ahead in the table', when: (s) => !!s.above && s.left > 0, lines: [
    ['Can {team} still catch {above}?', 'It would be nice, but we look at ourselves first.', "It's possible. We need two clean rounds.", "Yes. They're within reach and they know it.", 'We will. The only question is when.'],
    ['What do {above} do better than {team}?', 'A lot. I have great respect for them.', "They're a little more consistent. We can learn from that.", 'Not much. The table will show that soon.', 'Nothing. They have had it their way for long enough.'],
  ] },
  { id: 'below', topic: 'title', label: 'The team behind in the table', when: (s) => !!s.below && s.left > 0, lines: [
    ['{below} are right behind you in the table. Does that keep you awake?', 'No. If they do a better job, they deserve it.', "You keep an eye on them. That's all.", 'No. I look up, not down.', 'It should keep them awake. They have to get past us first.'],
  ] },
  { id: 'break', topic: 'season', label: 'A break before the next round', when: (s) => !!s.next && (s.wait ?? 0) >= 12, lines: [
    ["There's a break before {next}. What do you ask of your drivers?", "Rest. They've earned it.", 'Some rest, and then some laps together.', 'Practice. The others are not sitting still.', 'Laps. I can see who has done them.'],
    ['What has to change at {team} before {next}?', "Nothing big. We're on the right road.", 'A few details. We know which ones.', 'We need to start our weekends better. We wake up too late.', "The attitude. Taking part isn't enough."],
  ] },
  { id: 'style', topic: 'season', label: 'What kind of boss', when: () => true, lines: [
    ['What kind of team boss are you?', 'One who listens. The rest follows from that.', 'Fair, I hope. I try to be clear with everyone.', 'Demanding. I ask a lot, also of myself.', 'One who wants to win. People can like me afterwards.'],
    ['What matters most in a driver?', 'Character. You can teach the rest.', "Consistency. I want to know what I'm getting.", "Speed. You can't teach that.", 'Results. Everything else is a story.'],
    ['How long does a driver get to prove themselves at {team}?', 'As long as they need. People grow at their own pace.', "A season. That's fair to both sides.", 'A few rounds. You can see it quickly.', 'One race tells me most of it.'],
  ] },
];

const up = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
/** Four places to aim for, from where they are now to well above it. */
export const targets = (pos: number): number[] => [pos, Math.max(1, pos - 1), Math.max(1, pos - 2), Math.max(1, pos - 4)];
type Asked = Question & { topic: Topic };
/** What a boss may be asked about, the biggest story first. `rested`: situations he was asked about too recently. */
export function bossFair(s: BossStory, rested: (x: BossSituation) => boolean = () => false) {
  const t = targets(s.pos ?? 1);
  return BOSS_SITUATIONS.filter((x) => x.when(s) && !rested(x)).map((x) => {
    const who = x.who?.(s), say = (l: string) => l.replace(/\{(\w+)\}/g, (_m, k: string) => (/^t\d$/.test(k) ? ordinal(t[+k[1]]) : /^T\d$/.test(k) ? up(ordinal(t[+k[1]])) : ({ team: s.team, track: s.track, next: s.next ?? 'the next round', name: who?.name, other: who?.other, said: who?.said, place: who?.place, result: who?.result, above: s.above, below: s.below } as Record<string, string | undefined>)[k] ?? ''));
    return { of: x, topic: x.topic, big: !!x.big, asks: x.lines.map((l, i) => ({ l, i })).filter(({ l }) => who?.other || !l.some((t) => t.includes('{other}'))).map(({ l: [ask, ...a], l, i }): Asked => ({ id: i ? `${x.id}-${i + 1}` : x.id, topic: x.topic, text: say(ask), ...(who?.key && l.some((t) => t.includes(who.name ? '{name}' : '{other}')) ? { rival: who.key } : {}), ...(x.own ? { own: true } : {}), answers: a.map((l, k): Answer => { const d = x.does?.[k]; return { text: say(l), tone: [-2, -1, 1, 2][k] as Tone, ...(d ? { does: d } : {}), ...(d === 'target' ? { place: t[k] } : {}) }; }) })) };
  });
}
export const bossQuestions = (s: BossStory, used: string[], n: number, seed: string, rested?: (x: BossSituation) => boolean): Question[] => pickFrom(bossFair(s, rested), used, n, seed).map(({ topic: _, ...q }: any) => q);

/** One number from -100 (patient) to 100 (ruthless), in words. */
export function bossLabel(v: number): string { return v <= -FAR ? 'Endless patience' : v <= -15 ? 'Patient' : v < 15 ? 'Fair but firm' : v < FAR ? 'Demanding' : 'Ruthless'; }

// ---------- And what do his drivers make of it? ----------
type Back = [ask: string, sportsman: string, leans: string, leansShow: string, showman: string];
/** What a driver is asked about his boss's words, and what each answer does to how he gets on with the team. */
export const BACK: Record<'backed' | 'pushed' | 'soft' | 'hard' | 'broken' | 'after' | 'new' | 'back' | 'handed' | 'stood' | 'joined' | 'signed' | 'rookie' | 'ahead' | 'own' | 'stays' | 'dropped', { bond: [number, number, number, number]; lines: Back[] }> = {
  // The boss spoke about him, and kindly.
  backed: { bond: [2, 1, 1, -1], lines: [
    ['Your team boss was asked about you, and said: "{said}" What does that mean to you?', 'A great deal. I want to repay that trust.', "It's good to hear. It helps you drive with a clear head.", "I'm glad they see it the way I do.", "It's no more than I've earned."],
    ['Your boss at {team} said this about you: "{said}" Do you feel that support?', "Every single week. I couldn't ask for a better team.", "I do. We're honest with each other.", 'I do, and I think I give a lot back.', 'I do, but I judge people by what they do, not by what they say.'],
  ] },
  // The boss spoke about him, and it stung.
  pushed: { bond: [2, 1, -1, -2], lines: [
    ['Your team boss was asked about you, and said: "{said}" How does that land?', "They're right to expect more. I'll work on it.", "It's fair to ask. I'd rather hear it than not.", "I'd have liked to hear that from them first.", 'It goes both ways. I expect things from this team too.'],
    ['Your boss at {team} said this about you: "{said}" Is that fair?', 'Yes. They give me the car, so they may ask for results.', "Partly. We'll talk about it and move on.", 'I see it differently, and they know that.', "No. I'd look at the whole team before looking at me."],
    ['"{said}" That was your team boss, about you. What do you say back?', "That I'll give everything for this team.", 'That I heard it, and that it will show on track.', "That pressure doesn't scare me.", "That I know what I'm worth, here or anywhere else."],
  ] },
  // The boss spoke about the team, gently.
  soft: { bond: [2, 1, 0, -1], lines: [
    ['Your team boss said: "{said}" Do you agree?', "Completely. That's why I like driving here.", "I do. It's good to have some calm around you.", "I do, though I'm a little less patient myself.", "I'd set the bar higher. I'm here to win."],
    ['"{said}" That was your boss at {team}. Is that how it feels inside the team?', 'Yes. We really are in this together.', 'Most of the time, yes.', "It is, but I'd like to see it in the results.", 'I feel that we need to wake up a little.'],
  ] },
  // The boss spoke about the team, and set the bar high.
  hard: { bond: [2, 1, 1, -2], lines: [
    ['Your team boss said: "{said}" Do you agree?', "Yes, and I'll do my part to get us there.", 'I understand it. We all want the same thing.', 'Yes. I want to win just as much.', 'Easy to say from the pit wall.'],
    ['"{said}" That was your boss at {team}. Does that put pressure on you?', 'The good kind. It means they believe in us.', "A little, but that's part of the job.", 'No. I ask more of myself than anyone else does.', 'It should put pressure on everyone here, not only on the drivers.'],
  ] },
  // The boss promised him his seat in public, and then let him go.
  broken: { bond: [0, 0, 0, 0], lines: [
    ['Your boss at {team} said in public: "{said}" Now you have been let go. How do you feel?', "I'm sad, but I'm grateful for the time I had there.", "It hurts. I'd have liked a bit more honesty.", "I believed it. I'll remember that.", "Everyone can read what was said. I'll answer on track."],
  ] },
  // ---------- Something changed for him, race or no race ----------
  // He ran the team before, and whoever runs it now was asked about following him.
  after: { bond: [0, 0, 0, 0], lines: [
    ['The boss of {team} was asked about following you, and said: "{said}" What do you make of that?', "I wish them all the best. They'll do it in their own way.", "Everyone does the job differently. That's fine.", "I know what we built there. I don't need to add to that.", "Let's compare results at the end of the season."],
    ['"{said}" That is the boss of {team}, about taking over from you. Is that fair?', 'Yes. A new boss should have new ideas.', 'Fair enough. I said things like that when I started too.', "I'd have put it differently.", "It's easy to talk in the first few weeks."],
  ] },
  // His team has a new boss: {name}, after {old}.
  new: { bond: [2, 1, 1, -1], lines: [
    ['{name} is the new boss at {team}. What do you expect?', "A good start together. I'll help wherever I can.", "Some new ideas. That's healthy for a team.", 'Ambition. I have plenty of it, so that should fit.', 'That they build this team around the right driver.'],
    ['{name} has taken over from {old} at {team}. What changes for you?', 'Very little. I drive as well as I can for whoever is in charge.', 'We have to get to know each other. That takes a few weeks.', 'I hope for a fresh wind. We could use it.', 'Everyone has to prove themselves again. I like my chances.'],
    ['What would you ask of {name}, your new boss at {team}?', 'Nothing special. I think it should start with trust.', 'To be clear with us. Then we can be clear back.', 'To aim high from the first day.', 'To give me what I need, and then let me get on with it.'],
  ] },
  // The boss is back: {name}, after {old} stood in.
  back: { bond: [2, 1, 1, -1], lines: [
    ['{name} is back in charge at {team}. How do you feel about that?', 'Good. It feels like the family is complete again.', 'It gives us some calm. We know each other.', 'Fine by me, as long as we move forward.', "I'd like to see what is different this time."],
  ] },
  // He handed the team over to {name}.
  handed: { bond: [0, 0, 0, 0], lines: [
    ["You've handed {team} over to {name}. How do you look back?", 'With pride, and with thanks to everyone who helped me.', 'It was time. {name} will do a good job.', 'I left it better than I found it.', 'People will see now how much work it was.'],
    ['{name} runs {team} now. What advice did you give them?', 'Look after the people, and the rest follows.', 'Take your time, and trust your own judgement.', "Don't change what works.", "Good luck. They'll need some."],
  ] },
  // He ran the team himself for a while. {name} does now.
  stood: { bond: [0, 0, 0, 0], lines: [
    ['You ran {team} yourself for a short time this season. What did you learn from it?', 'Respect. I look at every team boss differently now.', 'How much happens that a driver never sees.', 'That I can do it, if I ever have to.', 'That I make better decisions than people expected.'],
    ['Your time in charge of {team} was short. Would you do it again?', "Only if a team really needed me. It isn't about me.", "Maybe later. For now I'd rather drive.", 'Yes, with a bit more time. I had plans.', 'Yes. Give me a full season, and see what happens.'],
    ['Did running {team} make you a different driver?', "I'm more grateful. I know what goes into it now.", 'I ask better questions than I used to.', 'I see more than the others do. That helps me.', "I don't need a boss to tell me what to do. I've been one."],
  ] },
  // He moved from {old} to {team}.
  joined: { bond: [2, 1, 1, 0], lines: [
    ["You've moved from {old} to {team}. Why?", "It felt right. I'm thankful to {old} for everything.", 'I needed something new, and {team} had a clear plan.', 'Because I want to move forward, and I can do that here.', "Because {team} understood what I'm worth."],
    ['What do you say to {old} now that you drive for {team}?', "Thank you. I'll never forget what they did for me.", "No hard feelings. We'll have a coffee in the paddock.", 'Watch me. I still have a lot to show.', "That they'll see me in their mirrors, and then in front of them."],
    ["What did {team} offer that {old} didn't?", "I don't want to compare. Both are full of good people.", 'A role that suits me at this point.', "Ambition. That's what I was looking for.", 'Belief. It took them five minutes to see what others missed.'],
  ] },
  // He signed for {team}, without coming from another team.
  signed: { bond: [2, 1, 1, 0], lines: [
    ["You've signed for {team}. What made you say yes?", 'The people. They made me feel welcome straight away.', 'A good conversation and a clear plan.', 'The chance to show what I can do.', 'They wanted a driver who can make the difference. That was easy.'],
    ['What do you want to bring to {team}?', 'Good spirit, and clean races.', "Some calm, and points when they're there.", 'Pace. The rest comes with it.', "Results. That's what they signed me for."],
  ] },
  // His first contract in the league.
  rookie: { bond: [2, 1, 1, 0], lines: [
    ['Your first contract in this league, with {team}. What does it mean to you?', "A lot. I'm thankful that somebody gave me this chance.", "It's a big step. I want to learn quickly.", "It's a start. I plan to stay for a while.", 'It was a matter of time. Now the work begins.'],
    ["You're new here. Who are you looking forward to racing?", "Everyone. I've got a lot of respect for this grid.", 'The experienced ones. I can learn most from them.', "The quickest. That's how you find out where you are.", 'Whoever is in front. I want to know if they can handle pressure.'],
    ['What should people know about you before your first race for {team}?', 'That I race fairly, and that I can laugh about myself.', 'That I need a race or two, and that I learn fast.', "That I don't give up a place easily.", "My name. They'll hear it more often."],
  ] },
  // He drives for {old} now and goes to {team} next season.
  ahead: { bond: [1, 0, -1, -2], lines: [
    ["You've signed for {team} for next season. How do you finish this one with {old}?", 'By giving everything until the last lap. They deserve that.', 'Professionally. We all know how this works.', 'As well as I can, but my mind is on the next step.', "With results. Then they'll know what they're losing."],
    ['Why {team} next season, and not {old}?', 'It was a hard choice. I have only good things to say about {old}.', "I need a new challenge. It's nothing against anyone.", 'I think I can go further there.', 'Because {team} want to win as badly as I do.'],
  ] },
  // He runs {old} himself, and goes to drive for {team} next season.
  own: { bond: [0, 0, 0, 0], lines: [
    ["You run {old}, and you've signed to drive for {team} next season. Why?", "I learned a lot in my own car. It's time to learn from others.", "It's good to keep the two jobs apart.", 'As a driver I want to go as far as I can. {team} gives me that chance.', 'Because {team} want to win, and so do I.'],
    ["You're the boss of {old}, and you'll be driving for {team}. What did you tell your own team?", 'The truth, and my thanks. They deserve both.', 'That nothing changes this season.', 'That this is about my driving, nothing else.', 'That I expect them to make it hard for me on track.'],
  ] },
  // He stays with {team}.
  stays: { bond: [2, 1, 1, 0], lines: [
    ["You're staying with {team}. Was there ever any doubt?", 'Not for me. This is where I belong.', 'You always think about it, but it felt right to stay.', "I had to know that we're aiming for the same thing. We are.", 'There was interest. {team} made the best case.'],
    ['What do you want to achieve with {team} next season?', 'To give something back to the people who believed in me.', 'A step forward, for me and for the team.', 'To fight at the front. We have what we need.', "Everything. I didn't stay to finish tenth."],
  ] },
  // {team} let him go.
  dropped: { bond: [0, 0, 0, 0], lines: [
    ['{team} have let you go. How do you feel?', "I'm sad, but I'm thankful for my time there.", 'Disappointed. It happens, and you have to pick yourself up.', "I don't agree with it, and I'll show why.", "It's their loss. They'll find that out on track."],
    ['What is next for you after {team}?', "First I want to thank everyone there. Then I'll look around.", "I want to keep racing. We'll see what comes.", "I'm ready for the next team. I've got a lot left to show.", 'The phone is on. Whoever calls gets a driver with a point to prove.'],
  ] },
};
export function backQuestion(kind: keyof typeof BACK, team: string, said: string, seed: number, x: { name?: string; old?: string } = {}): Question {
  const b = BACK[kind], i = seed % b.lines.length, say = (t: string) => t.replace('{said}', said).replaceAll('{team}', team).replaceAll('{name}', x.name ?? '').replaceAll('{old}', x.old ?? ''), [ask, ...a] = b.lines[i];
  return { id: `back-${kind}${i ? `-${i + 1}` : ''}`, text: say(ask), answers: a.map((t, k) => ({ text: say(t), tone: [-2, -1, 1, 2][k] as Tone, ...(b.bond[k] ? { bond: b.bond[k] } : {}) })) };
}

/** From -100 to 100, in words. */
export function bondLabel(v: number): string { return v <= -60 ? 'At breaking point' : v <= -25 ? 'Strained' : v < 25 ? 'Steady' : v < 60 ? 'Good' : 'Rock solid'; }
