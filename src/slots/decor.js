// Little scene details: the sleeping fox, an azalea bush, glowing berries and fireflies.
import { BERRIES, CELL, REEL_W, REEL_X, ROWS, WIN_Y } from './layout.js';
import { azalea, fox } from './symbols.js';

const FOX = { x: 52, y: 462 };
const BUSH = { x: 2, y: 486 };
const Z = ['zzzzz', '...z.', '..z..', '.z...', 'zzzzz'];

function drawZ(ctx, x, y, scale, alpha) {
  ctx.fillStyle = `rgba(224,242,254,${alpha.toFixed(2)})`;
  Z.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch === 'z') ctx.fillRect(x + i * scale, y + j * scale, scale, scale);
  }));
}

export function drawStatic(ctx) {
  ctx.drawImage(azalea, BUSH.x, BUSH.y);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; // soft ground shadow
  ctx.fillRect(FOX.x + 8, FOX.y + fox.height - 5, fox.width - 10, 9);
  ctx.drawImage(fox, FOX.x, FOX.y);
}

// Fireflies drift in loose loops and blink. t is time in ms.
const flies = [
  [30, 230], [545, 215], [120, 40], [440, 45], [290, 25], [250, 530], [400, 515], [70, 440], [520, 430], [200, 60], [330, 480], [480, 545],
].map(([x, y], k) => ({ x, y, ax: 8 + (k % 4) * 4, ay: 6 + (k % 3) * 4, speed: 0.0016 + (k % 5) * 0.0005, phase: k * 1.7 }));

const insideReel = (x, y) => y > WIN_Y - 6 && y < WIN_Y + ROWS * CELL + 6 && REEL_X.some((r) => x > r - 6 && x < r + REEL_W + 6);

export function drawAnimated(ctx, t) {
  // berries pulse softly, in chunky squares
  for (const [k, b] of BERRIES.entries()) {
    const a = 0.16 + 0.14 * Math.sin(t * 0.004 + k * 1.9);
    ctx.fillStyle = `rgba(255,190,80,${a.toFixed(2)})`;
    ctx.fillRect(b.x - 15, b.y - 9, 30, 18);
    ctx.fillRect(b.x - 9, b.y - 15, 18, 30);
  }

  for (const f of flies) {
    const x = Math.round((f.x + Math.sin(t * f.speed + f.phase) * f.ax) / 2) * 2;
    const y = Math.round((f.y + Math.cos(t * f.speed * 0.7 + f.phase) * f.ay) / 2) * 2;
    if (insideReel(x, y)) continue;
    const glow = Math.sin(t * 0.004 + f.phase * 2);
    if (glow < -0.5) continue; // blinked off
    ctx.fillStyle = glow > 0.3 ? 'rgba(217,249,157,0.4)' : 'rgba(217,249,157,0.22)';
    ctx.fillRect(x - 4, y - 4, 12, 12);
    ctx.fillStyle = glow > 0.3 ? '#fef08a' : '#d9f99d';
    ctx.fillRect(x, y, 4, 4);
  }

  // sleepy "z z z" rising from the fox
  for (let k = 0; k < 3; k++) {
    const cycle = (t / 1800 + k / 3) % 1; // 0..1
    const alpha = cycle < 0.8 ? 0.95 : (1 - cycle) * 4.5;
    drawZ(ctx, Math.round(FOX.x + 66 + cycle * 34), Math.round(FOX.y + 2 - cycle * 30), cycle < 0.33 ? 2 : 3, alpha);
  }
}
