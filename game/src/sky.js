// Sky spectacle: dusk gradient, animated aurora ribbons, stars, low sun /
// moon, and the glittering sea. Aurora + stars parallax with heading so
// turning the aircraft visibly sweeps the sky.
import { clamp, wrapAngle } from './random.js';

const SKIES = {
  dusk: { top: '#141a4d', mid: '#3b2a6e', low: '#c65d7b', horizon: '#ffb37a', sea1: '#2b3a6e', sea2: '#101a3d', sun: '#ffd9a0', aurora: 0.85, stars: 0.7 },
  night: { top: '#05081f', mid: '#101a45', low: '#27356e', horizon: '#5d7bb8', sea1: '#16224d', sea2: '#070d26', sun: '#e8f1ff', aurora: 1, stars: 1 },
  ember: { top: '#1d1440', mid: '#54265e', low: '#b84a5e', horizon: '#ff9a5c', sea1: '#33305e', sea2: '#141233', sun: '#ffc98a', aurora: 0.55, stars: 0.45 },
  storm: { top: '#10162e', mid: '#27304f', low: '#4a5570', horizon: '#93a3bd', sea1: '#22304f', sea2: '#0c1428', sun: '#cfd9ea', aurora: 0.25, stars: 0.2 },
};

export function drawSky(ctx, W, H, cam, world, time, skyName) {
  const sky = SKIES[skyName] || SKIES.dusk;
  const horizonY = H * 0.52 + Math.tan(cam.pitch) * H * 0.85;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-cam.roll * 0.85);
  ctx.translate(-W / 2, -H / 2);
  const grad = ctx.createLinearGradient(0, -H * 0.3, 0, horizonY);
  grad.addColorStop(0, sky.top); grad.addColorStop(0.45, sky.mid);
  grad.addColorStop(0.8, sky.low); grad.addColorStop(1, sky.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(-W * 0.4, -H * 0.5, W * 1.8, horizonY + H * 0.5);
  drawStars(ctx, W, H, cam, world, time, sky, horizonY);
  drawAurora(ctx, W, H, cam, time, sky);
  drawSun(ctx, W, H, cam, sky, horizonY, skyName);
  drawSea(ctx, W, H, cam, time, sky, horizonY);
  ctx.restore();
  return horizonY;
}

function drawStars(ctx, W, H, cam, world, time, sky, horizonY) {
  ctx.save();
  for (const s of world.stars) {
    const rel = wrapAngle(s.az - cam.heading);
    if (Math.abs(rel) > 1.25) continue;
    const x = W / 2 + Math.tan(rel) * W * 0.62;
    const y = horizonY - Math.tan(s.el) * H * 0.55;
    if (y < -10 || y > horizonY) continue;
    const tw = 0.55 + 0.45 * Math.sin(time * 2.2 + s.tw);
    ctx.globalAlpha = sky.stars * tw * clamp(1 - (y / Math.max(1, horizonY)) * 0.55, 0.15, 1);
    ctx.fillStyle = '#eaf4ff';
    ctx.beginPath(); ctx.arc(x, y, s.s, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

function drawAurora(ctx, W, H, cam, time, sky) {
  if (sky.aurora <= 0.03) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const shift = -wrapAngle(cam.heading - 0.85) * W * 0.45;
  const bands = [
    { y: 0.10, amp: 46, col: '61,255,176', w: 120, sp: 0.16, ph: 0 },
    { y: 0.17, amp: 60, col: '56,200,255', w: 150, sp: 0.11, ph: 2.1 },
    { y: 0.07, amp: 34, col: '176,125,255', w: 90, sp: 0.21, ph: 4.4 },
    { y: 0.24, amp: 52, col: '61,255,176', w: 100, sp: 0.13, ph: 1.2 },
  ];
  for (const b of bands) {
    const baseY = H * b.y;
    const pts = [];
    for (let x = -W * 0.35; x <= W * 1.35; x += 22) {
      const u = (x + shift) / W;
      const y = baseY + Math.sin(u * 4.6 + time * b.sp + b.ph) * b.amp
        + Math.sin(u * 9.3 - time * b.sp * 1.6 + b.ph) * b.amp * 0.28;
      pts.push([x, y]);
    }
    // Smooth curtain: top edge, then bottom edge with slowly varying
    // thickness — a ribbon, never a spiky polygon.
    const grad = ctx.createLinearGradient(0, baseY - b.amp, 0, baseY + b.w * 1.35);
    grad.addColorStop(0, `rgba(${b.col},0)`);
    grad.addColorStop(0.35, `rgba(${b.col},${0.30 * sky.aurora})`);
    grad.addColorStop(0.75, `rgba(${b.col},${0.13 * sky.aurora})`);
    grad.addColorStop(1, `rgba(${b.col},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts) ctx.lineTo(x, y);
    for (let i = pts.length - 1; i >= 0; i--) {
      const thick = b.w * (1.05 + 0.30 * Math.sin(i * 0.16 + time * 0.35 + b.ph));
      ctx.lineTo(pts[i][0], pts[i][1] + thick);
    }
    ctx.closePath(); ctx.fill();
    // Vertical ray striations inside the curtain, very soft.
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = 0.018 * sky.aurora;
    ctx.fillStyle = `rgb(${b.col})`;
    for (let i = 0; i < pts.length; i += 2) {
      const rayW = 5 + 7 * (0.5 + 0.5 * Math.sin(i * 1.31 + time * 0.7 + b.ph));
      ctx.fillRect(pts[i][0], pts[i][1] - 6, rayW, b.w * 1.5);
    }
    ctx.restore();
    // Bright lower edge of the curtain.
    ctx.strokeStyle = `rgba(${b.col},${0.20 * sky.aurora})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y + b.w * 0.55) : ctx.lineTo(x, y + b.w * 0.55)));
    ctx.stroke();
  }
  ctx.restore();
}

function drawSun(ctx, W, H, cam, sky, horizonY, skyName) {
  const rel = wrapAngle(0.85 - cam.heading);
  if (Math.abs(rel) > 1.2) return;
  const x = W / 2 + Math.tan(rel) * W * 0.62;
  const y = horizonY - H * (skyName === 'night' ? 0.30 : 0.085);
  const r = skyName === 'night' ? 34 : 58;
  const glow = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 4.6);
  glow.addColorStop(0, skyName === 'night' ? 'rgba(200,220,255,0.5)' : 'rgba(255,180,100,0.55)');
  glow.addColorStop(1, 'rgba(255,180,100,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, r * 4.6, 0, 6.29); ctx.fill();
  ctx.fillStyle = sky.sun;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
  if (skyName === 'night') { // crescent shadow
    ctx.fillStyle = 'rgba(10,16,48,0.92)';
    ctx.beginPath(); ctx.arc(x + r * 0.42, y - r * 0.18, r * 0.88, 0, 6.29); ctx.fill();
  }
}

function drawSea(ctx, W, H, cam, time, sky, horizonY) {
  const grad = ctx.createLinearGradient(0, horizonY, 0, H * 1.4);
  grad.addColorStop(0, sky.sea1); grad.addColorStop(1, sky.sea2);
  ctx.fillStyle = grad;
  ctx.fillRect(-W * 0.4, horizonY, W * 1.8, H * 1.1);
  // Sun glitter path.
  const rel = wrapAngle(0.85 - cam.heading);
  if (Math.abs(rel) < 1.1) {
    const gx = W / 2 + Math.tan(rel) * W * 0.62;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 90; i++) {
      const t = i / 90;
      const y = horizonY + 4 + Math.pow(t, 1.7) * H * 0.55;
      const wdt = 8 + t * 210;
      const jitter = Math.sin(i * 37.7 + Math.floor(time * 3) * 1.3) * wdt * 0.42;
      ctx.globalAlpha = 0.34 * (1 - t * 0.65);
      ctx.fillStyle = '#ffb37a';
      ctx.fillRect(gx + jitter - wdt * 0.16, y, wdt * 0.32, 2 + t * 3);
    }
    ctx.restore();
  }
  // Aurora reflection sheen + wave sparkle rows.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 46; i++) {
    const t = i / 46;
    const y = horizonY + 6 + Math.pow(t, 1.55) * H * 0.6;
    ctx.globalAlpha = 0.05 + 0.05 * Math.sin(time * 0.8 + i);
    ctx.fillStyle = i % 3 ? '#38c8ff' : '#3dffb0';
    const off = Math.sin(i * 12.9 + cam.heading * 4) * W * 0.3;
    ctx.fillRect(W * 0.1 + off, y, W * 0.8, 1.6 + t * 2.4);
  }
  ctx.restore();
}
