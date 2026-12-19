// Sky, sun and moon, layered clouds, sea with sun glitter, birds and rain.
// Everything is drawn from the camera basis so the horizon rolls with the
// aircraft's bank — the oldest trick in flight games, still the best one.

import { clamp } from './config.js';
import { hash2, makeRng, range } from './rng.js';
import { horizonY, project, sunScreenPosition } from './projection.js';

export const SUN = {
  day: { azimuth: 0.9, elevation: 0.85 },
  dusk: { azimuth: -1.15, elevation: 0.1 },
  storm: { azimuth: 0.7, elevation: 0.6 },
  night: { azimuth: 2.4, elevation: 0.55 },
};

/** Gradient sky above the horizon, sea base below it. */
export function drawSkyAndSeaBase(ctx, w, h, camera, palette, paletteName) {
  const horizon = horizonY(camera, h);
  const skyGrad = ctx.createLinearGradient(0, 0, 0, Math.max(horizon, 1));
  skyGrad.addColorStop(0, palette.sky[0]);
  skyGrad.addColorStop(0.62, palette.sky[1]);
  skyGrad.addColorStop(1, palette.sky[2]);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Sea: a band from the horizon down, deepening toward the viewer.
  ctx.save();
  ctx.translate(w / 2, horizon);
  ctx.rotate(-camera.bank);
  const seaGrad = ctx.createLinearGradient(0, 0, 0, h);
  seaGrad.addColorStop(0, palette.sky[2]);
  seaGrad.addColorStop(0.12, palette.sea);
  seaGrad.addColorStop(1, palette.seaDeep);
  ctx.fillStyle = seaGrad;
  ctx.fillRect(-w, 0, w * 2, h * 1.6);
  ctx.restore();

  drawSunOrMoon(ctx, w, h, camera, palette, paletteName);
  if (palette.night > 0.5) drawStars(ctx, w, h, camera);
}

/** Sun disc with glow, or a cratered moon at night. */
export function drawSunOrMoon(ctx, w, h, camera, palette, paletteName) {
  const sun = SUN[paletteName] ?? SUN.day;
  const pos = sunScreenPosition(camera, w, h, sun.azimuth, sun.elevation);
  if (!pos || pos.offFrame) return;
  const glow = ctx.createRadialGradient(pos.sx, pos.sy, 0, pos.sx, pos.sy, 190);
  glow.addColorStop(0, palette.sunGlow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(pos.sx - 190, pos.sy - 190, 380, 380);
  ctx.beginPath();
  ctx.arc(pos.sx, pos.sy, paletteName === 'night' ? 26 : 34, 0, Math.PI * 2);
  ctx.fillStyle = palette.sun;
  ctx.fill();
  if (paletteName === 'night') {
    ctx.fillStyle = 'rgba(160,175,200,0.5)';
    for (const [dx, dy, r] of [[-8, -5, 6], [9, 7, 4.5], [3, -12, 3.5]]) {
      ctx.beginPath(); ctx.arc(pos.sx + dx, pos.sy + dy, r, 0, Math.PI * 2); ctx.fill();
    }
  }
}

/** Fixed star field that parallaxes with heading. */
export function drawStars(ctx, w, h, camera) {
  const rng = makeRng(2026);
  ctx.fillStyle = 'rgba(230,240,255,0.9)';
  for (let i = 0; i < 220; i++) {
    const az = rng() * Math.PI * 2;
    const el = 0.08 + rng() * 1.2;
    const dist = 17000;
    const p = project(camera, w, h,
      camera.x + Math.sin(az) * Math.cos(el) * dist,
      camera.y + Math.sin(el) * dist,
      camera.z - Math.cos(az) * Math.cos(el) * dist);
    if (!p || p.sx < 0 || p.sx > w || p.sy < 0 || p.sy > h) continue;
    const tw = 0.5 + 0.5 * hash2(i, 3);
    ctx.globalAlpha = 0.35 + tw * 0.65;
    ctx.fillRect(p.sx, p.sy, tw > 0.85 ? 2.4 : 1.4, tw > 0.85 ? 2.4 : 1.4);
  }
  ctx.globalAlpha = 1;
}

/** Cloud puffs fixed in the world at two altitude layers. */
export function makeCloudField(seed = 555) {
  const rng = makeRng(seed);
  const clouds = [];
  for (let i = 0; i < 90; i++) {
    clouds.push({
      x: range(rng, -5200, 5200),
      z: range(rng, -5200, 5200),
      y: i < 55 ? range(rng, 780, 1080) : range(rng, 1250, 1650),  // above cruise
      size: range(rng, 110, 290),
      puffs: 4 + Math.floor(rng() * 4),
      seed: Math.floor(rng() * 10000),
      drift: range(rng, 1.5, 4),
    });
  }
  return clouds;
}

/** Draw clouds far-to-near as overlapping soft ellipses. */
export function drawClouds(ctx, w, h, camera, palette, clouds, time) {
  const drawn = [];
  for (const cloud of clouds) {
    const x = cloud.x + ((time * cloud.drift) % 10400) - 0;
    const p = project(camera, w, h, x > 5200 ? x - 10400 : x, cloud.y, cloud.z);
    if (!p || p.depth > 9000) continue;
    if (p.sx < -500 || p.sx > w + 500 || p.sy < -300 || p.sy > h + 200) continue;
    drawn.push({ cloud, p });
  }
  drawn.sort((a, b) => b.p.depth - a.p.depth);
  for (const { cloud, p } of drawn) {
    const rng = makeRng(cloud.seed);
    const baseR = cloud.size * p.scale * 0.5;
    if (baseR < 4) continue;
    const fogFade = clamp(1 - p.depth / 9000, 0.25, 1);
    for (let i = 0; i < cloud.puffs; i++) {
      const ox = (rng() - 0.5) * baseR * 2.1;
      const oy = (rng() - 0.5) * baseR * 0.55;
      const r = baseR * (0.45 + rng() * 0.55);
      ctx.globalAlpha = 0.5 * fogFade;
      ctx.fillStyle = palette.cloudShade;
      ctx.beginPath(); ctx.ellipse(p.sx + ox, p.sy + oy + r * 0.22, r, r * 0.52, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = palette.cloud;
      ctx.beginPath(); ctx.ellipse(p.sx + ox, p.sy + oy, r * 0.94, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * Sun glitter path on the sea plus whitecap specks near the aircraft.
 * Points live in world space (hashed grid) so they stream past correctly.
 */
export function drawSeaGlitter(ctx, w, h, camera, palette, paletteName, time) {
  const sun = SUN[paletteName] ?? SUN.day;
  const step = 90;
  const cx = Math.round(camera.x / step), cz = Math.round(camera.z / step);
  ctx.fillStyle = palette.glitter;
  for (let gx = cx - 26; gx <= cx + 26; gx++) {
    for (let gz = cz - 26; gz <= cz + 26; gz++) {
      const jitter = hash2(gx, gz);
      if (jitter < 0.55) continue;
      const x = gx * step + jitter * 60;
      const z = gz * step + hash2(gz, gx) * 60;
      // Glitter concentrates along the sun azimuth from the camera.
      const bearing = Math.atan2(x - camera.x, -(z - camera.z));
      let diff = Math.abs(bearing - sun.azimuth);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      const sunLane = clamp(1 - diff / 0.5, 0, 1);
      const twinkle = 0.5 + 0.5 * Math.sin(time * 2.4 + jitter * 40);
      const alpha = (0.08 + sunLane * 0.75) * twinkle;
      if (alpha < 0.1) continue;
      const p = project(camera, w, h, x, 0.4, z);
      if (!p || p.depth > 5200 || p.sx < 0 || p.sx > w || p.sy < 0 || p.sy > h) continue;
      ctx.globalAlpha = alpha;
      const len = clamp(p.scale * 7, 1.5, 26);
      ctx.fillRect(p.sx - len / 2, p.sy, len, Math.max(1, p.scale * 0.7));
    }
  }
  ctx.globalAlpha = 1;
}

/** A loose flock of gulls circling a point, wings flapping. */
export function drawBirdFlock(ctx, w, h, camera, centre, time, palette) {
  ctx.strokeStyle = palette.night > 0.5 ? 'rgba(180,200,230,0.7)' : 'rgba(40,55,70,0.85)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const a = time * 0.22 + i * 0.7;
    const r = 90 + (i % 3) * 55;
    const x = centre.x + Math.cos(a) * r;
    const z = centre.z + Math.sin(a) * r;
    const y = centre.y + Math.sin(time * 0.9 + i * 1.7) * 14;
    const p = project(camera, w, h, x, y, z);
    if (!p || p.depth > 2600) continue;
    const s = clamp(p.scale * 3.2, 1.5, 15);
    const flap = Math.sin(time * 9 + i * 2.1) * s * 0.55;
    ctx.beginPath();
    ctx.moveTo(p.sx - s, p.sy - flap);
    ctx.quadraticCurveTo(p.sx - s * 0.3, p.sy + s * 0.18, p.sx, p.sy);
    ctx.quadraticCurveTo(p.sx + s * 0.3, p.sy + s * 0.18, p.sx + s, p.sy - flap);
    ctx.stroke();
  }
}

/** Slanted rain streaks for the storm sortie, plus occasional lightning. */
export function drawRain(ctx, w, h, time, windX) {
  ctx.strokeStyle = 'rgba(200,220,235,0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  const rng = makeRng(Math.floor(time * 24));
  for (let i = 0; i < 240; i++) {
    const x = rng() * w, y = rng() * h;
    const len = 14 + rng() * 22;
    ctx.moveTo(x, y);
    ctx.lineTo(x - windX * 1.6 - 4, y + len);
  }
  ctx.stroke();
  // Lightning: a brief double-flash every ~9 seconds.
  const cycle = time % 9;
  if (cycle < 0.09 || (cycle > 0.16 && cycle < 0.24)) {
    ctx.fillStyle = 'rgba(220,230,255,0.28)';
    ctx.fillRect(0, 0, w, h);
  }
}

/** Distance haze wash so far islands melt into the horizon colour. */
export function drawHaze(ctx, w, h, camera, palette) {
  const horizon = horizonY(camera, h);
  const grad = ctx.createLinearGradient(0, horizon - h * 0.22, 0, horizon + h * 0.1);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.7, palette.fog);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, horizon - h * 0.22, w, h * 0.32);
}
