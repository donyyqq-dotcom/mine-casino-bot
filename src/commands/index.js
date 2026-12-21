import economy from './economy.js';
import slots from './slots.js';
import games from './games.js';
import blackjack from './blackjack.js';
import shop from './shop.js';
import admin from './admin.js';
import help from './help.js';

export const commands = [...help, ...economy, ...slots, ...games, ...blackjack, ...shop, ...admin];
