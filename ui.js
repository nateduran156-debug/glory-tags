import { REST, Routes } from 'discord.js';
import { commands } from './commands.js';

if (!process.env.DISCORD_BOT_TOKEN || !process.env.DISCORD_CLIENT_ID) {
  console.error('DISCORD_BOT_TOKEN and DISCORD_CLIENT_ID are required.');
  process.exit(1);
}

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_BOT_TOKEN);
const body = commands.map(command => command.data.toJSON());
const guildId = process.env.DISCORD_GUILD_ID;
const routes = [
  { route: Routes.applicationCommands(process.env.DISCORD_CLIENT_ID), label: 'globally' },
];
if (guildId) {
  routes.push({
    route: Routes.applicationGuildCommands(process.env.DISCORD_CLIENT_ID, guildId),
    label: `in Discord server ${guildId}`,
  });
}

for (const { route, label } of routes) {
  const deployed = await rest.put(route, { body });
  console.log(`Registered ${deployed.length} commands ${label}.`);
}