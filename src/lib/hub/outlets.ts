// The press of the paddock: six outlets made up by the league. Who they are, what each of them covers, and the lines that aren't built from facts.
// The news itself is put together in wire.ts, from what happened and what was said (says.ts).
//
// Everything here is written by hand and picked by rule. Rules for new lines:
//   Only Loose Wheelnut jokes, and only about itself or about being a fan: never about how somebody drove, what somebody said, or somebody losing a seat.
//   It says nothing as a fact that the league's own data doesn't say. "They" for everybody. No long dashes.
import type { Kind } from './desk';

export type OutletId = 'ccb' | 'sports' | 'proving' | 'silly' | 'purple' | 'wheelnut';
export type Outlet = { name: string; handle: string; is: string; about: string; /** 48 by 48, on a slanted plate. */ mark: string };
const plate = (c: string) => `<path d="M6 0h42l-6 48H0z" fill="${c}"/>`;
export const OUTLETS: Record<OutletId, Outlet> = {
  ccb: { name: 'CCB News', handle: '@ccbnews', is: 'The facts, first.', about: 'What happened, who said it and what it means for the championship.', mark: `${plate('#fff')}<path d="M4.900 9H47l-3.900 31H1z"/><text x="24" y="35" fill="#fff" textLength="34" lengthAdjust="spacingAndGlyphs" style="font-size:29px">CCB</text><path d="M1 40h42l-1 8H0z" fill="#f00"/>` },
  sports: { name: 'AFO Sports', handle: '@afosports', is: 'Every race. Every Saturday.', about: 'Results, call-outs and the drivers behind them.', mark: `${plate('#f00')}<text x="25" y="28" fill="#fff" textLength="35" lengthAdjust="spacingAndGlyphs" transform="skewX(-7) translate(3.500)" style="font-size:28px">AFO</text><path d="M4 33h27l-.7 4.500H3.500zM35 33h7l-.6 4.500h-7zM3 41h13l-.6 4H2.500zM20 41h20.500l-.5 4H19.500z"/>` },
  proving: { name: 'Proving Grounds', handle: '@provinggrounds', is: 'All League 2.', about: 'The second league gets its own newsroom.', mark: `${plate('#00ffb7')}<path d="M10.500 24 24 11.500 37.500 24M9 38.500 22.500 26 36 38.500" fill="none" stroke="#000" stroke-width="7"/>` },
  silly: { name: 'The Silly Season', handle: '@sillyseason', is: 'Seats, signatures and rumours.', about: 'Contracts, who is moving, and who might be next.', mark: `${plate('#ff8a00')}<path d="M9 16h20V8l12 11.500L29 31v-8H9z"/><path d="M39 33H21v-6L8 36l13 9v-6h18z" fill="#fff"/>` },
  purple: { name: 'Purple Sector', handle: '@purplesector', is: 'The season in numbers.', about: 'Wins, podiums, points and gaps.', mark: `${plate('#a64dff')}<path d="M8 30h8l-1 11H7zM19.500 21h8.500l-2 20h-8.500zM32 9h9l-4 32h-8.500z"/><path d="m8 22 11-9 8 2L36 5" fill="none" stroke="#fff" stroke-width="3.500"/>` },
  wheelnut: { name: 'Loose Wheelnut', handle: '@loosewheelnut', is: 'Not a journalist.', about: 'Runs a fan page. Has too many opinions and no press pass.', mark: `${plate('#ff6ab0')}<g transform="rotate(12 24 24)"><path d="m24 4.500 17 9.700v19.600L24 43.500 7 33.800V14.200z"/><circle cx="24" cy="31" r="5.500" fill="#ff6ab0"/><circle cx="17" cy="19" r="4.700" fill="#fff"/><circle cx="31" cy="19" r="4.700" fill="#fff"/></g><circle cx="19.500" cy="17.800" r="2"/><circle cx="33" cy="21.200" r="2"/>` },
};
export const MADE_UP = 'The outlets are made up by the league. The quotes are real.';

/** Everything that isn't said by somebody. */
export type News = 'call-on' | 'call-won' | 'call-level' | 'belt-took' | 'belt-kept' | 'rumour' | 'rumour-talks' | 'rumour-denied' | 'rumour-ended' | 'rumour-cold' | 'rumour-done' | 'open' | 'signed' | 'moved' | 'ahead' | 'deal-stays' | 'parted' | 'chief' | 'chief-after' | 'chief-back';
/** What a post opens with. The serious ones have nothing. */
export const LEAD: Record<OutletId, string> = { ccb: '', sports: '🏁 | ', proving: '🟢 | ', silly: '🚨 | ', purple: '📊 | ', wheelnut: '' };

/** Who covers what, taking turns in this order. Proving Grounds only covers League 2, and Purple Sector and Loose Wheelnut only when there is something for them. */
export const BEAT: Record<Kind | News, OutletId[]> = {
  win: ['ccb', 'sports', 'purple', 'proving', 'wheelnut'], podium: ['sports', 'ccb', 'proving', 'wheelnut', 'purple'], points: ['ccb', 'sports', 'proving', 'purple', 'wheelnut'], up: ['sports', 'ccb', 'proving', 'purple'], quiet: ['ccb', 'sports', 'proving'],
  after: ['ccb', 'sports', 'proving', 'wheelnut'], call: ['sports', 'ccb', 'proving', 'wheelnut'], beaten: ['ccb', 'sports', 'proving'], belt: ['sports', 'ccb', 'wheelnut'], about: ['ccb', 'sports', 'proving', 'wheelnut'], leader: ['ccb', 'purple', 'sports', 'proving'], champion: ['ccb', 'sports', 'purple'],
  linked: ['silly', 'ccb'], future: ['silly', 'ccb', 'sports'], next: ['sports', 'ccb', 'proving', 'wheelnut'], joined: ['silly', 'ccb', 'sports'], stays: ['silly', 'ccb'], left: ['ccb', 'silly'], top: ['ccb', 'silly'], ran: ['ccb', 'sports'], heard: ['ccb', 'sports', 'silly'], word: ['ccb', 'sports', 'proving'],
  boss: ['ccb', 'sports', 'proving', 'silly'], 'boss-new': ['ccb', 'silly', 'sports'], 'boss-signed': ['silly', 'ccb', 'sports'], 'boss-left': ['ccb', 'silly'], 'boss-about': ['silly', 'ccb', 'sports'], 'team-good': ['sports', 'ccb', 'purple', 'proving'], promise: ['silly', 'ccb'], broken: ['ccb'], looking: ['silly', 'ccb'], target: ['ccb', 'purple', 'sports'],
  'call-on': ['sports', 'wheelnut', 'ccb', 'purple', 'proving'], 'call-won': ['sports', 'ccb', 'proving'], 'call-level': ['ccb', 'sports'], 'belt-took': ['ccb', 'sports'], 'belt-kept': ['sports', 'ccb'],
  rumour: ['silly', 'ccb'], 'rumour-talks': ['silly', 'ccb'], 'rumour-denied': ['ccb', 'silly'], 'rumour-ended': ['ccb', 'silly'], 'rumour-cold': ['silly'], 'rumour-done': ['silly', 'ccb'], open: ['silly', 'ccb'], signed: ['silly', 'ccb', 'sports', 'proving'], moved: ['ccb', 'silly', 'sports'], ahead: ['silly', 'ccb'], 'deal-stays': ['ccb', 'silly', 'sports'], parted: ['ccb', 'silly'], chief: ['ccb', 'silly'], 'chief-after': ['ccb', 'silly'], 'chief-back': ['ccb', 'silly'],
};
const l = (t: TemplateStringsArray) => t[0].trim().split('\n').map((x) => x.trim());
/** Loose Wheelnut. {name} is who it is about, {about} the other one, {last} and {other} their surnames. */
export const NUT: Partial<Record<Kind | News, string[]>> = {
  win: l`
    {name} winning at {track} has fixed my entire week 😭
    just rewatched the {track} finish for the ninth time. {name} still wins. incredible
    me explaining to my nan why {name} winning at {track} matters 🗣️
    {name} P1 at {track} and I was completely normal about it (I was not)`,
  podium: l`
    {name} on the podium and I'm the one who needs a sit down 😮‍💨
    told the whole group chat {name} would be on the podium at {track}. nobody listens to me. NOBODY
    {name} podium at {track}. yes I screamed. yes the neighbours know`,
  points: l`
    {name} scored points at {track} so I'm having dessert tonight 🍰
    not me refreshing the standings every five minutes since {name} scored at {track} 👀
    points for {name} means a good day for me personally`,
  after: l`
    {name} talks, I listen. that's the whole page
    putting my phone down because {name} is about to say something 📵
    straight from {name}. I've added nothing, which is rare for me`,
  call: l`
    I had snacks ready for {name} v {about} and I regret nothing 🍿
    {name} v {about} was worth every minute of sleep I lost`,
  belt: l`
    someone ask {name} if I can hold the belt. just for a photo 📸
    day 12 of asking {name} to let me try the belt on`,
  about: l`
    {name} talking about {about}. I have two favourite drivers and this is both of them 🥹
    any day with {name} and {about} in the same post is a good day for my page`,
  next: l`
    {name} is already thinking about the next race. I'm still thinking about lunch
    counting the sleeps until the next one, and {name} just made it worse 😩`,
  'call-on': l`
    {name} called out {about} and {about} said YES. cancel my plans 🍿
    {name} v {about} at {track}. I have cleared my entire Saturday for this
    POV: {name} calls you out for {track} and your name is {about} 💀`,
};
/** A second outlet joins in, now and then, and only when there is something to celebrate or look forward to. */
export const ECHO: Record<'win' | 'call-on' | 'belt' | 'signed', { by: OutletId; say: string }[]> = {
  win: l`
    I would like to thank my wifi for holding on until the flag 🙏
    crying, screaming, updating my wallpaper
    best Saturday of my life and I didn't even race`.map((say) => ({ by: 'wheelnut' as const, say })),
  'call-on': l`
    whoever organised this, thank you 🍿
    I'm neutral. I made two flags
    can we just race tomorrow please`.map((say) => ({ by: 'wheelnut' as const, say })),
  belt: l`
    how heavy is it. genuinely asking
    I need one of these for winning the washing up`.map((say) => ({ by: 'wheelnut' as const, say })),
  signed: l`
    already looking for the cap in my size 🧢
    NEW DRIVER ANNOUNCEMENT I'M SO NORMAL ABOUT THIS
    my fantasy team is a mess now but I don't care 😭`.map((say) => ({ by: 'wheelnut' as const, say })),
};
