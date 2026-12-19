// The aircraft herself: "Ember", a high-wing mail plane on floats, drawn
// vector-style from the chase camera. Fuselage, wing with struts, tail,
// spinning prop blur, canopy glint, navigation lights, exhaust puffs and
// wingtip vapour in hard turns. She banks and pitches with the model, and
// her shadow tracks the terrain below.

import { clamp } from './config.js';
import { project } from './projection.js';
import { heightAt } from './terrain-data.js';

export const LIVERY = {
  hull: '#e8e2d4', hullShade: '#c9bfa8', accent: '#d84a2a', accentDark: '#a8351e',
  wing: '#e8e2d4', stripe: '#1d6f8e', canopy: '#9fd4e8', dark: '#2c3138',
};

/**
 * Draw the plane centred at (cx, cy) with wingspan `span` pixels.
 * opts: { bank, pitch, rpm, gearDown, flaps, time, vapour, damage }
 */
export function drawAircraft(ctx, cx, cy, span, opts) {
  const { bank = 0, pitch = 0, rpm = 0.6, gearDown = false, flaps = 0, time = 0, vapour = 0, damage = 0 } = opts;
  const u = span / 100;                       // one unit = 1% of wingspan
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bank * 0.92);
  ctx.translate(0, -pitch * span * 0.16);
  const squash = 1 - Math.abs(bank) * 0.16;   // wing foreshortening in banks
  ctx.scale(squash, 1);

  // Wingtip vapour trails in hard turns / high lift.
  if (vapour > 0.08) {
    for (const side of [-1, 1]) {
      const grad = ctx.createLinearGradient(side * 50 * u, 0, side * 46 * u, 120 * u);
      grad.addColorStop(0, `rgba(245,250,255,${0.75 * vapour})`);
      grad.addColorStop(1, 'rgba(245,250,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(side * 50 * u, -2 * u);
      ctx.quadraticCurveTo(side * 52 * u, 60 * u, side * 44 * u, 125 * u);
      ctx.quadraticCurveTo(side * 40 * u, 60 * u, side * 45 * u, 2 * u);
      ctx.closePath(); ctx.fill();
    }
  }

  // Tailplane and fin, behind the fuselage.
  ctx.fillStyle = LIVERY.accent;
  ctx.beginPath();
  ctx.moveTo(-21 * u, 26 * u); ctx.lineTo(21 * u, 26 * u);
  ctx.lineTo(17 * u, 33 * u); ctx.lineTo(-17 * u, 33 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = LIVERY.accentDark;
  ctx.beginPath();
  ctx.moveTo(-2.4 * u, 8 * u); ctx.lineTo(2.4 * u, 8 * u);
  ctx.lineTo(3.4 * u, 30 * u); ctx.lineTo(-3.4 * u, 30 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.font = `700 ${7 * u}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('E', 0, 24 * u);

  // Main wing: high wing with dihedral, accent tips, flap and aileron lines.
  const wingY = -6 * u;
  for (const side of [-1, 1]) {
    const tipX = side * 50 * u, tipY = wingY - 5.5 * u;
    const grad = ctx.createLinearGradient(0, wingY - 8 * u, 0, wingY + 8 * u);
    grad.addColorStop(0, '#f4efe2');
    grad.addColorStop(0.55, LIVERY.wing);
    grad.addColorStop(1, LIVERY.hullShade);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(side * 4 * u, wingY - 7.5 * u);
    ctx.lineTo(tipX, tipY - 4.6 * u);
    ctx.quadraticCurveTo(side * 52 * u, tipY, tipX, tipY + 4.4 * u);
    ctx.lineTo(side * 4 * u, wingY + 7.5 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,80,60,0.55)';
    ctx.lineWidth = Math.max(1, 0.55 * u);
    ctx.stroke();
    // Accent tip cap.
    ctx.fillStyle = LIVERY.accent;
    ctx.beginPath();
    ctx.moveTo(side * 41 * u, tipY - 3.4 * u);
    ctx.lineTo(tipX, tipY - 4.6 * u);
    ctx.quadraticCurveTo(side * 52 * u, tipY, tipX, tipY + 4.4 * u);
    ctx.lineTo(side * 41 * u, tipY + 4.2 * u);
    ctx.closePath(); ctx.fill();
    // Aileron hinge line; flap section droops when flaps are down.
    ctx.strokeStyle = 'rgba(90,80,60,0.7)';
    ctx.lineWidth = Math.max(1, 0.7 * u);
    ctx.beginPath();
    ctx.moveTo(side * 16 * u, wingY + 4.6 * u + flaps * 2.6 * u);
    ctx.lineTo(side * 44 * u, tipY + 2.4 * u);
    ctx.stroke();
    if (flaps) {
      ctx.fillStyle = LIVERY.hullShade;
      ctx.beginPath();
      ctx.moveTo(side * 6 * u, wingY + 7.5 * u);
      ctx.lineTo(side * 17 * u, wingY + 6.4 * u);
      ctx.lineTo(side * 17 * u, wingY + 10.5 * u);
      ctx.lineTo(side * 6 * u, wingY + 11.5 * u);
      ctx.closePath(); ctx.fill();
    }
    // Wing strut down to the fuselage.
    ctx.strokeStyle = LIVERY.dark;
    ctx.lineWidth = Math.max(1.4, 1.15 * u);
    ctx.beginPath();
    ctx.moveTo(side * 30 * u, wingY + 3.5 * u);
    ctx.lineTo(side * 6.5 * u, 13 * u);
    ctx.stroke();
  }

  // Fuselage: tapered body from tail (near viewer) to engine cowling.
  const bodyGrad = ctx.createLinearGradient(-11 * u, 0, 11 * u, 0);
  bodyGrad.addColorStop(0, LIVERY.hullShade);
  bodyGrad.addColorStop(0.38, LIVERY.hull);
  bodyGrad.addColorStop(0.62, '#f6f1e4');
  bodyGrad.addColorStop(1, LIVERY.hullShade);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -30 * u);                                   // cowling top
  ctx.quadraticCurveTo(10.5 * u, -26 * u, 10.5 * u, -8 * u);
  ctx.quadraticCurveTo(10 * u, 12 * u, 6.5 * u, 30 * u);    // taper to tail
  ctx.quadraticCurveTo(0, 34 * u, -6.5 * u, 30 * u);
  ctx.quadraticCurveTo(-10 * u, 12 * u, -10.5 * u, -8 * u);
  ctx.quadraticCurveTo(-10.5 * u, -26 * u, 0, -30 * u);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,80,60,0.5)';
  ctx.lineWidth = Math.max(1, 0.6 * u);
  ctx.stroke();

  // Cheatline stripe along the body.
  ctx.fillStyle = LIVERY.stripe;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 10.2 * u, -4 * u);
    ctx.quadraticCurveTo(side * 9.6 * u, 12 * u, side * 6.2 * u, 28 * u);
    ctx.lineTo(side * 4.6 * u, 28 * u);
    ctx.quadraticCurveTo(side * 7.8 * u, 12 * u, side * 8.4 * u, -4 * u);
    ctx.closePath(); ctx.fill();
  }
  // Registration on the rear fuselage.
  ctx.fillStyle = LIVERY.dark;
  ctx.font = `700 ${4.6 * u}px system-ui, sans-serif`;
  ctx.fillText('EMBER', 0, 19 * u);

  // Canopy with glint and a pilot silhouette.
  const canopyGrad = ctx.createLinearGradient(-7 * u, -24 * u, 7 * u, -8 * u);
  canopyGrad.addColorStop(0, '#cdeefb');
  canopyGrad.addColorStop(0.45, LIVERY.canopy);
  canopyGrad.addColorStop(1, '#4a7d99');
  ctx.fillStyle = canopyGrad;
  ctx.beginPath();
  ctx.ellipse(0, -15 * u, 7.2 * u, 10.5 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = LIVERY.dark;
  ctx.lineWidth = Math.max(1, 0.8 * u);
  ctx.stroke();
  ctx.fillStyle = 'rgba(30,40,55,0.85)';
  ctx.beginPath(); ctx.arc(0, -13.5 * u, 3.1 * u, 0, Math.PI * 2); ctx.fill();   // helmet
  ctx.fillStyle = '#d84a2a';
  ctx.beginPath(); ctx.arc(0, -14.6 * u, 3.15 * u, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(-2.8 * u, -19.5 * u, 1.7 * u, 4.6 * u, 0.5, 0, Math.PI * 2);
  ctx.fill();
  // Window frames.
  ctx.strokeStyle = 'rgba(44,49,56,0.8)';
  ctx.lineWidth = Math.max(1, 0.7 * u);
  ctx.beginPath(); ctx.moveTo(0, -25.5 * u); ctx.lineTo(0, -5 * u); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-7 * u, -14 * u); ctx.quadraticCurveTo(0, -11.5 * u, 7 * u, -14 * u); ctx.stroke();

  // Engine cowling face and exhausts.
  ctx.fillStyle = LIVERY.accent;
  ctx.beginPath(); ctx.ellipse(0, -28.5 * u, 8.6 * u, 5.4 * u, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = LIVERY.dark;
  ctx.beginPath(); ctx.ellipse(-4.4 * u, -27.5 * u, 2.2 * u, 1.5 * u, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(4.4 * u, -27.5 * u, 2.2 * u, 1.5 * u, 0, 0, Math.PI * 2); ctx.fill();

  // Propeller: blurred disc plus two blade ghosts, spinning with RPM.
  const propR = 21 * u;
  const discGrad = ctx.createRadialGradient(0, -29 * u, 2 * u, 0, -29 * u, propR);
  discGrad.addColorStop(0, 'rgba(60,64,72,0.03)');
  discGrad.addColorStop(0.8, `rgba(60,64,72,${0.05 + rpm * 0.08})`);
  discGrad.addColorStop(1, `rgba(60,64,72,${0.16 + rpm * 0.18})`);
  ctx.fillStyle = discGrad;
  ctx.beginPath(); ctx.ellipse(0, -29 * u, propR, propR * 0.96, 0, 0, Math.PI * 2); ctx.fill();
  const bladeAngle = time * (6 + rpm * 46);
  ctx.strokeStyle = `rgba(35,38,44,${0.55 - rpm * 0.3})`;
  ctx.lineWidth = Math.max(2, 2.6 * u);
  ctx.lineCap = 'round';
  for (const off of [0, Math.PI]) {
    ctx.beginPath();
    ctx.moveTo(Math.cos(bladeAngle + off) * 3 * u, -29 * u + Math.sin(bladeAngle + off) * 3 * u);
    ctx.lineTo(Math.cos(bladeAngle + off) * propR * 0.97, -29 * u + Math.sin(bladeAngle + off) * propR * 0.93);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
  ctx.fillStyle = '#f4f7fa';
  ctx.beginPath(); ctx.arc(0, -29 * u, 3.2 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = LIVERY.accent;
  ctx.beginPath(); ctx.arc(0, -29 * u, 1.7 * u, 0, Math.PI * 2); ctx.fill();

  // Floats (pontoons) on struts — she lands on water as happily as tarmac.
  for (const side of [-1, 1]) {
    const fx = side * 12.5 * u;
    ctx.strokeStyle = LIVERY.dark;
    ctx.lineWidth = Math.max(1.4, 1.2 * u);
    ctx.beginPath();
    ctx.moveTo(side * 6 * u, 2 * u); ctx.lineTo(fx, 17 * u);
    ctx.moveTo(side * 6 * u, -14 * u); ctx.lineTo(fx, 13 * u);
    ctx.stroke();
    const floatGrad = ctx.createLinearGradient(fx - 4 * u, 0, fx + 4 * u, 0);
    floatGrad.addColorStop(0, LIVERY.hullShade);
    floatGrad.addColorStop(0.5, '#f2ecdc');
    floatGrad.addColorStop(1, LIVERY.hullShade);
    ctx.fillStyle = floatGrad;
    ctx.beginPath();
    ctx.moveTo(fx, -22 * u);
    ctx.quadraticCurveTo(fx + 4.4 * u, -16 * u, fx + 4 * u, 2 * u);
    ctx.quadraticCurveTo(fx + 3.6 * u, 16 * u, fx, 21 * u);
    ctx.quadraticCurveTo(fx - 3.6 * u, 16 * u, fx - 4 * u, 2 * u);
    ctx.quadraticCurveTo(fx - 4.4 * u, -16 * u, fx, -22 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,80,60,0.55)';
    ctx.lineWidth = Math.max(1, 0.55 * u);
    ctx.stroke();
    ctx.fillStyle = LIVERY.accent;
    ctx.fillRect(fx - 4 * u, -6 * u, 8 * u, 3.4 * u);
    // Wheels tucked into the floats, out when gear is down.
    if (gearDown) {
      ctx.fillStyle = '#22262c';
      ctx.beginPath(); ctx.arc(fx, 19.5 * u, 3.6 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#aab4be';
      ctx.beginPath(); ctx.arc(fx, 19.5 * u, 1.6 * u, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Navigation lights: red left, green right, white tail strobe.
  const blink = (time % 1.1) < 0.09;
  const navLight = (x, y, colour, r) => {
    ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, Math.PI * 2);
    ctx.fillStyle = colour.replace('1)', '0.25)'); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = colour; ctx.fill();
  };
  navLight(-50 * u, wingY - 5.5 * u, 'rgba(255,60,50,1)', 1.5 * u);
  navLight(50 * u, wingY - 5.5 * u, 'rgba(60,255,130,1)', 1.5 * u);
  if (blink) navLight(0, 31 * u, 'rgba(255,255,255,1)', 1.7 * u);
  // Red anti-collision beacon on the fin, pulsing.
  const beaconPulse = 0.5 + 0.5 * Math.sin(time * 5.2);
  navLight(0, 10 * u, `rgba(255,70,60,${0.35 + beaconPulse * 0.65})`, 1.4 * u);

  // Damage smoke when the hull is hurt.
  if (damage > 0.45) {
    for (let i = 0; i < 5; i++) {
      const phase = (time * 0.9 + i / 5) % 1;
      ctx.globalAlpha = (damage - 0.4) * (1 - phase) * 0.8;
      ctx.fillStyle = '#3c4046';
      ctx.beginPath();
      ctx.arc(Math.sin(i * 9 + time * 3) * 4 * u, -24 * u + phase * 46 * u, (3 + phase * 9) * u, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** Soft shadow blob on the ground or water directly below the plane. */
export function drawAircraftShadow(ctx, w, h, camera, plane) {
  const groundY = Math.max(heightAt(plane.x, plane.z), 0);
  const height = plane.y - groundY;
  if (height > 700) return;
  const p = project(camera, w, h, plane.x, groundY + 0.5, plane.z);
  if (!p) return;
  const alpha = clamp(0.42 - height / 1600, 0.05, 0.42);
  const rx = clamp(p.scale * 15, 4, 190);
  ctx.save();
  ctx.translate(p.sx, p.sy);
  ctx.rotate(-camera.bank * 0.5);
  ctx.fillStyle = `rgba(10,18,26,${alpha})`;
  ctx.beginPath(); ctx.ellipse(0, 0, rx, rx * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, rx * 0.08, rx * 0.22, rx * 0.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** Exhaust puffs trailing from the cowling, spawned by the game layer. */
export function drawExhaustPuffs(ctx, w, h, camera, puffs) {
  for (const puff of puffs) {
    const p = project(camera, w, h, puff.x, puff.y, puff.z);
    if (!p) continue;
    const r = clamp(p.scale * puff.size, 1, 60);
    ctx.globalAlpha = puff.alpha;
    ctx.fillStyle = '#cfd6dc';
    ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
