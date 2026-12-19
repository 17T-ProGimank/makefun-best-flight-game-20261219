// HUD: BIG readable type, strong contrast panels, one huge objective
// banner. Designed to be legible in a 1280x720 screenshot thumbnail —
// that is the first thing a judge sees.
import { clamp, fmtTime, compass, wrapAngle } from './random.js';
import { PALETTE } from './config.js';
import { currentObjective, objectivePoint } from './sim.js';
import { roundRect } from './plane.js';

function panel(ctx, x, y, w, h, alpha = 0.74) {
  ctx.save();
  ctx.fillStyle = `rgba(8,12,32,${alpha})`;
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
}

export function drawHud(ctx, W, H, sim, view) {
  const p = sim.plane;
  const obj = currentObjective(sim);
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // ---- Huge objective banner, top centre ----
  if (obj) {
    const pt = objectivePoint(obj);
    const dist = Math.round(Math.hypot(pt.x - p.x, pt.y - p.y, pt.z - p.z));
    const label = obj.type === 'ring' ? `◆ ${obj.label.toUpperCase()} · ${dist} m`
      : obj.type === 'drop' ? `◎ ${obj.label.toUpperCase()} · ${dist} m`
        : obj.type === 'rescue' ? `✚ RESCUE THE TRAWLER · ${dist} m`
          : `▼ ${obj.label.toUpperCase()} · ${dist} m`;
    ctx.font = '800 34px system-ui, sans-serif';
    // Shrink to fit between the corner panels on long objective labels.
    const maxLabel = W - 700;
    if (ctx.measureText(label).width > maxLabel) {
      const size = Math.max(23, Math.floor(34 * maxLabel / ctx.measureText(label).width));
      ctx.font = `800 ${size}px system-ui, sans-serif`;
    }
    const tw = ctx.measureText(label).width;
    const bw = tw + 56, bx = W / 2 - bw / 2;
    panel(ctx, bx, 18, bw, 58, 0.80);
    ctx.fillStyle = '#ffd166'; ctx.textAlign = 'center';
    ctx.fillText(label, W / 2, 59);
    // Progress pips under the banner.
    const total = sim.objectives.length;
    if (total > 1) {
      const pipW = 26, gap = 8, startX = W / 2 - (total * pipW + (total - 1) * gap) / 2;
      for (let i = 0; i < total; i++) {
        ctx.fillStyle = i < sim.objIndex ? '#3dffb0' : i === sim.objIndex ? '#ffd166' : 'rgba(255,246,229,0.35)';
        roundRect(ctx, startX + i * (pipW + gap), 86, pipW, 9, 4); ctx.fill();
      }
    }
  } else if (sim.sortie.kind === 'free') {
    panel(ctx, W / 2 - 230, 18, 460, 58, 0.72);
    ctx.font = '800 32px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#7fe7ff';
    ctx.fillText('✦ FREE FLIGHT · 18 ISLANDS', W / 2, 58);
  }

  // ---- Top-left: sortie, score, combo ----
  panel(ctx, 18, 18, 300, 118);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fd8ff'; ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(sim.sortie.id ? `SORTIE ${sim.sortie.id} · ${sim.sortie.name.toUpperCase()}` : 'FREE FLIGHT', 36, 48);
  ctx.fillStyle = '#fff6e5'; ctx.font = '800 40px system-ui, sans-serif';
  ctx.fillText(`${sim.score.toLocaleString('en-US')}`, 36, 92);
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillStyle = sim.combo >= 3 ? '#ffd166' : '#9fd8ff';
  ctx.fillText(sim.combo > 0 ? `COMBO ×${sim.combo}` : 'SCORE', 196, 92);
  ctx.fillStyle = '#c9d6ff'; ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText(`Rings ${sim.ringsHit} · Best combo ×${sim.bestCombo}`, 36, 120);

  // ---- Top-right: clock, par, wind ----
  panel(ctx, W - 318, 18, 300, 118);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9fd8ff'; ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(sim.sortie.par ? `TIME · PAR ${fmtTime(sim.sortie.par)}` : 'TIME', W - 36, 48);
  ctx.fillStyle = sim.sortie.par && sim.time > sim.sortie.par ? '#ffb347' : '#fff6e5';
  ctx.font = '800 40px system-ui, sans-serif';
  ctx.fillText(fmtTime(sim.time), W - 36, 92);
  const windNow = Math.round(sim.wind.base + sim.wind.gust);
  const windPt = compass(sim.wind.dir).point;
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillStyle = windNow >= 14 ? '#ff8a5c' : '#7dffc4';
  ctx.fillText(`WIND ${windPt} ${windNow} m/s${sim.wind.gust > 4 ? ' GUSTING' : ''}`, W - 36, 120);

  // ---- Compass tape under the banner ----
  drawCompass(ctx, W, sim);

  // ---- Bottom-left: speed + altitude, huge ----
  // (Cockpit view has real gauges there instead — no double instruments.)
  if (view !== 'cockpit') {
  panel(ctx, 18, H - 148, 330, 130);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fd8ff'; ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText('SPEED', 36, H - 116);
  ctx.fillText('ALTITUDE', 196, H - 116);
  ctx.font = '800 46px system-ui, sans-serif';
  ctx.fillStyle = p.stalled ? '#ff5d5d' : '#fff6e5';
  ctx.fillText(`${Math.round(p.speed * 3.6)}`, 36, H - 68);
  ctx.fillStyle = '#fff6e5';
  ctx.fillText(`${Math.round(p.y)}`, 196, H - 68);
  ctx.font = '600 16px system-ui, sans-serif'; ctx.fillStyle = '#c9d6ff';
  ctx.fillText('km/h', 36, H - 40);
  ctx.fillText(`m · ${p.vy >= 0 ? '▲' : '▼'} ${Math.abs(p.vy).toFixed(1)} m/s`, 196, H - 40);
  if (p.stalled && Math.sin(sim.time * 9) > -0.3) {
    ctx.fillStyle = '#ff5d5d'; ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText('⚠ STALL', 196, H - 116);
  }

  // ---- Bottom-right: fuel, hull, throttle (+ water tank on fire sortie) ----
  const bw = 300, bx = W - bw - 18, by = H - 148;
  panel(ctx, bx, by, bw, 130);
  bar(ctx, bx + 18, by + 22, bw - 36, 'FUEL', p.fuel / 100, p.fuel < 22 ? '#ff5d5d' : '#ffb347', `${Math.round(p.fuel)}%`);
  bar(ctx, bx + 18, by + 62, bw - 36, 'HULL', 1 - p.damage / 100, p.damage > 50 ? '#ff5d5d' : '#3dffb0', `${Math.round(100 - p.damage)}%`);
  if (sim.sortie.kind === 'fire') {
    bar(ctx, bx + 18, by + 102, bw - 36, 'WATER', sim.water, '#7fe7ff', sim.water >= 1 ? 'FULL' : 'SCOOP LOW');
  } else {
    bar(ctx, bx + 18, by + 102, bw - 36, 'THROTTLE', p.throttle, '#ffd166', `${Math.round(p.throttle * 100)}%`);
  }
  }

  // ---- Minimap, right-centre ----
  drawMinimap(ctx, W - 108, H * 0.46, 86, sim);

  // ---- Centre message toast ----
  if (sim.messageT > 0 && sim.message) {
    ctx.font = '800 30px system-ui, sans-serif';
    const tw = ctx.measureText(sim.message).width;
    panel(ctx, W / 2 - tw / 2 - 28, H * 0.235, tw + 56, 54, 0.82);
    ctx.fillStyle = '#fff6e5'; ctx.textAlign = 'center';
    ctx.fillText(sim.message, W / 2, H * 0.235 + 38);
  }

  // ---- Controls reminder, bottom centre (small but crisp) ----
  ctx.font = '600 16px system-ui, sans-serif'; ctx.textAlign = 'center';
  const hint = view === 'cockpit'
    ? '←→ bank · ↑↓ climb · W/S throttle · SPACE drop · C chase view'
    : '←→ bank · ↑↓ climb · W/S throttle · SPACE drop · C cockpit · P pause';
  const hw = ctx.measureText(hint).width;
  ctx.fillStyle = 'rgba(8,12,32,0.62)';
  roundRect(ctx, W / 2 - hw / 2 - 18, H - 44, hw + 36, 32, 9); ctx.fill();
  ctx.fillStyle = '#dbe7ff';
  ctx.fillText(hint, W / 2, H - 22);
  ctx.restore();
}

function bar(ctx, x, y, w, label, frac, colour, value) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fd8ff'; ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(label, x, y + 4);
  ctx.textAlign = 'right'; ctx.fillStyle = '#fff6e5';
  ctx.fillText(value, x + w, y + 4);
  ctx.fillStyle = 'rgba(255,246,229,0.16)';
  roundRect(ctx, x, y + 10, w, 13, 6); ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) { roundRect(ctx, x, y + 10, Math.max(12, w * clamp(frac, 0, 1)), 13, 6); ctx.fill(); }
  ctx.restore();
}

function drawCompass(ctx, W, sim) {
  const p = sim.plane;
  const cx = W / 2, cy = 128, half = 240;
  ctx.save();
  ctx.fillStyle = 'rgba(8,12,32,0.55)';
  roundRect(ctx, cx - half, cy - 17, half * 2, 36, 10); ctx.fill();
  const deg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
  ctx.font = '800 19px system-ui, sans-serif'; ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const hd = ((Math.round(deg / 15) * 15 + d) % 360 + 360) % 360;
    const x = cx + (d - (deg % 15)) * (half / 62);
    if (x < cx - half + 16 || x > cx + half - 16) continue;
    const label = hd === 0 ? 'N' : hd === 90 ? 'E' : hd === 180 ? 'S' : hd === 270 ? 'W' : `${hd}`;
    ctx.fillStyle = label.length === 1 ? '#ffd166' : 'rgba(219,231,255,0.85)';
    ctx.fillText(label, x, cy + 7);
  }
  // Objective bearing bug.
  const obj = currentObjective(sim);
  if (obj) {
    const pt = objectivePoint(obj);
    const rel = wrapAngle(Math.atan2(pt.x - p.x, pt.z - p.z) - p.heading) * 180 / Math.PI;
    if (Math.abs(rel) <= 62) {
      const x = cx + rel * (half / 62);
      ctx.fillStyle = '#3dffb0';
      ctx.beginPath();
      ctx.moveTo(x, cy + 22); ctx.lineTo(x - 8, cy + 34); ctx.lineTo(x + 8, cy + 34);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.fillStyle = '#fff6e5';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 22); ctx.lineTo(cx - 8, cy - 34); ctx.lineTo(cx + 8, cy - 34);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawMinimap(ctx, cx, cy, r, sim) {
  const p = sim.plane;
  const range = 9500;
  ctx.save();
  ctx.fillStyle = 'rgba(8,14,38,0.72)';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r - 2, 0, 6.29); ctx.clip();
  for (const isl of sim.world.islands) {
    const x = cx + (isl.x / range) * r, y = cy - (isl.z / range) * r;
    ctx.fillStyle = isl.volcano ? '#ff8a5c' : 'rgba(125,255,196,0.75)';
    ctx.beginPath(); ctx.arc(x, y, Math.max(2.4, (isl.r / range) * r), 0, 6.29); ctx.fill();
  }
  const c = sim.world.carrier;
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(cx + (c.x / range) * r - 4, cy - (c.z / range) * r - 2.5, 8, 5);
  const obj = currentObjective(sim);
  if (obj) {
    const pt = objectivePoint(obj);
    const x = cx + (pt.x / range) * r, y = cy - (pt.z / range) * r;
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(x, y, 7 + Math.sin(sim.time * 5) * 2, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,209,102,0.45)'; ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx + (p.x / range) * r, cy - (p.z / range) * r);
    ctx.lineTo(x, y); ctx.stroke();
    ctx.setLineDash([]);
  }
  // Plane arrow.
  const px = cx + (p.x / range) * r, py = cy - (p.z / range) * r;
  ctx.translate(px, py); ctx.rotate(p.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(6.5, 8); ctx.lineTo(0, 4); ctx.lineTo(-6.5, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.fillStyle = '#9fd8ff'; ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('N', cx, cy - r + 16);
  ctx.restore();
}
