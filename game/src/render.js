// Pseudo-3D world renderer: perspective projection of islands, volcano,
// rings, runways, carrier, clouds, birds, drops and the objective marker.
// Far-to-near painter's order; everything is vector-drawn, no assets.
import { clamp, wrapAngle } from './random.js';
import { drawSky } from './sky.js';
import { currentObjective, objectivePoint, predictDrop } from './sim.js';

export function makeCamera(sim, view) {
  const p = sim.plane;
  if (view === 'cockpit') {
    return { x: p.x, y: p.y + 2.2, z: p.z, heading: p.heading, pitch: p.pitch * 0.9, roll: p.roll, f: 0 };
  }
  const back = 34, up = 10.5;
  return {
    x: p.x - Math.sin(p.heading) * back,
    y: p.y + up - Math.sin(p.pitch) * back * 0.4,
    z: p.z - Math.cos(p.heading) * back,
    heading: p.heading, pitch: p.pitch * 0.55 - 0.045, roll: p.roll * 0.82, f: 0,
  };
}

export function projector(cam, W, H) {
  const f = H * 0.98;
  const sh = Math.sin(cam.heading), ch = Math.cos(cam.heading);
  const sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch);
  const fwd = [sh * cp, sp, ch * cp];
  const right = [ch, 0, -sh];
  const up = [-sh * sp, cp, -ch * sp];
  const cosR = Math.cos(-cam.roll), sinR = Math.sin(-cam.roll);
  return function project(x, y, z) {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const cz = dx * fwd[0] + dy * fwd[1] + dz * fwd[2];
    if (cz < 6) return null;
    const cx = dx * right[0] + dy * right[1] + dz * right[2];
    const cy = dx * up[0] + dy * up[1] + dz * up[2];
    let sx = (cx / cz) * f, sy = -(cy / cz) * f;
    const rx = sx * cosR - sy * sinR, ry = sx * sinR + sy * cosR;
    return { x: W / 2 + rx, y: H / 2 + ry, z: cz, scale: f / cz };
  };
}

export function renderWorld(ctx, W, H, sim, view) {
  const cam = makeCamera(sim, view);
  drawSky(ctx, W, H, cam, sim.world, sim.time, sim.sortie.sky);
  const project = projector(cam, W, H);
  const drawables = [];
  for (const isl of sim.world.islands) {
    drawables.push({ d: Math.hypot(isl.x - cam.x, isl.z - cam.z), fn: () => drawIsland(ctx, project, isl, sim) });
  }
  for (const cloud of sim.world.clouds) {
    drawables.push({ d: Math.hypot(cloud.x - cam.x, cloud.z - cam.z), fn: () => drawCloud(ctx, project, cloud, sim) });
  }
  drawables.push({ d: Math.hypot(sim.world.carrier.x - cam.x, sim.world.carrier.z - cam.z), fn: () => drawCarrier(ctx, project, sim) });
  for (const f of sim.world.airfields) {
    drawables.push({ d: Math.hypot(f.x - cam.x, f.z - cam.z), fn: () => drawRunway(ctx, project, f, sim) });
  }
  drawables.sort((a, b) => b.d - a.d);
  for (const d of drawables) d.fn();
  drawTrail(ctx, project, sim);
  drawRings(ctx, project, sim);
  drawDrops(ctx, project, sim);
  drawBirds(ctx, project, sim);
  drawObjective(ctx, W, H, project, sim);
  return { cam, project };
}

function poly(ctx, pts, fill) {
  if (pts.some((p) => !p)) return false;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  return true;
}

function drawIsland(ctx, project, isl, sim) {
  const base = project(isl.x, 0, isl.z);
  if (!base || base.z > 15000) return;
  const wHalf = isl.r * base.scale;
  if (base.x < -wHalf * 1.4 || base.x > ctx.canvas.width + wHalf * 1.4) return;
  const peak = project(isl.x, isl.h, isl.z);
  if (!peak) return;
  const hPx = Math.max(4, base.y - peak.y);
  const fog = clamp(base.z / 12000, 0, 0.72);
  // Sea shadow / shallows ring.
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#7fe7ff';
  ctx.beginPath(); ctx.ellipse(base.x, base.y + hPx * 0.04, wHalf * 1.06, Math.max(3, wHalf * 0.13), 0, 0, 6.29); ctx.fill();
  ctx.restore();
  // Ridged cone silhouette, seeded per island.
  const ridge = [];
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = base.x + (t - 0.5) * 2 * wHalf;
    const prof = Math.pow(1 - Math.abs(t - 0.5) * 2, isl.volcano ? 1.15 : 1.55);
    const jag = 1 + Math.sin(isl.seed * 40 + i * 2.7) * 0.10;
    ridge.push([x, base.y - hPx * prof * jag]);
  }
  const grad = ctx.createLinearGradient(0, peak.y, 0, base.y);
  if (isl.volcano) {
    grad.addColorStop(0, '#4a3049'); grad.addColorStop(0.35, '#5e3a4a');
    grad.addColorStop(0.75, '#2e4a4a'); grad.addColorStop(1, '#1c3438');
  } else {
    grad.addColorStop(0, `hsl(${isl.hue} 32% ${34 - fog * 8}%)`);
    grad.addColorStop(0.6, `hsl(${isl.hue} 38% ${22 - fog * 5}%)`);
    grad.addColorStop(1, `hsl(${isl.hue + 30} 42% 14%)`);
  }
  ctx.beginPath();
  ctx.moveTo(base.x - wHalf, base.y);
  for (const [x, y] of ridge) ctx.lineTo(x, y);
  ctx.lineTo(base.x + wHalf, base.y);
  ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
  // Dusk rim light on the sun side.
  ctx.save(); ctx.clip();
  const rim = ctx.createLinearGradient(base.x - wHalf, 0, base.x + wHalf, 0);
  rim.addColorStop(0, 'rgba(255,170,110,0.34)'); rim.addColorStop(0.45, 'rgba(255,170,110,0)');
  rim.addColorStop(1, 'rgba(20,30,80,0.42)');
  ctx.fillStyle = rim;
  ctx.fillRect(base.x - wHalf, peak.y - 4, wHalf * 2, hPx + 8);
  // Pine silhouettes.
  if (base.z < 7000) {
    ctx.fillStyle = 'rgba(8,26,24,0.85)';
    for (const t of isl.trees) {
      const tx = base.x + t.dx * wHalf;
      const prof = Math.pow(Math.max(0, 1 - Math.abs(t.dx)), 1.4);
      const ty = base.y - hPx * prof * (0.55 + Math.abs(t.dz) * 0.3);
      const s = clamp(wHalf * 0.028 * t.s, 1.5, 15);
      ctx.beginPath();
      ctx.moveTo(tx, ty - s * 2.1); ctx.lineTo(tx - s * 0.55, ty); ctx.lineTo(tx + s * 0.55, ty);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
  // Village lights.
  if (base.z < 9500) {
    for (const l of isl.lights) {
      const lx = base.x + l.dx * wHalf;
      const prof = Math.pow(Math.max(0, 1 - Math.abs(l.dx)), 1.35);
      const ly = base.y - hPx * prof * (0.30 + Math.abs(l.dz) * 0.45) - 2;
      const flicker = 0.75 + 0.25 * Math.sin(sim.time * 3 + l.warm * 40);
      ctx.globalAlpha = flicker;
      ctx.fillStyle = l.warm > 0.7 ? '#ffd166' : '#ffb37a';
      const r = clamp(base.scale * 2.6, 1, 3.4);
      ctx.beginPath(); ctx.arc(lx, ly, r, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (isl.lighthouse && base.z < 9000) drawLighthouse(ctx, base, wHalf, hPx, sim);
  if (isl.volcano) drawVolcano(ctx, base, peak, wHalf, hPx, sim);
}

function drawLighthouse(ctx, base, wHalf, hPx, sim) {
  const x = base.x + wHalf * 0.72, y = base.y - hPx * 0.16;
  const h = clamp(hPx * 0.22, 8, 54);
  ctx.fillStyle = '#f2e8d8';
  ctx.fillRect(x - h * 0.09, y - h, h * 0.18, h);
  ctx.fillStyle = '#c94f4f';
  ctx.fillRect(x - h * 0.09, y - h * 0.72, h * 0.18, h * 0.2);
  ctx.fillRect(x - h * 0.09, y - h * 0.34, h * 0.18, h * 0.2);
  const sweep = Math.sin(sim.time * 0.7 + base.x * 0.01);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const beam = ctx.createLinearGradient(x, y - h, x + sweep * h * 7, y - h + h * 0.8);
  beam.addColorStop(0, 'rgba(255,240,190,0.5)'); beam.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + sweep * h * 7, y - h - h * 0.25);
  ctx.lineTo(x + sweep * h * 7, y - h + h * 1.1);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(x, y - h, clamp(h * 0.12, 2, 6), 0, 6.29); ctx.fill();
  ctx.restore();
}

function drawVolcano(ctx, base, peak, wHalf, hPx, sim) {
  // Lava glow + rivers.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(peak.x, peak.y, 2, peak.x, peak.y, wHalf * 0.55);
  glow.addColorStop(0, 'rgba(255,120,40,0.65)');
  glow.addColorStop(0.4, 'rgba(255,70,30,0.22)');
  glow.addColorStop(1, 'rgba(255,70,30,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(peak.x, peak.y, wHalf * 0.55, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(255,150,60,0.55)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const dir = [-0.34, 0.08, 0.4][i];
    ctx.lineWidth = clamp(wHalf * 0.009, 1, 4);
    ctx.beginPath();
    ctx.moveTo(peak.x, peak.y + 2);
    ctx.quadraticCurveTo(
      peak.x + dir * wHalf * 0.7, peak.y + hPx * 0.42,
      peak.x + dir * wHalf * 1.25, base.y - hPx * 0.06);
    ctx.stroke();
  }
  ctx.restore();
  // Smoke plume: deterministic puffs rising and drifting with the wind.
  for (let i = 0; i < 16; i++) {
    const t = (sim.time * 0.045 + i / 16) % 1;
    const px = peak.x + Math.sin(i * 7.3) * wHalf * 0.05 + t * wHalf * 0.85;
    const py = peak.y - t * hPx * 0.85;
    const r = wHalf * (0.05 + t * 0.17);
    ctx.globalAlpha = 0.34 * (1 - t) + 0.04;
    ctx.fillStyle = t < 0.18 ? '#8a6a72' : '#c9c4d8';
    ctx.beginPath(); ctx.arc(px, py, r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function stripCorners(s) {
  const fx = Math.sin(s.heading), fz = Math.cos(s.heading);
  const rx = fz, rz = -fx;
  const hl = s.length / 2, hw = s.width / 2;
  return [
    [s.x - fx * hl - rx * hw, s.y, s.z - fz * hl - rz * hw],
    [s.x - fx * hl + rx * hw, s.y, s.z - fz * hl + rz * hw],
    [s.x + fx * hl + rx * hw, s.y, s.z + fz * hl + rz * hw],
    [s.x + fx * hl - rx * hw, s.y, s.z + fz * hl - rz * hw],
  ];
}

function drawRunway(ctx, project, field, sim) {
  const pts = stripCorners(field).map(([x, y, z]) => project(x, y + 2, z));
  if (!poly(ctx, pts, '#232838')) return;
  const c1 = project(field.x - Math.sin(field.heading) * field.length / 2, field.y + 3, field.z - Math.cos(field.heading) * field.length / 2);
  const c2 = project(field.x + Math.sin(field.heading) * field.length / 2, field.y + 3, field.z + Math.cos(field.heading) * field.length / 2);
  if (c1 && c2) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,246,229,0.9)';
    ctx.lineWidth = clamp(c1.scale * 3, 1, 5);
    ctx.setLineDash([clamp(c1.scale * 26, 4, 30), clamp(c1.scale * 20, 3, 22)]);
    ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.stroke();
    ctx.restore();
  }
  // Edge lights.
  for (let i = 0; i <= 8; i++) {
    const t = i / 8 - 0.5;
    for (const side of [-1, 1]) {
      const fx = Math.sin(field.heading), fz = Math.cos(field.heading);
      const p = project(
        field.x + fx * field.length * t + fz * field.width * 0.55 * side, field.y + 4,
        field.z + fz * field.length * t - fx * field.width * 0.55 * side);
      if (p) {
        ctx.fillStyle = '#7fe7ff';
        ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 2.2, 1, 3.6), 0, 6.29); ctx.fill();
      }
    }
  }
  void sim;
}

function drawCarrier(ctx, project, sim) {
  const c = sim.world.carrier;
  const hull = stripCorners({ ...c, width: c.width * 1.5 }).map(([x, , z]) => project(x, 4, z));
  poly(ctx, hull, '#1a2033');
  const deck = stripCorners(c).map(([x, y, z]) => project(x, y, z));
  if (!poly(ctx, deck, '#39415c')) return;
  const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
  const a = project(c.x - fx * c.length * 0.48, c.y + 1, c.z - fz * c.length * 0.48);
  const b = project(c.x + fx * c.length * 0.48, c.y + 1, c.z + fz * c.length * 0.48);
  if (a && b) {
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = clamp(a.scale * 2.4, 1, 4);
    ctx.setLineDash([clamp(a.scale * 18, 4, 22), clamp(a.scale * 12, 3, 14)]);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.setLineDash([]);
  }
  // Island tower + mast light.
  const tower = project(c.x + fz * c.width * 0.62, c.y + 34, c.z - fx * c.width * 0.62);
  const towerBase = project(c.x + fz * c.width * 0.62, c.y, c.z - fx * c.width * 0.62);
  if (tower && towerBase) {
    ctx.fillStyle = '#2c3550';
    const w = clamp(tower.scale * 22, 3, 42);
    ctx.fillRect(tower.x - w / 2, tower.y, w, towerBase.y - tower.y);
    ctx.fillStyle = Math.sin(sim.time * 4) > 0 ? '#ff5d5d' : '#7a2a2a';
    ctx.beginPath(); ctx.arc(tower.x, tower.y - 4, clamp(tower.scale * 2.4, 1.4, 4), 0, 6.29); ctx.fill();
  }
  // Deck edge lights, green to port, red to starboard.
  for (let i = 0; i <= 10; i++) {
    const t = i / 10 - 0.5;
    for (const side of [-1, 1]) {
      const p = project(c.x + fx * c.length * t + fz * c.width * 0.52 * side, c.y + 2,
        c.z + fz * c.length * t - fx * c.width * 0.52 * side);
      if (p) {
        ctx.fillStyle = side < 0 ? '#ff5d5d' : '#3dffb0';
        ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 2, 1, 3.4), 0, 6.29); ctx.fill();
      }
    }
  }
  // Wake.
  const stern = project(c.x - fx * c.length * 0.7, 1, c.z - fz * c.length * 0.7);
  const bow = project(c.x + fx * c.length * 0.55, 1, c.z + fz * c.length * 0.55);
  if (stern && bow) {
    ctx.save(); ctx.globalAlpha = 0.3; ctx.strokeStyle = '#bfe9ff';
    ctx.lineWidth = clamp(stern.scale * 16, 2, 26); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(bow.x, bow.y); ctx.lineTo(stern.x, stern.y); ctx.stroke();
    ctx.restore();
  }
}

function drawCloud(ctx, project, cloud, sim) {
  const drift = (sim.time * 6) % 400;
  const p = project(cloud.x + drift, cloud.y, cloud.z);
  if (!p || p.z > 14000) return;
  const w = cloud.s * p.scale;
  if (w < 8 || p.x < -w || p.x > ctx.canvas.width + w) return;
  ctx.save();
  for (let i = 0; i < cloud.puff; i++) {
    const ox = (i / (cloud.puff - 1) - 0.5) * w * 1.15;
    const oy = Math.sin(cloud.seed * 20 + i * 2.1) * w * 0.08;
    const r = w * (0.30 - Math.abs(i / (cloud.puff - 1) - 0.5) * 0.22);
    const grad = ctx.createRadialGradient(p.x + ox, p.y + oy - r * 0.35, r * 0.1, p.x + ox, p.y + oy, r);
    grad.addColorStop(0, 'rgba(255,205,190,0.50)');
    grad.addColorStop(0.55, 'rgba(190,170,220,0.30)');
    grad.addColorStop(1, 'rgba(150,150,210,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.ellipse(p.x + ox, p.y + oy, r * 1.25, r * 0.62, 0, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

function drawTrail(ctx, project, sim) {
  if (sim.trail.length < 3) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (let i = 1; i < sim.trail.length; i++) {
    const a = project(sim.trail[i - 1].x, sim.trail[i - 1].y, sim.trail[i - 1].z);
    const b = project(sim.trail[i].x, sim.trail[i].y, sim.trail[i].z);
    if (!a || !b) continue;
    const t = i / sim.trail.length;
    ctx.strokeStyle = `rgba(255,${140 + Math.floor(t * 80)},80,${t * 0.5})`;
    ctx.lineWidth = clamp(b.scale * 2.6 * t, 0.6, 7);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.restore();
}

function drawRings(ctx, project, sim) {
  const obj = currentObjective(sim);
  const route = sim.sortie.route;
  const rings = route === undefined ? [] : sim.world.rings.filter((r) => r.route === route);
  const sorted = [...rings].sort((a, b) =>
    Math.hypot(b.x - sim.plane.x, b.z - sim.plane.z) - Math.hypot(a.x - sim.plane.x, a.z - sim.plane.z));
  for (const ring of sorted) {
    const isNext = obj && obj.type === 'ring' && obj.ring.id === ring.id;
    const done = obj && obj.type === 'ring' && ring.index < obj.ring.index;
    if (done) continue;
    const p = project(ring.x, ring.y, ring.z);
    if (!p || p.z > 9000) continue;
    const rPx = ring.r * p.scale;
    if (rPx < 3) continue;
    const squash = 0.32 + 0.68 * Math.abs(Math.cos(wrapAngle(
      Math.atan2(ring.x - sim.plane.x, ring.z - sim.plane.z) - ring.heading)));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1, squash);
    ctx.globalCompositeOperation = 'lighter';
    const pulse = isNext ? 1 + Math.sin(sim.time * 5) * 0.05 : 1;
    ctx.strokeStyle = isNext ? 'rgba(255,209,102,0.28)' : 'rgba(127,231,255,0.14)';
    ctx.lineWidth = clamp(rPx * 0.30, 3, 30);
    ctx.beginPath(); ctx.arc(0, 0, rPx * pulse, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = isNext ? '#ffd166' : 'rgba(127,231,255,0.75)';
    ctx.lineWidth = clamp(rPx * 0.085, 2, 11);
    ctx.beginPath(); ctx.arc(0, 0, rPx * pulse, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = clamp(rPx * 0.03, 1, 4);
    ctx.beginPath(); ctx.arc(0, 0, rPx * 0.92 * pulse, 0, 6.29); ctx.stroke();
    // Chevron ticks pointing through the gate.
    ctx.fillStyle = isNext ? '#ffd166' : 'rgba(127,231,255,0.8)';
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + sim.time * (isNext ? 0.9 : 0.25);
      const tx = Math.cos(a) * rPx * 1.14, ty = Math.sin(a) * rPx * 1.14;
      ctx.beginPath(); ctx.arc(tx, ty, clamp(rPx * 0.07, 1.6, 7), 0, 6.29); ctx.fill();
    }
    ctx.restore();
    if (isNext) { // light pillar so the gate reads from far away
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createLinearGradient(0, p.y - rPx * 3.4, 0, p.y + rPx * 2.2);
      grad.addColorStop(0, 'rgba(255,209,102,0)');
      grad.addColorStop(0.55, 'rgba(255,209,102,0.20)');
      grad.addColorStop(1, 'rgba(255,209,102,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(p.x - clamp(rPx * 0.16, 2, 20), p.y - rPx * 3.4, clamp(rPx * 0.32, 4, 40), rPx * 5.6);
      ctx.restore();
    }
  }
}

function drawDrops(ctx, project, sim) {
  const obj = currentObjective(sim);
  if (obj && obj.type === 'drop' && sim.state === 'flying') {
    // Target zone + predicted splash marker: the aiming reticle.
    const zone = project(obj.x, obj.y + 2, obj.z);
    if (zone) {
      const rPx = obj.r * zone.scale;
      ctx.save();
      ctx.strokeStyle = obj.fire ? '#ff8a5c' : '#ffd166';
      ctx.lineWidth = 3; ctx.setLineDash([12, 8]);
      ctx.beginPath(); ctx.ellipse(zone.x, zone.y, rPx, rPx * 0.34, 0, 0, 6.29); ctx.stroke();
      ctx.setLineDash([]);
      if (obj.fire) { // flame tongues on the fire front
        for (let i = 0; i < 9; i++) {
          const fx = zone.x + Math.sin(i * 4.7) * rPx * 0.7;
          const fh = (14 + 16 * Math.abs(Math.sin(sim.time * 6 + i * 2.3))) * clamp(zone.scale, 0.2, 1.6);
          const fg = ctx.createLinearGradient(0, zone.y, 0, zone.y - fh);
          fg.addColorStop(0, 'rgba(255,90,30,0.9)'); fg.addColorStop(1, 'rgba(255,200,80,0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.moveTo(fx - 7, zone.y); ctx.lineTo(fx, zone.y - fh); ctx.lineTo(fx + 7, zone.y);
          ctx.closePath(); ctx.fill();
        }
      }
      ctx.restore();
    }
    const pred = predictDrop(sim);
    const pp = project(pred.x, obj.y + 3, pred.z);
    if (pp) {
      const inside = Math.hypot(pred.x - obj.x, pred.z - obj.z) <= obj.r;
      ctx.save();
      ctx.strokeStyle = inside ? '#3dffb0' : '#ffb347';
      ctx.lineWidth = 3.4;
      const s = clamp(pp.scale * 26, 12, 44);
      ctx.beginPath(); ctx.arc(pp.x, pp.y, s * 0.55, 0, 6.29); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pp.x - s, pp.y); ctx.lineTo(pp.x - s * 0.3, pp.y);
      ctx.moveTo(pp.x + s * 0.3, pp.y); ctx.lineTo(pp.x + s, pp.y);
      ctx.moveTo(pp.x, pp.y - s * 0.7); ctx.lineTo(pp.x, pp.y - s * 0.22);
      ctx.moveTo(pp.x, pp.y + s * 0.22); ctx.lineTo(pp.x, pp.y + s * 0.7);
      ctx.stroke();
      ctx.restore();
    }
  }
  for (const d of sim.drops) {
    const p = project(d.x, d.y, d.z);
    if (!p) continue;
    ctx.fillStyle = d.fire ? 'rgba(140,220,255,0.9)' : '#ffd166';
    const s = clamp(p.scale * 7, 3, 18);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, s * 0.7, s, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(p.x, p.y - s); ctx.lineTo(p.x, p.y - s * 2.1); ctx.stroke();
  }
  if (sim.splash && sim.time - sim.splash.t < 1.6) {
    const p = project(sim.splash.x, sim.splash.y, sim.splash.z);
    if (p) {
      const t = (sim.time - sim.splash.t) / 1.6;
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = sim.splash.fire ? '#bfe9ff' : '#ffd166';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, (30 + t * 130) * clamp(p.scale, 0.2, 1.4),
        (10 + t * 42) * clamp(p.scale, 0.2, 1.4), 0, 0, 6.29);
      ctx.stroke();
      ctx.restore();
    }
  }
  // Rescue trawler with flare.
  const objNow = currentObjective(sim);
  if (objNow && objNow.type === 'rescue') {
    const p = project(objNow.x, 8, objNow.z);
    if (p) {
      const s = clamp(p.scale * 60, 8, 90);
      ctx.fillStyle = '#26304d';
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y); ctx.lineTo(p.x + s, p.y);
      ctx.lineTo(p.x + s * 0.7, p.y + s * 0.28); ctx.lineTo(p.x - s * 0.7, p.y + s * 0.28);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8e2d4';
      ctx.fillRect(p.x - s * 0.22, p.y - s * 0.42, s * 0.44, s * 0.42);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = Math.sin(sim.time * 7) > 0 ? '#ff5d5d' : '#ffb3b3';
      ctx.beginPath(); ctx.arc(p.x, p.y - s * 0.62, clamp(s * 0.11, 3, 9), 0, 6.29); ctx.fill();
      ctx.restore();
      if (sim.rescueProgress > 0) {
        ctx.fillStyle = 'rgba(8,12,32,0.75)';
        ctx.fillRect(p.x - 60, p.y - s - 34, 120, 14);
        ctx.fillStyle = '#3dffb0';
        ctx.fillRect(p.x - 57, p.y - s - 31, 114 * sim.rescueProgress, 8);
      }
    }
  }
}

function drawBirds(ctx, project, sim) {
  ctx.save();
  ctx.strokeStyle = 'rgba(16,20,44,0.9)';
  ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  for (const flock of sim.world.birds) {
    for (let i = 0; i < flock.count; i++) {
      const a = flock.phase + sim.time * flock.speed + i * 0.16;
      const bx = flock.cx + Math.cos(a) * flock.r + (i % 3) * 26;
      const bz = flock.cz + Math.sin(a) * flock.r + Math.floor(i / 3) * 30;
      const p = project(bx, flock.y + Math.sin(sim.time * 2 + i) * 6, bz);
      if (!p || p.z > 5200) continue;
      const s = clamp(p.scale * 9, 2.5, 15);
      const flap = Math.sin(sim.time * 9 + i * 1.7) * s * 0.55;
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y - flap);
      ctx.quadraticCurveTo(p.x - s * 0.3, p.y + s * 0.25, p.x, p.y);
      ctx.quadraticCurveTo(p.x + s * 0.3, p.y + s * 0.25, p.x + s, p.y - flap);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawObjective(ctx, W, H, project, sim) {
  const obj = currentObjective(sim);
  if (!obj || sim.state !== 'flying') return;
  const pt = objectivePoint(obj);
  const p = project(pt.x, pt.y, pt.z);
  const dist = Math.round(Math.hypot(pt.x - sim.plane.x, pt.y - sim.plane.y, pt.z - sim.plane.z));
  ctx.save();
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  if (p && p.x > -80 && p.x < W + 80 && p.y > -60 && p.y < H + 60) {
    // Diamond marker + distance, clear of the ring itself.
    const my = p.y - clamp(pt.r * p.scale, 26, 74) - 30;
    ctx.fillStyle = '#ffd166';
    ctx.strokeStyle = 'rgba(8,12,32,0.85)'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, my - 15); ctx.lineTo(p.x + 12, my); ctx.lineTo(p.x, my + 15); ctx.lineTo(p.x - 12, my);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(8,12,32,0.8)';
    const label = `${dist} m`;
    ctx.strokeText(label, p.x, my - 26);
    ctx.fillStyle = '#fff6e5';
    ctx.fillText(label, p.x, my - 26);
  } else {
    // Off-screen edge arrow pointing at the objective.
    const bearing = Math.atan2(pt.x - sim.plane.x, pt.z - sim.plane.z);
    const rel = wrapAngle(bearing - sim.plane.heading);
    const ex = W / 2 + Math.sin(rel) * W * 0.42;
    const ey = H * 0.30 + (Math.cos(rel) < 0 ? H * 0.34 : 0);
    ctx.translate(ex, ey);
    ctx.rotate(rel);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(0, -26); ctx.lineTo(17, 14); ctx.lineTo(0, 5); ctx.lineTo(-17, 14);
    ctx.closePath(); ctx.fill();
    ctx.rotate(-rel);
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(8,12,32,0.8)';
    ctx.strokeText(`${dist} m`, 0, 44);
    ctx.fillStyle = '#fff6e5';
    ctx.fillText(`${dist} m`, 0, 44);
  }
  ctx.restore();
}
