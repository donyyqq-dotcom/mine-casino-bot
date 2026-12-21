// Quick games: coinflip, dice and roulette. Each settles the coins first, then animates.
import { SlashCommandBuilder } from 'discord.js';
import { randomInt } from 'node:crypto';
import { config, fmt } from '../config.js';
import * as db from '../db.js';
import { COLORS, embed, reply, takeBet, unlock, sleep, betOption } from '../util.js';

function settle(i, bet, payout) {
  if (payout) db.credit(i.guildId, i.user.id, payout);
  db.recordGame(i.guildId, i.user.id, bet, payout);
  return db.getUser(i.guildId, i.user.id).balance;
}

const footer = (balance) => ({ text: `Balance: ${balance.toLocaleString('en-US')} ${config.currency.name}` });
const author = (i, game) => ({ name: `${i.user.displayName} · ${game}`, iconURL: i.user.displayAvatarURL() });

// ---------- roulette helpers ----------
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const colorOf = (n) => (n === 0 ? 'green' : RED.has(n) ? 'red' : 'black');
const dot = (n) => ({ green: '🟢', red: '🔴', black: '⚫' })[colorOf(n)];

export function rouletteWins(choice, n) {
  switch (choice) {
    case 'red': case 'black': return colorOf(n) === choice;
    case 'green': return n === 0;
    case 'odd': return n !== 0 && n % 2 === 1;
    case 'even': return n !== 0 && n % 2 === 0;
    case 'low': return n >= 1 && n <= 18;
    case 'high': return n >= 19 && n <= 36;
    default: return Number(choice) === n;
  }
}

// Real order of numbers on a European wheel, for the spinning strip.
const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];

const DICE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

export default [
  {
    data: betOption(
      new SlashCommandBuilder()
        .setName('coinflip')
        .setDescription(`Heads or tails — win ×${config.coinflip.payout}`)
        .addStringOption((o) =>
          o.setName('side').setDescription('Your call').setRequired(true)
            .addChoices({ name: 'Heads', value: 'heads' }, { name: 'Tails', value: 'tails' }),
        ),
    ),
    async execute(i) {
      const side = i.options.getString('side');
      const bet = await takeBet(i);
      if (bet === null) return;
      try {
        const result = randomInt(2) ? 'heads' : 'tails';
        const won = result === side;
        const payout = won ? Math.floor(bet * config.coinflip.payout) : 0;
        const balance = settle(i, bet, payout);

        await i.reply({ embeds: [embed(COLORS.neutral).setAuthor(author(i, 'Coinflip')).setDescription(`You called **${side}** for ${fmt(bet)}\n🪙 Flipping...`)] });
        for (const face of ['heads', 'tails', 'heads', 'tails']) {
          await sleep(450);
          await i.editReply({ embeds: [embed(COLORS.neutral).setAuthor(author(i, 'Coinflip')).setDescription(`You called **${side}** for ${fmt(bet)}\n🪙 ${face === 'heads' ? '🙂' : '🦅'} ...`)] });
        }
        await sleep(450);
        await i.editReply({
          embeds: [
            embed(won ? COLORS.win : COLORS.lose)
              .setAuthor(author(i, 'Coinflip'))
              .setDescription(
                `It's **${result.toUpperCase()}** ${result === 'heads' ? '🙂' : '🦅'}\n` +
                (won ? `🎉 You won ${fmt(payout)}!` : `You lost ${fmt(bet)}.`),
              )
              .setFooter(footer(balance)),
          ],
        });
      } finally {
        unlock(i);
      }
    },
  },

  {
    data: betOption(new SlashCommandBuilder().setName('dice').setDescription('Roll 2 dice against the house — higher total wins')),
    async execute(i) {
      const bet = await takeBet(i);
      if (bet === null) return;
      try {
        const roll = () => [randomInt(1, 7), randomInt(1, 7)];
        const you = roll();
        const house = roll();
        const ys = you[0] + you[1];
        const hs = house[0] + house[1];
        const outcome = ys > hs ? 'win' : ys < hs ? 'lose' : 'tie';
        const payout = outcome === 'win' ? Math.floor(bet * config.dice.payout) : outcome === 'tie' ? bet : 0;
        const balance = settle(i, bet, payout);

        const show = (a, b) => `**You:** ${a}\n**House:** ${b}`;
        await i.reply({ embeds: [embed(COLORS.neutral).setAuthor(author(i, 'Dice')).setDescription(`Bet: ${fmt(bet)}\n🎲 Rolling...`)] });
        for (let k = 0; k < 3; k++) {
          await sleep(500);
          const r1 = roll(), r2 = roll();
          await i.editReply({ embeds: [embed(COLORS.neutral).setAuthor(author(i, 'Dice')).setDescription(`Bet: ${fmt(bet)}\n${show(`${DICE[r1[0]]} ${DICE[r1[1]]}`, `${DICE[r2[0]]} ${DICE[r2[1]]}`)}`)] });
        }
        await sleep(500);
        const msg = outcome === 'win' ? `🎉 You won ${fmt(payout)}!` : outcome === 'tie' ? `🤝 Tie — your ${fmt(bet)} is returned.` : `You lost ${fmt(bet)}.`;
        await i.editReply({
          embeds: [
            embed(outcome === 'win' ? COLORS.win : outcome === 'tie' ? COLORS.neutral : COLORS.lose)
              .setAuthor(author(i, 'Dice'))
              .setDescription(`Bet: ${fmt(bet)}\n${show(`${DICE[you[0]]} ${DICE[you[1]]} = **${ys}**`, `${DICE[house[0]]} ${DICE[house[1]]} = **${hs}**`)}\n\n${msg}`)
              .setFooter(footer(balance)),
          ],
        });
      } finally {
        unlock(i);
      }
    },
  },

  {
    data: betOption(
      new SlashCommandBuilder()
        .setName('roulette')
        .setDescription('European roulette (0–36)')
        .addStringOption((o) =>
          o.setName('on').setDescription('red, black, green, odd, even, low (1-18), high (19-36) or a number 0-36').setRequired(true),
        ),
    ),
    async execute(i) {
      const choice = i.options.getString('on').trim().toLowerCase();
      const valid = ['red', 'black', 'green', 'odd', 'even', 'low', 'high'];
      const isNumber = /^\d{1,2}$/.test(choice) && Number(choice) <= 36;
      if (!valid.includes(choice) && !isNumber) {
        return reply(i, 'Bet on `red`, `black`, `green`, `odd`, `even`, `low`, `high` or a number `0`–`36`.');
      }
      const bet = await takeBet(i);
      if (bet === null) return;
      try {
        const n = randomInt(37);
        const won = rouletteWins(choice, n);
        const mult = isNumber || choice === 'green' ? config.roulette.numberPayout : config.roulette.colorPayout;
        const payout = won ? Math.floor(bet * mult) : 0;
        const balance = settle(i, bet, payout);

        const strip = (center) => [-2, -1, 0, 1, 2].map((d) => {
          const k = WHEEL[(center + d + 37) % 37];
          return d === 0 ? `**[${dot(k)}${k}]**` : `${dot(k)}${k}`;
        }).join(' ');
        await i.reply({ embeds: [embed(COLORS.neutral).setAuthor(author(i, 'Roulette')).setDescription(`${fmt(bet)} on **${choice}**\n🎡 Spinning...`)] });
        let pos = randomInt(37);
        for (const step of [9, 7, 5, 3]) {
          await sleep(500);
          pos = (pos + step) % 37;
          await i.editReply({ embeds: [embed(COLORS.neutral).setAuthor(author(i, 'Roulette')).setDescription(`${fmt(bet)} on **${choice}**\n${strip(pos)}`)] });
        }
        await sleep(600);
        await i.editReply({
          embeds: [
            embed(won ? COLORS.win : COLORS.lose)
              .setAuthor(author(i, 'Roulette'))
              .setDescription(
                `${fmt(bet)} on **${choice}**\n${strip(WHEEL.indexOf(n))}\n\nThe ball lands on ${dot(n)} **${n}** (${colorOf(n)})\n` +
                (won ? `🎉 You won ${fmt(payout)} (×${mult})!` : `You lost ${fmt(bet)}.`),
              )
              .setFooter(footer(balance)),
          ],
        });
      } finally {
        unlock(i);
      }
    },
  },
];
