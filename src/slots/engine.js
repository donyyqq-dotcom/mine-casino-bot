import { randomInt } from 'node:crypto';
import { config } from '../config.js';

const { weights, three, pair } = config.slots;
const ids = Object.keys(weights);
const total = ids.reduce((s, id) => s + weights[id], 0);

export function randomSymbol() {
  let r = randomInt(total);
  for (const id of ids) {
    r -= weights[id];
    if (r < 0) return id;
  }
  return ids[ids.length - 1];
}

/** Scores a middle line of three symbols. */
export function score([a, b, c]) {
  if (a === b && b === c) {
    return { multiplier: three[a], kind: a === 'tnt' ? 'jackpot' : 'three', symbol: a, highlight: [true, true, true] };
  }
  if (a === b) return { multiplier: pair[a], kind: 'pair', symbol: a, highlight: [true, true, false] };
  if (b === c) return { multiplier: pair[b], kind: 'pair', symbol: b, highlight: [false, true, true] };
  if (a === c) return { multiplier: pair[a], kind: 'pair', symbol: a, highlight: [true, false, true] };
  return { multiplier: 0, kind: 'lose', symbol: null, highlight: null };
}

/**
 * Spins three reels. Each reel gets [above, middle, below]; only the middle row pays.
 * Returns { reels, line, multiplier, kind, symbol, highlight }.
 */
export function spin() {
  const reels = [0, 1, 2].map(() => [randomSymbol(), randomSymbol(), randomSymbol()]);
  const line = reels.map((r) => r[1]);
  return { reels, line, ...score(line) };
}

/** Exact odds for the current settings: { rtp, winChance, jackpotChance }. Used by tests. */
export function odds() {
  let rtp = 0, win = 0, jackpot = 0;
  for (const a of ids) for (const b of ids) for (const c of ids) {
    const p = (weights[a] * weights[b] * weights[c]) / total ** 3;
    const s = score([a, b, c]);
    rtp += p * s.multiplier;
    if (s.multiplier > 0) win += p;
    if (s.kind === 'jackpot') jackpot += p;
  }
  return { rtp, winChance: win, jackpotChance: jackpot };
}

export const SYMBOL_EMOJI = {
  coal: '🪨', iron: '🔩', gold: '🟨', emerald: '🟢', diamond: '💎', tnt: '🧨',
};
export const SYMBOL_NAME = {
  coal: 'Coal', iron: 'Iron', gold: 'Gold', emerald: 'Emerald', diamond: 'Diamond', tnt: 'TNT',
};
