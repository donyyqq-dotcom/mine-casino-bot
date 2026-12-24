// Renders the slot machine in a pixel-art azalea cave:
// an animated GIF of the spin and a PNG of the final result.
import { createCanvas } from '@napi-rs/canvas';
import gifenc from 'gifenc';
import { CELL, REEL_W, REEL_X, ROWS, SCENE, WIN_Y } from './layout.js';
import { SYMBOL_IDS, scene, symbolBitmap } from './symbols.js';
import { randomSymbol } from './engine.js';
import { drawAnimated, drawStatic } from './decor.js';

const { GIFEncoder, quantize, applyPalette } = gifenc;

const W = SCENE.out;
const H = SCENE.out;
const FPS_DELAY = 50; // ms per frame (20 fps)
const P = 5; // size of one "pixel" in the reel texture

const STOP_MS = [1300, 1850, 2400]; // when each reel stops
const HOLD_MS = 1200; // final frame shown at the end of the GIF
export const SPIN_DURATION_MS = STOP_MS[2] + 400;

// Small deterministic random so textures look the same every spin.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function pixelNoise(ctx, x0, y0, w, h, colors, seed) {
  const r = rng(seed);
  for (let y = y0; y < y0 + h; y += P) {
    for (let x = x0; x < x0 + w; x += P) {
      ctx.fillStyle = colors[Math.floor(r() * colors.length)];
      ctx.fillRect(x, y, Math.min(P, x0 + w - x), Math.min(P, y0 + h - y));
    }
  }
}

// Background, slot machine and fox never change, so draw them once.
let staticLayer;
function background() {
  if (staticLayer) return staticLayer;
  staticLayer = createCanvas(W, H);
  const ctx = staticLayer.getContext('2d');
  ctx.drawImage(scene, 0, 0);
  drawStatic(ctx);
  return staticLayer;
}

// light "sandstone" reel face, drawn once per reel and reused
let faceLayer;
function reelFace(ctx, x) {
  if (!faceLayer) {
    faceLayer = createCanvas(REEL_W, ROWS * CELL);
    pixelNoise(faceLayer.getContext('2d'), 0, 0, REEL_W, ROWS * CELL, ['#e9e1cf', '#e2d9c4', '#efe8d8', '#ddd3bc'], 11);
  }
  ctx.drawImage(faceLayer, x, WIN_Y);
}

function reelShade(ctx, x) {
  // stepped dark bands at top and bottom, so the reel still looks round but pixelated
  const bands = [0.5, 0.36, 0.24, 0.14, 0.06];
  bands.forEach((a, k) => {
    ctx.fillStyle = `rgba(0,0,0,${a})`;
    ctx.fillRect(x, WIN_Y + k * 8, REEL_W, 8);
    ctx.fillRect(x, WIN_Y + ROWS * CELL - (k + 1) * 8, REEL_W, 8);
  });
}

function payline(ctx, win) {
  const y = WIN_Y + CELL * 1.5;
  ctx.fillStyle = win ? '#ffd60a' : '#e11d48';
  // pixel arrows: stacked rectangles
  for (let k = 0; k < 4; k++) {
    const h = 16 - k * 4;
    ctx.fillRect(REEL_X[0] - 20 + k * 4, y - h / 2, 4, h);
    ctx.fillRect(REEL_X[2] + REEL_W + 16 - k * 4, y - h / 2, 4, h);
  }
}

function easeOutBack(t) {
  const s = 0.9;
  t -= 1;
  return t * t * ((s + 1) * t + s) + 1;
}

/**
 * Draws one frame.
 * strips[i]: array of symbol ids; strips[i][0..2] is the final [above, middle, below].
 * offsets[i]: how many cells reel i is still away from its final position.
 * highlight: [bool, bool, bool] — which middle cells to frame as winners.
 */
function drawFrame(ctx, strips, offsets, velocities, highlight, t = 0) {
  ctx.drawImage(background(), 0, 0);
  for (let i = 0; i < 3; i++) {
    const x = REEL_X[i];
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, WIN_Y, REEL_W, ROWS * CELL);
    ctx.clip();
    reelFace(ctx, x);
    const off = offsets[i];
    const v = velocities[i];
    const first = Math.floor(off) - 1;
    for (let j = first; j <= first + ROWS + 1; j++) {
      const strip = strips[i];
      const id = strip[((j % strip.length) + strip.length) % strip.length];
      const y = Math.round(WIN_Y + (j - off) * CELL);
      const img = symbolBitmap(id);
      const sx = x + (REEL_W - CELL) / 2;
      if (v > 0.25) {
        // motion blur: faint copies trailing behind the symbol
        ctx.globalAlpha = 0.3;
        ctx.drawImage(img, sx, y - Math.round(v * 28));
        ctx.drawImage(img, sx, y + Math.round(v * 28));
        ctx.globalAlpha = 0.55;
      }
      ctx.drawImage(img, sx, y);
      ctx.globalAlpha = 1;
    }
    reelShade(ctx, x);
    ctx.restore();
  }

  const win = highlight && highlight.some(Boolean);
  if (win) {
    const y = WIN_Y + CELL;
    for (let i = 0; i < 3; i++) {
      if (!highlight[i]) continue;
      const x = REEL_X[i];
      // chunky pixel frame
      ctx.fillStyle = '#ffd60a';
      ctx.fillRect(x + 2, y + 2, REEL_W - 4, 6);
      ctx.fillRect(x + 2, y + CELL - 8, REEL_W - 4, 6);
      ctx.fillRect(x + 2, y + 2, 6, CELL - 4);
      ctx.fillRect(x + REEL_W - 8, y + 2, 6, CELL - 4);
      ctx.fillStyle = '#fff3b0';
      for (const [px, py] of [[x + 2, y + 2], [x + REEL_W - 8, y + 2], [x + 2, y + CELL - 8], [x + REEL_W - 8, y + CELL - 8]]) {
        ctx.fillRect(px, py, 6, 6);
      }
    }
  }
  payline(ctx, win);
  drawAnimated(ctx, t);
}

let palette;
function getPalette() {
  if (palette) return palette;
  // Build one shared palette from frames containing every symbol, motion blur and the win frame.
  const c = createCanvas(W, H * 3);
  const ctx = c.getContext('2d');
  for (let k = 0; k < 3; k++) {
    ctx.save();
    ctx.translate(0, k * H);
    const strips = [0, 1, 2].map((i) => SYMBOL_IDS.slice((i + k * 3) % SYMBOL_IDS.length).concat(SYMBOL_IDS));
    drawFrame(ctx, strips, [0.5 * k, 0, 0.3], [k === 1 ? 0.6 : 0, 0, 0], k === 2 ? [true, true, true] : null, k * 900);
    ctx.restore();
  }
  const data = ctx.getImageData(0, 0, W, H * 3).data;
  palette = quantize(data, 255); // index 255 is kept free for "unchanged pixel"
  return palette;
}

function buildStrips(reels) {
  // Each reel travels a different distance so they stop one after another.
  return reels.map((final, i) => {
    const len = 14 + i * 7;
    const filler = Array.from({ length: len }, () => randomSymbol());
    return [...final, ...filler];
  });
}

/**
 * Renders the spin. reels: [[above, middle, below] x3]; highlight: [bool, bool, bool]
 * marking the winning middle cells (or null).
 * Returns { gif: Buffer, png: Buffer }.
 */
export function renderSpin(reels, highlight = null) {
  const strips = buildStrips(reels);
  const dist = strips.map((s) => s.length - 3);
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const pal = getPalette();
  const gifPalette = [...pal];
  while (gifPalette.length < 256) gifPalette.push([0, 0, 0]);
  const gif = GIFEncoder();
  let shown = null; // palette indexes currently on screen

  const totalFrames = Math.ceil(STOP_MS[2] / FPS_DELAY) + 1;
  let prev = dist.slice();
  for (let f = 0; f <= totalFrames; f++) {
    const t = f * FPS_DELAY;
    const offsets = dist.map((d, i) => {
      const p = Math.min(1, t / STOP_MS[i]);
      return d * (1 - easeOutBack(p));
    });
    const vel = offsets.map((o, i) => Math.abs(prev[i] - o));
    prev = offsets;
    const last = f === totalFrames;
    drawFrame(ctx, strips, last ? [0, 0, 0] : offsets, last ? [0, 0, 0] : vel, last ? highlight : null, t);
    const { data } = ctx.getImageData(0, 0, W, H);
    const index = applyPalette(data, pal);
    // Pixels that did not change are written as transparent, which keeps the file small.
    const out = shown ? index.map((v, k) => (v === shown[k] ? 255 : v)) : index;
    shown = index;
    gif.writeFrame(out, W, H, {
      palette: f === 0 ? gifPalette : undefined,
      transparent: f > 0,
      transparentIndex: 255,
      dispose: 1, // keep the previous frame
      delay: last ? HOLD_MS : FPS_DELAY,
      repeat: -1, // play once
    });
  }
  gif.finish();
  const png = canvas.encodeSync('png');
  return { gif: Buffer.from(gif.bytes()), png };
}
