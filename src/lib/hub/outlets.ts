// The press of the paddock. Six outlets, made up by the league, that pass on what drivers and team bosses said. Their own lines are all in this file.
//
// What a line may say: which race, who, and what the outlet itself does. The joke is always on the outlet. It never says how somebody said something,
// never how a race went for somebody it didn't go well for, and never why anything happened. No numbers, no dashes, and "they" for everybody.
//
// {name} is whoever speaks, {about} who it is about; {Name} and {About} start a sentence. {Boss} only fits when the boss has a name.
// {team} {old} {track} {league} {place} {day} speak for themselves; {Place} starts a sentence. {next} is " for next season", or nothing.
// {a} and {b}: in a call-out the challenger and the other one, once it is settled the winner and the other one.
//
// The outlets take turns, so nothing here may be moved or removed: old posts would change. Add a line at the end of a list with the day it came in,
// like { by: 'ccb', say: '...', since: '2027-02-01' }, and only posts from that day on can get it.
import type { Kind } from './desk';

export type OutletId = 'ccb' | 'sports' | 'proving' | 'silly' | 'purple' | 'wheelnut';
export type Outlet = { name: string; handle: string; is: string; about: string; /** 48 by 48, on a slanted plate. */ mark: string };
const plate = (c: string) => `<path d="M6 0h42l-6 48H0z" fill="${c}"/>`;
export const OUTLETS: Record<OutletId, Outlet> = {
  ccb: { name: 'CCB News', handle: '@ccbnews', is: 'The serious ones. Somebody has to be.', about: 'Everything that matters, in as few words as possible.', mark: `${plate('#fff')}<path d="M4.900 9H47l-3.900 31H1z"/><text x="24" y="35" fill="#fff" textLength="34" lengthAdjust="spacingAndGlyphs" style="font-size:29px">CCB</text><path d="M1 40h42l-1 8H0z" fill="#f00"/>` },
  sports: { name: 'AFO Sports', handle: '@afosports', is: 'Every race, every Saturday, one microphone.', about: 'Race nights, call-outs and belts.', mark: `${plate('#f00')}<text x="25" y="28" fill="#fff" textLength="35" lengthAdjust="spacingAndGlyphs" transform="skewX(-7) translate(3.500)" style="font-size:28px">AFO</text><path d="M4 33h27l-.7 4.500H3.500zM35 33h7l-.6 4.500h-7zM3 41h13l-.6 4H2.500zM20 41h20.500l-.5 4H19.500z"/>` },
  proving: { name: 'Proving Grounds', handle: '@provinggrounds', is: 'All League 2, all the time.', about: 'Everything from League 2, and nothing else.', mark: `${plate('#00ffb7')}<path d="M10.500 24 24 11.500 37.500 24M9 38.500 22.500 26 36 38.500" fill="none" stroke="#000" stroke-width="7"/>` },
  silly: { name: 'The Silly Season', handle: '@sillyseason', is: 'Seats, signatures and rumours.', about: 'Who goes where, who stays, and who might.', mark: `${plate('#ff8a00')}<path d="M9 16h20V8l12 11.500L29 31v-8H9z"/><path d="M39 33H21v-6L8 36l13 9v-6h18z" fill="#fff"/>` },
  purple: { name: 'Purple Sector', handle: '@purplesector', is: "We did the maths so you don't have to.", about: 'Points, tables, targets and a very big spreadsheet.', mark: `${plate('#a64dff')}<path d="M8 30h8l-1 11H7zM19.500 21h8.500l-2 20h-8.500zM32 9h9l-4 32h-8.500z"/><path d="m8 22 11-9 8 2L36 5" fill="none" stroke="#fff" stroke-width="3.500"/>` },
  wheelnut: { name: 'Loose Wheelnut', handle: '@loosewheelnut', is: "If it rattles, we've heard it.", about: 'The lighter side. The joke is on them.', mark: `${plate('#ff6ab0')}<g transform="rotate(12 24 24)"><path d="m24 4.500 17 9.700v19.600L24 43.500 7 33.800V14.200z"/><circle cx="24" cy="31" r="5.500" fill="#ff6ab0"/><circle cx="17" cy="19" r="4.700" fill="#fff"/><circle cx="31" cy="19" r="4.700" fill="#fff"/></g><circle cx="19.500" cy="17.800" r="2"/><circle cx="33" cy="21.200" r="2"/>` },
};
export const MADE_UP = 'The outlets are made up by the league. The quotes are real.';

/** Everything that isn't said by somebody. */
export type News = 'call-on' | 'call-won' | 'call-level' | 'belt-took' | 'belt-kept' | 'rumour' | 'rumour-talks' | 'rumour-denied' | 'rumour-ended' | 'rumour-cold' | 'rumour-done' | 'open' | 'signed' | 'moved' | 'ahead' | 'deal-stays' | 'parted' | 'chief' | 'chief-after' | 'chief-back';
export type Line = { by: OutletId; say: string; since?: string };
const l = (t: TemplateStringsArray): Line[] => t[0].trim().split('\n').map((x) => { const [, by, say] = /^\s*(\w+):\s+(.+?)\s*$/.exec(x)!; return { by: by as OutletId, say }; });
/** Loose Wheelnut stays away from these. */
export const SERIOUS: (Kind | News)[] = ['quiet', 'left', 'beaten', 'broken', 'boss-left', 'promise', 'parted', 'rumour-ended', 'call-won', 'belt-took'];

export const LINES: Record<Kind | News, Line[]> = {
  // ---------- After a race ----------
  win: l`
    sports: {Name} won at {track}. We had one microphone and a lot of questions.
    ccb: {Name} won at {track}. This is what they told the press.
    proving: A League 2 win for {name} at {track}. We would have put it on our front page, but this is our front page.
    purple: First place at {track}: {name}. The other numbers can wait a minute.
    wheelnut: We asked for an hour with the winner at {track}. We got one answer, and here it is.
    sports: A win at {track} for {name}. Straight over to them.
    silly: No rumours today. {Name} won at {track}, and that's official.`,
  podium: l`
    sports: On the podium at {track}, and now on AFO Sports: {name}.
    ccb: {Name} finished on the podium at {track}, and spoke to the press afterwards.
    proving: A League 2 podium for {name} at {track}. You heard it here, because we're always here.
    purple: Top three at {track}. We checked it twice, because we like checking. Over to {name}.
    wheelnut: We waited at the bottom of the podium at {track} until {name} came down.
    ccb: A podium at {track} for {name}, who had time for one question.`,
  points: l`
    sports: Points at {track} for {name}. We'll let them tell it.
    ccb: {Name} finished in the points at {track}. We had a question for them.
    proving: In the points at {track}: {name}. Of course we had a question.
    purple: {Name} is in the top ten on our {track} sheet. This goes in the notes column.
    wheelnut: {Name} brought points home from {track}. We brought a microphone and forgot the batteries, so we wrote it down.
    sports: Top ten at {track}, and time for a quick word with {name}.
    silly: Nobody is changing seats in this one. {Name} scored points at {track}, and we asked about it.
    purple: Points for {name} at {track}. We've added them up, and now we'd like to hear about them.
    ccb: Points at {track} for {name}, and one question from us.`,
  up: l`
    purple: The line on our chart goes up for {name} at {track}. We like it when it does that.
    ccb: A step forward for {name} at {track}. Here is what they said.
    sports: {Name} moved up at {track}. We asked about it.
    proving: Things went the right way for {name} at {track}. We asked about it, of course.
    wheelnut: Our notes for {track} had {name} in pencil. We've gone over it in pen.
    silly: Moving up, and for once we don't mean a contract. {Name}, after {track}.`,
  quiet: l`
    ccb: {Name} spoke to the press after {track}.
    sports: {Name}, after {track}, in their own words.
    proving: {Name} made time for us after {track}. Thank you for that.
    purple: No numbers from us this time. Just {name}, after {track}.
    ccb: One question for {name} after {track}, and one answer.
    silly: We usually ask about contracts. This time we asked {name} about {track}.
    sports: After {track}, {name} stopped to talk to us.
    proving: We asked {name} a question after {track}. This is the answer, all of it.
    ccb: {Name} answered a question from the press.
    purple: We closed the sheet and asked {name} instead.
    sports: A moment with {name}.`,
  after: l`
    sports: The engines are off and the microphone is on. {Name}, after {track}.
    wheelnut: Everyone else was packing up at {track}. We were asking {name} things.
    ccb: {Name} took a question from the press after {track}.
    purple: One question, one answer, no decimals. {Name}, after {track}.
    proving: League 2 has something to say. Here's {name}, after {track}.
    sports: {Name} stopped at our microphone after {track}.
    wheelnut: We hung around after {track} until somebody talked to us. It was {name}.
    ccb: We asked {name} one thing after {track}. This is the whole answer.
    silly: We went to {track} for the gossip. {Name} gave us a proper answer instead.
    purple: The {track} sheet is full, so {name} gets a line of their own.`,
  call: l`
    sports: {Name} and {about} had a call-out at {track}. We asked {name} about it.
    ccb: The call-out at {track} is settled. {Name} answered a question about it.
    wheelnut: We bought popcorn for {name} against {about}. We still have some, so we stayed for the interview.
    purple: {Name}, {about}, one call-out, one result. And now one answer.
    proving: Two League 2 names, one call-out: {name} and {about}. We asked {name} about it.
    sports: The call-out with {about} is done. {Name} came straight to our microphone.
    silly: A deal is a deal, and so is a call-out. {Name} on racing {about} at {track}.
    ccb: {Name} spoke to the press about the call-out with {about}.`,
  beaten: l`
    ccb: The call-out at {track} is settled. {Name} answered a question about it.
    sports: {Name} raced {about} at {track}, and came to talk to us afterwards.
    purple: The call-out is in our sheet. This part belongs next to it: {name}, after {track}.
    proving: {Name} took on {about} in a call-out, and took our question as well.
    ccb: {Name} spoke to the press about the call-out with {about}.
    silly: It takes two for a call-out. We asked {name} about theirs with {about}.`,
  belt: l`
    sports: {Name} holds the {league} belt. Naturally, we asked about the belt.
    wheelnut: We wanted to ask {name} if we could try the belt on. We asked a proper question instead.
    ccb: {Name} holds the {league} belt, and was asked about it.
    proving: The League 2 belt is with {name}. We asked how it's getting on.`,
  about: l`
    sports: The question was about {about}. The answer is from {name}.
    ccb: We asked {name} about {about}.
    wheelnut: We brought up {about}. {Name} took it from there.
    proving: {Name} got a question about {about}. In League 2 everybody knows everybody.
    purple: We put two names next to each other, {name} and {about}, and asked one of them about it.
    silly: We only wanted to know one thing from {name}, and it was about {about}.
    ccb: {Name} answered a question about {about}.
    sports: Two names from {track}, {name} and {about}. We caught up with {name}.
    wheelnut: We had {about} written on our hand, so that's who we asked {name} about.
    purple: {About} is next to {name} in our notes. That's how we got to this question.`,
  leader: l`
    ccb: {Name} came out of {track} leading {league}. The questions come with the job.
    purple: Top of our {league} sheet after {track}: {name}. We asked about the view.
    sports: First in {league} after {track}, and first on our list to talk to: {name}.
    wheelnut: The leader in {league} is {name}. We queued behind the serious ones and got our turn.`,
  champion: l`
    ccb: {Name} is the {league} champion. We asked for a few words.
    sports: The {league} champion is {name}. The microphone is theirs.
    purple: The sums are done. {Name} is the {league} champion.`,
  // ---------- Seats ----------
  linked: l`
    silly: There's a rumour with {name} in it, so we asked. That's the whole job.
    ccb: {Name} has been linked with a move, and was asked about it.
    wheelnut: You've read the rumour. We asked {name}.
    sports: Everyone was talking about {name}, so we talked to {name}.`,
  future: l`
    silly: Next season came up. It always does when we hold the microphone. Here's {name}.
    ccb: {Name} was asked about next season.
    wheelnut: We tried small talk first. Then we asked {name} about next season.
    sports: This season isn't over, but we asked {name} about the next one anyway.`,
  next: l`
    sports: The next round is on its way, so we asked {name} to look ahead.
    purple: Our own notes on the next round run to six pages. We asked {name} instead.
    wheelnut: We can't see the future. We asked {name} about it anyway.
    ccb: {Name} was asked to look ahead.
    proving: Looking ahead with {name}. We've already cleared our Saturday.
    silly: What comes next? For once we mean the next race. {Name} knows more than we do.`,
  joined: l`
    silly: {Name} drives for {team} now. We had questions. We always have questions.
    ccb: {Name} is new at {team}, and spoke to the press.
    sports: New colours for {name} at {team}, and new questions from us.
    proving: {team} have somebody new. We asked {name} about it.
    wheelnut: {Name} is new at {team}. We're not new, but we still can't find the door.`,
  stays: l`
    silly: {Name} is staying at {team}. We put the removal van back in the garage and asked about it.
    ccb: {Name} has a new deal with {team}, and was asked about it.
    sports: {Name} and {team}, still together. We asked {name} about it.`,
  left: l`
    ccb: {Name} is no longer with {team}, and took a question about it.
    silly: {Name} and {team} have gone separate ways. We asked {name} about it, and this is the full answer.
    sports: {Name} has left {team}, and made time to talk to us.`,
  top: l`
    ccb: There has been a change at the top of {team}. We asked {name} about it.
    wheelnut: Somebody changed the name on the office door at {team}. We asked {name} about it.
    silly: Even team bosses come and go. {Name}, on the change at {team}.`,
  ran: l`
    ccb: {Name} knows what it is to run {team}. We asked about it.
    wheelnut: There was a time when {name} had the keys to {team}. We asked about it.
    silly: From the office at {team} back to the cockpit. We asked {name} about it.`,
  heard: l`
    ccb: {Name} was asked about something the boss of {team} said.
    sports: The boss of {team} spoke, and then we asked {name}.
    purple: Two sides to every story. This one is from {name}, at {team}.`,
  word: l`
    ccb: {Name} answered a question from the press.
    sports: A quick word with {name}.
    wheelnut: We had a question, and we found {name}. It worked out.
    purple: One question for {name}. No sheet, for once.
    silly: We knocked on a few doors in the paddock. {Name} opened.
    proving: {Name} had a moment for us, so we had a question.`,
  // ---------- Team bosses ----------
  boss: l`
    ccb: {Name} took a question about {team}.
    sports: From the pit wall to our microphone: {name}.
    purple: We asked {name} about {team}. There is a version with graphs, but nobody asked for it.
    wheelnut: The office door at {team} was open, so we walked in with a question.
    proving: {Boss} runs {team}, and made time for us. We asked how it looks from there.
    silly: We went to {team} for the gossip, and left with an answer from {name}.
    ccb: {Name} spoke to the press on behalf of {team}.
    sports: A word from the top at {team}.`,
  'boss-new': l`
    ccb: {Boss} is in charge of {team}. We asked about the job.
    silly: We went to see who is in charge at {team}. It's {boss}, and we had questions.
    sports: {Boss} runs {team}. We asked what everybody wants to know.
    ccb: {Name} was asked about running {team}.
    wheelnut: We went to {team} to say hello to {boss}. We also brought a question.`,
  'boss-signed': l`
    silly: {team} have done a deal with {about}. We asked {name} about it.
    ccb: {Name} was asked about {about}, who has signed with {team}.
    sports: {About} signs with {team}. {Name} takes the questions.
    purple: {About} has a deal with {team}. We've filled in the line-up, and asked {name} for the story.`,
  'boss-left': l`
    ccb: {About} is no longer with {team}. {Name} was asked about it.
    silly: {team} and {about} have gone separate ways. We asked {name}.
    sports: {About} has left {team}. {Name} took our question.`,
  'boss-about': l`
    wheelnut: We said {about}. {Name} said this.
    ccb: {Name} was asked about {about}.
    silly: Our question to {team} was about {about}. This is the answer.
    sports: One question for {name}, and it was about {about}.
    purple: The boss of {team} on {about}. We've filed it under both names.
    ccb: We asked {name} of {team} about {about}.`,
  'team-good': l`
    sports: A good day for {team} at {track}. We asked {name} about it.
    ccb: {team} did well at {track}. {Name} spoke to the press.
    purple: {team} had a good day at {track}, and we have the sheet to prove it. Here's {name}.
    proving: {team} at {track}: that was a good one. We asked {name} about it.
    wheelnut: There was music at {team} after {track}. We followed it, and found {name}.`,
  promise: l`
    ccb: {Name} has said in public that {about} keeps their seat at {team}. We have kept a copy.
    silly: A public promise from {team}: {about} keeps their seat. We keep these in a special folder.`,
  broken: l`
    ccb: {Name} said in public that {about} would keep their seat. On {day}, {team} let them go.
    silly: What {name} said about {about} is below. On {day}, {team} let them go. Both are on the record.`,
  looking: l`
    silly: {team} are looking for a driver for next season. Please form an orderly queue.
    ccb: {team} are looking for a driver for next season. {Name} answered our question about it.
    wheelnut: There's an empty seat at {team} next season. We measured it. We don't fit.
    sports: A seat at {team} next season? We asked {name}, and there is one.`,
  target: l`
    purple: {team} have a target: {place} in the constructors' championship. It's on our wall now, in pen.
    ccb: {team} are aiming for {place} in the constructors' championship. {Name} spoke to the press.
    sports: {Place} in the constructors' championship: that's what {team} are racing for.`,
  // ---------- Call-outs and belts ----------
  'call-on': l`
    sports: {a} against {b} at {track}. Whoever finishes ahead wins.
    ccb: {b} has accepted a call-out from {a} for {track}.
    wheelnut: {a} called out {b} for {track}, and {b} said yes. We've moved our chairs closer.
    proving: A League 2 call-out: {a} against {b}, at {track}. We would cancel our plans, but this was our plan.
    purple: {a} against {b} at {track}. We've made a column for each of them.
    silly: Signed and sealed: {a} against {b}, at {track}. It's our favourite kind of deal.`,
  'call-won': l`
    sports: {a} finished ahead of {b} at {track}, and wins the call-out.
    ccb: The call-out at {track} goes to {a}, ahead of {b}.
    purple: {a} ahead of {b} at {track}. That settles the call-out, and our sheet is up to date.
    proving: {a} wins the call-out with {b} at {track}. Thank you both, from everyone at League 2.`,
  'call-level': l`
    purple: {a} and {b} finished level at {track}. We checked. Then we checked again.
    ccb: The call-out between {a} and {b} at {track} ended level.`,
  'belt-took': l`
    sports: {a} has the {league} belt, after a call-out with {b} at {track}.
    ccb: {a} won the {league} belt at {track}, in a call-out with {b}.
    proving: The League 2 belt goes to {a}, after a call-out with {b} at {track}.`,
  'belt-kept': l`
    sports: {a} keeps the {league} belt after a call-out with {b} at {track}.
    purple: {a} put the {league} belt on the line at {track}, and takes it home again.
    ccb: The {league} belt stays with {a}, after a call-out with {b} at {track}.`,
  // ---------- Rumours, offers and moves ----------
  rumour: l`
    silly: {name} has been linked with {team}{next}. The team have not answered yet.
    wheelnut: {name} and {team}, in the same sentence. We just pass it on. The answer has to come from the team.
    ccb: {name} has been linked with {team}{next}. We are waiting for the team.
    sports: {name} to {team}{next}? That's the question. The team have the answer.`,
  'rumour-talks': l`
    silly: {team} want to talk to {name}. We've put the kettle on.
    ccb: {team} say they are in talks with {name}.`,
  'rumour-denied': l`
    ccb: {team} say there's nothing in the rumour about {name}.
    wheelnut: {team} say there's nothing in it. We've put the folder back on the shelf.`,
  'rumour-ended': l`
    ccb: The talks between {name} and {team} are over.
    silly: {name} and {team} have talked, and that's where it ends. We've washed the cups.`,
  'rumour-cold': l`
    silly: It has gone quiet around {name} and {team}.
    ccb: There is no more news about {name} and {team}.`,
  'rumour-done': l`
    silly: It was a rumour, and now it's a contract. {name} has signed with {team}.
    ccb: {name} has signed with {team}. The rumour was right.`,
  open: l`
    silly: {name} is open to offers{next}. Team bosses, you know where to look.
    ccb: {name} has told everyone they are open to offers{next}.
    sports: Open to offers{next}: {name}. Over to the team bosses.`,
  signed: l`
    silly: {name} has signed for {team}. We watched the ink dry, and it did.
    ccb: {team} have signed {name}.
    sports: New at {team}: {name}.
    proving: {team} have signed {name}. League 2 keeps getting better, and we're not biased at all.
    wheelnut: There's a new name on a parking space at {team}: {name}.
    silly: Signed: {name}, with {team}. Next, please.
    purple: {name} goes into our {team} column. We had to make it wider.
    sports: {name} drives for {team} now. We'll be at the first race with a microphone.
    ccb: {name} joins {team}.`,
  moved: l`
    silly: {name} goes from {old} to {team}. We've redrawn the map.
    ccb: {name} has moved from {old} to {team}.
    sports: From {old} to {team}: {name} changes colours.
    purple: Cut from {old}, paste at {team}. {name} has moved, and our sheet moves along.`,
  ahead: l`
    silly: {name} drives for {team} next season. It's signed, so we can stop whispering.
    ccb: {team} have signed {name} for next season.
    sports: One for next season already: {name}, with {team}.`,
  'deal-stays': l`
    silly: {name} stays with {team}. No drama here. We'll try next door.
    ccb: {name} has a new deal with {team}.
    sports: {name} and {team} carry on together.`,
  parted: l`
    ccb: {name} and {team} have gone separate ways.
    silly: {name} is no longer with {team}. Good luck to both.`,
  chief: l`
    ccb: {name} is the new boss of {team}.
    silly: New name on the office door at {team}: {name}.`,
  'chief-after': l`
    ccb: {name} is the new boss of {team}, taking over from {old}.
    silly: New keys at {team}: {name} takes over from {old}.`,
  'chief-back': l`
    ccb: {name} is back in charge of {team}.
    silly: {name} is back in the office at {team}. We kept the old business cards.`,
};
/** A second outlet joins in, now and then, and only when there is something to celebrate or look forward to. */
export const ECHO: Record<'win' | 'call-on' | 'belt' | 'signed', Line[]> = {
  win: l`
    purple: For the record: that's in our sheet as a win. We used the good pen.
    wheelnut: We wrote the headline before the race, with a gap for the name. It fits.`,
  'call-on': l`
    purple: We have opened a new tab for this one.
    wheelnut: We are completely neutral. We made two flags.`,
  belt: l`
    wheelnut: Can somebody tell us how heavy it is?
    purple: The belt column is up to date. We used the good pen for this one too.
    sports: If you want it, you know who to call out.`,
  signed: l`
    wheelnut: Now somebody has to change the name on the parking space.
    sports: We'll need a new photo.
    purple: One more row for our sheet. We like rows.
    silly: We had this one on our list. To be fair, we have everyone on our list.`,
};
/** Added to a call-out the belt goes with. */
export const STAKE = ' The {league} belt goes with it.';
