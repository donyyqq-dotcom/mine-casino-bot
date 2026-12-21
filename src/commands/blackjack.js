import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, SlashCommandBuilder } from 'discord.js';
import { randomInt } from 'node:crypto';
import { config, fmt } from '../config.js';
import * as db from '../db.js';
import { COLORS, embed, takeBet, unlock, betOption } from '../util.js';

const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function newDeck() {
  const deck = [];
  for (const s of SUITS) for (const r of RANKS) deck.push({ r, s });
  for (let k = deck.length - 1; k > 0; k--) {
    const j = randomInt(k + 1);
    [deck[k], deck[j]] = [deck[j], deck[k]];
  }
  return deck;
}

export function handValue(cards) {
  let total = 0;
  let aces = 0;
  for (const { r } of cards) {
    if (r === 'A') { total += 11; aces++; }
    else if (['J', 'Q', 'K'].includes(r)) total += 10;
    else total += Number(r);
  }
  while (total > 21 && aces > 0) { total -= 10; aces--; }
  return total;
}

const isBlackjack = (cards) => cards.length === 2 && handValue(cards) === 21;
const show = (cards) => cards.map((c) => `\`${c.r}${c.s}\``).join(' ');

// Active games by "guild:user". Lost if the bot restarts mid-hand.
const games = new Map();

function view(game, user, final) {
  const { player, dealer, bet } = game;
  const dealerText = final ? `${show(dealer)} = **${handValue(dealer)}**` : `${show([dealer[0]])} \`??\``;
  const e = embed(final ? final.color : COLORS.info)
    .setAuthor({ name: `${user.displayName} · Blackjack`, iconURL: user.displayAvatarURL() })
    .setDescription(
      `Bet: ${fmt(bet)}\n\n**Dealer:** ${dealerText}\n**You:** ${show(player)} = **${handValue(player)}**` +
      (final ? `\n\n${final.text}` : ''),
    );
  if (final) e.setFooter({ text: `Balance: ${final.balance.toLocaleString('en-US')} ${config.currency.name}` });
  return e;
}

function buttons(game, ownerId, disabled = false) {
  const canDouble = game.player.length === 2 && !disabled;
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`bj:hit:${ownerId}`).setLabel('Hit').setStyle(ButtonStyle.Primary).setDisabled(disabled),
      new ButtonBuilder().setCustomId(`bj:stand:${ownerId}`).setLabel('Stand').setStyle(ButtonStyle.Secondary).setDisabled(disabled),
      new ButtonBuilder().setCustomId(`bj:double:${ownerId}`).setLabel('Double').setStyle(ButtonStyle.Success).setDisabled(!canDouble),
    ),
  ];
}

/** Ends the hand: dealer plays, coins are paid, message is updated. */
async function finish(game, respond) {
  const key = game.key;
  if (!games.has(key)) return; // already finished (e.g. timeout and click at the same time)
  games.delete(key);
  clearTimeout(game.timer);
  const { player, dealer, deck, bet } = game;
  const p = handValue(player);
  let payout = 0;
  let text;
  let color;

  if (p > 21) {
    text = `💥 Bust! You lost ${fmt(bet)}.`;
    color = COLORS.lose;
  } else if (isBlackjack(player) && !isBlackjack(dealer)) {
    payout = Math.floor(bet * config.blackjack.blackjackPayout);
    text = `🃏 **Blackjack!** You won ${fmt(payout)}.`;
    color = COLORS.win;
  } else {
    while (handValue(dealer) < 17) dealer.push(deck.pop());
    const d = handValue(dealer);
    if (isBlackjack(dealer) && !isBlackjack(player)) {
      text = `Dealer has blackjack. You lost ${fmt(bet)}.`;
      color = COLORS.lose;
    } else if (d > 21 || p > d) {
      payout = Math.floor(bet * config.blackjack.payout);
      text = `${d > 21 ? 'Dealer busts! ' : ''}🎉 You won ${fmt(payout)}.`;
      color = COLORS.win;
    } else if (p === d) {
      payout = bet;
      text = `🤝 Push — your ${fmt(bet)} is returned.`;
      color = COLORS.neutral;
    } else {
      text = `Dealer wins. You lost ${fmt(bet)}.`;
      color = COLORS.lose;
    }
  }

  if (payout) db.credit(game.guildId, game.user.id, payout);
  db.recordGame(game.guildId, game.user.id, bet, payout);
  game.unlock();
  const balance = db.getUser(game.guildId, game.user.id).balance;
  await respond({ embeds: [view(game, game.user, { text, color, balance })], components: buttons(game, game.user.id, true) });
}

export default [
  {
    data: betOption(new SlashCommandBuilder().setName('blackjack').setDescription('Play blackjack against the dealer (get closer to 21)')),
    buttonPrefix: 'bj',

    async execute(i) {
      const bet = await takeBet(i);
      if (bet === null) return;
      const deck = newDeck();
      const game = {
        key: `${i.guildId}:${i.user.id}`,
        guildId: i.guildId,
        user: i.user,
        bet,
        deck,
        player: [deck.pop(), deck.pop()],
        dealer: [deck.pop(), deck.pop()],
        unlock: () => unlock(i),
      };
      games.set(game.key, game);

      if (isBlackjack(game.player) || isBlackjack(game.dealer)) {
        await i.deferReply();
        return finish(game, (p) => i.editReply(p));
      }

      try {
        await i.reply({ embeds: [view(game, i.user)], components: buttons(game, i.user.id) });
      } catch (err) {
        // Couldn't show the table: give the bet back.
        games.delete(game.key);
        db.credit(i.guildId, i.user.id, bet);
        unlock(i);
        throw err;
      }
      const armTimer = () => {
        clearTimeout(game.timer);
        game.timer = setTimeout(() => {
          finish(game, (p) => i.editReply(p)).catch(() => {});
        }, config.blackjack.timeoutSeconds * 1000);
      };
      game.armTimer = armTimer;
      armTimer();
    },

    async button(i) {
      const [, action, ownerId] = i.customId.split(':');
      if (i.user.id !== ownerId) {
        return i.reply({ content: 'This isn\'t your game. Start your own with `/blackjack`.', flags: MessageFlags.Ephemeral });
      }
      const game = games.get(`${i.guildId}:${ownerId}`);
      if (!game) {
        return i.update({ components: [] }).catch(() => {});
      }
      const respond = (p) => i.update(p);

      if (action === 'hit') {
        game.player.push(game.deck.pop());
        if (handValue(game.player) >= 21) return finish(game, respond);
        game.armTimer();
        return i.update({ embeds: [view(game, game.user)], components: buttons(game, ownerId) });
      }
      if (action === 'stand') return finish(game, respond);
      if (action === 'double') {
        if (game.player.length !== 2) return i.deferUpdate();
        if (!db.tryDebit(game.guildId, ownerId, game.bet)) {
          return i.reply({ content: 'Not enough coins to double.', flags: MessageFlags.Ephemeral });
        }
        game.bet *= 2;
        game.player.push(game.deck.pop());
        return finish(game, respond);
      }
    },
  },
];
