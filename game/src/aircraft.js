// The mail plane: a high-wing floatplane built from tapered prisms, so the
// chase camera reads a real aircraft — cowling, canopy, wing struts, tail
// feathers, floats and a spinning prop (drawn separately, it rotates).
import { MeshBuilder, hexRgb } from './gl.js';

const CREAM = hexRgb('#f6ead2');
const ORANGE = hexRgb('#e8762d');
const TEAL = hexRgb('#1f6f78');
const GLASS = hexRgb('#9fd4e8');
const DARK = hexRgb('#33373f');
const WOOD = hexRgb('#8a5a33');

export function buildAircraft() {
  const b = new MeshBuilder();
  // Fuselage: nose (-z is forward) tapering to the tail.
  b.prism(-7.6, 1.55, 1.7, 0.2, -3.4, 1.95, 2.05, 0.35, ORANGE);   // cowling
  b.prism(-3.4, 1.95, 2.05, 0.35, 1.6, 1.85, 1.95, 0.5, CREAM);    // cabin block
  b.prism(1.6, 1.85, 1.95, 0.5, 6.4, 1.05, 1.25, 0.95, CREAM);     // rear taper
  b.prism(6.4, 1.05, 1.25, 0.95, 10.6, 0.42, 0.72, 1.55, ORANGE);  // tail cone
  // Cheatline stripe along the cabin.
  b.box([1.97, 0.15, -0.9], [0.06, 0.42, 4.6], TEAL);
  b.box([-1.97, 0.15, -0.9], [0.06, 0.42, 4.6], TEAL);
  // Canopy glass, slightly proud of the cabin roofline.
  b.blob([0, 2.15, -1.5], 1.55, 1.05, 2.7, GLASS, 9, 5);
  b.box([0, 2.5, -1.5], [0.16, 0.5, 2.9], DARK);                    // canopy spine
  // High wing with orange tips and teal underside band.
  b.box([0, 2.95, -0.9], [11.6, 0.34, 2.15], CREAM);
  b.box([10.9, 2.95, -0.9], [1.5, 0.38, 2.2], ORANGE);
  b.box([-10.9, 2.95, -0.9], [1.5, 0.38, 2.2], ORANGE);
  b.box([0, 2.58, -0.9], [11.6, 0.05, 1.1], TEAL);
  // Aileron hinge lines.
  b.box([7.6, 3.32, 0.95], [3.4, 0.05, 0.16], DARK);
  b.box([-7.6, 3.32, 0.95], [3.4, 0.05, 0.16], DARK);
  // Wing struts down to the floats.
  for (const s of [-1, 1]) {
    b.box([s * 4.4, 0.4, -1.7], [0.17, 2.9, 0.17], DARK);
    b.box([s * 4.4, 0.4, 0.1], [0.17, 2.9, 0.17], DARK);
  }
  // Tail feathers.
  b.box([0, 2.1, 10.2], [4.3, 0.26, 1.35], CREAM);                  // stabiliser
  b.box([3.9, 2.1, 10.2], [0.7, 0.3, 1.4], ORANGE);
  b.box([-3.9, 2.1, 10.2], [0.7, 0.3, 1.4], ORANGE);
  b.prism(8.6, 0.2, 0.4, 2.3, 11.4, 0.2, 2.6, 3.6, TEAL);           // fin
  b.box([0, 4.4, 10.9], [0.24, 1.5, 1.15], ORANGE);                 // rudder flash
  // Floats with step and spreader bars.
  for (const s of [-1, 1]) {
    b.prism(-6.2, 0.85, 0.8, -3.9, -1.5, 1.0, 0.95, -3.75, TEAL);
    b.prism(-1.5, 1.0, 0.95, -3.75, 4.6, 0.55, 0.7, -3.3, TEAL);
    b.box([s * 3.1, -3.55, -4.4], [0.16, 0.16, 0.16], DARK);
    b.box([s * 1.6, -2.2, -3.6], [0.16, 1.7, 0.16], DARK);
    b.box([s * 1.6, -2.2, 1.8], [0.16, 1.7, 0.16], DARK);
  }
  b.box([0, -3.5, -3.4], [3.2, 0.16, 0.16], DARK);
  b.box([0, -3.4, 1.9], [3.2, 0.16, 0.16], DARK);
  // Exhaust stub, pitot, antenna mast + wire hint, nav lights.
  b.box([1.7, -0.9, -5.6], [0.28, 0.28, 1.1], DARK);
  b.box([-6.4, 2.3, -2.4], [0.07, 0.07, 1.3], DARK);
  b.box([0, 3.9, 0.9], [0.09, 0.85, 0.09], DARK);
  b.box([12.45, 2.95, -0.9], [0.22, 0.22, 0.5], hexRgb('#ff4a3c')); // port? starboard green below
  b.box([-12.45, 2.95, -0.9], [0.22, 0.22, 0.5], hexRgb('#37e08a'));
  b.box([0, 1.6, 11.6], [0.2, 0.2, 0.3], hexRgb('#ffffff'));
  return b;
}

// Propeller: two wooden blades + spinner, spun around Z at the nose.
export function buildPropeller() {
  const b = new MeshBuilder();
  b.box([0, 2.6, 0], [0.52, 2.6, 0.14], WOOD);
  b.box([0, -2.6, 0], [0.52, 2.6, 0.14], WOOD);
  b.box([0, 4.9, 0], [0.56, 0.42, 0.16], hexRgb('#f2c14e'));
  b.box([0, -4.9, 0], [0.56, 0.42, 0.16], hexRgb('#f2c14e'));
  b.blob([0, 0, -0.5], 0.72, 0.72, 1.0, ORANGE, 8, 4);
  return b;
}

// Translucent prop disc shown at high rpm.
export function buildPropDisc() {
  const b = new MeshBuilder();
  const seg = 28, col = hexRgb('#cfd8e2');
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
    b.tri([0, 0, 0],
      [Math.cos(a0) * 5.3, Math.sin(a0) * 5.3, 0],
      [Math.cos(a1) * 5.3, Math.sin(a1) * 5.3, 0], col);
  }
  return b;
}

// The parcel: a crate with a little parachute canopy that opens after release.
export function buildParcel() {
  const b = new MeshBuilder();
  b.box([0, 0, 0], [1.15, 0.95, 1.15], hexRgb('#b9824e'));
  b.box([0, 0.98, 0], [1.2, 0.1, 0.34], hexRgb('#e8762d'));
  b.box([0, 0.98, 0], [0.34, 0.1, 1.2], hexRgb('#e8762d'));
  b.box([0, 0, 1.17], [0.85, 0.6, 0.04], hexRgb('#f6ead2')); // address label
  return b;
}
export function buildChute() {
  const b = new MeshBuilder();
  b.blob([0, 3.4, 0], 3.4, 1.5, 3.4, hexRgb('#e8762d'), 10, 4);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.box([Math.cos(a) * 1.9, 1.9, Math.sin(a) * 1.9], [0.05, 1.6, 0.05], hexRgb('#444a55'));
  }
  return b;
}
