// All economy and game settings in one place. Change numbers here and restart the bot.
export const config = {
  currency: { name: 'coins', emoji: '🪙' },

  startingBalance: 1000,

  bets: { min: 10, max: 50_000 },

  daily: {
    amount: 500,
    streakBonus: 100, // extra coins per day of streak
    maxStreakBonus: 1000, // cap on the extra
    cooldownHours: 24,
    streakResetHours: 48, // miss this window and the streak starts over
  },

  work: {
    min: 80,
    max: 250,
    cooldownMinutes: 60,
  },

  pay: { min: 1 },

  slots: {
    // Chance weight of each symbol on every reel (higher = more common).
    weights: { coal: 12, iron: 10, gold: 8, emerald: 6, diamond: 4, tnt: 2 },
    // Payout multipliers (of the bet) for three of a kind on the middle line.
    three: { coal: 3, iron: 5, gold: 8, emerald: 15, diamond: 40, tnt: 150 },
    // Payout when any two of the three middle symbols match.
    pair: { coal: 1.2, iron: 1.25, gold: 1.35, emerald: 1.5, diamond: 2, tnt: 3 },
    // Share of every bet that goes into the progressive jackpot (won with 🧨🧨🧨).
    jackpotShare: 0.01,
    jackpotSeed: 10_000, // jackpot starts again from this after it is won
    // With these numbers players win on ~52% of spins and get back about 92% of what they bet
    // over time (+1% through the jackpot).
  },

  coinflip: { payout: 1.95 },
  dice: { payout: 2 }, // win = bet × payout, tie = bet back
  roulette: { colorPayout: 2, numberPayout: 36 }, // European wheel 0–36
  blackjack: { payout: 2, blackjackPayout: 2.5, timeoutSeconds: 120 },

  leaderboardSize: 10,
};

export const fmt = (n) => `${config.currency.emoji} **${Math.floor(n).toLocaleString('en-US')}**`;
