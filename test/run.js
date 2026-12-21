// Offline tests: runs every command against fake Discord interactions and an in-memory database.
// Usage: npm test
process.env.DB_PATH = ':memory:';
process.env.NO_DELAY = '1';

import assert from 'node:assert/strict';
const { commands } = await import('../src/commands/index.js');
const db = await import('../src/db.js');
const { config } = await import('../src/config.js');
const { odds, score } = await import('../src/slots/engine.js');
const { handValue } = await import('../src/commands/blackjack.js');
const { rouletteWins } = await import('../src/commands/games.js');

const G = 'guild1';
const cmd = (name) => commands.find((c) => c.data.name === name);
const userObj = (id) => ({ id, bot: false, username: id, displayName: id, displayAvatarURL: () => 'https://x/y.png', toString: () => `<@${id}>` });

function fakeInteraction(name, opts = {}, userId = 'alice') {
  const log = [];
  const i = {
    commandName: name, guildId: G, user: userObj(userId), deferred: false, replied: false, log,
    inGuild: () => true,
    options: {
      getString: (k) => opts[k] ?? null,
      getInteger: (k) => opts[k] ?? null,
      getUser: (k) => (opts[k] ? userObj(opts[k]) : null),
      getRole: (k) => opts[k] ?? null,
      getSubcommand: () => opts.sub,
    },
    reply: async (p) => { i.replied = true; log.push(['reply', p]); },
    deferReply: async () => { i.deferred = true; log.push(['defer']); },
    editReply: async (p) => { log.push(['edit', p]); },
    followUp: async (p) => { log.push(['followUp', p]); },
    update: async (p) => { log.push(['update', p]); },
    deferUpdate: async () => { log.push(['deferUpdate']); },
    guild: { members: { fetch: async () => ({ roles: { cache: new Map(), add: async () => {} } }) } },
  };
  return i;
}
const text = (p) => JSON.stringify(p?.embeds?.map((e) => e.toJSON?.() ?? e) ?? p?.content ?? p);
const lastText = (i) => text(i.log.at(-1)[1]);
const bal = (u = 'alice') => db.getUser(G, u).balance;

let passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('✔', name); }
  catch (e) { console.error('✘', name, '\n  ', e.message); process.exitCode = 1; }
}

await test('all commands build valid JSON', () => {
  for (const c of commands) c.data.toJSON();
  assert.ok(commands.length >= 15);
});

await test('slots odds: wins often, return 85–97%', () => {
  const o = odds();
  console.log(`   win chance ${(o.winChance * 100).toFixed(1)}%, return ${(o.rtp * 100).toFixed(1)}% (+${config.slots.jackpotShare * 100}% jackpot), jackpot 1/${Math.round(1 / o.jackpotChance)}`);
  assert.ok(o.rtp > 0.85 && o.rtp < 0.97);
  assert.ok(o.winChance > 0.33);
});

await test('slots scoring: pairs in any position and highlight', () => {
  assert.deepEqual(score(['coal', 'coal', 'gold']).highlight, [true, true, false]);
  assert.deepEqual(score(['gold', 'coal', 'coal']).highlight, [false, true, true]);
  assert.deepEqual(score(['gold', 'coal', 'gold']).highlight, [true, false, true]);
  assert.equal(score(['tnt', 'tnt', 'tnt']).kind, 'jackpot');
  assert.equal(score(['coal', 'iron', 'gold']).multiplier, 0);
});

await test('new user starts with starting balance', () => {
  assert.equal(bal('bob'), config.startingBalance);
});

await test('daily gives coins and blocks second claim', async () => {
  const before = bal();
  await cmd('daily').execute(fakeInteraction('daily'));
  assert.equal(bal(), before + config.daily.amount);
  const i = fakeInteraction('daily');
  await cmd('daily').execute(i);
  assert.equal(bal(), before + config.daily.amount);
  assert.match(lastText(i), /already claimed/);
});

await test('work pays within range', async () => {
  const before = bal();
  await cmd('work').execute(fakeInteraction('work'));
  const got = bal() - before;
  assert.ok(got >= config.work.min && got <= config.work.max);
});

await test('pay moves coins and rejects overspending', async () => {
  const a = bal(), b = bal('bob');
  await cmd('pay').execute(fakeInteraction('pay', { user: 'bob', amount: '100' }));
  assert.equal(bal(), a - 100);
  assert.equal(bal('bob'), b + 100);
  await cmd('pay').execute(fakeInteraction('pay', { user: 'bob', amount: '999999999' }));
  assert.equal(bal(), a - 100);
  const self = fakeInteraction('pay', { user: 'alice', amount: '5' });
  await cmd('pay').execute(self);
  assert.match(lastText(self), /yourself/);
});

await test('slots: 60 spins keep the balance consistent and render a GIF then PNG', async () => {
  db.setBalance(G, 'carol', 1_000_000);
  let start = bal('carol');
  for (let k = 0; k < 60; k++) {
    const i = fakeInteraction('slots', { bet: '100' }, 'carol');
    const jpBefore = db.getJackpot(G);
    await cmd('slots').execute(i);
    const edits = i.log.filter((l) => l[0] === 'edit');
    assert.equal(edits.length, 2);
    assert.equal(edits[0][1].files[0].name, 'spin.gif');
    assert.equal(edits[1][1].files[0].name, 'result.png');
    const t = text(edits[1][1]);
    const now = bal('carol');
    if (/JACKPOT/.test(t)) console.log(`   jackpot hit on spin ${k}! (${jpBefore})`);
    const won = t.match(/(?:You won|BIG WIN!\*\*|got back)[^🪙]*🪙 \*\*([\d,]+)\*\*/u);
    const expected = start - 100 + (won ? Number(won[1].replace(/,/g, '')) : 0);
    assert.equal(now, expected, `spin ${k}: ${t}`);
    start = now;
  }
});

await test('bets: min, max, all, half, k-suffix, insufficient', async () => {
  db.setBalance(G, 'dave', 1000);
  let i = fakeInteraction('coinflip', { bet: '5', side: 'heads' }, 'dave');
  await cmd('coinflip').execute(i);
  assert.match(lastText(i), /Minimum/);
  i = fakeInteraction('coinflip', { bet: '2k', side: 'heads' }, 'dave');
  await cmd('coinflip').execute(i);
  assert.match(lastText(i), /only have/);
  i = fakeInteraction('coinflip', { bet: 'abc', side: 'heads' }, 'dave');
  await cmd('coinflip').execute(i);
  assert.match(lastText(i), /Enter a bet/);
  i = fakeInteraction('coinflip', { bet: 'half', side: 'heads' }, 'dave');
  await cmd('coinflip').execute(i);
  assert.ok([500, 500 + Math.floor(500 * config.coinflip.payout)].includes(bal('dave')));
  db.setBalance(G, 'dave', 10_000_000);
  i = fakeInteraction('coinflip', { bet: 'all', side: 'tails' }, 'dave');
  await cmd('coinflip').execute(i); // "all" is capped at max bet
  const b = bal('dave');
  assert.ok(b === 10_000_000 - config.bets.max || b === 10_000_000 - config.bets.max + Math.floor(config.bets.max * config.coinflip.payout));
});

await test('dice and roulette settle correctly', async () => {
  db.setBalance(G, 'erin', 100_000);
  for (let k = 0; k < 50; k++) {
    const before = bal('erin');
    const i = fakeInteraction('dice', { bet: '100' }, 'erin');
    await cmd('dice').execute(i);
    const t = lastText(i);
    const diff = bal('erin') - before;
    if (/You won/.test(t)) assert.equal(diff, 100);
    else if (/Tie/.test(t)) assert.equal(diff, 0);
    else assert.equal(diff, -100);
  }
  for (const on of ['red', 'black', 'green', 'odd', 'even', 'low', 'high', '17', '0']) {
    const before = bal('erin');
    const i = fakeInteraction('roulette', { bet: '100', on }, 'erin');
    await cmd('roulette').execute(i);
    const t = lastText(i);
    const n = Number(t.match(/lands on .*? \*\*(\d+)\*\*/)[1]);
    const mult = on === 'green' || /^\d+$/.test(on) ? 36 : 2;
    assert.equal(bal('erin') - before, rouletteWins(on, n) ? 100 * mult - 100 : -100, `${on} -> ${n}`);
  }
  const bad = fakeInteraction('roulette', { bet: '100', on: '40' }, 'erin');
  await cmd('roulette').execute(bad);
  assert.match(lastText(bad), /Bet on/);
});

await test('roulette rules', () => {
  assert.ok(rouletteWins('red', 1) && !rouletteWins('red', 2) && !rouletteWins('even', 0) && rouletteWins('green', 0));
  assert.ok(rouletteWins('low', 18) && rouletteWins('high', 19) && rouletteWins('5', 5));
});

await test('blackjack hand values', () => {
  const h = (...r) => r.map((x) => ({ r: x, s: '♠' }));
  assert.equal(handValue(h('A', 'K')), 21);
  assert.equal(handValue(h('A', 'A', '9')), 21);
  assert.equal(handValue(h('K', 'Q', '5')), 25);
  assert.equal(handValue(h('A', '5', 'A')), 17);
});

await test('blackjack: play 200 hands via buttons, balance always matches result', async () => {
  db.setBalance(G, 'fred', 1_000_000);
  const bj = cmd('blackjack');
  for (let k = 0; k < 200; k++) {
    const before = bal('fred');
    const i = fakeInteraction('blackjack', { bet: '100' }, 'fred');
    await bj.execute(i);
    let last = i.log.at(-1);
    let steps = 0;
    while (last[0] !== 'edit' && !/won|lost|Push|returned/.test(text(last[1])) && steps < 10) {
      const action = k % 3 === 0 ? 'double' : k % 3 === 1 ? 'stand' : 'hit';
      const b = fakeInteraction('blackjack', {}, 'fred');
      b.customId = `bj:${action}:fred`;
      await bj.button(b);
      last = b.log.at(-1);
      steps++;
    }
    const t = text(last[1]);
    const diff = bal('fred') - before;
    const won = t.match(/You won .*?\*\*([\d,]+)\*\*/);
    const lost = t.match(/lost .*?\*\*([\d,]+)\*\*/);
    if (won) {
      const bet = /Blackjack!/.test(t) ? 100 : diff > 150 && k % 3 === 0 ? 200 : 100;
      assert.equal(diff, Number(won[1].replace(/,/g, '')) - bet, t);
    } else if (lost) assert.equal(diff, -Number(lost[1].replace(/,/g, '')), t);
    else assert.equal(diff, 0, t);
  }
});

await test('other player cannot press your blackjack buttons', async () => {
  db.setBalance(G, 'gina', 1000);
  const i = fakeInteraction('blackjack', { bet: '100' }, 'gina');
  await cmd('blackjack').execute(i);
  const b = fakeInteraction('blackjack', {}, 'hank');
  b.customId = 'bj:hit:gina';
  await cmd('blackjack').button(b);
  assert.match(text(b.log.at(-1)[1]), /isn't your game/);
  const s = fakeInteraction('blackjack', {}, 'gina');
  s.customId = 'bj:stand:gina';
  await cmd('blackjack').button(s);
});

await test('cannot start a second game while one is running', async () => {
  db.setBalance(G, 'ivy', 1000);
  const i = fakeInteraction('blackjack', { bet: '100' }, 'ivy');
  await cmd('blackjack').execute(i);
  if (i.log.at(-1)[0] === 'reply') { // game still open
    const s = fakeInteraction('slots', { bet: '100' }, 'ivy');
    await cmd('slots').execute(s);
    assert.match(lastText(s), /Finish your current game/);
  }
});

await test('shop: buy role charges price, cannot buy twice-priced item without coins', async () => {
  const shopadmin = cmd('shopadmin');
  await shopadmin.execute(fakeInteraction('shopadmin', { sub: 'add', role: { id: 'r1', managed: false }, price: 500 }));
  db.setBalance(G, 'jill', 600);
  await cmd('buy').execute(fakeInteraction('buy', { role: { id: 'r1' } }, 'jill'));
  assert.equal(bal('jill'), 100);
  const i = fakeInteraction('buy', { role: { id: 'r1' } }, 'jill');
  await cmd('buy').execute(i);
  assert.match(lastText(i), /need/);
  const s = fakeInteraction('shop');
  await cmd('shop').execute(s);
  assert.match(lastText(s), /r1/);
});

await test('admin give/take/set/reset/jackpot/wipe', async () => {
  const a = cmd('admin');
  db.setBalance(G, 'kim', 100);
  await a.execute(fakeInteraction('admin', { sub: 'give', user: 'kim', amount: 50 }));
  assert.equal(bal('kim'), 150);
  await a.execute(fakeInteraction('admin', { sub: 'take', user: 'kim', amount: 1000 }));
  assert.equal(bal('kim'), 0);
  await a.execute(fakeInteraction('admin', { sub: 'set', user: 'kim', amount: 777 }));
  assert.equal(bal('kim'), 777);
  await a.execute(fakeInteraction('admin', { sub: 'reset', user: 'kim' }));
  assert.equal(bal('kim'), config.startingBalance);
  await a.execute(fakeInteraction('admin', { sub: 'jackpot', amount: 12345 }));
  assert.equal(db.getJackpot(G), 12345);
  await a.execute(fakeInteraction('admin', { sub: 'wipe', confirm: 'nope' }));
  assert.equal(bal('kim'), config.startingBalance);
  db.setBalance(G, 'kim', 5);
  await a.execute(fakeInteraction('admin', { sub: 'wipe', confirm: 'WIPE' }));
  assert.equal(bal('kim'), config.startingBalance);
});

await test('balance, leaderboard, paytable, help reply', async () => {
  for (const name of ['balance', 'leaderboard', 'paytable', 'help']) {
    const i = fakeInteraction(name);
    await cmd(name).execute(i);
    assert.equal(i.log[0][0], 'reply');
  }
});

console.log(`\n${passed} passed${process.exitCode ? ', some FAILED' : ''}`);
process.exit(process.exitCode ?? 0);
