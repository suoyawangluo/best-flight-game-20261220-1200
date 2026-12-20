// Aurora Post: Island Run — game shell. Chase/cockpit cameras, the morning
// route state machine, parcel drops, scoring, wind and screenshot presets
// (?shot=cover|rings|drop|landing poses the plane for a real render).
import {
  Renderer, MeshBuilder, clamp, lerp, DEG, hexRgb, shadeArr,
  matPerspective, matLookAt, matMultiply, composeModel, matTranslate,
  matRotateY, matRotateZ, transformPoint, sub3, add3, scale3, norm3,
} from './gl.js';
import {
  buildTerrain, buildWater, buildScenery, buildClouds,
  buildRingMesh, buildBeaconMesh, terrainHeight, RUNWAY,
} from './world.js';
import { buildAircraft, buildPropeller, buildPropDisc, buildParcel, buildChute } from './aircraft.js';
import {
  makePlane, stepFlight, forwardOf, makeRoute, ringPassed, dropScore, landingScore,
} from './flight.js';
import { Input } from './input.js';
import { CockpitAudio } from './audio.js';
import { drawHud } from './hud.js';

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const glCanvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const hudCtx = hudCanvas.getContext('2d');
const menuEl = document.getElementById('menu');
const toastEl = document.getElementById('toast');
const endEl = document.getElementById('endcard');
const renderer = new Renderer(glCanvas);
const audio = new CockpitAudio();

const meshes = {
  terrain: renderer.makeMesh(buildTerrain()),
  water: renderer.makeMesh(buildWater()),
  scenery: renderer.makeMesh(buildScenery()),
  clouds: renderer.makeMesh(buildClouds()),
  plane: renderer.makeMesh(buildAircraft()),
  prop: renderer.makeMesh(buildPropeller()),
  propDisc: renderer.makeMesh(buildPropDisc()),
  parcel: renderer.makeMesh(buildParcel()),
  chute: renderer.makeMesh(buildChute()),
  ring: renderer.makeMesh(buildRingMesh()),
  beacon: renderer.makeMesh(buildBeaconMesh()),
};
// Recoloured ring/beacon variants are drawn with glow; tint via a second mesh each.
function tintedMesh(builder, hex) {
  const c = hexRgb(hex);
  for (let i = 0; i < builder.data.length; i += 9) {
    builder.data[i + 6] = c[0]; builder.data[i + 7] = c[1]; builder.data[i + 8] = c[2];
  }
  return renderer.makeMesh(builder);
}
meshes.ringGold = tintedMesh(buildRingMesh(), '#ffb35c');
meshes.ringCyan = tintedMesh(buildRingMesh(), '#57c8e8');
meshes.beaconGold = tintedMesh(buildBeaconMesh(), '#ffb35c');

const state = {
  mode: shot ? 'flying' : 'menu',   // menu | flying | done
  paused: false,
  camera: 'chase',                  // chase | cockpit
  plane: makePlane(),
  route: makeRoute(),
  objectiveIndex: 0,
  score: 0, combo: 0, elapsed: 0, time: 0,
  parcel: null,                     // {pos, vel, chute}
  wind: [2.2, 0, -1.1], windGust: 0,
  camPos: [0, 240, 1620], camTarget: [0, 210, 1400],
  toastUntil: 0, shake: 0, landed: false, prevPos: null,
  targetScreen: null, objectiveDistance: 0,
};
if (shot) menuEl.style.display = 'none';

function objective() { return state.route[state.objectiveIndex] ?? null; }

function toast(text, secs = 2.6) {
  toastEl.textContent = text;
  toastEl.style.opacity = '1';
  state.toastUntil = state.time + secs;
}

function reset() {
  state.plane = makePlane();
  state.route = makeRoute();
  state.objectiveIndex = 0;
  state.score = 0; state.combo = 0; state.elapsed = 0;
  state.parcel = null; state.landed = false; state.paused = false;
  state.mode = 'flying';
  endEl.style.display = 'none';
  menuEl.style.display = 'none';
}

function finish(title, text) {
  state.mode = 'done';
  document.getElementById('endTitle').textContent = title;
  document.getElementById('endText').textContent = text;
  endEl.style.display = 'block';
}

function completeObjective(points, message) {
  state.combo += 1;
  const bonus = state.combo > 1 ? Math.round(points * 0.1 * (state.combo - 1)) : 0;
  state.score += points + bonus;
  toast(bonus ? `${message}  (combo +${bonus})` : message);
  audio.chime();
  state.objectiveIndex += 1;
  if (!objective()) {
    const fuelBonus = Math.round(state.plane.fuel * 4);
    const hullBonus = Math.round(Math.max(0, 100 - state.plane.damage) * 3);
    const timeBonus = Math.max(0, 900 - Math.round(state.elapsed) * 2);
    state.score += fuelBonus + hullBonus + timeBonus;
    finish('Route complete ✈',
      `Every ring threaded, both parcels delivered, home for breakfast. ` +
      `Score ${state.score} — fuel bonus ${fuelBonus}, hull bonus ${hullBonus}, time bonus ${timeBonus}.`);
  }
}

function dropParcel() {
  const obj = objective();
  if (!obj || obj.kind !== 'drop' || state.parcel) {
    if (obj && obj.kind !== 'drop') toast('No parcel for this leg — follow the diamond');
    return;
  }
  const fwd = forwardOf(state.plane);
  state.parcel = {
    pos: [...state.plane.pos],
    vel: scale3(fwd, state.plane.speed * 0.92),
    chute: 0, age: 0,
  };
  toast('Parcel away!');
  audio.blip(520, 0.14, 'triangle', 0.12);
}

const input = new Input(glCanvas, {
  onKey(code) {
    if (state.mode === 'menu' && (code === 'Enter' || code === 'Space')) { start(); return; }
    if (code === 'Space') dropParcel();
    if (code === 'KeyC') {
      state.camera = state.camera === 'chase' ? 'cockpit' : 'chase';
      toast(state.camera === 'cockpit' ? 'Cockpit view' : 'Chase view', 1.2);
    }
    if (code === 'KeyP' && state.mode === 'flying') state.paused = !state.paused;
    if (code === 'KeyR') reset();
    if (code === 'KeyM') toast(audio.toggleMute() ? 'Sound off' : 'Sound on', 1.2);
  },
});

function start() {
  audio.start();
  reset();
  toast('Thread the gold ring ahead — W/S throttle, arrows fly', 3.4);
}
document.getElementById('startBtn').addEventListener('click', start);
document.getElementById('againBtn').addEventListener('click', () => { audio.start(); reset(); });

// --- Screenshot poses: deterministic, autopilot holds the pose in frame. ---
function poseForShot() {
  const p = state.plane;
  if (shot === 'cover') {
    Object.assign(p, { pos: [-74, 240, 1090], heading: Math.PI - 0.2, pitch: 0.02, roll: 0.26, speed: 64, throttle: 0.72, fuel: 88, vy: 2.1, agl: 226 });
    state.objectiveIndex = 0; state.score = 1250; state.combo = 2; state.elapsed = 96;
  } else if (shot === 'rings') {
    Object.assign(p, { pos: [-348, 288, 6], heading: Math.PI + 0.78, pitch: 0.02, roll: -0.3, speed: 69, throttle: 0.8, fuel: 76, vy: 3.4, agl: 210 });
    state.objectiveIndex = 2; state.score = 2380; state.combo = 3; state.elapsed = 171;
  } else if (shot === 'drop') {
    Object.assign(p, { pos: [36, 236, -296], heading: Math.PI - 0.4, pitch: -0.03, roll: 0.18, speed: 57, throttle: 0.55, fuel: 64, vy: -1.8, agl: 190 });
    state.objectiveIndex = 3; state.score = 3120; state.combo = 2; state.elapsed = 238;
    state.parcel = { pos: [118, 172, -512], vel: [4, -13, -30], chute: 1, age: 3 };
  } else if (shot === 'landing') {
    Object.assign(p, { pos: [10, 108, 1140], heading: Math.PI, pitch: -0.06, roll: 0.04, speed: 46, throttle: 0.36, fuel: 41, vy: -2.9, agl: 94 });
    state.objectiveIndex = 9; state.score = 4860; state.combo = 4; state.elapsed = 402;
    state.camera = 'cockpit';
  }
  state.prevPos = [...p.pos];
}
if (shot) poseForShot();

function autopilotInput(dt) {
  // Gentle station-keeping for menu backdrop and screenshot poses.
  const p = state.plane;
  const obj = objective();
  let roll = 0, pitch = 0;
  if (obj) {
    const target = obj.kind === 'land' ? [RUNWAY.x, 90, RUNWAY.z + 420] : obj.pos;
    const want = Math.atan2(target[0] - p.pos[0], target[2] - p.pos[2]);
    let diff = want - p.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    roll = clamp(-diff * 1.4, -0.8, 0.8); // heading decreases in a right bank
    const wantY = obj.kind === 'drop' ? 240 : (obj.pos[1] ?? 200);
    pitch = clamp((wantY - p.pos[1]) * 0.004, -0.5, 0.5);
  }
  return { pitch, roll, throttle: p.speed < 60 ? 0.4 : p.speed > 74 ? -0.4 : 0, rudder: 0, brake: false };
}

function update(dt) {
  state.time += dt;
  if (state.time > state.toastUntil) toastEl.style.opacity = '0';
  // Wind: steady trade breeze plus slow gusts.
  state.windGust = Math.max(0, Math.sin(state.time * 0.23) + Math.sin(state.time * 0.71) * 0.6 - 0.55);
  state.wind = [2.2 + state.windGust * 5.5, 0, -1.1 + Math.sin(state.time * 0.17) * 1.6];

  const flying = state.mode === 'flying' && !state.paused;
  const demo = state.mode === 'menu' || shot;
  if (!flying && !demo) return;
  if (flying && !shot) state.elapsed += dt;

  const p = state.plane;
  state.prevPos = [...p.pos];
  const controls = demo && state.mode !== 'flying' ? autopilotInput(dt)
    : shot ? autopilotInput(dt)
    : input.sample();
  if (shot) { // hold the composed pose; only the prop and beacons animate
    p.propAngle += dt * (6 + p.throttle * 46);
  } else {
    stepFlight(p, controls, dt, state.wind);
  }
  audio.update(p.throttle, p.speed, state.mode === 'flying');
  if (p.stalled && flying && Math.floor(state.time * 3) !== Math.floor((state.time - dt) * 3)) audio.warn();

  // Parcel ballistics: chute opens, drag bleeds forward speed, then it lands.
  if (state.parcel && !shot) {
    const pc = state.parcel;
    pc.age += dt;
    pc.chute = clamp(pc.chute + dt * 1.4, 0, 1);
    pc.vel[1] = Math.max(pc.vel[1] - 9.81 * dt * (1 - pc.chute * 0.82), -13);
    pc.vel[0] = lerp(pc.vel[0], state.wind[0], dt * pc.chute * 0.8);
    pc.vel[2] = lerp(pc.vel[2], state.wind[2], dt * pc.chute * 0.8);
    pc.pos = add3(pc.pos, scale3(pc.vel, dt));
    const ground = Math.max(terrainHeight(pc.pos[0], pc.pos[2]), 0);
    if (pc.pos[1] <= ground + 1.2) {
      const obj = objective();
      state.parcel = null;
      if (obj && obj.kind === 'drop') {
        const res = dropScore(pc.pos, obj);
        completeObjective(res.points, res.label);
      }
    }
  }

  if (!flying || shot) return;
  const obj = objective();
  if (obj) {
    const targetY = obj.kind === 'drop' ? terrainHeight(obj.pos[0], obj.pos[2]) + 30 : obj.pos[1];
    state.objectiveDistance = Math.hypot(p.pos[0] - obj.pos[0], p.pos[1] - targetY, p.pos[2] - obj.pos[2]);
    if (obj.kind === 'ring') {
      const hit = ringPassed(state.prevPos, p.pos, obj);
      if (hit) {
        const pts = 300 + Math.round(hit.centred * 250);
        completeObjective(pts, hit.centred > 0.72 ? `Dead centre! +${pts}` : `Ring threaded +${pts}`);
      }
    } else if (obj.kind === 'land' && p.grounded && !state.landed) {
      const onStrip = Math.abs(p.pos[0] - RUNWAY.x) < RUNWAY.width / 2 + 8 &&
                      Math.abs(p.pos[2] - RUNWAY.z) < RUNWAY.length / 2;
      if (onStrip && p.speed < 56) {
        state.landed = true;
        const res = landingScore(p);
        completeObjective(res.points, res.label);
      }
    }
  }
  if (p.damage >= 100) {
    audio.thud();
    finish('She\'s bent, not broken',
      `Hull damage ended the route at ${state.score} points. ` +
      'Ease off over the ridges, mind the stall, and flare before the strip.');
  }
  if (p.grounded && p.speed < 2 && p.fuel <= 0 && objective()?.kind !== 'land') {
    finish('Out of fuel', `The route ends at ${state.score} points. Throttle discipline is fuel discipline.`);
  }
}

function planeModel(p) {
  // Model forward is -z; heading rotates it onto the compass.
  return composeModel(p.pos, p.heading + Math.PI, -p.pitch, -p.roll);
}

function render() {
  renderer.resize();
  const W = innerWidth, H = innerHeight;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  if (hudCanvas.width !== W * dpr) { hudCanvas.width = W * dpr; hudCanvas.height = H * dpr; }
  const p = state.plane;
  const fwd = forwardOf(p);

  // Camera: smoothed chase with look-around, or the pilot's eyes.
  let camPos, camTarget, up = [0, 1, 0];
  if (state.camera === 'cockpit') {
    camPos = add3(p.pos, scale3(fwd, 1.5));
    camPos[1] += 3.1;
    camTarget = add3(camPos, fwd);
    const right = norm3([fwd[2], 0, -fwd[0]]);
    up = add3([0, Math.cos(p.roll), 0], scale3(right, -Math.sin(p.roll) * 0.85));
    state.camPos = camPos;
  } else {
    const lookYaw = input.mouse.lookYaw, lookPitch = input.mouse.lookPitch;
    const back = 54, upOff = 8;
    const yaw = p.heading + Math.PI + lookYaw;
    const desired = [
      p.pos[0] + Math.sin(yaw) * back * Math.cos(lookPitch),
      p.pos[1] + upOff + Math.sin(lookPitch) * 30,
      p.pos[2] + Math.cos(yaw) * back * Math.cos(lookPitch),
    ];
    const ground = Math.max(terrainHeight(desired[0], desired[2]), 0) + 6;
    desired[1] = Math.max(desired[1], ground);
    const k = shot ? 1 : 1 - Math.exp(-0.045 * 60 * (1 / 60));
    state.camPos = state.camPos.map((v, i) => lerp(v, desired[i], shot ? 1 : 0.14));
    camPos = state.camPos;
    camTarget = add3(p.pos, scale3(fwd, 70));
    camTarget[1] += 2;
    up = [Math.sin(p.roll) * 0.12, 1, 0];
  }
  if (state.shake > 0) {
    camPos = camPos.map(v => v + (Math.random() - 0.5) * state.shake);
    state.shake *= 0.86;
  }
  const proj = matPerspective(62 * DEG, renderer.aspect, 0.5, 9000);
  const view = matLookAt(camPos, camTarget, norm3(up));
  const viewProj = matMultiply(proj, view);
  renderer.begin(camPos, viewProj, '#e8b98a');

  const ident = composeModel([0, 0, 0], 0, 0, 0);
  renderer.draw(meshes.water, ident);
  renderer.draw(meshes.terrain, ident);
  renderer.draw(meshes.scenery, ident);

  // Windsock streams with the wind.
  const sockBuilder = new MeshBuilder();
  const sockLen = 9 + state.windGust * 4;
  sockBuilder.prism(0, 1.5, 1.5, 0, sockLen, 0.5, 0.5, -1.6 - (1 - state.windGust) * 2, hexRgb('#e8762d'));
  const sock = renderer.makeMesh(sockBuilder);
  const sockYaw = Math.atan2(state.wind[0], state.wind[2]);
  renderer.draw(sock, composeModel([RUNWAY.x - 44, RUNWAY.elev + 17.5, RUNWAY.z + 150], sockYaw, 0, 0));

  // Objective rings: active gold and pulsing, the next one cyan.
  const obj = objective();
  state.route.forEach((o, i) => {
    if (o.kind !== 'ring' || i < state.objectiveIndex) return;
    const active = i === state.objectiveIndex;
    const scale = active ? 1 + Math.sin(state.time * 4) * 0.035 : 0.92;
    renderer.draw(active ? meshes.ringGold : meshes.ringCyan,
      composeModel(o.pos, o.heading, 0, 0, scale),
      { alpha: active ? 0.96 : 0.4, glow: active ? 0.55 : 0.15 });
  });
  // Drop beacon: translucent gold column over the pad.
  if (obj && obj.kind === 'drop') {
    const gy = Math.max(terrainHeight(obj.pos[0], obj.pos[2]), 0);
    renderer.draw(meshes.beaconGold,
      composeModel([obj.pos[0], gy, obj.pos[2]], state.time * 0.4, 0, 0, 1),
      { alpha: 0.15 + Math.sin(state.time * 3) * 0.04, glow: 0.45 });
  }
  // Landing guidance: approach lights row south of the threshold.
  if (obj && obj.kind === 'land') {
    const lights = new MeshBuilder();
    for (let i = 0; i < 6; i++) {
      const z = RUNWAY.z + RUNWAY.length / 2 + 30 + i * 46;
      lights.box([RUNWAY.x, RUNWAY.elev + 2 + i * 1.2, z], [2.4, 1.1, 2.4],
        shadeArr(hexRgb('#5ee08a'), 1));
    }
    renderer.draw(renderer.makeMesh(lights), ident, { glow: 0.8 });
  }

  if (state.parcel) {
    const pc = state.parcel;
    renderer.draw(meshes.parcel, composeModel(pc.pos, state.time * 0.6, 0.1, 0.08, 1.7));
    if (pc.chute > 0.15) {
      renderer.draw(meshes.chute, composeModel(pc.pos, 0, 0, Math.sin(state.time * 2) * 0.08, pc.chute * 1.7),
        { alpha: 0.95 });
    }
  }

  // The aircraft (hidden in cockpit, where the panel is the aircraft).
  if (state.camera !== 'cockpit') {
    const model = planeModel(p);
    renderer.draw(meshes.plane, model);
    const propModel = matMultiply(model,
      matMultiply(matTranslate(0, 0.2, -8.1), matRotateZ(p.propAngle)));
    renderer.draw(meshes.prop, propModel);
    if (p.throttle > 0.3) {
      const discModel = matMultiply(model, matTranslate(0, 0.2, -8.15));
      renderer.draw(meshes.propDisc, discModel, { alpha: 0.16 + p.throttle * 0.14 });
    }
  }

  // Clouds last, soft and translucent, drifting with the trade wind.
  const drift = (state.time * 3.2) % 5600;
  renderer.draw(meshes.clouds, composeModel([drift - 2800, 0, 0], 0, 0, 0), { alpha: 0.88, glow: 0.38 });

  // Project the objective for the HUD diamond.
  state.targetScreen = null;
  if (obj && state.mode !== 'menu') {
    const ty = obj.kind === 'drop' ? terrainHeight(obj.pos[0], obj.pos[2]) + 34 : obj.pos[1];
    const clip = transformPoint(viewProj, [obj.pos[0], ty, obj.pos[2]]);
    const behind = clip[2] > 1;
    state.targetScreen = {
      x: clamp((clip[0] * 0.5 + 0.5) * W, 60, W - 60),
      y: clamp((0.5 - clip[1] * 0.5) * H, 90, H - 90),
      behind,
    };
    if (!shot) {
      state.objectiveDistance = Math.hypot(p.pos[0] - obj.pos[0], p.pos[1] - ty, p.pos[2] - obj.pos[2]);
    } else {
      state.objectiveDistance = Math.hypot(p.pos[0] - obj.pos[0], p.pos[1] - ty, p.pos[2] - obj.pos[2]);
    }
  }

  hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (state.mode !== 'menu') {
    drawHud(hudCtx, W, H, {
      plane: p, score: state.score, combo: state.combo, elapsed: state.elapsed,
      objective: obj, objectiveIndex: state.objectiveIndex,
      routeLength: state.route.length, objectiveDistance: state.objectiveDistance,
      targetScreen: state.targetScreen, camera: state.camera,
      paused: state.paused, time: state.time, windGust: state.windGust,
    });
  } else {
    hudCtx.clearRect(0, 0, W, H);
  }
}

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for automated play-testing in a headless browser.
window.__aurora = { state, reset, dropParcel, objective };
