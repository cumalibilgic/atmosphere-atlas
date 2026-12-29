import { addTask } from '../app/ticker.js';
import { FRAGMENT, VERTEX } from './cinemaShader.js';
import { moonPhase, sceneParams } from './sceneParams.js';

const FRAME_MS = 1000 / 30; // slow air and rain look the same at 30 frames and cost half
const EASE_MS = 650;
const COLORS = ['top', 'mid', 'end'];

const hex = (value) => {
  const n = parseInt(value.trim().slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/**
 * WebGL weather window with the same interface as createWeatherEffects. Because every scene is the
 * same shader with other numbers, weather changes by easing numbers: rain thins out while clouds
 * open, instead of one picture fading into another.
 * `lampOffset` moves the sun and the moon down by that many pixels where buttons would cover them.
 * `textRow` tells where the small text starts, as a share of the height; below it the sky stays calm.
 * Returns null when WebGL2 is missing; the caller then uses the 2D canvas version.
 */
export function createCinema(canvas, { lowPower = false, lampOffset = () => 0, textRow = () => 0.4, onLost } = {}) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
  if (!gl) return null;

  const program = gl.createProgram();
  const shaders = [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].map(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const at = {};
  let ready = false;
  let dead = false;
  let motion = true;
  let visible = true;
  let stop = null;
  let width = 0;
  let height = 0;
  let scale = lowPower ? 0.6 : 1;
  let target = null;
  let shown = null;
  let clock = 40; // seconds; starts inside the pattern, not at its regular beginning
  let since = 0;
  let slow = 0;
  let rows = 0.4;
  let flash = { wait: 5000, t: 1, x: 0.6 };

  function finish() {
    if (dead) return;
    // Asking for the link status earlier would block the page until the driver is done.
    if (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) return setTimeout(finish, 40);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) console.warn('Weather shader unavailable.', shaders.map((s) => gl.getShaderInfoLog(s)).join(''));
      return fail();
    }
    gl.useProgram(program);
    const a = gl.getAttribLocation(program, 'a');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const { name } = gl.getActiveUniform(program, i);
      at[name] = gl.getUniformLocation(program, name);
    }
    ready = true;
    resize();
    canvas.classList.add('is-on');
  }

  const f = (name, value) => gl.uniform1f(at[`u${name[0].toUpperCase()}${name.slice(1)}`], value);

  function draw() {
    if (!ready || !shown || !width) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(at.uRes, canvas.width, canvas.height);
    for (const [name, value] of Object.entries(shown)) {
      if (Array.isArray(value)) gl.uniform3fv(at[`u${name[0].toUpperCase()}${name.slice(1)}`], value);
      else f(name, value);
    }
    f('time', clock);
    f('phase', moonPhase());
    f('text', 1);
    f('lamp', lampOffset() / width);
    f('rows', rows);
    f('flash', flash.t < 1 ? Math.sin(Math.PI * flash.t) ** 2 * 0.55 * shown.storm : 0);
    f('flashX', flash.x);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function approach(k) {
    for (const key of Object.keys(target)) {
      const to = target[key];
      if (Array.isArray(to)) shown[key] = shown[key].map((v, i) => v + (to[i] - v) * k);
      else shown[key] += (to - shown[key]) * k;
    }
  }

  function frame(dt) {
    since += dt;
    if (since < FRAME_MS - 2 || !shown) return;
    const elapsed = Math.min(since, 100);
    slow = since > 60 ? slow + 1 : Math.max(0, slow - 1);
    since = 0;
    clock += (elapsed / 1000) * 1;
    approach(1 - Math.exp(-elapsed / EASE_MS));
    // Rare, slow swells of light (1.6 s, at least 9 s apart). Deliberately never a strobe.
    flash.wait -= elapsed;
    if (flash.t < 1) flash.t = Math.min(1, flash.t + elapsed / 1600);
    else if (flash.wait <= 0) flash = { wait: 9000 + Math.random() * 12000, t: 0, x: 0.35 + Math.random() * 0.6 };
    draw();
    if (slow > 40 && scale > 0.4) {
      scale *= 0.75;
      slow = 0;
      resize();
    }
  }

  function run() {
    const should = ready && motion && visible && width > 0 && !dead;
    if (should && !stop) stop = addTask(frame);
    if (!should && stop) {
      stop();
      stop = null;
    }
    if (!motion && target) {
      shown = structuredClone(target);
      flash.t = 1;
      draw();
    }
  }

  function resize() {
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    rows = textRow();
    draw();
    run();
  }

  const sizer = new ResizeObserver(([entry]) => {
    width = entry.contentRect.width;
    height = entry.contentRect.height;
    resize();
  });
  const watcher = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    run();
  });

  function destroy() {
    dead = true;
    stop?.();
    stop = null;
    sizer.disconnect();
    watcher.disconnect();
    canvas.removeEventListener('webglcontextlost', lost);
    shaders.forEach((s) => gl.deleteShader(s));
    gl.deleteProgram(program);
    gl.deleteBuffer(buffer);
  }
  function fail() {
    destroy();
    onLost?.();
  }
  const lost = (e) => {
    e.preventDefault();
    fail();
  };
  canvas.addEventListener('webglcontextlost', lost);
  sizer.observe(canvas);
  watcher.observe(canvas);
  setTimeout(finish, 0);

  return {
    kind: 'webgl',
    set(conditions) {
      const css = getComputedStyle(document.documentElement);
      target = sceneParams(conditions);
      rows = textRow();
      COLORS.forEach((name, i) => (target[name] = hex(css.getPropertyValue(`--mood-${i + 1}`))));
      if (!shown) shown = structuredClone(target);
      if (!motion) run();
    },
    setMotion(on) {
      motion = on;
      run();
    },
    destroy
  };
}
