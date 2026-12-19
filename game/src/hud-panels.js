// The heads-up display: airspeed and altitude tapes, heading compass strip,
// mini artificial horizon, throttle/fuel/hull bars, mission objective card
// with bearing arrow, archipelago minimap, warning lamps and score/combo.
// Big type, dark glass panels — readable shrunk to a thumbnail.

import { HUD, clamp, compassPoint, headingDegrees, toFeet, toKnots, wrapAngle } from './config.js';
import { ISLANDS, RUNWAYS, heightAt } from './terrain-data.js';
import { heightAboveGround, stallSpeedFor } from './flight-model.js';

/** Rounded dark-glass panel with a cyan edge. */
export function hudPanel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(8,20,32,${alpha})`;
  ctx.strokeStyle = HUD.panelEdge;
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill(); ctx.stroke();
}

export function hudText(ctx, text, x, y, size, colour = HUD.ink, align = 'left', weight = 700) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

/** Draw the full chase-view HUD. state carries mission/score/objective. */
export function drawHud(ctx, w, h, plane, state, time) {
  drawCompassStrip(ctx, w, plane);
  drawAirspeedTape(ctx, 18, h * 0.3, plane);
  drawAltitudeTape(ctx, w - 118, h * 0.3, plane);
  drawMiniHorizon(ctx, 74, h - 196, 52, plane);
  drawEngineBars(ctx, 18, h - 128, plane, state);
  drawObjectiveCard(ctx, w, plane, state, time);
  drawMinimap(ctx, w - 212, h - 212, 194, plane, state, time);
  drawScoreCard(ctx, w, state, time);
  drawWarningLampsHud(ctx, w, h, plane, state, time);
  drawFlightPathMarker(ctx, w, h, plane);
  if (state.message && time < state.messageUntil) {
    drawCentreMessage(ctx, w, h, state.message, state.messageColour);
  }
  if (state.combo > 1 && time < state.comboUntil) {
    hudText(ctx, `COMBO ×${state.combo}`, w / 2, h * 0.165, 34, HUD.warn, 'center', 800);
    const remain = clamp((state.comboUntil - time) / 14, 0, 1);
    ctx.fillStyle = 'rgba(8,20,32,0.7)';
    ctx.fillRect(w / 2 - 90, h * 0.165 + 24, 180, 8);
    ctx.fillStyle = HUD.warn;
    ctx.fillRect(w / 2 - 90, h * 0.165 + 24, 180 * remain, 8);
  }
}

/** Heading strip across the top with cardinal points and a lubber mark. */
export function drawCompassStrip(ctx, w, plane) {
  const stripW = Math.min(560, w * 0.5), x = w / 2 - stripW / 2, y = 14;
  hudPanel(ctx, x, y, stripW, 52);
  const heading = headingDegrees(plane.heading);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, stripW - 8, 44, 8); ctx.clip();
  const pxPerDeg = stripW / 110;
  // Walk absolute degrees so cardinal labels land exactly on their ticks.
  for (let abs = Math.floor((heading - 70) / 5) * 5; abs <= heading + 70; abs += 5) {
    const degValue = ((abs % 360) + 360) % 360;
    const sx = w / 2 + (abs - heading) * pxPerDeg;
    const major = degValue % 30 === 0;
    ctx.strokeStyle = major ? HUD.ink : HUD.dim;
    ctx.lineWidth = major ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(sx, y + 34);
    ctx.lineTo(sx, y + (major ? 20 : 27));
    ctx.stroke();
    if (major) {
      const labels = { 0: 'N', 30: '03', 60: '06', 90: 'E', 120: '12', 150: '15', 180: 'S', 210: '21', 240: '24', 270: 'W', 300: '30', 330: '33' };
      hudText(ctx, labels[degValue], sx, y + 12, degValue % 90 === 0 ? 19 : 14,
        degValue === 0 ? HUD.bad : HUD.ink, 'center', 800);
    }
  }
  ctx.restore();
  ctx.fillStyle = HUD.warn;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, y + 52); ctx.lineTo(w / 2 + 8, y + 52); ctx.lineTo(w / 2, y + 40);
  ctx.closePath(); ctx.fill();
  hudPanel(ctx, w / 2 - 52, y + 56, 104, 34);
  hudText(ctx, `${String(heading).padStart(3, '0')}° ${compassPoint(plane.heading)}`, w / 2, y + 74, 21, HUD.ink, 'center', 800);
}

/** Vertical airspeed tape with stall band and digital readout. */
export function drawAirspeedTape(ctx, x, y, plane) {
  const tapeW = 100, tapeH = 300;
  hudPanel(ctx, x, y, tapeW, tapeH);
  hudText(ctx, 'AIRSPEED', x + tapeW / 2, y + 18, 13, HUD.dim, 'center');
  hudText(ctx, 'KNOTS', x + tapeW / 2, y + 34, 11, HUD.dim, 'center');
  const kt = toKnots(plane.speed);
  const stallKt = toKnots(stallSpeedFor(plane));
  const pxPerKt = 3.1;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 44, tapeW - 8, tapeH - 92, 6); ctx.clip();
  // Stall band below stall speed.
  const stallY = y + tapeH / 2 + (kt - stallKt) * pxPerKt;
  ctx.fillStyle = 'rgba(255,90,78,0.4)';
  ctx.fillRect(x + 4, stallY, tapeW - 8, y + tapeH - stallY);
  for (let v = Math.floor((kt - 60) / 10) * 10; v < kt + 70; v += 10) {
    if (v < 0) continue;
    const sy = y + tapeH / 2 - (v - kt) * pxPerKt;
    ctx.strokeStyle = HUD.ink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + tapeW - 26, sy); ctx.lineTo(x + tapeW - 8, sy); ctx.stroke();
    hudText(ctx, String(v), x + tapeW - 32, sy, 16, HUD.ink, 'right');
  }
  ctx.restore();
  // Current value box with pointer.
  ctx.fillStyle = plane.stalled ? HUD.bad : '#12283c';
  ctx.strokeStyle = HUD.warn; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.roundRect(x + 8, y + tapeH / 2 - 22, tapeW - 16, 44, 7); ctx.fill(); ctx.stroke();
  hudText(ctx, String(kt), x + tapeW / 2, y + tapeH / 2 + 1, 32, '#ffffff', 'center', 800);
  ctx.fillStyle = HUD.warn;
  ctx.beginPath();
  ctx.moveTo(x + tapeW, y + tapeH / 2 - 9); ctx.lineTo(x + tapeW + 13, y + tapeH / 2); ctx.lineTo(x + tapeW, y + tapeH / 2 + 9);
  ctx.closePath(); ctx.fill();
  hudText(ctx, `STALL ${stallKt}`, x + tapeW / 2, y + tapeH - 20, 13, HUD.bad, 'center');
}

/** Vertical altitude tape (feet) with radar-altitude readout. */
export function drawAltitudeTape(ctx, x, y, plane) {
  const tapeW = 100, tapeH = 300;
  hudPanel(ctx, x, y, tapeW, tapeH);
  hudText(ctx, 'ALTITUDE', x + tapeW / 2, y + 18, 13, HUD.dim, 'center');
  hudText(ctx, 'FEET', x + tapeW / 2, y + 34, 11, HUD.dim, 'center');
  const feet = toFeet(Math.max(0, plane.y));
  const pxPerFt = 0.16;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 44, tapeW - 8, tapeH - 92, 6); ctx.clip();
  for (let v = Math.floor((feet - 700) / 200) * 200; v < feet + 800; v += 200) {
    if (v < 0) continue;
    const sy = y + tapeH / 2 - (v - feet) * pxPerFt;
    ctx.strokeStyle = HUD.ink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 8, sy); ctx.lineTo(x + 26, sy); ctx.stroke();
    hudText(ctx, v.toLocaleString('en-US'), x + 32, sy, 15, HUD.ink, 'left');
  }
  ctx.restore();
  ctx.fillStyle = '#12283c';
  ctx.strokeStyle = HUD.cyan; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.roundRect(x + 6, y + tapeH / 2 - 22, tapeW - 12, 44, 7); ctx.fill(); ctx.stroke();
  hudText(ctx, feet.toLocaleString('en-US'), x + tapeW / 2, y + tapeH / 2 + 1, 25, '#ffffff', 'center', 800);
  ctx.fillStyle = HUD.cyan;
  ctx.beginPath();
  ctx.moveTo(x, y + tapeH / 2 - 9); ctx.lineTo(x - 13, y + tapeH / 2); ctx.lineTo(x, y + tapeH / 2 + 9);
  ctx.closePath(); ctx.fill();
  const agl = Math.max(0, Math.round(heightAboveGround(plane) * 3.28084));
  hudText(ctx, `AGL ${agl.toLocaleString('en-US')} ft`, x + tapeW / 2, y + tapeH - 20, 13,
    agl < 300 && !plane.onGround ? HUD.warn : HUD.dim, 'center');
}

/** Small artificial horizon with bank ticks. */
export function drawMiniHorizon(ctx, cx, cy, r, plane) {
  hudPanel(ctx, cx - r - 8, cy - r - 8, (r + 8) * 2, (r + 8) * 2);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.bank);
  const pitchPx = clamp(plane.pitch, -0.6, 0.6) * r * 1.5;
  ctx.fillStyle = '#3d7ab5';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5f36';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-r * 1.6, pitchPx - 1.5, r * 3.2, 3);
  ctx.restore();
  ctx.strokeStyle = HUD.warn; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.6, cy); ctx.lineTo(cx - r * 0.18, cy);
  ctx.moveTo(cx + r * 0.6, cy); ctx.lineTo(cx + r * 0.18, cy);
  ctx.stroke(); ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = HUD.warn; ctx.fill();
  // Bank pointer.
  const ba = clamp(plane.bank, -1.1, 1.1);
  ctx.fillStyle = HUD.ink;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ba);
  ctx.beginPath();
  ctx.moveTo(-6, -r + 2); ctx.lineTo(6, -r + 2); ctx.lineTo(0, -r + 13);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** Throttle, fuel, hull and water bars with vertical speed. */
export function drawEngineBars(ctx, x, y, plane, state) {
  hudPanel(ctx, x, y, 268, 112);
  const bar = (label, frac, colour, row, value) => {
    const by = y + 16 + row * 25;
    hudText(ctx, label, x + 12, by, 13, HUD.dim, 'left');
    ctx.fillStyle = 'rgba(234,246,255,0.16)';
    ctx.beginPath(); ctx.roundRect(x + 74, by - 7, 128, 14, 4); ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.roundRect(x + 74, by - 7, 128 * clamp(frac, 0, 1), 14, 4); ctx.fill();
    hudText(ctx, value, x + 256, by, 14, HUD.ink, 'right');
  };
  bar('THR', plane.throttle, HUD.accent, 0, `${Math.round(plane.throttle * 100)}%`);
  bar('FUEL', plane.fuel / 100, plane.fuel < 18 ? HUD.bad : HUD.good, 1, `${Math.round(plane.fuel)}%`);
  bar('HULL', plane.hull / 100, plane.hull < 35 ? HUD.bad : HUD.good, 2, `${Math.round(plane.hull)}%`);
  const vs = Math.round(plane.vy * 196.85);
  hudText(ctx, `V/S ${vs >= 0 ? '+' : ''}${vs.toLocaleString('en-US')} fpm`, x + 12, y + 96, 14,
    vs < -900 ? HUD.bad : HUD.dim, 'left');
  hudText(ctx, `WIND ${state.windLabel}`, x + 256, y + 96, 14, HUD.dim, 'right');
}

/** Mission card top-left: sortie name, objective, distance + bearing arrow. */
export function drawObjectiveCard(ctx, w, plane, state, time) {
  const x = 18, y = 14, cardW = 348;
  hudPanel(ctx, x, y, cardW, 134);
  hudText(ctx, state.sortieName.toUpperCase(), x + 16, y + 22, 17, HUD.accent, 'left', 800);
  hudText(ctx, state.clockLabel, x + cardW - 16, y + 22, 17, HUD.ink, 'right', 800);
  const objective = state.objective;
  if (objective) {
    hudText(ctx, objective.label, x + 16, y + 52, 19, HUD.ink, 'left', 700);
    if (objective.x !== undefined) {
      const dist = Math.hypot(objective.x - plane.x, objective.z - plane.z);
      const worldBearing = Math.atan2(objective.x - plane.x, -(objective.z - plane.z));
      const rel = wrapAngle(worldBearing - plane.heading);
      // Bearing arrow.
      const ax = x + 34, ay = y + 90;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(rel);
      ctx.fillStyle = HUD.warn;
      ctx.beginPath();
      ctx.moveTo(0, -16); ctx.lineTo(10, 10); ctx.lineTo(0, 4); ctx.lineTo(-10, 10);
      ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.beginPath(); ctx.arc(ax, ay, 20, 0, Math.PI * 2);
      ctx.strokeStyle = HUD.panelEdge; ctx.lineWidth = 1.6; ctx.stroke();
      const distLabel = dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`;
      hudText(ctx, distLabel, x + 66, y + 90, 20, HUD.warn, 'left', 800);
      if (objective.y !== undefined) {
        const dy = Math.round((objective.y - plane.y) * 3.28084);
        hudText(ctx, `${dy >= 0 ? '▲' : '▼'} ${Math.abs(dy).toLocaleString('en-US')} ft`, x + 168, y + 90, 16, HUD.dim, 'left');
      }
    } else {
      hudText(ctx, objective.hint ?? '', x + 16, y + 90, 16, HUD.dim, 'left');
    }
  } else {
    hudText(ctx, state.freeFlight ? 'Free flight — land anywhere' : 'All objectives complete', x + 16, y + 52, 19, HUD.good, 'left');
    hudText(ctx, 'Press Enter for debrief', x + 16, y + 90, 16, HUD.dim, 'left');
  }
  // Objective pips on their own row so they never collide with the text.
  if (state.objectivesTotal > 0) {
    hudText(ctx, `OBJECTIVES ${state.objectivesDone}/${state.objectivesTotal}`, x + 16, y + 118, 12.5, HUD.dim, 'left', 700);
    for (let i = 0; i < state.objectivesTotal; i++) {
      const px = x + cardW - 20 - i * 20;
      ctx.beginPath(); ctx.arc(px, y + 118, 7, 0, Math.PI * 2);
      ctx.fillStyle = i < state.objectivesDone ? HUD.good : 'rgba(234,246,255,0.2)';
      ctx.fill();
      ctx.strokeStyle = HUD.panelEdge; ctx.lineWidth = 1.4; ctx.stroke();
    }
  }
  void time; void w;
}

/** Archipelago minimap: islands, strips, plane arrow, objective marker. */
export function drawMinimap(ctx, x, y, size, plane, state, time) {
  hudPanel(ctx, x, y, size, size);
  const scale = size / 10800;
  const toMap = (wx, wz) => [x + size / 2 + wx * scale, y + size / 2 + wz * scale];
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, size - 6, size - 6, 8); ctx.clip();
  ctx.fillStyle = '#14425e';
  ctx.fillRect(x, y, size, size);
  for (const island of ISLANDS) {
    const [ix, iy] = toMap(island.x, island.z);
    const r = island.radius * scale;
    ctx.beginPath(); ctx.ellipse(ix, iy, r, r * 0.92, 0, 0, Math.PI * 2);
    ctx.fillStyle = island.kind === 'volcano' ? '#6b5a4a' : island.kind === 'atoll' ? '#cbb98a' : '#3f8a4a';
    ctx.fill();
    ctx.beginPath(); ctx.ellipse(ix, iy, r * 0.55, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = island.kind === 'volcano' ? '#8a4a30' : '#2f6e3a';
    ctx.fill();
    if (island.kind === 'volcano') {
      ctx.beginPath(); ctx.arc(ix, iy, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ff6a26'; ctx.fill();
    }
  }
  // Runways as white ticks.
  ctx.strokeStyle = '#f4f7fa'; ctx.lineWidth = 3;
  for (const runway of RUNWAYS) {
    const fx = Math.sin(runway.heading), fz = -Math.cos(runway.heading);
    const [ax, ay] = toMap(runway.cx - fx * runway.length / 2, runway.cz - fz * runway.length / 2);
    const [bx, by] = toMap(runway.cx + fx * runway.length / 2, runway.cz + fz * runway.length / 2);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  // Objective marker, pulsing.
  const objective = state.objective;
  if (objective && objective.x !== undefined) {
    const [ox, oy] = toMap(objective.x, objective.z);
    const pulse = 7 + Math.sin(time * 4.5) * 2.4;
    ctx.beginPath(); ctx.arc(ox, oy, pulse + 5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,210,63,0.55)'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.beginPath(); ctx.arc(ox, oy, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = HUD.warn; ctx.fill();
    // Dotted course line from plane to objective.
    const [px, py] = toMap(plane.x, plane.z);
    ctx.strokeStyle = 'rgba(255,210,63,0.6)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ox, oy); ctx.stroke();
    ctx.setLineDash([]);
  }
  // Plane arrow.
  const [px, py] = toMap(plane.x, plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#12283c'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  hudText(ctx, 'N', x + size / 2, y + 15, 14, HUD.ink, 'center', 800);
  hudText(ctx, 'CINDER ARCHIPELAGO', x + size / 2, y + size - 13, 10.5, HUD.dim, 'center');
}

/** Score + cargo/water status top-right. */
export function drawScoreCard(ctx, w, state, time) {
  const cardW = 252, x = w - cardW - 18, y = 14;
  hudPanel(ctx, x, y, cardW, 92);
  hudText(ctx, 'SCORE', x + 16, y + 22, 13, HUD.dim, 'left');
  hudText(ctx, state.score.toLocaleString('en-US'), x + cardW - 16, y + 24, 27, HUD.ink, 'right', 800);
  hudText(ctx, state.cargoLabel, x + 16, y + 56, 16, state.cargoColour, 'left', 700);
  hudText(ctx, state.viewLabel, x + cardW - 16, y + 56, 14, HUD.dim, 'right');
  if (state.combo > 1 && time < state.comboUntil) {
    hudText(ctx, `COMBO ×${state.combo} ACTIVE`, x + 16, y + 78, 13, HUD.warn, 'left', 800);
  } else {
    hudText(ctx, state.hintLabel, x + 16, y + 78, 13, HUD.dim, 'left');
  }
}

/** Warning lamps row above the engine bars / centre bottom. */
export function drawWarningLampsHud(ctx, w, h, plane, state, time) {
  const lamps = [];
  if (plane.stalled) lamps.push(['⚠ STALL', HUD.bad]);
  if (state.terrainWarning) lamps.push(['⚠ TERRAIN', HUD.bad]);
  if (plane.fuel < 18) lamps.push(['FUEL LOW', HUD.warn]);
  if (plane.gearDown && plane.speed > 62) lamps.push(['GEAR OVERSPEED', HUD.warn]);
  if (!plane.gearDown && heightAboveGround(plane) < 90 && !plane.onGround && plane.vy < -1) lamps.push(['GEAR UP!', HUD.bad]);
  if (plane.flaps) lamps.push(['FLAPS', HUD.good]);
  if (plane.gearDown) lamps.push(['GEAR ▼', HUD.good]);
  if (plane.water > 0.05) lamps.push([`WATER ${Math.round(plane.water * 100)}%`, HUD.cyan]);
  if (!lamps.length) return;
  const lampW = 132, gap = 8;
  const total = lamps.length * lampW + (lamps.length - 1) * gap;
  let x = w / 2 - total / 2;
  const y = h - 52;
  for (const [label, colour] of lamps) {
    const flash = colour === HUD.bad && Math.floor(time * 3.4) % 2 === 0;
    ctx.fillStyle = flash ? 'rgba(90,18,12,0.92)' : 'rgba(8,20,32,0.85)';
    ctx.strokeStyle = colour; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x, y, lampW, 36, 7); ctx.fill(); ctx.stroke();
    hudText(ctx, label, x + lampW / 2, y + 19, 16, colour, 'center', 800);
    x += lampW + gap;
  }
}

/** Flight-path vector marker: where the plane is actually going. */
export function drawFlightPathMarker(ctx, w, h, plane) {
  if (plane.onGround) return;
  const cx = w / 2, cy = h * 0.46 - clamp(plane.vy, -14, 14) * 4.2;
  ctx.strokeStyle = 'rgba(95,224,138,0.95)';
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy); ctx.lineTo(cx - 13, cy);
  ctx.moveTo(cx + 13, cy); ctx.lineTo(cx + 26, cy);
  ctx.moveTo(cx, cy - 13); ctx.lineTo(cx, cy - 22);
  ctx.stroke();
}

/** Big centre-screen event message with a dark backing pill. */
export function drawCentreMessage(ctx, w, h, message, colour = HUD.ink) {
  ctx.font = '800 40px system-ui, sans-serif';
  const textW = ctx.measureText(message).width;
  hudPanel(ctx, w / 2 - textW / 2 - 30, h * 0.27 - 34, textW + 60, 68, 0.82);
  hudText(ctx, message, w / 2, h * 0.27 + 2, 40, colour, 'center', 800);
}

export { heightAt };
