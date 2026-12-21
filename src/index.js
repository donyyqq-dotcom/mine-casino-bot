import { Client, Events, GatewayIntentBits, InteractionContextType, MessageFlags, ActivityType } from 'discord.js';
import { commands } from './commands/index.js';
import { warmUp } from './slots/pool.js';

const token = process.env.DISCORD_TOKEN;
if (!token || token === 'paste-your-bot-token-here') {
  console.error('❌ DISCORD_TOKEN is missing. Open the .env file and paste your bot token (see README.md).');
  process.exit(1);
}

const byName = new Map(commands.map((c) => [c.data.name, c]));
const byButton = new Map(commands.filter((c) => c.buttonPrefix).map((c) => [c.buttonPrefix, c]));

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, async (c) => {
  console.log(`✅ Logged in as ${c.user.tag} — in ${c.guilds.cache.size} server(s)`);
  c.user.setActivity('🎰 /slots', { type: ActivityType.Playing });

  // Register slash commands. With GUILD_ID they appear instantly on that server;
  // without it they are registered for every server (can take up to an hour the first time).
  const body = commands.map((cmd) => cmd.data.setContexts(InteractionContextType.Guild).toJSON());
  try {
    if (process.env.GUILD_ID) {
      await c.application.commands.set(body, process.env.GUILD_ID);
      console.log(`✅ Registered ${body.length} commands on server ${process.env.GUILD_ID}`);
    } else {
      await c.application.commands.set(body);
      console.log(`✅ Registered ${body.length} global commands`);
    }
  } catch (err) {
    console.error('❌ Could not register commands:', err.message);
  }

  // Warm up the slot renderer so the first spin is fast.
  warmUp().then(() => console.log('✅ Slot renderer ready')).catch((e) => console.error('Slot renderer failed:', e));
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (!interaction.inGuild()) return;
    if (interaction.isChatInputCommand()) {
      await byName.get(interaction.commandName)?.execute(interaction);
    } else if (interaction.isButton()) {
      await byButton.get(interaction.customId.split(':')[0])?.button(interaction);
    }
  } catch (err) {
    console.error(`Error in ${interaction.commandName ?? interaction.customId}:`, err);
    const payload = { content: '⚠️ Something went wrong. Try again.', flags: MessageFlags.Ephemeral };
    try {
      if (interaction.deferred || interaction.replied) await interaction.followUp(payload);
      else await interaction.reply(payload);
    } catch { /* interaction expired */ }
  }
});

process.on('unhandledRejection', (err) => console.error('Unhandled:', err));

client.login(token).catch((err) => {
  console.error(err.code === 'TokenInvalid' ? '❌ The bot token in .env is wrong. Copy it again from the Developer Portal (Bot → Reset Token).' : err);
  process.exitCode = 1;
  client.destroy();
});
