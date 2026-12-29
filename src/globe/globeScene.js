import Globe from 'globe.gl';
import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, NoColorSpace, Points, RedFormat, RepeatWrapping, RGBAFormat, ShaderMaterial, SphereGeometry, SRGBColorSpace, Texture, TextureLoader, Vector3 } from 'three';
import { createCameraRig } from './cameraRig.js';
import { createBeamMaterial, createEarthMaterials, SHELL } from './earthMaterial.js';
import { paintLayer } from './layerStyles.js';
import { createMarkerElement, updateMarkerElement } from './markers.js';
import { createWindLines } from './windField.js';
import { addTask, animate } from '../app/ticker.js';
import { subsolarPoint } from '../utils/solar.js';

const RADIUS = 100;
const FOV_TAN = Math.tan((25 * Math.PI) / 180); // globe.gl's camera uses a 50 degree vertical fov
const textureUrl = (name) => `${import.meta.env.BASE_URL}textures/${name}`;
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * The WebGL planet. Knows nothing about the store: main.js feeds it through the returned methods.
 * @param {HTMLElement} host
 * @param {{ lowPower: boolean, motion: boolean, start: {latitude:number, longitude:number}, onPick: Function, onSelect: Function, onLost: Function, onUserMove: Function }} options
 */
export async function createGlobeScene(host, { lowPower, motion, start, onPick, onSelect, onLost, onUserMove }) {
  const { uniforms, surface, clouds, halo } = createEarthMaterials(RADIUS);
  const coarse = matchMedia('(pointer: coarse)').matches;

  const globe = new Globe(host, {
    animateIn: false,
    waitForGlobeReady: false,
    rendererConfig: { antialias: !lowPower, alpha: true, powerPreference: 'high-performance' }
  })
    .backgroundColor('rgba(0,0,0,0)')
    .showAtmosphere(false)
    .showGraticules(false)
    .globeCurvatureResolution(lowPower ? 3 : 2)
    .globeMaterial(surface);

  const renderer = globe.renderer();
  const canvas = renderer.domElement;
  const scene = globe.scene();
  const camera = globe.camera();
  const controls = globe.controls();
  const blank = new DataTexture(new Uint8Array(4), 1, 1);
  blank.needsUpdate = true;
  uniforms.uLayer.value = blank; // the shader always has something to sample
  camera.near = 1; // globe.gl's 0.05 wastes depth precision and lets thin layers flicker
  camera.updateProjectionMatrix();
  scene.children.filter((o) => o.isLight).forEach((l) => scene.remove(l)); // shaders do the lighting

  let maxRatio = lowPower ? 1.25 : coarse ? 1.5 : 1.75;
  const applyRatio = () => renderer.setPixelRatio(Math.min(devicePixelRatio || 1, maxRatio));
  applyRatio();

  /* ---------- layers ---------- */
  const passive = (mesh) => Object.assign(mesh, { raycast: () => {} });
  const segments = lowPower ? 64 : 96;
  const cloudMesh = passive(new Mesh(new SphereGeometry(RADIUS * 1.004, segments, segments), clouds));
  cloudMesh.rotation.y = -Math.PI / 2; // same orientation three-globe gives its sphere
  const haloMesh = passive(new Mesh(new SphereGeometry(RADIUS * SHELL, 128, 96), halo));
  const stars = passive(createStars(lowPower ? 900 : 2200));
  const beamMaterial = createBeamMaterial();
  const beamGeometry = new CylinderGeometry(0.05, 0.16, 1, 8, 1, true).translate(0, 0.5, 0);
  const beam = passive(new Mesh(beamGeometry, beamMaterial));
  beam.scale.set(1, 13, 1);
  beam.visible = false;
  scene.add(stars, haloMesh, cloudMesh, beam);

  /* ---------- textures: small set first, sharper set afterwards ---------- */
  const loader = new TextureLoader();
  /** Decoded off the main thread where possible. Masks use one channel: a quarter of the GPU memory. */
  const load = async (name, colour = false) => {
    let t;
    try {
      const response = await fetch(textureUrl(name));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      t = new Texture(await createImageBitmap(await response.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
      t.flipY = false; // the bitmap is already turned
    } catch {
      t = await loader.loadAsync(textureUrl(name));
    }
    t.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
    if (!colour) t.format = RedFormat;
    t.wrapS = RepeatWrapping;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    t.needsUpdate = true;
    return t;
  };
  const [day, night, relief, cloudMap] = await Promise.all([load('earth-day-2k.webp', true), load('earth-night-2k.webp'), load('earth-relief.webp'), load('earth-clouds.webp')]);
  uniforms.uDay.value = day;
  uniforms.uNight.value = night;
  uniforms.uRelief.value = relief;
  uniforms.uClouds.value = cloudMap;

  let disposed = false;
  // Without motion the picture stands still, so frames are drawn only for a while after a change.
  let busyUntil = Infinity;
  const wake = (ms = 1500) => (busyUntil = performance.now() + ms);
  const sharpen = async () => {
    if (lowPower || coarse || renderer.capabilities.maxTextureSize < 4096) return;
    try {
      const [d, n] = await Promise.all([load('earth-day-4k.webp', true), load('earth-night-4k.webp')]);
      if (disposed) return [d, n].forEach((t) => t.dispose());
      [d, n].forEach((t) => renderer.initTexture(t)); // upload before the swap, not during a flight
      uniforms.uDay.value = d;
      uniforms.uNight.value = n;
      day.dispose();
      night.dispose();
      wake();
    } catch {
      /* the 2k textures are already on screen */
    }
  };
  setTimeout(sharpen, 2500);

  /* ---------- sun ---------- */
  const sunTarget = new Vector3();
  const updateSun = () => {
    const p = subsolarPoint();
    const { x, y, z } = globe.getCoords(p.latitude, p.longitude, 0);
    sunTarget.set(x, y, z).normalize();
    uniforms.uSun.value.copy(sunTarget);
    wake();
  };
  updateSun();
  const sunTimer = setInterval(updateSun, 60000);

  /* ---------- camera ---------- */
  let layout = { width: 1, height: 1, x: 0, y: 0, radius: 1 };
  let home = 2.4;
  let motionOn = motion;
  let rotateOn = false;
  let holdUntil = 0;
  let spin = 0; // current rotation speed, eased towards its target

  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.zoomToCursor = false;
  controls.minDistance = RADIUS * 1.35;
  controls.maxDistance = RADIUS * 7;

  const rig = createCameraRig({ read: () => globe.pointOfView(), write: (pov) => globe.pointOfView(pov), limits: [0.38, 5.8] });

  /** Camera altitude at which the planet's limb is `radius` CSS pixels from its centre. */
  const altitudeFor = (radius, height) => 1 / Math.sin(Math.atan((radius / (height / 2)) * FOV_TAN)) - 1;

  function resize(next) {
    const first = layout.width === 1;
    if (!first && ['width', 'height', 'x', 'y', 'radius'].every((k) => Math.abs(layout[k] - next[k]) < 0.5)) return;
    const ratio = first ? 1 : globe.pointOfView().altitude / home;
    const flying = rig.flying;
    layout = next;
    applyRatio();
    globe.width(next.width).height(next.height).globeOffset([next.x - next.width / 2, next.y - next.height / 2]);
    home = Math.max(0.6, altitudeFor(next.radius, next.height));
    if (first) rig.jump({ lat: start.latitude * 0.6, lng: start.longitude - 46, altitude: home * (motionOn ? 1.5 : 1) });
    else if (!flying) rig.jump({ altitude: home * ratio });
  }

  /** Cinematic approach: rise, turn the short way round, then descend towards the city. */
  function flyTo({ latitude, longitude }, { zoom = coarse ? 0.9 : 0.84, ms } = {}) {
    // Keep the city slightly above the centre so its label and beam have room.
    const lat = Math.max(-72, Math.min(72, latitude - Math.sign(latitude) * 6));
    const pov = { lat, lng: longitude, altitude: home * zoom };
    holdUntil = performance.now() + 25000;
    if (motionOn) rig.flyTo(pov, { ms, lift: 0.38 });
    else rig.jump(pov);
  }

  function zoomBy(factor) {
    holdUntil = Math.max(holdUntil, performance.now() + 9000);
    if (motionOn) rig.zoomTo(factor);
    else rig.jump({ altitude: Math.max(0.38, Math.min(5.8, globe.pointOfView().altitude * factor)) });
  }

  const steerRotation = (dt) => {
    const wanted = rotateOn && motionOn && !rig.active && performance.now() > holdUntil ? 0.3 : 0;
    // Starts over about two seconds; stops faster, because stopping answers a visitor.
    spin += (wanted - spin) * (1 - Math.exp(-dt / (wanted ? 1400 : 260)));
    controls.autoRotate = spin > 0.004;
    controls.autoRotateSpeed = spin;
  };
  controls.addEventListener('start', () => {
    rig.release();
    holdUntil = Infinity;
    spin = 0;
    onUserMove?.();
  });
  controls.addEventListener('end', () => {
    holdUntil = performance.now() + 9000;
  });

  // In the stacked (scrolling) layout a vertical swipe or a plain wheel must scroll the page.
  let pageScrolls = false;
  const onWheel = (e) => {
    e.stopPropagation();
    if (pageScrolls && !e.ctrlKey) return;
    // OrbitControls zooms in steps; the rig turns the same input into one glide.
    e.preventDefault();
    const pixels = e.deltaY * (e.deltaMode === 1 ? 32 : 1);
    zoomBy(Math.exp(Math.max(-240, Math.min(240, pixels)) * (e.ctrlKey ? 0.006 : 0.0013)));
  };
  host.addEventListener('wheel', onWheel, { capture: true, passive: false });
  const onPointer = () => wake();
  ['pointerdown', 'pointermove', 'pointerup'].forEach((type) => host.addEventListener(type, onPointer, { capture: true, passive: true }));

  // City dots lie close together on a small globe. A drag that starts on one still turns the planet:
  // once the finger has moved, the canvas takes the pointer over. A plain tap stays a tap.
  let held = null;
  let handedOver = null;
  const onHold = (e) => {
    held = e.target.closest?.('.marker') ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
  };
  const onHeldMove = (e) => {
    if (held?.id !== e.pointerId || !(e.buttons & 1) || Math.hypot(e.clientX - held.x, e.clientY - held.y) < 6) return;
    held = null;
    handedOver = e.pointerId;
    const { pointerId, pointerType, isPrimary, clientX, clientY, buttons } = e;
    canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId, pointerType, isPrimary, clientX, clientY, buttons, button: 0, bubbles: true }));
  };
  // When the browser takes the finger for scrolling, the end is reported to the dot. The controls must
  // hear of it too, or they would count that finger as still down.
  const onHeldEnd = (e) => {
    if (handedOver !== e.pointerId) return;
    handedOver = null;
    if (e.target !== canvas) canvas.dispatchEvent(new PointerEvent(e.type, { pointerId: e.pointerId, pointerType: e.pointerType }));
  };
  ['pointerup', 'pointercancel'].forEach((type) => host.addEventListener(type, onHeldEnd, true));
  host.addEventListener('pointerdown', onHold, true);
  host.addEventListener('pointermove', onHeldMove, true);

  /* ---------- markers, rings, arcs ---------- */
  let markers = [];
  let accent = '#56b8ff';
  globe
    .htmlLat((m) => m.city.latitude)
    .htmlLng((m) => m.city.longitude)
    .htmlAltitude(0.004)
    .htmlTransitionDuration(0)
    .htmlElement((m) => (m.node = createMarkerElement(m, onSelect)))
    .htmlElementVisibilityModifier((node, visible) => {
      node.classList.toggle('is-hidden', !visible);
      node.tabIndex = visible ? 0 : -1;
    })
    .ringLat((m) => m.city.latitude)
    .ringLng((m) => m.city.longitude)
    .ringAltitude(0.009)
    .ringColor((m) => (t) => fade(m.color ?? accent, (1 - t) ** 1.6 * 0.5))
    .ringMaxRadius(3)
    .ringPropagationSpeed(0.9)
    .ringRepeatPeriod(3300)
    .arcStartLat((a) => a.from.latitude)
    .arcStartLng((a) => a.from.longitude)
    .arcEndLat((a) => a.to.latitude)
    .arcEndLng((a) => a.to.longitude)
    .arcColor((a) => a.colors)
    .arcStroke(0.32)
    .arcAltitudeAutoScale(0.38)
    .arcDashLength(0.55)
    .arcDashGap(0.12)
    .arcDashAnimateTime(() => (motionOn ? 5200 : 0))
    .arcsTransitionDuration(motion ? 900 : 0)
    .onGlobeClick(({ lat, lng }, e) => {
      // Globe.gl also reports clicks on the city dots above the planet; those select the city itself.
      if (!e?.target?.closest?.('.marker')) onPick({ latitude: lat, longitude: lng });
    });

  function setMarkers(next) {
    const known = new Map(markers.map((m) => [m.key, m]));
    markers = next.map((m) => {
      const old = known.get(m.key);
      if (!old) return m;
      Object.assign(old, m);
      if (old.node) updateMarkerElement(old.node, old);
      return old;
    });
    globe.htmlElementsData(markers);
    updateRings();
    const main = markers.find((m) => m.role === 'selected');
    beam.visible = Boolean(main);
    if (main && beam.userData.key !== main.key) raiseBeam(main);
  }

  const updateRings = () => globe.ringsData(motionOn ? markers.filter((m) => m.role !== 'dot') : []);

  function raiseBeam(marker) {
    beam.userData.key = marker.key;
    const { x, y, z } = globe.getCoords(marker.city.latitude, marker.city.longitude, 0);
    beam.position.set(x, y, z);
    beam.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), beam.position.clone().normalize());
    const grow = beamMaterial.uniforms.uGrow;
    if (!motionOn) grow.value = 1;
    else {
      grow.value = 0;
      setTimeout(() => animate(1100, (t) => (grow.value = 1 - (1 - t) ** 3)), 1500);
    }
  }

  /* ---------- global data layer ---------- */
  let wind = null;
  let layerTicket = 0;
  let decorativeClouds = true;
  const dropWind = () => {
    if (!wind) return;
    scene.remove(wind);
    wind.geometry.dispose();
    wind.material.dispose();
    wind = null;
  };
  const dropLayer = () => {
    dropWind();
    if (uniforms.uLayer.value !== blank) uniforms.uLayer.value.dispose();
    uniforms.uLayer.value = blank;
  };
  // Invented clouds must not mix with measured or modelled fields, so they leave while one is shown.
  const syncClouds = (layered) => tween(uniforms.uCloudOn, decorativeClouds && !layered ? 1 : 0);

  /** @param {object|null} field a result of fetchLayer */
  function setLayer(field) {
    const ticket = ++layerTicket;
    syncClouds(Boolean(field));
    const show = () => {
      if (ticket !== layerTicket || disposed) return;
      dropLayer();
      if (!field) return;
      const texture = new DataTexture(paintLayer(field), field.width, field.height, RGBAFormat);
      Object.assign(texture, { colorSpace: SRGBColorSpace, wrapS: RepeatWrapping, minFilter: LinearFilter, magFilter: LinearFilter, needsUpdate: true });
      uniforms.uLayer.value = texture;
      uniforms.uLayerDim.value = field.layer === 'cloud' ? 0.1 : 1; // clouds lie above the terrain, maps lie on it
      if (field.layer === 'wind') scene.add((wind = createWindLines(field, RADIUS, uniforms, lowPower ? 1500 : coarse ? 2400 : 4200)));
      tween(uniforms.uLayerMix, 1);
    };
    if (uniforms.uLayerMix.value < 0.01) show();
    else tween(uniforms.uLayerMix, 0, 380, show);
  }

  /* ---------- per-frame work and adaptive quality ---------- */
  let slow = 0;
  let shift = 0;
  const stopFrame = addTask((dt) => {
    rig.step(dt);
    steerRotation(dt);
    if (motionOn) {
      shift += dt * 0.0000008;
      uniforms.uCloudShift.value = shift;
      if (wind) uniforms.uTime.value = (uniforms.uTime.value + dt / 1000) % 3600;
    }
    if (rig.active) wake();
    pauseWhenIdle();
    // Persistently long frames lower the render resolution once or twice instead of stuttering on.
    slow = dt > 30 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 90 && maxRatio > 0.85) {
      maxRatio = Math.max(0.8, Math.min(maxRatio, devicePixelRatio) * 0.75);
      slow = 0;
      applyRatio();
      globe.width(layout.width);
    }
  });

  /* ---------- lifecycle ---------- */
  let lostTimer = 0;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lostTimer = setTimeout(onLost, 4000); // give the browser a chance to restore it first
  });
  canvas.addEventListener('webglcontextrestored', () => clearTimeout(lostTimer));
  // No frames for a hidden tab, and none for a planet that has been scrolled off a phone screen.
  let onScreen = true;
  let paused = false;
  const pauseWhenIdle = () => {
    const stop = document.hidden || !onScreen || (!motionOn && performance.now() > busyUntil);
    if (stop === paused) return;
    paused = stop;
    if (stop) globe.pauseAnimation();
    else globe.resumeAnimation();
  };
  document.addEventListener('visibilitychange', pauseWhenIdle);
  const screenWatcher = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    pauseWhenIdle();
  });
  screenWatcher.observe(host);

  const running = new Map();
  function tween(uniform, to, ms = 700, done) {
    running.get(uniform)?.(); // a newer change replaces the older one
    running.delete(uniform);
    const from = uniform.value;
    if (motionOn) running.set(uniform, animate(ms, (t) => (uniform.value = from + (to - from) * ease(t)), done));
    else {
      uniform.value = to;
      done?.();
    }
  }

  const api = {
    kind: '3d',
    resize,
    reveal: () => tween(uniforms.uReveal, 1, 1400),
    flyTo,
    zoomBy,
    reset(city) {
      flyTo(city, { zoom: 1 });
    },
    setMarkers,
    setArcs(arcs) {
      globe.arcsData(arcs);
    },
    setRotate(on) {
      rotateOn = on;
      holdUntil = 0;
    },
    setMotion(on) {
      motionOn = on;
      uniforms.uWindFlow.value = on ? 1 : 0;
      updateRings();
    },
    setAccent(color) {
      accent = color;
      const target = new Color(color);
      const from = uniforms.uAmbient.value.clone();
      beamMaterial.uniforms.uColor.value.copy(target);
      if (motionOn) animate(800, (t) => uniforms.uAmbient.value.lerpColors(from, target, t));
      else uniforms.uAmbient.value.copy(target);
    },
    setLight(mode) {
      tween(uniforms.uForceDay, mode === 'day' ? 1 : 0);
      tween(uniforms.uForceNight, mode === 'night' ? 1 : 0);
    },
    setClouds(on) {
      decorativeClouds = on;
      syncClouds(uniforms.uLayer.value !== blank);
    },
    setLayer,
    setPageScrolls(on) {
      pageScrolls = on;
      canvas.style.touchAction = on ? 'pan-y' : 'none';
    },
    destroy() {
      disposed = true;
      clearInterval(sunTimer);
      clearTimeout(lostTimer);
      running.forEach((stop) => stop());
      screenWatcher.disconnect();
      dropLayer();
      blank.dispose();
      stopFrame();
      document.removeEventListener('visibilitychange', pauseWhenIdle);
      ['pointerdown', 'pointermove', 'pointerup'].forEach((type) => host.removeEventListener(type, onPointer, { capture: true }));
      ['pointerup', 'pointercancel'].forEach((type) => host.removeEventListener(type, onHeldEnd, true));
      host.removeEventListener('pointerdown', onHold, true);
      host.removeEventListener('pointermove', onHeldMove, true);
      host.removeEventListener('wheel', onWheel, { capture: true });
      ['uDay', 'uNight', 'uRelief', 'uClouds'].forEach((k) => uniforms[k].value?.dispose());
      [cloudMesh, haloMesh, stars, beam].forEach((m) => {
        m.geometry.dispose();
        m.material.dispose();
        scene.remove(m);
      });
      surface.dispose();
      globe._destructor();
      renderer.dispose();
      host.replaceChildren();
    }
  };
  // Every call from outside may change the picture.
  for (const [name, run] of Object.entries(api)) {
    if (typeof run !== 'function' || name === 'destroy') continue;
    api[name] = (...args) => {
      wake();
      return run.apply(api, args);
    };
  }
  return api;
}

const fade = (color, alpha) => {
  const hex = new Color(color).getHex(); // getHex converts back to sRGB
  return `rgba(${hex >> 16},${(hex >> 8) & 255},${hex & 255},${alpha})`;
};

/** Star field with a realistic brightness distribution: many faint points, very few bright ones. */
function createStars(count) {
  const position = new Float32Array(count * 3);
  const look = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const z = Math.random() * 2 - 1;
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(1 - z * z);
    position.set([r * Math.cos(a) * 6000, z * 6000, r * Math.sin(a) * 6000], i * 3);
    look.set([Math.random() ** 7, Math.random()], i * 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('look', new BufferAttribute(look, 2));
  const material = new ShaderMaterial({
    vertexShader: /* glsl */ `
      attribute vec2 look;
      varying vec3 vColor;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = 1.3 + look.x * 2.4;
        vColor = mix(vec3(0.72, 0.83, 1.0), vec3(1.0, 0.88, 0.74), look.y) * (0.16 + look.x * 0.85);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(vColor, smoothstep(0.5, 0.12, d));
      }`,
    transparent: true,
    depthWrite: false
  });
  return new Points(geometry, material);
}
