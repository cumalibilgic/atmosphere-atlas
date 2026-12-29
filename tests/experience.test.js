import { describe, expect, it } from 'vitest';
import { moonPhase, sceneParams, windSlant } from '../src/effects/sceneParams.js';
import { createCameraRig, flightTime, shortWay } from '../src/globe/cameraRig.js';
import { MAX_HISTORY, sanitizeCityList } from '../src/state/storage.js';
import { analyseHours, tellStory, turkishLocative } from '../src/utils/story.js';
import { describeWeather } from '../src/utils/weatherCodes.js';
import { setLanguage } from '../src/utils/translations.js';

/* ---------- camera ---------- */
function makeRig(start = { lat: 0, lng: 0, altitude: 2 }) {
  const camera = { ...start };
  const path = [];
  const rig = createCameraRig({ read: () => camera, write: (p) => path.push({ ...Object.assign(camera, p) }), limits: [0.5, 4] });
  const run = (ms, dt = 16) => {
    for (let t = 0; t < ms && rig.active; t += dt) rig.step(dt);
  };
  return { rig, camera, path, run };
}
const speeds = (path) => path.slice(1).map((p, i) => p.lng - path[i].lng);

describe('camera rig', () => {
  it('takes the short way round', () => {
    expect(shortWay(170, -170)).toBe(20);
    expect(shortWay(-170, 170)).toBe(-20);
    expect(shortWay(530, 171)).toBe(1);
  });
  it('gives longer trips more time, within limits', () => {
    expect(flightTime(0)).toBe(1300);
    expect(flightTime(90)).toBeGreaterThan(flightTime(20));
    expect(flightTime(180)).toBeLessThanOrEqual(3400);
  });
  it('arrives exactly and then lets go', () => {
    const { rig, camera, run } = makeRig({ lat: 10, lng: 170, altitude: 2 });
    rig.flyTo({ lat: -20, lng: -170, altitude: 1.2 });
    run(9000);
    expect(rig.active).toBe(false);
    expect(camera.lat).toBeCloseTo(-20, 1);
    expect(camera.lng).toBeCloseTo(190, 1);
    expect(camera.altitude).toBeCloseTo(1.2, 2);
  });
  it('never jumps, not even when a new flight interrupts another', () => {
    const { rig, path, run } = makeRig();
    rig.flyTo({ lat: 0, lng: 120, altitude: 1.4 });
    run(900);
    rig.flyTo({ lat: 0, lng: -60, altitude: 1.4 });
    run(9000);
    const v = speeds(path);
    expect(Math.max(...v.map(Math.abs))).toBeLessThan(3.5);
    expect(Math.max(...v.slice(1).map((s, i) => Math.abs(s - v[i])))).toBeLessThan(0.45);
  });
  it('zooms within limits without touching the direction', () => {
    const { rig, camera, run } = makeRig();
    rig.zoomTo(0.01);
    camera.lng = 33; // the visitor drags at the same time
    run(4000);
    expect(camera.altitude).toBeCloseTo(0.5, 2);
    expect(camera.lng).toBe(33);
  });
  it('stops where it is when released', () => {
    const { rig, camera, path, run } = makeRig();
    rig.flyTo({ lat: 40, lng: 80, altitude: 1 });
    run(700);
    const at = { ...camera };
    rig.release();
    rig.step(16);
    expect(camera).toEqual(at);
    expect(path.at(-1)).toEqual(at);
  });
});

/* ---------- weather cinema ---------- */
describe('scene parameters', () => {
  const scene = (code, isDay, extra) => sceneParams({ look: describeWeather(code, isDay), ...extra });
  it('shows each kind of weather with its own means only', () => {
    expect(scene(0, true, { cloud: 0 })).toMatchObject({ sun: 1, moon: 0, stars: 0, rain: 0, snow: 0, storm: 0 });
    expect(scene(0, false, { cloud: 0 })).toMatchObject({ sun: 0, moon: 1, stars: 1 });
    expect(scene(75, true).snow).toBeGreaterThan(0.5);
    expect(scene(75, true).rain).toBe(0);
    expect(scene(45, true).fog).toBeGreaterThan(0.7);
    expect(scene(95, true)).toMatchObject({ storm: 1, dark: 1, sun: 0 });
    expect(scene(95, true).rain).toBeGreaterThanOrEqual(0.65);
  });
  it('lets measured rain strengthen the scene', () => {
    expect(scene(61, true, { precip: 6 }).rain).toBeGreaterThan(scene(61, true, { precip: 0 }).rain);
  });
  it('tilts rain with the wind and stays within bounds', () => {
    expect(windSlant(30, 270)).toBeGreaterThan(0); // from the west, towards the east
    expect(windSlant(30, 90)).toBeLessThan(0);
    expect(windSlant(500, 270)).toBe(0.65);
    expect(Math.abs(windSlant(null, null))).toBe(0);
  });
  it('knows the phase of the moon', () => {
    expect(moonPhase(Date.UTC(2024, 3, 8, 18, 21))).toSatisfy((p) => p < 0.03 || p > 0.97); // solar eclipse
    expect(Math.abs(moonPhase(Date.UTC(2025, 8, 7, 18, 9)) - 0.5)).toBeLessThan(0.03); // lunar eclipse
  });
});

/* ---------- weather story ---------- */
const day = Date.UTC(2026, 4, 10);
const forecast = (hour) => ({
  offset: 0,
  hours: Array.from({ length: 48 }, (_, i) => ({ time: day + i * 3600000, temp: 10 + (i % 24) / 2, code: 1, cloud: 10, pop: 0, wind: 10, ...hour(i) }))
});
const tell = (weather, lang = 'en', extra = {}) => {
  setLanguage(lang);
  return tellStory({ weather, city: { name: 'Paris' }, label: 'Paris', prefs: { lang, tempUnit: 'c', windUnit: 'kmh', hour12: false }, ...extra }, day + 7 * 3600000).join(' ');
};

describe('weather story', () => {
  const rainy = forecast((i) => (i >= 12 && i < 18 ? { code: 61, cloud: 95, pop: i === 15 ? 80 : 50 } : {}));
  it('tells the change that is in the hours, with its probability', () => {
    const text = tell(rainy);
    expect(text).toContain('In Paris');
    expect(text).toContain('80%');
    expect(text).toContain('15:00');
    expect(text).toMatch(/rain/i);
    expect(tell(forecast(() => ({})))).not.toMatch(/rain|%/i);
  });
  it('is written in Turkish as well', () => {
    const text = tell(rainy, 'tr');
    expect(text).toContain("Paris'te");
    expect(text).toContain('%80');
    expect(text).not.toMatch(/story\.|\{|undefined|null|NaN/);
  });
  it('mentions wind only when it matters', () => {
    expect(tell(forecast(() => ({ wind: 20 })))).not.toMatch(/wind/i);
    expect(tell(forecast((i) => ({ wind: i === 10 ? 50 : 20 })))).toMatch(/50/);
  });
  it('stays silent without enough data', () => {
    expect(analyseHours(null)).toBeNull();
    expect(tell(forecast(() => ({ temp: null })))).toBe('');
    expect(tell(rainy, 'en', { selectedDay: '2030-01-01' })).toBe('');
  });
  it('speaks about a selected day', () => {
    const facts = analyseHours(rainy, '2026-05-11', day);
    expect(facts.parts.map((p) => p.part)).toEqual(['night', 'morning', 'afternoon', 'evening']);
    expect([facts.low.temp, facts.high.temp]).toEqual([10, 21.5]);
  });
  it('leaves no placeholder behind in any weather', () => {
    for (const lang of ['en', 'tr'])
      for (const code of [0, 2, 3, 45, 61, 75, 95])
        for (const change of [0, 3, 63, 95]) expect(tell(forecast((i) => ({ code: i < 14 ? code : change, cloud: i < 14 ? 90 : 5, pop: 45 })), lang)).not.toMatch(/story\.|\{|undefined|null|NaN/);
  });
  it('adds the Turkish locative by vowel harmony', () => {
    expect(['İstanbul', 'Paris', 'Tokyo', 'New York', 'İzmir', 'Reykjavík', 'São Paulo'].map(turkishLocative)).toEqual(["İstanbul'da", "Paris'te", "Tokyo'da", "New York'ta", "İzmir'de", "Reykjavík'te", "São Paulo'da"]);
    expect(turkishLocative('東京')).toBeNull();
  });
});

describe('exploration history', () => {
  it('keeps each place once, newest first, up to the limit', () => {
    const list = Array.from({ length: 30 }, (_, i) => ({ id: 1 + (i % 20), name: `C${i % 20}`, latitude: 1, longitude: 2 }));
    const clean = sanitizeCityList(list, MAX_HISTORY);
    expect(clean).toHaveLength(MAX_HISTORY);
    expect(clean[0].name).toBe('C0');
    expect(sanitizeCityList([{ name: 'x', latitude: 999, longitude: 0 }, null, 'nope'], MAX_HISTORY)).toEqual([]);
  });
});
