// Keyboard + mouse stick. Arrow keys / mouse position pitch and bank;
// W/S work the throttle quadrant, Q/E the rudder pedals.
import { clamp } from './gl.js';

export class Input {
  constructor(canvas, hooks) {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, active: false, lookYaw: 0, lookPitch: 0, dragging: false };
    this.hooks = hooks;
    addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) hooks.onKey?.(e.code);
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    canvas.addEventListener('mousemove', (e) => {
      if (this.mouse.dragging) {
        this.mouse.lookYaw = clamp(this.mouse.lookYaw + e.movementX * 0.004, -2.4, 2.4);
        this.mouse.lookPitch = clamp(this.mouse.lookPitch + e.movementY * 0.003, -0.7, 0.9);
      } else {
        this.mouse.x = (e.clientX / innerWidth - 0.5) * 2;
        this.mouse.y = (e.clientY / innerHeight - 0.5) * 2;
        this.mouse.active = true;
      }
    });
    canvas.addEventListener('mousedown', () => { this.mouse.dragging = true; });
    addEventListener('mouseup', () => {
      this.mouse.dragging = false;
      this.mouse.lookYaw = 0; this.mouse.lookPitch = 0;
    });
    canvas.addEventListener('mouseleave', () => { this.mouse.active = false; });
  }
  sample() {
    const k = this.keys;
    let pitch = 0, roll = 0;
    if (k.has('ArrowUp')) pitch -= 1;      // stick forward = nose down, like a real yoke
    if (k.has('ArrowDown')) pitch += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) roll -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) roll += 1;
    if (!pitch && !roll && this.mouse.active && !this.mouse.dragging) {
      const dz = 0.14;
      if (Math.abs(this.mouse.x) > dz) roll = clamp((Math.abs(this.mouse.x) - dz) * Math.sign(this.mouse.x) * 1.6, -1, 1);
      if (Math.abs(this.mouse.y) > dz) pitch = clamp((Math.abs(this.mouse.y) - dz) * -Math.sign(this.mouse.y) * 1.4, -1, 1);
    }
    return {
      pitch, roll,
      throttle: (k.has('KeyW') || k.has('ShiftLeft') ? 1 : 0) - (k.has('KeyS') || k.has('ControlLeft') ? 1 : 0),
      rudder: (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0),
      brake: k.has('KeyB'),
    };
  }
}
