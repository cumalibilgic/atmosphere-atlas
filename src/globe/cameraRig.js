/**
 * Camera movement without jumps. A flight moves a target along an eased path and the camera
 * follows that target through a low-pass filter, so its speed stays continuous even when a new
 * flight starts in the middle of another one. While the rig is idle the visitor owns the camera.
 */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const FOLLOW_MS = 120;

/** Longer trips take longer, within limits: never a cut, never a wait. */
export const flightTime = (degrees) => clamp(1300 + degrees * 13, 1300, 3400);

/** Signed difference in longitude along the shorter way round. */
export const shortWay = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;

/**
 * @param {{ read: () => {lat:number,lng:number,altitude:number}, write: (pov: object) => void, limits: [number, number] }} options
 */
export function createCameraRig({ read, write, limits }) {
  let mode = 'idle'; // 'fly' moves everything, 'zoom' leaves the direction to the visitor
  let flight = null;
  let now = null; // where the camera is
  let goal = null; // where it is being led

  const wake = (next) => {
    if (mode === 'idle') {
      now = { ...read() };
      goal = { ...now };
    } else if (mode === 'zoom' && next === 'fly') {
      const pov = read();
      now = { ...now, lat: pov.lat, lng: pov.lng };
      goal = { ...goal, lat: pov.lat, lng: pov.lng };
    }
    mode = next;
  };

  return {
    get active() {
      return mode !== 'idle';
    },
    get flying() {
      return flight !== null;
    },
    flyTo({ lat, lng, altitude }, { ms, lift = 0 } = {}) {
      wake('fly');
      const from = { ...goal };
      const dLng = shortWay(from.lng, lng);
      const dLat = lat - from.lat;
      const degrees = Math.hypot(dLat, dLng * Math.cos((((lat + from.lat) / 2) * Math.PI) / 180));
      const [a, b] = [Math.log(from.altitude), Math.log(altitude)];
      flight = {
        t: 0,
        ms: ms ?? flightTime(degrees),
        at(t) {
          const k = smoother(t);
          // First rise and turn, then descend: the approach finishes after the turn does.
          const descend = smoother(clamp((t - 0.18) / 0.82, 0, 1));
          const arc = Math.sin(Math.PI * k) * lift * clamp(degrees / 110, 0, 1);
          return { lat: from.lat + dLat * k, lng: from.lng + dLng * k, altitude: Math.exp(a + (b - a) * descend) * (1 + arc) };
        }
      };
    },
    zoomTo(factor) {
      flight = null;
      wake(mode === 'fly' ? 'fly' : 'zoom');
      goal.altitude = clamp(goal.altitude * factor, ...limits);
    },
    /** Hands the camera back at once, exactly where it is. */
    release() {
      mode = 'idle';
      flight = null;
    },
    jump(pov) {
      this.release();
      write(pov);
    },
    step(dt) {
      if (mode === 'idle') return;
      if (flight) {
        flight.t = Math.min(1, flight.t + dt / flight.ms);
        goal = flight.at(flight.t);
        if (flight.t === 1) flight = null;
      }
      const k = 1 - Math.exp(-dt / FOLLOW_MS);
      now = { lat: now.lat + (goal.lat - now.lat) * k, lng: now.lng + (goal.lng - now.lng) * k, altitude: now.altitude + (goal.altitude - now.altitude) * k };
      const settled = !flight && Math.abs(goal.altitude - now.altitude) < 0.0006 && Math.abs(goal.lat - now.lat) + Math.abs(goal.lng - now.lng) < 0.004;
      write(mode === 'zoom' ? { altitude: now.altitude } : now);
      if (settled) mode = 'idle';
    }
  };
}
