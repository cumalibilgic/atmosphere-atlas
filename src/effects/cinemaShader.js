/** One full-screen shader for every kind of weather. Unused parts are skipped by uniform branches. */
export const VERTEX = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

export const FRAGMENT = `#version 300 es
precision highp float;
out vec4 outColor;
uniform vec2 uRes;
uniform float uTime, uSun, uLow, uSunX, uSunY, uMoon, uPhase, uStars, uCloud, uDark, uRain, uSnow, uFog, uSlant, uDrift, uFlash, uFlashX, uText, uLamp, uRows;
uniform vec3 uTop, uMid, uEnd;
const float TAU = 6.2831853;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 71.7)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8);
float fbm(vec2 p, int octaves) {
  float s = 0.0, a = 0.5, n = 0.0;
  for (int i = 0; i < octaves; i++) {
    s += a * noise(p);
    n += a;
    a *= 0.5;
    p = TURN * p * 2.03 + 17.3;
  }
  return s / n;
}

float starField(vec2 q, float scale, float seed) {
  vec2 g = q * scale;
  vec2 id = floor(g);
  vec2 c = 0.15 + 0.7 * hash2(id + seed);
  float r = hash(id + seed + 9.1);
  float size = 0.018 + 0.05 * pow(hash(id + seed + 3.3), 9.0);
  float blink = 0.72 + 0.28 * sin(uTime * (0.35 + r) + r * 40.0);
  return step(0.55, r) * smoothstep(size * 2.0, 0.0, length(fract(g) - c)) * (0.25 + 0.75 * r * r) * blink;
}

/** Everything far away. q: x 0..1, y downwards in the same unit; H: height in that unit. */
vec3 sky(vec2 q, float H) {
  float g = clamp(q.y / H, 0.0, 1.0);
  vec3 col = mix(mix(uTop, uMid, smoothstep(0.0, 0.42, g)), uEnd, smoothstep(0.34, 0.80, g));
  vec2 sunAt = vec2(uSunX, uSunY * min(H, 1.35) + uLamp);
  vec2 toSun = q - sunAt;
  float d = length(toSun);
  vec3 warm = mix(vec3(1.0, 0.83, 0.58), vec3(1.0, 0.56, 0.30), uLow);

  if (uStars > 0.01) {
    float s = starField(q, 17.0, 0.0) + starField(q + 0.37, 31.0, 5.0) * 0.6;
    col += vec3(0.80, 0.87, 1.0) * s * uStars * smoothstep(0.85, 0.1, g) * 0.85;
    // A hint of the Milky Way, only on really clear nights.
    float band = exp(-pow((q.y - 0.15 - q.x * 0.55) * 3.4, 2.0));
    col += vec3(0.16, 0.18, 0.34) * band * fbm(q * 5.0 + 3.0, 4) * uStars * uStars * 0.42;
  }

  if (uMoon > 0.01) {
    vec2 m = (q - vec2(0.80, 0.21 * min(H, 1.35) + uLamp)) / 0.052;
    float r = length(m);
    float full = 0.5 - 0.5 * cos(uPhase * TAU);
    col += vec3(0.50, 0.58, 0.92) * (exp(-r * 0.30) * 0.30 + exp(-r * 0.09) * 0.10) * (0.25 + 0.75 * full) * uMoon;
    if (r < 1.06) {
      m = mat2(0.93, -0.37, 0.37, 0.93) * m;
      vec3 n = vec3(m, sqrt(max(0.0, 1.0 - dot(m, m))));
      float lit = smoothstep(-0.04, 0.22, dot(n, vec3(sin(uPhase * TAU), 0.0, -cos(uPhase * TAU))));
      float maria = 0.72 + 0.34 * smoothstep(0.35, 0.62, fbm(m * 1.7 + 4.0, 4));
      col = mix(col, mix(col * 1.05 + 0.025, vec3(0.90, 0.93, 1.0) * maria, lit), smoothstep(1.03, 0.97, r) * uMoon);
    }
  }

  if (uSun > 0.01) {
    // Rays come from noise over the direction itself, which has no seam where an angle would wrap.
    vec2 dir = toSun / max(d, 1e-3);
    float rays = smoothstep(0.35, 0.85, noise(dir * 3.1 + vec2(uTime * 0.02, 7.0))) * (0.5 + 0.5 * noise(dir * 7.0 - uTime * 0.03));
    // A low sun floods the lower sky with its own colour.
    col = mix(col, mix(vec3(0.30, 0.17, 0.20), vec3(0.62, 0.33, 0.17), smoothstep(0.1, 0.55, g)), uLow * uSun * 0.62 * smoothstep(1.5, 0.1, d));
    float haze = 0.75 + 0.5 * fbm(q * vec2(1.6, 3.2) + vec2(uTime * 0.012, 0.0), 3);
    col += mix(warm, vec3(0.62, 0.80, 0.95), smoothstep(0.1, 0.6, d) * (1.0 - uLow)) * (exp(-d * 2.1) * 0.34 * haze + exp(-d * 7.5) * 0.36 + rays * exp(-d * 2.0) * smoothstep(0.03, 0.22, d) * 0.17) * uSun;
    // Low, warm haze near the horizon line of the panel.
    col += warm * exp(-pow((g - 0.52) * 3.6, 2.0)) * 0.10 * (0.25 + uLow) * uSun * haze;
    col = mix(col, vec3(1.0, 0.97, 0.90), smoothstep(0.052, 0.034, d) * uSun);
  }

  if (uCloud > 0.04) {
    vec2 p = q * vec2(1.7, 3.1) + vec2(-uTime * 0.012 * uDrift, 0.0);
    float bend = fbm(p * 0.8 + vec2(0.0, uTime * 0.006), 3);
    p += vec2(bend * 1.1, bend * 0.5);
    float f = fbm(p, 6);
    float cut = mix(0.72, 0.22, uCloud);
    float body = smoothstep(cut, cut + 0.30, f) * mix(1.0, smoothstep(0.95, 0.30, g), 0.75);
    vec2 light = uSun > 0.01 ? normalize(-toSun + 1e-4) * vec2(0.20, 0.30) : vec2(0.10, -0.24);
    float rim = clamp((f - fbm(p + light, 4)) * 3.2 + 0.42, 0.0, 1.0);
    vec3 shade = mix(uTop * 0.95 + uMid * 0.25, uTop * 0.62, uDark);
    vec3 bright = mix(uEnd * 0.80 + vec3(0.21, 0.23, 0.26), uMid * 0.95 + vec3(0.05, 0.06, 0.09), max(uDark, smoothstep(0.0, 0.5, 0.30 - uMid.b)));
    bright += warm * uSun * exp(-d * 2.4) * 0.42;
    bright += vec3(0.24, 0.29, 0.46) * uMoon * exp(-length(q - vec2(0.80, 0.27)) * 3.0) * 0.6;
    vec3 cloudColor = mix(shade, bright, rim * rim * (3.0 - 2.0 * rim));
    // Distant lightning: a slow swell inside the cloud, never a flash across the panel.
    float glow = uFlash * exp(-length((q - vec2(uFlashX, 0.34)) * vec2(1.0, 1.5)) * 2.6);
    cloudColor += vec3(0.52, 0.46, 0.92) * glow * (0.35 + rim);
    col += vec3(0.30, 0.26, 0.60) * glow * 0.4;
    col = mix(col, cloudColor, body * mix(0.72, 0.95, uCloud));
  }

  if (uFog > 0.01) {
    col = mix(col, uTop * 0.95, uFog * 0.38); // the far air is dimmer than the banks in front of it
    // Four banks at different depths, each drifting at its own pace, denser towards the ground.
    for (int i = 0; i < 4; i++) {
      float k = float(i);
      vec2 p = q * vec2(1.0 + k * 0.35, 3.0 + k * 0.9) + vec2(uTime * (0.010 + 0.006 * k) * (mod(k, 2.0) < 0.5 ? 1.0 : -0.7) * uDrift, k * 7.7);
      p.x += fbm(p * 0.7 + uTime * 0.008, 2) * 0.9;
      float bank = smoothstep(0.36, 0.66, fbm(p, 4));
      float place = smoothstep(-0.25, 0.55, g - k * 0.05) * 0.55 + 0.45 * exp(-pow((g - 0.12 - k * 0.17) * 4.5, 2.0));
      vec3 mist = uEnd * (0.96 + 0.15 * k) + 0.02 * k;
      col = mix(col * (1.0 - 0.10 * place * uFog), mist, bank * place * uFog * (0.50 + 0.05 * k));
    }
  }
  return col;
}

/** Water on the window: xy = refraction offset, z = highlight, w = shadow at the lower edge. */
vec4 glass(vec2 q) {
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 2; i++) {
    float scale = i == 0 ? 9.0 : 17.0;
    vec2 g = q * scale + float(i) * 4.3;
    vec2 id = floor(g);
    float r = hash(id);
    float life = fract(uTime * 0.018 * (0.6 + r) + r * 7.0);
    float size = (0.07 + 0.20 * r * r * r) * smoothstep(0.0, 0.08, life) * smoothstep(1.0, 0.7, life);
    vec2 d = fract(g) - 0.5 - (hash2(id + 2.0) - 0.5) * 0.44;
    d.y *= 0.86;
    float l = length(d) / max(size, 1e-3);
    if (hash(id + 8.8) < 0.30 + 0.45 * uRain && l < 1.0) {
      vec3 n = vec3(d / size, sqrt(1.0 - l * l));
      float edge = smoothstep(1.0, 0.8, l);
      sum += vec4(-n.xy * 0.13, pow(max(dot(n, normalize(vec3(-0.45, -0.72, 0.52))), 0.0), 18.0), n.y * 0.5 + 0.1) * edge;
    }
  }
  // Runners: they stick, then slide, and leave a thin wet track.
  vec2 g = vec2(q.x * 6.0, q.y);
  float id = floor(g.x);
  float r = hash(vec2(id, 3.0));
  float t = uTime * (0.035 + 0.03 * r) + r * 9.0;
  float turn = floor(t);
  float f = fract(t);
  float y = (f + 0.10 * sin(f * 19.0) * (1.0 - f)) * 1.9 - 0.15;
  float x = 0.5 + (hash(vec2(id, turn)) - 0.5) * 0.6 + 0.05 * sin(q.y * 21.0 + r * 30.0);
  vec2 d = vec2((fract(g.x) - x) / 6.0, q.y - y);
  if (hash(vec2(id, turn + 40.0)) < 0.35 + 0.5 * uRain) {
    float l = length(d * vec2(1.0, 0.72)) / 0.012;
    if (l < 1.0) {
      vec3 n = vec3(d / 0.012, sqrt(1.0 - l * l));
      sum += vec4(-n.xy * 0.13, pow(max(dot(n, normalize(vec3(-0.45, -0.72, 0.52))), 0.0), 18.0), 0.1);
    }
    float track = smoothstep(0.0055, 0.002, abs(d.x)) * smoothstep(-0.42, 0.0, d.y) * step(d.y, 0.0);
    sum += vec4(d.x * 9.0, 0.0, 0.05, 0.0) * track;
  }
  return sum;
}

float rainLayer(vec2 q, float depth, float seed) {
  float scale = mix(64.0, 24.0, depth);
  vec2 p = vec2(q.x + q.y * -uSlant * 0.55, q.y);
  p.x *= scale;
  float column = floor(p.x);
  float r = hash(vec2(column, seed));
  p.y = p.y * mix(4.6, 2.0, depth) - uTime * mix(2.6, 3.9, depth) * (0.85 + 0.3 * r) + r * 23.0;
  float drop = hash(vec2(column, floor(p.y) + seed));
  float y = fract(p.y);
  float line = smoothstep(0.5, 0.0, abs(fract(p.x) - 0.5) * mix(2.2, 3.4, depth));
  return line * smoothstep(0.35, 0.93, y) * smoothstep(1.0, 0.95, y) * step(1.0 - 0.62 * uRain - 0.06, drop);
}

float snowLayer(vec2 q, float depth, float seed) {
  float scale = mix(21.0, 4.2, depth);
  float fall = uTime * mix(0.035, 0.115, depth);
  vec2 p = vec2(q.x - uSlant * fall * 2.2 + sin(uTime * 0.35 + q.y * 3.0 + seed) * 0.018 * (0.4 + depth), q.y - fall) * scale + seed * 3.7;
  vec2 id = floor(p);
  vec2 c = 0.22 + 0.56 * hash2(id + seed);
  float r = hash(id + seed + 6.0);
  float size = mix(0.055, 0.12, r);
  // The nearest flakes are out of focus: larger, softer and fainter.
  float blur = smoothstep(0.45, 1.0, depth);
  float disc = smoothstep(size * mix(1.5, 2.1, blur), 0.0, length(fract(p) - c));
  return disc * disc * step(0.70 - 0.42 * uSnow, r) * mix(0.95, 0.34, blur);
}

void main() {
  vec2 q = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes.x;
  float H = uRes.y / uRes.x;
  float g = q.y / H;
  vec4 water = uRain > 0.02 ? glass(q) * smoothstep(0.02, 0.2, uRain) * mix(0.45, 1.0, smoothstep(0.35, 0.75, q.x)) : vec4(0.0);
  vec3 col = sky(q + water.xy, H);

  if (uRain > 0.02) {
    vec3 tint = mix(uEnd + vec3(0.16, 0.26, 0.34), vec3(0.62, 0.78, 0.94), 0.45);
    // Curtains of rain far away, lit softly from the side.
    float curtain = fbm(vec2(q.x * 3.2 - q.y * uSlant - uTime * 0.05, q.y * 0.6), 3);
    col += tint * smoothstep(0.45, 0.8, curtain) * 0.07 * uRain * smoothstep(0.1, 0.5, g);
    float fall = rainLayer(q, 0.0, 1.0) * 0.20 + rainLayer(q + 0.31, 0.5, 7.0) * 0.26 + rainLayer(q + 0.73, 1.0, 13.0) * 0.24;
    col += tint * fall * smoothstep(0.02, 0.15, uRain);
    col += vec3(0.80, 0.92, 1.0) * water.z * 0.42;
    col *= 1.0 - max(water.w, 0.0) * 0.28;
  }
  float snow = 0.0;
  if (uSnow > 0.02) {
    float fall = 0.0;
    for (int i = 0; i < 6; i++) fall += snowLayer(q, float(i) / 5.0, float(i) * 11.0 + 2.0);
    snow = min(fall, 0.9) * mix(1.0, 0.30, smoothstep(0.34, 0.60, g));
  }

  // The lower half carries small text: let the scene sink into the dark there.
  col *= mix(1.0, 0.36, smoothstep(0.30, 0.84, g) * uText);
  // White text needs 4.5:1. Brightness is limited everywhere except around the sun and the moon.
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  vec2 lamp = uMoon > uSun ? vec2(0.80, 0.21 * min(H, 1.35) + uLamp) : vec2(uSunX, uSunY * min(H, 1.35) + uLamp);
  // Nothing may shine through the rows of small text, nor through the column that holds the city.
  float rows = smoothstep(uRows - 0.14, uRows - 0.01, g);
  float room = exp(-length(q - lamp) * 8.0) * max(uSun, uMoon) * (1.0 - rows) * smoothstep(0.50, 0.72, q.x);
  float cap = mix(mix(0.38, 0.31, max(rows, clamp(uSnow * 2.0, 0.0, 1.0))), 1.1, clamp(room * 2.6, 0.0, 1.0));
  col *= mix(1.0, cap / max(l, 1e-3), smoothstep(cap * 0.82, cap * 1.35, l));
  // Added after the limit, because flakes are small and may be bright. They thin out over the text column.
  col += vec3(0.86, 0.92, 1.0) * snow * 0.62 * mix(0.30, 1.0, smoothstep(0.52, 0.84, q.x));
  col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 160.0;
  outColor = vec4(col, 1.0);
}`;
