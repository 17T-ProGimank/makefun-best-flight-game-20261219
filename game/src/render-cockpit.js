// Cockpit view: windshield frame, glareshield, a lit six-pack of gauges
// (airspeed, artificial horizon, altimeter, turn coordinator, compass,
// vertical speed), fuel/RPM/hull dials, warning lamps and a yoke that
// moves with the pilot's hands. The world stays visible through the glass.

import { HUD, clamp, headingDegrees, toFeet, toKnots } from './config.js';

/** Draw the whole cockpit overlay. plane + warnings come from the model. */
export function drawCockpit(ctx, w, h, plane, warnings, time) {
  drawWindshieldFrame(ctx, w, h);
  const panelY = h * 0.66;
  drawDashboard(ctx, w, h, panelY);
  const gaugeR = Math.min(w, h) * 0.072;
  const cy = panelY + (h - panelY) * 0.42;
  const spacing = gaugeR * 2.28;
  const startX = w / 2 - spacing * 2.5;
  drawAirspeedGauge(ctx, startX, cy, gaugeR, plane);
  drawArtificialHorizon(ctx, startX + spacing, cy, gaugeR, plane);
  drawAltimeterGauge(ctx, startX + spacing * 2, cy, gaugeR, plane);
  drawTurnCoordinator(ctx, startX + spacing * 3, cy, gaugeR, plane);
  drawCompassGauge(ctx, startX + spacing * 4, cy, gaugeR, plane);
  drawVerticalSpeedGauge(ctx, startX + spacing * 5, cy, gaugeR, plane);
  // Side dials: fuel, RPM, hull, water bucket.
  drawSmallDial(ctx, w * 0.07, cy - gaugeR * 0.55, gaugeR * 0.62, 'FUEL', plane.fuel / 100, plane.fuel < 18 ? HUD.bad : HUD.good);
  drawSmallDial(ctx, w * 0.07, cy + gaugeR * 0.85, gaugeR * 0.62, 'RPM', plane.rpm, HUD.cyan);
  drawSmallDial(ctx, w * 0.93, cy - gaugeR * 0.55, gaugeR * 0.62, 'HULL', plane.hull / 100, plane.hull < 35 ? HUD.bad : HUD.good);
  drawSmallDial(ctx, w * 0.93, cy + gaugeR * 0.85, gaugeR * 0.62, 'WATER', plane.water, HUD.cyan);
  drawWarningLamps(ctx, w, panelY, warnings, time);
  drawYoke(ctx, w / 2, h * 0.975, Math.min(w, h) * 0.115, plane);
  drawThrottleQuadrant(ctx, w * 0.845, h * 0.9, plane);
}

/** Pillars, roof and centre post framing the glass. */
export function drawWindshieldFrame(ctx, w, h) {
  ctx.fillStyle = '#1c222b';
  ctx.beginPath();                                    // left pillar
  ctx.moveTo(0, 0); ctx.lineTo(w * 0.13, 0); ctx.lineTo(w * 0.045, h * 0.72); ctx.lineTo(0, h * 0.72);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();                                    // right pillar
  ctx.moveTo(w, 0); ctx.lineTo(w * 0.87, 0); ctx.lineTo(w * 0.955, h * 0.72); ctx.lineTo(w, h * 0.72);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, w, h * 0.045);                   // roof brow
  ctx.fillRect(w * 0.496, h * 0.045, w * 0.008, h * 0.2);  // centre post stub
  // Sun visors, translucent and tucked up under the brow.
  ctx.fillStyle = 'rgba(28,34,43,0.55)';
  ctx.fillRect(w * 0.17, h * 0.048, w * 0.15, h * 0.038);
  ctx.fillRect(w * 0.68, h * 0.048, w * 0.15, h * 0.038);
  ctx.strokeStyle = 'rgba(140,220,255,0.3)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(w * 0.17, h * 0.048, w * 0.15, h * 0.038);
  ctx.strokeRect(w * 0.68, h * 0.048, w * 0.15, h * 0.038);
  // Glass sheen.
  const sheen = ctx.createLinearGradient(0, 0, w, h * 0.7);
  sheen.addColorStop(0, 'rgba(190,230,255,0.10)');
  sheen.addColorStop(0.4, 'rgba(190,230,255,0)');
  sheen.addColorStop(1, 'rgba(190,230,255,0.05)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h * 0.72);
}

/** Dashboard slab with stitched leather top and rivets. */
export function drawDashboard(ctx, w, h, panelY) {
  const grad = ctx.createLinearGradient(0, panelY, 0, h);
  grad.addColorStop(0, '#2a323d');
  grad.addColorStop(0.12, '#1e252f');
  grad.addColorStop(1, '#12181f');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, panelY + 14);
  ctx.quadraticCurveTo(w / 2, panelY - 16, w, panelY + 14);
  ctx.lineTo(w, h); ctx.lineTo(0, h);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,179,71,0.5)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, panelY + 14);
  ctx.quadraticCurveTo(w / 2, panelY - 16, w, panelY + 14);
  ctx.stroke();
  ctx.fillStyle = '#4a5563';
  for (let i = 0; i < 16; i++) {
    ctx.beginPath();
    ctx.arc(w * (0.03 + i * 0.062), h - 12, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Maker's plate, offset so the yoke column never covers it.
  ctx.fillStyle = '#c9a44a';
  ctx.fillRect(w / 2 - 330, h - 34, 148, 20);
  ctx.fillStyle = '#2c2410';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('EMBER · CINDERWORKS', w / 2 - 256, h - 24);
}

/** Round gauge bezel + face shared by the six-pack. */
export function gaugeFace(ctx, cx, cy, r, label) {
  ctx.beginPath(); ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#39424e'; ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
  ctx.fillStyle = '#0d141c'; ctx.fill();
  const face = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
  face.addColorStop(0, '#1d2a38');
  face.addColorStop(1, '#0a1119');
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = face; ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,255,0.35)';
  ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = HUD.dim;
  ctx.font = `700 ${Math.max(9, r * 0.19)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + r * 0.62);
}

/** Needle from centre at angle a (0 = up, clockwise). */
export function gaugeNeedle(ctx, cx, cy, r, angle, colour = '#ffb347', width = 3.5) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-width / 2, r * 0.18);
  ctx.lineTo(0, -r * 0.82);
  ctx.lineTo(width / 2, r * 0.18);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.11, 0, Math.PI * 2);
  ctx.fillStyle = '#d7e6f2'; ctx.fill();
}

/** Tick ring: count ticks from startAngle sweeping sweep radians. */
export function gaugeTicks(ctx, cx, cy, r, count, startAngle, sweep, labels = null) {
  ctx.strokeStyle = HUD.ink;
  ctx.fillStyle = HUD.ink;
  ctx.font = `700 ${Math.max(9, r * 0.21)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i <= count; i++) {
    const a = startAngle + (i / count) * sweep;
    const major = i % 2 === 0;
    const r0 = r * (major ? 0.8 : 0.87);
    ctx.lineWidth = major ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * r0, cy - Math.cos(a) * r0);
    ctx.lineTo(cx + Math.sin(a) * r * 0.95, cy - Math.cos(a) * r * 0.95);
    ctx.stroke();
    if (labels && labels[i] !== undefined && labels[i] !== null) {
      ctx.fillText(String(labels[i]), cx + Math.sin(a) * r * 0.64, cy - Math.cos(a) * r * 0.64);
    }
  }
}

export function drawAirspeedGauge(ctx, cx, cy, r, plane) {
  gaugeFace(ctx, cx, cy, r, 'KNOTS');
  // Colour arcs: white flap range, green normal, yellow caution, red line.
  const arc = (fromKt, toKt, colour) => {
    const a0 = -2.35 + (fromKt / 200) * 4.7 - Math.PI / 2;
    const a1 = -2.35 + (toKt / 200) * 4.7 - Math.PI / 2;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.9, a0, a1);
    ctx.strokeStyle = colour; ctx.lineWidth = r * 0.09; ctx.stroke();
  };
  arc(35, 80, '#eaf6ff'); arc(47, 160, '#5fe08a'); arc(160, 187, '#ffd23f'); arc(187, 200, '#ff5a4e');
  gaugeTicks(ctx, cx, cy, r, 10, -2.35, 4.7, [0, null, 40, null, 80, null, 120, null, 160, null, 20]);
  const kt = toKnots(plane.speed);
  gaugeNeedle(ctx, cx, cy, r, -2.35 + clamp(kt, 0, 200) / 200 * 4.7);
  ctx.fillStyle = HUD.ink;
  ctx.font = `700 ${r * 0.3}px Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(String(kt), cx, cy + r * 0.36);
}

export function drawArtificialHorizon(ctx, cx, cy, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#39424e'; ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.bank);
  const pitchPx = clamp(plane.pitch, -0.6, 0.6) * r * 1.5;
  ctx.fillStyle = '#3d7ab5';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5f36';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-r * 1.6, pitchPx - 1.5, r * 3.2, 3);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  for (const p of [-20, -10, 10, 20]) {
    const y = pitchPx - p * r * 0.026;
    const half = (p % 20 === 0 ? 0.42 : 0.26) * r;
    ctx.beginPath(); ctx.moveTo(-half, y); ctx.lineTo(half, y); ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx - r * 0.2, cy + r * 0.14);
  ctx.moveTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.2, cy + r * 0.14);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd23f'; ctx.fill();
  ctx.fillStyle = HUD.dim;
  ctx.font = `700 ${Math.max(9, r * 0.19)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('HORIZON', cx, cy + r * 0.78);
}

export function drawAltimeterGauge(ctx, cx, cy, r, plane) {
  gaugeFace(ctx, cx, cy, r, 'FEET ×100');
  gaugeTicks(ctx, cx, cy, r, 10, 0, Math.PI * 2, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, null]);
  const feet = toFeet(Math.max(0, plane.y));
  gaugeNeedle(ctx, cx, cy, r, (feet % 1000) / 1000 * Math.PI * 2);
  gaugeNeedle(ctx, cx, cy, r * 0.62, (feet % 10000) / 10000 * Math.PI * 2, '#53d8fb', 5);
  ctx.fillStyle = HUD.ink;
  ctx.font = `700 ${r * 0.27}px Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(feet.toLocaleString('en-US'), cx, cy + r * 0.38);
}

export function drawTurnCoordinator(ctx, cx, cy, r, plane) {
  gaugeFace(ctx, cx, cy, r, 'TURN');
  ctx.save();
  ctx.translate(cx, cy - r * 0.08);
  ctx.rotate(clamp(plane.bank, -0.7, 0.7) * 0.85);
  ctx.strokeStyle = '#eaf6ff';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.66, r * 0.12); ctx.lineTo(-r * 0.18, -r * 0.05);
  ctx.lineTo(r * 0.18, -r * 0.05); ctx.lineTo(r * 0.66, r * 0.12);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.restore();
  // Slip ball in its curved tube.
  ctx.strokeStyle = 'rgba(234,246,255,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy + r * 0.02, r * 0.52, Math.PI * 0.22, Math.PI * 0.78); ctx.stroke();
  const ballX = cx + clamp(plane.bank * 0.4, -0.4, 0.4) * r;
  ctx.beginPath(); ctx.arc(ballX, cy + r * 0.46, r * 0.11, 0, Math.PI * 2);
  ctx.fillStyle = '#0d141c'; ctx.fill();
  ctx.strokeStyle = HUD.ink; ctx.stroke();
}

export function drawCompassGauge(ctx, cx, cy, r, plane) {
  gaugeFace(ctx, cx, cy, r, 'HEADING');
  const labels = ['N', null, 'E', null, 'S', null, 'W', null, null];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.heading);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.strokeStyle = HUD.ink;
    ctx.lineWidth = i % 3 === 0 ? 2.6 : 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.sin(a) * r * 0.8, -Math.cos(a) * r * 0.8);
    ctx.lineTo(Math.sin(a) * r * 0.95, -Math.cos(a) * r * 0.95);
    ctx.stroke();
    if (labels[i]) {
      ctx.save();
      ctx.translate(Math.sin(a) * r * 0.6, -Math.cos(a) * r * 0.6);
      ctx.rotate(plane.heading);
      ctx.fillStyle = labels[i] === 'N' ? '#ff5a4e' : HUD.ink;
      ctx.font = `700 ${r * 0.3}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(labels[i], 0, 0);
      ctx.restore();
    }
  }
  ctx.restore();
  // Lubber line + digital heading.
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy - r - 2); ctx.lineTo(cx + 6, cy - r - 2); ctx.lineTo(cx, cy - r * 0.82);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = HUD.ink;
  ctx.font = `700 ${r * 0.3}px Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(`${String(headingDegrees(plane.heading)).padStart(3, '0')}°`, cx, cy + r * 0.34);
}

export function drawVerticalSpeedGauge(ctx, cx, cy, r, plane) {
  gaugeFace(ctx, cx, cy, r, 'V/S ×100');
  gaugeTicks(ctx, cx, cy, r, 8, -Math.PI * 0.75, Math.PI * 1.5, [20, 15, 10, 5, 0, 5, 10, 15, 20]);
  const fpm = clamp(plane.vy * 196.85, -2000, 2000);
  gaugeNeedle(ctx, cx, cy, r, (fpm / 2000) * Math.PI * 0.75, fpm < -900 ? HUD.bad : '#ffb347');
}

export function drawSmallDial(ctx, cx, cy, r, label, fraction, colour) {
  gaugeFace(ctx, cx, cy, r, label);
  const a0 = -2.35, sweep = 4.7;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.86, a0 - Math.PI / 2, a0 + sweep - Math.PI / 2);
  ctx.strokeStyle = 'rgba(234,246,255,0.25)'; ctx.lineWidth = r * 0.12; ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.86, a0 - Math.PI / 2, a0 + sweep * clamp(fraction, 0, 1) - Math.PI / 2);
  ctx.strokeStyle = colour; ctx.stroke();
  gaugeNeedle(ctx, cx, cy, r * 0.9, a0 + sweep * clamp(fraction, 0, 1), colour, 3);
  ctx.fillStyle = HUD.ink;
  ctx.font = `700 ${r * 0.34}px Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(clamp(fraction, 0, 1) * 100)}`, cx, cy + r * 0.4);
}

/** Annunciator lamps across the glareshield. */
export function drawWarningLamps(ctx, w, panelY, warnings, time) {
  const lamps = [
    ['STALL', warnings.stall, HUD.bad],
    ['GEAR', warnings.gear, HUD.warn],
    ['FUEL', warnings.fuel, HUD.warn],
    ['TERRAIN', warnings.terrain, HUD.bad],
    ['FLAPS', warnings.flaps, HUD.good],
    ['WATER', warnings.water, HUD.cyan],
  ];
  const lampW = 92, gap = 8;
  const total = lamps.length * lampW + (lamps.length - 1) * gap;
  let x = w / 2 - total / 2;
  const y = panelY - 34;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [label, on, colour] of lamps) {
    const flash = on && (label === 'STALL' || label === 'TERRAIN') && Math.floor(time * 3) % 2 === 0;
    ctx.fillStyle = on ? (flash ? '#3a1410' : colour) : 'rgba(10,18,28,0.82)';
    ctx.strokeStyle = on ? colour : 'rgba(140,220,255,0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(x, y, lampW, 26, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = on && !flash ? '#10161f' : HUD.dim;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(label, x + lampW / 2, y + 14);
    x += lampW + gap;
  }
}

/** The yoke: a W-shaped wheel that rolls and pushes with the controls. */
export function drawYoke(ctx, cx, cy, size, plane) {
  const push = clamp(plane.pitch, -0.6, 0.6) * size * 0.22;
  ctx.save();
  ctx.translate(cx, cy + push);
  ctx.rotate(clamp(plane.bank, -1, 1) * 0.75);
  ctx.strokeStyle = '#39424e';
  ctx.lineWidth = size * 0.09;
  ctx.lineCap = 'round';
  ctx.beginPath();                                     // column
  ctx.moveTo(0, size * 0.55); ctx.lineTo(0, size * 0.08);
  ctx.stroke();
  ctx.strokeStyle = '#222a34';
  ctx.lineWidth = size * 0.11;
  ctx.beginPath();                                     // W wheel
  ctx.moveTo(-size * 0.95, -size * 0.34);
  ctx.quadraticCurveTo(-size * 0.95, size * 0.16, -size * 0.42, size * 0.12);
  ctx.quadraticCurveTo(0, size * 0.02, size * 0.42, size * 0.12);
  ctx.quadraticCurveTo(size * 0.95, size * 0.16, size * 0.95, -size * 0.34);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,179,71,0.65)';
  ctx.lineWidth = size * 0.03;
  ctx.beginPath();
  ctx.moveTo(-size * 0.95, -size * 0.34);
  ctx.quadraticCurveTo(-size * 0.95, size * 0.16, -size * 0.42, size * 0.12);
  ctx.quadraticCurveTo(0, size * 0.02, size * 0.42, size * 0.12);
  ctx.quadraticCurveTo(size * 0.95, size * 0.16, size * 0.95, -size * 0.34);
  ctx.stroke();
  ctx.fillStyle = '#39424e';
  ctx.beginPath(); ctx.arc(0, size * 0.06, size * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.font = `700 ${size * 0.17}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('E', 0, size * 0.07);
  ctx.lineCap = 'butt';
  ctx.restore();
}

/** Throttle quadrant with a lever that tracks the throttle. */
export function drawThrottleQuadrant(ctx, cx, cy, plane) {
  ctx.fillStyle = '#1e252f';
  ctx.strokeStyle = 'rgba(140,220,255,0.4)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(cx - 30, cy - 74, 60, 118, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = HUD.dim;
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THR', cx, cy - 58);
  ctx.strokeStyle = '#4a5563';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(cx, cy - 44); ctx.lineTo(cx, cy + 30); ctx.stroke();
  const leverY = cy + 30 - plane.throttle * 74;
  ctx.fillStyle = '#d84a2a';
  ctx.beginPath(); ctx.roundRect(cx - 17, leverY - 9, 34, 18, 6); ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.font = '700 12px Consolas, monospace';
  ctx.fillText(`${Math.round(plane.throttle * 100)}%`, cx, cy + 56 > cy + 40 ? cy + 52 : cy + 52);
}

/** Magnetic compass ball perched on the glareshield. */
export function drawCompassCardOnGlareshield(ctx, w, panelY, plane) {
  const cx = w / 2, cy = panelY - 58, r = 26;
  ctx.beginPath(); ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
  ctx.fillStyle = '#39424e'; ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.heading);
  ctx.fillStyle = '#10161f';
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.fillStyle = HUD.ink;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [label, a] of [['N', 0], ['E', Math.PI / 2], ['S', Math.PI], ['W', -Math.PI / 2]]) {
    ctx.save();
    ctx.translate(Math.sin(a) * r * 0.62, -Math.cos(a) * r * 0.62);
    ctx.rotate(plane.heading);
    ctx.fillStyle = label === 'N' ? '#ff5a4e' : HUD.ink;
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.moveTo(cx - 5, cy - r - 6); ctx.lineTo(cx + 5, cy - r - 6); ctx.lineTo(cx, cy - r + 4);
  ctx.closePath(); ctx.fill();
}
