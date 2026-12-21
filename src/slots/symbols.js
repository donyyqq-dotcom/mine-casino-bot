// Pixel-art item symbols, drawn on a 16×16 grid and scaled up with hard edges.
// Everything is generated in code (no image files or fonts needed).
import { createCanvas } from '@napi-rs/canvas';

export const CELL = 100; // symbol bitmap size in px
const N = 16; // pixel grid size
const PX = 6; // screen pixels per art pixel (16 × 6 = 96)
const OUTLINE = '#1a1110';
const OUTLINES = { coal: '#0b0b0d', iron: '#45454c', gold: '#6e4300', emerald: '#03452a', diamond: '#0a4f57', tnt: '#3a0a0a' };

// Each symbol is a function (x, y) -> color or null, evaluated per art pixel.

// Mined and smelted items: a lump of coal, iron and gold ingots, cut emerald and diamond.
// Soft, chunky item style: rounded shapes, 4–5 tones, light from the top-left,
// outline in a dark shade of the item's own colour (see OUTLINES).

// Chunky ingot seen from the front and a little from above:
// w = shine, l = top face, m = front face, d = shadow side.
const INGOT = [
  '................',
  '................',
  '................',
  '................',
  '................',
  '......wwwwwwwww.',
  '.....wllllllllld',
  '....wlllllllllld',
  '...lllllllllllld',
  '..mmmmmmmmmmmmdd',
  '..mwwmmmmmmmmmdd',
  '..mmmmmmmmmmmmd.',
  '..mmmmmmmmmmmmd.',
  '..dddddddddddd..',
  '................',
  '................',
];

const COAL = [
  '................',
  '................',
  '.....mmmmm......',
  '...mmllwlmmm....',
  '..mllwllmmmmm...',
  '..mlwlmmmmmmmd..',
  '.mmlmmmmmlmmmdd.',
  '.mmmmmmmllmmmdd.',
  '.mmmmmmmmmmmddd.',
  '.mmlmmmmmmmdddd.',
  '..mmmmmmmmdddd..',
  '..ddmmmmmddddd..',
  '...dddddddddd...',
  '.....dddddd.....',
  '................',
  '................',
];

function fromRows(rows, colors) {
  return (x, y) => colors[rows[y]?.[x]] ?? null;
}

const cx = 7.5;
const cy = 7.5;

const symbols = {
  coal: fromRows(COAL, { w: '#8a8a94', l: '#55555d', m: '#38383e', d: '#232327' }),

  iron: fromRows(INGOT, { w: '#ffffff', l: '#e8e8ec', m: '#c2c2c9', d: '#8f8f98' }),

  gold: fromRows(INGOT, { w: '#fffbd0', l: '#ffe55a', m: '#f2b815', d: '#c27c00' }),

  emerald(x, y) {
    const dx = x - cx, dy = y - cy;
    if ((dx / 4.9) ** 2 + (dy / 7.1) ** 2 > 1) return null;
    const adx = Math.abs(dx), ady = Math.abs(dy);
    if (adx <= 1.5 && ady <= 3.5) return dx < 0 && dy < 0 ? '#7ff0a8' : '#3fd277'; // inner face
    if ((adx <= 2.5 && ady <= 4.5)) return '#0e9a44'; // dark ring around the face
    if (dx + dy < -4) return x === 4 && y === 3 ? '#ffffff' : '#5ee08f';
    if (dx + dy > 4) return '#0a7a36';
    return '#1fb85a';
  },

  diamond(x, y) {
    const dx = x - cx, dy = y - cy;
    const r = Math.sqrt((dx / 1.0) ** 2 + (dy / 1.08) ** 2);
    if (r > 6.6) return null;
    if (r >= 2.3 && r < 3.5) return dx + dy < 1 ? '#e3feff' : '#a8f2f6'; // shiny inner ring
    if (r < 2.3) return '#3fcfd8';
    if (dx + dy < -5.5) return x === 4 && y === 3 ? '#ffffff' : '#9cf3f7';
    if (dx + dy > 4.5) return '#1d9aa6';
    return '#4fdbe3';
  },

  tnt(x, y) {
    // fuse and spark
    const spark = { '12,1': '#fff7ae', '13,0': '#ffd43b', '11,0': '#ff922b', '13,2': '#ff922b', '12,0': '#ffd43b', '14,1': '#ffd43b' };
    if (spark[`${x},${y}`]) return spark[`${x},${y}`];
    if ((x === 8 && y === 4) || (x === 9 && y === 3) || (x === 10 && y === 2) || (x === 11 && y === 2)) return '#d6c7a1';
    if (y < 5 || y > 14) return null;
    // three sticks
    const sticks = [[2, 5], [6, 9], [10, 13]];
    const s = sticks.find(([a, b]) => x >= a && x <= b);
    if (!s) return null;
    if (y === 9 || y === 10) return y === 9 ? '#3f3f46' : '#27272a'; // band
    if (y === 5) return '#fca5a5';
    if (x === s[0]) return '#f87171';
    if (x === s[1]) return '#991b1b';
    return '#dc2626';
  },
};

export const SYMBOL_IDS = Object.keys(symbols);

function draw(id) {
  const fn = symbols[id];
  const grid = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) grid[y * N + x] = fn(x, y);
  const filled = (x, y) => x >= 0 && y >= 0 && x < N && y < N && grid[y * N + x];

  const c = createCanvas(CELL, CELL);
  const ctx = c.getContext('2d');
  const off = (CELL - N * PX) / 2;
  // drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (filled(x, y)) ctx.fillRect(off + (x + 0.5) * PX, off + (y + 0.6) * PX, PX, PX);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let color = grid[y * N + x];
    if (!color && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) color = OUTLINES[id] ?? OUTLINE;
    if (!color) continue;
    ctx.fillStyle = color;
    ctx.fillRect(off + x * PX, off + y * PX, PX, PX);
  }
  return c;
}

const cache = new Map();
/** Returns a 100x100 canvas with the symbol drawn on a transparent background. */
export function symbolBitmap(id) {
  if (!cache.has(id)) cache.set(id, draw(id));
  return cache.get(id);
}
