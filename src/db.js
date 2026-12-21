// SQLite storage using Node's built-in node:sqlite (no extra install needed).
// Balances are kept per server: the same person has a separate wallet on each server.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { config } from './config.js';

const file = process.env.DB_PATH || 'data/casino.db';
if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
const db = new DatabaseSync(file);

db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    balance INTEGER NOT NULL,
    last_daily INTEGER NOT NULL DEFAULT 0,
    daily_streak INTEGER NOT NULL DEFAULT 0,
    last_work INTEGER NOT NULL DEFAULT 0,
    wagered INTEGER NOT NULL DEFAULT 0,
    won INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (guild_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS guilds (
    guild_id TEXT PRIMARY KEY,
    jackpot INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS shop (
    guild_id TEXT NOT NULL,
    role_id TEXT NOT NULL,
    price INTEGER NOT NULL,
    PRIMARY KEY (guild_id, role_id)
  );
`);

const q = {
  insertUser: db.prepare('INSERT OR IGNORE INTO users (guild_id, user_id, balance) VALUES (?, ?, ?)'),
  getUser: db.prepare('SELECT * FROM users WHERE guild_id = ? AND user_id = ?'),
  debit: db.prepare('UPDATE users SET balance = balance - ? WHERE guild_id = ? AND user_id = ? AND balance >= ?'),
  credit: db.prepare('UPDATE users SET balance = balance + ? WHERE guild_id = ? AND user_id = ?'),
  setBalance: db.prepare('UPDATE users SET balance = ? WHERE guild_id = ? AND user_id = ?'),
  stats: db.prepare('UPDATE users SET wagered = wagered + ?, won = won + ? WHERE guild_id = ? AND user_id = ?'),
  daily: db.prepare('UPDATE users SET balance = balance + ?, last_daily = ?, daily_streak = ? WHERE guild_id = ? AND user_id = ?'),
  work: db.prepare('UPDATE users SET balance = balance + ?, last_work = ? WHERE guild_id = ? AND user_id = ?'),
  top: db.prepare('SELECT user_id, balance FROM users WHERE guild_id = ? ORDER BY balance DESC LIMIT ?'),
  rank: db.prepare('SELECT COUNT(*) + 1 AS rank FROM users WHERE guild_id = ? AND balance > ?'),
  resetUser: db.prepare('DELETE FROM users WHERE guild_id = ? AND user_id = ?'),
  resetGuild: db.prepare('DELETE FROM users WHERE guild_id = ?'),
  insertGuild: db.prepare('INSERT OR IGNORE INTO guilds (guild_id, jackpot) VALUES (?, ?)'),
  getJackpot: db.prepare('SELECT jackpot FROM guilds WHERE guild_id = ?'),
  addJackpot: db.prepare('UPDATE guilds SET jackpot = jackpot + ? WHERE guild_id = ?'),
  setJackpot: db.prepare('UPDATE guilds SET jackpot = ? WHERE guild_id = ?'),
  shopList: db.prepare('SELECT role_id, price FROM shop WHERE guild_id = ? ORDER BY price'),
  shopGet: db.prepare('SELECT role_id, price FROM shop WHERE guild_id = ? AND role_id = ?'),
  shopAdd: db.prepare('INSERT INTO shop (guild_id, role_id, price) VALUES (?, ?, ?) ON CONFLICT(guild_id, role_id) DO UPDATE SET price = excluded.price'),
  shopRemove: db.prepare('DELETE FROM shop WHERE guild_id = ? AND role_id = ?'),
};

function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export function getUser(guildId, userId) {
  q.insertUser.run(guildId, userId, config.startingBalance);
  return q.getUser.get(guildId, userId);
}

/** Takes coins only if the user has enough. Returns true on success. */
export function tryDebit(guildId, userId, amount) {
  getUser(guildId, userId);
  return q.debit.run(amount, guildId, userId, amount).changes === 1;
}

export function credit(guildId, userId, amount) {
  getUser(guildId, userId);
  q.credit.run(Math.floor(amount), guildId, userId);
}

export function setBalance(guildId, userId, amount) {
  getUser(guildId, userId);
  q.setBalance.run(Math.floor(amount), guildId, userId);
}

export function recordGame(guildId, userId, bet, payout) {
  q.stats.run(bet, Math.floor(payout), guildId, userId);
}

export function transfer(guildId, fromId, toId, amount) {
  return tx(() => {
    if (!tryDebit(guildId, fromId, amount)) return false;
    credit(guildId, toId, amount);
    return true;
  });
}

export function claimDaily(guildId, userId, amount, now, streak) {
  q.daily.run(amount, now, streak, guildId, userId);
}

export function claimWork(guildId, userId, amount, now) {
  q.work.run(amount, now, guildId, userId);
}

export function leaderboard(guildId, limit) {
  return q.top.all(guildId, limit);
}

export function rankOf(guildId, balance) {
  return q.rank.get(guildId, balance).rank;
}

export function resetUser(guildId, userId) {
  q.resetUser.run(guildId, userId);
}

export function resetGuild(guildId) {
  q.resetGuild.run(guildId);
}

export function getJackpot(guildId) {
  q.insertGuild.run(guildId, config.slots.jackpotSeed);
  return q.getJackpot.get(guildId).jackpot;
}

export function addJackpot(guildId, amount) {
  getJackpot(guildId);
  q.addJackpot.run(Math.floor(amount), guildId);
}

/** Pays out the whole jackpot and restarts it from the seed. Returns the amount won. */
export function takeJackpot(guildId) {
  return tx(() => {
    const amount = getJackpot(guildId);
    q.setJackpot.run(config.slots.jackpotSeed, guildId);
    return amount;
  });
}

export const shop = {
  list: (guildId) => q.shopList.all(guildId),
  get: (guildId, roleId) => q.shopGet.get(guildId, roleId),
  add: (guildId, roleId, price) => q.shopAdd.run(guildId, roleId, price),
  remove: (guildId, roleId) => q.shopRemove.run(guildId, roleId).changes === 1,
};
