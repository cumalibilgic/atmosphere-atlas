import { BufferAttribute, BufferGeometry, LineSegments, ShaderMaterial } from 'three';
import { sampleGrid } from '../api/gfs.js';

const RAD = Math.PI / 180;

/** Deterministic pseudo random numbers: the lines keep their places when the layer is reopened. */
const random = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

/**
 * Follows the wind from evenly spread starting points. The field belongs to one moment, so the
 * paths can be traced once and only a light runs along them on the GPU. No per-frame CPU work.
 */
export function traceWind(field, { lines, points = 26 }) {
  const next = random(7);
  const position = new Float32Array(lines * (points - 1) * 6);
  const look = new Float32Array(lines * (points - 1) * 6); // place on the line, phase, speed
  // Winds aloft are several times faster; shorter steps keep their lines about as long as at the surface.
  const reach = field.level && field.level !== 'surface' ? 0.009 : 0.022; // degrees per km/h
  let p = 0;
  let q = 0;
  for (let l = 0; l < lines; l++) {
    let latitude = Math.asin(next() * 1.98 - 0.99) / RAD;
    let longitude = next() * 360 - 180;
    const phase = next();
    let previous = null;
    for (let i = 0; i < points; i++) {
      const u = sampleGrid(field, field.data[0], latitude, longitude);
      const v = sampleGrid(field, field.data[1], latitude, longitude);
      const speed = Math.hypot(u, v);
      if (Number.isNaN(speed)) break; // the ground reaches above this level
      const k = Math.cos(latitude * RAD);
      const here = [k * Math.sin(longitude * RAD), Math.sin(latitude * RAD), k * Math.cos(longitude * RAD), i / (points - 1), phase, speed];
      if (previous) {
        for (const e of [previous, here]) {
          position.set(e.slice(0, 3), p);
          look.set(e.slice(3), q);
          p += 3;
          q += 3;
        }
      }
      previous = here;
      // Length grows with speed, within limits that keep gales readable, not tangled.
      latitude = Math.max(-88, Math.min(88, latitude + v * reach));
      longitude += (u * reach) / Math.max(0.08, k);
    }
  }
  return { position: position.subarray(0, p), look: look.subarray(0, q) };
}

export function createWindLines(field, radius, uniforms, lines) {
  const { position, look } = traceWind(field, { lines });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('look', new BufferAttribute(look, 3));
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 look;
      varying vec3 vLook;
      varying float vFacing;
      void main() {
        vec3 p = position * ${(radius * 1.004).toFixed(2)};
        vLook = look;
        vFacing = dot(normalize(position), normalize(cameraPosition - p));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uWindFlow, uLayerMix;
      varying vec3 vLook;
      varying float vFacing;
      void main() {
        // A comet runs along the line; without motion the whole line is drawn, thinning at its tail.
        float head = fract(uTime * (0.07 + min(vLook.z, 110.0) * 0.0016) + vLook.y) * 1.5;
        float behind = head - vLook.x;
        float comet = smoothstep(0.5, 0.0, behind) * step(0.0, behind);
        float shape = mix(vLook.x * vLook.x * 0.8, comet, uWindFlow);
        float ends = smoothstep(0.0, 0.08, vLook.x) * smoothstep(1.0, 0.9, vLook.x);
        float alpha = shape * ends * (0.22 + min(vLook.z / 60.0, 1.0) * 0.66) * smoothstep(0.02, 0.3, vFacing);
        gl_FragColor = vec4(vec3(0.93, 0.97, 1.0), alpha * uLayerMix);
      }`
  });
  const mesh = new LineSegments(geometry, material);
  mesh.raycast = () => {};
  mesh.frustumCulled = false;
  return mesh;
}
