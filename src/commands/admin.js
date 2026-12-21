import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { config, fmt } from '../config.js';
import * as db from '../db.js';
import { COLORS, reply } from '../util.js';

const userOpt = (s) => s.addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true));
const amountOpt = (s) => s.addIntegerOption((o) => o.setName('amount').setDescription('Coins').setRequired(true).setMinValue(0));

export default [
  {
    data: new SlashCommandBuilder()
      .setName('admin')
      .setDescription('Casino admin tools')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addSubcommand((s) => amountOpt(userOpt(s.setName('give').setDescription('Give coins to a member'))))
      .addSubcommand((s) => amountOpt(userOpt(s.setName('take').setDescription('Take coins from a member'))))
      .addSubcommand((s) => amountOpt(userOpt(s.setName('set').setDescription('Set a member\'s balance'))))
      .addSubcommand((s) => userOpt(s.setName('reset').setDescription(`Reset a member to the starting ${config.startingBalance} coins and clear stats`)))
      .addSubcommand((s) => amountOpt(s.setName('jackpot').setDescription('Set the slots jackpot')))
      .addSubcommand((s) =>
        s.setName('wipe').setDescription('Reset EVERY balance on this server')
          .addStringOption((o) => o.setName('confirm').setDescription('Type WIPE to confirm').setRequired(true)),
      ),
    async execute(i) {
      const sub = i.options.getSubcommand();
      const g = i.guildId;
      const user = i.options.getUser('user');
      const amount = i.options.getInteger('amount');
      if (user?.bot) return reply(i, 'Bots don\'t have wallets.');

      switch (sub) {
        case 'give':
          db.credit(g, user.id, amount);
          break;
        case 'take': {
          const bal = db.getUser(g, user.id).balance;
          db.setBalance(g, user.id, Math.max(0, bal - amount));
          break;
        }
        case 'set':
          db.setBalance(g, user.id, amount);
          break;
        case 'reset':
          db.resetUser(g, user.id);
          break;
        case 'jackpot':
          db.getJackpot(g);
          db.addJackpot(g, amount - db.getJackpot(g));
          return reply(i, `🎰 Jackpot set to ${fmt(amount)}.`, COLORS.win);
        case 'wipe':
          if (i.options.getString('confirm') !== 'WIPE') return reply(i, 'Not confirmed. Type `WIPE` exactly.');
          db.resetGuild(g);
          return reply(i, '🧹 All balances on this server were reset.', COLORS.win);
      }
      const bal = db.getUser(g, user.id).balance;
      return reply(i, `✅ Done. ${user} now has ${fmt(bal)}.`, COLORS.win);
    },
  },
];
