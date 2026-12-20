// Registers (or updates) the slash commands on the AFO server. Run after any change to commands.json:
//   DISCORD_BOT_TOKEN=... DISCORD_APP_ID=... DISCORD_GUILD_ID=... node scripts/register.mjs
// Type the token in your terminal for this one command; never save it in a file.
import { readFileSync } from 'node:fs';
const { DISCORD_BOT_TOKEN: token, DISCORD_APP_ID: app, DISCORD_GUILD_ID: guild } = process.env;
if (!token || !app || !guild) { console.error('Set DISCORD_BOT_TOKEN, DISCORD_APP_ID and DISCORD_GUILD_ID.'); process.exit(1); }
const commands = JSON.parse(readFileSync(new URL('../commands.json', import.meta.url), 'utf8'));
const res = await fetch(`https://discord.com/api/v10/applications/${app}/guilds/${guild}/commands`, {
  method: 'PUT', headers: { authorization: `Bot ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(commands),
});
console.log(res.ok ? `Registered ${commands.length} commands.` : `Failed (${res.status}): ${await res.text()}`);
