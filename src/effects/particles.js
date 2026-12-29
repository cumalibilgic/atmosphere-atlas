/**
 * Canvas layers for the weather window. Every layer is { draw(ctx, w, h, dt, time) } and keeps its
 * particles in normalised or pixel space; weatherEffects.js combines and cross-fades them.
 */
const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

function radial(ctx, x, y, r, stops) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** One cloud, painted once from many soft puffs and then reused as a sprite. */
function cloudSprite(rgb, shade, soft = 1) {
  const c = document.createElement('canvas');
  c.width = 420;
  c.height = 200;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 46; i++) {
    const a = rand(0, TAU);
    const d = Math.sqrt(Math.random());
    const x = 210 + Math.cos(a) * d * 130;
    const y = 112 + Math.sin(a) * d * 34 - (1 - Math.abs(x - 210) / 150) * 22;
    const r = rand(26, 58) * soft;
    radial(ctx, x, y, r, [[0, `rgba(${rgb},0.20)`], [0.6, `rgba(${rgb},0.09)`], [1, `rgba(${rgb},0)`]]);
  }
  // Darker base gives the cloud weight.
  ctx.globalCompositeOperation = 'source-atop';
  const g = ctx.createLinearGradient(0, 60, 0, 170);
  g.addColorStop(0, `rgba(${shade},0)`);
  g.addColorStop(1, `rgba(${shade},0.75)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 420, 200);
  return c;
}

export function sunLayer(position) {
  const rays = Array.from({ length: 7 }, (_, i) => ({ a: (i / 7) * TAU + rand(-0.3, 0.3), w: rand(0.05, 0.13), s: rand(0.7, 1.2) }));
  return {
    draw(ctx, w, h, dt, time) {
      const { x, y, low } = position(w, h);
      const core = low ? '255,176,104' : '255,220,160';
      const R = Math.max(w, h);
      ctx.globalCompositeOperation = 'lighter';
      radial(ctx, x, y, R * 0.75, [[0, `rgba(${core},0.42)`], [0.18, `rgba(${core},0.17)`], [0.55, 'rgba(255,170,90,0.05)'], [1, 'rgba(255,170,90,0)']]);
      ctx.save();
      ctx.translate(x, y);
      for (const r of rays) {
        const angle = r.a + time * 0.000018;
        const alpha = 0.045 + 0.025 * Math.sin(time * 0.0003 * r.s + r.a * 5);
        const g = ctx.createRadialGradient(0, 0, 20, 0, 0, R * 0.8);
        g.addColorStop(0, `rgba(${core},${alpha})`);
        g.addColorStop(1, `rgba(${core},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, R * 0.8, angle - r.w, angle + r.w);
        ctx.fill();
      }
      ctx.restore();
      radial(ctx, x, y, 46, [[0, 'rgba(255,248,230,1)'], [0.42, 'rgba(255,240,208,0.95)'], [0.52, `rgba(${core},0.35)`], [1, `rgba(${core},0)`]]);
      ctx.globalCompositeOperation = 'source-over';
    }
  };
}

export function moteLayer(count) {
  const motes = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), r: rand(0.6, 2), s: rand(0.3, 1), p: rand(0, TAU) }));
  return {
    draw(ctx, w, h, dt, time) {
      for (const m of motes) {
        m.y -= dt * 0.000009 * m.s;
        m.x += dt * 0.000006 * Math.sin(time * 0.0004 + m.p);
        if (m.y < -0.02) m.y = 1.02;
        ctx.globalAlpha = 0.16 + 0.3 * (0.5 + 0.5 * Math.sin(time * 0.0011 * m.s + m.p));
        ctx.fillStyle = '#ffe2ac';
        ctx.beginPath();
        ctx.arc(m.x * w, m.y * h, m.r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  };
}

export function starLayer(count, strength = 1) {
  const stars = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random() ** 1.3, r: 0.4 + Math.random() ** 4 * 1.3, p: rand(0, TAU), s: rand(0.4, 1.4) }));
  return {
    draw(ctx, w, h, dt, time) {
      ctx.fillStyle = '#dfe8ff';
      for (const s of stars) {
        ctx.globalAlpha = strength * (0.35 + 0.3 * Math.sin(time * 0.0009 * s.s + s.p));
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  };
}

/** Moon with its real illuminated fraction, from the mean synodic month. */
export function moonPhase(ms = Date.now()) {
  const age = ((ms / 86400000 - 10962.76) / 29.530588853) % 1; // new moon: 2000-01-06 18:14 UTC
  return (age + 1) % 1;
}

export function moonLayer(alpha = 1) {
  const phase = moonPhase();
  const R = 25;
  return {
    draw(ctx, w, h) {
      const x = w * 0.8;
      const y = h * 0.27;
      ctx.globalAlpha = alpha;
      const fraction = (1 - Math.cos(phase * TAU)) / 2;
      radial(ctx, x, y, 190, [[0, `rgba(176,192,255,${0.08 + 0.2 * fraction})`], [0.35, `rgba(150,160,255,${0.07 * fraction})`], [1, 'rgba(150,160,255,0)']]);
      ctx.fillStyle = 'rgba(150,170,215,0.13)';
      ctx.beginPath();
      ctx.arc(x, y, R, 0, TAU);
      ctx.fill();
      // Lit half plus/minus an ellipse whose width follows the phase.
      const waxing = phase < 0.5;
      const k = Math.cos(phase * TAU);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.38);
      if (!waxing) ctx.scale(-1, 1);
      ctx.fillStyle = '#e9eeff';
      ctx.beginPath();
      ctx.arc(0, 0, R, -Math.PI / 2, Math.PI / 2);
      ctx.ellipse(0, 0, Math.abs(k) * R, R, 0, Math.PI / 2, -Math.PI / 2, k > 0);
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  };
}

export function cloudLayer({ count, night, dark = 0, alpha = 1, speed = 1 }) {
  const rgb = night ? '104,122,168' : dark > 0.5 ? '142,156,184' : '222,232,246';
  const shade = night ? '18,26,52' : dark > 0.5 ? '44,54,82' : '96,122,160';
  const sprites = [0, 1, 2].map(() => cloudSprite(rgb, shade));
  const clouds = Array.from({ length: count }, (_, i) => {
    const depth = i / Math.max(1, count - 1); // 0 far .. 1 near
    return { x: rand(-0.3, 1.1), y: rand(-0.12, 0.3) + depth * 0.16, k: 0.75 + depth * 0.85, v: (0.35 + depth) * speed, a: alpha * (0.42 + depth * 0.4), s: sprites[i % 3] };
  });
  return {
    draw(ctx, w, h, dt) {
      for (const c of clouds) {
        c.x += dt * 0.0000075 * c.v;
        const cw = 420 * c.k;
        if (c.x * w > w + 20) c.x = -cw / w;
        ctx.globalAlpha = c.a;
        ctx.drawImage(c.s, c.x * w, c.y * h, cw, 200 * c.k);
      }
      ctx.globalAlpha = 1;
    }
  };
}

export function rainLayer({ intensity, slant, night }) {
  const count = Math.round(50 + 190 * intensity);
  const drops = Array.from({ length: count }, () => {
    const z = Math.random();
    return { x: Math.random(), y: Math.random(), z, len: 9 + z * 24, v: 0.42 + z * 0.62 };
  });
  const splashes = Array.from({ length: Math.round(8 + 18 * intensity) }, () => ({ x: Math.random(), y: rand(0.8, 0.99), t: Math.random() }));
  const color = night ? '134,170,232' : '186,220,246';
  return {
    draw(ctx, w, h, dt, time) {
      // Wide, slow sheen: light caught by curtains of rain.
      const sweep = (Math.sin(time * 0.00016) * 0.5 + 0.5) * w;
      radial(ctx, sweep, h * 0.75, h * 0.7, [[0, `rgba(86,150,220,${night ? 0.07 : 0.11})`], [1, 'rgba(86,150,220,0)']]);
      // Three brightness classes keep the number of canvas state changes tiny.
      for (let band = 0; band < 3; band++) {
        ctx.beginPath();
        for (const d of drops) {
          if (Math.min(2, Math.floor(d.z * 3)) !== band) continue;
          d.y += (dt * d.v) / h;
          d.x += (dt * d.v * slant) / w;
          if (d.y > 1.05) {
            d.y = -0.08;
            d.x = Math.random() * 1.3 - 0.15 - slant * 0.3;
          }
          const x = d.x * w;
          const y = d.y * h;
          ctx.moveTo(x, y);
          ctx.lineTo(x - d.len * slant, y - d.len);
        }
        ctx.strokeStyle = `rgba(${color},${0.13 + band * 0.13})`;
        ctx.lineWidth = 0.7 + band * 0.35;
        ctx.stroke();
      }
      ctx.lineWidth = 0.8;
      for (const s of splashes) {
        s.t += dt * 0.0016;
        if (s.t > 1) Object.assign(s, { t: 0, x: Math.random(), y: rand(0.8, 0.99) });
        ctx.strokeStyle = `rgba(${color},${0.24 * (1 - s.t)})`;
        ctx.beginPath();
        ctx.ellipse(s.x * w, s.y * h, 2 + s.t * 10, 0.6 + s.t * 2.6, 0, 0, TAU);
        ctx.stroke();
      }
    }
  };
}

export function snowLayer({ intensity, slant, night }) {
  const flakes = Array.from({ length: Math.round(60 + 150 * intensity) }, () => {
    const z = Math.random() ** 1.6;
    return { x: Math.random(), y: Math.random(), z, r: 0.7 + z * 3, v: 0.02 + z * 0.05, p: rand(0, TAU) };
  });
  return {
    draw(ctx, w, h, dt, time) {
      ctx.fillStyle = night ? '#c9d8ff' : '#f4f9ff';
      for (const f of flakes) {
        f.y += (dt * f.v) / h;
        f.x += (dt * (slant * f.v * 1.4 + Math.sin(time * 0.0008 + f.p) * 0.012)) / w;
        if (f.y > 1.03) f.y = -0.03;
        if (f.x > 1.04) f.x = -0.04;
        if (f.x < -0.04) f.x = 1.04;
        // The nearest flakes are large and out of focus, therefore fainter.
        ctx.globalAlpha = f.z > 0.8 ? 0.38 : 0.45 + f.z * 0.45;
        ctx.beginPath();
        ctx.arc(f.x * w, f.y * h, f.r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  };
}

export function fogLayer({ night, density }) {
  const rgb = night ? '112,130,160' : '190,204,212';
  const sprite = cloudSprite(rgb, rgb, 1.35);
  const banks = Array.from({ length: 8 }, (_, i) => ({ x: rand(-0.5, 1), y: 0.02 + i * 0.115, v: rand(0.4, 1) * (i % 2 ? 1 : -1), k: rand(1.9, 2.9) }));
  return {
    draw(ctx, w, h, dt, time) {
      for (const b of banks) {
        b.x += dt * 0.0000095 * b.v;
        const bw = 420 * b.k;
        if (b.x * w > w) b.x = -bw / w;
        if (b.x * w < -bw) b.x = 1;
        ctx.globalAlpha = (0.24 + 0.05 * Math.sin(time * 0.0002 + b.y * 9)) * density;
        ctx.drawImage(sprite, b.x * w, b.y * h - 60, bw, 190);
      }
      ctx.globalAlpha = 1;
    }
  };
}

/** Rare, slow swells of light (1.6 s, low contrast). Deliberately never a strobe. */
export function lightningLayer() {
  let wait = rand(5000, 11000);
  let t = 1;
  let x = 0.6;
  return {
    draw(ctx, w, h, dt) {
      wait -= dt;
      if (wait <= 0) {
        t = 0;
        x = rand(0.3, 0.95);
        wait = rand(11000, 24000);
      }
      if (t >= 1) return;
      t = Math.min(1, t + dt / 1600);
      const a = Math.sin(Math.PI * t) ** 2 * 0.24;
      radial(ctx, x * w, h * 0.18, h * 0.85, [[0, `rgba(196,184,255,${a})`], [0.4, `rgba(140,126,240,${a * 0.5})`], [1, 'rgba(120,110,230,0)']]);
    }
  };
}
