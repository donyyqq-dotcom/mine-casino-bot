// Little scene details around the slot machine: grass, mushrooms, flowers,
// a sleeping fox and fireflies. Static parts are drawn once; animated parts every frame.

const OUTLINE = '#1a1110';

/** Draws a pixel grid (array of strings) with an automatic dark outline. */
export function pixelGrid(ctx, rows, colors, x0, y0, scale, { outline = true, alpha = 1 } = {}) {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const at = (x, y) => (y >= 0 && y < h && x >= 0 && x < w ? colors[rows[y][x]] : undefined);
  ctx.save();
  ctx.globalAlpha = alpha;
  for (let y = -1; y <= h; y++) {
    for (let x = -1; x <= w; x++) {
      let c = at(x, y);
      if (!c && outline && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) c = OUTLINE;
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x0 + x * scale, y0 + y * scale, scale, scale);
    }
  }
  ctx.restore();
}

// Sitting, sleepy fox facing the viewer: big square head, small white ears,
// cream belly with paws, tail curled to the side. Built from filled rectangles.
const FOX_COLORS = {
  o: '#e8792b', L: '#f6a052', O: '#b4521a', // orange, light top, shadow side
  w: '#fbf6ef', e: '#e8b9a0', g: '#cfc6bd', // white, ear inside, muzzle shade
  b: '#f0d3b2', B: '#d6ad86', // belly
  c: '#f3e1cc', C: '#d9bd9e', // tail tip
  k: '#1c1210', p: '#2a2630', // eyes/nose, paws
};
function buildFox() {
  const W = 23, H = 21;
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  const fill = (x, y, w, h, ch) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j][i] = ch;
  };
  // tail
  fill(0, 16, 9, 5, 'o'); fill(4, 16, 5, 1, 'L'); fill(4, 20, 5, 1, 'O');
  fill(0, 16, 4, 5, 'c'); fill(0, 16, 4, 1, 'w'); fill(0, 20, 4, 1, 'C'); fill(1, 18, 2, 1, 'C');
  // body
  fill(8, 11, 12, 10, 'o'); fill(8, 11, 2, 10, 'O'); fill(19, 11, 1, 10, 'O');
  fill(11, 11, 7, 10, 'b'); fill(11, 11, 1, 10, 'B'); fill(11, 19, 7, 1, 'B');
  // front paws resting on the belly, feet below
  fill(11, 14, 3, 2, 'o'); fill(15, 14, 3, 2, 'o');
  fill(11, 16, 3, 2, 'p'); fill(15, 16, 3, 2, 'p');
  fill(9, 20, 4, 1, 'p'); fill(15, 20, 4, 1, 'p');
  // head
  fill(5, 2, 18, 9, 'o'); fill(5, 2, 18, 1, 'L');
  fill(5, 3, 2, 7, 'O'); fill(22, 3, 1, 7, 'O');
  // ears
  fill(6, 0, 4, 2, 'w'); fill(7, 1, 2, 1, 'e');
  fill(18, 0, 4, 2, 'w'); fill(19, 1, 2, 1, 'e');
  // sleepy half-closed eyes
  fill(8, 6, 3, 1, 'O'); fill(17, 6, 3, 1, 'O');
  fill(8, 7, 1, 1, 'w'); fill(9, 7, 2, 1, 'k');
  fill(17, 7, 2, 1, 'k'); fill(19, 7, 1, 1, 'w');
  // muzzle and nose
  fill(5, 8, 18, 2, 'w'); fill(5, 8, 2, 2, 'g'); fill(5, 10, 18, 1, 'g');
  fill(12, 8, 4, 1, 'k'); fill(13, 9, 2, 1, 'k');
  return { rows: g.map((r) => r.join('')), colors: FOX_COLORS };
}
const FOX = buildFox();

// Flowering azalea bush: leaves with pink blossoms.
const AZALEA = [
  '....LLLLLL....',
  '..LLlLLpLLLL..',
  '.LLpPLLLlLLLL.',
  'LLLLLLLLLLpPLL',
  'LlLLLpPLLLLLLD',
  'LLLLLLLLLLlLDD',
  '.DLLLlLLpPLDD.',
  '..DDLLLLLLDD..',
  '....DDDDDD....',
];
const AZALEA_COLORS = { l: '#86c23f', L: '#5f9a2b', D: '#3f6b1a', p: '#e27fd0', P: '#ffc6f1' };
const MOSS = ['#5f9a2b', '#6fae34', '#4f7d22', '#7fbf3c'];

const FLOWER = ['.y.', 'yoy', '.y.', '.g.', 'gg.', '.g.'];
const FLOWER_A = { y: '#f29ae0', o: '#fff1fb', g: '#3f6b1a' };
const FLOWER_B = { y: '#c99bf2', o: '#fef9c3', g: '#3f6b1a' };

const Z = ['zzzzz', '...z.', '..z..', '.z...', 'zzzzz'];

export function makeDecor(W, H, groundY, reelWindows) {
  const fox = { x: 22, y: groundY - 60, scale: 3 };

  function drawStatic(ctx, noise) {
    // moss carpet over rooted dirt
    noise(ctx, 0, groundY, W, 10, MOSS, 21);
    noise(ctx, 0, groundY + 10, W, H - groundY - 10, ['#8a6a4e', '#7a5c43', '#94755a', '#6e5039'], 22);
    // little hanging roots in the dirt
    ctx.fillStyle = '#c9a77f';
    for (let x = 12; x < W; x += 37) ctx.fillRect(x, groundY + 14, 2, 8 + (x % 3) * 3);
    // moss tufts
    ctx.fillStyle = '#7fbf3c';
    for (let x = 8; x < W; x += 23) {
      ctx.fillRect(x, groundY - 4, 4, 4);
      ctx.fillRect(x + 5, groundY - 2, 3, 2);
    }
    pixelGrid(ctx, AZALEA, AZALEA_COLORS, W - 76, groundY - 30, 4);
    pixelGrid(ctx, AZALEA, AZALEA_COLORS, 170, groundY - 22, 3);
    pixelGrid(ctx, FLOWER, FLOWER_A, W - 120, groundY - 18, 3);
    pixelGrid(ctx, FLOWER, FLOWER_B, W - 140, groundY - 15, 2.5);
    pixelGrid(ctx, FLOWER, FLOWER_A, 130, groundY - 15, 2.5);
    pixelGrid(ctx, FLOWER, FLOWER_B, 250, groundY - 15, 2.5);

    // hanging vines on both sides
    for (const v of vines) {
      for (let y = 0; y < v.len; y += 2) {
        ctx.fillStyle = y % 8 < 4 ? '#4f7d22' : '#5f9a2b';
        ctx.fillRect(v.x, y, 3, 2);
      }
      for (let y = 6; y < v.len; y += 12) {
        ctx.fillStyle = '#6fae34';
        const side = (y / 12) % 2 < 1 ? -4 : 3;
        ctx.fillRect(v.x + side, y, 4, 4);
      }
    }
    pixelGrid(ctx, FOX.rows, FOX.colors, fox.x, fox.y, fox.scale);
  }

  // Vines hang from the ceiling in the side margins; glow berries hang on them.
  const vines = [
    { x: 7, len: 150 }, { x: 19, len: 95 }, { x: W - 22, len: 125 }, { x: W - 10, len: 185 },
  ];
  const berries = vines.flatMap((v, k) =>
    Array.from({ length: Math.floor((v.len - 20) / 34) }, (_, j) => ({ x: v.x - 1, y: 24 + j * 34 + k * 7, phase: k * 2 + j })));

  // Fireflies drift in loose loops and blink. t is time in ms.
  const flies = Array.from({ length: 11 }, (_, k) => ({
    x: [14, 425, 60, 380, 210, 120, 300, 18, 420, 250, 170][k],
    y: [60, 110, 8, 12, 375, 368, 362, 250, 300, 10, 380][k],
    ax: 6 + (k % 4) * 3,
    ay: 5 + (k % 3) * 3,
    speed: 0.0016 + (k % 5) * 0.0005,
    phase: k * 1.7,
  }));
  const insideReel = (x, y) => reelWindows.some((r) => x > r.x - 4 && x < r.x + r.w + 4 && y > r.y - 4 && y < r.y + r.h + 4);

  function drawAnimated(ctx, t) {
    // glow berries pulse softly
    for (const b of berries) {
      const a = 0.18 + 0.14 * Math.sin(t * 0.003 + b.phase);
      ctx.fillStyle = `rgba(255,190,80,${a.toFixed(2)})`;
      ctx.fillRect(b.x - 4, b.y - 4, 14, 14);
      ctx.fillStyle = '#f59e2b';
      ctx.fillRect(b.x, b.y, 6, 6);
      ctx.fillStyle = '#ffe27a';
      ctx.fillRect(b.x + 1, b.y + 1, 3, 3);
    }

    for (const f of flies) {
      const x = Math.round((f.x + Math.sin(t * f.speed + f.phase) * f.ax) / 2) * 2;
      const y = Math.round((f.y + Math.cos(t * f.speed * 0.7 + f.phase) * f.ay) / 2) * 2;
      if (insideReel(x, y)) continue;
      const glow = Math.sin(t * 0.004 + f.phase * 2);
      if (glow < -0.5) continue; // blinked off
      ctx.fillStyle = glow > 0.3 ? 'rgba(217,249,157,0.45)' : 'rgba(217,249,157,0.25)';
      ctx.fillRect(x - 3, y - 3, 8, 8);
      ctx.fillStyle = glow > 0.3 ? '#fef08a' : '#d9f99d';
      ctx.fillRect(x - 1, y - 1, 4, 4);
    }

    // sleepy "z z z" rising from the fox
    for (let k = 0; k < 3; k++) {
      const cycle = ((t / 1800 + k / 3) % 1); // 0..1
      const zx = fox.x + 62 + cycle * 40;
      const zy = fox.y + 6 - cycle * 18;
      const scale = cycle < 0.33 ? 2 : 3;
      const alpha = cycle < 0.8 ? 0.95 : (1 - cycle) * 4.5;
      pixelGrid(ctx, Z, { z: '#e0f2fe' }, Math.round(zx), Math.round(zy), scale, { outline: false, alpha });
    }
  }

  return { drawStatic, drawAnimated };
}
