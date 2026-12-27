// The press pen: what a driver is asked after a round, what he can answer, and what his answers say about him.
// Rules and written lines only. A question is picked because something in the results makes it a fair one to ask, and it never claims more than the
// results show: they don't say why somebody retired or whose fault it was, so neither do we.
//
// Every answer has a tone from -2 (a true sportsman) to 2 (a full showman). A driver may put an answer in his own words, but it keeps the tone he picked.
export type Tone = -2 | -1 | 0 | 1 | 2;
export type Answer = { text: string; tone: Tone };
export type Question = { id: string; text: string; /** The driver the question is about, by key. He gets a chance to reply. */ rival?: string; answers: Answer[] };
const four = (a: string, b: string, c: string, d: string): Answer[] => [{ text: a, tone: -2 }, { text: b, tone: -1 }, { text: c, tone: 1 }, { text: d, tone: 2 }];

/** What the results say about one driver's round. */
export type Story = {
  track: string; next?: string; place: number | 'DNF'; /** His finish in the round before, if he raced it. */ before?: number | 'DNF';
  wins: number; podiums: number; /** Rounds in a row with a top ten, this one included. */ run: number; points: number; rounds: number; left: number;
  mate?: { key: string; name: string; ahead: boolean }; call?: { key: string; name: string; won: boolean | null; belt?: 'took' | 'kept' | 'lost' };
  /** The driver one place ahead of him in the championship. */ above?: { key: string; name: string; gap: number }; leads?: boolean;
};
const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
export const ordinal = (n: number) => ORD[n] ?? `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

/** Every question his round makes fair, the biggest story first. `topic` keeps the two he gets from being about the same thing. */
function pool(s: Story): (Question & { topic: string })[] {
  const out: (Question & { topic: string })[] = [], ask = (topic: string, id: string, text: string, answers: Answer[], rival?: string) => out.push({ topic, id, text, answers, ...(rival ? { rival } : {}) });
  const { place, before, track, call, mate, above } = s, p = place === 'DNF' ? 99 : place;
  if (call && call.won !== null) {
    const { name, key, belt } = call;
    if (belt === 'took') ask('call', 'belt-took', `You beat ${name} and took the belt. What now?`, four(`${name} pushed me all the way. I'll look after it.`, 'It means a lot. Now I have to keep it.', 'It looks better on me. Who wants to try?', 'Get used to seeing me with it. Form a queue.'), key);
    else if (belt === 'kept') ask('call', 'belt-kept', `${name} came for your belt and went home without it. Anything to add?`, four(`Respect to ${name} for stepping up. It was close.`, 'Another one done. Nobody makes it easy.', "They'll have to do better than that.", 'Next. Who else wants to be embarrassed?'), key);
    else if (belt === 'lost') ask('call', 'belt-lost', `The belt has gone to ${name}. How much does that hurt?`, four(`${name} deserved it. Congratulations.`, "It hurts, but that's racing. I'll be back for it.", "They're only borrowing it.", "Enjoy it while it lasts. I'm coming to collect."), key);
    else if (call.won) ask('call', 'call-won', `You had a call-out with ${name}, and you finished ahead. What do you say to them?`, four(`Good fight, ${name}. Same again any time.`, 'I did my talking on track.', 'I said I would. Nobody should be surprised.', `Somebody check on ${name}.`), key);
    else ask('call', 'call-lost', `${name} finished ahead of you in your call-out. What do you say to them?`, four(`Well driven, ${name}. You were better today.`, 'Fair result. I have work to do.', "Don't get comfortable. I want another go.", 'One race. Ask me again at the end of the season.'), key);
  }
  if (p === 1) s.wins === 1 ? ask('result', 'first-win', `Your first win of the season, at ${track}. Take us through it.`, four('This belongs to the whole team. I just drove it home.', "I've worked a long time for this one.", 'I always knew it was coming.', 'First of many. You might want to start engraving things.'))
    : ask('result', 'win', `Another win, this time at ${track}. Is anybody close to you right now?`, four('Everybody is close. That is what makes this league good.', 'We had a good day. Next week could be different.', "Close? I didn't see anyone.", "They're welcome to follow me and take notes."));
  else if (p <= 3) s.podiums === 1 ? ask('result', 'first-podium', `First podium of the season at ${track}. How does it feel up there?`, four('Amazing. Thank you to everyone in the team.', 'Good, but there were two steps of work left.', 'I could get used to the view.', 'It suits me. They should leave my name on it.'))
    : ask('result', 'podium', `${p === 2 ? 'Second' : 'Third'} at ${track}. Happy with that, or do you want more?`, four('Very happy. The ones ahead drove a great race.', "I'll take it. Good points for the team.", 'I came here to win, so no.', 'Tell the ones ahead to check their mirrors.'));
  else if (place === 'DNF') ask('result', 'dnf', `Your race at ${track} ended early. What do you tell your fans?`, four('Sorry to the team. We go again next time.', "That's racing. Some days don't go your way.", "I'm angry, and somebody else will pay for it next round.", 'The race lost its best driver. Sad day for everybody.'));
  else if (typeof before === 'number' && before - p >= 6) ask('result', 'climb', `From ${ordinal(before)} last time to ${ordinal(p)} at ${track}. What changed?`, four('The team worked really hard. All credit to them.', 'A lot of practice, and a clean race.', 'I woke up.', 'Nothing changed. You just started paying attention.'));
  else if (typeof before === 'number' && p - before >= 7) ask('result', 'drop', `${ordinal(before)[0].toUpperCase()}${ordinal(before).slice(1)} last time, ${ordinal(p)} at ${track}. What do you take from it?`, four("I wasn't quick enough. That one is on me.", 'A bad day. We learn and move on.', 'Write me off, please. I enjoy it.', 'I was being generous. It stops now.'));
  else if (p <= 10) ask('result', 'points', `${ordinal(p)[0].toUpperCase()}${ordinal(p).slice(1)} at ${track}, and in the points. Job done?`, four('Good points, and a clean fight with everyone around me.', 'Solid. We know where the next step is.', 'Points are for people who missed the podium. I want the podium.', 'I make this look easy, so people forget to clap.'));
  else ask('result', 'outside', `${ordinal(p)[0].toUpperCase()}${ordinal(p).slice(1)} at ${track}. What do you need to get into the points?`, four('More practice. The others are doing a better job.', 'A cleaner weekend. The pace is there.', "A bit of luck, and it's coming.", 'The points should be worried. I know where they live.'));
  if (mate) ask('mate', mate.ahead ? 'mate-ahead' : 'mate-behind', mate.ahead ? `You finished ahead of ${mate.name} this time. Who is the number one driver in this team?` : `${mate.name} finished ahead of you this time. Who is the number one driver in this team?`,
    mate.ahead ? four("There isn't one. We push each other.", `Ask me when we have both had a good day. ${mate.name} is quick.`, 'Look at the results.', `Me. ${mate.name} can have the good parking space.`) : four(`${mate.name} did the better job, simple as that.`, 'We both score for the same team.', 'Me. This was one race.', `I let ${mate.name} have one. Good for morale.`), mate.key);
  if (s.leads && s.left > 0) ask('title', 'leads', 'You lead the championship. Can anybody stop you?', four("Of course they can. There's a long way to go.", 'I look at the next race, not the table.', 'They can try.', "Only the calendar. It keeps making me wait for the trophy."));
  else if (above && above.gap > 0 && above.gap <= 25 && s.left > 0) ask('title', 'above', `${above.name} is right ahead of you in the championship. Can you catch them?`, four(`${above.name} has been excellent. I'd be proud to get close.`, 'It is possible, if we stay consistent.', 'Yes. Next question.', `${above.name} should enjoy the view. I'm moving in.`), above.key);
  if (s.run >= 4) ask('form', 'run', `That is ${s.run} top tens in a row. What is the secret?`, four('A great team, and rivals who race fairly.', 'Finishing. It sounds simple, and it works.', 'Being quick. More people should try it.', "If I told you, they'd all do it. No they wouldn't."));
  if (s.rounds >= 3 && s.points === 0) ask('form', 'no-points', 'Still waiting for your first points. What keeps you going?', four("I love racing with this group. The points will come.", "I'm learning every week.", 'Everybody loves a comeback.', "I'm saving them all for one big day."));
  if (s.next) ask('next', 'next', `${s.next} is next. What should people expect from you?`, four('A clean race, and respect for everyone out there.', "Hard work. We'll see where it puts us.", 'Overtakes. Bring popcorn.', 'A show. Set an alarm.'));
  ask('season', 'season', 'If somebody made a film about your season so far, what would it be called?', four('The Team Behind Me', 'Learning the Hard Way', 'Coming Through', 'Main Character'));
  return out;
}
/** His two questions. A driver isn't asked the same thing two rounds running if there is anything else to ask. */
export function questions(s: Story, lately: string[] = [], n = 2): Question[] {
  const all = pool(s), fresh = [...all.filter((q) => !lately.includes(q.id)), ...all.filter((q) => lately.includes(q.id))], out: typeof all = [];
  for (const q of fresh) if (out.length < n && !out.some((o) => o.topic === q.topic)) out.push(q);
  return out.map(({ topic, ...q }) => q);
}
/** What a driver who was named may say back. */
export const REPLIES: Answer[] = four('Kind words. Thank you, and see you on track.', "I'll let my driving answer that.", 'Big talk. I hope the driving is as good.', 'Who said that? Sorry, I only listen to people ahead of me.');
/** What goes with a call-out, and with taking one. */
export const CHALLENGE: Answer[] = four("I'd love a proper, clean fight with you.", "Let's see which of us is quicker.", 'I think I have the beating of you. Prove me wrong.', "Bring tissues. I'm coming for you.");
export const ACCEPT: Answer[] = four('It would be an honour. May the best driver win.', "You're on.", 'You picked the wrong driver.', "Finally, somebody who enjoys losing.");

/** One number from -100 (sportsman) to 100 (showman). What he said last counts most, so a driver can change. */
export const shift = (v: number, tone: Tone) => Math.max(-100, Math.min(100, Math.round((v + (tone * 50 - v) * 0.25) * 10) / 10));
export const moodOf = (tones: Tone[]) => tones.reduce(shift, 0);
export function label(v: number): string { return v <= -45 ? 'True sportsman' : v <= -15 ? 'Sportsman' : v < 15 ? 'Straight talker' : v < 45 ? 'Showman' : 'Full showman'; }

/** One line of plain words. No links, no pings, no tricks with invisible characters. */
export function tidy(s: unknown, most: number): string {
  return String(s ?? '').normalize('NFKC').replace(/[\u0000-\u001f\u007f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, ' ').replace(/https?:\S+|\b(?:www\.|discord\.gg)\S+/gi, '').replace(/[<>@#*_`~|\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, most).trim();
}
