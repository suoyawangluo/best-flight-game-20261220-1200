// Minimal WebGL1 renderer: one lambert+fog shader, vertex colours, model matrices.
// Everything is built from triangle soup pushed through MeshBuilder, so terrain,
// the aircraft, rings and clouds all share one draw path.

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const DEG = Math.PI / 180;

// Deterministic PRNG so the archipelago is the same on every load.
export function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export function shade(hex, f) {
  const c = hexRgb(hex);
  return [clamp(c[0] * f, 0, 1), clamp(c[1] * f, 0, 1), clamp(c[2] * f, 0, 1)];
}
export function mixHex(a, b, t) {
  const ca = hexRgb(a), cb = hexRgb(b);
  return [lerp(ca[0], cb[0], t), lerp(ca[1], cb[1], t), lerp(ca[2], cb[2], t)];
}

// --- 4x4 matrices (column-major, like WebGL expects) ---
export function matIdentity() {
  return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
}
export function matMultiply(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] +
                   a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}
export function matPerspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), o = new Float32Array(16);
  o[0] = f / aspect; o[5] = f;
  o[10] = (far + near) / (near - far); o[11] = -1;
  o[14] = (2 * far * near) / (near - far);
  return o;
}
export function matLookAt(eye, target, up) {
  const z = norm3(sub3(eye, target));
  const x = norm3(cross3(up, z));
  const y = cross3(z, x);
  const o = matIdentity();
  o[0] = x[0]; o[4] = x[1]; o[8] = x[2];
  o[1] = y[0]; o[5] = y[1]; o[9] = y[2];
  o[2] = z[0]; o[6] = z[1]; o[10] = z[2];
  o[12] = -dot3(x, eye); o[13] = -dot3(y, eye); o[14] = -dot3(z, eye);
  return o;
}
export function matTranslate(x, y, z) {
  const o = matIdentity(); o[12] = x; o[13] = y; o[14] = z; return o;
}
export function matRotateY(a) {
  const c = Math.cos(a), s = Math.sin(a), o = matIdentity();
  o[0] = c; o[8] = s; o[2] = -s; o[10] = c; return o;
}
export function matRotateX(a) {
  const c = Math.cos(a), s = Math.sin(a), o = matIdentity();
  o[5] = c; o[9] = -s; o[6] = s; o[10] = c; return o;
}
export function matRotateZ(a) {
  const c = Math.cos(a), s = Math.sin(a), o = matIdentity();
  o[0] = c; o[4] = -s; o[1] = s; o[5] = c; return o;
}
export function matScale(x, y, z) {
  const o = matIdentity(); o[0] = x; o[5] = y; o[10] = z; return o;
}
export function composeModel(pos, yaw, pitch, roll, scale = 1) {
  let m = matTranslate(pos[0], pos[1], pos[2]);
  m = matMultiply(m, matRotateY(yaw));
  m = matMultiply(m, matRotateX(pitch));
  m = matMultiply(m, matRotateZ(roll));
  if (scale !== 1) m = matMultiply(m, matScale(scale, scale, scale));
  return m;
}
export function transformPoint(m, p) {
  const x = p[0], y = p[1], z = p[2];
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  return [
    (m[0] * x + m[4] * y + m[8] * z + m[12]) / w,
    (m[1] * x + m[5] * y + m[9] * z + m[13]) / w,
    (m[2] * x + m[6] * y + m[10] * z + m[14]) / w,
  ];
}

// --- vec3 helpers ---
export const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function norm3(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

// Triangle-soup builder with flat normals computed per face.
export class MeshBuilder {
  constructor() { this.data = []; }
  tri(a, b, c, color) {
    const n = norm3(cross3(sub3(b, a), sub3(c, a)));
    for (const p of [a, b, c]) this.data.push(p[0], p[1], p[2], n[0], n[1], n[2], color[0], color[1], color[2]);
  }
  quad(a, b, c, d, color) { this.tri(a, b, c, color); this.tri(a, c, d, color); }
  // Axis-aligned box centred at c with half-extents h, optionally yawed.
  box(c, h, color, yaw = 0) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const P = (x, y, z) => [c[0] + x * cs + z * sn, c[1] + y, c[2] - x * sn + z * cs];
    const [x, y, z] = h;
    const v = [
      P(-x,-y,-z), P(x,-y,-z), P(x,y,-z), P(-x,y,-z),
      P(-x,-y, z), P(x,-y, z), P(x,y, z), P(-x,y, z)];
    const top = shadeArr(color, 1.12), side = color, dark = shadeArr(color, 0.72);
    this.quad(v[3], v[2], v[6], v[7], top);
    this.quad(v[1], v[0], v[4], v[5], dark);
    this.quad(v[0], v[3], v[7], v[4], side);
    this.quad(v[2], v[1], v[5], v[6], shadeArr(color, 0.9));
    this.quad(v[4], v[7], v[6], v[5], shadeArr(color, 1.04));
    this.quad(v[1], v[2], v[3], v[0], dark);
  }
  // Tapered prism along local Z: front ring (z0, half w0/h0, centre y0) to back ring.
  prism(z0, w0, h0, y0, z1, w1, h1, y1, color) {
    const A = [[-w0, y0 - h0, z0], [w0, y0 - h0, z0], [w0, y0 + h0, z0], [-w0, y0 + h0, z0]];
    const B = [[-w1, y1 - h1, z1], [w1, y1 - h1, z1], [w1, y1 + h1, z1], [-w1, y1 + h1, z1]];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(A[i], A[j], B[j], B[i], shadeArr(color, [0.7, 0.92, 1.1, 0.92][i]));
    }
    this.quad(A[3], A[2], A[1], A[0], shadeArr(color, 0.85));
    this.quad(B[0], B[1], B[2], B[3], shadeArr(color, 0.85));
  }
  cone(c, r, h, color, seg = 7) {
    const tip = [c[0], c[1] + h, c[2]];
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      const p0 = [c[0] + Math.cos(a0) * r, c[1], c[2] + Math.sin(a0) * r];
      const p1 = [c[0] + Math.cos(a1) * r, c[1], c[2] + Math.sin(a1) * r];
      this.tri(p0, p1, tip, shadeArr(color, 0.82 + 0.3 * ((i % 2) ? 1 : 0.35)));
    }
  }
  // Squashed sphere blob (clouds, hills, canopy).
  blob(c, rx, ry, rz, color, seg = 9, rings = 5) {
    const pt = (i, j) => {
      const th = (i / seg) * Math.PI * 2, ph = (j / rings) * Math.PI;
      return [c[0] + Math.cos(th) * Math.sin(ph) * rx,
              c[1] + Math.cos(ph) * ry,
              c[2] + Math.sin(th) * Math.sin(ph) * rz];
    };
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const f = 0.86 + 0.22 * (1 - j / rings);
      this.quad(pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j), pt(i, j), shadeArr(color, f));
    }
  }
  get count() { return this.data.length / 9; }
}
export function shadeArr(c, f) {
  return [clamp(c[0] * f, 0, 1), clamp(c[1] * f, 0, 1), clamp(c[2] * f, 0, 1)];
}

const VERT = `
attribute vec3 aPos; attribute vec3 aNorm; attribute vec3 aCol;
uniform mat4 uMVP; uniform mat4 uModel;
varying vec3 vCol; varying vec3 vNorm; varying vec3 vWorld;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vWorld = w.xyz;
  vNorm = mat3(uModel) * aNorm;
  vCol = aCol;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;
const FRAG = `
precision mediump float;
varying vec3 vCol; varying vec3 vNorm; varying vec3 vWorld;
uniform vec3 uCam; uniform vec3 uFog; uniform float uAlpha; uniform float uGlow;
void main() {
  vec3 n = normalize(vNorm);
  vec3 sun = normalize(vec3(0.55, 0.62, 0.35));
  float diff = max(dot(n, sun), 0.0);
  vec3 col = vCol * (0.42 + 0.72 * diff);
  col += vCol * uGlow;
  float d = distance(uCam, vWorld);
  float f = smoothstep(900.0, 4200.0, d);
  col = mix(col, uFog, f * 0.88);
  gl_FragColor = vec4(col, uAlpha);
}`;

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true });
    if (!gl) throw new Error('WebGL unavailable');
    this.gl = gl;
    this.canvas = canvas;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    this.prog = prog;
    this.loc = {};
    for (const n of ['aPos', 'aNorm', 'aCol']) this.loc[n] = gl.getAttribLocation(prog, n);
    for (const n of ['uMVP', 'uModel', 'uCam', 'uFog', 'uAlpha', 'uGlow'])
      this.loc[n] = gl.getUniformLocation(prog, n);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(innerWidth * dpr), h = Math.floor(innerHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
    this.aspect = w / h;
  }
  makeMesh(builder) {
    const gl = this.gl;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.data), gl.STATIC_DRAW);
    return { buf, count: builder.count };
  }
  begin(camPos, viewProj, fogHex) {
    const gl = this.gl;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.viewProj = viewProj;
    gl.uniform3fv(this.loc.uCam, camPos);
    gl.uniform3fv(this.loc.uFog, hexRgb(fogHex));
  }
  draw(mesh, model, { alpha = 1, glow = 0 } = {}) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buf);
    const stride = 9 * 4;
    gl.enableVertexAttribArray(this.loc.aPos);
    gl.vertexAttribPointer(this.loc.aPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(this.loc.aNorm);
    gl.vertexAttribPointer(this.loc.aNorm, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(this.loc.aCol);
    gl.vertexAttribPointer(this.loc.aCol, 3, gl.FLOAT, false, stride, 24);
    gl.uniformMatrix4fv(this.loc.uModel, false, model);
    gl.uniformMatrix4fv(this.loc.uMVP, false, matMultiply(this.viewProj, model));
    gl.uniform1f(this.loc.uAlpha, alpha);
    gl.uniform1f(this.loc.uGlow, glow);
    if (alpha < 1) gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    if (alpha < 1) gl.depthMask(true);
  }
}
