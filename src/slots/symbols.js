// Slot symbols and scene pictures, loaded once from assets/.
import { readFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { CELL } from './layout.js';

export const SYMBOL_IDS = ['coal', 'iron', 'gold', 'emerald', 'diamond', 'tnt'];

const load = (name) => loadImage(readFileSync(new URL(`../../assets/${name}.png`, import.meta.url)));

export const [scene, fox, azalea] = await Promise.all(['scene', 'fox', 'azalea'].map(load));

const bitmaps = new Map();
for (const id of SYMBOL_IDS) {
  const img = await load(id);
  const c = createCanvas(CELL, CELL);
  const ctx = c.getContext('2d');
  const x = Math.round((CELL - img.width) / 2);
  const y = Math.round((CELL - img.height) / 2);
  // hard drop shadow
  const sh = createCanvas(img.width, img.height);
  const sctx = sh.getContext('2d');
  sctx.drawImage(img, 0, 0);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = 'rgba(40,20,5,0.35)';
  sctx.fillRect(0, 0, img.width, img.height);
  ctx.drawImage(sh, x + 3, y + 4);
  ctx.drawImage(img, x, y);
  bitmaps.set(id, c);
}

/** Returns a CELL × CELL canvas with the symbol on a transparent background. */
export function symbolBitmap(id) {
  return bitmaps.get(id);
}
