// Flight model + route logic. Arcade-honest: throttle, drag, gravity along the
// flight path, banked turns, a real stall, fuel burn and damage. The route is
// rings -> drop -> rings -> drop -> landing, scored on precision and time.
import { clamp, lerp, DEG, norm3 } from './gl.js';
import { terrainHeight, RUNWAY, WORLD_R } from './world.js';

export function makePlane() {
  return {
    pos: [0, 210, 1500],       // south of home island, inbound
    heading: Math.PI,          // facing -z (north) toward the first ring
    pitch: 0, roll: 0,
    speed: 62,                 // m/s
    throttle: 0.62,
    vy: 0,
    fuel: 100, damage: 0,
    propAngle: 0,
    grounded: false,
  };
}

// Forward vector from heading/pitch (heading 0 = +z south, PI = -z north).
export function forwardOf(p) {
  const cp = Math.cos(p.pitch);
  return [Math.sin(p.heading) * cp, Math.sin(p.pitch), Math.cos(p.heading) * cp];
}

export function stepFlight(p, input, dt, wind) {
  // Controls: pitch/roll ease toward stick, throttle slews, rudder yaws.
  const authority = clamp(p.speed / 55, 0.35, 1.25);
  p.pitch = clamp(p.pitch + input.pitch * 0.85 * authority * dt, -0.72, 0.62);
  if (!input.pitch) p.pitch = lerp(p.pitch, 0, dt * 0.55);
  const targetRoll = input.roll * 1.05;
  p.roll = lerp(p.roll, targetRoll, 1 - Math.exp(-dt * 3.4));
  p.throttle = clamp(p.throttle + input.throttle * 0.55 * dt, 0, 1);

  // Banked turn: heading rate grows with bank, shrinks with speed.
  // (Heading PI is north and decreasing heading turns east, hence the sign:
  // a right bank must swing the nose right on the compass.)
  p.heading -= (Math.tan(p.roll) * 9.81 / Math.max(p.speed, 24)) * dt * 1.55;
  p.heading -= input.rudder * 0.22 * authority * dt;

  // Energy: thrust - drag - gravity along path - brake.
  const thrust = p.throttle * 26 * (p.fuel > 0 ? 1 : 0);
  const drag = 0.0038 * p.speed * p.speed + (input.brake ? 9 : 0);
  const gravityAlong = Math.sin(p.pitch) * 9.81;
  p.speed = clamp(p.speed + (thrust - drag - gravityAlong) * dt, 12, 118);

  // Stall: below flying speed the nose drops and lift fades.
  p.stalled = p.speed < 34;
  if (p.stalled) p.pitch = lerp(p.pitch, -0.38, dt * 1.6);

  const fwd = forwardOf(p);
  const sink = p.stalled ? (34 - p.speed) * 0.55 : 0;
  p.pos[0] += (fwd[0] * p.speed + wind[0]) * dt;
  p.pos[2] += (fwd[2] * p.speed + wind[2]) * dt;
  p.vy = fwd[1] * p.speed - sink;
  p.pos[1] += p.vy * dt;
  p.pos[1] = Math.min(p.pos[1], 720);

  // Fuel burn: idle sip to full-power gulp.
  if (p.fuel > 0) p.fuel = Math.max(0, p.fuel - dt * (0.22 + p.throttle * 0.85));
  p.propAngle += dt * (6 + p.throttle * 46) * (p.fuel > 0 ? 1 : 0.25);

  // Ground contact.
  const ground = Math.max(terrainHeight(p.pos[0], p.pos[2]), 0);
  p.agl = p.pos[1] - ground;
  p.grounded = false;
  if (p.agl <= 4.2) {
    p.pos[1] = ground + 4.2;
    p.grounded = true;
    const onStrip = Math.abs(p.pos[0] - RUNWAY.x) < RUNWAY.width / 2 + 6 &&
                    Math.abs(p.pos[2] - RUNWAY.z) < RUNWAY.length / 2;
    const gentle = p.vy > -7 && Math.abs(p.roll) < 0.35;
    if (!gentle || p.speed > 58) {
      p.damage += clamp((-p.vy - 4) * 6 + Math.max(0, p.speed - 52), 4, 60) * dt * 8;
    }
    if (onStrip || ground <= 0.5) {
      // Rolling on the strip (or planing on water): bleed speed, stay level.
      p.speed = Math.max(0, p.speed - dt * (input.brake ? 16 : 6));
      p.pitch = lerp(p.pitch, 0, dt * 3);
      p.roll = lerp(p.roll, 0, dt * 3);
      if (p.speed < 26 && p.throttle > 0.75 && onStrip) p.pos[1] += dt * 6; // rotate & lift
    } else {
      p.speed = Math.max(0, p.speed - dt * 22);
      p.damage += dt * 14;
    }
  }
  p.outOfBounds = Math.hypot(p.pos[0], p.pos[2]) > WORLD_R;
  return p;
}

// --- The morning route ---
export function makeRoute() {
  const ring = (x, y, z, heading) => ({ kind: 'ring', pos: [x, y, z], heading, r: 26, done: false });
  return [
    ring(0, 215, 760, Math.PI),
    ring(-260, 250, 180, Math.PI + 0.42),
    ring(-640, 300, -260, Math.PI + 0.71),
    { kind: 'drop', pos: [180, 0, -620], label: 'Village green', done: false },
    ring(520, 290, -980, Math.PI - 0.76),
    ring(1020, 330, -520, 0.83),
    ring(760, 240, 120, -0.39),
    { kind: 'drop', pos: [1500, 0, 820], label: 'East point cottage', done: false },
    ring(420, 200, 980, -1.42),
    { kind: 'land', pos: [RUNWAY.x, RUNWAY.elev, RUNWAY.z], done: false },
  ];
}

export function objectiveText(obj, index, total) {
  if (!obj) return 'Route complete';
  const n = `${index + 1}/${total}`;
  if (obj.kind === 'ring') return `◎ Ring ${n} — gold hoop`;
  if (obj.kind === 'drop') return `▣ Drop ${n} — ${obj.label} (Space)`;
  return `🛬 Final ${n} — land on the home strip`;
}

// Ring pass: the plane crosses the ring's plane inside its radius.
export function ringPassed(prevPos, pos, ring) {
  const n = [Math.sin(ring.heading), 0, Math.cos(ring.heading)];
  const rel = (p) => [p[0] - ring.pos[0], p[1] - ring.pos[1], p[2] - ring.pos[2]];
  const a = rel(prevPos), b = rel(pos);
  const da = a[0] * n[0] + a[2] * n[2];
  const db = b[0] * n[0] + b[2] * n[2];
  if (da === 0 || Math.sign(da) === Math.sign(db)) return null;
  const t = Math.abs(da) / (Math.abs(da) + Math.abs(db));
  const hit = [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const radial = Math.hypot(hit[0], hit[1], hit[2]);
  return radial <= ring.r ? { centred: 1 - radial / ring.r } : null;
}

export function dropScore(parcelPos, target) {
  const d = Math.hypot(parcelPos[0] - target.pos[0], parcelPos[2] - target.pos[2]);
  if (d <= 16) return { points: 500, label: 'Bullseye drop! +500' };
  if (d <= 34) return { points: 320, label: `On the pad (${Math.round(d)} m) +320` };
  if (d <= 70) return { points: 160, label: `Close enough (${Math.round(d)} m) +160` };
  return { points: 40, label: `Parcel away (${Math.round(d)} m off) +40` };
}

// Landing judged at first strip contact with wheels-down energy.
export function landingScore(p) {
  const centre = Math.abs(p.pos[0] - RUNWAY.x);
  const aligned = Math.abs(((p.heading - Math.PI + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.35 ||
                  Math.abs(((p.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.35;
  let pts = 300;
  if (centre < 6) pts += 200; else if (centre < 14) pts += 110;
  if (p.speed < 40) pts += 150; else if (p.speed < 50) pts += 70;
  if (p.vy > -3.5) pts += 150; else if (p.vy > -6) pts += 60;
  if (!aligned) pts = Math.floor(pts * 0.5);
  return { points: pts, label: `Touchdown! +${pts}` };
}

export const knots = (ms) => Math.round(ms * 1.944);
export const feet = (m) => Math.round(m * 3.281);
export function headingDeg(p) {
  // Compass: 0 = north (-z), 90 = east (+x).
  let d = Math.atan2(Math.sin(p.heading), -Math.cos(p.heading)) / DEG;
  if (d < 0) d += 360;
  return Math.round(d) % 360;
}
export { norm3 };
