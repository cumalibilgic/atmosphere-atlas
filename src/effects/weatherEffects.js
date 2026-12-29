import { addTask } from '../app/ticker.js';
import { cloudLayer, fogLayer, lightningLayer, moonLayer, moteLayer, rainLayer, snowLayer, starLayer, sunLayer } from './particles.js';

const FADE_MS = 900;

/** Chooses canvas layers for a weather look. Day and night versions are separate recipes. */
function buildScene({ look, slant, sunProgress, density }) {
  const { kind, isDay, intensity } = look;
  const night = !isDay;
  const n = (count) => Math.max(1, Math.round(count * density));
  // The sun travels through the right half of the window as the real day progresses.
  const sun = (w, h) => ({ x: w * (0.54 + 0.36 * sunProgress), y: h * (0.62 - 0.27 * Math.sin(Math.PI * sunProgress)), low: sunProgress < 0.12 || sunProgress > 0.88 });
  const wet = intensity * density;

  switch (kind) {
    case 'clear':
      return night
        ? [starLayer(n(130)), moonLayer(), ...(intensity ? [cloudLayer({ count: 2, night, alpha: 0.35 })] : [])]
        : [sunLayer(sun), ...(intensity ? [cloudLayer({ count: 2, night, alpha: 0.28 })] : []), moteLayer(n(34))];
    case 'partly':
      return night
        ? [starLayer(n(80), 0.8), moonLayer(0.9), cloudLayer({ count: n(5), night, alpha: 0.75 })]
        : [sunLayer(sun), cloudLayer({ count: n(5), night, alpha: 0.6 }), moteLayer(n(14))];
    case 'fog':
      return [...(night ? [starLayer(n(18), 0.35)] : []), fogLayer({ night, density: 0.55 + intensity * 0.35 })];
    case 'rain':
      return [cloudLayer({ count: n(6), night, dark: 1, alpha: 0.7, speed: 1.6 }), rainLayer({ intensity: wet, slant, night })];
    case 'snow':
      return [cloudLayer({ count: n(5), night, alpha: 0.42 }), snowLayer({ intensity: wet, slant, night })];
    case 'storm':
      return [cloudLayer({ count: n(8), night: true, dark: 1, alpha: 0.95, speed: 2.4 }), lightningLayer(), rainLayer({ intensity: Math.max(0.6, wet), slant: slant * 1.3, night })];
    default:
      return [cloudLayer({ count: n(9), night, dark: 1, alpha: night ? 0.72 : 0.62 })];
  }
}

/** Owns the weather canvas: sizing, cross-fades and pausing when it cannot be seen. */
export function createWeatherEffects(canvas, { lowPower = false } = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { set() {}, setMotion() {}, destroy() {} };
  let w = 0;
  let h = 0;
  let scenes = [];
  let signature = '';
  let motion = true;
  let visible = true;
  let stop = null;
  let density = lowPower ? 0.5 : 1;
  let slow = 0;
  let current = null;

  function paint(dt, now) {
    ctx.clearRect(0, 0, w, h);
    for (const s of scenes) {
      s.alpha = Math.max(0, Math.min(1, s.alpha + (dt / FADE_MS) * (s.leaving ? -1 : 1)));
      if (!s.alpha) continue;
      if (s.alpha === 1) {
        for (const l of s.layers) l.draw(ctx, w, h, dt, now);
      } else {
        // Layers set globalAlpha themselves, so a fading scene is composed off-screen first.
        const { buffer } = s;
        if (buffer.width !== canvas.width || buffer.height !== canvas.height) {
          buffer.width = canvas.width;
          buffer.height = canvas.height;
        }
        const b = buffer.getContext('2d');
        b.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
        b.clearRect(0, 0, w, h);
        for (const l of s.layers) l.draw(b, w, h, dt, now);
        ctx.globalAlpha = s.alpha;
        ctx.drawImage(buffer, 0, 0, w, h);
        ctx.globalAlpha = 1;
      }
    }
    if (scenes.some((s) => s.leaving && !s.alpha)) scenes = scenes.filter((s) => !s.leaving || s.alpha);
  }

  function frame(dt, now) {
    paint(Math.min(dt, 50), now); // particles never jump after a stall
    slow = dt > 34 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 80 && density > 0.35) {
      density *= 0.6;
      slow = 0;
      if (current) swap(current);
    }
  }

  const still = () => {
    scenes = scenes.filter((s) => !s.leaving);
    scenes.forEach((s) => (s.alpha = 1));
    if (w) paint(0, 4000);
  };

  function run() {
    const should = motion && visible && w > 0;
    if (should && !stop) stop = addTask(frame);
    if (!should && stop) {
      stop();
      stop = null;
    }
    if (!motion) still();
  }

  function swap(options) {
    scenes.forEach((s) => (s.leaving = true));
    // Never keep more than one outgoing scene alive while someone clicks through hours quickly.
    scenes = scenes.slice(-1);
    scenes.push({ layers: buildScene({ ...options, density }), alpha: scenes.length ? 0 : 0.01, leaving: false, buffer: document.createElement('canvas') });
    if (!motion) still();
  }

  const sizer = new ResizeObserver(([entry]) => {
    w = entry.contentRect.width;
    h = entry.contentRect.height;
    const ratio = Math.min(devicePixelRatio || 1, lowPower ? 1 : 1.5);
    canvas.width = Math.max(1, Math.round(w * ratio));
    canvas.height = Math.max(1, Math.round(h * ratio));
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    run();
  });
  sizer.observe(canvas);
  const watcher = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    run();
  });
  watcher.observe(canvas);

  return {
    /** @param {{look: object, wind: number|null, windDir: number|null, sunProgress: number}} conditions */
    set({ look, wind, windDir, sunProgress }) {
      // Wind blows *from* windDir; its east-west part tilts rain and snow on screen.
      const toEast = -Math.sin(((windDir ?? 270) * Math.PI) / 180);
      const slant = Math.max(-0.65, Math.min(0.65, (toEast * (wind ?? 0)) / 55));
      const next = [look.mood, look.intensity, slant.toFixed(1), sunProgress.toFixed(1)].join('|');
      if (next === signature) return;
      signature = next;
      current = { look, slant, sunProgress };
      swap(current);
    },
    setMotion(on) {
      motion = on;
      run();
    },
    destroy() {
      sizer.disconnect();
      watcher.disconnect();
      stop?.();
    }
  };
}
