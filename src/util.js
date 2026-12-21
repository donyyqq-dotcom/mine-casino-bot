import { EmbedBuilder, MessageFlags } from 'discord.js';
import { config, fmt } from './config.js';
import { getUser, tryDebit } from './db.js';

export const COLORS = { info: 0x8e44ad, win: 0x2ecc71, lose: 0xe74c3c, neutral: 0xf1c40f };

export const embed = (color = COLORS.info) => new EmbedBuilder().setColor(color);

export function reply(interaction, text, color = COLORS.lose) {
  const payload = { embeds: [embed(color).setDescription(text)], flags: MessageFlags.Ephemeral };
  return interaction.deferred || interaction.replied ? interaction.followUp(payload) : interaction.reply(payload);
}

/** Adds the standard bet option (accepts a number, "all", "half" or "10k"). */
export function betOption(builder) {
  return builder.addStringOption((o) =>
    o.setName('bet').setDescription(`Amount to bet (${config.bets.min}–${config.bets.max}), or "all" / "half"`).setRequired(true),
  );
}

export function parseAmount(raw, balance) {
  const s = String(raw).trim().toLowerCase().replace(/[,_\s]/g, '');
  if (s === 'all' || s === 'max') return balance;
  if (s === 'half') return Math.floor(balance / 2);
  const m = s.match(/^(\d+(?:\.\d+)?)([km]?)$/);
  if (!m) return NaN;
  const mult = m[2] === 'k' ? 1e3 : m[2] === 'm' ? 1e6 : 1;
  return Math.floor(Number(m[1]) * mult);
}

// One game at a time per user, so nobody can spend the same coins twice
// or spam spins while an animation is still running.
const busy = new Set();
const key = (i) => `${i.guildId}:${i.user.id}`;
export const isBusy = (i) => busy.has(key(i));
export const lock = (i) => busy.add(key(i));
export const unlock = (i) => busy.delete(key(i));

/**
 * Validates the bet and takes it from the balance. Returns the bet, or null after
 * replying with the reason. On success the user is locked; call unlock(i) when done.
 */
export async function takeBet(interaction) {
  if (isBusy(interaction)) {
    await reply(interaction, '⏳ Finish your current game first.');
    return null;
  }
  const { balance } = getUser(interaction.guildId, interaction.user.id);
  const max = Math.min(config.bets.max, balance);
  let bet = parseAmount(interaction.options.getString('bet'), balance);
  const raw = interaction.options.getString('bet').toLowerCase();
  if ((raw === 'all' || raw === 'max') && bet > config.bets.max) bet = config.bets.max;
  if (!Number.isFinite(bet) || bet <= 0) {
    await reply(interaction, 'Enter a bet like `100`, `5k`, `half` or `all`.');
    return null;
  }
  if (bet < config.bets.min) {
    await reply(interaction, `Minimum bet is ${fmt(config.bets.min)}.`);
    return null;
  }
  if (bet > config.bets.max) {
    await reply(interaction, `Maximum bet is ${fmt(config.bets.max)}.`);
    return null;
  }
  if (bet > balance) {
    await reply(interaction, `You only have ${fmt(balance)}.` + (max >= config.bets.min ? '' : ' Try `/daily` or `/work`.'));
    return null;
  }
  lock(interaction);
  if (!tryDebit(interaction.guildId, interaction.user.id, bet)) {
    unlock(interaction);
    await reply(interaction, 'Not enough coins.');
    return null;
  }
  return bet;
}

export function duration(ms) {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return [h && `${h}h`, m && `${m}m`, !h && sec && `${sec}s`].filter(Boolean).join(' ') || '0s';
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, process.env.NO_DELAY ? 0 : ms));
