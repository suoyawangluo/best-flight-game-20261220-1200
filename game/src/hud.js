// Glass-cockpit HUD on a 2D overlay: compass tape, speed/altitude tapes,
// artificial horizon, throttle/fuel/damage gauges, mission card and the
// target diamond. Instruments stay lit in every camera mode.
import { clamp, DEG } from './gl.js';
import { knots, feet, headingDeg, objectiveText } from './flight.js';

const INK = '#eaf4ff';
const DIM = 'rgba(190,216,250,.75)';
const AMBER = '#ffb35c';
const GREEN = '#5ee08a';
const RED = '#ff6a5c';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(8,20,38,.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,200,255,.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
}
function label(ctx, text, x, y, size = 12, color = DIM, align = 'center', weight = 600) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Avenir Next","Segoe UI",system-ui,sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

export function drawHud(ctx, W, H, s) {
  ctx.clearRect(0, 0, W, H);
  const p = s.plane;
  if (s.camera === 'cockpit') drawCockpitFrame(ctx, W, H, s);
  drawCompass(ctx, W, p);
  drawTape(ctx, 26, H * 0.30, H * 0.40, knots(p.speed), 20, 'KT', 'IAS',
    v => v % 20 === 0, v => v < 66 ? RED : v > 205 ? AMBER : INK);
  drawTape(ctx, W - 92, H * 0.30, H * 0.40, feet(p.pos[1]), 200, 'FT', 'ALT',
    v => v % 400 === 0, () => INK);
  if (s.camera !== 'cockpit') {
    drawHorizon(ctx, 118, H - 118, 74, p);
    drawGauges(ctx, 216, H - 176, s);
  }
  drawMissionCard(ctx, W, H, s);
  drawReticle(ctx, W, H, s);
  if (s.targetScreen) drawTargetDiamond(ctx, s.targetScreen, s);
  drawWarnings(ctx, W, H, s);
}

function drawCompass(ctx, W, p) {
  const w = Math.min(520, W * 0.52), x = (W - w) / 2, y = 16, h = 44;
  panel(ctx, x, y, w, h);
  const hdg = headingDeg(p);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 9); ctx.clip();
  const pxPerDeg = w / 90;
  for (let abs = Math.floor((hdg - 60) / 5) * 5; abs <= hdg + 60; abs += 5) {
    const deg = ((abs % 360) + 360) % 360;
    const tx = W / 2 + (abs - hdg) * pxPerDeg;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? INK : DIM;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(tx, y + h - 8);
    ctx.lineTo(tx, y + h - (major ? 20 : 14));
    ctx.stroke();
    if (major) {
      const names = { 0: 'N', 30: '03', 60: '06', 90: 'E', 120: '12', 150: '15',
                      180: 'S', 210: '21', 240: '24', 270: 'W', 300: '30', 330: '33' };
      label(ctx, names[deg] ?? '', tx, y + 15, deg % 90 === 0 ? 17 : 13,
        deg === 0 ? AMBER : INK, 'center', 800);
    }
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, y + h + 2); ctx.lineTo(W / 2 + 8, y + h + 2); ctx.lineTo(W / 2, y + h - 8);
  ctx.closePath(); ctx.fill();
  label(ctx, `${String(hdg).padStart(3, '0')}°`, W / 2, y + h + 20, 15, INK, 'center', 800);
}

function drawTape(ctx, x, y, h, value, step, unit, title, isMajor, colorOf) {
  const w = 66;
  panel(ctx, x, y, w, h);
  label(ctx, title, x + w / 2, y + 16, 12, DIM, 'center', 800);
  const midY = y + h / 2;
  const pxPerUnit = (h * 0.42) / (step * 2.4);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 26, w - 6, h - 52, 8); ctx.clip();
  const first = Math.floor((value - step * 3) / step) * step;
  for (let v = first; v < value + step * 3.4; v += step) {
    if (v < 0) continue;
    const ty = midY - (v - value) * pxPerUnit;
    const major = isMajor(v);
    ctx.strokeStyle = DIM; ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x + w - (major ? 18 : 11), ty);
    ctx.lineTo(x + w - 5, ty);
    ctx.stroke();
    if (major) label(ctx, String(v), x + 24, ty, 14, colorOf(v), 'center', 700);
  }
  ctx.restore();
  // Current-value window.
  ctx.beginPath(); ctx.roundRect(x - 4, midY - 17, w + 8, 34, 8);
  ctx.fillStyle = 'rgba(6,16,32,.92)'; ctx.fill();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 1.6; ctx.stroke();
  label(ctx, String(Math.round(value)), x + w / 2 - 8, midY + 1, 21, '#fff', 'center', 800);
  label(ctx, unit, x + w - 13, midY + 5, 10, AMBER, 'center', 800);
}

function drawHorizon(ctx, cx, cy, r, p) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-p.roll);
  const pitchPx = clamp(p.pitch / DEG, -40, 40) * 1.9;
  ctx.fillStyle = '#4d84c2';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6a44';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 1.4;
  for (const d of [-20, -10, 10, 20]) {
    const yy = pitchPx - d * 1.9, ww = d % 20 === 0 ? 30 : 18;
    ctx.beginPath(); ctx.moveTo(-ww, yy); ctx.lineTo(ww, yy); ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol + bank ticks.
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 44, cy); ctx.lineTo(cx - 15, cy); ctx.lineTo(cx - 15, cy + 9);
  ctx.moveTo(cx + 44, cy); ctx.lineTo(cx + 15, cy); ctx.lineTo(cx + 15, cy + 9);
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(cx, cy, 3.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(234,244,255,.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  for (const a of [-60, -30, 0, 30, 60]) {
    const rad = (a - 90) * DEG;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * (r - 9), cy + Math.sin(rad) * (r - 9));
    ctx.lineTo(cx + Math.cos(rad) * (r - 2), cy + Math.sin(rad) * (r - 2));
    ctx.stroke();
  }
  const bankRad = (-p.roll / DEG - 90) * DEG;
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.arc(cx + Math.cos(bankRad) * (r - 13), cy + Math.sin(bankRad) * (r - 13), 4, 0, Math.PI * 2);
  ctx.fill();
}

function gauge(ctx, x, y, w, title, frac, color, text) {
  label(ctx, title, x, y, 11, DIM, 'left', 800);
  ctx.beginPath(); ctx.roundRect(x + 52, y - 6, w, 12, 6);
  ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(x + 52, y - 6, Math.max(4, w * clamp(frac, 0, 1)), 12, 6);
  ctx.fillStyle = color; ctx.fill();
  label(ctx, text, x + 60 + w, y, 12, INK, 'left', 700);
}

function drawGauges(ctx, x, y, s) {
  const p = s.plane;
  panel(ctx, x - 14, y - 26, 252, 128);
  gauge(ctx, x, y, 118, 'THR', p.throttle, AMBER, `${Math.round(p.throttle * 100)}%`);
  gauge(ctx, x, y + 30, 118, 'FUEL', p.fuel / 100, p.fuel < 22 ? RED : GREEN, `${Math.round(p.fuel)}%`);
  gauge(ctx, x, y + 60, 118, 'HULL', 1 - p.damage / 100, p.damage > 55 ? RED : '#7fc4e8',
    `${Math.max(0, Math.round(100 - p.damage))}%`);
  const vs = Math.round(p.vy * 196.85);
  label(ctx, `V/S ${vs >= 0 ? '+' : ''}${vs} fpm`, x, y + 90, 13,
    Math.abs(vs) > 1400 ? AMBER : INK, 'left', 700);
  label(ctx, `AGL ${feet(Math.max(0, p.agl ?? 0))} ft`, x + 128, y + 90, 13, INK, 'left', 700);
}

function drawMissionCard(ctx, W, H, s) {
  const w = 330, h = 118, x = W - w - 24, y = H - h - 24;
  panel(ctx, x, y, w, h);
  label(ctx, 'MORNING ROUTE', x + 18, y + 22, 11, AMBER, 'left', 800);
  label(ctx, `SCORE ${s.score}`, x + w - 18, y + 22, 16, '#fff', 'right', 800);
  label(ctx, objectiveText(s.objective, s.objectiveIndex, s.routeLength),
    x + 18, y + 50, 15, INK, 'left', 700);
  if (s.objective) {
    const d = Math.round(s.objectiveDistance);
    label(ctx, `${d} m to go`, x + 18, y + 76, 13, DIM, 'left', 600);
    // Route pips.
    for (let i = 0; i < s.routeLength; i++) {
      const px = x + 18 + i * 22, py = y + h - 18;
      ctx.beginPath(); ctx.arc(px, py, i === s.objectiveIndex ? 7 : 5, 0, Math.PI * 2);
      ctx.fillStyle = i < s.objectiveIndex ? GREEN : i === s.objectiveIndex ? AMBER : 'rgba(255,255,255,.25)';
      ctx.fill();
    }
    const mm = String(Math.floor(s.elapsed / 60)).padStart(2, '0');
    const ss = String(Math.floor(s.elapsed % 60)).padStart(2, '0');
    label(ctx, `${mm}:${ss}`, x + w - 18, y + h - 18, 15, INK, 'right', 700);
  }
  if (s.combo > 1) label(ctx, `COMBO ×${s.combo}`, x + w - 18, y + 76, 14, AMBER, 'right', 800);
}

function drawReticle(ctx, W, H, s) {
  const cx = W / 2, cy = H / 2;
  ctx.strokeStyle = 'rgba(234,244,255,.85)';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 22, cy);
  ctx.moveTo(cx + 22, cy); ctx.lineTo(cx + 34, cy);
  ctx.moveTo(cx, cy - 30); ctx.lineTo(cx, cy - 22);
  ctx.stroke();
  if (s.plane.stalled) label(ctx, 'STALL', cx, cy + 44, 17, RED, 'center', 800);
}

function drawTargetDiamond(ctx, t, s) {
  const { x, y, behind } = t;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = behind ? RED : AMBER;
  ctx.lineWidth = 2.6;
  const r = 15 + Math.sin(s.time * 5) * 2.5;
  ctx.strokeRect(-r / 1.4, -r / 1.4, r * 1.42, r * 1.42);
  ctx.restore();
  if (!behind) label(ctx, `${Math.round(s.objectiveDistance)} m`, x, y + 30, 13, AMBER, 'center', 800);
}

function drawWarnings(ctx, W, H, s) {
  const msgs = [];
  if (s.plane.fuel <= 0) msgs.push(['ENGINE OUT — GLIDE TO THE STRIP', RED]);
  else if (s.plane.fuel < 18) msgs.push(['LOW FUEL', AMBER]);
  if (s.plane.outOfBounds) msgs.push(['TURN BACK — ROUTE AIRSPACE', AMBER]);
  if (s.plane.agl < 55 && s.plane.vy < -9 && !s.plane.grounded) msgs.push(['PULL UP', RED]);
  if (s.windGust > 0.75) msgs.push(['GUSTING CROSSWIND', DIM]);
  msgs.forEach(([text, color], i) => {
    if (Math.floor(s.time * 2.4) % 2 === 0 || color !== RED)
      label(ctx, text, W / 2, 118 + i * 26, 16, color, 'center', 800);
  });
  if (s.paused) {
    ctx.fillStyle = 'rgba(6,14,28,.45)';
    ctx.fillRect(0, 0, W, H);
    label(ctx, 'PAUSED', W / 2, H / 2 - 14, 42, '#fff', 'center', 800);
    label(ctx, 'P to resume · R to restart', W / 2, H / 2 + 26, 16, DIM, 'center', 600);
  }
}

// Cockpit mode: glareshield, pillars and a lit instrument strip along the bottom.
function drawCockpitFrame(ctx, W, H, s) {
  const p = s.plane;
  const dashY = H - 128;
  const grad = ctx.createLinearGradient(0, dashY - 30, 0, H);
  grad.addColorStop(0, 'rgba(24,28,36,0)');
  grad.addColorStop(0.35, 'rgba(24,28,36,.94)');
  grad.addColorStop(1, '#14181f');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, dashY + 34);
  ctx.quadraticCurveTo(W / 2, dashY - 44, W, dashY + 34);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(20,24,32,.96)';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(W * 0.09, 0); ctx.lineTo(W * 0.045, dashY + 40); ctx.lineTo(0, dashY + 60);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, 0); ctx.lineTo(W * 0.91, 0); ctx.lineTo(W * 0.955, dashY + 40); ctx.lineTo(W, dashY + 60);
  ctx.closePath(); ctx.fill();
  // Lit round gauges on the panel.
  const gauges = [
    ['RPM', p.throttle, AMBER], ['FUEL', p.fuel / 100, p.fuel < 22 ? RED : GREEN],
    ['OIL', 0.72 + Math.sin(s.time * 2) * 0.03, GREEN], ['AMP', 0.55 + p.throttle * 0.3, '#7fc4e8'],
  ];
  gauges.forEach(([name, frac, color], i) => {
    const gx = W / 2 + (i - 1.5) * 108, gy = H - 58, r = 40;
    ctx.beginPath(); ctx.arc(gx, gy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#0c1420'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,160,.75)'; ctx.lineWidth = 2; ctx.stroke();
    for (let t = 0; t <= 10; t++) {
      const a = Math.PI * 0.75 + (t / 10) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(gx + Math.cos(a) * (r - 9), gy + Math.sin(a) * (r - 9));
      ctx.lineTo(gx + Math.cos(a) * (r - 3), gy + Math.sin(a) * (r - 3));
      ctx.strokeStyle = DIM; ctx.lineWidth = 1.4; ctx.stroke();
    }
    const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + Math.cos(na) * (r - 12), gy + Math.sin(na) * (r - 12));
    ctx.strokeStyle = color; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.stroke();
    ctx.fillStyle = '#e8e2d2';
    ctx.beginPath(); ctx.arc(gx, gy, 4.5, 0, Math.PI * 2); ctx.fill();
    label(ctx, name, gx, gy + 22, 11, DIM, 'center', 800);
  });
  label(ctx, 'AURORA POST · AP-7', W / 2, H - 112, 12, 'rgba(255,217,160,.8)', 'center', 800);
}
