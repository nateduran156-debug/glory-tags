import { Client, Events, GatewayIntentBits } from 'discord.js';
import { commandMap } from './commands.js';
import { handlePanelButton, handlePanelMessage } from './panel.js';
import { failure, reply } from './ui.js';

if (!process.env.DISCORD_BOT_TOKEN) {
  console.error('DISCORD_BOT_TOKEN is not set.');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.once(Events.ClientReady, readyClient => {
  console.log(`Online as ${readyClient.user.tag} • ${commandMap.size} commands loaded`);
});

client.on(Events.InteractionCreate, async interaction => {
  if (interaction.isButton()) {
    await handlePanelButton(interaction).catch(error => {
      console.error('panel button:', error);
    });
    return;
  }
  if (!interaction.isChatInputCommand()) return;

  const command = commandMap.get(interaction.commandName);
  if (!command) return;

  try {
    await command.execute(interaction);
  } catch (error) {
    console.error(`/${interaction.commandName}`, error);
    await reply(interaction, failure('Unexpected error', 'The command failed before it could finish. Check the bot logs.'), true).catch(() => {});
  }
});

client.on(Events.MessageCreate, async message => {
  await handlePanelMessage(message).catch(error => {
    console.error('panel message:', error);
  });
});

client.login(process.env.DISCORD_BOT_TOKEN);