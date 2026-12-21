import { SlashCommandBuilder } from 'discord.js';
import { config } from '../config.js';
import { embed } from '../util.js';

export default [
  {
    data: new SlashCommandBuilder().setName('help').setDescription('How the casino works'),
    async execute(i) {
      const c = config;
      await i.reply({
        embeds: [
          embed()
            .setTitle('⛏️ Mine Casino')
            .setDescription(`Play for ${c.currency.emoji} ${c.currency.name} — a fun server currency with no real-money value. Everyone starts with **${c.startingBalance}**.`)
            .addFields(
              {
                name: '💰 Economy',
                value: [
                  '`/balance` — your coins and stats',
                  `\`/daily\` — ${c.daily.amount}+ coins every ${c.daily.cooldownHours}h (streak bonus)`,
                  `\`/work\` — ${c.work.min}–${c.work.max} coins every ${c.work.cooldownMinutes} min`,
                  '`/pay` — send coins to someone',
                  '`/leaderboard` — richest players',
                  '`/shop` · `/buy` — buy roles',
                ].join('\n'),
              },
              {
                name: '🎲 Games',
                value: [
                  '`/slots` — animated mine slots with a TNT jackpot (`/paytable`)',
                  `\`/coinflip\` — heads or tails, ×${c.coinflip.payout}`,
                  '`/dice` — 2 dice vs the house, ×2',
                  '`/roulette` — red/black/odd/even/low/high ×2, a number or green ×36',
                  '`/blackjack` — hit, stand or double, blackjack pays ×2.5',
                ].join('\n'),
              },
              { name: '💵 Bets', value: `${c.bets.min}–${c.bets.max.toLocaleString('en-US')}. You can type \`500\`, \`5k\`, \`half\` or \`all\`.` },
              { name: '🛠️ Admins', value: '`/admin give|take|set|reset|jackpot|wipe` · `/shopadmin add|remove`' },
            ),
        ],
      });
    },
  },
];
