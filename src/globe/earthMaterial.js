import { BackSide, Color, CustomBlending, DoubleSide, OneFactor, ShaderMaterial, SrcAlphaFactor, Vector2, Vector3, ZeroFactor } from 'three';

/**
 * Adds light without touching the canvas alpha channel. The canvas is transparent, so ordinary
 * additive blending would paint an opaque black disc over the page background.
 */
const GLOW = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor };

/** Outer edge of the drawn atmosphere, in planet radii. Real air would be a third of this. */
export const SHELL = 1.052;

/** Shaders for the planet. All lighting is done in world space against one sun direction. */
const VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vW;
  void main() {
    vUv = uv;
    vN = normalize(mat3(modelMatrix) * normal);
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

/**
 * Shared light model. `mu` is the cosine of the sun's zenith angle at a point on the ground.
 * Sunlight crosses about 1 air mass at noon and about 38 at the horizon; blue is lost first, which
 * is what turns the terminator amber instead of simply dark.
 */
const LIGHT = /* glsl */ `
  const vec3 BETA = vec3(0.036, 0.086, 0.205);
  float airMass(float mu) {
    float c = max(mu, 0.0);
    return 1.0 / (c + 0.026 + 0.1 * exp(-c * 16.0) * 0.12);
  }
  vec3 sunlight(float mu) {
    // The sun is a disc and the air bends light, so the edge of day is soft.
    return exp(-BETA * airMass(mu)) * smoothstep(-0.085, 0.06, mu);
  }
  float grain(vec2 p) {
    return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5;
  }
  vec3 film(vec3 c) {
    // Gentle shoulder: highlights roll off instead of clipping to flat white.
    return c * (1.0 + c * 0.12) / (1.0 + c * 0.62);
  }`;

const SURFACE = /* glsl */ `
  uniform sampler2D uDay, uNight, uRelief, uClouds, uLayer;
  uniform vec3 uSun, uAmbient;
  uniform vec2 uTexel;
  uniform float uForceDay, uForceNight, uCloudOn, uCloudShift, uReveal, uLayerMix, uLayerDim;
  varying vec2 vUv;
  varying vec3 vN, vW;
  ${LIGHT}

  float gridLine(float coord, float stepDeg) {
    float g = coord / stepDeg;
    float d = abs(fract(g - 0.5) - 0.5) / fwidth(g);
    return 1.0 - smoothstep(0.0, 1.1, d);
  }

  void main() {
    vec3 n = normalize(vN);
    vec3 view = normalize(cameraPosition - vW);
    float relief = texture2D(uRelief, vUv).r;
    float land = smoothstep(0.03, 0.09, relief);

    // Terrain normal from neighbouring elevation samples.
    vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), n) + vec3(1e-5));
    vec3 north = cross(n, east);
    float dx = texture2D(uRelief, vUv + vec2(uTexel.x, 0.0)).r - texture2D(uRelief, vUv - vec2(uTexel.x, 0.0)).r;
    float dy = texture2D(uRelief, vUv + vec2(0.0, uTexel.y)).r - texture2D(uRelief, vUv - vec2(0.0, uTexel.y)).r;
    vec3 bumped = normalize(n - (east * dx + north * dy) * 2.2 * land);

    // The day and night buttons replace the real sun by a lamp near the viewer, or by none.
    vec3 key = normalize(mix(uSun, view + vec3(0.0, 0.35, 0.0), uForceDay));
    float mu = mix(mix(dot(n, uSun), 0.3 + 0.7 * dot(n, key), uForceDay), -0.7, uForceNight);
    vec3 sun = sunlight(mu);
    float twilight = smoothstep(-0.26, 0.12, mu);
    float facing = max(dot(n, view), 0.0);

    vec3 ground = texture2D(uDay, vUv).rgb;
    // Blue Marble oceans are almost black: lift them so they read as deep water, not as a hole.
    // Squeezing their range also hides the hard steps the source image has between depths.
    ground = mix(ground * 0.62 + vec3(0.004, 0.020, 0.046), ground * 1.06, land);
    float cloud = texture2D(uClouds, vUv + vec2(uCloudShift + 0.0014, 0.0010)).r * uCloudOn;
    float shade = 1.0 - 0.5 * smoothstep(0.15, 0.8, cloud);

    float diffuse = max(dot(bumped, key), 0.0) * (1.0 - uForceNight);
    vec3 color = ground * (sun * diffuse * 3.1 * shade + vec3(0.10, 0.17, 0.30) * twilight * 0.30);

    // Sun glitter: a tight core on smooth water inside a wide, faint sheen on waves.
    vec3 halfway = normalize(key + view);
    float nh = max(dot(n, halfway), 0.0);
    vec3 glitter = vec3(1.0, 0.95, 0.86) * pow(nh, 420.0) * 0.34 + vec3(0.42, 0.68, 1.0) * pow(nh, 40.0) * 0.045;
    color += sun * glitter * (1.0 - land) * shade * (1.0 - 0.85 * uForceDay) * (1.0 - uForceNight);

    // City lights come up through civil twilight. Dense centres turn whiter, suburbs stay amber.
    float lamps = texture2D(uNight, vUv).r;
    float dark = 1.0 - smoothstep(-0.16, 0.015, mu);
    vec3 lampColor = mix(vec3(1.0, 0.50, 0.17), vec3(1.0, 0.82, 0.55), smoothstep(0.15, 0.85, lamps));
    color += lampColor * (pow(lamps, 1.7) * 1.35 + lamps * 0.05) * dark * (1.0 - 0.6 * smoothstep(0.1, 0.8, cloud)) * (0.35 + 0.65 * smoothstep(0.0, 0.5, facing));
    // Moonlight and airglow keep the night side a place instead of a cut-out.
    color += (ground * vec3(0.034, 0.052, 0.098) + vec3(0.0010, 0.0024, 0.0062)) * dark;

    // Scientific graticule: 15 degree grid, barely visible, fading at the poles.
    float lat = (vUv.y - 0.5) * 180.0;
    float lon = (vUv.x - 0.5) * 360.0;
    float grid = max(gridLine(lat, 15.0), gridLine(lon, 15.0) * step(abs(lat), 74.0));
    color += vec3(0.42, 0.66, 0.9) * grid * (0.010 + 0.022 * uLayerMix) * smoothstep(0.05, 0.4, facing);

    // Global data layer: real light would hide half of it, so it is shaded only gently.
    vec4 data = texture2D(uLayer, vUv);
    float coast = 1.0 - abs(land * 2.0 - 1.0);
    float slope = 1.0 + (1.5 * uLayerDim) * (dot(bumped, normalize(view + north * 0.6 - east * 0.6)) - dot(n, normalize(view + north * 0.6 - east * 0.6)));
    float level = mix(mix(0.16, 0.36, uLayerDim), 0.72, smoothstep(-0.12, 0.25, mu)) * slope;
    vec3 quiet = mix(vec3(dot(color, vec3(0.3, 0.55, 0.15))), color, 0.45) * 0.55 + vec3(0.002, 0.004, 0.009);
    vec3 mapped = mix(mix(color, quiet, uLayerDim), data.rgb * level, data.a) + vec3(0.75, 0.86, 1.0) * coast * 0.09 * uLayerDim;
    color = mix(color, mapped, uLayerMix);

    // Air between the camera and the ground: a longer path towards the limb, lit by the same sun.
    float path = 1.0 / (facing + 0.13) - 0.75;
    vec3 veil = 1.0 - exp(-BETA * path * 0.52);
    vec3 airlight = sunlight(mu + 0.10) * 1.35 + vec3(0.03, 0.05, 0.10) * twilight;
    color = color * (1.0 - veil * 0.85) + veil * airlight * vec3(0.52, 0.80, 1.0) * (1.0 - 0.35 * uLayerMix * uLayerDim);
    color += mix(vec3(0.05, 0.09, 0.18), uAmbient, 0.12) * pow(1.0 - facing, 5.0) * 0.05;

    gl_FragColor = vec4(film(color) * uReveal, 1.0);
    #include <colorspace_fragment>
    gl_FragColor.rgb += grain(gl_FragCoord.xy) / 190.0; // hides 8-bit banding on the dark side
  }`;

const CLOUDS = /* glsl */ `
  uniform sampler2D uClouds;
  uniform vec3 uSun;
  uniform float uForceDay, uForceNight, uCloudOn, uCloudShift, uReveal;
  varying vec2 vUv;
  varying vec3 vN, vW;
  ${LIGHT}
  void main() {
    vec3 n = normalize(vN);
    vec3 view = normalize(cameraPosition - vW);
    vec2 uv = vUv + vec2(uCloudShift, 0.0);
    float c = texture2D(uClouds, uv).r;
    if (c * uCloudOn < 0.02) discard;
    vec3 key = normalize(mix(uSun, view + vec3(0.0, 0.35, 0.0), uForceDay));
    float mu = mix(mix(dot(n, uSun), 0.3 + 0.7 * dot(n, key), uForceDay), -0.7, uForceNight);

    // Relief: a cloud is darker where a denser one stands between it and the sun.
    vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), n) + vec3(1e-5));
    vec2 toSun = vec2(dot(key, east) / max(0.2, sqrt(1.0 - n.y * n.y)) * 0.5, dot(key, cross(n, east)));
    float ahead = texture2D(uClouds, uv + toSun * 0.0042).r;
    float relief = clamp(1.0 - (ahead - c) * 1.7, 0.5, 1.25);

    float facing = max(dot(n, view), 0.0);
    vec3 color = sunlight(mu + 0.03) * (0.25 + 0.75 * max(mu, 0.0)) * relief * 1.5;
    color += vec3(0.09, 0.14, 0.24) * smoothstep(-0.22, 0.15, mu) * 0.55 + vec3(0.0035, 0.006, 0.012);
    float body = smoothstep(0.03, 0.92, c);
    float dark = 1.0 - smoothstep(-0.2, 0.04, mu);
    float alpha = body * mix(0.86, 0.42, dark) * smoothstep(0.0, 0.22, facing);
    gl_FragColor = vec4(film(color), alpha * uCloudOn * uReveal);
    #include <colorspace_fragment>
  }`;

/**
 * The thin shell outside the limb, integrated along the view ray: density falls exponentially with
 * height, each sample is lit through its own air path and sits in the planet's shadow at night.
 */
const HALO = /* glsl */ `
  uniform vec3 uSun, uAmbient;
  uniform float uRadius, uForceDay, uForceNight, uReveal;
  varying vec3 vW;
  ${LIGHT}
  const float TOP = ${SHELL.toFixed(3)};
  void main() {
    vec3 ro = cameraPosition / uRadius;
    vec3 rd = normalize(vW - cameraPosition);
    float b = dot(ro, rd);
    float d2 = dot(ro, ro) - b * b;
    float half_ = sqrt(max(TOP * TOP - d2, 0.0));
    float stepSize = 2.0 * half_ / 10.0;
    vec3 sunDir = normalize(mix(uSun, -rd, uForceDay));
    float angle = dot(rd, sunDir);
    float rayleigh = 0.75 * (1.0 + angle * angle);
    float mie = 0.09 / pow(1.21 - 0.9 * 2.0 * 0.58 * angle, 1.5);
    vec3 sum = vec3(0.0);
    float depth = 0.0;
    for (int i = 0; i < 10; i++) {
      vec3 p = ro + rd * (-b - half_ + (float(i) + 0.5) * stepSize);
      float r = length(p);
      float density = exp(-max(r - 1.0, 0.0) / 0.0066) * stepSize * 9.0;
      depth += density;
      float mu = mix(dot(p / r, sunDir), 0.55, uForceDay);
      sum += density * sunlight(mu + 0.05) * exp(-BETA * depth * 1.6);
    }
    vec3 color = sum * (BETA * vec3(3.4, 4.6, 5.4) * rayleigh + vec3(1.0, 0.86, 0.72) * mie * 0.35 * (1.0 - uForceDay)) * (1.0 - uForceNight);
    // Airglow: the faint line that still outlines the night side in photographs from orbit.
    color += mix(vec3(0.10, 0.22, 0.42), uAmbient, 0.15) * depth * 0.018;
    color *= smoothstep(TOP, TOP - 0.02, sqrt(d2));
    gl_FragColor = vec4(film(color) * uReveal, 1.0);
    #include <colorspace_fragment>
  }`;

export function createEarthMaterials(radius) {
  // One uniform set shared by every layer: update once, all layers follow.
  const uniforms = {
    uDay: { value: null },
    uNight: { value: null },
    uRelief: { value: null },
    uClouds: { value: null },
    uSun: { value: new Vector3(1, 0, 0) },
    uAmbient: { value: new Color('#56b8ff') },
    uTexel: { value: new Vector2(1 / 2048, 1 / 1024) },
    uForceDay: { value: 0 },
    uForceNight: { value: 0 },
    uCloudOn: { value: 1 },
    uCloudShift: { value: 0 },
    uRadius: { value: radius },
    uLayer: { value: null },
    uLayerMix: { value: 0 },
    uLayerDim: { value: 1 },
    uTime: { value: 0 },
    uWindFlow: { value: 1 },
    uReveal: { value: 0 }
  };
  const make = (fragmentShader, extra) => new ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, ...extra });
  return {
    uniforms,
    surface: make(SURFACE),
    clouds: make(CLOUDS, { transparent: true, depthWrite: false }),
    halo: make(HALO, { ...GLOW, side: BackSide })
  };
}

/** Thin vertical light above the selected city, fading out with height. */
export function createBeamMaterial() {
  return new ShaderMaterial({
    uniforms: { uColor: { value: new Color('#ffffff') }, uGrow: { value: 0 } },
    vertexShader: /* glsl */ `
      varying float vH;
      uniform float uGrow;
      void main() {
        vH = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x, position.y * uGrow, position.z, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vH;
      void main() {
        gl_FragColor = vec4(mix(vec3(1.0), uColor, smoothstep(0.0, 0.35, vH)), pow(1.0 - vH, 2.2) * 0.6);
        #include <colorspace_fragment>
      }`,
    ...GLOW,
    side: DoubleSide
  });
}
