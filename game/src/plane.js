// The aircraft herself: a big, detailed mail-plane in chase view (banking,
// prop blur, nav lights, ember exhaust) and a readable cockpit with round
// gauges, warning lamps and a gunsight reticle.
import { clamp } from './random.js';
import { PLANE } from './config.js';

export function drawPlaneChase(ctx, W, H, sim) {
  const p = sim.plane;
  const cx = W / 2, cy = H * 0.70 - p.pitch * H * 0.10;
  const s = Math.min(W, H) / 800; // plane is LARGE: she is the cover star
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(p.roll * 0.92);
  ctx.scale(s, s * 0.80); // foreshorten: rear three-quarter, not top-down
  const t = sim.time;
  // Ember exhaust puffs behind the tail.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const tt = (t * 2.4 + i / 7) % 1;
    ctx.globalAlpha = (1 - tt) * 0.5;
    ctx.fillStyle = tt < 0.4 ? '#ffb347' : '#ff7a4d';
    ctx.beginPath();
    ctx.arc(Math.sin(i * 9.1) * 7, 96 + tt * 120, 4 + tt * 13, 0, 6.29);
    ctx.fill();
  }
  ctx.restore();
  // Main wing (behind fuselage), slight dihedral + aileron shading.
  const wingGrad = ctx.createLinearGradient(-330, 0, 330, 0);
  wingGrad.addColorStop(0, '#8c3b54'); wingGrad.addColorStop(0.5, '#e8e2d4');
  wingGrad.addColorStop(1, '#8c3b54');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-332, 26); ctx.quadraticCurveTo(-180, -2, -34, 6);
  ctx.lineTo(34, 6); ctx.quadraticCurveTo(180, -2, 332, 26);
  ctx.lineTo(318, 52); ctx.quadraticCurveTo(170, 34, 30, 40);
  ctx.lineTo(-30, 40); ctx.quadraticCurveTo(-170, 34, -318, 52);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,40,0.55)'; ctx.lineWidth = 3; ctx.stroke();
  // Wing stripes + roundels.
  ctx.fillStyle = '#c94f4f';
  ctx.fillRect(-332, 24, 54, 28); ctx.fillRect(278, 24, 54, 28);
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(side * 208, 27, 19, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#3b2a6e';
    ctx.beginPath(); ctx.arc(side * 208, 27, 11, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff6e5';
    ctx.beginPath(); ctx.arc(side * 208, 27, 4.5, 0, 6.29); ctx.fill();
  }
  // Tailplane + fin.
  ctx.fillStyle = '#d9d2c2';
  ctx.beginPath();
  ctx.moveTo(-128, 118); ctx.quadraticCurveTo(0, 100, 128, 118);
  ctx.lineTo(112, 140); ctx.quadraticCurveTo(0, 128, -112, 140);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#c94f4f';
  ctx.beginPath();
  ctx.moveTo(-9, 132); ctx.quadraticCurveTo(-7, 62, 0, 44);
  ctx.quadraticCurveTo(7, 62, 9, 132); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.font = '700 17px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('✉', 0, 96);
  // Fuselage: tapered body seen from behind-above.
  const bodyGrad = ctx.createLinearGradient(-46, 0, 46, 0);
  bodyGrad.addColorStop(0, '#7a4a5e'); bodyGrad.addColorStop(0.28, '#f2e8d8');
  bodyGrad.addColorStop(0.55, '#fff6e5'); bodyGrad.addColorStop(1, '#7a4a5e');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -128);
  ctx.quadraticCurveTo(40, -104, 44, -30);
  ctx.quadraticCurveTo(42, 60, 20, 128);
  ctx.quadraticCurveTo(0, 142, -20, 128);
  ctx.quadraticCurveTo(-42, 60, -44, -30);
  ctx.quadraticCurveTo(-40, -104, 0, -128);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // Mail stripe down the spine.
  ctx.fillStyle = '#c94f4f';
  ctx.beginPath();
  ctx.moveTo(-9, -96); ctx.lineTo(9, -96); ctx.lineTo(6, 118); ctx.lineTo(-6, 118);
  ctx.closePath(); ctx.fill();
  // Canopy glass with aurora reflection.
  const glass = ctx.createLinearGradient(-30, -92, 30, -18);
  glass.addColorStop(0, '#bfe9ff'); glass.addColorStop(0.45, '#3dffb0');
  glass.addColorStop(0.75, '#38c8ff'); glass.addColorStop(1, '#1c2a5e');
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.ellipse(0, -56, 27, 42, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,40,0.7)'; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -97); ctx.lineTo(0, -16); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -56, 27, 15, 0, 0, 6.29); ctx.stroke();
  // Pilot silhouette.
  ctx.fillStyle = 'rgba(24,20,48,0.88)';
  ctx.beginPath(); ctx.arc(0, -66, 11, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -40, 15, 13, 0, 0, 6.29); ctx.fill();
  // Nose + prop blur disc + spinner.
  ctx.fillStyle = '#8c3b54';
  ctx.beginPath(); ctx.ellipse(0, -122, 30, 20, 0, 0, 6.29); ctx.fill(); ctx.stroke();
  ctx.save();
  ctx.globalAlpha = 0.20 + p.throttle * 0.16;
  ctx.fillStyle = '#eaf4ff';
  ctx.beginPath(); ctx.ellipse(0, -128, 118, 17, 0, 0, 6.29); ctx.fill();
  ctx.globalAlpha = 0.5;
  const bladeA = t * (26 + p.throttle * 40);
  for (let i = 0; i < 3; i++) {
    const a = bladeA + i * 2.094;
    ctx.strokeStyle = '#2c2440'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -128);
    ctx.lineTo(Math.cos(a) * 112, -128 + Math.sin(a) * 15);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(0, -128, 12, 0, 6.29); ctx.fill(); ctx.stroke();
  // Landing gear hint + wheel spats.
  ctx.fillStyle = '#3a3450';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(side * 58, 58, 13, 24, side * 0.2, 0, 6.29); ctx.fill();
  }
  // Nav lights: red port, green starboard, white tail strobe.
  const blink = Math.sin(t * 5.2) > 0.55;
  navLight(ctx, -330, 38, '#ff5d5d', blink ? 1 : 0.55);
  navLight(ctx, 330, 38, '#3dffb0', blink ? 0.55 : 1);
  navLight(ctx, 0, 140, '#ffffff', blink ? 1 : 0.25);
  ctx.restore();
}

function navLight(ctx, x, y, colour, alpha) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(x, y, 1, x, y, 26);
  g.addColorStop(0, colour); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, 26, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x, y, 4.4, 0, 6.29); ctx.fill();
  ctx.restore();
}

export function drawCockpit(ctx, W, H, sim) {
  const p = sim.plane;
  const dashY = H * 0.735;
  ctx.save();
  // Windscreen frame + pillars.
  ctx.strokeStyle = 'rgba(16,18,36,0.95)';
  ctx.lineWidth = Math.max(14, W * 0.018);
  ctx.beginPath();
  ctx.moveTo(W * 0.06, H); ctx.lineTo(W * 0.20, dashY - H * 0.06);
  ctx.lineTo(W * 0.36, H * 0.10); ctx.lineTo(W * 0.64, H * 0.10);
  ctx.lineTo(W * 0.80, dashY - H * 0.06); ctx.lineTo(W * 0.94, H);
  ctx.stroke();
  ctx.lineWidth = Math.max(7, W * 0.008);
  ctx.beginPath(); ctx.moveTo(W / 2, H * 0.10); ctx.lineTo(W / 2, dashY - H * 0.10); ctx.stroke();
  // Gunsight reticle.
  const gx = W / 2, gy = H * 0.40;
  ctx.strokeStyle = 'rgba(61,255,176,0.95)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(gx, gy, 44, 0, 6.29); ctx.stroke();
  ctx.beginPath(); ctx.arc(gx, gy, 5, 0, 6.29); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(gx - 78, gy); ctx.lineTo(gx - 24, gy);
  ctx.moveTo(gx + 24, gy); ctx.lineTo(gx + 78, gy);
  ctx.moveTo(gx, gy - 78); ctx.lineTo(gx, gy - 24);
  ctx.moveTo(gx, gy + 24); ctx.lineTo(gx, gy + 78);
  ctx.stroke();
  // Artificial horizon ladder around the reticle.
  ctx.strokeStyle = 'rgba(255,246,229,0.8)'; ctx.lineWidth = 2.6;
  for (const deg of [-20, -10, 10, 20]) {
    const y = gy - deg * 3.4 + p.pitch * 160;
    const wdt = deg % 20 === 0 ? 92 : 56;
    ctx.beginPath();
    ctx.moveTo(gx - wdt, y); ctx.lineTo(gx - 34, y);
    ctx.moveTo(gx + 34, y); ctx.lineTo(gx + wdt, y);
    ctx.stroke();
  }
  // Dashboard.
  const grad = ctx.createLinearGradient(0, dashY, 0, H);
  grad.addColorStop(0, '#2a2f47'); grad.addColorStop(0.12, '#1b1f33'); grad.addColorStop(1, '#0d1020');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, dashY + H * 0.05);
  ctx.quadraticCurveTo(W / 2, dashY - H * 0.055, W, dashY + H * 0.05);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,179,122,0.55)'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, dashY + H * 0.05);
  ctx.quadraticCurveTo(W / 2, dashY - H * 0.055, W, dashY + H * 0.05);
  ctx.stroke();
  // Round gauges: speed, altitude, vario, fuel.
  const gyBase = dashY + H * 0.115;
  const r = Math.min(W, H) * 0.088;
  gauge(ctx, W * 0.30, gyBase, r, 'SPEED', `${Math.round(p.speed * 3.6)}`, 'km/h',
    clamp(p.speed / PLANE.maxSpeed, 0, 1), p.stalled ? '#ff5d5d' : '#7fe7ff');
  gauge(ctx, W * 0.50, gyBase - H * 0.012, r * 1.12, 'ALTITUDE', `${Math.round(p.y)}`, 'metres',
    clamp(p.y / PLANE.ceiling, 0, 1), '#ffd166');
  gauge(ctx, W * 0.68, gyBase, r, 'CLIMB', `${p.vy >= 0 ? '+' : ''}${p.vy.toFixed(1)}`, 'm/s',
    clamp(0.5 + p.vy / 36, 0, 1), '#3dffb0');
  gauge(ctx, W * 0.83, gyBase + H * 0.008, r * 0.82, 'FUEL', `${Math.round(p.fuel)}`, '%',
    clamp(p.fuel / 100, 0, 1), p.fuel < 22 ? '#ff5d5d' : '#ffb347');
  // Warning lamps.
  const lamps = [
    ['STALL', p.stalled, '#ff5d5d'], ['FUEL', p.fuel < 22, '#ffb347'],
    ['HULL', p.damage > 35, '#ff8a5c'], ['GEAR', p.y < 160, '#3dffb0'],
  ];
  ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  lamps.forEach(([label, on, colour], i) => {
    const x = W * (0.065 + i * 0.056), y = gyBase - r * 0.55;
    ctx.fillStyle = on && Math.sin(sim.time * 8) > -0.4 ? colour : 'rgba(70,76,105,0.9)';
    roundRect(ctx, x - 30, y - 15, 60, 30, 7); ctx.fill();
    ctx.fillStyle = on ? '#141830' : '#9aa4c4';
    ctx.fillText(label, x, y + 5);
  });
  // Throttle quadrant.
  const tx = W * 0.115, ty = gyBase + r * 0.75;
  ctx.fillStyle = 'rgba(255,246,229,0.85)';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('THROTTLE', tx, ty - 34);
  ctx.fillStyle = '#39415c'; roundRect(ctx, tx - 52, ty - 22, 104, 16, 8); ctx.fill();
  ctx.fillStyle = '#ffb347'; roundRect(ctx, tx - 52, ty - 22, 104 * p.throttle, 16, 8); ctx.fill();
  // Compass card on the coaming.
  ctx.fillStyle = 'rgba(8,12,32,0.8)';
  roundRect(ctx, W / 2 - 86, dashY - H * 0.085, 172, 42, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(127,231,255,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#fff6e5';
  ctx.font = '800 27px system-ui, sans-serif';
  const deg = Math.round(((p.heading * 180 / Math.PI) % 360 + 360) % 360);
  ctx.fillText(`HDG ${String(deg).padStart(3, '0')}°`, W / 2, dashY - H * 0.085 + 30);
  ctx.restore();
}

function gauge(ctx, x, y, r, label, value, unit, frac, colour) {
  ctx.save();
  ctx.fillStyle = '#10142a';
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(255,246,229,0.75)'; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.strokeStyle = colour; ctx.lineWidth = r * 0.13; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.80, Math.PI * 0.75, Math.PI * 0.75 + frac * Math.PI * 1.5);
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = 'rgba(255,246,229,0.65)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66);
    ctx.lineTo(x + Math.cos(a) * r * 0.74, y + Math.sin(a) * r * 0.74);
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + frac * Math.PI * 1.5;
  ctx.strokeStyle = '#fff6e5'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(na) * r * 0.62, y + Math.sin(na) * r * 0.62); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(x, y, r * 0.09, 0, 6.29); ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff6e5';
  ctx.font = `800 ${Math.round(r * 0.44)}px system-ui, sans-serif`;
  ctx.fillText(value, x, y + r * 0.52);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = `700 ${Math.round(r * 0.21)}px system-ui, sans-serif`;
  ctx.fillText(`${label} · ${unit}`, x, y - r * 0.34);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
