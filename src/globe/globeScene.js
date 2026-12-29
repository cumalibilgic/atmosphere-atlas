import Globe from 'globe.gl';
import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, NoColorSpace, Points, RepeatWrapping, ShaderMaterial, SphereGeometry, SRGBColorSpace, TextureLoader, Vector3 } from 'three';
import { createBeamMaterial, createEarthMaterials } from './earthMaterial.js';
import { createMarkerElement, updateMarkerElement } from './markers.js';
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
  camera.near = 1; // globe.gl's 0.05 wastes depth precision and lets thin layers flicker
  camera.updateProjectionMatrix();
  scene.children.filter((o) => o.isLight).forEach((l) => scene.remove(l)); // shaders do the lighting

  let maxRatio = lowPower ? 1.25 : coarse ? 1.5 : 1.75;
  const applyRatio = () => renderer.setPixelRatio(Math.min(devicePixelRatio || 1, maxRatio));
  applyRatio();

  /* ---------- layers ---------- */
  const passive = (mesh) => Object.assign(mesh, { raycast: () => {} });
  const segments = lowPower ? 64 : 96;
  const cloudMesh = passive(new Mesh(new SphereGeometry(RADIUS * 1.007, segments, segments), clouds));
  cloudMesh.rotation.y = -Math.PI / 2; // same orientation three-globe gives its sphere
  const haloMesh = passive(new Mesh(new SphereGeometry(RADIUS * 1.25, 64, 64), halo));
  const stars = passive(createStars(lowPower ? 900 : 2200));
  const beamMaterial = createBeamMaterial();
  const beamGeometry = new CylinderGeometry(0.1, 0.28, 1, 8, 1, true).translate(0, 0.5, 0);
  const beam = passive(new Mesh(beamGeometry, beamMaterial));
  beam.scale.set(1, 24, 1);
  beam.visible = false;
  scene.add(stars, haloMesh, cloudMesh, beam);

  /* ---------- textures: small set first, sharper set afterwards ---------- */
  const loader = new TextureLoader();
  const load = async (name, srgb = false) => {
    const t = await loader.loadAsync(textureUrl(name));
    t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
    t.wrapS = RepeatWrapping;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  };
  const [day, night, relief, cloudMap] = await Promise.all([load('earth-day-2k.webp', true), load('earth-night-2k.webp'), load('earth-relief.webp'), load('earth-clouds.webp')]);
  uniforms.uDay.value = day;
  uniforms.uNight.value = night;
  uniforms.uRelief.value = relief;
  uniforms.uClouds.value = cloudMap;

  let disposed = false;
  const sharpen = async () => {
    if (lowPower || coarse || renderer.capabilities.maxTextureSize < 4096) return;
    try {
      const [d, n] = await Promise.all([load('earth-day-4k.webp', true), load('earth-night-4k.webp')]);
      if (disposed) return [d, n].forEach((t) => t.dispose());
      uniforms.uDay.value = d;
      uniforms.uNight.value = n;
      day.dispose();
      night.dispose();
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
  };
  updateSun();
  const sunTimer = setInterval(updateSun, 60000);

  /* ---------- camera ---------- */
  let layout = { width: 1, height: 1, x: 0, y: 0, radius: 1 };
  let home = 2.4;
  let motionOn = motion;
  let rotateOn = false;
  let holdUntil = 0;
  let cancelFlight = null;

  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.zoomToCursor = false;
  controls.autoRotateSpeed = 0.32;
  controls.minDistance = RADIUS * 1.35;
  controls.maxDistance = RADIUS * 7;

  /** Camera altitude at which the planet's limb is `radius` CSS pixels from its centre. */
  const altitudeFor = (radius, height) => 1 / Math.sin(Math.atan((radius / (height / 2)) * FOV_TAN)) - 1;

  function resize(next) {
    const first = layout.width === 1;
    const ratio = first ? 1 : globe.pointOfView().altitude / home;
    layout = next;
    applyRatio();
    globe.width(next.width).height(next.height).globeOffset([next.x - next.width / 2, next.y - next.height / 2]);
    home = Math.max(0.6, altitudeFor(next.radius, next.height));
    const pov = first ? { lat: start.latitude * 0.6, lng: start.longitude - 38 } : globe.pointOfView();
    globe.pointOfView({ lat: pov.lat, lng: pov.lng, altitude: home * (first && motionOn ? 1.35 : ratio) });
  }

  /** Orbital move: shortest way round, easing out to a slightly higher orbit on long trips. */
  function flyTo({ latitude, longitude }, { zoom = 0.86, ms = 1400 } = {}) {
    cancelFlight?.();
    const from = globe.pointOfView();
    const dLng = ((((longitude - from.lng) % 360) + 540) % 360) - 180;
    // Keep the city slightly above the centre so its label and beam have room.
    const lat = Math.max(-72, Math.min(72, latitude - Math.sign(latitude) * 6));
    const dLat = lat - from.lat;
    const altitude = home * zoom;
    const lift = Math.min(0.55, Math.hypot(dLng, dLat) / 260) * home;
    holdUntil = performance.now() + 25000;
    syncRotation();
    if (!motionOn) {
      globe.pointOfView({ lat, lng: longitude, altitude });
      return;
    }
    cancelFlight = animate(
      ms,
      (t) => {
        const k = ease(t);
        globe.pointOfView({
          lat: from.lat + dLat * k,
          lng: from.lng + dLng * k,
          altitude: from.altitude + (altitude - from.altitude) * k + Math.sin(Math.PI * k) * lift
        });
      },
      () => (cancelFlight = null)
    );
  }

  function zoomBy(factor) {
    cancelFlight?.();
    const from = globe.pointOfView().altitude;
    const to = Math.max(0.36, Math.min(5.8, from * factor));
    if (!motionOn) return globe.pointOfView({ altitude: to });
    cancelFlight = animate(320, (t) => globe.pointOfView({ altitude: from + (to - from) * (1 - (1 - t) ** 3) }), () => (cancelFlight = null));
  }

  const syncRotation = () => {
    controls.autoRotate = rotateOn && motionOn && !cancelFlight && performance.now() > holdUntil;
  };
  const rotationTimer = setInterval(syncRotation, 1000);
  controls.addEventListener('start', () => {
    cancelFlight?.();
    cancelFlight = null;
    holdUntil = Infinity;
    syncRotation();
    onUserMove?.();
  });
  controls.addEventListener('end', () => {
    holdUntil = performance.now() + 9000;
  });

  // In the stacked (scrolling) layout a vertical swipe or a plain wheel must scroll the page.
  let pageScrolls = false;
  const onWheel = (e) => {
    if (pageScrolls && !e.ctrlKey) e.stopPropagation();
  };
  host.addEventListener('wheel', onWheel, { capture: true, passive: true });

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
    .ringColor((m) => (t) => fade(m.color ?? accent, (1 - t) ** 1.6 * 0.75))
    .ringMaxRadius(4.2)
    .ringPropagationSpeed(1.5)
    .ringRepeatPeriod(2100)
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
    .onGlobeClick(({ lat, lng }) => onPick({ latitude: lat, longitude: lng }));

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
      setTimeout(() => animate(900, (t) => (grow.value = 1 - (1 - t) ** 3)), 900);
    }
  }

  /* ---------- per-frame work and adaptive quality ---------- */
  let slow = 0;
  let shift = 0;
  const stopFrame = addTask((dt) => {
    if (motionOn) {
      shift += dt * 0.0000011;
      uniforms.uCloudShift.value = shift;
    }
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
  const onVisibility = () => (document.hidden ? globe.pauseAnimation() : globe.resumeAnimation());
  document.addEventListener('visibilitychange', onVisibility);

  const tween = (uniform, to, ms = 700) => {
    const from = uniform.value;
    if (motionOn) animate(ms, (t) => (uniform.value = from + (to - from) * ease(t)));
    else uniform.value = to;
  };

  return {
    kind: '3d',
    resize,
    reveal: () => tween(uniforms.uReveal, 1, 900),
    flyTo,
    zoomBy,
    reset(city) {
      flyTo(city, { zoom: 1, ms: 1000 });
    },
    setMarkers,
    setArcs(arcs) {
      globe.arcsData(arcs);
    },
    setRotate(on) {
      rotateOn = on;
      holdUntil = 0;
      syncRotation();
    },
    setMotion(on) {
      motionOn = on;
      updateRings();
      syncRotation();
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
    setClouds: (on) => tween(uniforms.uCloudOn, on ? 1 : 0),
    setPageScrolls(on) {
      pageScrolls = on;
      canvas.style.touchAction = on ? 'pan-y' : 'none';
    },
    destroy() {
      disposed = true;
      clearInterval(sunTimer);
      clearInterval(rotationTimer);
      clearTimeout(lostTimer);
      cancelFlight?.();
      stopFrame();
      document.removeEventListener('visibilitychange', onVisibility);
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
