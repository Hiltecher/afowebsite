// The Motorhome's private messages, on or off. A button under every one of them, and /messages, which also works in the chat with the bot itself.
// The bot doesn't read what people type, so there is no "!disable": Discord only tells it about buttons and commands.
import type { Deps, Interaction } from './bot';

export const MESSAGE_BUTTONS = ['dmoff', 'dmon'];
/** `on`: he gets them now, so the button turns them off. */
export const switches = (on: boolean) => [{ type: 1, components: [{ type: 2, style: 2, label: on ? 'Turn these messages off' : 'Turn them back on', custom_id: on ? 'dmoff' : 'dmon' }] }];
/** For the chat with the bot. On the server it is in commands.json, with the others. */
export const DM_COMMANDS = [{ name: 'messages', description: "Turn the bot's private messages on or off", type: 1, contexts: [1], integration_types: [0] }];

export async function messages(i: Interaction, d: Deps, want?: boolean) {
  const user = i.member?.user.id ?? i.user?.id, say = (content: string, components: unknown[] = []) => ({ type: 4, data: { content, components, flags: 64, allowed_mentions: { parse: [] } } });
  const on = user && d.messages ? await d.messages(user, want).catch((e) => { console.error('messages setting failed', e); d.defer(Promise.resolve(d.note?.("the Motorhome didn't answer, so the private messages setting didn't change."))); return null; }) : null;
  if (typeof on !== 'boolean') return say("I couldn't change that just now, so nothing is different. Please try again in a few minutes.");
  return say(on ? (want ? "They're back on. You get one message at most every few hours, and a call-out straight away." : 'You get private messages about your Motorhome.') : `${want === false ? 'Done. No' : 'You get no'} more private messages about your Motorhome. Everything still waits for you there, on the website.`, switches(on));
}
