// Race week: /raceweek, /delay and /live, plus the jobs that run on the five-minute timer (index.ts, scheduled).
//
// Nothing is posted for a round until an administrator runs /raceweek, checks the preview and presses "Post and schedule".
// That posts attendance, opens the lineup posts, and schedules the rest: lineup reminder, lock notice, briefing pings,
// stream links and the report window. The plan lives in KV ("rw:7"), not in the public repo, because it holds the server password.
import { isAdmin, isBoard, newId, opts, races, reply, rules, teamName, today, type Deps, type Interaction } from './bot';
import { Half, later, plainly, trouble } from './answer';
import { openBoards } from './lineups';
import { queueCheck } from './server';
import { reminder } from './liveries';
import { raceOnOrAfter, type League, type Race } from '../../src/lib/contract-rules';
import { londonTime } from '../../src/lib/lineup-rules';
import season from '../../src/data/season5.json';
import rulesJson from '../../src/data/contract-rules.json';
import market from '../../src/data/market.json';

const MIN = 60_000, HOUR = 60 * MIN;
const EPHEMERAL = 64;
const LEAGUES: League[] = ['L1', 'L2'];
const leagueName = (l: League) => (l === 'L1' ? 'League 1' : 'League 2');
/** UK start of each league's session (rulebook 2.5: 6:00pm), used until /raceweek sets the round's own times. */
export const DEFAULT_START: Record<League, string> = { L1: '18:00', L2: '19:30' };
const FLAGS: Record<string, string> = { Bahrain: '🇧🇭', Miami: '🇺🇸', Istanbul: '🇹🇷', Jeddah: '🇸🇦', Sepang: '🇲🇾', Silverstone: '🇬🇧', Indianapolis: '🇺🇸', 'Abu Dhabi': '🇦🇪', Interlagos: '🇧🇷', Spa: '🇧🇪' };
const roleName = (rulesJson as any).discordRoles as Record<'L1' | 'L2' | 'main' | 'reserve', string>;
export const RACEWEEK_COMMANDS = ['raceweek', 'delay', 'live'];
/** Channels the bot posts in, and what it needs there (checked by /setup and shown in the /raceweek preview). */
export const NEEDS: { channel: string; perms: Perm[] }[] = [
  { channel: 'attendance', perms: ['View Channel', 'Send Messages', 'Read Message History', 'Add Reactions', 'Mention Everyone'] },
  { channel: 'registration', perms: ['View Channel', 'Send Messages', 'Send Messages in Threads', 'Read Message History', 'Mention Everyone'] },
  { channel: 'announcements', perms: ['View Channel', 'Send Messages', 'Mention Everyone'] },
  { channel: 'live', perms: ['View Channel', 'Send Messages', 'Embed Links', 'Mention Everyone'] },
  { channel: 'server-status', perms: ['View Channel', 'Send Messages', 'Mention Everyone'] },
  { channel: 'reports', perms: ['View Channel', 'Send Messages', 'Send Messages in Threads', 'Read Message History'] },
  { channel: 'content', perms: ['View Channel', 'Send Messages', 'Send Messages in Threads', 'Mention Everyone'] },
  { channel: 'admins', perms: ['View Channel', 'Send Messages', 'Embed Links'] },
  { channel: 'logs', perms: ['View Channel', 'Send Messages', 'Embed Links'] },
  { channel: 'non-verified', perms: ['View Channel', 'Send Messages', 'Embed Links'] },
  { channel: 'driver-signup', perms: ['View Channel', 'Send Messages', 'Embed Links'] },
  ...((market.mode as string) === 'open' ? [{ channel: market.channel, perms: ['View Channel', 'Send Messages', 'Embed Links'] as Perm[] }] : []),
];
export const PERMS = {
  'View Channel': 1n << 10n, 'Send Messages': 1n << 11n, 'Embed Links': 1n << 14n, 'Read Message History': 1n << 16n,
  'Add Reactions': 1n << 6n, 'Mention Everyone': 1n << 17n, 'Send Messages in Threads': 1n << 38n,
} as const;
export type Perm = keyof typeof PERMS;

type Place = { channel: string; message: string };
export type Plan = {
  round: number; format: 'feature' | 'sprint'; laps: Record<League, number>; start: Record<League, string>; // ISO times
  weather: string; password?: string; timing: Partial<Record<League, string>>;
  attendance?: Place; reports?: Place;
  /** Jobs already done, so nothing is posted twice. */
  done: Record<string, string>;
};
type Draft = { plan: Plan; by: string };

const stamp = (t: Date | string, f = 'F') => `<t:${Math.floor(new Date(t).getTime() / 1000)}:${f}>`;
const raceOf = (round: number) => races.find((r) => r.round === round)!;
export const loadPlan = async (d: Deps, round: number): Promise<Plan | null> => { const s = await d.kv.get(`rw:${round}`); return s ? JSON.parse(s) : null; };
const savePlan = (d: Deps, p: Plan) => d.kv.put(`rw:${p.round}`, JSON.stringify(p), { expirationTtl: 60 * 60 * 24 * 60 });

/** When a league's qualifying starts: the round's own time once /raceweek is run, otherwise the usual one. */
export async function startOf(d: Deps, race: Race, league: League): Promise<Date> {
  const plan = await loadPlan(d, race.round);
  return plan ? new Date(plan.start[league]) : londonTime(race.date, DEFAULT_START[league]);
}

/** Lineups lock 24 hours before League 1 starts. */
export async function lockOf(d: Deps, race: Race): Promise<Date> {
  const plan = await loadPlan(d, race.round);
  return new Date((plan ? new Date(plan.start.L1) : londonTime(race.date, DEFAULT_START.L1)).getTime() - 24 * HOUR);
}

/** "@Role" text plus the allowed_mentions that makes Discord ping exactly those roles. Unknown roles are written as plain text. */
async function ping(d: Deps, names: string[]) {
  const all = await d.discord!.roles();
  const ids = names.map((n) => all.find((r) => r.name.trim().toLowerCase() === n.trim().toLowerCase())?.id);
  return { text: names.map((n, k) => (ids[k] ? `<@&${ids[k]}>` : `@${n}`)).join(' '), allowed: { parse: [] as string[], roles: ids.filter((x): x is string => !!x) } };
}
const managerRole = (d: Deps) => d.config.managerRoleName ?? 'Manager';

export function attendanceText(p: Plan, roles: string) {
  const race = raceOf(p.round), line = '━━━━━━━━━━━━━━━━━━';
  const parts = ['10 Minute Practice', '15 Minute Qualifying', ...(p.format === 'sprint' ? ['Race 1', 'Race 2'] : ['Feature Race'])];
  const block = (l: League) => [
    `${l === 'L1' ? '🟢' : '🔵'} LEAGUE ${l === 'L1' ? 1 : 2}`,
    ...(p.password ? [`Password: ${p.password}`] : []),
    `Live Timing: ${p.timing[l] ? `[CLICK HERE](<${p.timing[l]}>)` : 'link to follow'}`,
    `Session Start time: ${stamp(p.start[l])}`,
    `Race: ${p.laps[l]} laps${p.format === 'sprint' ? ' x 2' : ''}`,
  ];
  return [`# AFO Round ${p.round} - ${race.track}`, roles, '',
    ...[`Circuit: ${race.track} ${FLAGS[race.track ?? ''] ?? ''}`.trim(), `Weather: ${p.weather}`, `Format: ${p.format.toUpperCase()} | ${parts.join(' ▶️ ')}`, line, ...block('L1'), '', ...block('L2'), line, '',
      'REACT TO CONFIRM:', '🟢 Attending League 1', '🔵 Attending League 2', '❌ Not attending', '🟡 Reserve, available if needed'].map((x) => (x && x !== line ? `**${x}**` : x)),
  ].join('\n');
}

// ---------- Timed jobs ----------
type Job = { key: string; at: Date; until: Date; what: string; /** null = not ready yet, look again next time */ ready?: () => Promise<unknown | null>; run: (found?: any) => Promise<void> };

export function jobs(d: Deps, p: Plan): Job[] {
  const race = raceOf(p.round), t = (l: League, plus: number) => new Date(new Date(p.start[l]).getTime() + plus);
  const reportsClose = new Date(londonTime(nextDay(race.date), '23:59'));
  const out: Job[] = [
    { key: 'remind', at: t('L1', -48 * HOUR), until: t('L1', -26 * HOUR), what: 'Lineup reminder, only if teams are missing', run: () => nudgeManagers(d, p, false) },
    { key: 'lock', at: t('L1', -24 * HOUR), until: t('L1', -12 * HOUR), what: 'Lineups locked notice', run: () => nudgeManagers(d, p, true) },
    { key: 'skins', at: t('L1', -24 * HOUR + 10 * MIN), until: t('L1', -2 * HOUR), what: 'Skins reminder for drivers, in the Garage post', ready: () => reminder(d, p.round), run: async (r: { channel: string; text: string }) => {
      const who = await ping(d, [roleName.main, roleName.reserve]);
      await d.discord!.send(r.channel, { content: `${who.text}\n${r.text}`, allowed_mentions: who.allowed });
    } },
  ];
  for (const l of LEAGUES) {
    if (d.server?.target(l)) out.push({
      key: `server:${l}`, at: t('L1', -24 * HOUR + 5 * MIN), until: t('L1', -3 * HOUR), what: `Last check that the ${leagueName(l)} server has every lineup`,
      run: () => queueCheck(d, race, l),
    });
    out.push({
      key: `brief:${l}`, at: t(l, l === 'L1' ? -30 * MIN : -15 * MIN), until: t(l, 5 * MIN), what: `${leagueName(l)} briefing ping`, run: async () => {
        const who = await ping(d, [roleName[l]]);
        await d.discord!.post('announcements', { content: `${who.text} Make sure to join the briefing VC. ${p.format === 'sprint' ? 'Sprint' : 'Feature'} round, session starts ${stamp(p.start[l], 'R')}.`, allowed_mentions: who.allowed });
      },
    }, {
      key: `live:${l}`, at: t(l, -20 * MIN), until: t(l, 90 * MIN), what: `${leagueName(l)} stream link, once the stream is up`,
      ready: () => d.stream?.(p.round, l) ?? Promise.resolve(null),
      run: (url: string) => postStream(d, url),
    }, {
      key: `nolive:${l}`, at: t(l, 25 * MIN), until: t(l, 60 * MIN), what: '', ready: async () => (p.done[`live:${l}`] ? null : true),
      run: () => d.discord!.post('admins', { content: `I can't find the ${leagueName(l)} stream for Round ${p.round} on YouTube. If it's live, post it with \`/live\`.`, allowed_mentions: { parse: [] } }),
    });
  }
  out.push({
    key: 'reports', at: t('L2', 90 * MIN), until: t('L2', 8 * HOUR), what: 'Report window opens', run: async () => {
      p.reports = await d.discord!.open('reports', `REPORT WINDOW FOR ROUND ${p.round} OPEN`, {
        content: `Reports for Round ${p.round} (${race.track}) are open for both leagues. They close ${stamp(reportsClose)}.\n\nMake a new post for each incident with:\n**Protestor:**\n**Defendant:**\n**League, race and lap:**\n**What happened:**\n**Video:** (required, rule 5.3.1)`,
        allowed_mentions: { parse: [] },
      });
    },
  }, {
    key: 'reportsclosed', at: reportsClose, until: new Date(reportsClose.getTime() + 12 * HOUR), what: 'Report window closes', run: async () => {
      const body = { content: `Reports for Round ${p.round} (${race.track}) are closed. Please wait for the verdicts!`, allowed_mentions: { parse: [] } };
      if (!p.reports) { await d.discord!.open('reports', `REPORT WINDOW FOR ROUND ${p.round} CLOSED`, body); return; }
      await d.discord!.edit(p.reports.channel, p.reports.message, body);
      await d.discord!.rename(p.reports.channel, `REPORT WINDOW FOR ROUND ${p.round} CLOSED`);
    },
  });
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}
const nextDay = (ymd: string) => new Date(Date.parse(`${ymd}T12:00:00Z`) + 24 * HOUR).toISOString().slice(0, 10);
const postStream = (d: Deps, url: string) => d.discord!.post('live', { content: `@here ${url}`, allowed_mentions: { parse: ['everyone'] } });

/** In each league's lineup post: chase missing teams (before the lock), or announce the lock. */
async function nudgeManagers(d: Deps, p: Plan, locked: boolean) {
  const { doc } = await d.lineups!.read();
  const who = await ping(d, [managerRole(d)]);
  let sent = 0, failed: unknown;
  for (const l of LEAGUES) {
    const lr = doc.rounds[p.round]?.[l];
    const missing = rules.teams.filter((t) => t.league === l && !lr?.teams[t.name]).map((t) => teamName(t.name));
    if (!lr?.board || (!locked && !missing.length)) continue;
    const lock = new Date(new Date(p.start.L1).getTime() - 24 * HOUR);
    await d.discord!.send(lr.board.channel, {
      content: locked
        ? `${who.text} It is less than 24 hours until the race weekend begins. Lineups are locked, and any further changes with \`/lineup\` need the Race Director's approval.${missing.length ? `\n\nNo lineup from: ${missing.join(', ')}.` : ''}`
        : `${who.text} Still waiting for a lineup from: **${missing.join(', ')}**.\nUse \`/lineup\` before ${stamp(lock)}.`,
      allowed_mentions: who.allowed,
    }).then(() => { sent++; }, (e) => { failed = e; console.error(`${l} lineup notice failed`, e); });
  }
  if (failed && !sent) throw failed; // retry only if nobody was pinged
}

/** Runs every five minutes. Each job is claimed before it runs, so an overlap can't post twice; a failure is retried until its window ends. */
export async function tick(d: Deps): Promise<string[]> {
  if (!d.discord) return [];
  const now = d.now().getTime(), log: string[] = [];
  for (const race of races) {
    const away = Date.parse(`${race.date}T12:00:00Z`) - now;
    if (away > 7 * 24 * HOUR || away < -3 * 24 * HOUR) continue;
    const p = await loadPlan(d, race.round);
    if (!p) { await askForPlan(d, race, now, log); continue; }
    for (const j of jobs(d, p)) {
      const { key } = j;
      if (p.done[key] || now < j.at.getTime() || now >= j.until.getTime()) continue;
      try {
        const found = j.ready ? await j.ready() : undefined;
        if (found === null) continue;
        // Looking for a stream takes seconds, and someone may have used /live or /delay meanwhile: start from what's stored now.
        const latest = await loadPlan(d, p.round);
        if (latest) Object.assign(p, latest);
        if (p.done[key]) continue;
        p.done[key] = d.now().toISOString();
        await savePlan(d, p);
        await j.run(found);
        await savePlan(d, p); // a job may have noted where it posted
        log.push(`R${p.round} ${key}: done`);
      } catch (e) {
        if (p.done[key]) { delete p.done[key]; await savePlan(d, p); }
        log.push(`R${p.round} ${key}: failed, will retry (${plainly(e)})`);
      }
    }
  }
  return log;
}

/** Monday of race week, noon to 10pm: ask the admins to set the round up if nobody has. */
async function askForPlan(d: Deps, race: Race, now: number, log: string[]) {
  const monday = new Date(Date.parse(`${race.date}T12:00:00Z`) - 5 * 24 * HOUR).toISOString().slice(0, 10);
  if (now < londonTime(monday, '12:00').getTime() || now >= londonTime(monday, '22:00').getTime()) return;
  const key = `rwn:${race.round}`;
  if (await d.kv.get(key)) return;
  await d.kv.put(key, '1', { expirationTtl: 60 * 60 * 24 * 14 });
  try {
    await d.discord!.post('admins', { content: `It's race week: Round ${race.round}, ${race.track}. Nobody has set it up yet. Run \`/raceweek\` to post attendance, open lineups and schedule the pings.`, allowed_mentions: { parse: [] } });
    log.push(`R${race.round}: asked for /raceweek`);
  } catch (e) { await d.kv.delete(key); log.push(`R${race.round}: could not ask for /raceweek (${plainly(e)})`); }
}

// ---------- Commands ----------
export async function raceweekCommand(i: Interaction, d: Deps) {
  if (!d.discord) return reply('Discord is not set up on this Worker.');
  const name = i.data!.name, o = opts(i);
  if (name === 'raceweek') return isAdmin(i.member, d) ? preview(i, d, o) : reply('Only administrators can set up a race week.');
  if (!isBoard(i.member, d)) return reply('Only the board can use this command.');
  const race = races.find((r) => r.date === today(d));
  return name === 'delay' ? later(i, d, () => delay(i, d, race, o), { check: '#server-status' }) : later(i, d, () => live(d, race, o), { check: '#live' });
}

const hhmm = (s: unknown) => { const m = String(s).trim().match(/^([01]?\d|2[0-3])[:.]([0-5]\d)$/); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null; };
const link = (s: unknown) => { try { const u = new URL(String(s)); return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null; } catch { return null; } };

async function preview(i: Interaction, d: Deps, o: Record<string, any>) {
  const race = o.round ? races.find((r) => r.round === Number(o.round)) : raceOnOrAfter(today(d), races);
  if (!race || race.date < today(d)) return reply(o.round ? `Round ${o.round} isn't an upcoming round.` : 'There are no rounds left this season.');
  const old = await loadPlan(d, race.round);
  const last = old ?? (JSON.parse((await d.kv.get('rw:last')) ?? '{}') as Partial<Plan>);

  const start = {} as Record<League, string>;
  for (const l of LEAGUES) {
    const given = o[l === 'L1' ? 'league1_start' : 'league2_start'];
    if (given !== undefined && !hhmm(given)) return reply(`"${given}" isn't a time. Use UK time like 18:00.`);
    start[l] = given !== undefined ? londonTime(race.date, hhmm(given)!).toISOString() : old?.start[l] ?? londonTime(race.date, DEFAULT_START[l]).toISOString();
  }
  if (start.L2 <= start.L1) return reply('League 2 has to start after League 1.');
  const timing: Plan['timing'] = { ...(last.timing ?? {}) };
  for (const l of LEAGUES) {
    const given = o[l === 'L1' ? 'league1_timing' : 'league2_timing'];
    if (given === undefined) continue;
    const u = link(given);
    if (!u) return reply(`"${given}" isn't a link.`);
    timing[l] = u;
  }
  const plan: Plan = {
    round: race.round, format: o.format, laps: { L1: Number(o.league1_laps), L2: Number(o.league2_laps) }, start, timing,
    weather: String(o.weather ?? old?.weather ?? 'Dry'), password: o.password ?? last.password, attendance: old?.attendance, reports: old?.reports, done: old?.done ?? {},
  };
  const id = newId();
  await d.kv.put(`rwd:${id}`, JSON.stringify({ plan, by: i.member!.user.id } satisfies Draft), { expirationTtl: 60 * 60 });
  const site = (season as any).sessions, notes: string[] = [];
  const uk = (l: League) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(start[l]));
  if (uk('L1') !== site.league1.quali || uk('L2') !== site.league2.quali) notes.push(`The website shows ${site.league1.quali} and ${site.league2.quali}. This uses ${uk('L1')} and ${uk('L2')} UK time.`);
  // 1.4.1: a feature race is 14 to 18 laps.
  if (plan.format === 'feature') for (const l of LEAGUES) if (plan.laps[l] < 14 || plan.laps[l] > 18) notes.push(`${leagueName(l)} is set to ${plan.laps[l]} laps. The rulebook says a feature race is 14 to 18 (1.4.1).`);
  for (const l of LEAGUES) if (!timing[l]) notes.push(`No live timing link for ${leagueName(l)}. Add one with the ${l === 'L1' ? 'league1_timing' : 'league2_timing'} option.`);
  return {
    type: 4, data: {
      flags: EPHEMERAL, allowed_mentions: { parse: [] },
      content: `${old?.attendance ? '**Update** (the attendance post is edited, nobody is pinged again)' : '**Preview.** Nothing is posted yet'}:\n\n${attendanceText(plan, '@Driver @Reserve')}`,
      embeds: [{ title: 'Then, automatically', color: 0xe2001a, description: schedule(d, plan), ...(notes.length ? { fields: [{ name: 'Check', value: notes.map((n) => `⚠️ ${n}`).join('\n').slice(0, 1024) }] } : {}) }],
      components: [{ type: 1, components: [{ type: 2, style: 3, label: old?.attendance ? 'Update' : 'Post and schedule', custom_id: `rwgo:${id}` }, { type: 2, style: 2, label: 'Cancel', custom_id: `rwno:${id}` }] }],
    },
  };
}
const schedule = (d: Deps, p: Plan) => jobs(d, p).filter((j) => j.what && !p.done[j.key] && j.until > d.now()).map((j) => `• ${stamp(j.at, 'f')}: ${j.what}`).join('\n') || 'Nothing left to do.';

export async function raceweekButton(i: Interaction, d: Deps, action: string, id: string) {
  const s = await d.kv.get(`rwd:${id}`);
  if (!s) return { type: 7, data: { content: 'This preview has expired. Run /raceweek again.', embeds: [], components: [] } };
  if (!isAdmin(i.member, d)) return reply('Only administrators can set up a race week.');
  await d.kv.delete(`rwd:${id}`); // a second press finds nothing to do
  if (action === 'rwno') return { type: 7, data: { content: 'Cancelled. Nothing was posted.', embeds: [], components: [] } };
  return later(i, d, async () => {
    const { plan: p } = JSON.parse(s) as Draft, out: string[] = [], race = raceOf(p.round);
    const now = await loadPlan(d, p.round); // jobs may have run since the preview
    if (now) { p.done = now.done; p.attendance = now.attendance; p.reports = now.reports; }
    try {
      const who = await ping(d, [roleName.main, roleName.reserve]);
      const body = { content: attendanceText(p, who.text), allowed_mentions: p.attendance ? { parse: [] } : who.allowed };
      if (p.attendance) await d.discord!.edit(p.attendance.channel, p.attendance.message, body);
      else {
        p.attendance = await d.discord!.open('attendance', '', body);
        const at = p.attendance;
        out.push(`✅ Attendance: <#${at.channel}>`);
        try { for (const e of ['🟢', '🔵', '❌', '🟡']) await d.discord!.react(at.channel, at.message, e); }
        catch (e) { await trouble(d, i, `the attendance post is up, but not all of its reactions. ${plainly(e)}`); out.push(`⚠️ I couldn't add all four reactions to it, so please add them by hand: 🟢 🔵 ❌ 🟡. ${plainly(e)}`); }
      }
      if (!out.length) out.push(`✅ Attendance: <#${p.attendance.channel}>`);
    } catch (e) { out.push(`❌ Attendance: ${plainly(e)}`); await trouble(d, i, `attendance: ${plainly(e)}`); }
    // Without an attendance post there is nothing to run the week from: leave it unscheduled so it can simply be tried again.
    if (!p.attendance) return { content: `${out.join('\n')}\nNothing was scheduled. Fix this and run /raceweek again.`, embeds: [], components: [] };
    // Saving the plan is what schedules the week, and what stops a second attendance post.
    await savePlan(d, p).catch(() => savePlan(d, p)).catch((e) => { throw new Half(`The attendance post is up in <#${p.attendance!.channel}>, but the round isn't scheduled: ${plainly(e)} Delete that post and run /raceweek again.`); });
    await d.kv.put('rw:last', JSON.stringify({ password: p.password, timing: p.timing })).catch((e) => console.error('could not remember the settings', e));
    out.push(await openBoards(d, race).catch(async (e) => { await trouble(d, i, `lineups: ${plainly(e)}`); return `❌ Lineups: ${plainly(e)} Run \`/lineups-open\` to try again.`; }));
    return { content: `**Round ${p.round} is set up.**\n${out.join('\n')}`, embeds: [{ title: 'Scheduled', color: 0xe2001a, description: schedule(d, p) }], components: [] };
  }, { update: true, check: '#attendance', failed: (why, half) => ({ content: half ? `⚠️ ${why}` : `Something went wrong, so nothing was posted: ${why} Run /raceweek again.`, embeds: [], components: [] }) });
}

/** Race day: push a league (or both) back. Moves the pings still to come, updates attendance and tells the drivers. */
async function delay(i: Interaction, d: Deps, race: Race | undefined, o: Record<string, any>): Promise<string> {
  const p = race && (await loadPlan(d, race.round));
  if (!p) return "There is no race set up for today, so there's nothing to delay.";
  const which = o.league === 'both' ? LEAGUES : [o.league as League], mins = Number(o.minutes);
  for (const l of which) p.start[l] = new Date(new Date(p.start[l]).getTime() + mins * MIN).toISOString();
  await savePlan(d, p);
  const now = which.map((l) => `${leagueName(l)} now starts ${stamp(p.start[l], 't')}`).join(', ');
  const who = await ping(d, which.map((l) => roleName[l])).catch(() => ({ text: which.map((l) => `@${roleName[l]}`).join(' '), allowed: { parse: [] as string[], roles: [] as string[] } }));
  const title = which.length === 2 ? 'BOTH LEAGUES' : leagueName(which[0]).toUpperCase();
  await d.discord!.post('server-status', { content: `${who.text}\n**${title} DELAYED BY ${mins} MINUTES**\n${which.map((l) => `${leagueName(l)} now starts ${stamp(p.start[l], 't')}.`).join('\n')}${o.reason ? `\n${String(o.reason).slice(0, 200)}` : ''}`, allowed_mentions: who.allowed })
    .catch((e) => { throw new Half(`The new times are saved (${now}) and the bot's pings follow them, but I couldn't tell the drivers in #server-status: ${plainly(e)} Please post it there yourself. Don't run /delay again, or the time moves twice.`); });
  let note = '';
  try { if (p.attendance) await d.discord!.edit(p.attendance.channel, p.attendance.message, { content: attendanceText(p, (await ping(d, [roleName.main, roleName.reserve])).text), allowed_mentions: { parse: [] } }); }
  catch (e) { console.error('attendance edit failed', e); note = `\n⚠️ The attendance post still shows the old time: ${plainly(e)}`; await trouble(d, i, `the delay is announced, but the attendance post still shows the old time. ${plainly(e)}`); }
  return `Done. ${now}.${note}`;
}

/** Post a stream by hand, if the bot hasn't found it. */
async function live(d: Deps, race: Race | undefined, o: Record<string, any>): Promise<string> {
  const u = link(o.link), l = o.league as League;
  if (!u || !/(^|\.)(youtube\.com|youtu\.be|twitch\.tv)$/.test(new URL(u).hostname)) return 'That needs to be a YouTube or Twitch link.';
  const p = race && (await loadPlan(d, race.round));
  if (p?.done[`live:${l}`]) return `The ${leagueName(l)} stream has already been posted.`;
  if (p) { p.done[`live:${l}`] = d.now().toISOString(); await savePlan(d, p); }
  try { await postStream(d, u); } catch (e) {
    if (p) { delete p.done[`live:${l}`]; await savePlan(d, p).catch(() => {}); } // so it can be posted again
    throw e;
  }
  return 'Posted in #live.';
}

// ---------- YouTube ----------
/** Race streams are titled "British GP | Round 6 Season 5 | League 1 LIVE". League 2 counts its own seasons, so only League 1's is checked. */
export function isStreamOf(title: string, round: number, l: League) {
  return new RegExp(`\\bRound\\s*${round}\\b`, 'i').test(title) && new RegExp(`\\bLeague\\s*${l === 'L1' ? 1 : 2}\\b`, 'i').test(title)
    && (l === 'L2' || new RegExp(`\\bSeason\\s*${(season as any).season}\\b`, 'i').test(title));
}
export const parseFeed = (xml: string) => [...xml.matchAll(/<entry>[\s\S]*?<yt:videoId>([\w-]+)<\/yt:videoId>[\s\S]*?<title>([^<]*)<\/title>/g)].map((m) => ({ id: m[1], title: m[2] }));

/** Newest upload on the channel that is this league's stream for this round, or null. */
export async function findStream(fetcher: typeof fetch, channelId: string, round: number, l: League, now = Date.now()): Promise<string | null> {
  const res = await fetcher(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}&t=${Math.floor(now / 300_000)}`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`YouTube feed answered ${res.status}.`);
  const hit = parseFeed(await res.text()).find((v) => isStreamOf(v.title, round, l));
  return hit ? `https://www.youtube.com/watch?v=${hit.id}` : null;
}

// ---------- Permission check ----------
type Overwrite = { id: string; type: number; allow: string; deny: string };
export type ChannelInfo = { id: string; name: string; type: number; permission_overwrites?: Overwrite[] };

/** The bot's permissions in a channel, by Discord's own order: base roles, then @everyone, role and member overwrites. */
export function permsIn(ch: ChannelInfo, guildId: string, me: { id: string; roles: string[] }, roles: { id: string; permissions: string }[]): bigint {
  const base = roles.filter((r) => r.id === guildId || me.roles.includes(r.id)).reduce((a, r) => a | BigInt(r.permissions), 0n);
  if (base & (1n << 3n)) return ~0n;
  let p = base;
  const ow = ch.permission_overwrites ?? [], put = (x?: { allow: bigint; deny: bigint }) => { if (x) p = (p & ~x.deny) | x.allow; };
  const big = (o?: Overwrite) => o && { allow: BigInt(o.allow), deny: BigInt(o.deny) };
  put(big(ow.find((o) => o.id === guildId)));
  put(ow.filter((o) => o.type === 0 && me.roles.includes(o.id)).map((o) => big(o)!).reduce((a, o) => ({ allow: a.allow | o.allow, deny: a.deny | o.deny }), { allow: 0n, deny: 0n }));
  put(big(ow.find((o) => o.type === 1 && o.id === me.id)));
  return p;
}
/** One line per channel that is missing something the scheduler needs there. */
export function accessProblems(channels: ChannelInfo[], perms: (c: ChannelInfo) => bigint, same: (a: string, b: string) => boolean): string[] {
  return NEEDS.flatMap(({ channel, perms: need }) => {
    const c = channels.find((x) => [0, 5, 15].includes(x.type) && same(x.name, channel));
    if (!c) return [`#${channel}: not found`];
    const have = perms(c), miss = need.filter((n) => !(have & PERMS[n]));
    return miss.length ? [`#${channel}: missing ${miss.join(', ')}`] : [];
  });
}
