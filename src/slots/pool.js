// Renders spins in background threads so the bot keeps answering while GIFs are drawn.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';

const SIZE = Math.max(1, Math.min(3, availableParallelism() - 1));

if (!isMainThread && parentPort) {
  // ----- worker side -----
  const { renderSpin } = await import('./render.js');
  parentPort.on('message', ({ id, reels, winCells }) => {
    try {
      const { gif, png } = renderSpin(reels, winCells);
      parentPort.postMessage({ id, gif, png });
    } catch (err) {
      parentPort.postMessage({ id, error: String(err?.stack ?? err) });
    }
  });
}

let workers;
let next = 0;
let seq = 0;
const pending = new Map();

function start() {
  workers = Array.from({ length: SIZE }, () => {
    const w = new Worker(new URL(import.meta.url));
    w.on('message', ({ id, gif, png, error }) => {
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      if (error) p.reject(new Error(error));
      else p.resolve({ gif: Buffer.from(gif), png: Buffer.from(png) });
    });
    w.on('error', (err) => console.error('Slot render worker error:', err));
    return w;
  });
}

/** Same as renderSpin() but runs in a worker thread. */
export function renderSpinAsync(reels, winCells = null) {
  if (!workers) start();
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    workers[next++ % workers.length].postMessage({ id, reels, winCells });
  });
}

/** Starts the workers and draws one spin in each, so the first real spin is fast. */
export function warmUp() {
  if (!workers) start();
  const r = [['coal', 'iron', 'gold'], ['coal', 'iron', 'gold'], ['coal', 'iron', 'gold']];
  return Promise.all(workers.map(() => renderSpinAsync(r)));
}
