import { AttachmentBuilder, SlashCommandBuilder } from 'discord.js';
import { config, fmt } from '../config.js';
import * as db from '../db.js';
import { spin, SYMBOL_EMOJI } from '../slots/engine.js';
import { SPIN_DURATION_MS } from '../slots/render.js';
import { renderSpinAsync } from '../slots/pool.js';
import { COLORS, embed, takeBet, unlock, sleep, betOption } from '../util.js';

const e = SYMBOL_EMOJI;
const num = (n) => Math.floor(n).toLocaleString('en-US');

// Current win streak per player ("guild:user"). Resets when the bot restarts.
const streaks = new Map();

function paytable() {
  const { three, pair } = config.slots;
  const ids = Object.keys(three).reverse();
  const lines = ids.map((id) => `${e[id]}${e[id]}${e[id]} ×${three[id]}  ·  any ${e[id]}${e[id]} ×${pair[id]}`);
  lines[0] += '  **+ JACKPOT**';
  return lines.join('\n');
}

function streakLine(streak, lostStreak) {
  if (streak >= 5) return `\n🔥🔥🔥 **${streak} wins in a row!** You're on fire!`;
  if (streak >= 2) return `\n🔥 Win streak: **${streak}**`;
  if (lostStreak >= 3) return `\n💨 Your ${lostStreak}-win streak ended.`;
  return '';
}

export default [
  {
    data: betOption(new SlashCommandBuilder().setName('slots').setDescription('Spin the mine slot machine 🎰')),
    async execute(i) {
      const bet = await takeBet(i);
      if (bet === null) return;
      try {
        // Settle the money first, so a Discord error later can't lose anyone's coins.
        const g = i.guildId;
        const key = `${g}:${i.user.id}`;
        db.addJackpot(g, bet * config.slots.jackpotShare);
        const result = spin();
        let payout = Math.floor(bet * result.multiplier);
        let jackpot = 0;
        if (result.kind === 'jackpot') jackpot = db.takeJackpot(g);
        payout += jackpot;
        if (payout) db.credit(g, i.user.id, payout);
        db.recordGame(g, i.user.id, bet, payout);
        const balance = db.getUser(g, i.user.id).balance;

        const prevStreak = streaks.get(key) ?? 0;
        const streak = payout > bet ? prevStreak + 1 : 0;
        streaks.set(key, streak);

        await i.deferReply();
        const { gif, png } = await renderSpinAsync(result.reels, result.highlight);

        const header = { name: `${i.user.displayName} spins the slots`, iconURL: i.user.displayAvatarURL() };
        await i.editReply({
          embeds: [
            embed(COLORS.neutral)
              .setAuthor(header)
              .setDescription(`Bet: ${fmt(bet)}\n⛏️ Spinning...`)
              .setImage('attachment://spin.gif'),
          ],
          files: [new AttachmentBuilder(gif, { name: 'spin.gif' })],
        });

        await sleep(SPIN_DURATION_MS + 800); // a little extra for the GIF to load in Discord

        const line = result.line.map((s) => e[s]).join(' ');
        const profit = payout - bet;
        let text;
        if (result.kind === 'jackpot') {
          text = `💥💥 **TNT JACKPOT!!!** 💥💥\n${line}\nYou won ${fmt(payout)} (incl. jackpot ${fmt(jackpot)})`;
        } else if (result.multiplier >= 10) {
          text = `${line}\n🤑 **BIG WIN!** ${fmt(payout)} (×${result.multiplier})`;
        } else if (payout > bet) {
          text = `${line}\n🎉 You won ${fmt(payout)} (×${result.multiplier}, +${num(profit)})`;
        } else if (payout > 0) {
          text = `${line}\n😅 Close one — got back ${fmt(payout)}`;
        } else {
          text = `${line}\nNo luck this time. You lost ${fmt(bet)}.`;
        }
        text += streakLine(streak, streak === 0 ? prevStreak : 0);

        await i.editReply({
          embeds: [
            embed(payout > bet ? COLORS.win : payout > 0 ? COLORS.neutral : COLORS.lose)
              .setAuthor(header)
              .setDescription(`Bet: ${fmt(bet)}\n${text}`)
              .setImage('attachment://result.png')
              .setFooter({ text: `Balance: ${num(balance)} · Jackpot: ${num(db.getJackpot(g))}` }),
          ],
          files: [new AttachmentBuilder(png, { name: 'result.png' })],
          attachments: [],
        });
      } finally {
        unlock(i);
      }
    },
  },
  {
    data: new SlashCommandBuilder().setName('paytable').setDescription('Slot machine payouts and current jackpot'),
    async execute(i) {
      await i.reply({
        embeds: [
          embed(COLORS.neutral)
            .setTitle('⛏️ Mine Slots — payouts')
            .setDescription(
              `Only the **middle line** pays. Multiplier × your bet.\n\n${paytable()}\n\n` +
              `💰 Current jackpot: ${fmt(db.getJackpot(i.guildId))}\n` +
              `${Math.round(config.slots.jackpotShare * 100)}% of every bet goes into the jackpot. Hit ${e.tnt}${e.tnt}${e.tnt} to blow it all up!`,
            ),
        ],
      });
    },
  },
];
