// The Motorhome: the drivers' own area. Four things live here, and every one of them ends somewhere else in the league:
//   Offers     a driver opens himself to offers or links himself with a team; a boss answers; talks lead to the usual /sign, which marks the rumour as done
//   Trials     a driver sets laps in practice, the boss sees them against his own drivers', and says yes or no
//   Call-outs  one driver against another in the next round, settled by the confirmed results; a belt in each league goes with it
//   Press pen  two questions after a round; the answers are quoted on the site and move him along the bar from sportsman to showman
// Team bosses meet the press too, when there is a story about their team (owners.ts). What a boss says is put to his drivers, and what drivers say in
// public about their team moves the bar the boss sees: how each of them gets on with it. Nothing private ever moves that bar.
// Pure: it holds its papers in a small store and is told the time, who is asking and what the league looks like. The bot runs it inside a
// Durable Object (contracts-bot/src/hub.ts) and the demo runs the same code in the browser. Rules only, no AI.
import { ahead, finish, LEAGUES, type Grid, type Reign, type League, type Finish, type Racer, type RoundFacts, type Transfer, type Pending } from './grid';
import { teamKey } from '../market/names';
import { BACK, backQuestion, bondLabel, bossFair, bossLabel, bossQuestions, type BossStory, type Ex, type Name } from './owners';
import { guess, kindOf, type Kind as Sort } from './desk';
import { headline } from './headline';
import { foul } from './clean';
import { dayAsk, REPLY, SILENCE, sideOf, soloAsk, verdictAsk } from './fame';
import { heard } from './desk';
import { jumpsFor } from './jumps';
import { FACTS, driverFacts, pairFacts, teamFacts, type Facts } from './facts';
import { ACCEPT, CHALLENGE, label, moodOf, ordinal, questions, REPLIES, tidy, type Answer, type Question, type Story, type Tone } from './press';

export type Settings = { mode: 'off' | 'hidden' | 'open'; /** Off until each practice server has a spare car for them. */ trials: boolean; rumourDays: number; waitDays: number; trialLaps: number; trialDays: number; pressDays: number; duckLimit: number; answersToShow: number; quoteLength: number; /** Hours between two private messages to the same person. */ messageHours: number; /** What only a showman and only a sportsman can do (fame.ts). Off until Mano says so. */ perks?: boolean; /** Days before a race that the press come for those. */ mediaDays?: number };
export type When = 'now' | 'next';
export type Offer = { id: string; key: string; /** How many deals he had made by then: a newer one is what this led to. */ deals: number; level: 'bosses' | 'everyone'; when: When; at: number; until: number; state: 'on' | 'cold' | 'done' | 'off'; to?: string };
/** A driver's name linked with a team, in public. */
export type Rumour = { id: string; key: string; deals: number; team: string; when: When; at: number; until: number; state: 'waiting' | 'talks' | 'denied' | 'cold' | 'done' | 'off'; /** When the team said something about it. */ answered?: number; ended?: number };
/** A contract on the table, from the offer until it is official or off. `ref`: the bot's proposal. `turn`: which one of all it was. */
export type Deal = Omit<Pending, 'agreed'> & { id: string; at: number; turn: number; /** How many deals he had by then. */ made: number; agreed?: number; ended?: number; state: 'offered' | 'agreed' | 'done' | 'off' };
/** A private conversation between a driver and a team. */
export type Talk = { id: string; key: string; deals: number; team: string; when: When; from: 'boss' | 'driver'; at: number; until: number; state: 'asked' | 'yes' | 'no' | 'cold' | 'done' | 'off'; rumour?: string };
export type Trial = { id: string; key: string; team: string; league: League; from: 'boss' | 'driver'; at: number; until: number; state: 'asked' | 'on' | 'done' | 'no' | 'cold' | 'closed'; track?: string; laps: number; best: number | null; /** The team's quickest driver over the same days, if one of them set a lap. */ mate?: { key: string; best: number }; quickest?: number };
export type Call = { id: string; league: League; round: number; from: string; to: string; line: string; back?: string; at: number; state: 'asked' | 'on' | 'no' | 'cold' | 'off' | 'done'; /** Null: level, or one of them didn't start. */ winner?: string | null; void?: true; belt?: 'took' | 'kept'; /** Who lost it. */ beltFrom?: string; /** When it was accepted, and when it was settled. */ on?: number; ended?: number; /** The best sportsman of the last round goes for the belt: nobody called anybody, and nobody can say no. The track he earned it at. */ shot?: string; /** When a showman turned it down or never answered. That is a story. */ ducked?: number };
export type Belt = { id: League; holder: string | null; since: number; defences: number; ducks: number; past: { key: string; round: number; defences: number }[]; /** How the last fight for it came about. The next one goes the other way. */ last?: 'call' | 'shot' };
export type Ask = { id: string; key: string; league: League; round: number; track: string; until: number; list: Question[]; done: number; reply?: string; /** The boss's quote this is about, if the answer stands on its own. */ from?: string; /** The team he drives for. */ of?: string; /** For the boss of this team, not a driver. The key is then `team:` and its name. */ boss?: string; /** Only this boss may answer: it is about him. */ only?: string; /** About one deal, next to his weekly interview. */ deal?: true; /** He is asked to choose between these two. */ pair?: [string, string] };
export type Quote = { id: string; key: string; league: League; round: number; track: string; q: string; text: string; tone: Tone; at: number; about?: string; reply?: { text: string; tone: Tone; at: number }; down?: true; /** The team he spoke for or drove for that day. */ team?: string;
  /** Said by a team boss. `by`: his name, if he is a driver too. */ boss?: true; by?: string; /** A public promise that `about` keeps his seat, and the day it was broken. */ safe?: true; broken?: string; /** Is his team looking for a driver for next season? */ looking?: boolean; /** Where his team will finish, and whether it did. */ target?: number; met?: boolean;
  /** He said he would finish ahead of `about` in that round. */ claim?: 'open' | 'kept' | 'missed' | 'void'; settled?: number; /** The two he was asked to choose between. */ pair?: [string, string];
  /** Which question it was (questions.ts, owners.ts). */ on?: string; /** The boss's quote it answers. */ from?: string; /** An administrator wants no jokes around this one. */ plain?: true; /** Not one of the ready-made answers. */ own?: true };
/** Something public that says how a driver gets on with his team, -3 to 3. */
export type Bond = { id: string; key: string; team: string; by: number; why: string; at: number };
/** Who runs a team, by account, and when each was first seen there or taken off the list. 0: he was there when we started looking. */
type Watch = { id: string; here: Record<string, number>; gone: Record<string, number> };
type Said = { id: string; key: string; tone: Tone; at: number };
type News = { id: string; to: string; text: string; at: number };
type Note = { id: string; user: string; text: string; at: number; /** Doesn't wait for the rest: there is somebody waiting for an answer, and a race coming. */ now?: true };
/** Somebody who doesn't want private messages. */
type Mute = { id: string; at: number };
type Mark = { id: string; at: number };
type Pace = { id: string; session: string; track: string; laps: number; best: number | null };
/** Somebody new in charge of a team, kept for good: a team only remembers who is there now. */
type Chief = { id: string; team: string; key?: string; name: string; old?: string; back?: true; since: string };
type Papers = { offer: Offer; rumour: Rumour; deal: Deal; talk: Talk; trial: Trial; call: Call; belt: Belt; ask: Ask; quote: Quote; bond: Bond; watch: Watch; chief: Chief; fact: { id: string; f: Facts; v?: number }; said: Said; news: News; note: Note; mute: Mute; mark: Mark; pace: Pace; fake: RoundFacts & { id: string } };
type Kind = keyof Papers;
/** The question about a signing, or about losing a driver, that asks a boss how it feels (owners.ts). */
const FEEL = new Set(['signed-4', 'ahead-4', 'leaving']);
const KINDS: Kind[] = ['offer', 'rumour', 'deal', 'talk', 'trial', 'call', 'belt', 'ask', 'quote', 'bond', 'watch', 'chief', 'fact', 'said', 'news', 'note', 'mute', 'mark', 'pace', 'fake'];
export type Store = { all(): { kind: string; id: string; body: string }[]; put(kind: string, id: string, body: string): void; drop(kind: string, id: string): void };
export type Out = { now(): number; id(): string };
/** Who is asking. `key`: the driver he is. `teams`: the teams he runs. */
export type Person = { id: string; name: string; admin: boolean; key?: string; teams: string[] };
export type Reply = { ok: true; say?: string } | { ok: false; error: string };
export type Lap = { name: string; best: number | null; laps: number };

/** Questions that are about what his boss said, or about the boss himself. */
const BOSS_TALK = /^back-(backed|pushed|soft|hard|broken|new|back)\b/;
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
/** How many quotes go in one page of Paddock Talk, and the first day it tells about. What happened before that isn't news. */
const PAGE = 150, BEGAN = '2026-12-13';
const no = (error: string): Reply => ({ ok: false, error }), yes = (say?: string): Reply => ({ ok: true, ...(say ? { say } : {}) });
const live = (s: { state: string }) => ['on', 'waiting', 'talks', 'asked', 'yes'].includes(s.state);
export const leagueName = (l: League) => (l === 'L1' ? 'League 1' : 'League 2');
export const lapTime = (ms: number) => `${Math.floor(ms / 60_000)}:${((ms % 60_000) / 1000).toFixed(3).padStart(6, '0')}`;
const gapOf = (ms: number) => `${(Math.abs(ms) / 1000).toFixed(ms % 100 ? 2 : 1)} seconds`;
const newest = <T extends { at: number }>(l: T[]) => l.sort((a, b) => b.at - a.at);

export class Hub {
  private p = Object.fromEntries(KINDS.map((k) => [k, new Map()])) as { [K in Kind]: Map<string, Papers[K]> };
  constructor(private store: Store, private out: Out, readonly s: Settings, public grid: Grid) {
    for (const r of store.all()) this.p[r.kind as Kind]?.set(r.id, JSON.parse(r.body));
  }
  private save<K extends Kind>(kind: K, x: Papers[K]) { (this.p[kind] as Map<string, Papers[K]>).set(x.id, x); this.store.put(kind, x.id, JSON.stringify(x)); return x; }
  private drop(kind: Kind, id: string) { this.p[kind].delete(id); this.store.drop(kind, id); }
  private list<K extends Kind>(kind: K, f: (x: Papers[K]) => boolean = () => true) { return ([...this.p[kind].values()] as Papers[K][]).filter(f); }

  // ---------- Who and when ----------
  racer(key?: string): Racer | undefined { return key ? this.grid.racers.find((r) => r.key === key) : undefined; }
  private nameOf(key: string) { return this.racer(key)?.name ?? key.replace(/-/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase()); }
  /** Whoever signs in, by Discord account only: a display name can be changed to anybody's. */
  person(u: { id: string; name: string; admin: boolean }): Person { return { ...u, key: this.grid.racers.find((r) => r.id === u.id)?.key, teams: this.grid.teams.filter((t) => t.bosses.includes(u.id)).map((t) => t.name) }; }
  private rounds(l?: League) { const fake = this.list('fake'); return [...this.grid.rounds.filter((r) => !fake.some((f) => f.league === r.league && f.round === r.round)), ...fake].filter((r) => !l || r.league === l).sort((a, b) => a.round - b.round); }
  private raced = (l: League, round: number) => this.rounds(l).some((r) => r.round === round);
  /** The next round of a league that hasn't started and has no results. */
  next(l: League) { const now = this.out.now(); return this.grid.races.find((r) => r.lock[l] > now && !this.raced(l, r.round)); }
  private made = (key: string) => this.racer(key)?.deals.length ?? 0;
  private homeTeam = (key: string) => this.racer(key)?.seats[0]?.team;
  /** Leagues a driver can call somebody out in. */
  private leagues = (key: string) => [...new Set((this.racer(key)?.seats ?? []).map((s) => s.league))];

  /** Something happened that is about him or his team. It shows in his Motorhome, and `ping` sends it to his Discord as well. */
  private tell(to: { key?: string; team?: string }, text: string, ping: boolean | 'now' = true) {
    const now = this.out.now(), at = to.key ?? `team:${to.team}`;
    this.save('news', { id: this.out.id(), to: at, text, at: now });
    for (const old of newest(this.list('news', (n) => n.to === at)).slice(25)) this.drop('news', old.id);
    if (ping) for (const user of to.key ? [this.racer(to.key)?.id] : this.grid.teams.find((t) => t.name === to.team)?.bosses ?? []) if (user) this.note(user, text, ping === 'now');
  }
  private note(user: string, text: string, urgent = false) { if (!this.p.mute.has(user)) this.save('note', { id: this.out.id(), user, text, at: this.out.now(), ...(urgent ? { now: true as const } : {}) }); }
  /** Private messages waiting to go out. Each is handed over once. */
  takeNotes(n = 5): { user: string; text: string }[] { const l = this.list('note').sort((a, b) => a.at - b.at).slice(0, n); for (const x of l) this.drop('note', x.id); return l.map(({ user, text }) => ({ user, text })); }

  /** What goes out as private messages now: one per person, with everything in it that came up since the last one, and then nothing for a few hours. Only a call-out doesn't wait. */
  post(n = 8): { user: string; text: string }[] {
    const now = this.out.now(), by = new Map<string, Note[]>(); for (const x of this.list('note').sort((a, b) => a.at - b.at)) by.set(x.user, [...(by.get(x.user) ?? []), x]);
    return [...by].filter(([user, l]) => l.some((x) => x.now) || now - (this.p.mark.get(`dm:${user}`)?.at ?? 0) >= this.s.messageHours * 60 * MIN).slice(0, n).map(([user, l]) => {
      for (const x of l) this.drop('note', x.id); this.save('mark', { id: `dm:${user}`, at: now }); const t = [...new Set(l.map((x) => x.text))];
      return { user, text: t.length < 2 ? t[0] : [`${t.length} things in your Motorhome:`, ...t.slice(0, 5).map((x) => `- ${x.length > 300 ? `${x.slice(0, 299).trim()}…` : x}`), ...(t.length > 5 ? [`- and ${t.length - 5} more`] : [])].join('\n') };
    });
  }
  /** He is in his Motorhome, where it all is, so he doesn't need a message about it as well. */
  seen(user: string) { for (const x of this.list('note', (x) => x.user === user)) this.drop('note', x.id); }
  /** Whether he gets private messages, and a way to change it. */
  messages(user: string, on?: boolean): boolean {
    if (on === false) { this.seen(user); this.save('mute', { id: user, at: this.out.now() }); } else if (on) this.drop('mute', user);
    return !this.p.mute.has(user);
  }

  // ---------- What people do ----------
  act(me: Person, a: { do: string; [k: string]: unknown }): Reply {
    const id = String(a.id ?? ''), key = String(a.key ?? ''), team = String(a.team ?? ''), ok = a.yes === true, when: When = a.when === 'now' ? 'now' : 'next';
    const driver = ['open', 'close', 'rumour', 'dropRumour', 'answerTalk', 'call', 'answerCall', 'dropCall', 'jump'].includes(a.do) || ((a.do === 'answer' || a.do === 'skip') && !me.teams.length);
    if (driver && !me.key) return no('Only drivers can do this.');
    switch (a.do) {
      case 'open': return this.open(me, a.level === 'everyone' ? 'everyone' : 'bosses', when);
      case 'close': return this.close(me);
      case 'rumour': return this.rumour(me, team, when);
      case 'dropRumour': return this.dropRumour(me, id);
      case 'answerRumour': return this.answerRumour(me, id, ok);
      case 'approach': return this.approach(me, team, key, when);
      case 'answerTalk': return this.answerTalk(me, id, ok);
      case 'endTalk': return this.endTalk(me, id);
      case 'askTrial': return this.askTrial(me, team, key, a.league === 'L2' ? 'L2' : 'L1');
      case 'answerTrial': return this.answerTrial(me, id, ok);
      case 'afterTrial': return this.afterTrial(me, id, ok);
      case 'call': return this.call(me, a.league === 'L2' ? 'L2' : 'L1', key, CHALLENGE[Number(a.line)]);
      case 'answerCall': return this.answerCall(me, id, ok, ACCEPT[Number(a.line)]);
      case 'dropCall': return this.dropCall(me, id);
      case 'answer': return this.answer(me, id, Number(a.pick), a.text);
      case 'skip': return this.skip(me, id);
      case 'jump': return this.jump(me, id, Number(a.pick), String(a.line ?? ''), a.text);
      case 'takeDown': return this.takeDown(me, id, a.part === 'reply');
      case 'messages': return this.messages(me.id, ok) ? yes('You will get Discord messages again.') : yes('No more Discord messages. Everything still shows up here.');
      case 'plain': return this.plain(me, id, ok);
      case 'setBelt': return this.setBelt(me, a.league === 'L2' ? 'L2' : 'L1', key);
    }
    return no("That button isn't known. Please load the page again.");
  }
  private runs = (me: Person, team: string) => me.teams.includes(team);

  // ---------- Offers ----------
  private offerOf = (key: string) => this.list('offer', (o) => o.key === key && o.state === 'on')[0];
  private rumourOf = (key: string) => this.list('rumour', (r) => r.key === key && live(r))[0];
  private open(me: Person, level: Offer['level'], when: When): Reply {
    const now = this.out.now(), old = this.offerOf(me.key!), name = this.nameOf(me.key!);
    if (old && old.level === level && old.when === when) return yes();
    if (level === 'everyone' && old?.level !== 'everyone') { const w = this.wait(me.key!, 'offer'); if (w) return no(w); }
    if (level === 'bosses' && this.s.perks && this.sideOf(me.key!) !== 'sport') return no('Only a sportsman can do this in private. You can still tell everyone.');
    if (old) this.save('offer', { ...old, state: 'off' });
    this.save('offer', { id: this.out.id(), key: me.key!, deals: this.made(me.key!), level, when, at: now, until: now + this.s.rumourDays * DAY, state: 'on' });
    // The boss he drives for hears it only when everybody does, and only then does it change how they get on.
    if (level === 'everyone') for (const t of new Set(this.racer(me.key)?.seats.map((s) => s.team))) this.felt(me.key!, t, -1, 'Told everyone they are open to offers'), this.tell({ team: t }, `${name} has told everyone they are open to offers${when === 'next' ? ' for next season' : ''}.`);
    return yes(level === 'everyone' ? "It's on the Transfers page now. Team bosses can approach you." : "Team bosses can see it. Your own team can't.");
  }
  private close(me: Person): Reply { const o = this.offerOf(me.key!); if (o) this.save('offer', { ...o, state: 'off' }); return yes('You are off the market.'); }
  /** Going public again and again would wear the rumour mill out, so each starts a clock of its own. Deals that came off don't count. */
  private wait(key: string, what: 'rumour' | 'offer'): string | null {
    const last = Math.max(0, ...(what === 'rumour' ? this.list('rumour', (r) => r.key === key && r.state !== 'done') : this.list('offer', (o) => o.key === key && o.level === 'everyone' && o.state !== 'done')).map((x) => x.at)), left = last + this.s.waitDays * DAY - this.out.now();
    const d = Math.ceil(left / DAY); return last && left > 0 ? `${what === 'rumour' ? 'You had a rumour going' : 'You told everyone'} not long ago. You can do it again in ${d === 1 ? 'a day' : `${d} days`}.` : null;
  }
  private rumour(me: Person, team: string, when: When): Reply {
    const key = me.key!, t = this.grid.teams.find((x) => x.name === team), now = this.out.now(), name = this.nameOf(key);
    if (!t) return no('Pick a team first.');
    if (this.racer(key)?.seats.some((s) => s.team === team)) return no(`You already drive for ${team}.`);
    if (this.runs(me, team)) return no(`You run ${team}, so there is nobody to ask.`);
    if (this.rumourOf(key)) return no('You already have a rumour going. See that one through first.');
    if (this.talkWith(key, team)) return no(`You are already talking to ${team}.`);
    const w = this.wait(key, 'rumour'); if (w) return no(w);
    if (!t.bosses.length) return no(`${team} has nobody listed as boss yet, so nobody could answer. An administrator can add one with /manager.`);
    this.save('rumour', { id: this.out.id(), key, deals: this.made(key), team, when, at: now, until: now + this.s.rumourDays * DAY, state: 'waiting' });
    this.tell({ team }, `${name} has been linked with ${team}${when === 'next' ? ' for next season' : ''}. Everyone can see it, so answer it.`);
    for (const s of new Set(this.racer(key)?.seats.map((x) => x.team))) this.felt(key, s, -2, `Linked themselves with ${team}`), this.tell({ team: s }, `${name} has been linked with ${team}.`);
    return yes(`It's out. ${team} have ${this.s.rumourDays} days to answer.`);
  }
  private dropRumour(me: Person, id: string): Reply { const r = this.p.rumour.get(id); if (!r || r.key !== me.key || !live(r)) return no('That rumour is over already.'); this.save('rumour', { ...r, state: 'off', ended: this.out.now() }); return yes('Gone. You can start another one in a few days.'); }
  private answerRumour(me: Person, id: string, ok: boolean): Reply {
    const r = this.p.rumour.get(id), now = this.out.now();
    if (!r || r.state !== 'waiting') return no('That rumour is over already.');
    if (!this.runs(me, r.team)) return no(`Only ${r.team} can answer this.`);
    if (!ok) { this.save('rumour', { ...r, state: 'denied', answered: now, ended: now }); this.tell({ key: r.key }, `${r.team} say there is nothing in it. The rumour is over.`); return yes("It now says there's nothing in it."); }
    this.save('rumour', { ...r, state: 'talks', answered: now }); this.startTalk(r.key, r.team, r.when, 'driver', 'yes', r.id);
    this.tell({ key: r.key }, `${r.team} want to talk. The site now says you are in talks.`);
    return yes(`You are in talks. When you agree, use /sign in Discord as usual.`);
  }
  private talkWith = (key: string, team: string) => this.list('talk', (t) => t.key === key && t.team === team && live(t))[0];
  private startTalk(key: string, team: string, when: When, from: Talk['from'], state: 'asked' | 'yes', rumour?: string) { const now = this.out.now(); return this.save('talk', { id: this.out.id(), key, deals: this.made(key), team, when, from, at: now, until: now + this.s.rumourDays * DAY, state, ...(rumour ? { rumour } : {}) }); }
  /** A boss may approach a driver who has said he is listening, or one with no team at all. Nobody else is bothered. */
  private reachable(key: string, team: string): boolean {
    const r = this.racer(key); if (!r || r.seats.some((s) => s.team === team)) return false;
    return !!this.offerOf(key) || !r.seats.length;
  }
  private approach(me: Person, team: string, key: string, when: When): Reply {
    if (!this.runs(me, team)) return no(`Only ${team || 'that team'} can do this.`);
    if (!this.reachable(key, team)) return no(`${this.nameOf(key)} isn't open to offers.`);
    if (this.talkWith(key, team)) return no('You have already asked.');
    const said = this.list('talk', (t) => t.key === key && t.team === team && t.state === 'no' && this.out.now() - t.at < this.s.waitDays * DAY); if (said.length) return no(`${this.nameOf(key)} turned you down this week. Give it a few days.`);
    if (!this.racer(key)?.id) return no(`${this.nameOf(key)} has no Discord account on record, so I can't reach them.`);
    this.startTalk(key, team, this.offerOf(key)?.when ?? when, 'boss', 'asked');
    this.tell({ key }, `${team} would like to talk to you about a seat${(this.offerOf(key)?.when ?? when) === 'next' ? ' for next season' : ''}.`);
    return yes(`Asked. ${this.nameOf(key)} will see it in the Motorhome and on Discord.`);
  }
  private answerTalk(me: Person, id: string, ok: boolean): Reply {
    const t = this.p.talk.get(id);
    if (!t || t.key !== me.key || t.state !== 'asked') return no('That approach is over already.');
    this.save('talk', { ...t, state: ok ? 'yes' : 'no' });
    this.tell({ team: t.team }, ok ? `${this.nameOf(t.key)} wants to talk. When you agree, use /sign in Discord as usual.` : `${this.nameOf(t.key)} has said no for now.`);
    return yes(ok ? `${t.team} know you're interested. If you agree a deal, they send it with /sign and you press Accept.` : `${t.team} have been told. Politely.`);
  }
  private endTalk(me: Person, id: string): Reply {
    const t = this.p.talk.get(id), boss = !!t && this.runs(me, t.team);
    if (!t || !live(t) || !(boss || t.key === me.key)) return no('Those talks are over already.');
    this.save('talk', { ...t, state: 'off' });
    const r = t.rumour ? this.p.rumour.get(t.rumour) : undefined; if (r && live(r)) this.save('rumour', { ...r, state: 'denied', ended: this.out.now() });
    if (t.key !== me.key) this.tell({ key: t.key }, `${t.team} have ended the talks.`); else this.tell({ team: t.team }, `${this.nameOf(t.key)} has ended the talks.`);
    return yes('Talks are over. The other side has been told.');
  }

  // ---------- Trials ----------
  private trialsOf = (f: (t: Trial) => boolean) => this.list('trial', (t) => (t.state === 'asked' || t.state === 'on') && f(t));
  private askTrial(me: Person, team: string, key: string, league: League): Reply {
    if (!this.s.trials) return no('Trials are not open yet.');
    const boss = this.runs(me, team) && key && key !== me.key, who = boss ? key : me.key, t = this.grid.teams.find((x) => x.name === team);
    if (!who) return no('Only drivers can do this.');
    if (!t) return no('Pick a team first.');
    if (this.racer(who)?.seats.some((s) => s.team === team)) return no(boss ? `${this.nameOf(who)} already drives for you.` : `You already drive for ${team}.`);
    if (!boss && this.runs(me, team)) return no(`You run ${team}. You can drive its car whenever you like.`);
    if (this.trialsOf((x) => x.key === who && x.team === team).length) return no('There is already a trial between you.');
    if (this.trialsOf((x) => x.key === who && (boss ? x.from === 'boss' && x.state === 'on' : x.from === 'driver')).length) return no(boss ? `${this.nameOf(who)} is already on a trial. Try again in a few days.` : 'You have already asked a team. One at a time.');
    if (!boss && !t.bosses.length) return no(`${team} has nobody listed as boss yet, so nobody could answer.`);
    if (boss && !this.racer(who)?.id) return no(`${this.nameOf(who)} has no Discord account on record, so I can't reach them.`);
    if (!this.next(t.league)) return no('There are no rounds left to practise for this season.');
    const now = this.out.now();
    this.save('trial', { id: this.out.id(), key: who, team, league: t.league ?? league, from: boss ? 'boss' : 'driver', at: now, until: now + this.s.trialDays * DAY, state: 'asked', laps: 0, best: null });
    boss ? this.tell({ key: who }, `${team} want to see what you can do. They have offered you a trial.`) : this.tell({ team }, `${this.nameOf(who)} has asked you for a trial.`);
    return yes(boss ? `Offered. ${this.nameOf(who)} will see it here and on Discord.` : `Asked. ${team} will see it here and on Discord.`);
  }
  private answerTrial(me: Person, id: string, ok: boolean): Reply {
    const t = this.p.trial.get(id), now = this.out.now();
    if (!t || t.state !== 'asked') return no('That trial is over already.');
    if (t.from === 'boss' ? t.key !== me.key : !this.runs(me, t.team)) return no("This one isn't yours to answer.");
    const other = t.from === 'boss' ? { team: t.team } : { key: t.key }, by = t.from === 'boss' ? this.nameOf(t.key) : t.team;
    if (!ok) { this.save('trial', { ...t, state: 'no' }); this.tell(other, `${by} said no to the trial for now.`); return yes('They have been told.'); }
    const lock = this.next(t.league); if (!lock) return no('There are no rounds left to practise for this season.');
    // Practice changes track after each round, so a trial ends when the next qualifying starts.
    this.save('trial', { ...t, state: 'on', at: now, until: Math.min(now + this.s.trialDays * DAY, lock.lock[t.league]) });
    if (this.trialsOf((x) => x.state === 'on' && x.league === t.league).length < 2) for (const p of this.list('pace', (p) => p.id.startsWith(`${t.league}:`))) this.drop('pace', p.id);
    this.tell(other, `${by} said yes. The trial is on: ${this.s.trialLaps} laps on the ${leagueName(t.league)} practice server.`);
    return yes(t.from === 'boss' ? `You're on. Set ${this.s.trialLaps} laps on the ${leagueName(t.league)} practice server and I'll send ${t.team} your best one.` : `It's on. I'll tell you when ${this.nameOf(t.key)} has done ${this.s.trialLaps} laps.`);
  }
  /** Which leagues' practice servers are worth a look right now. */
  watching(): League[] { return LEAGUES.filter((l) => this.trialsOf((t) => t.league === l && t.state === 'on').length); }
  /**
   * The practice times as the server has them now. Laps are counted from one look to the next. A best lap counts if it was set in a session that
   * was still running during the trial: the server doesn't say when a lap was driven.
   */
  laps(league: League, s: { key: string; track: string; practice: boolean }, cars: Lap[], find: (name: string) => string | undefined) {
    const on = this.trialsOf((t) => t.league === league && t.state === 'on'); if (!on.length || !s.practice) return;
    const grown = new Map<string, number>();
    for (const c of cars) {
      const key = find(c.name); if (!key) continue;
      const id = `${league}:${key}`, was = this.p.pace.get(id), same = was?.session === s.key && c.laps >= was.laps, more = was ? (same ? c.laps - was.laps : c.laps) : 0;
      const best = was && was.track === s.track ? Math.min(was.best ?? Infinity, c.best ?? Infinity) : c.best ?? Infinity;
      if (!was || more || was.track !== s.track || !same || best < (was.best ?? Infinity)) this.save('pace', { id, session: s.key, track: s.track, laps: c.laps, best: Number.isFinite(best) ? best : null });
      grown.set(key, more);
    }
    for (const t of on) {
      const mine = this.p.pace.get(`${league}:${t.key}`), laps = t.laps + (grown.get(t.key) ?? 0), others = this.list('pace', (p) => p.id.startsWith(`${league}:`) && p.track === s.track && p.best !== null && p.id !== `${league}:${t.key}`);
      const mates = others.filter((p) => this.racer(p.id.slice(3))?.seats.some((x) => x.team === t.team)).sort((a, b) => a.best! - b.best!)[0], quick = Math.min(...others.map((p) => p.best!), mine?.best ?? Infinity);
      const next: Trial = { ...t, laps, best: mine?.best ?? t.best, track: s.track, ...(mates ? { mate: { key: mates.id.slice(3), best: mates.best! } } : {}), ...(Number.isFinite(quick) ? { quickest: quick } : {}) };
      if (laps >= this.s.trialLaps && next.best) this.endTrial(next); else if (JSON.stringify(next) !== JSON.stringify(t)) this.save('trial', next);
    }
  }
  /** How a trial went, in words. */
  verdict(t: Trial): string {
    if (!t.best) return 'No lap time was set.';
    const best = `${lapTime(t.best)}${t.track ? ` at ${t.track}` : ''}`; if (!t.mate) return `Best lap ${best}.${t.quickest === t.best ? ' Nobody has gone quicker in practice.' : ''}`;
    const d = t.best - t.mate.best; return `Best lap ${best}. ${d === 0 ? `Level with ${this.nameOf(t.mate.key)}` : `${gapOf(d)} ${d < 0 ? 'quicker' : 'slower'} than ${this.nameOf(t.mate.key)}`}, the team's best in practice.`;
  }
  private endTrial(t: Trial) {
    this.save('trial', { ...t, state: 'done', until: this.out.now() + this.s.rumourDays * DAY });
    this.tell({ team: t.team }, `${this.nameOf(t.key)}'s trial is done. ${this.verdict(t)}`); this.tell({ key: t.key }, `Your trial for ${t.team} is done. ${this.verdict(t)} They have it now.`);
  }
  private afterTrial(me: Person, id: string, ok: boolean): Reply {
    const t = this.p.trial.get(id); if (!t || t.state !== 'done') return no('That trial is closed already.');
    if (!this.runs(me, t.team)) return no(`Only ${t.team} can answer this.`);
    this.save('trial', { ...t, state: 'closed' });
    if (!ok) { this.tell({ key: t.key }, `${t.team} thank you for the trial, but it's a no for now.`); return yes('They have been told.'); }
    if (!this.talkWith(t.key, t.team)) this.startTalk(t.key, t.team, 'next', t.from, t.from === 'driver' ? 'yes' : 'asked');
    this.tell({ key: t.key }, `${t.team} liked what they saw. They want to talk about a seat.`);
    return yes(t.from === 'driver' ? 'You are in talks. When you agree, use /sign in Discord as usual.' : `Asked. ${this.nameOf(t.key)} can now say yes to talks.`);
  }

  // ---------- Call-outs and the belt ----------
  belt(l: League): Belt { return this.p.belt.get(l) ?? { id: l, holder: null, since: 0, defences: 0, ducks: 0, past: [] }; }
  private busy = (l: League, round: number, key: string) => this.list('call', (c) => c.league === l && c.round === round && c.state === 'on' && (c.from === key || c.to === key))[0];
  private say(key: string, tone: Tone) { this.save('said', { id: this.out.id(), key, tone, at: this.out.now() }); for (const x of newest(this.list('said', (s) => s.key === key)).slice(40)) this.drop('said', x.id); }
  private call(me: Person, l: League, to: string, line?: Answer): Reply {
    const from = me.key!, race = this.next(l), rival = this.nameOf(to);
    if (!race) return no(`There are no ${leagueName(l)} rounds left this season.`);
    if (!line) return no('Pick what you want to say first.');
    if (from === to) return no("You can't call yourself out.");
    if (this.s.perks && this.sideOf(from) !== 'show') return no('Only a showman can call somebody out. Your answers in the press pen decide which side you are on.');
    if (this.shotTurn(l) && this.belt(l).holder === to) return no(`It's the turn of the sportsmen to go for the belt at ${race.track}. ${rival} can be called out again after that.`);
    if (!this.leagues(from).includes(l)) return no(`You have no ${leagueName(l)} seat.`);
    if (!this.racer(to) || !this.leagues(to).includes(l)) return no(`${rival} has no ${leagueName(l)} seat.`);
    if (!this.racer(to)!.id) return no(`${rival} has no Discord account on record, so they could never answer.`);
    if (this.busy(l, race.round, from)) return no(`You already have a call-out for ${race.track}.`);
    if (this.busy(l, race.round, to)) return no(`${rival} is already taken for ${race.track}. Get in earlier next time.`);
    const open = this.list('call', (c) => c.league === l && c.round === race.round && c.state === 'asked');
    if (open.some((c) => c.from === to && c.to === from)) return no(`${rival} has already called you out. Answer that one.`);
    if (open.some((c) => c.from === from)) return no('You are still waiting for an answer to your last one. Take it back first.');
    if (this.list('call', (c) => c.league === l && c.round === race.round && c.from === from && c.to === to && c.state === 'no').length) return no(`${rival} has already said no for ${race.track}.`);
    this.save('call', { id: this.out.id(), league: l, round: race.round, from, to, line: line.text, at: this.out.now(), state: 'asked' }); this.say(from, line.tone);
    this.tell({ key: to }, `${this.nameOf(from)} has called you out for ${race.track}${this.belt(l).holder === to ? ', with the belt on the line' : ''}: "${line.text}"`, 'now');
    return yes(`${rival} has until qualifying to answer.`);
  }
  private answerCall(me: Person, id: string, ok: boolean, line?: Answer): Reply {
    const c = this.p.call.get(id), track = c && this.grid.races.find((r) => r.round === c.round)?.track;
    if (!c || c.to !== me.key || c.state !== 'asked') return no('That call-out is over already.');
    if (this.next(c.league)?.round !== c.round) return no('Too late. Qualifying has started.');
    if (!ok) { const story = this.story_(c.to); this.save('call', { ...c, state: 'no', ...story }); if (this.s.perks) this.say(c.to, SILENCE); this.tell({ key: c.from }, `${this.nameOf(c.to)} turned your call-out down.`); this.duck(c); return yes(story.ducked ? 'They have been told, and so have the press.' : 'They have been told.'); }
    if (!line) return no('Pick what you want to say first.');
    for (const k of [c.from, c.to]) if (this.busy(c.league, c.round, k)) return no(k === me.key ? `You already have a call-out for ${track}.` : `${this.nameOf(k)} already has one for ${track}.`);
    this.save('call', { ...c, state: 'on', back: line.text, on: this.out.now() }); this.say(c.to, line.tone);
    if (this.belt(c.league).holder === c.to) this.save('belt', { ...this.belt(c.league), ducks: 0 });
    this.clear(c);
    this.tell({ key: c.from }, `${this.nameOf(c.to)} took your call-out for ${track}: "${line.text}"`);
    return yes("It's on. Everyone can see it in the Race Centre.");
  }
  private dropCall(me: Person, id: string): Reply { const c = this.p.call.get(id); if (!c || c.from !== me.key || c.state !== 'asked') return no('Too late to take that one back.'); this.save('call', { ...c, state: 'off' }); this.tell({ key: c.to }, `${this.nameOf(c.from)} took the call-out back.`, false); return yes('Taken back.'); }
  /** The holder can't hide: turning down or ignoring two in a row costs him the belt. */
  private duck(c: Call) {
    const b = this.belt(c.league); if (b.holder !== c.to) return;
    if (b.ducks + 1 < this.s.duckLimit) { this.save('belt', { ...b, ducks: b.ducks + 1 }); this.tell({ key: c.to }, 'Careful. Turn down one more in a row and the belt goes.'); return; }
    this.save('belt', { ...b, holder: null, since: c.round, defences: 0, ducks: 0, past: [...b.past, { key: b.holder!, round: b.since, defences: b.defences }] });
    this.tell({ key: c.to }, `You turned down ${this.s.duckLimit} call-outs in a row, so the ${leagueName(c.league)} belt is up for grabs.`);
  }
  private setBelt(me: Person, l: League, key: string): Reply { if (!me.admin) return no('Only administrators can do this.'); if (key && !this.racer(key)) return no('Pick a driver.'); const b = this.belt(l); this.save('belt', { ...b, holder: key || null, since: this.rounds(l).at(-1)?.round ?? 0, defences: 0, ducks: 0, past: b.holder ? [...b.past, { key: b.holder, round: b.since, defences: b.defences }] : b.past }); return yes('Done.'); }

  // ---------- Press pen ----------
  private answer(me: Person, id: string, pick: number, own: unknown): Reply {
    const a = this.p.ask.get(id), now = this.out.now(), q = a?.list[a.done], said = q?.answers[pick];
    if (!a || !this.mine(me, a) || !q || now >= a.until) return no(a?.boss ? 'The press have gone home.' : 'The press have gone home. They will be back after the next round.');
    if (!said) return no('Pick an answer first.');
    const text = own === undefined || own === null ? said.text : tidy(own, this.s.quoteLength); if (text.length < 2) return no('Write a few words, or use the answer as it is.');
    const bad = text === said.text ? undefined : foul(text, [...this.grid.racers.map((r) => r.name), ...this.grid.teams.map((t) => t.name)]); if (bad) return no(`The press won't print "${bad}". Change that and try again.`);
    this.say(a.key, said.tone);
    if (a.boss) return this.spoke(me, a, q, said, text);
    const was = a.reply ? this.p.quote.get(a.reply) : undefined;
    const team = a.of ?? this.teamAt(a.key, a.league, a.round), felt = (id: string) => { if (said.bond && team) this.felt(a.key, team, said.bond, `"${text}"`, id); };
    if (was) { felt(`${was.id}:reply`); this.save('quote', { ...was, reply: { text, tone: said.tone, at: now } }); this.tell(was.boss ? { team: was.team } : { key: was.key }, `${this.nameOf(a.key)} answered what you said: "${text}"`); }
    else {
      const quote = this.save('quote', { id: this.out.id(), key: a.key, league: a.league, round: a.round, track: a.track, q: q.text, text, tone: said.tone, at: now, on: q.id, ...(text !== said.text ? { own: true as const } : {}), ...(a.from ? { from: a.from } : {}), ...(said.who ?? q.rival ? { about: said.who ?? q.rival } : {}), ...(team ? { team } : {}), ...(said.does === 'beat' && q.rival ? { claim: 'open' as const } : {}), ...(a.pair ? { pair: a.pair } : {}) }); felt(quote.id);
      const where = a.track ? ` after ${a.track}` : q.id.startsWith('solo') ? ' by Loose Wheelnut' : ''; for (const k of a.pair ?? []) this.tell({ key: k }, `${this.nameOf(a.key)} was asked who wins between the two of you, and said: "${text}"`, false);
      if (said.who) this.tell({ key: said.who }, `${this.nameOf(a.key)} picked you as the driver of the day at ${a.track}.`);
      // Whoever was named may answer back, once.
      if (q.rival && this.racer(q.rival)?.id) { this.save('ask', { id: this.out.id(), key: q.rival, league: a.league, round: a.round, track: a.track, until: Math.max(a.until, now + 2 * DAY), done: 0, reply: quote.id, list: [{ id: 'reply', text: `${this.nameOf(a.key)} was asked about you${where}, and said: "${text}" Your answer?`, answers: this.replies() }] }); this.tell({ key: q.rival }, `${this.nameOf(a.key)} was asked about you${where}, and said: "${text}" You can answer in the press pen.`); }
    }
    this.save('ask', { ...a, done: a.done + 1 });
    return yes(a.done + 1 < a.list.length ? undefined : was ? 'Your answer is out.' : "That's all from the press. You can read it back in Paddock Talk.");
  }
  private skip(me: Person, id: string): Reply { const a = this.p.ask.get(id); if (!a || !this.mine(me, a)) return no('The press have gone home.'); this.save('ask', { ...a, done: a.done + 1 }); if (this.s.perks && a.reply && a.list[a.done].id === 'reply') { this.say(a.key, SILENCE); return yes('You let it go.'); } return yes(); }
  private replies = () => (this.s.perks ? REPLY : REPLIES);
  /** How many more times he can join in this week, and what he can't answer twice. */
  private jumpsLeft(key: string) { const l = this.list('quote', (q) => q.on === 'jump' && q.key === key && !q.down); return { left: Math.max(0, 3 - l.filter((q) => this.out.now() - q.at < 7 * DAY).length), had: l.map((q) => q.from!) }; }
  /** What he could say about it, or nothing: he only answers people he races, about something new, and never his own boss or whoever was asked about him, because that has a way to answer already. */
  private jumpLines(me: Person, q: Quote): Answer[] {
    const key = me.key!, now = this.out.now(), l = q.league; if (q.down || q.on === 'jump' || q.key === key || q.about === key || now - q.at > this.s.pressDays * DAY || !this.leagues(key).includes(l)) return [];
    const team = this.teamIn(key, l); if (q.boss && (this.runs(me, q.team!) || team === q.team)) return [];
    const on = this.sort(q).on, r = q.track ? this.rounds(l).find((r) => r.round === q.round) : undefined, w = !q.boss && r ? ahead(r, key, q.key) : undefined, t = this.grid.table[l].map((x) => x.key), i = t.indexOf(key), j = t.indexOf(q.key);
    return jumpsFor({ id: q.id, on, boss: q.boss, tone: q.tone, own: q.own ?? (!/^(solo|verdict|day)/.test(on ?? '') && heard(on ?? '', q.q, q.text, q.boss).pick < 0), safe: q.safe, me: !!q.pair?.includes(key), mates: !q.boss && !!team && team === (q.team ?? this.teamAt(q.key, l, q.round)), track: q.track || undefined, next: this.next(l)?.track, ...(w ? { race: w === key ? 'ahead' as const : 'behind' as const } : {}), ...(!q.boss && i >= 0 && j >= 0 ? { table: i < j ? 'ahead' as const : 'behind' as const } : {}) }, key);
  }
  /** Everything he could join in on now, with the lines for each. */
  private jumps(me: Person) {
    const { left, had } = this.jumpsLeft(me.key!), out: Record<string, Answer[]> = {}; if (this.sideOf(me.key!) !== 'show' || !left) return out;
    for (const q of newest(this.list('quote', (q) => !q.down && !had.includes(q.id) && this.out.now() - q.at < this.s.pressDays * DAY)).slice(0, PAGE)) { if (this.list('quote', (x) => x.on === 'jump' && x.from === q.id && !x.down).length >= 3) continue; const l = this.jumpLines(me, q); if (l.length) out[q.id] = l; }
    return out;
  }
  /** A showman says something about what somebody else said. Whoever he answers gets to let it go or hit back. */
  private jump(me: Person, id: string, pick: number, line: string, own: unknown): Reply {
    const now = this.out.now(), q = this.p.quote.get(id), mine = this.jumpsLeft(me.key!); if (!this.s.perks) return no("That button isn't known. Please load the page again.");
    if (this.sideOf(me.key!) !== 'show') return no('Only a showman can jump in on what somebody else says.');
    if (!q || q.down || q.on === 'jump') return no("That quote isn't there any more.");
    if (q.key === me.key || (q.boss && this.runs(me, q.team!))) return no('Those are your own words.'); if (now - q.at > this.s.pressDays * DAY) return no('That one is old news. Pick something newer.');
    if (mine.had.includes(id)) return no('You have had your say on this one.'); if (!mine.left) return no('That was three times this week. The press want to hear somebody else as well.');
    if (this.list('quote', (x) => x.on === 'jump' && x.from === id && !x.down).length >= 3) return no('Three drivers have jumped in on this one already.');
    const lines = this.jumpLines(me, q), said = lines[pick]; if (!lines.length) return no("You can't join in on this one."); if (!said) return no('Pick an answer first.'); if (said.text !== line) return no('Something has just changed. Please pick your answer again.');
    const text = own === undefined || own === null ? said.text : tidy(own, this.s.quoteLength); if (text.length < 2) return no('Write a few words, or use the answer as it is.');
    const bad = text === said.text ? undefined : foul(text, [...this.grid.racers.map((r) => r.name), ...this.grid.teams.map((t) => t.name)]); if (bad) return no(`The press won't print "${bad}". Change that and try again.`);
    const team = this.teamIn(me.key!, q.league), who = this.speaker(q); this.say(me.key!, said.tone);
    const x = this.save('quote', { id: this.out.id(), key: me.key!, league: q.league, round: q.round, track: q.track, q: `${who.charAt(0).toUpperCase()}${who.slice(1)} said: "${q.text}"`, text, tone: said.tone, at: now, on: 'jump', from: id, ...(q.boss ? {} : { about: q.key }), ...(team ? { team } : {}) }), told = `${this.nameOf(me.key!)} jumped in on what you said: "${text}"`;
    if (q.boss) this.tell({ team: q.team }, told);
    else if (this.racer(q.key)?.id) { this.save('ask', { id: this.out.id(), key: q.key, league: q.league, round: q.round, track: q.track, until: now + 3 * DAY, done: 0, reply: x.id, list: [{ id: 'reply', text: `${told} Your answer?`, answers: REPLY }] }); this.tell({ key: q.key }, `${told} Let it go or hit back in the press pen.`); }
    return yes('You have had your say. It is under their words in Paddock Talk.');
  }
  /** Who said it, as in "what Hax said". */
  private speaker = (q: Quote) => (q.boss ? q.by ?? `the boss of ${q.team}` : this.nameOf(q.key));
  private wasSaid = (q: Quote) => (q.boss ? { team: q.team } : { key: q.key });
  /** The whole quote, or only what the rival answered. Whoever said it is told. */
  private takeDown(me: Person, id: string, reply: boolean): Reply {
    if (!me.admin) return no('Only administrators can do this.');
    const q = this.p.quote.get(id); if (!q || q.down || (reply && !q.reply)) return no("That quote isn't there any more.");
    const done = yes('Taken down. It can take two minutes to disappear everywhere.');
    if (reply) { const { reply: gone, ...rest } = q; this.save('quote', rest); this.drop('bond', `${id}:reply`); this.forget(gone!.text, q.about ? this.nameOf(q.about) : 'a driver'); if (q.about) this.tell({ key: q.about }, `An administrator took down your answer to ${this.speaker(q)}.`); return done; }
    this.gone(q); this.tell(this.wasSaid(q), `An administrator took down what you said${q.track ? ` after ${q.track}` : ' to the press'}.`); return done;
  }
  /** Takes a quote away, and everything that hangs on it. */
  private gone(q: Quote) {
    this.save('quote', { ...q, down: true }); for (const b of [q.id, `${q.id}:reply`, `${q.id}:boss`]) this.drop('bond', b);
    for (const a of this.list('ask', (a) => a.reply === q.id || a.from === q.id)) this.drop('ask', a.id);
    if (q.reply) { this.forget(q.reply.text, q.about ? this.nameOf(q.about) : 'a driver'); if (q.about) this.lost({ key: q.about }, this.speaker(q)); }
    this.forget(q.text, this.speaker(q), q.id);
  }
  private lost(to: { key?: string; team?: string }, name: string) { this.tell(to, `An administrator took down what ${name} said, so your answer to it is gone too.`); }
  /** Words that were taken down live on in questions about them, in the answers to those, and in the news. They go there as well. */
  private forget(words: string, name: string, id?: string) {
    const said = `"${words}"`, has = (t: string) => words.length > 8 && t.includes(said); // "Yes." could be anybody's
    for (const n of this.list('news', (n) => has(n.text))) this.drop('news', n.id);
    for (const n of this.list('note', (n) => has(n.text))) this.drop('note', n.id);
    for (const a of this.list('ask', (a) => a.list.some((q, i) => i >= a.done && has(q.text)))) { const list = a.list.filter((q, i) => i < a.done || !has(q.text)); if (list.length) this.save('ask', { ...a, list }); else this.drop('ask', a.id); }
    for (const x of this.list('quote', (x) => !x.down && ((!!id && x.from === id) || has(x.q)))) { if (this.p.quote.get(x.id)?.down) continue; this.gone(x); this.lost(this.wasSaid(x), name); }
  }
  /** Leaves out the jokes around a quote, or lets them back in. The words themselves stay. */
  private plain(me: Person, id: string, on: boolean): Reply {
    if (!me.admin) return no('Only administrators can do this.');
    const q = this.p.quote.get(id); if (!q || q.down) return no("That quote isn't there any more.");
    const { plain: _, ...rest } = q; this.save('quote', on ? { ...rest, plain: true } : rest); return yes(on ? 'The feed now reports this one in plain words.' : 'Back to normal.');
  }
  // ---------- Team bosses and the press ----------
  private mine = (me: Person, a: Ask) => (a.boss ? this.runs(me, a.boss) && (!a.only || a.only === me.id || this.s.mode !== 'open') : a.key === me.key);
  private bossesOf = (team: string) => this.grid.teams.find((t) => t.name === team)?.bosses ?? [];
  /** Drives for the team and doesn't run it. */
  private employed = (team: string) => this.grid.racers.filter((r) => !(r.id && this.bossesOf(team).includes(r.id)) && r.seats.some((s) => s.team === team && s.role !== 'one-off'));
  private teamAt = (key: string, l: League, round: number) => this.rounds(l).find((r) => r.round === round)?.races.map((x) => x.team[key]).find(Boolean) ?? this.teamIn(key, l);
  /** Something that says how he gets on with his team. Only what everybody could see: a private offer or talk never comes here. */
  private felt(key: string, team: string, by: number, why: string, id = this.out.id()) { this.save('bond', { id, key, team, by, why, at: this.out.now() }); for (const x of newest(this.list('bond', (b) => b.key === key && b.team === team)).slice(20)) this.drop('bond', x.id); }
  /** How a driver gets on with his team, from -100 to 100. A deal for next season counts for a lot, whichever way it goes. */
  bond(key: string, team: string) {
    const next = this.racer(key)?.next, all = this.list('bond', (b) => b.key === key && b.team === team).sort((a, b) => a.at - b.at), v = all.reduce((v, b) => Math.max(-100, Math.min(100, v + b.by * 10)), next === team ? 30 : next ? -30 : 0);
    return { v, says: bondLabel(v), why: [...newest(all).slice(0, 3).map((b) => ({ text: b.why, up: b.by > 0 })), ...(next ? [{ text: next === team ? 'Has signed for next season' : `Leaves for ${next} after this season`, up: next === team }] : [])].slice(0, 3) };
  }
  /** What the boss said is out. It may bind him, and his drivers are asked what they make of it. */
  private spoke(me: Person, a: Ask, q: Question, said: Answer, text: string): Reply {
    const team = a.boss!, now = this.out.now(), d = said.does, about = q.rival, hard = said.tone > 0, only = this.bossesOf(team), by = me.key ? this.nameOf(me.key) : only.length === 1 ? this.grid.racers.find((r) => r.id === only[0])?.name : undefined;
    const quote = this.save('quote', { id: this.out.id(), key: a.key, league: a.league, round: a.round, track: a.track, q: q.text, text, tone: said.tone, at: now, on: q.id, team, boss: true, ...(text !== said.text ? { own: true as const } : {}), ...(by ? { by } : {}), ...(about ? { about } : {}), ...(d === 'safe' ? { safe: true as const } : {}), ...(d === 'look' || d === 'full' ? { looking: d === 'look' } : {}), ...(d === 'target' ? { target: said.place } : {}) });
    this.save('ask', { ...a, done: a.done + 1 });
    const his = this.employed(team), him = about ? this.racer(about) : undefined, here = !!him && his.some((r) => r.key === about);
    if (him && here && !/^(took|returned)\b/.test(q.id) && (d === 'safe' || said.tone === 2)) this.felt(him.key, team, d === 'safe' ? 1 : -1, d === 'safe' ? 'You promised in public that the seat is safe' : `You said about them: "${text}"`, `${quote.id}:boss`);
    const put = (key: string, list: Question[], reply?: string) => // an answer to words about him goes under them; one to words about the team stands on its own
      this.save('ask', { id: this.out.id(), key, league: a.league, round: a.round, track: a.track, until: now + this.s.pressDays * DAY, done: 0, list, of: team, ...(reply ? { reply } : { from: quote.id }) });
    if (him?.id && !(this.bossesOf(team).includes(him.id))) {
      put(him.key, [/^(took|returned)\b/.test(q.id) ? backQuestion('after', team, text, a.round + quote.id.length) : here ? backQuestion(hard ? 'pushed' : 'backed', team, text, a.round + quote.id.length) : { id: 'reply', text: `The boss of ${team} was asked about you, and said: "${text}" Your answer?`, answers: this.replies() }], quote.id);
      this.tell({ key: him.key }, `${here ? `Your team boss at ${team}` : `The boss of ${team}`} was asked about you, and said: "${text}" You can answer in the press pen.`);
    } else if (!about) for (const r of his) {
      // Not after every word he says: once a week is enough.
      if (!r.id || !r.seats.some((s) => s.team === team && s.role === 'main') || now - (this.p.mark.get(`back:${r.key}`)?.at ?? 0) < (this.s.mode === 'open' ? 6 * DAY : 1)) continue;
      this.save('mark', { id: `back:${r.key}`, at: now }); put(r.key, [backQuestion(hard ? 'hard' : 'soft', team, text, a.round + r.key.length)]);
      this.tell({ key: r.key }, `Your team boss at ${team} told the press: "${text}" They would like to know what you make of it.`);
    }
    const shows = d === 'safe' ? 'That is a promise now. If you let them go, everyone will see it next to the move.' : d === 'look' ? `The Transfers page now says ${team} are looking for a driver.` : d === 'target' ? `${team}'s page now says you are aiming for that. It gets checked at the end of the season.` : undefined;
    return yes(shows ?? (a.done + 1 < a.list.length ? undefined : "That's all from the press. You can read it back in Paddock Talk."));
  }
  /** Two teams with the same boss are one family: moving between them is not leaving. */
  private family = (a: string, b?: string) => a === b || (!!b && this.bossesOf(a).some((x) => this.bossesOf(b).includes(x)));
  /** Keeps track of who runs each team, so that a new boss is noticed the moment an administrator changes the list. */
  private watchBosses(now: number) {
    for (const t of this.grid.teams) {
      const w = this.p.watch.get(t.name); if (!w) { if (t.bosses.length) this.save('watch', { id: t.name, here: Object.fromEntries(t.bosses.map((b) => [b, 0])), gone: {} }); continue; }
      const came = t.bosses.filter((b) => w.here[b] === undefined), went = Object.keys(w.here).filter((b) => !t.bosses.includes(b)); if (!came.length && !went.length) continue;
      this.save('watch', { id: t.name, here: Object.fromEntries(t.bosses.map((b) => [b, w.here[b] ?? now])), gone: { ...w.gone, ...Object.fromEntries(went.map((b) => [b, now])) } });
    }
  }
  /** The latest change at the top of a team, if it was in the last weeks. Somebody added next to the old boss is not a change: somebody has to have gone. */
  private reign(team: string): (Reign & { user?: string; before?: string }) | undefined {
    const now = this.out.now(), at = (d: string) => Date.parse(`${d}T12:00:00Z`), w = this.p.watch.get(team), name = (user: string) => this.grid.racers.find((r) => r.id === user), key = (n?: string) => (n ? this.grid.racers.find((r) => r.name === n)?.key : undefined);
    const seen = Object.entries(w?.here ?? {}).filter(([, t]) => t > 0).sort((a, b) => b[1] - a[1]).flatMap(([user, t]) => { const old = Object.entries(w!.gone).filter(([u, g]) => u !== user && Math.abs(g - t) < 7 * DAY).sort((a, b) => b[1] - a[1])[0], me = name(user); return old && now - t < 45 * DAY ? [{ team, user, key: me?.key, name: me?.name ?? `the new boss of ${team}`, since: new Date(t).toISOString().slice(0, 10), after: name(old[0])?.name, before: name(old[0])?.key, ...(w!.gone[user] ? { back: true } : {}) }] : []; })[0];
    if (seen) return seen;
    const told = (this.grid.reigns ?? []).filter((r) => r.team === team && !r.until && at(r.since) <= now + DAY && now - at(r.since) < 45 * DAY).at(-1); const only = this.bossesOf(team); return told && { ...told, user: told.key ? this.racer(told.key)?.id : only.length === 1 ? only[0] : undefined, before: key(told.after) };
  }
  /** Drivers who used to be theirs and drive for somebody else now. The one who left last comes first. */
  private exes = (team: string) => this.grid.racers.filter((r) => r.was?.includes(team) && !this.isBoss(team, r.key)).sort((a, b) => a.was!.indexOf(team) - b.was!.indexOf(team));
  /** The last final round of a league, if it was only days ago and the results have had time to sink in. */
  private lately(l: League): RoundFacts | undefined {
    const now = this.out.now(), last = this.rounds(l).filter((r) => r.final).at(-1), mark = last && this.p.mark.get(`${l}:${last.round}`), date = last && this.dateOf(last.round);
    return last && mark && date && now - mark.at >= (this.s.mode === 'open' ? 18 * 60 * MIN : 0) && now - Date.parse(`${date}T20:00:00Z`) < (this.s.pressDays + 2) * DAY ? last : undefined;
  }
  private dateOf = (round: number) => this.grid.races.find((r) => r.round === round)?.date;
  /** Something changed for a driver: a move, a new contract, a new boss. The press don't wait for the next round to ask him about it. */
  private happened(now: number) {
    const at = (d: string) => Date.parse(`${d}T12:00:00Z`), done = (id: string) => { const m = `event:${id}`; if (this.p.mark.has(m)) return true; this.save('mark', { id: m, at: now }); return false; };
    const put = (key: string | undefined, kind: Parameters<typeof backQuestion>[0], team: string, x: { name?: string; old?: string }, about: string, seed?: number) => {
      const r = this.racer(key), l = this.grid.teams.find((t) => t.name === team)?.league; if (!r?.id || !l) return;
      const q = backQuestion(kind, team, '', seed ?? [...r.key].reduce((n, c) => n + c.charCodeAt(0), 0), x), last = this.rounds(l).filter((y) => y.final).at(-1);
      this.save('ask', { id: this.out.id(), key: r.key, league: l, round: last?.round ?? 0, track: '', until: now + this.s.pressDays * DAY, list: [q], done: 0, of: kind === 'ahead' || kind === 'own' ? this.homeTeam(r.key) : team }); this.tell({ key: r.key }, `The press want a word about ${about}. One question, and your answer goes into Paddock Talk on the website.`);
    };
    for (const m of (this.grid.moves ?? []).filter((m) => !m.hush && now - at(m.date) < 3 * DAY && !this.isBoss(m.team, m.key))) {
      const r = this.racer(m.key), old = r?.was?.find((t) => t !== m.team), moved = (this.grid.moves ?? []).some((o) => o.key === m.key && o.kind === 'in' && !o.next && o.team !== m.team && Math.abs(at(o.date) - at(m.date)) < 7 * DAY); if (!r || done(`${m.key}:${m.kind}:${m.team}:${m.date}`)) continue;
      if (m.kind === 'stays') put(m.key, 'stays', m.team, {}, `your new deal with ${m.team}`);
      else if (m.kind === 'in' && m.next) { const home = this.homeTeam(m.key); if (home && home !== m.team) put(m.key, this.isBoss(home, m.key) ? 'own' : 'ahead', m.team, { old: home }, `your move to ${m.team} next season`); }
      else if (m.kind === 'in') { if (old && this.family(old, m.team)) continue; if (old) put(m.key, 'joined', m.team, { old }, `your move to ${m.team}`, (this.grid.moves ?? []).some((o) => o.key === m.key && o.kind === 'out' && o.by === 'team') ? 1 : undefined); else put(m.key, r.deals.length < 2 && !this.rounds().some((x) => finish(x, m.key) !== undefined) ? 'rookie' : 'signed', m.team, {}, `signing for ${m.team}`); }
      // Let go, with nothing else yet. Whoever was promised his seat gets a sharper question about it (kept).
      else if (m.by === 'team' && !moved && !this.list('quote', (q) => !!q.safe && !q.down && q.about === m.key && q.team === m.team).length) put(m.key, 'dropped', m.team, {}, `leaving ${m.team}`);
    }
    for (const t of this.grid.teams) {
      const r = this.reign(t.name); if (!r || now - at(r.since) >= 14 * DAY || done(`boss:${t.name}:${r.key ?? r.user}:${r.since}`)) continue;
      for (const d of this.employed(t.name)) if (d.key !== r.key && d.key !== r.before && d.seats.some((s) => s.team === t.name && s.role === 'main')) put(d.key, r.back ? 'back' : 'new', t.name, { name: r.name, old: r.after ?? 'the old boss' }, `the new boss at ${t.name}`, r.after ? undefined : 0);
      if (r.before && !r.back) put(r.before, 'handed', t.name, { name: r.name }, `handing ${t.name} over`);
    }
    // Somebody who stood in for a while.
    for (const c of this.grid.reigns ?? []) if (c.until && c.key && now - at(c.until) < 45 * DAY && now >= at(c.until) && !done(`stood:${c.team}:${c.key}`)) put(c.key, 'stood', c.team, {}, `your time in charge of ${c.team}`);
  }
  /** Drivers who have signed for somebody else for next season, the newest first. Not the boss himself, and not a move within the family. */
  private leaving = (team: string) => (this.grid.moves ?? []).filter((m) => m.kind === 'in' && !!m.next && !m.hush && this.homeTeam(m.key) === team && !this.family(team, m.team) && !this.isBoss(team, m.key) && !(this.racer(m.key)!.until! > this.grid.season) && this.recent(m)).sort((a, b) => b.date.localeCompare(a.date));
  private recent = (m: Transfer) => this.out.now() - Date.parse(`${m.date}T12:00:00Z`) < 4 * DAY;
  /** Deals a boss hasn't been asked about yet. */
  private unasked(team: string): { on: string; key: string; story: Partial<BossStory> }[] {
    const name = (key: string): Name => ({ key, name: this.nameOf(key) }), seats = (key: string) => this.racer(key)?.seats[0]?.team, out: { on: string; key: string; story: Partial<BossStory> }[] = [];
    for (const m of (this.grid.moves ?? []).filter((m) => m.team === team && !m.hush && this.recent(m) && !this.isBoss(team, m.key)).sort((a, b) => b.date.localeCompare(a.date))) {
      if (m.kind === 'out') { const to = seats(m.key); if (to && to !== team && this.family(team, to)) continue; }
      const on = m.kind === 'stays' ? 'stays' : m.kind === 'out' ? (m.by === 'team' ? 'released' : 'gone') : m.next ? 'ahead' : 'signed'; out.push({ on, key: m.key, story: { [on]: name(m.key) } });
    }
    for (const m of this.leaving(team)) out.push({ on: 'leaving', key: m.key, story: { leaving: { ...name(m.key), other: m.team } } });
    // In the interview he had this week, or on its own before. A question that doesn't name the driver counts for whoever it was about then.
    const had = this.list('ask', (a) => a.boss === team).flatMap((a) => a.list.map((q) => ({ on: q.id.replace(/-\d+$/, ''), key: q.rival, at: a.until })));
    return out.filter((d) => !this.p.mark.has(`deal:${team}:${d.on}:${d.key}`) && !had.some((h) => h.on === d.on && (!h.key || h.key === d.key)));
  }
  /** What there is to ask a boss about. `fresh`: his team's last round is recent, and its results have had a day to sink in. */
  bossStory(team: string): BossStory | null {
    const t = this.grid.teams.find((x) => x.name === team), now = this.out.now(); if (!t) return null;
    const l = t.league, all = this.rounds(l).filter((r) => r.final), last = all.at(-1), date = last && this.dateOf(last.round), fresh = !!this.lately(l);
    const own = new Set(this.employed(team).map((r) => r.key)), who = (key?: string): Name | undefined => (key ? { key, name: this.nameOf(key) } : undefined), later = this.grid.races.filter((r) => r.lock[l] > now && !this.raced(l, r.round));
    const cars = (r: RoundFacts) => { const m = new Map<string, Finish>(); for (const x of r.races) for (const [k, y] of Object.entries(x.team)) if (y === team && x.place[k] !== undefined) { const f = x.place[k], had = m.get(k); if (had === undefined || had === 'DNF' || (f !== 'DNF' && f < had)) m.set(k, f); } return [...m]; };
    const moved = (this.grid.moves ?? []).filter((m) => m.team === team && !m.hush && !(m.kind === 'out' && this.racer(m.key)?.seats[0] && this.racer(m.key)!.seats[0].team !== team && this.family(team, this.racer(m.key)!.seats[0].team)) && now - Date.parse(`${m.date}T12:00:00Z`) < 4 * DAY && !this.isBoss(team, m.key)).sort((a, b) => b.date.localeCompare(a.date)), move = (f: (m: NonNullable<Grid['moves']>[number]) => boolean) => who(moved.find(f)?.key);
    const s: BossStory = { team, track: last?.track ?? '', next: later[0]?.track, left: later.length, ...(later[0] && last && date ? { wait: Math.round((Date.parse(later[0].date) - Math.max(now, Date.parse(date))) / DAY) } : {}), seats: 0 };
    s.released = move((m) => m.kind === 'out' && m.by === 'team'); s.gone = move((m) => m.kind === 'out' && !m.by); s.signed = move((m) => m.kind === 'in' && !m.next); s.ahead = move((m) => m.kind === 'in' && !!m.next); const off = this.leaving(team)[0]; if (off) s.leaving = { ...who(off.key)!, other: off.team }; s.stays = move((m) => m.kind === 'stays');
    if (last && fresh) {
      const c = cars(last), at = (n: number) => c.find(([, f]) => f === n)?.[0]; s.win = who(at(1)); if (s.win && this.isBoss(team, s.win.key)) s.win = undefined; const pod = at(2) ?? at(3); s.podium = pod && !this.isBoss(team, pod) ? who(pod) : undefined;
      s.double = c.length >= 2 && c.filter(([, f]) => f !== 'DNF' && f <= 10).length >= 2; s.out = c.length >= 2 && c.every(([, f]) => f === 'DNF');
      let dry = 0; for (const r of [...all].reverse()) { const x = cars(r); if (!x.length) continue; if (x.some(([, f]) => f !== 'DNF' && f <= 10)) break; dry++; } s.dry = dry;
    }
    for (const r of this.list('rumour', (r) => own.has(r.key) && r.team !== team && (r.state === 'waiting' || r.state === 'talks') && now - r.at < 7 * DAY)) s.linked ??= { ...who(r.key)!, other: r.team };
    for (const o of this.list('offer', (o) => own.has(o.key) && o.state === 'on' && o.level === 'everyone' && now - o.at < 7 * DAY)) s.openTo ??= who(o.key);
    // What his own drivers said about the team lately, if it was a real compliment or a real complaint.
    for (const b of newest(this.list('bond', (b) => b.team === team && own.has(b.key) && now - b.at < 7 * DAY && b.why.startsWith('"')))) { const x = { ...who(b.key)!, said: b.why.slice(1, -1) }; if (b.by <= -2 || (b.by < 0 && this.bond(b.key, team).v <= -20)) s.cold ??= x; else if (b.by >= 2) s.warm ??= x; }
    const mains = this.grid.racers.filter((r) => r.seats.some((x) => x.team === team && x.role === 'main')), duel = { a: 0, b: 0 };
    if (mains.length === 2) { const [a, b] = mains; for (const r of all) if (cars(r).filter(([k]) => k === a.key || k === b.key).length === 2) { const w = ahead(r, a.key, b.key); if (w === a.key) duel.a++; else if (w === b.key) duel.b++; } const d = duel.a - duel.b, [low, high] = d > 0 ? [b, a] : [a, b]; if (Math.abs(d) >= 3 && own.has(low.key)) s.behind = { ...who(low.key)!, other: high.name }; }
    // The boss himself: is he new, is he back, and does he drive for them as well?
    const reign = this.reign(team), him = reign?.user && t.bosses.includes(reign.user) ? reign.user : undefined, driving = (id?: string) => this.grid.racers.some((r) => r.id === id && r.seats.some((x) => x.team === team));
    if (reign && him) { s.took = { ...(reign.before ? { key: reign.before } : {}), ...(reign.after ? { other: reign.after } : {}) }; if (reign.back) s.back = true; const prior = all.at(-2); s.first = fresh && !!date && reign.since <= date && (!prior || reign.since > (this.dateOf(prior.round) ?? '')); }
    s.drives = driving(him ?? (t.bosses.length === 1 ? t.bosses[0] : undefined));
    // Drivers who left, and how they are doing where they are now.
    for (const r of this.exes(team)) {
      const night = this.lately(l), f = night && finish(night, r.key), then = night && this.teamAt(r.key, l, night.round), seat = r.seats.find((x) => x.league === l && x.role !== 'one-off'), x = { ...who(r.key)!, other: seat?.team ?? '' }, i = this.grid.table[l].findIndex((y) => y.key === r.key) + 1, raced = all.filter((y) => finish(y, r.key) !== undefined).length;
      if (then && !this.family(team, then)) { if (typeof f === 'number' && f <= 3) s.exGood ??= { ...x, other: then, place: ordinal(f) } as Ex; if (f === 'DNF' || (typeof f === 'number' && f > 12)) s.exBad ??= { ...x, other: then, result: f === 'DNF' ? "didn't finish" : `finished ${ordinal(f)}` }; }
      if (!seat || this.family(team, seat.team)) continue;
      if (raced >= 3 && i > 0 && i <= 5) s.exHigh ??= { ...x, place: ordinal(i) }; else if (raced >= 3 && i >= 15) s.exLow ??= { ...x, place: ordinal(i) };
    }
    const held = this.grid.racers.filter((r) => r.next === team); s.seats = Math.max(0, 2 - held.length); s.unsigned = who(mains.find((r) => !r.next && own.has(r.key))?.key);
    const table = this.grid.makers?.[l] ?? [], i = table.indexOf(team); if (i >= 0 && last) { s.pos = i + 1; s.above = table[i - 1]; s.below = table[i + 1]; }
    return s;
  }
  private isBoss = (team: string, key: string) => { const id = this.racer(key)?.id; return !!id && this.bossesOf(team).includes(id); };
  /** At most one interview a week for each team, and only if there is a story in it. */
  private interviews(now: number) {
    // A result can be put right after the press have been: who was in which car, or a penalty. A question that no longer holds goes, unless it was answered.
    for (const a of this.list('ask', (a) => !!a.boss && !a.done && now < a.until && this.lately(a.league)?.round === a.round)) {
      const s = this.bossStory(a.boss!), holds = new Set(s ? bossFair(s).map((x) => x.of.id) : []), list = a.list.filter((q) => { const id = q.id.replace(/-\d+$/, ''); return !['win', 'podium', 'double', 'out', 'dry'].includes(id) || holds.has(id); });
      if (list.length === a.list.length) continue; if (list.length) this.save('ask', { ...a, list }); else { this.drop('ask', a.id); this.drop('mark', `boss:${a.boss}`); }
    }
    for (const t of this.grid.teams) {
      const key = `team:${t.name}`, had = this.p.mark.get(`boss:${t.name}`); if (!t.bosses.length || (had && now - had.at < (this.s.mode === 'open' ? 7 * DAY : MIN)) || this.list('ask', (a) => a.boss === t.name && !a.deal && a.done < a.list.length && now < a.until).length) continue;
      const s = this.bossStory(t.name); if (!s) continue;
      const asked = newest(this.list('mark', (m) => m.id.startsWith(`bossed:${t.name}:`))), id = (m: Mark) => m.id.slice(`bossed:${t.name}:`.length), rested = (x: { id: string; rest?: number }) => !!x.rest && asked.some((m) => id(m).replace(/-\d+$/, '') === x.id && now - m.at < x.rest! * DAY);
      if (!bossFair(s, rested).some((x) => x.big)) continue;
      const last = this.rounds(t.league).filter((r) => r.final).at(-1), his = this.reign(t.name)?.user ?? (t.bosses.length === 1 ? t.bosses[0] : undefined), list = bossQuestions(s, asked.map(id), 2, `${t.name}:${last?.round ?? 0}:${asked.length}`, rested);
      this.save('mark', { id: `boss:${t.name}`, at: now }); for (const q of list) this.save('mark', { id: `bossed:${t.name}:${q.id}`, at: now });
      this.save('ask', { id: this.out.id(), key, boss: t.name, league: t.league, round: last?.round ?? 0, track: last?.track ?? '', until: now + this.s.pressDays * DAY, list, done: 0, ...(list.some((q) => q.own) && his ? { only: his } : {}) });
      const says = `The press want a word with the boss of ${t.name}. ${list.length === 1 ? 'One question' : 'Two questions'}, and what you say goes into Paddock Talk on the website.`, alone = list.some((q) => q.own) && his;
      this.tell({ team: t.name }, says, !alone); if (alone) this.note(alone, says);
    }
    // A deal doesn't wait for next week's interview: whoever signs a driver, or loses one, is asked about it while it is news. Two at a time is plenty.
    for (const t of this.grid.teams) if (t.bosses.length) {
      // First of all he is asked how it feels, in his weekly interview as well. One who was asked something else, and hasn't answered yet, gets that question instead: under a new id, so an answer to the old one can't land on it.
      for (const a of this.list('ask', (a) => a.boss === t.name && a.done < a.list.length && now < a.until)) {
        const list = a.list.map((q, i) => {
          const on = q.id.replace(/-\d+$/, ''), /* not every question names him */ key = q.rival ?? (on === 'signed' || on === 'ahead' ? this.bossStory(t.name)?.[on]?.key : undefined), other = on === 'leaving' ? this.leaving(t.name).find((m) => m.key === key)?.team : ''; if (i < a.done || !key || FEEL.has(q.id) || !['signed', 'ahead', 'leaving'].includes(on) || other === undefined) return q;
          const feel = bossFair({ team: t.name, track: '', left: 0, seats: 0, [on]: { key, name: this.nameOf(key), ...(other ? { other } : {}) } }).find((x) => x.of.id === on)!.asks.find((x) => FEEL.has(x.id))!; if (this.p.mark.has(`bossed:${t.name}:${feel.id}`)) return q;
          this.drop('mark', `bossed:${t.name}:${q.id}`); this.save('mark', { id: `bossed:${t.name}:${feel.id}`, at: now }); return feel;
        });
        if (list.some((q, i) => q !== a.list[i])) { this.drop('ask', a.id); this.save('ask', { ...a, id: this.out.id(), list }); }
      }
      const last = this.rounds(t.league).filter((r) => r.final).at(-1); let open = this.list('ask', (a) => a.boss === t.name && a.done < a.list.length && now < a.until).length;
      for (const d of this.unasked(t.name)) {
        if (open >= 2) break;
        const asks = bossFair({ team: t.name, track: last?.track ?? '', left: 0, seats: 0, ...d.story }).find((x) => x.of.id === d.on)!.asks, new_ = asks.filter((q) => !this.p.mark.has(`bossed:${t.name}:${q.id}`)), from = new_.length ? new_ : asks, q = new_.find((x) => FEEL.has(x.id)) ?? from[[...d.key].reduce((n, c) => n + c.charCodeAt(0), 0) % from.length];
        for (const id of [`deal:${t.name}:${d.on}:${d.key}`, `bossed:${t.name}:${q.id}`]) this.save('mark', { id, at: now });
        this.save('ask', { id: this.out.id(), key: `team:${t.name}`, boss: t.name, league: t.league, round: last?.round ?? 0, track: '', until: now + this.s.pressDays * DAY, list: [q], done: 0, deal: true }); open++;
        const n = this.nameOf(d.key); this.tell({ team: t.name }, `The press want a word with the boss of ${t.name} about ${({ signed: `signing ${n}`, ahead: `signing ${n} for next season`, stays: `keeping ${n}`, released: `letting ${n} go`, gone: `${n} leaving`, leaving: `${n} leaving after this season` } as Record<string, string>)[d.on]}. One question, and what you say goes into Paddock Talk on the website.`);
      }
    }
  }
  /** Promises and targets are held against what happened. */
  private kept() {
    for (const q of this.list('quote', (q) => !!q.boss && !q.down)) {
      if (q.safe && !q.broken) {
        const day = new Date(q.at).toISOString().slice(0, 10), out = (this.grid.moves ?? []).find((m) => m.kind === 'out' && m.by === 'team' && m.key === q.about && m.team === q.team && m.date >= day); if (!out) continue;
        this.save('quote', { ...q, broken: out.date }); const now = this.out.now(), r = this.racer(q.about);
        this.tell({ team: q.team }, `You said in public that ${this.nameOf(q.about!)}'s seat was safe. What you said is now shown next to the move on the Transfers page.`);
        if (r?.id) { this.save('ask', { id: this.out.id(), key: r.key, league: q.league, round: q.round, track: q.track, until: now + this.s.pressDays * DAY, done: 0, from: q.id, of: q.team, list: [backQuestion('broken', q.team!, q.text, 0)] }); this.tell({ key: r.key }, `The press remember what ${q.team} said about your seat. They would like to hear from you.`); }
      }
      if (q.target && q.met === undefined) { const l = q.league, i = (this.grid.makers?.[l] ?? []).indexOf(q.team!), over = this.grid.races.length > 0 && this.grid.races.every((r) => this.rounds(l).some((x) => x.round === r.round && x.final)); if (over && i >= 0) this.save('quote', { ...q, met: i + 1 <= q.target }); }
    }
  }
  /** Each team's newest word on it, if it still stands. */
  private word<T>(f: (q: Quote) => T | undefined, days = 400) { const out = new Map<string, T>(); for (const q of newest(this.list('quote', (q) => !!q.boss && !q.down && this.out.now() - q.at < days * DAY))) { const x = f(q); if (x !== undefined && !out.has(q.team!)) out.set(q.team!, x); } return out; }

  mood(key: string): { v: number; says: string; n: number; shown: boolean } { const t = this.list('said', (s) => s.key === key).sort((a, b) => a.at - b.at).map((s) => s.tone), v = moodOf(t); return { v, says: key.startsWith('team:') ? bossLabel(v) : label(v), n: t.length, shown: t.length >= (key.startsWith('team:') ? 2 : this.s.answersToShow) }; } // a boss's first interview is two questions, and drivers want to know before they sign
  private story(r: RoundFacts, key: string): Story {
    const all = this.rounds(r.league).filter((x) => x.round <= r.round), last = all.filter((x) => x.round < r.round).at(-1), best = all.map((x) => finish(x, key)), nums = best.filter((p): p is number => typeof p === 'number');
    const every = all.flatMap((x) => x.races.map((y) => y.place[key])).filter((p): p is number => typeof p === 'number'); let run = 0; for (const p of [...best].reverse()) { if (typeof p === 'number' && p <= 10) run++; else break; }
    const team = r.races.map((x) => x.team[key]).find(Boolean), mate = team ? [...new Set(r.races.flatMap((x) => Object.keys(x.team).filter((k) => k !== key && x.team[k] === team)))][0] : undefined, front = mate ? ahead(r, key, mate) : null;
    const t = this.grid.table[r.league], i = t.findIndex((x) => x.key === key), c = this.list('call', (c) => c.league === r.league && c.round === r.round && c.state === 'done' && !c.void && (c.from === key || c.to === key))[0], other = c && (c.from === key ? c.to : c.from);
    const later = this.grid.races.filter((x) => x.round > r.round), races = all.filter((x) => finish(x, key) !== undefined), place = finish(r, key)!, prior = races.filter((x) => x.round < r.round), old = prior.map((x) => finish(x, key)!), teamIn = (x: RoundFacts, k = key) => x.races.map((y) => y.team[k]).find(Boolean);
    const inRow = (most: number) => { let n = 0; for (const p of [...best].reverse()) { if (typeof p === 'number' && p <= most) n++; else break; } return n; }, racer = this.racer(key), roles = racer?.seats.filter((x) => x.league === r.league && x.team === team).map((x) => x.role) ?? [], reserve = roles.length > 0 && roles.every((x) => x === 'reserve' || x === 'one-off');
    const alone = (x: RoundFacts) => x.races.length === 1, step = (x: RoundFacts, k: string) => { const [me, them] = [x.races[0].place[key], x.races[0].place[k]]; return typeof me === 'number' && typeof them === 'number' && Math.abs(me - them) === 1 ? me - them : 0; };
    const near = alone(r) ? Object.keys(r.races[0].place).find((k) => k !== mate && step(r, k) && prior.some((x) => alone(x) && step(x, k) === step(r, k))) : undefined, theirs = mate ? finish(r, mate) : undefined;
    const duel = { me: 0, them: 0 }; if (mate) for (const x of races) if (teamIn(x) === team && teamIn(x, mate) === team) { const w = ahead(x, key, mate); if (w === key) duel.me++; else if (w === mate) duel.them++; }
    const missed = prior.length ? all.filter((x) => x.round > prior.at(-1)!.round && x.round < r.round).length : 0, date = this.grid.races.find((x) => x.round === r.round)?.date, two = r.races.map((x) => x.place[key]);
    const was = (racer?.was ?? []).filter((t) => !this.family(t, team)).map((t) => { const cars = [...new Set(r.races.flatMap((x) => Object.keys(x.team).filter((k) => k !== key && x.team[k] === t && x.place[k] !== undefined)))], won = cars.map((k) => ahead(r, key, k)); return cars.length && won.every((w) => w === key) ? { team: t, ahead: true } : cars.length && cars.every((k, i) => won[i] === k) ? { team: t, ahead: false } : undefined; }).find(Boolean);
    const since = racer?.since && !reserve ? races.filter((x) => (this.dateOf(x.round) ?? '') >= racer.since!).length : 0;
    const talk = this.list('rumour', (x) => x.key === key && (x.state === 'waiting' || x.state === 'talks'))[0]?.team;
    return {
      ...(was ? { old: was } : {}), ...(since ? { since } : {}), round: r.round, team, reserve, missed, wait: later[0] && date ? Math.round((Date.parse(later[0].date) - Date.parse(date)) / DAY) : undefined, winRun: inRow(1), podiumRun: inRow(3), belt: this.belt(r.league).holder === key, both: this.rounds().some((x) => x.league !== r.league && x.round === r.round && finish(x, key) !== undefined),
      best: typeof place === 'number' && old.length >= 2 && old.every((p) => p === 'DNF' || p > place), firstPoints: typeof place === 'number' && place <= 10 && old.length > 0 && old.every((p) => p === 'DNF' || p > 10),
      ...(two.length === 2 && two.every((x) => x !== undefined) ? { sprint: two as [Finish, Finish] } : {}), ...(team && !reserve && prior.length && prior.every((x) => teamIn(x) !== team) ? { newTeam: team } : {}),
      ...(typeof place === 'number' && typeof theirs === 'number' ? { teamBest: [place, theirs] as [number, number] } : {}), ...(mate ? { duel } : {}), ...(near ? { near: { key: near, name: this.nameOf(near), ahead: step(r, near) < 0 } } : {}),
      ...(talk ? { rumour: talk } : {}), ...(racer?.next ? { future: racer.next } : { free: true }), ...(i >= 0 && t[i + 1] ? { below: { key: t[i + 1].key, name: this.nameOf(t[i + 1].key), gap: t[i].pts - t[i + 1].pts } } : {}),
      track: r.track, next: later[0]?.track, place: finish(r, key)!, before: last && finish(last, key), wins: every.filter((p) => p === 1).length, podiums: every.filter((p) => p <= 3).length, run, points: t[i]?.pts ?? (nums.some((p) => p <= 10) ? 1 : 0), rounds: best.filter((p) => p !== undefined).length, left: later.length,
      ...(mate && front ? { mate: { key: mate, name: this.nameOf(mate), ahead: front === key } } : {}), ...(i === 0 ? { leads: true } : i > 0 ? { above: { key: t[i - 1].key, name: this.nameOf(t[i - 1].key), gap: t[i - 1].pts - t[i].pts } } : {}),
      ...(c && other ? { call: { key: other, name: this.nameOf(other), won: c.winner == null ? null : c.winner === key, ...(c.belt ? { belt: c.belt === 'took' ? (c.winner === key ? 'took' as const : c.beltFrom === key ? 'lost' as const : undefined) : c.winner === key ? 'kept' as const : undefined } : {}) } } : {}),
    };
  }

  // ---------- The clock ----------
  /** Moves everything on: things nobody answered, deals that were signed, results that are final. Safe to call as often as you like. */
  tick() {
    const now = this.out.now();
    // A signing in the contracts since the rumour, the offer or the talks began means it came true.
    const signed = (x: { key: string; deals: number }, team?: string) => this.racer(x.key)?.deals.slice(x.deals).find((d) => !team || d.team === team)?.team;
    for (const r of this.list('rumour', live)) { if (signed(r, r.team)) this.save('rumour', { ...r, state: 'done', ended: now }); else if (now >= r.until) { this.save('rumour', { ...r, state: 'cold', ended: now }); this.tell({ key: r.key }, `The rumour about you and ${r.team} has gone cold.`); } }
    this.deals(now);
    for (const o of this.list('offer', live)) { const t = signed(o); if (t) this.save('offer', { ...o, state: 'done', to: t }); else if (now >= o.until) { this.save('offer', { ...o, state: 'cold' }); this.tell({ key: o.key }, 'Two weeks and no deal, so you are off the market. You can open up again any time.'); } }
    for (const t of this.list('talk', live)) { if (signed(t, t.team)) this.save('talk', { ...t, state: 'done' }); else if (now >= t.until) { this.save('talk', { ...t, state: 'cold' }); if (t.state === 'yes') this.tell({ key: t.key }, `Nothing came of the talks with ${t.team}.`, false); } }
    for (const t of this.list('trial', (t) => now >= t.until)) { if (t.state === 'on') { if (t.best && t.laps >= 3) this.endTrial(t); else { this.save('trial', { ...t, state: 'cold' }); this.tell({ key: t.key }, `Your trial for ${t.team} ran out before you set enough laps.`); this.tell({ team: t.team }, `${this.nameOf(t.key)}'s trial ran out before they set enough laps.`, false); } } else if (t.state === 'asked' || t.state === 'done') this.save('trial', { ...t, state: 'cold' }); }
    for (const c of this.list('call', (c) => c.state === 'asked')) { const race = this.grid.races.find((r) => r.round === c.round); if (!race || now >= race.lock[c.league] || this.raced(c.league, c.round)) { this.save('call', { ...c, state: 'cold', ...this.story_(c.to) }); this.tell({ key: c.from }, `${this.nameOf(c.to)} never answered your call-out.`, false); this.duck(c); } }
    for (const r of this.rounds().filter((r) => r.final)) this.finished(r, now);
    if (this.s.perks) this.fame(now);
    this.watchBosses(now); this.keepChiefs(); this.kept(); this.keepFacts(); this.happened(now); this.interviews(now);
  }
  // ---------- What a personality brings (fame.ts) ----------
  /** Which side somebody is on. Nobody is on any side while this is switched off. */
  private sideOf = (key: string) => (this.s.perks ? sideOf(this.mood(key)) : undefined);
  /** Turning somebody down is only news when a showman does it. */
  private story_ = (key: string) => (this.sideOf(key) === 'show' ? { ducked: this.out.now() } : {});
  /** The last fight for the belt was a call-out, so the next one belongs to the best sportsman of the last round. */
  private shotTurn = (l: League) => !!this.s.perks && !!this.belt(l).holder && this.belt(l).last === 'call' && !!this.contender(l);
  /** The best sportsman of the last round, who gets a shot at the belt. Not somebody who has a call-out already. */
  private contender(l: League): { key: string; track: string } | undefined {
    const race = this.next(l), last = this.rounds(l).filter((r) => r.final).at(-1), holder = this.belt(l).holder; if (!race || !last) return undefined;
    const at = (r: Racer) => { const f = finish(last, r.key); return typeof f === 'number' ? f : 99; };
    const best = this.grid.racers.filter((r) => r.id && r.key !== holder && at(r) < 99 && this.sideOf(r.key) === 'sport' && this.leagues(r.key).includes(l) && !this.busy(l, race.round, r.key)).sort((a, b) => at(a) - at(b))[0]; return best && { key: best.key, track: last.track };
  }
  /** Gives the shot at the belt, in the round that belongs to the sportsmen, or two days before the race when nobody has called the holder out. */
  private shots(l: League, now: number) {
    const race = this.next(l), b = this.belt(l), last = this.rounds(l).at(-1); if (!race?.track || !b.holder || !last?.final || !this.leagues(b.holder).includes(l) || this.busy(l, race.round, b.holder)) return;
    if (b.last !== 'call' && (race.lock[l] - now > 2 * DAY || this.list('call', (c) => c.league === l && c.round === race.round && c.state === 'asked' && c.to === b.holder).length)) return;
    const who = this.contender(l); if (!who) return; const c: Call = { id: this.out.id(), league: l, round: race.round, from: who.key, to: b.holder, line: '', at: now, on: now, state: 'on', shot: who.track }; this.save('call', c); this.clear(c);
    this.tell({ key: who.key }, `You were the best placed sportsman at ${who.track}, so you have earned a belt challenge. Finish ahead of ${this.nameOf(b.holder)} at ${race.track} and the ${leagueName(l)} belt is yours.`, 'now');
    this.tell({ key: b.holder }, `${this.nameOf(who.key)} has earned a belt challenge against you. Finish ahead of them at ${race.track} to keep it. You can't turn this one down.`, 'now');
  }
  /** Two drivers have each other for a round, so whatever else they were asked is off. */
  private clear(c: Call) { for (const o of this.list('call', (o) => o.league === c.league && o.round === c.round && o.state === 'asked' && [o.from, o.to].some((k) => k === c.from || k === c.to))) { this.save('call', { ...o, state: 'off' }); const k = o.from === c.from || o.from === c.to ? o.to : o.from; this.tell({ key: k }, `Your call-out with ${this.nameOf(k === o.from ? o.to : o.from)} is off. They are racing somebody else for it.`, false); } }
  /** Whoever he is up against: the one he has a call-out with, or else the driver next to him in the championship. */
  private foe(key: string, l: League, round: number): string | undefined {
    const c = this.list('call', (c) => c.league === l && c.round === round && c.state === 'on' && (c.from === key || c.to === key))[0]; if (c) return c.from === key ? c.to : c.from;
    const t = this.grid.table[l].map((x) => x.key), i = t.indexOf(key), can = (k?: string) => (k && this.racer(k)?.seats.some((s) => s.league === l && s.role === 'main') ? k : undefined); return i < 0 ? undefined : can(t[i - 1]) ?? can(t[i + 1]) ?? can(t[i - 2]);
  }
  private fame(now: number) {
    for (const l of LEAGUES) { this.shots(l, now); this.beforeRace(l, now); }
  }
  /** In the week of a race, Loose Wheelnut wants the loudest driver, and CCB News want somebody to judge the fight everybody is talking about. */
  private beforeRace(l: League, now: number) {
    const race = this.next(l); if (!race?.track || race.lock[l] - now > (this.s.mediaDays ?? 6) * DAY) return;
    const at = `${l}:${race.round}`, seat = (r: Racer) => r.seats.find((s) => s.league === l && (s.role === 'main' || s.role === 'reserve')), last = (what: string) => this.list('mark', (m) => m.id.startsWith(`${what}was:${l}:`))[0]?.id.split(':')[2];
    const pick = (what: string, side: 'show' | 'sport', not: string[] = []) => { const all = this.grid.racers.filter((r) => r.id && seat(r) && !not.includes(r.key) && this.sideOf(r.key) === side).sort((a, b) => (this.mood(b.key).v - this.mood(a.key).v) * (side === 'show' ? 1 : -1) || (a.key < b.key ? -1 : 1)); return all.find((r) => r.key !== last(what)) ?? all[0]; };
    const put = (what: string, r: Racer, q: Question, pair?: [string, string]) => { for (const m of this.list('mark', (m) => m.id.startsWith(`${what}was:${l}:`))) this.drop('mark', m.id); this.save('mark', { id: `${what}was:${l}:${r.key}`, at: now }); this.save('mark', { id: `${what}:${at}`, at: now }); this.save('ask', { id: this.out.id(), key: r.key, league: l, round: race.round, track: '', until: race.lock[l], list: [q], done: 0, of: seat(r)!.team, ...(pair ? { pair } : {}) }); };
    if (!this.p.mark.has(`solo:${at}`)) { const r = pick('solo', 'show'), foe = r && this.foe(r.key, l, race.round); if (r && foe) { put('solo', r, soloAsk({ key: foe, name: this.nameOf(foe) }, race.track, `${r.key}:${at}`)); this.tell({ key: r.key }, `Loose Wheelnut wants a one-on-one with you before ${race.track}. Nobody else in ${leagueName(l)} gets one.`); } }
    if (!this.p.mark.has(`verdict:${at}`)) {
      const said = newest(this.list('quote', (q) => !q.down && q.claim === 'open' && q.league === l && q.round === race.round))[0], c = newest(this.list('call', (c) => c.league === l && c.round === race.round && c.state === 'on'))[0], two = said ? [said.key, said.about!] as const : c ? [c.from, c.to] as const : undefined; if (!two) return;
      const near = this.grid.racers.filter((r) => seat(r) && two.some((k) => this.teamIn(k, l) === seat(r)!.team)).map((r) => r.key), r = pick('verdict', 'sport', [...two, ...near]), t = this.grid.table[l].map((x) => x.key), place = (k: string) => (t.indexOf(k) < 0 ? 99 : t.indexOf(k)), [front, back] = place(two[1]) < place(two[0]) ? [two[1], two[0]] : two; if (!r) return;
      put('verdict', r, verdictAsk({ a: this.nameOf(two[0]), b: this.nameOf(two[1]), front: this.nameOf(front), back: this.nameOf(back), claim: !!said, belt: !said && [c.from, c.to].includes(this.belt(l).holder ?? '') }, race.track), [two[0], two[1]]);
      this.tell({ key: r.key }, `CCB News want your verdict on ${this.nameOf(two[0])} against ${this.nameOf(two[1])} at ${race.track}.`);
    }
  }
  /** After a round, one sportsman of the league names his driver of the day for CCB News. */
  private dayOfDay(r: RoundFacts, now: number) {
    const l = r.league, was = this.list('mark', (m) => m.id.startsWith(`daywas:${l}:`))[0], all = this.grid.racers.map((x) => ({ x, f: finish(r, x.key) })).filter((x): x is { x: Racer; f: number } => typeof x.f === 'number').sort((a, b) => a.f - b.f);
    const calm = all.filter(({ x }) => x.id && this.sideOf(x.key) === 'sport').sort((a, b) => this.mood(a.x.key).v - this.mood(b.x.key).v || (a.x.key < b.x.key ? -1 : 1)), him = calm.find((c) => c.x.key !== was?.id.split(':')[2]) ?? calm[0]; if (!him) return;
    const t = this.grid.table[l].map((x) => x.key), who = (x?: { x: Racer }) => (x && x.x.key !== him.x.key ? { key: x.x.key, name: x.x.name } : undefined), rise = (x: { x: Racer; f: number }) => (t.includes(x.x.key) ? t.indexOf(x.x.key) + 1 - x.f : 0);
    const up = all.filter((x) => x.x.key !== him.x.key && rise(x) >= 3 && x.f > 1 && x.f <= 10).sort((a, b) => rise(b) - rise(a))[0], i = all.indexOf(him), q = dayAsk({ track: r.track, won: who(all[0]?.f === 1 ? all[0] : undefined), up: who(up), near: who(all[i - 1] ?? all[i + 1]) }); if (!q) return;
    if (was) this.drop('mark', was.id); this.save('mark', { id: `daywas:${l}:${him.x.key}`, at: now });
    this.save('ask', { id: this.out.id(), key: him.x.key, league: l, round: r.round, track: r.track, until: now + this.s.pressDays * DAY, list: [q], done: 0, ...(this.teamAt(him.x.key, l, r.round) ? { of: this.teamAt(him.x.key, l, r.round) } : {}) }); this.tell({ key: him.x.key }, `CCB News want to know who your driver of the day was at ${r.track}.`);
  }
  /** Whether what they said before a race came true. Nobody is held to it when one of them didn't start, or when he didn't finish himself. */
  private claims(r: RoundFacts, now: number) {
    for (const q of this.list('quote', (q) => q.claim === 'open' && q.league === r.league && q.round === r.round)) { const w = ahead(r, q.key, q.about!), claim = !w || (w !== q.key && finish(r, q.key) === 'DNF') ? 'void' as const : w === q.key ? 'kept' as const : 'missed' as const; this.save('quote', { ...q, claim, settled: now }); if (claim !== 'void' && !q.down) this.tell({ key: q.key }, claim === 'kept' ? `You said you would beat ${this.nameOf(q.about!)}, and you did. The press noticed.` : `You said you would beat ${this.nameOf(q.about!)}, and it didn't happen. The press noticed.`, false); }
  }
  /** Contracts between the offer and the approval. One team and one driver are one story, also when the team had to put it up again. */
  private deals(now: number) {
    const all = this.grid.pending; if (!all) return; // kept by an older version, which didn't look at them
    const same = (a: { key: string; team: string }, b: { key: string; team: string }) => a.key === b.key && a.team === b.team;
    for (const d of this.list('deal', (d) => !d.ended && !all.some((p) => same(p, d)))) {
      if (this.racer(d.key)?.deals.slice(d.made).some((x) => x.team === d.team)) this.save('deal', { ...d, state: 'done', ended: now });
      else if (!d.agreed && now - d.at < HOUR) this.drop('deal', d.id); // a slip of the hand, taken back at once
      else this.save('deal', { ...d, state: 'off', ended: now });
    }
    for (const p of all.filter((p, i) => all.findIndex((o) => same(o, p) && !!o.agreed === all.some((x) => same(x, p) && x.agreed)) === i)) {
      const { agreed: yes, ...terms } = p, had = this.list('deal', (d) => !d.ended && same(d, p))[0], agreed = had?.ref === p.ref && had.agreed ? had.agreed : yes ? now : undefined;
      if (had && had.ref === p.ref && had.agreed === agreed) continue;
      for (const old of this.list('deal', (d) => d.state === 'off' && same(d, p) && now - d.ended! < DAY)) this.drop('deal', old.id);
      this.save('deal', { ...terms, id: had?.id ?? this.out.id(), at: had?.at ?? now, turn: had?.turn ?? Math.max(-1, ...this.list('deal').map((d) => d.turn)) + 1, made: had?.made ?? this.made(p.key), ...(agreed ? { agreed } : {}), state: agreed ? 'agreed' : 'offered' });
    }
  }
  private finished(r: RoundFacts, now: number) {
    const id = `${r.league}:${r.round}`, date = this.grid.races.find((x) => x.round === r.round)?.date;
    const calls = this.list('call', (c) => c.league === r.league && c.round === r.round && c.state === 'on').map((c) => ({ c, w: ahead(r, c.from, c.to) }));
    // The best finish among the winners goes first, so an empty belt goes to the biggest win of the day.
    for (const { c, w } of calls.sort((a, b) => { const p = (x?: string | null) => { const f = x ? finish(r, x) : undefined; return typeof f === 'number' ? f : 99; }; return p(a.w) - p(b.w); })) this.settle(c, w, r.track);
    this.claims(r, now);
    if (this.p.mark.has(id)) return;
    this.save('mark', { id, at: now });
    if (!date || now - Date.parse(`${date}T20:00:00Z`) > (this.s.pressDays + 2) * DAY) return; // switched on long after that round: the press have gone home
    if (this.s.perks) this.dayOfDay(r, now);
    for (const key of new Set(r.races.flatMap((x) => Object.keys(x.place)))) {
      if (!this.racer(key)?.id) continue;
      const used = newest(this.list('mark', (m) => m.id.startsWith(`asked:${key}:`))).map((m) => m.id.split(':')[2]), list = questions(this.story(r, key), used, 2, `${key}:${id}`);
      for (const q of list) this.save('mark', { id: `asked:${key}:${q.id}`, at: now });
      this.save('ask', { id: this.out.id(), key, league: r.league, round: r.round, track: r.track, until: now + this.s.pressDays * DAY, list, done: 0, ...(this.teamAt(key, r.league, r.round) ? { of: this.teamAt(key, r.league, r.round) } : {}) });
      this.tell({ key }, `The press want a word about ${r.track}. Two questions, and your answers go into Paddock Talk on the website.`);
    }
  }
  private settle(c: Call, w: string | null | undefined, track: string) {
    const a = this.nameOf(c.from), b = this.nameOf(c.to), done: Call = { ...c, state: 'done', winner: w ?? null, ended: this.out.now(), ...(w === undefined ? { void: true as const } : {}) };
    if (!w) { this.save('call', done); for (const [k, o] of [[c.from, b], [c.to, a]] as const) this.tell({ key: k }, w === undefined ? c.shot ? `Your race with ${o} for the belt is off, because one of you didn't start.` : `Your call-out with ${o} is off, because one of you didn't start.` : `You and ${o} finished level at ${track}. Nobody wins that one.`); return; }
    const l = w === c.from ? c.to : c.from, belt = { ...this.belt(c.league), last: c.shot ? 'shot' as const : 'call' as const }, inIt = belt.holder === null || belt.holder === c.from || belt.holder === c.to;
    if (inIt) {
      if (belt.holder === w) { done.belt = 'kept'; this.save('belt', { ...belt, defences: belt.defences + 1, ducks: 0 }); }
      else { done.belt = 'took'; if (belt.holder) done.beltFrom = belt.holder; this.save('belt', { ...belt, holder: w, since: c.round, defences: 0, ducks: 0, past: belt.holder ? [...belt.past, { key: belt.holder, round: belt.since, defences: belt.defences }] : belt.past }); }
    }
    this.save('call', done);
    const extra = done.belt === 'took' ? ` The ${leagueName(c.league)} belt is ` : done.belt === 'kept' ? ' The belt stays with ' : '';
    this.tell({ key: w }, `You beat ${this.nameOf(l)} at ${track}.${extra && `${extra}${done.belt === 'took' ? 'yours.' : 'you.'}`}`); this.tell({ key: l }, `${this.nameOf(w)} beat you at ${track}.${extra && `${extra}${done.belt === 'took' ? 'theirs.' : 'them.'}`}`);
  }

  // ---------- For the news desk ----------
  private sorts = new Map<string, { on?: string; sort: Sort; from?: string }>();
  /** The background of a story, as it was when it happened. */
  private known = (id: string) => { const x = this.p.fact.get(id); return x?.v === FACTS ? x.f : undefined; };
  /** What it knows of the league was kept by an older version, so there may be things missing in it. No facts then: they would be kept for good. */
  stale = false;
  private fact = (id: string, make: () => Facts): { f?: Facts } => { const f = this.known(id) ?? (this.stale ? {} : make()); return Object.values(f).some(Boolean) ? { f } : {}; };
  private dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);
  private quoteFacts = (q: Quote): Facts => { const g = this.grid, at = this.dayOf(q.at), round = q.track ? q.round : undefined; return q.pair ? { pair: pairFacts(g, q.pair[0], q.pair[1], q.league, undefined, at) } : q.boss ? { team: teamFacts(g, q.team!, round, at), ...(q.about ? { about: driverFacts(g, q.about, undefined, undefined, at) } : {}) } : { driver: driverFacts(g, q.key, q.league, round, at), ...(q.about && q.on === 'day' ? { about: driverFacts(g, q.about, q.league, round, at) } : {}), ...(q.about && q.on?.startsWith('solo') ? { pair: pairFacts(g, q.key, q.about, q.league, undefined, at) } : {}) }; };
  private callFacts = (c: Call): Facts => ({ pair: pairFacts(this.grid, c.from, c.to, c.league, c.state === 'done' ? c.round : undefined, this.dayOf(this.callAt(c))) });
  private moveFacts = (key: string, team: string, l: League, at: number): Facts => ({ driver: driverFacts(this.grid, key, l, undefined, this.dayOf(at)), team: teamFacts(this.grid, team, undefined, this.dayOf(at)) });
  private claimFacts = (q: Quote): Facts => ({ pair: pairFacts(this.grid, q.key, q.about!, q.league, q.round, this.dayOf(q.settled!)) });
  private dealFacts = (d: Deal) => this.moveFacts(d.key, d.team, this.racer(d.key)?.seats[0]?.league ?? d.league, d.at);
  /** Keeps the background of everything that has happened since last time. Afterwards it never changes. */
  private keepFacts() {
    if (this.stale) return;
    const keep = (id: string, f: Facts) => { if (!this.known(id) && Object.values(f).some(Boolean)) this.save('fact', { id, f, v: FACTS }); };
    for (const q of this.list('quote', (q) => !q.down)) keep(`q:${q.id}`, this.quoteFacts(q));
    for (const c of this.list('call', (c) => !c.void && (c.state === 'on' || c.state === 'done'))) keep(`c:${c.id}:${c.state}`, this.callFacts(c));
    for (const r of this.list('rumour', (r) => r.state !== 'off')) keep(`r:${r.id}`, this.moveFacts(r.key, r.team, this.racer(r.key)?.seats[0]?.league ?? 'L1', r.at));
    for (const c of this.list('call', (c) => !!c.ducked)) keep(`y:${c.id}`, this.callFacts(c)); for (const q of this.list('quote', (q) => !q.down && (q.claim === 'kept' || q.claim === 'missed'))) keep(`k:${q.id}`, this.claimFacts(q));
    for (const d of this.list('deal')) keep(`d:${d.id}`, this.dealFacts(d));
    for (const o of this.list('offer', (o) => o.state === 'on')) keep(`o:${o.id}`, { driver: driverFacts(this.grid, o.key, undefined, undefined, this.dayOf(o.at)) });
    for (const m of this.transfers()) keep(`m:${m.id}`, this.moveFacts(m.key, m.team, m.league, m.at)); for (const b of this.chiefs()) keep(`b:${teamKey(b.team)}:${b.date}`, { team: teamFacts(this.grid, b.team, undefined, b.date) });
  }
  /** What sort of story a quote is, and which boss's words it answers. Worked out once: older answers don't say it themselves. */
  private sort(q: Quote) {
    let x = this.sorts.get(q.id); if (x) return x;
    const on = q.on ?? guess(q.q, q.boss), asks = !q.boss && !q.from && /^back-(soft|hard|broken)\b/.test(on ?? '');
    const from = q.from ?? (asks ? newest(this.list('quote', (b) => !!b.boss && b.team === q.team && b.at < q.at && q.q.includes(`"${b.text}"`)))[0]?.id : undefined);
    x = { on, sort: kindOf({ ...q, on }), ...(from ? { from } : {}) }; this.sorts.set(q.id, x); return x;
  }
  /** How many stories of the same sort his league had before this one, so that the outlets take turns and never change their mind. Those taken down still count. */
  private turns() {
    const n = new Map<string, number>(), out = new Map<string, number>();
    for (const q of this.list('quote').sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))) { const k = `${q.league}:${this.sort(q).sort}`, i = n.get(k) ?? 0; out.set(q.id, i); n.set(k, i + 1); }
    return out;
  }
  /** The team did want to talk about it, however that ended. */
  private talked = (r: Rumour) => this.list('talk', (t) => t.rumour === r.id).length > 0;
  private noon = (date: string) => Math.min(Date.parse(`${date}T12:00:00Z`), this.out.now());
  /** Who came, stayed or went since Paddock Talk began, for everybody. Never why, never who ended it, and nothing at all when there was a reason not to ask. */
  private transfers(from = 0, to = Infinity) {
    const now = this.out.now(), on = (m: Transfer) => Date.parse(`${m.date}T12:00:00Z`), all = (this.grid.moves ?? []).filter((m) => !m.hush && m.date >= BEGAN), team = (n: string) => this.grid.teams.find((t) => t.name === n);
    const came = (key: string, near: Transfer) => all.find((m) => m.kind === 'in' && !m.next && !m.again && m.key === key && m.team !== near.team && Math.abs(on(m) - on(near)) < 14 * DAY);
    return all.flatMap((m) => {
      // If the paper trail was followed, it became official when the board said so. Otherwise all we know is the day.
      const t = team(m.team), at = this.list('deal', (d) => m.kind !== 'out' && d.state === 'done' && d.key === m.key && d.team === m.team && !!d.next === !!m.next && Math.abs(d.ended! - on(m)) < 15 * DAY)[0]?.ended ?? this.noon(m.date); if (at < from || at >= to || !t || !this.racer(m.key) || on(m) - now > DAY) return [];
      if (m.kind === 'out' && (!m.main || came(m.key, m) || this.racer(m.key)!.seats.some((s) => s.team === m.team))) return [];
      // Where he came from: his race seat in the same league, never a reserve's in the other one.
      const left = m.kind === 'in' && !m.next && !m.again ? (this.grid.moves ?? []).find((o) => o.kind === 'out' && !!o.main && !o.hush && o.key === m.key && o.team !== m.team && team(o.team)?.league === t.league && Math.abs(on(o) - on(m)) < 14 * DAY)?.team : undefined;
      return [{ id: `${m.key}-${teamKey(m.team)}-${m.kind}-${m.date}`, kind: m.again ? 'stays' as const : m.kind, key: m.key, name: this.nameOf(m.key), team: m.team, league: t.league, ...(m.next ? { next: true as const } : {}), ...(left ? { old: left } : {}), at, /** Which one of its kind that day, in the order they were recorded. */ turn: (this.grid.moves ?? []).filter((o) => o.kind === m.kind && o.date === m.date).indexOf(m), ...this.fact(`m:${m.key}-${teamKey(m.team)}-${m.kind}-${m.date}`, () => this.moveFacts(m.key, m.team, t.league, at)) }];
    });
  }
  /** Teams with somebody new in charge, from the day after. Only names: a boss is known by his account in here. */
  private chiefs(from = 0, to = Infinity) {
    const now = this.out.now();
    return this.list('chief').flatMap((r) => { const t = this.grid.teams.find((t) => t.name === r.team), at = Date.parse(`${r.since}T12:00:00Z`); return t && now - at >= DAY / 2 && at >= from && at < to ? [{ team: t.name, league: t.league, name: r.name, ...(r.key ? { key: r.key } : {}), ...(r.old ? { old: r.old } : {}), ...(r.back ? { back: true as const } : {}), date: r.since, at, ...this.fact(`b:${teamKey(t.name)}:${r.since}`, () => ({ team: teamFacts(this.grid, t.name, undefined, r.since) })) }] : []; });
  }
  /** Writes down who took over, once we know a name. */
  private keepChiefs() {
    for (const t of this.grid.teams) { const r = this.reign(t.name); if (!r || r.since < BEGAN || r.name.startsWith('the new boss') || this.list('chief', (c) => c.team === t.name && Math.abs(Date.parse(c.since) - Date.parse(r.since)) < 7 * DAY && c.name === r.name).length) continue; this.save('chief', { id: `${teamKey(t.name)}:${r.since}`, team: t.name, ...(r.key ? { key: r.key } : {}), name: r.name, ...(r.after ? { old: r.after } : {}), ...(r.back ? { back: true as const } : {}), since: r.since }); }
  }
  /** Everything that happened between two moments, as the feed needs it. Nothing is ever thrown away, so it goes back to the first day. */
  private between(from: number, to: number) {
    const inside = (t: number) => t >= from && t < to;
    return { settled: this.list('call', (c) => c.state === 'done' && !c.void && inside(this.callAt(c))).map(this.showCall), rumours: this.list('rumour', (r) => r.state !== 'off' && !live(r) && inside(r.at)).map(this.showRumour), deals: this.list('deal', (d) => !!d.ended && inside(d.at)).map(this.showDeal), ducks: this.list('call', (c) => !!c.ducked && inside(c.ducked)).map(this.showDuck), claims: this.list('quote', (q) => !q.down && !!q.settled && q.claim !== 'void' && inside(q.settled)).map(this.showClaim), moves: this.transfers(from, to), chiefs: this.chiefs(from, to) };
  }
  /** The next page of old posts: what was there before the moment `before`. `since` is where the page after that begins, 0 when there is none. */
  older(before: number) {
    const old = newest(this.list('quote', (q) => !q.down && !q.broken && q.at < before)), page = old.slice(0, PAGE), since = old.length > PAGE ? page.at(-1)!.at : 0;
    return { quotes: this.showQuotes(page), past: this.between(since, before), since };
  }

  // ---------- What people see ----------
  /** Who is worth calling out, and why. */
  rivals(key: string, l: League): { key: string; name: string; team?: string; why: string; free: boolean }[] {
    const race = this.next(l), can = this.grid.racers.filter((r) => r.key !== key && r.id && r.seats.some((s) => s.league === l && s.role !== 'one-off')), t = this.grid.table[l], i = t.findIndex((x) => x.key === key), raced = this.rounds(l), out = new Map<string, string>();
    const met = (k: string) => { let me = 0, them = 0; for (const r of raced) { const w = ahead(r, key, k); if (w === key) me++; else if (w === k) them++; } return { me, them }; }, mate = (k: string) => { const a = this.racer(key)?.seats.find((s) => s.league === l)?.team; return this.racer(k)?.seats.some((s) => s.team === a && s.league === l); };
    const add = (k: string | undefined, why: string) => { if (k && k !== key && !out.has(k) && can.some((r) => r.key === k)) out.set(k, why); };
    const h = this.belt(l).holder; if (h) add(h, 'Holds the belt');
    if (i > 0) add(t[i - 1]?.key, 'Right ahead of you in the championship'); if (i >= 0) add(t[i + 1]?.key, 'Right behind you in the championship');
    const close = can.map((r) => ({ r, ...met(r.key) })).filter((x) => x.me + x.them >= 3);
    const even = [...close].sort((a, b) => Math.abs(a.me - a.them) - Math.abs(b.me - b.them) || b.me + b.them - a.me - a.them)[0]; if (even) add(even.r.key, even.me === even.them ? `Level this season, ${even.me} each` : `${Math.max(even.me, even.them)}-${Math.min(even.me, even.them)} to ${even.me > even.them ? 'you' : 'them'} this season`);
    const bogey = [...close].sort((a, b) => b.them - b.me - (a.them - a.me))[0]; if (bogey && bogey.them > bogey.me) add(bogey.r.key, `Has beaten you ${bogey.them} times this season`);
    add(can.find((r) => mate(r.key))?.key, 'Your team-mate');
    for (const r of [...can].sort((a, b) => a.name.localeCompare(b.name))) add(r.key, '');
    return [...out].map(([k, why]) => ({ key: k, name: this.nameOf(k), team: this.racer(k)?.seats.find((s) => s.league === l)?.team, why, free: !race || !this.busy(l, race.round, k) }));
  }
  private showCall = (c: Call) => ({ id: c.id, league: c.league, round: c.round, track: this.grid.races.find((r) => r.round === c.round)?.track ?? '', state: c.state, a: this.side(c.from, c.league, c.line), b: this.side(c.to, c.league, c.back), winner: c.winner ?? null, ...(c.shot ? { shot: c.shot } : {}), holds: this.belt(c.league).holder, void: !!c.void, at: this.callAt(c), /** Which one it was, of all that were ever accepted. */ turn: this.list('call', (o) => !!o.on && (o.on < (c.on ?? 0) || (o.on === c.on && o.id < c.id))).length, ...(c.state === 'on' || c.state === 'done' ? this.fact(`c:${c.id}:${c.state}`, () => this.callFacts(c)) : {}), belt: c.belt ?? null, stake: c.state === 'on' || c.state === 'asked' ? [c.from, c.to].includes(this.belt(c.league).holder ?? '') || !this.belt(c.league).holder : false });
  private callAt = (c: Call) => (c.state === 'done' ? c.ended ?? this.dayAfter(c) : c.on ?? c.at);
  private dayAfter = (c: Call) => { const d = this.dateOf(c.round); return d ? Date.parse(`${d}T12:00:00Z`) + DAY : c.at; };
  private side = (key: string, l: League, line?: string) => { const m = this.mood(key); return { key, name: this.nameOf(key), team: this.teamIn(key, l), line, ...(m.shown ? { mood: { v: Math.round(m.v), says: m.says } } : {}) }; };
  private teamIn = (key: string, l: League) => (this.racer(key)?.seats.find((s) => s.league === l) ?? this.racer(key)?.seats[0])?.team;
  private showQuote = (q: Quote, turns = this.turns()) => { const x = this.sort(q), up = x.from && this.p.quote.get(x.from); return { id: q.id, key: q.key, name: q.boss ? q.by ?? `The ${q.team} boss` : this.nameOf(q.key), team: q.boss || !q.track ? q.team ?? this.teamAt(q.key, q.league, q.round) : this.teamAt(q.key, q.league, q.round), league: q.league, round: q.round, track: q.track, q: q.q, text: q.text, tone: q.tone, at: q.at, ...(q.about ? { about: { key: q.about, name: this.nameOf(q.about) } } : {}), ...(q.reply ? { reply: q.reply.text } : {}), ...(q.boss ? { boss: true as const } : {}), ...(q.pair ? { pair: q.pair.map((k) => ({ key: k, name: this.nameOf(k) })) } : {}), ...(q.safe ? { safe: true as const } : {}), ...(q.broken ? { broken: q.broken } : {}),
    kind: q.broken ? 'broken' as const : x.sort, turn: turns.get(q.id) ?? 0, ...(x.on ? { on: x.on, ...headline({ on: x.on, q: q.q, text: q.text, boss: q.boss, name: q.about && this.nameOf(q.about), team: q.team, track: q.track, target: q.target }) } : {}), ...this.fact(`q:${q.id}`, () => this.quoteFacts(q)), ...(up && !up.down ? { from: up.id } : {}), ...(q.reply ? { replyAt: q.reply.at } : {}), ...(q.plain ? { plain: true as const } : {}), ...(q.target ? { target: q.target } : {}) }; };
  private showQuotes = (l: Quote[]) => { const t = this.turns(); return l.map((q) => this.showQuote(q, t)); };
  private showBelt = (l: League) => { const b = this.belt(l); return { league: l, holder: b.holder && { key: b.holder, name: this.nameOf(b.holder), team: this.teamIn(b.holder, l) }, defences: b.defences, since: this.track(b.since), past: b.past.slice(-8).reverse().map((p) => ({ key: p.key, name: this.nameOf(p.key), team: this.teamIn(p.key, l), since: this.track(p.round), defences: p.defences })) }; };
  private track = (round: number) => this.grid.races.find((r) => r.round === round)?.track ?? null;
  private showRumour = (r: Rumour) => ({ id: r.id, key: r.key, name: this.nameOf(r.key), from: this.homeTeam(r.key) ?? null, team: r.team, league: this.grid.teams.find((t) => t.name === r.team)?.league ?? 'L1', ...(this.racer(r.key)?.seats[0] ? { home: this.racer(r.key)!.seats[0].league } : {}), when: r.when, at: r.at, turn: this.list('rumour', (o) => o.at < r.at || (o.at === r.at && o.id < r.id)).length, state: r.state, ...(r.answered ?? r.ended ? { at2: r.ended ?? r.answered } : {}), ...(this.talked(r) ? { talked: true as const } : {}), ...this.fact(`r:${r.id}`, () => this.moveFacts(r.key, r.team, this.racer(r.key)?.seats[0]?.league ?? 'L1', r.at)) });
  private showDuck = (c: Call) => ({ id: c.id, league: c.league, track: this.grid.races.find((r) => r.round === c.round)?.track ?? '', who: this.side(c.to, c.league), by: this.side(c.from, c.league, c.line), said: c.state === 'no', belt: this.belt(c.league).holder === c.to, at: c.ducked!, turn: this.list('call', (o) => !!o.ducked && o.ducked < c.ducked!).length, ...this.fact(`y:${c.id}`, () => this.callFacts(c)) });
  private showClaim = (q: Quote) => ({ ...this.showQuote(q), kept: q.claim === 'kept', at2: q.settled!, where: this.grid.races.find((r) => r.round === q.round)?.track ?? '', pf: this.fact(`k:${q.id}`, () => this.claimFacts(q)).f });
  /** Never why it is off, or who said no. */
  private showDeal = (d: Deal) => ({
    id: d.id, key: d.key, name: this.nameOf(d.key), team: d.team, league: d.league, role: d.role, state: d.state, at: d.at, at2: d.ended ?? d.agreed ?? d.at, turn: d.turn, from: d.from ?? this.homeTeam(d.key) ?? null, ...(this.racer(d.key)?.seats[0] ? { home: this.racer(d.key)!.seats[0].league } : {}), ...(d.agreed ? { agreed: true as const } : {}), ...(d.next ? { next: true as const } : {}), ...(d.stays ? { stays: true as const } : {}), ...(d.tracks ? { tracks: d.tracks } : {}),
    /** Other teams with an offer in for the same seat in his diary. */ also: d.ended || d.tracks ? [] : this.list('deal', (o) => !o.ended && o.key === d.key && o.team !== d.team && !o.tracks && !o.next === !d.next).map((o) => o.team).sort(),
    ...this.fact(`d:${d.id}`, () => this.dealFacts(d)),
  });
  /** What the whole site may show. Nothing private is in here: no approaches, no trials, no accounts. */
  open_() {
    const now = this.out.now(), week = (t?: number) => !!t && now - t < 7 * DAY, quotes = newest(this.list('quote', (q) => !q.down)), since = quotes.length > PAGE ? quotes[PAGE - 1].at : 0;
    return {
      calls: LEAGUES.flatMap((l) => { const r = this.list('call', (c) => c.league === l && (c.state === 'on' || c.state === 'done')), last = Math.max(0, ...r.map((c) => c.round)); return r.filter((c) => c.round === last || c.state === 'on').map(this.showCall); }),
      settled: newest(this.list('call', (c) => c.state === 'done' && !c.void)).sort((a, b) => b.round - a.round).slice(0, 30).map(this.showCall),
      belts: LEAGUES.map(this.showBelt), quotes: this.showQuotes(quotes.filter((q, i) => i < PAGE || !!q.broken)), since, past: this.between(since, Infinity),
      open: this.list('offer', (o) => o.state === 'on' && o.level === 'everyone').map((o) => ({ key: o.key, name: this.nameOf(o.key), team: this.homeTeam(o.key) ?? null, league: this.racer(o.key)?.seats[0]?.league ?? null, when: o.when, at: o.at, ...this.fact(`o:${o.id}`, () => ({ driver: driverFacts(this.grid, o.key, undefined, undefined, this.dayOf(o.at)) })), asked: this.list('talk', (t) => t.key === o.key && t.from === 'boss' && live(t)).length })),
      rumours: newest(this.list('rumour', (r) => r.state !== 'off' && (live(r) || week(r.ended)))).map(this.showRumour),
      deals: this.list('deal', (d) => !d.ended || week(d.ended)).map(this.showDeal),
      moods: Object.fromEntries([...new Set(this.list('said').map((s) => s.key))].map((k) => [k, this.mood(k)] as const).filter(([k, m]) => m.shown && !k.startsWith('team:')).map(([k, m]) => [k, { v: Math.round(m.v), says: m.says }])),
      bosses: this.grid.teams.flatMap((t) => { const m = this.mood(`team:${t.name}`); return m.shown ? [{ team: t.name, v: Math.round(m.v), says: m.says }] : []; }),
      looking: [...this.word((q) => q.looking, 45)].filter(([, x]) => x).map(([t]) => t), targets: [...this.word((q) => (q.target ? { place: q.target, met: q.met ?? null } : undefined))].map(([team, x]) => ({ team, ...x })),
    };
  }
  /** Accepted call-outs for the next round, for the Paddock Market's head to heads. */
  pairs(): { round: number; pairs: Record<League, [string, string][]> } | null {
    const on = this.list('call', (c) => c.state === 'on'); if (!on.length) return null; const round = Math.min(...on.map((c) => c.round));
    return { round, pairs: Object.fromEntries(LEAGUES.map((l) => [l, on.filter((c) => c.league === l && c.round === round).map((c) => [c.from, c.to])])) as Record<League, [string, string][]> };
  }
  /** The drivers who can get into the Paddock Market, by account. Nothing while everybody can. */
  loud(): string[] | null { return this.s.perks ? this.grid.racers.filter((r) => r.id && this.sideOf(r.key) === 'show').map((r) => r.id!).sort() : null; }
  /** Everything one person's Motorhome needs. */
  view(me: Person) {
    const r = this.racer(me.key), now = this.out.now();
    const talk = (t: Talk) => ({ id: t.id, key: t.key, name: this.nameOf(t.key), team: t.team, home: this.homeTeam(t.key) ?? null, when: t.when, from: t.from, state: t.state, until: t.until });
    const trial = (t: Trial) => ({ id: t.id, key: t.key, name: this.nameOf(t.key), team: t.team, home: this.homeTeam(t.key) ?? null, league: t.league, from: t.from, state: t.state, laps: t.laps, of: this.s.trialLaps, best: t.best && lapTime(t.best), says: t.best ? this.verdict(t) : null, until: t.until });
    const rum = (x: Rumour) => ({ id: x.id, key: x.key, name: this.nameOf(x.key), team: x.team, when: x.when, state: x.state, until: x.until, talked: this.talked(x) }), on = (t: Trial) => ['asked', 'on', 'done'].includes(t.state);
    const about = (a: Ask) => Number(!a.boss && BOSS_TALK.test(a.list[a.done].id)); // what his boss said comes first: it is still warm
    const asks = (key: string) => this.list('ask', (a) => a.key === key && a.done < a.list.length && now < a.until).sort((a, b) => b.round - a.round || about(b) - about(a) || Number(!!a.reply) - Number(!!b.reply)).map((a) => ({ id: a.id, track: a.track, until: a.until, n: a.done + 1, of: a.list.length, reply: !!a.reply, back: !a.boss && BOSS_TALK.test(a.list[a.done].id), q: a.list[a.done] }));
    return {
      ok: true as const, name: me.name, admin: me.admin, messages: this.messages(me.id), now, trials: this.s.trials,
      driver: r && {
        key: r.key, name: r.name, seats: r.seats, next: r.next ?? null, mood: this.mood(r.key), wait: this.rumourOf(r.key) ? null : this.wait(r.key, 'rumour'),
        leagues: this.leagues(r.key).map((l) => { const n = this.next(l), t = this.grid.table[l], i = t.findIndex((x) => x.key === r.key); return { league: l, next: n ? { round: n.round, track: n.track ?? '', lock: n.lock[l] } : null, place: i < 0 ? null : i + 1, belt: this.showBelt(l), rivals: n ? this.rivals(r.key, l) : [] }; }),
        offer: this.offerOf(r.key) ?? null, rumour: (() => { const x = this.rumourOf(r.key) ?? newest(this.list('rumour', (x) => x.key === r.key && x.state !== 'off' && now - (x.ended ?? 0) < 7 * DAY))[0]; return x ? rum(x) : null; })(),
        talks: newest(this.list('talk', (t) => t.key === r.key && live(t))).map(talk), trials: newest(this.list('trial', (t) => t.key === r.key && on(t))).map(trial),
        calls: newest(this.list('call', (c) => (c.from === r.key || c.to === r.key) && ['asked', 'on', 'done', 'no'].includes(c.state))).sort((a, b) => ['asked', 'on'].indexOf(b.state) - ['asked', 'on'].indexOf(a.state)).slice(0, 8).map(this.showCall),
        press: asks(r.key),
        ...(this.s.perks ? { fame: { side: this.sideOf(r.key) ?? null, jumps: this.jumps({ ...me, key: r.key }) } } : {}),
        quotes: this.showQuotes(newest(this.list('quote', (q) => q.key === r.key && !q.down)).slice(0, 10)),
      },
      teams: me.teams.map((name) => ({
        name, league: this.grid.teams.find((t) => t.name === name)?.league ?? 'L1', press: asks(`team:${name}`).filter((x) => this.mine(me, this.p.ask.get(x.id)!)), mood: this.mood(`team:${name}`), quotes: this.showQuotes(newest(this.list('quote', (q) => q.key === `team:${name}` && !q.down)).slice(0, 10)),
        drivers: this.employed(name).map((x) => ({ key: x.key, name: x.name, role: x.seats.find((s) => s.team === name)!.role, ...this.bond(x.key, name) })).sort((a, b) => Number(b.role === 'main') - Number(a.role === 'main') || a.name.localeCompare(b.name)), rumours: newest(this.list('rumour', (x) => x.team === name && live(x))).map(rum), talks: newest(this.list('talk', (t) => t.team === name && live(t))).map(talk), trials: newest(this.list('trial', (t) => t.team === name && on(t))).map(trial),
        market: this.grid.racers.filter((x) => x.id && x.key !== me.key && this.reachable(x.key, name) && !this.talkWith(x.key, name)).map((x) => { const o = this.offerOf(x.key), m = this.mood(x.key); return { key: x.key, name: x.name, team: x.seats[0]?.team ?? null, league: x.seats[0]?.league ?? null, when: o?.when ?? 'now', open: !!o, public: o?.level === 'everyone', says: m.shown ? m.says : null }; }).sort((a, b) => Number(b.open) - Number(a.open) || a.name.localeCompare(b.name)),
      })),
      scout: me.teams.length ? this.grid.racers.filter((x) => x.id && x.key !== me.key).map((x) => ({ key: x.key, name: x.name, team: x.seats[0]?.team ?? null })).sort((a, b) => a.name.localeCompare(b.name)) : [],
      grid: this.grid.teams.filter((t) => t.bosses.length).map((t) => { const m = this.mood(`team:${t.name}`); return { name: t.name, league: t.league, boss: m.shown ? { v: Math.round(m.v), says: m.says } : null }; }),
      news: newest(this.list('news', (n) => n.to === me.key || me.teams.some((t) => n.to === `team:${t}`))).slice(0, 12).map((n) => ({ text: n.text, at: n.at })),
      ...(me.admin ? { said: this.showQuotes(newest(this.list('quote', (q) => !q.down)).slice(0, 150)) } : {}),
      lines: { challenge: CHALLENGE.map((a) => a.text), accept: ACCEPT.map((a) => a.text), tones: CHALLENGE.map((a) => a.tone) },
    };
  }

  // ---------- Trying it out (hidden mode and the demo only) ----------
  /** Makes up a result for the next round, so call-outs and the press pen can be seen working. */
  madeUp(l: League): Reply {
    if (this.s.mode === 'open') return no('Test rounds are only for hidden mode.');
    const race = this.next(l); if (!race) return no('There is no round left to run.');
    const field = this.grid.racers.flatMap((r) => { const s = r.seats.find((x) => x.league === l && x.role === 'main'); return s ? [{ key: r.key, team: s.team }] : []; });
    for (const c of this.list('call', (c) => c.league === l && c.round === race.round && c.state === 'on')) for (const k of [c.from, c.to]) if (!field.some((f) => f.key === k)) field.push({ key: k, team: this.teamIn(k, l) ?? '' });
    const pace = new Map(this.grid.table[l].map((t, i) => [t.key, i])), order = field.map((f) => ({ ...f, at: (pace.get(f.key) ?? 14) + Math.random() * 12 })).sort((a, b) => a.at - b.at), outs = 1 + Math.floor(Math.random() * 2);
    this.save('fake', { id: `${l}:${race.round}`, league: l, round: race.round, track: race.track ?? '', final: true, races: [{ place: Object.fromEntries(order.map((o, i) => [o.key, i >= order.length - outs ? 'DNF' : i + 1])), team: Object.fromEntries(order.map((o) => [o.key, o.team])) }] });
    // The press come straight away, whatever the date says.
    this.drop('mark', `${l}:${race.round}`); const was = this.grid.races; this.grid = { ...this.grid, races: was.map((r) => (r.round === race.round ? { ...r, date: new Date(this.out.now()).toISOString().slice(0, 10) } : r)) };
    this.tick(); this.grid = { ...this.grid, races: was };
    return yes(`${race.track} is done. The result is made up.`);
  }
  /** Puts something in the book as if it had happened before. For the demo. */
  put<K extends Kind>(kind: K, body: Papers[K]) { if (this.s.mode !== 'open') this.save(kind, body); }
  /** Sets laps for whoever is on a trial. */
  madeLaps(): Reply {
    const on = this.trialsOf((t) => t.state === 'on'); if (!on.length) return no('Nobody is on a trial right now.');
    for (const t of on) { const base = 92_000 + Math.random() * 6000, mate = this.grid.racers.find((r) => r.seats.some((s) => s.team === t.team)); this.endTrial({ ...t, laps: this.s.trialLaps, best: Math.round(base + (Math.random() - 0.4) * 900), track: this.next(t.league)?.track, ...(mate ? { mate: { key: mate.key, best: Math.round(base) } } : {}) }); }
    return yes('Laps set.');
  }
  wipe() { for (const k of KINDS) for (const id of [...this.p[k].keys()]) this.drop(k, id); }
}
