import { SlashCommandBuilder } from 'discord.js';
import { randomInt } from 'node:crypto';
import { config, fmt } from '../config.js';
import * as db from '../db.js';
import { COLORS, embed, reply, parseAmount, duration } from '../util.js';

const HOUR = 3_600_000;

const JOBS = [
  'picked cherries at the fruit farm',
  'polished the slot machines',
  'dealt cards at the blackjack table',
  'sold lemonade by the casino door',
  'counted chips in the vault',
  'parked cars for high rollers',
  'fixed a jammed roulette wheel',
  'made fruit smoothies at the bar',
  'guarded the jackpot',
  'swept up the confetti after a big win',
];

export default [
  {
    data: new SlashCommandBuilder()
      .setName('balance')
      .setDescription('Show your coins (or someone else\'s)')
      .addUserOption((o) => o.setName('user').setDescription('Whose balance to show')),
    async execute(i) {
      const user = i.options.getUser('user') ?? i.user;
      if (user.bot) return reply(i, 'Bots don\'t play in the casino.');
      const u = db.getUser(i.guildId, user.id);
      const rank = db.rankOf(i.guildId, u.balance);
      const net = u.won - u.wagered;
      await i.reply({
        embeds: [
          embed()
            .setAuthor({ name: user.displayName ?? user.username, iconURL: user.displayAvatarURL() })
            .setDescription(`Balance: ${fmt(u.balance)}\nRank: **#${rank}**`)
            .addFields(
              { name: 'Total bet', value: fmt(u.wagered), inline: true },
              { name: 'Total won', value: fmt(u.won), inline: true },
              { name: 'Net', value: `${net >= 0 ? '📈' : '📉'} ${net >= 0 ? '+' : '−'}${Math.abs(net).toLocaleString('en-US')}`, inline: true },
            ),
        ],
      });
    },
  },

  {
    data: new SlashCommandBuilder().setName('daily').setDescription('Claim your daily coins (bigger with a streak)'),
    async execute(i) {
      const { daily } = config;
      const u = db.getUser(i.guildId, i.user.id);
      const now = Date.now();
      const since = now - u.last_daily;
      if (since < daily.cooldownHours * HOUR) {
        return reply(i, `⏰ You already claimed today. Come back in **${duration(daily.cooldownHours * HOUR - since)}**.`);
      }
      const streak = since < daily.streakResetHours * HOUR ? u.daily_streak + 1 : 1;
      const bonus = Math.min((streak - 1) * daily.streakBonus, daily.maxStreakBonus);
      const amount = daily.amount + bonus;
      db.claimDaily(i.guildId, i.user.id, amount, now, streak);
      await i.reply({
        embeds: [
          embed(COLORS.win)
            .setTitle('🎁 Daily reward')
            .setDescription(
              `You got ${fmt(amount)}` + (bonus ? ` (incl. ${fmt(bonus)} streak bonus)` : '') +
              `\n🔥 Streak: **${streak}** day${streak === 1 ? '' : 's'}` +
              `\nBalance: ${fmt(u.balance + amount)}`,
            ),
        ],
      });
    },
  },

  {
    data: new SlashCommandBuilder().setName('work').setDescription('Do a shift and earn some coins'),
    async execute(i) {
      const { work } = config;
      const u = db.getUser(i.guildId, i.user.id);
      const now = Date.now();
      const cd = work.cooldownMinutes * 60_000;
      if (now - u.last_work < cd) {
        return reply(i, `😮‍💨 You're tired. Work again in **${duration(cd - (now - u.last_work))}**.`);
      }
      const amount = randomInt(work.min, work.max + 1);
      db.claimWork(i.guildId, i.user.id, amount, now);
      const job = JOBS[randomInt(JOBS.length)];
      await i.reply({
        embeds: [embed(COLORS.win).setDescription(`💼 You ${job} and earned ${fmt(amount)}.\nBalance: ${fmt(u.balance + amount)}`)],
      });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('pay')
      .setDescription('Give coins to another member')
      .addUserOption((o) => o.setName('user').setDescription('Who gets the coins').setRequired(true))
      .addStringOption((o) => o.setName('amount').setDescription('How many coins (number, "half" or "all")').setRequired(true)),
    async execute(i) {
      const to = i.options.getUser('user');
      if (to.bot) return reply(i, 'You can\'t pay a bot.');
      if (to.id === i.user.id) return reply(i, 'You can\'t pay yourself.');
      const { balance } = db.getUser(i.guildId, i.user.id);
      const amount = parseAmount(i.options.getString('amount'), balance);
      if (!Number.isFinite(amount) || amount < config.pay.min) return reply(i, 'Enter a valid amount.');
      if (!db.transfer(i.guildId, i.user.id, to.id, amount)) return reply(i, `You only have ${fmt(balance)}.`);
      await i.reply({ embeds: [embed(COLORS.win).setDescription(`💸 ${i.user} sent ${fmt(amount)} to ${to}.`)] });
    },
  },

  {
    data: new SlashCommandBuilder().setName('leaderboard').setDescription('Richest players on this server'),
    async execute(i) {
      const rows = db.leaderboard(i.guildId, config.leaderboardSize);
      const medals = ['🥇', '🥈', '🥉'];
      const lines = rows.map((r, n) => `${medals[n] ?? `**${n + 1}.**`} <@${r.user_id}> — ${fmt(r.balance)}`);
      await i.reply({
        embeds: [
          embed(COLORS.neutral)
            .setTitle('🏆 Leaderboard')
            .setDescription(lines.join('\n') || 'Nobody has played yet. Try `/daily`!')
            .setFooter({ text: `Slots jackpot: ${db.getJackpot(i.guildId).toLocaleString('en-US')} ${config.currency.name}` }),
        ],
        allowedMentions: { parse: [] },
      });
    },
  },
];
