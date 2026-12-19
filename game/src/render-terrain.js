// Terrain and world objects: the island heightfield mesh, runways with
// threshold markings and approach lights, survey rings, rafts, fires,
// trees, harbour buildings, volcano smoke and lighthouse beams.
// Painter's algorithm throughout — far things first.

import { clamp, mixHex } from './config.js';
import { hash2 } from './rng.js';
import { project, projectPolygon, tracePolygon } from './projection.js';
import { BEACONS, RUNWAYS, VOLCANO, heightAt, surfaceKind } from './terrain-data.js';

const SHADE = { sand: 0, grass: 0, grassDark: 0, rock: 0, volcano: 0 };

/**
 * Draw the heightfield as a grid of shaded quads centred on the camera.
 * Two rings of resolution: fine near the aircraft, coarse to the horizon.
 */
export function drawTerrainMesh(ctx, w, h, camera, palette) {
  const quads = [];
  const layers = [
    { step: 110, half: 17 },     // ~3.7 km fine patch
    { step: 330, half: 15 },     // ~9.9 km coarse apron (under the fine one)
  ];
  for (let li = layers.length - 1; li >= 0; li--) {
    const { step, half } = layers[li];
    const cx = Math.round(camera.x / step), cz = Math.round(camera.z / step);
    for (let gx = cx - half; gx < cx + half; gx++) {
      for (let gz = cz - half; gz < cz + half; gz++) {
        const x0 = gx * step, z0 = gz * step;
        const x1 = x0 + step, z1 = z0 + step;
        const h00 = heightAt(x0, z0), h10 = heightAt(x1, z0);
        const h01 = heightAt(x0, z1), h11 = heightAt(x1, z1);
        const top = Math.max(h00, h10, h01, h11);
        if (top < 0.8) continue;                       // open sea: base fill shows
        if (li === 1 && Math.abs(gx - Math.round(camera.x / step)) < 6
          && Math.abs(gz - Math.round(camera.z / step)) < 6) continue;
        const midX = x0 + step / 2, midZ = z0 + step / 2;
        const dist = Math.hypot(midX - camera.x, midZ - camera.z);
        if (dist > 9500) continue;
        quads.push({ x0, z0, x1, z1, h00, h10, h01, h11, top, dist, step });
      }
    }
  }
  quads.sort((a, b) => b.dist - a.dist);
  for (const q of quads) {
    const pts = projectPolygon(camera, w, h, [
      [q.x0, Math.max(q.h00, -2), q.z0],
      [q.x1, Math.max(q.h10, -2), q.z0],
      [q.x1, Math.max(q.h11, -2), q.z1],
      [q.x0, Math.max(q.h01, -2), q.z1],
    ]);
    if (!pts) continue;
    if (pts.every((p) => p.sx < -80 || p.sx > w + 80 || p.sy < -80 || p.sy > h + 80)) continue;
    const midH = (q.h00 + q.h10 + q.h01 + q.h11) / 4;
    const slope = (Math.max(q.h00, q.h10, q.h01, q.h11) - Math.min(q.h00, q.h10, q.h01, q.h11)) / q.step;
    const kind = surfaceKind(midH, slope, q.x0, q.z0);
    let colour = palette[kind] ?? palette.grass;
    // Slope shading: faces tilted toward the sun catch more light.
    const shade = clamp(0.82 + (q.h00 - q.h11) / (q.step * 1.6), 0.62, 1.18)
      * (0.965 + hash2(Math.round(q.x0 / q.step), Math.round(q.z0 / q.step)) * 0.07);
    colour = shadeColour(colour, shade);
    // Distance fog toward the horizon colour.
    const fogT = clamp((q.dist - 2600) / 6800, 0, 0.82);
    if (fogT > 0) colour = mixHex(toHex(colour), palette.sky[2], fogT);
    tracePolygon(ctx, pts);
    ctx.fillStyle = colour;
    ctx.fill();
    // Foam edge where land meets water.
    if (midH < 5 && q.top > 1.5) {
      ctx.strokeStyle = 'rgba(240,250,255,0.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
}

/** Multiply an rgb()/hex colour by a shade factor. */
export function shadeColour(colour, factor) {
  let r, g, b;
  if (colour.startsWith('#')) {
    r = parseInt(colour.slice(1, 3), 16); g = parseInt(colour.slice(3, 5), 16); b = parseInt(colour.slice(5, 7), 16);
  } else {
    const m = colour.match(/\d+/g); r = +m[0]; g = +m[1]; b = +m[2];
  }
  const c = (v) => clamp(Math.round(v * factor), 0, 255);
  return `rgb(${c(r)},${c(g)},${c(b)})`;
}

function toHex(rgb) {
  if (rgb.startsWith('#')) return rgb;
  const m = rgb.match(/\d+/g);
  return '#' + m.slice(0, 3).map((v) => (+v).toString(16).padStart(2, '0')).join('');
}

/** One runway: asphalt, threshold bars, centreline dashes, edge lights. */
export function drawRunway(ctx, w, h, camera, runway, palette, time) {
  const fx = Math.sin(runway.heading), fz = -Math.cos(runway.heading);
  const rx = -fz, rz = fx;
  const corner = (along, across, lift = 0.6) => [
    runway.cx + fx * along + rx * across,
    runway.elevation + lift,
    runway.cz + fz * along + rz * across,
  ];
  const half = runway.length / 2, hw = runway.width / 2;
  const slab = projectPolygon(camera, w, h, [
    corner(-half, -hw), corner(half, -hw), corner(half, hw), corner(-half, hw),
  ]);
  if (!slab) return;
  tracePolygon(ctx, slab);
  ctx.fillStyle = palette.night > 0.5 ? '#232a33' : '#3c434c';
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,245,250,0.85)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const quad = (a0, a1, c0, c1, fill) => {
    const pts = projectPolygon(camera, w, h, [corner(a0, c0, 0.9), corner(a1, c0, 0.9), corner(a1, c1, 0.9), corner(a0, c1, 0.9)]);
    if (!pts) return;
    tracePolygon(ctx, pts);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  // Threshold piano keys at both ends.
  for (const end of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      quad(end * half - end * 34, end * half - end * 6, i * hw * 0.24 - 2.2, i * hw * 0.24 + 2.2, '#f4f7fa');
    }
  }
  // Centreline dashes.
  for (let a = -half + 60; a < half - 40; a += 64) {
    quad(a, a + 32, -1.4, 1.4, 'rgba(244,247,250,0.92)');
  }
  // Touchdown zone marks.
  for (const end of [-1, 1]) {
    quad(end * (half - 150), end * (half - 96), -hw * 0.45, -hw * 0.2, 'rgba(244,247,250,0.8)');
    quad(end * (half - 150), end * (half - 96), hw * 0.2, hw * 0.45, 'rgba(244,247,250,0.8)');
  }
  // Edge and approach lights — always lit, they read as "runway" from afar.
  const light = (along, across, colour, size) => {
    const [x, y, z] = corner(along, across, 1.6);
    const p = project(camera, w, h, x, y, z);
    if (!p || p.depth > 7000) return;
    const r = clamp(p.scale * size, 1.2, 7);
    ctx.beginPath(); ctx.arc(p.sx, p.sy, r * 2.1, 0, Math.PI * 2);
    ctx.fillStyle = colour.replace('1)', '0.22)');
    ctx.fill();
    ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
  };
  for (let a = -half; a <= half; a += 60) {
    light(a, -hw - 3, 'rgba(255,214,120,1)', 0.9);
    light(a, hw + 3, 'rgba(255,214,120,1)', 0.9);
  }
  // Sequenced approach flashers running toward the threshold (south end).
  for (let i = 1; i <= 6; i++) {
    const on = Math.floor(time * 2.2 + i) % 6 === 0;
    light(-half - i * 55, 0, on ? 'rgba(255,255,255,1)' : 'rgba(160,220,255,1)', on ? 1.5 : 0.9);
  }
  light(-half, -hw, 'rgba(90,255,150,1)', 1.2);
  light(-half, hw, 'rgba(90,255,150,1)', 1.2);
  light(half, -hw, 'rgba(255,90,80,1)', 1.2);
  light(half, hw, 'rgba(255,90,80,1)', 1.2);
}

/** Both strips. */
export function drawRunways(ctx, w, h, camera, palette, time) {
  for (const runway of RUNWAYS) drawRunway(ctx, w, h, camera, runway, palette, time);
}

/** Volcano: lava crater glow, a lava trickle, and the smoke plume. */
export function drawVolcanoPlume(ctx, w, h, camera, palette, time) {
  const summitY = heightAt(VOLCANO.x, VOLCANO.z);
  const crater = project(camera, w, h, VOLCANO.x, summitY + 6, VOLCANO.z);
  if (crater && crater.depth < 9000) {
    const r = clamp(crater.scale * 95, 3, 90);
    const glow = ctx.createRadialGradient(crater.sx, crater.sy, 0, crater.sx, crater.sy, r * 2.4);
    glow.addColorStop(0, 'rgba(255,120,40,0.75)');
    glow.addColorStop(0.4, 'rgba(255,80,30,0.35)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(crater.sx - r * 2.4, crater.sy - r * 2.4, r * 4.8, r * 4.8);
    ctx.beginPath();
    ctx.ellipse(crater.sx, crater.sy, r, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fillStyle = palette.lava;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(crater.sx, crater.sy, r * 0.55, r * 0.19, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
  }
  // Smoke puffs rising and drifting east, recycled by phase.
  for (let i = 0; i < 26; i++) {
    const phase = (time * 0.045 + i / 26) % 1;
    const x = VOLCANO.x + phase * 620 + Math.sin(i * 7.3) * 40;
    const y = summitY + 30 + phase * 560;
    const z = VOLCANO.z - phase * 180 + Math.cos(i * 5.1) * 40;
    const p = project(camera, w, h, x, y, z);
    if (!p || p.depth > 9500) continue;
    const r = clamp(p.scale * (36 + phase * 150), 2, 130);
    ctx.globalAlpha = 0.34 * (1 - phase) + 0.05;
    ctx.fillStyle = palette.night > 0.5 ? '#3a4258' : '#8d9299';
    ctx.beginPath(); ctx.ellipse(p.sx, p.sy, r, r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha *= 0.7;
    ctx.fillStyle = palette.night > 0.5 ? '#4a5470' : '#aeb4ba';
    ctx.beginPath(); ctx.ellipse(p.sx - r * 0.2, p.sy - r * 0.25, r * 0.7, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Trees as trunk + canopy (palm fronds near the beach, pines uphill). */
export function drawTrees(ctx, w, h, camera, trees, palette) {
  const visible = [];
  for (const tree of trees) {
    const dist = Math.hypot(tree.x - camera.x, tree.z - camera.z);
    if (dist > 3400) continue;
    visible.push({ tree, dist });
  }
  visible.sort((a, b) => b.dist - a.dist);
  for (const { tree } of visible) {
    const base = project(camera, w, h, tree.x, tree.h, tree.z);
    const top = project(camera, w, h, tree.x + tree.lean * tree.size, tree.h + tree.size, tree.z);
    if (!base || !top) continue;
    const s = clamp(base.scale, 0.02, 3);
    ctx.strokeStyle = '#5d4630';
    ctx.lineWidth = clamp(s * 0.7, 1, 5);
    ctx.beginPath(); ctx.moveTo(base.sx, base.sy); ctx.lineTo(top.sx, top.sy); ctx.stroke();
    if (tree.palm) {
      ctx.strokeStyle = palette.grassDark;
      ctx.lineWidth = clamp(s * 0.55, 1, 4);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + tree.lean * 4;
        const frond = tree.size * 0.62 * s;
        ctx.beginPath();
        ctx.moveTo(top.sx, top.sy);
        ctx.quadraticCurveTo(
          top.sx + Math.cos(a) * frond * 0.7, top.sy - frond * 0.42,
          top.sx + Math.cos(a) * frond, top.sy + frond * 0.24,
        );
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = palette.grassDark;
      const cw = tree.size * 0.42 * s;
      ctx.beginPath();
      ctx.moveTo(top.sx, top.sy - tree.size * 0.35 * s);
      ctx.lineTo(top.sx - cw, top.sy + tree.size * 0.3 * s);
      ctx.lineTo(top.sx + cw, top.sy + tree.size * 0.3 * s);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = palette.grass;
      ctx.beginPath();
      ctx.moveTo(top.sx, top.sy - tree.size * 0.55 * s);
      ctx.lineTo(top.sx - cw * 0.66, top.sy);
      ctx.lineTo(top.sx + cw * 0.66, top.sy);
      ctx.closePath(); ctx.fill();
    }
  }
}

/** Harbour buildings: shaded walls, pitched roofs, lit windows at night. */
export function drawBuildings(ctx, w, h, camera, buildings, palette, time) {
  const visible = buildings
    .map((b) => ({ b, dist: Math.hypot(b.x - camera.x, b.z - camera.z) }))
    .filter((v) => v.dist < 4200)
    .sort((a, b) => b.dist - a.dist);
  for (const { b } of visible) {
    const cos = Math.cos(b.rot), sin = Math.sin(b.rot);
    const corner = (dx, dy, dz) => [b.x + dx * cos - dz * sin, b.h + dy, b.z + dx * sin + dz * cos];
    const hw = b.w / 2, hd = b.d / 2;
    const faces = [
      { pts: [corner(-hw, 0, hd), corner(hw, 0, hd), corner(hw, b.tall, hd), corner(-hw, b.tall, hd)], shade: 1 },
      { pts: [corner(hw, 0, -hd), corner(hw, 0, hd), corner(hw, b.tall, hd), corner(hw, b.tall, -hd)], shade: 0.78 },
      { pts: [corner(-hw, 0, -hd), corner(-hw, 0, hd), corner(-hw, b.tall, hd), corner(-hw, b.tall, -hd)], shade: 0.88 },
    ];
    for (const face of faces) {
      const pts = projectPolygon(camera, w, h, face.pts);
      if (!pts) continue;
      tracePolygon(ctx, pts);
      ctx.fillStyle = shadeColour(b.wall, face.shade * (palette.night > 0.5 ? 0.45 : 1));
      ctx.fill();
    }
    const roof = projectPolygon(camera, w, h, [
      corner(-hw - 2, b.tall, -hd - 2), corner(hw + 2, b.tall, -hd - 2),
      corner(hw + 2, b.tall, hd + 2), corner(-hw - 2, b.tall, hd + 2),
    ]);
    if (roof) {
      tracePolygon(ctx, roof);
      ctx.fillStyle = shadeColour(b.roof, palette.night > 0.5 ? 0.5 : 1);
      ctx.fill();
    }
    if (palette.night > 0.3) {
      const win = project(camera, w, h, b.x, b.h + b.tall * 0.55, b.z);
      if (win && win.depth < 2600) {
        const flicker = 0.75 + 0.25 * Math.sin(time * 3 + b.x);
        ctx.globalAlpha = flicker;
        ctx.fillStyle = '#ffd98a';
        const s = clamp(win.scale * 2.4, 1.2, 6);
        ctx.fillRect(win.sx - s, win.sy - s * 0.6, s * 0.8, s * 1.1);
        ctx.fillRect(win.sx + s * 0.3, win.sy - s * 0.6, s * 0.8, s * 1.1);
        ctx.globalAlpha = 1;
      }
    }
  }
}

/** A glowing survey ring, oriented to face the approach direction. */
export function drawRing(ctx, w, h, camera, ring, state, time) {
  const centre = project(camera, w, h, ring.x, ring.y, ring.z);
  if (!centre || centre.depth > 8000) return;
  const pulse = 1 + Math.sin(time * 3.2) * 0.03;
  const r = ring.r * centre.scale * pulse;
  const colours = {
    active: ['#ffd23f', 'rgba(255,170,40,0.35)'],
    next: ['rgba(120,220,255,0.75)', 'rgba(90,190,255,0.16)'],
    done: ['rgba(95,224,138,0.5)', 'rgba(95,224,138,0.08)'],
  };
  const [stroke, glow] = colours[state] ?? colours.next;
  ctx.save();
  ctx.translate(centre.sx, centre.sy);
  ctx.rotate(-camera.bank * 0.6);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle = glow; ctx.lineWidth = clamp(r * 0.22, 3, 30); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle = stroke; ctx.lineWidth = clamp(r * 0.075, 2, 11); ctx.stroke();
  // Segment ticks so it reads as a built gate, not a soap bubble.
  ctx.strokeStyle = stroke;
  ctx.lineWidth = clamp(r * 0.05, 1.5, 7);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + time * 0.25;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93);
    ctx.lineTo(Math.cos(a) * r * 1.07, Math.sin(a) * r * 1.07);
    ctx.stroke();
  }
  if (state === 'active') {
    ctx.fillStyle = '#fff7dd';
    ctx.font = `700 ${clamp(r * 0.34, 13, 44)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('▼', 0, -r - clamp(r * 0.3, 12, 36));
  }
  ctx.restore();
}

/** A target raft with a painted bullseye and a bobbing lantern. */
export function drawRaft(ctx, w, h, camera, raft, time, active) {
  const bob = Math.sin(time * 1.4 + raft.x * 0.01) * 0.7;
  const size = 26;
  const pts = projectPolygon(camera, w, h, [
    [raft.x - size, bob, raft.z - size], [raft.x + size, bob, raft.z - size],
    [raft.x + size, bob, raft.z + size], [raft.x - size, bob, raft.z + size],
  ]);
  if (!pts) return;
  tracePolygon(ctx, pts);
  ctx.fillStyle = '#7a5c38'; ctx.fill();
  ctx.strokeStyle = '#543e24'; ctx.lineWidth = 2; ctx.stroke();
  const centre = project(camera, w, h, raft.x, bob + 1, raft.z);
  if (centre) {
    for (const [rr, colour] of [[0.72, '#f4f7fa'], [0.5, '#e2483d'], [0.28, '#f4f7fa'], [0.13, '#e2483d']]) {
      ctx.beginPath();
      ctx.ellipse(centre.sx, centre.sy, size * centre.scale * rr, size * centre.scale * rr * 0.42, 0, 0, Math.PI * 2);
      ctx.fillStyle = colour; ctx.fill();
    }
    if (active) {
      const pulse = 1 + Math.sin(time * 4) * 0.12;
      ctx.beginPath();
      ctx.ellipse(centre.sx, centre.sy, size * centre.scale * pulse, size * centre.scale * 0.42 * pulse, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,210,63,0.9)'; ctx.lineWidth = 3; ctx.stroke();
    }
  }
  // Crates already delivered sit stacked on the raft.
  for (let i = 0; i < (raft.crates ?? 0); i++) {
    drawCrate(ctx, w, h, camera, raft.x - 12 + i * 13, bob + 4, raft.z + 12, 0.3 * i);
  }
}

/** A wooden supply crate, falling or stacked. */
export function drawCrate(ctx, w, h, camera, x, y, z, spin = 0) {
  const p = project(camera, w, h, x, y, z);
  if (!p || p.depth > 6000) return;
  const s = clamp(p.scale * 5.5, 2, 46);
  ctx.save();
  ctx.translate(p.sx, p.sy);
  ctx.rotate(spin);
  ctx.fillStyle = '#a87c46';
  ctx.fillRect(-s / 2, -s / 2, s, s);
  ctx.strokeStyle = '#6d4f28'; ctx.lineWidth = Math.max(1, s * 0.09);
  ctx.strokeRect(-s / 2, -s / 2, s, s);
  ctx.beginPath();
  ctx.moveTo(-s / 2, -s / 2); ctx.lineTo(s / 2, s / 2);
  ctx.moveTo(s / 2, -s / 2); ctx.lineTo(-s / 2, s / 2);
  ctx.stroke();
  ctx.fillStyle = '#e2483d';
  ctx.fillRect(-s * 0.16, -s / 2, s * 0.32, s);
  ctx.restore();
}

/** A slope fire: flame tongues, ember particles and a smoke column. */
export function drawFire(ctx, w, h, camera, fire, time) {
  const groundY = heightAt(fire.x, fire.z);
  const base = project(camera, w, h, fire.x, groundY, fire.z);
  if (!base || base.depth > 8000) return;
  const s = base.scale;
  const width = clamp(46 * s, 6, 240);
  // Scorched patch.
  ctx.beginPath();
  ctx.ellipse(base.sx, base.sy, width, width * 0.34, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,22,18,0.75)'; ctx.fill();
  if (fire.out) {
    ctx.fillStyle = 'rgba(200,205,210,0.5)';
    ctx.beginPath(); ctx.ellipse(base.sx, base.sy - width * 0.3, width * 0.5, width * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    return;
  }
  for (let i = 0; i < 14; i++) {
    const fx = (hash2(i, Math.round(fire.x)) - 0.5) * width * 1.5;
    const flicker = 0.7 + 0.5 * Math.sin(time * 11 + i * 2.4);
    const fh = width * (0.55 + hash2(i, 9) * 0.7) * flicker;
    const fw = width * 0.16;
    const grad = ctx.createLinearGradient(0, base.sy, 0, base.sy - fh);
    grad.addColorStop(0, 'rgba(226,72,29,0.95)');
    grad.addColorStop(0.55, 'rgba(255,140,36,0.9)');
    grad.addColorStop(1, 'rgba(255,210,63,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(base.sx + fx - fw, base.sy);
    ctx.quadraticCurveTo(base.sx + fx - fw * 0.3, base.sy - fh * 0.6, base.sx + fx + Math.sin(time * 7 + i) * fw * 0.5, base.sy - fh);
    ctx.quadraticCurveTo(base.sx + fx + fw * 0.3, base.sy - fh * 0.6, base.sx + fx + fw, base.sy);
    ctx.closePath(); ctx.fill();
  }
  // Smoke column.
  for (let i = 0; i < 8; i++) {
    const phase = (time * 0.12 + i / 8) % 1;
    const p = project(camera, w, h, fire.x + phase * 130, groundY + 40 + phase * 300, fire.z);
    if (!p) continue;
    const r = clamp(p.scale * (24 + phase * 80), 3, 90);
    ctx.globalAlpha = 0.3 * (1 - phase);
    ctx.fillStyle = '#4a423c';
    ctx.beginPath(); ctx.ellipse(p.sx, p.sy, r, r * 0.75, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Lighthouse beacons with rotating beams for the night mail run. */
export function drawBeacons(ctx, w, h, camera, palette, time, activeIndex) {
  BEACONS.forEach((beacon, i) => {
    const groundY = Math.max(heightAt(beacon.x, beacon.z), 4);
    const base = project(camera, w, h, beacon.x, groundY, beacon.z);
    const top = project(camera, w, h, beacon.x, groundY + 46, beacon.z);
    if (!base || !top || base.depth > 9000) return;
    const s = base.scale;
    // Tapered tower with red bands.
    const bw = clamp(9 * s, 2, 40), tw = bw * 0.55;
    ctx.beginPath();
    ctx.moveTo(base.sx - bw, base.sy); ctx.lineTo(base.sx + bw, base.sy);
    ctx.lineTo(top.sx + tw, top.sy); ctx.lineTo(top.sx - tw, top.sy);
    ctx.closePath();
    ctx.fillStyle = palette.night > 0.5 ? '#c8ccd4' : '#f2f0ea';
    ctx.fill();
    ctx.fillStyle = '#c63a30';
    for (let band = 0; band < 3; band++) {
      const t0 = band / 3 + 0.08, t1 = t0 + 0.14;
      const y0 = base.sy + (top.sy - base.sy) * t0;
      const y1 = base.sy + (top.sy - base.sy) * t1;
      const w0 = bw + (tw - bw) * t0, w1 = bw + (tw - bw) * t1;
      ctx.beginPath();
      ctx.moveTo(base.sx - w0, y0); ctx.lineTo(base.sx + w0, y0);
      ctx.lineTo(base.sx + w1, y1); ctx.lineTo(base.sx - w1, y1);
      ctx.closePath(); ctx.fill();
    }
    // Lamp room and rotating beam.
    const lampR = clamp(4.5 * s, 2, 16);
    const beamAngle = time * 0.7 + i * 1.9;
    const beamLen = clamp(420 * s, 30, 520);
    const beamGrad = ctx.createLinearGradient(top.sx, top.sy, top.sx + Math.cos(beamAngle) * beamLen, top.sy + Math.sin(beamAngle) * beamLen * 0.3);
    const beamAlpha = palette.night > 0.3 ? 0.34 : 0.1;
    beamGrad.addColorStop(0, `rgba(255,240,180,${beamAlpha})`);
    beamGrad.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(top.sx, top.sy);
    ctx.lineTo(top.sx + Math.cos(beamAngle) * beamLen, top.sy + Math.sin(beamAngle) * beamLen * 0.3 - beamLen * 0.07);
    ctx.lineTo(top.sx + Math.cos(beamAngle) * beamLen, top.sy + Math.sin(beamAngle) * beamLen * 0.3 + beamLen * 0.07);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(top.sx, top.sy, lampR * 2.2, 0, Math.PI * 2);
    ctx.fillStyle = i === activeIndex ? 'rgba(255,210,63,0.4)' : 'rgba(255,240,180,0.25)';
    ctx.fill();
    ctx.beginPath(); ctx.arc(top.sx, top.sy, lampR, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3c4'; ctx.fill();
  });
}

/** Rescue raft with flare: the storm sortie's moving goal. */
export function drawRescueRaft(ctx, w, h, camera, raft, time) {
  drawRaft(ctx, w, h, camera, { ...raft, crates: 0 }, time, true);
  const p = project(camera, w, h, raft.x, 3, raft.z);
  if (!p) return;
  // Survivor figure waving.
  const s = clamp(p.scale, 0.05, 3);
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = clamp(2.2 * s, 1.5, 6);
  const wave = Math.sin(time * 6) * 6 * s;
  ctx.beginPath();
  ctx.moveTo(p.sx, p.sy - 8 * s); ctx.lineTo(p.sx, p.sy - 20 * s);
  ctx.moveTo(p.sx, p.sy - 17 * s); ctx.lineTo(p.sx + 9 * s, p.sy - 26 * s + wave);
  ctx.moveTo(p.sx, p.sy - 17 * s); ctx.lineTo(p.sx - 8 * s, p.sy - 12 * s);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(p.sx, p.sy - 24 * s, 3.6 * s, 0, Math.PI * 2);
  ctx.fillStyle = '#f2c49b'; ctx.fill();
  // Flare arcing up every few seconds.
  const phase = (time % 4) / 4;
  if (phase < 0.75) {
    const fx = p.sx + phase * 60 * s;
    const fy = p.sy - (Math.sin(phase * Math.PI) * 150 + 30) * s;
    ctx.beginPath(); ctx.arc(fx, fy, clamp(5 * s, 2, 12), 0, Math.PI * 2);
    ctx.fillStyle = '#ff5a4e'; ctx.fill();
    ctx.beginPath(); ctx.arc(fx, fy, clamp(13 * s, 5, 30), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,90,78,0.3)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,160,140,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.sx, p.sy - 26 * s);
    ctx.quadraticCurveTo(p.sx + phase * 30 * s, fy - 30 * s, fx, fy);
    ctx.stroke();
  }
}

export { SHADE };
