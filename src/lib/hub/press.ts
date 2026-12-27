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

/**
 * Every question his round makes fair, the biggest story first. `topic` keeps the two he gets from being about the same thing.
 * The answers are what a driver with some media training would say into a microphone. A showman is sure of himself and lets people know it; he doesn't tell jokes.
 */
function pool(s: Story): (Question & { topic: string })[] {
  const out: (Question & { topic: string })[] = [], ask = (topic: string, id: string, text: string, answers: Answer[], rival?: string) => out.push({ topic, id, text, answers, ...(rival ? { rival } : {}) });
  const { place, before, track, call, mate, above } = s, p = place === 'DNF' ? 99 : place, big = (n: number) => `${ordinal(n)[0].toUpperCase()}${ordinal(n).slice(1)}`;
  if (call && call.won !== null) {
    const { name, key, belt } = call;
    if (belt === 'took') ask('call', 'belt-took', `You beat ${name} and took the belt. How does that feel?`, four(`Credit to ${name}, who drove really well. I'm just happy it came our way.`, "It's a nice one to have. The hard part is keeping it.", "I felt I had the pace all weekend, so I'm not surprised.", "I said I'd win it, and I did. Now everyone knows who they have to beat."), key);
    else if (belt === 'kept') ask('call', 'belt-kept', `${name} came for your belt and you kept it. How close was it?`, four(`${name} pushed me hard and made me work for it. A lot of respect.`, "Happy to keep it. It doesn't get any easier.", 'I was confident going in, and I think that showed.', "A lot of people want it. I haven't seen anyone who can take it yet."), key);
    else if (belt === 'lost') ask('call', 'belt-lost', `The belt has gone to ${name}. How do you feel about that?`, four(`${name} was the better driver today and deserves it. Congratulations.`, "It hurts, but we'll look at what went wrong and come back.", "I'd like a rematch soon. I know I'm quicker than that.", `It's only on loan. ${name} knows I'll be back for it.`), key);
    else if (call.won) ask('call', 'call-won', `You finished ahead of ${name} in your call-out. What did you make of it?`, four(`It was a good fight. ${name} is very tough to beat.`, "I'm pleased with that one. We did our homework.", "I was sure of my pace before the race, and that's how it went.", `I told everyone what would happen. ${name} might think twice next time.`), key);
    else ask('call', 'call-lost', `${name} finished ahead of you in your call-out. What did you make of it?`, four(`${name} did a better job today. Fair play.`, "We weren't quick enough. We'll go away and work on it.", "I don't think that showed our real pace. I'd like to go again.", "They can enjoy it, because I won't let it happen twice."), key);
  }
  if (p === 1) s.wins === 1 ? ask('result', 'first-win', `Your first win of the season, at ${track}. What does it mean to you?`, four('This is for the whole team. They never stopped believing in me.', "It's been a long time coming. I'm really proud of today.", 'I knew we could do this. Today we showed it.', 'I came here to win races, and now people can see why.'))
    : ask('result', 'win', `Another win, this time at ${track}. Can anyone stop you at the moment?`, four("It's much closer than it looks. Everyone behind me is pushing hard.", 'We had a good day, but we take it one race at a time.', "When we get everything right, we're very hard to beat.", "Right now, I don't think so. Anyone who wants to win has to get past me."));
  else if (p <= 3) s.podiums === 1 ? ask('result', 'first-podium', `Your first podium of the season, at ${track}. How does it feel?`, four("It's a great feeling, and it's down to everyone in the team.", "Very happy, but there's still more to find.", 'We belong up here. I hope people start to see that.', "It's where I should be every week. This is only the start."))
    : ask('result', 'podium', `${big(p)} at ${track}. Are you happy with that?`, four('Really happy. The ones ahead were just better today.', "Good points for the championship, so I'll take it.", "I'm a bit disappointed, to be honest. I think we had the pace to win.", "I'm not here for podiums. I'm here to win."));
  else if (place === 'DNF') ask('result', 'dnf', `Your race at ${track} ended early. How are you feeling?`, four("I'm sorry for the team. They deserved a better result.", "That's racing. We reset and we go again.", "It's frustrating, because I think we had a lot more to show.", 'I think a few people were relieved to see me out of it.'));
  else if (typeof before === 'number' && before - p >= 6) ask('result', 'climb', `From ${ordinal(before)} last time to ${ordinal(p)} at ${track}. What changed?`, four('The team did a brilliant job. I just had to drive it.', 'We put in a lot of work after the last one, and it paid off.', 'Not much. This is where we should have been all along.', 'People were quick to write me off. I hope they were watching today.'));
  else if (typeof before === 'number' && p - before >= 7) ask('result', 'drop', `${big(before)} last time, ${ordinal(p)} at ${track}. What do you take from today?`, four("That one's on me. I owe the team a better race.", "A difficult day. We'll look at it and move on.", "One bad race doesn't change what we can do.", "People can write me off if they like. I'll answer them on track."));
  else if (p <= 10) ask('result', 'points', `${big(p)} at ${track}, and in the points. Are you satisfied?`, four('Yes. Good points, and clean racing with everyone around me.', "We'll take it. There's still a step to find.", "It's a decent result, but I know I can do better than that.", `Points are nice, but I'm not here to finish ${ordinal(p)}. I should be at the front.`));
  else ask('result', 'outside', `${big(p)} at ${track}. What do you need to get into the points?`, four("The others are doing a better job, so it's up to me to improve.", "A cleaner weekend. The pace isn't far away.", "We're quicker than the result shows. It will come.", "Not much. Give me one clean race and I'll be in there."));
  if (mate) ask('mate', mate.ahead ? 'mate-ahead' : 'mate-behind', mate.ahead ? `You finished ahead of ${mate.name} this time. Who leads this team?` : `${mate.name} finished ahead of you this time. Who leads this team?`,
    mate.ahead ? four(`We don't look at it like that. ${mate.name} helps me as much as I help them.`, `${mate.name} is very quick. Today it just went my way.`, "I'll let the results speak for themselves.", 'I think everyone can see who is leading this team.') : four(`${mate.name} did a great job today, and that's good for all of us.`, "We both want the team to score. I'll be closer next time.", 'It was one race. Over a season, I back myself.', "Today doesn't change anything. I know who the quicker driver is."), mate.key);
  if (s.leads && s.left > 0) ask('title', 'leads', 'You lead the championship. How confident are you?', four("There's a long way to go, and there are a lot of good drivers behind me.", 'I try not to look at the table. We focus on the next race.', "We're in front for a reason. I like our chances.", "It's mine to lose, and I don't plan on losing it."));
  else if (above && above.gap > 0 && above.gap <= 25 && s.left > 0) ask('title', 'above', `${above.name} is right ahead of you in the championship. Can you catch them?`, four(`${above.name} is having a great season. It will take my best to get there.`, "It's possible, if we stay consistent.", 'Yes, I think we have the pace to do it.', `I will. ${above.name} should be checking the mirrors.`), above.key);
  if (s.run >= 4) ask('form', 'run', `That is ${s.run} top tens in a row. What is behind it?`, four('A great team behind me, and fair racing around me.', "Keeping it clean. You can't score if you don't finish.", "I'm driving really well at the moment, and I know it.", "There's no secret. I'm one of the best drivers out there."));
  if (s.rounds >= 3 && s.points === 0) ask('form', 'no-points', "You're still waiting for your first points. What keeps you going?", four("I enjoy racing with this group, and I'm learning from all of them.", 'We keep working. The result will come.', "I know what I can do. It's only a matter of time.", "When it comes, it won't be a single point. People will remember it."));
  if (s.next) ask('next', 'next', `${s.next} is next. What can we expect from you there?`, four('A clean race, and hopefully a good fight with everyone.', "We'll prepare well and see where that puts us.", "We're going there to fight at the front.", "I'd keep an eye on me if I were you. I'm going there to win."));
  ask('season', 'season', 'How would you sum up your season so far?', four("I'm grateful. The team has given me everything I need.", "Ups and downs, but we're moving in the right direction.", "I think I've shown what I can do.", "I've surprised a lot of people. I haven't surprised myself."));
  return out;
}
/** His two questions. A driver isn't asked the same thing two rounds running if there is anything else to ask. */
export function questions(s: Story, lately: string[] = [], n = 2): Question[] {
  const all = pool(s), fresh = [...all.filter((q) => !lately.includes(q.id)), ...all.filter((q) => lately.includes(q.id))], out: typeof all = [];
  for (const q of fresh) if (out.length < n && !out.some((o) => o.topic === q.topic)) out.push(q);
  return out.map(({ topic, ...q }) => q);
}
/** What a driver who was named may say back. */
export const REPLIES: Answer[] = four("I have a lot of respect for them. Let's keep it on the track.", "Everyone is entitled to an opinion. I'm focused on my own race.", "I'll give my answer on track.", "If they're talking about me, I must be doing something right.");
/** What goes with a call-out, and with taking one. */
export const CHALLENGE: Answer[] = four("I have a lot of respect for you. Let's have a good, clean fight.", "I think we're closely matched. Let's find out.", "I believe I'm quicker than you, and I'd like to show it.", "I'm going to beat you, and I want people to know it beforehand.");
export const ACCEPT: Answer[] = four('Thanks for asking. May the best driver win.', 'Sounds good. See you out there.', "Happy to. I don't plan on losing.", 'You should have picked somebody else.');

/** One number from -100 (sportsman) to 100 (showman). What he said last counts most, so a driver can change. */
export const shift = (v: number, tone: Tone) => Math.max(-100, Math.min(100, Math.round((v + (tone * 50 - v) * 0.25) * 10) / 10));
export const moodOf = (tones: Tone[]) => tones.reduce(shift, 0);
export function label(v: number): string { return v <= -45 ? 'True sportsman' : v <= -15 ? 'Sportsman' : v < 15 ? 'Straight talker' : v < 45 ? 'Showman' : 'Full showman'; }

/** One line of plain words. No links, no pings, no tricks with invisible characters. */
export function tidy(s: unknown, most: number): string {
  return String(s ?? '').normalize('NFKC').replace(/[\u0000-\u001f\u007f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, ' ').replace(/https?:\S+|\b(?:www\.|discord\.gg)\S+/gi, '').replace(/[<>@#*_`~|\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, most).trim();
}
