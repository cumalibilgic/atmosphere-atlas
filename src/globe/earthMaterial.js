import { BackSide, Color, CustomBlending, DoubleSide, OneFactor, ShaderMaterial, SrcAlphaFactor, Vector2, Vector3, ZeroFactor } from 'three';

/**
 * Adds light without touching the canvas alpha channel. The canvas is transparent, so ordinary
 * additive blending would paint an opaque black disc over the page background.
 */
const GLOW = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor };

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

const SURFACE = /* glsl */ `
  uniform sampler2D uDay, uNight, uRelief, uClouds;
  uniform vec3 uSun, uAmbient;
  uniform vec2 uTexel;
  uniform float uForceDay, uForceNight, uCloudOn, uCloudShift, uReveal;
  varying vec2 vUv;
  varying vec3 vN, vW;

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
    vec3 bumped = normalize(n - (east * dx + north * dy) * 2.6 * land);

    float sunGeo = dot(n, uSun);
    float dayAmount = smoothstep(-0.14, 0.16, sunGeo);
    dayAmount = mix(mix(dayAmount, 1.0, uForceDay), 0.0, uForceNight);

    vec3 day = texture2D(uDay, vUv).rgb;
    // Pull the very dark Blue Marble oceans up a little so they read as water, not as a hole.
    day = mix(day * 1.12 + vec3(0.006, 0.022, 0.045), day * 1.18, land);
    vec3 key = normalize(mix(uSun, view + vec3(0.0, 0.35, 0.0), uForceDay));
    float diffuse = max(dot(bumped, key), 0.0);
    float cloud = texture2D(uClouds, vUv + vec2(uCloudShift + 0.0016, 0.0012)).r * uCloudOn;
    float light = (0.10 + 1.18 * pow(diffuse, 0.82)) * (1.0 - 0.42 * cloud);
    // Longer path through the air near the terminator: warmer light.
    vec3 sunTint = mix(vec3(1.0, 0.58, 0.34), vec3(1.0, 0.985, 0.955), smoothstep(0.0, 0.34, mix(sunGeo, 1.0, uForceDay)));
    vec3 lit = day * light * sunTint;

    vec3 halfway = normalize(key + view);
    float glint = pow(max(dot(n, halfway), 0.0), 110.0) * (1.0 - land) * 0.15 * (1.0 - cloud) * (1.0 - 0.8 * uForceDay);
    lit += vec3(1.0, 0.86, 0.66) * glint;

    float lamps = texture2D(uNight, vUv).r;
    vec3 night = day * vec3(0.055, 0.085, 0.16) + vec3(0.0025, 0.005, 0.012);
    night += vec3(1.0, 0.71, 0.38) * (lamps * 1.5 + pow(lamps, 3.0) * 1.2) * (1.0 - 0.45 * cloud);

    vec3 color = mix(night, lit, dayAmount);

    // Scientific graticule: 15 degree grid, barely visible, fading at the poles.
    float lat = (vUv.y - 0.5) * 180.0;
    float lon = (vUv.x - 0.5) * 360.0;
    float grid = max(gridLine(lat, 15.0), gridLine(lon, 15.0) * step(abs(lat), 74.0));
    float equator = 1.0 - smoothstep(0.0, 1.3, abs(lat) / fwidth(lat));
    color += vec3(0.42, 0.66, 0.9) * (grid * 0.035 + equator * 0.05);

    // Air seen edge-on scatters blue on the day side, and orange along the terminator.
    float rim = pow(1.0 - max(dot(n, view), 0.0), 3.2);
    float scatter = mix(smoothstep(-0.32, 0.45, sunGeo), 0.8, uForceDay) * (1.0 - 0.9 * uForceNight);
    vec3 air = mix(vec3(0.85, 0.42, 0.24), vec3(0.24, 0.56, 1.0), smoothstep(-0.12, 0.24, mix(sunGeo, 1.0, uForceDay)));
    color += air * rim * (scatter * 0.72 + 0.05);
    color += uAmbient * rim * 0.10;

    gl_FragColor = vec4(color * uReveal, 1.0);
    #include <colorspace_fragment>
  }`;

const CLOUDS = /* glsl */ `
  uniform sampler2D uClouds;
  uniform vec3 uSun;
  uniform float uForceDay, uForceNight, uCloudOn, uCloudShift, uReveal;
  varying vec2 vUv;
  varying vec3 vN, vW;
  void main() {
    vec3 n = normalize(vN);
    float c = texture2D(uClouds, vUv + vec2(uCloudShift, 0.0)).r;
    float s = dot(n, uSun);
    float facing = max(dot(n, normalize(cameraPosition - vW)), 0.0);
    float day = mix(mix(smoothstep(-0.12, 0.3, s), 0.35 + 0.65 * facing, uForceDay), 0.0, uForceNight);
    vec3 tint = mix(vec3(1.0, 0.6, 0.42), vec3(1.0), smoothstep(0.0, 0.3, mix(s, 1.0, uForceDay)));
    vec3 color = tint * day * 0.95 + vec3(0.012, 0.02, 0.04);
    gl_FragColor = vec4(color, c * 0.8 * uCloudOn * uReveal * smoothstep(0.0, 0.25, facing));
    #include <colorspace_fragment>
  }`;

/**
 * Halo outside the limb. For each fragment we take the closest approach of the view ray to the
 * planet's centre: brightness decays exponentially with that height, like real air density.
 */
const HALO = /* glsl */ `
  uniform vec3 uSun, uAmbient;
  uniform float uRadius, uForceDay, uForceNight, uReveal;
  varying vec3 vW;
  void main() {
    vec3 rd = normalize(vW - cameraPosition);
    vec3 closest = cameraPosition + rd * dot(-cameraPosition, rd);
    float height = max(length(closest) / uRadius - 1.0, 0.0);
    float sun = dot(normalize(closest), uSun);
    float lit = mix(smoothstep(-0.38, 0.5, sun), 0.85, uForceDay) * (1.0 - 0.88 * uForceNight);
    float dense = exp(-height * 58.0);
    float thin = exp(-height * 15.0);
    vec3 blue = vec3(0.30, 0.62, 1.0);
    vec3 dusk = vec3(0.95, 0.48, 0.28);
    vec3 color = mix(dusk, blue, smoothstep(-0.16, 0.22, mix(sun, 1.0, uForceDay)));
    vec3 glow = color * dense * 0.85 * lit + mix(vec3(0.10, 0.30, 0.78), uAmbient, 0.22) * thin * 0.42 * (lit * 0.92 + 0.08);
    float edge = 1.0 - smoothstep(0.17, 0.235, height);
    gl_FragColor = vec4(glow * edge * uReveal, 1.0);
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
        gl_FragColor = vec4(mix(vec3(1.0), uColor, smoothstep(0.0, 0.35, vH)), pow(1.0 - vH, 1.7) * 0.95);
        #include <colorspace_fragment>
      }`,
    ...GLOW,
    side: DoubleSide
  });
}
