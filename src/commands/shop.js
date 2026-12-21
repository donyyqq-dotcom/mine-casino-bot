import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { fmt } from '../config.js';
import * as db from '../db.js';
import { COLORS, embed, reply } from '../util.js';

export default [
  {
    data: new SlashCommandBuilder().setName('shop').setDescription('Roles you can buy with coins'),
    async execute(i) {
      const items = db.shop.list(i.guildId);
      const lines = items.map((it, n) => `**${n + 1}.** <@&${it.role_id}> — ${fmt(it.price)}`);
      await i.reply({
        embeds: [
          embed(COLORS.neutral)
            .setTitle('🛒 Shop')
            .setDescription(lines.length ? `${lines.join('\n')}\n\nBuy with \`/buy role:@Role\`` : 'The shop is empty. Admins can add roles with `/shopadmin add`.'),
        ],
        allowedMentions: { parse: [] },
      });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('buy')
      .setDescription('Buy a role from the shop')
      .addRoleOption((o) => o.setName('role').setDescription('Role to buy').setRequired(true)),
    async execute(i) {
      const role = i.options.getRole('role');
      const item = db.shop.get(i.guildId, role.id);
      if (!item) return reply(i, 'That role isn\'t for sale. See `/shop`.');
      const member = await i.guild.members.fetch(i.user.id);
      if (member.roles.cache.has(role.id)) return reply(i, 'You already have this role.');
      if (!db.tryDebit(i.guildId, i.user.id, item.price)) {
        return reply(i, `You need ${fmt(item.price)}. You have ${fmt(db.getUser(i.guildId, i.user.id).balance)}.`);
      }
      try {
        await member.roles.add(role.id, 'Bought in casino shop');
      } catch {
        db.credit(i.guildId, i.user.id, item.price); // refund
        return reply(i, 'I couldn\'t give that role (my role must be above it and I need **Manage Roles**). You were not charged.');
      }
      await i.reply({ embeds: [embed(COLORS.win).setDescription(`✅ You bought <@&${role.id}> for ${fmt(item.price)}!`)], allowedMentions: { parse: [] } });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('shopadmin')
      .setDescription('Manage the role shop (admins)')
      .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
      .addSubcommand((s) =>
        s.setName('add').setDescription('Add a role to the shop or change its price')
          .addRoleOption((o) => o.setName('role').setDescription('Role').setRequired(true))
          .addIntegerOption((o) => o.setName('price').setDescription('Price in coins').setRequired(true).setMinValue(1)),
      )
      .addSubcommand((s) =>
        s.setName('remove').setDescription('Remove a role from the shop')
          .addRoleOption((o) => o.setName('role').setDescription('Role').setRequired(true)),
      ),
    async execute(i) {
      const role = i.options.getRole('role');
      if (i.options.getSubcommand() === 'add') {
        if (role.managed || role.id === i.guildId) return reply(i, 'This role can\'t be sold.');
        const price = i.options.getInteger('price');
        db.shop.add(i.guildId, role.id, price);
        return reply(i, `✅ <@&${role.id}> is now in the shop for ${fmt(price)}.`, COLORS.win);
      }
      return db.shop.remove(i.guildId, role.id)
        ? reply(i, `🗑️ <@&${role.id}> removed from the shop.`, COLORS.win)
        : reply(i, 'That role isn\'t in the shop.');
    },
  },
];
