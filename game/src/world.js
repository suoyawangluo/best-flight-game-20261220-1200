// The Ember Isles: a deterministic archipelago. Height is an analytic function
// (island gaussians + ridged noise, flattened at the home strip) so physics,
// placement and rendering all agree on where the ground is.
import { MeshBuilder, hexRgb, mixHex, mulberry32, clamp, lerp } from './gl.js';

export const WORLD_R = 2600;           // playable radius before the turn-back warning
export const RUNWAY = { x: 0, z: 620, heading: Math.PI, length: 460, width: 42, elev: 14 };
// heading PI => strip runs north(-z) to south(+z); approach comes from the south.

const ISLANDS = [
  { x: 0,    z: 620,  r: 620, h: 58 },   // home island (strip on its south shore)
  { x: -980, z: -260, r: 560, h: 150 },  // west peak
  { x: 1050, z: -420, r: 640, h: 128 },  // east ridge
  { x: -420, z: -1250, r: 520, h: 96 },  // north-west isle
  { x: 620,  z: -1380, r: 580, h: 170 }, // far north volcano
  { x: -1450, z: 780, r: 460, h: 74 },
  { x: 1500, z: 820,  r: 500, h: 88 },
  { x: 180,  z: -620, r: 380, h: 46 },   // low central islet (village)
];

function noise2(x, z) {
  return Math.sin(x * 0.011 + z * 0.007) * 0.5 +
         Math.sin(x * 0.023 - z * 0.017 + 1.7) * 0.32 +
         Math.sin((x + z) * 0.045 + 4.1) * 0.18;
}

export function terrainHeight(x, z) {
  let h = -26;
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d2 = (dx * dx + dz * dz) / (isl.r * isl.r);
    if (d2 < 4) h += isl.h * Math.exp(-d2 * 1.9) * (1 + 0.24 * noise2(x, z));
  }
  h += noise2(x * 1.6, z * 1.6) * 5;
  // Flatten the home strip plateau.
  const rx = Math.abs(x - RUNWAY.x), rz = Math.abs(z - RUNWAY.z);
  const t = clamp(1 - Math.max(Math.max(rx - 70, 0) / 170, Math.max(rz - 300, 0) / 160), 0, 1);
  const smooth = t * t * (3 - 2 * t);
  h = lerp(h, RUNWAY.elev, Math.min(1, smooth * 1.35));
  return h;
}

function groundColor(h, slope, rand) {
  if (h < 1.2) return mixHex('#e8d29a', '#d9bc7c', rand);          // sand
  if (h < 26) return mixHex('#5da253', '#7cb75e', rand);           // meadow
  if (h < 62) return mixHex('#3f7d46', '#5d9a52', rand);           // forest floor
  if (h < 130) return mixHex('#7d7a6e', '#96876f', rand);          // rock
  return mixHex('#e9edf2', '#ffffff', rand);                       // snowcap
}

export function buildTerrain() {
  const b = new MeshBuilder();
  const rand = mulberry32(20261220);
  const step = 64, ext = 3000;
  for (let gx = -ext; gx < ext; gx += step) {
    for (let gz = -ext; gz < ext; gz += step) {
      const corners = [
        [gx, gz], [gx + step, gz], [gx + step, gz + step], [gx, gz + step],
      ].map(([x, z]) => [x, terrainHeight(x, z), z]);
      const hAvg = corners.reduce((s, c) => s + c[1], 0) / 4;
      if (hAvg < -14) continue; // deep seabed is hidden by water
      const slope = Math.max(...corners.map(c => c[1])) - Math.min(...corners.map(c => c[1]));
      let col = groundColor(hAvg, slope, rand() * 0.45);
      if (slope > 27 && hAvg > 8) col = mixHex('#8a7a63', '#77694f', rand() * 0.5);
      b.quad(corners[0], corners[3], corners[2], corners[1], col);
    }
  }
  return b;
}

export function buildWater() {
  const b = new MeshBuilder();
  const rand = mulberry32(777);
  const step = 200, ext = 3400;
  for (let gx = -ext; gx < ext; gx += step) {
    for (let gz = -ext; gz < ext; gz += step) {
      const r = rand();
      const col = r < 0.12 ? mixHex('#3d8fb5', '#69b7cf', rand())
                           : mixHex('#22688f', '#2f7fa8', rand());
      b.quad([gx, 0, gz], [gx, 0, gz + step], [gx + step, 0, gz + step], [gx + step, 0, gz], col);
    }
  }
  return b;
}

export function buildScenery() {
  const b = new MeshBuilder();
  const rand = mulberry32(4242);
  const white = hexRgb('#f4f1e8'), red = hexRgb('#c8452c'), dark = hexRgb('#3a3f4a');

  // Pine forest wherever the slope is gentle and above the beach.
  let planted = 0;
  for (let i = 0; i < 2600 && planted < 620; i++) {
    const x = (rand() * 2 - 1) * 2400, z = (rand() * 2 - 1) * 2400;
    const h = terrainHeight(x, z);
    if (h < 4 || h > 74) continue;
    if (Math.abs(x - RUNWAY.x) < 120 && Math.abs(z - RUNWAY.z) < 320) continue;
    const s = 0.8 + rand() * 0.9;
    b.box([x, h + 3 * s, z], [0.9 * s, 3.4 * s, 0.9 * s], hexRgb('#6b4a2f'));
    const green = mixHex('#2e6b3e', '#4c8a4a', rand());
    b.cone([x, h + 5 * s, z], 5.2 * s, 13 * s, green, 7);
    b.cone([x, h + 11 * s, z], 3.6 * s, 10 * s, green, 7);
    planted++;
  }

  // Village on the central islet: white cottages, terracotta roofs, a jetty.
  const roofs = ['#c8452c', '#d96f3c', '#a83e2e', '#e08a4c'];
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2, rr = 40 + rand() * 190;
    const x = 180 + Math.cos(a) * rr, z = -620 + Math.sin(a) * rr * 0.8;
    const h = terrainHeight(x, z);
    if (h < 2.5) continue;
    const w = 9 + rand() * 7, d = 8 + rand() * 6, hh = 6 + rand() * 4;
    const yaw = rand() * Math.PI;
    b.box([x, h + hh / 2, z], [w / 2, hh / 2, d / 2], white, yaw);
    b.cone([x, h + hh, z], Math.max(w, d) * 0.72, 5.5, hexRgb(roofs[i % roofs.length]), 4);
  }
  // Church tower with a spire, the village landmark.
  const ch = terrainHeight(180, -620);
  b.box([180, ch + 17, -620], [7, 17, 7], white);
  b.cone([180, ch + 34, -620], 9.5, 20, hexRgb('#37506e'), 4);
  b.box([180, ch + 6, -592], [11, 6, 17], white);
  b.cone([180, ch + 12, -592], 14, 8, red, 4);

  // Lighthouse on the east ridge point.
  const lx = 760, lz = -60, lh = Math.max(terrainHeight(lx, lz), 6);
  for (let i = 0; i < 5; i++) {
    b.box([lx, lh + 6 + i * 11, lz], [7 - i * 0.7, 5.5, 7 - i * 0.7], i % 2 ? red : white, i * 0.12);
  }
  b.box([lx, lh + 62, lz], [5, 4, 5], dark);
  b.cone([lx, lh + 66, lz], 7, 8, dark, 8);

  // Home strip: asphalt, threshold bars, centreline, edge lights, hangars, windsock.
  const { x: rx, z: rz, length: L, width: W, elev } = RUNWAY;
  b.box([rx, elev + 0.7, rz], [W / 2, 0.7, L / 2], hexRgb('#3d434d'));
  for (let i = 0; i < 8; i++) {
    const z = rz - L / 2 + 34 + i * ((L - 68) / 7);
    b.box([rx, elev + 1.48, z], [1.1, 0.06, 13], white);
  }
  for (const end of [-1, 1]) {
    for (let i = -2; i <= 2; i++) {
      b.box([rx + i * 6, elev + 1.48, rz + end * (L / 2 - 14)], [1.6, 0.06, 11], white);
    }
  }
  for (let i = 0; i <= 10; i++) {
    const z = rz - L / 2 + i * (L / 10);
    for (const side of [-1, 1]) {
      b.box([rx + side * (W / 2 + 4), elev + 1.4, z], [0.8, 1.4, 0.8], hexRgb('#ffd98a'));
    }
  }
  // Apron + two hangars + fuel drums east of the strip.
  b.box([rx + 78, elev + 0.3, rz + 90], [52, 0.3, 90], hexRgb('#5a6068'));
  for (const hz of [rz + 40, rz + 140]) {
    b.box([rx + 96, elev + 11, hz], [26, 11, 34], hexRgb('#7d8a99'));
    b.cone([rx + 96, elev + 22, hz], 34, 12, hexRgb('#b5563a'), 4);
    b.box([rx + 69.5, elev + 9, hz], [0.6, 9, 26], dark);
  }
  for (let i = 0; i < 7; i++) {
    b.box([rx + 48 + (i % 3) * 5, elev + 2.4, rz - 60 + Math.floor(i / 3) * 6],
      [2, 2.4, 2], hexRgb(i % 2 ? '#c8452c' : '#e0a83c'));
  }
  // Windsock pole (the sock itself is drawn dynamic, it streams with the wind).
  b.box([rx - 44, elev + 9, rz + 150], [0.5, 9, 0.5], white);
  return b;
}

export function buildClouds() {
  const b = new MeshBuilder();
  const rand = mulberry32(99);
  const col = hexRgb('#ffffff');
  for (let i = 0; i < 34; i++) {
    const x = (rand() * 2 - 1) * 2800, z = (rand() * 2 - 1) * 2800;
    const y = 440 + rand() * 240;
    const puffs = 3 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p++) {
      b.blob([x + (rand() - 0.5) * 130, y + (rand() - 0.5) * 30, z + (rand() - 0.5) * 70],
        48 + rand() * 48, 22 + rand() * 16, 36 + rand() * 28, col, 8, 4);
    }
  }
  return b;
}

// A glowing torus the pilot threads; built once, drawn per ring with a model matrix.
export function buildRingMesh(radius = 26, tube = 1.7) {
  const b = new MeshBuilder();
  const seg = 36, tubeSeg = 8;
  const pt = (i, j) => {
    const a = (i / seg) * Math.PI * 2, t = (j / tubeSeg) * Math.PI * 2;
    const cx = Math.cos(a) * radius, cy = Math.sin(a) * radius;
    return [cx + Math.cos(a) * Math.cos(t) * tube,
            cy + Math.sin(a) * Math.cos(t) * tube,
            Math.sin(t) * tube];
  };
  const col = hexRgb('#ffffff');
  for (let i = 0; i < seg; i++) for (let j = 0; j < tubeSeg; j++) {
    b.quad(pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1), col);
  }
  return b;
}

// Beacon column + pad ring for a parcel drop, drawn scaled/pulsing.
export function buildBeaconMesh() {
  const b = new MeshBuilder();
  const col = hexRgb('#ffffff');
  const seg = 20;
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
    b.quad([Math.cos(a0) * 30, 0, Math.sin(a0) * 30],
           [Math.cos(a1) * 30, 0, Math.sin(a1) * 30],
           [Math.cos(a1) * 30, 150, Math.sin(a1) * 30],
           [Math.cos(a0) * 30, 150, Math.sin(a0) * 30], col);
    b.quad([Math.cos(a0) * 26, 0.6, Math.sin(a0) * 26],
           [Math.cos(a0) * 34, 0.6, Math.sin(a0) * 34],
           [Math.cos(a1) * 34, 0.6, Math.sin(a1) * 34],
           [Math.cos(a1) * 26, 0.6, Math.sin(a1) * 26], col);
  }
  return b;
}
