/**
 * Single requestAnimationFrame loop for everything the app draws itself (weather canvas,
 * camera flights, counters). It stops completely when nobody is subscribed or the tab is hidden.
 * Globe.gl owns its own render loop, which is paused from globeScene.js on the same conditions.
 */
const tasks = new Set();
let frame = 0;
let last = 0;

function loop(now) {
  // Real elapsed time (capped after a stall), so flights keep their duration at any frame rate.
  const dt = Math.min(250, now - last || 16);
  last = now;
  for (const task of [...tasks]) task(dt, now);
  frame = tasks.size && !document.hidden ? requestAnimationFrame(loop) : 0;
}

const start = () => {
  if (!frame && tasks.size && !document.hidden) {
    last = performance.now();
    frame = requestAnimationFrame(loop);
  }
};

export function addTask(task) {
  tasks.add(task);
  start();
  return () => tasks.delete(task);
}

document.addEventListener('visibilitychange', start);

/** Runs `step(0..1)` for `ms`. Returns a cancel function. */
export function animate(ms, step, done) {
  let t = 0;
  const stop = addTask((dt) => {
    t = Math.min(1, t + dt / ms);
    step(t);
    if (t === 1) {
      stop();
      done?.();
    }
  });
  return stop;
}
