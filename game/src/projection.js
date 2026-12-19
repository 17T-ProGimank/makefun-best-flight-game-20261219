// Chase-camera projection for the pseudo-3D world. The camera sits behind
// and above the aircraft, looking along its heading with a share of its
// pitch and bank, and every world point is projected through that basis
// onto the canvas. One place owns the maths so terrain, rings, rafts and
// the shadow all agree.

import { clamp, wrapAngle } from './config.js';

/**
 * Build a camera from the aircraft state. view: 'chase' | 'cockpit' | 'orbit'
 * (orbit is for the title screen, circling a fixed point).
 */
export function makeCamera(plane, view, time = 0, orbit = null) {
  let cx, cy, cz, heading, pitch, bank;
  if (view === 'orbit' && orbit) {
    const a = time * 0.05 + orbit.phase;
    cx = orbit.x + Math.sin(a) * orbit.distance;
    cz = orbit.z + Math.cos(a) * orbit.distance;
    cy = orbit.y;
    heading = Math.atan2(orbit.x - cx, -(orbit.z - cz));
    pitch = -0.06;
    bank = 0.04 * Math.sin(time * 0.3);
  } else if (view === 'cockpit') {
    cx = plane.x; cy = plane.y + 1.6; cz = plane.z;
    heading = plane.heading;
    pitch = plane.pitch * 0.92;
    bank = plane.bank * 0.9;
  } else {
    // Chase: 26 m behind, 8 m up, easing with speed so dives feel fast.
    const back = 24 + plane.speed * 0.09;
    const fx = Math.sin(plane.heading), fz = -Math.cos(plane.heading);
    cx = plane.x - fx * back;
    cz = plane.z - fz * back;
    cy = plane.y + 7.5 - plane.pitch * 10;
    heading = plane.heading;
    pitch = plane.pitch * 0.55 - 0.045;
    bank = plane.bank * 0.55;
  }
  // Orthonormal basis: forward, right, up, with bank rolled in.
  const fh = heading, fp = pitch;
  const fwd = [
    Math.sin(fh) * Math.cos(fp),
    Math.sin(fp),
    -Math.cos(fh) * Math.cos(fp),
  ];
  const right0 = [Math.cos(fh), 0, Math.sin(fh)];
  // Up = right × forward (the other order points at the ground).
  const up0 = [
    right0[1] * fwd[2] - right0[2] * fwd[1],
    right0[2] * fwd[0] - right0[0] * fwd[2],
    right0[0] * fwd[1] - right0[1] * fwd[0],
  ];
  const cb = Math.cos(bank), sb = Math.sin(bank);
  const right = right0.map((v, i) => v * cb + up0[i] * sb);
  const up = up0.map((v, i) => v * cb - right0[i] * sb);
  return { x: cx, y: cy, z: cz, heading, pitch, bank, fwd, right, up };
}

/**
 * Project a world point. Returns { sx, sy, depth, scale } in canvas pixels,
 * or null when the point is behind the near plane. scale converts a world
 * metre at that depth into pixels.
 */
export function project(camera, width, height, x, y, z) {
  const dx = x - camera.x, dy = y - camera.y, dz = z - camera.z;
  const depth = dx * camera.fwd[0] + dy * camera.fwd[1] + dz * camera.fwd[2];
  if (depth < 2) return null;
  const rx = dx * camera.right[0] + dy * camera.right[1] + dz * camera.right[2];
  const uy = dx * camera.up[0] + dy * camera.up[1] + dz * camera.up[2];
  const focal = height * 1.05;
  return {
    sx: width / 2 + (rx / depth) * focal,
    sy: height / 2 - (uy / depth) * focal,
    depth,
    scale: focal / depth,
  };
}

/** Project a polygon; null if any vertex is behind the camera. */
export function projectPolygon(camera, width, height, points) {
  const out = [];
  for (const [x, y, z] of points) {
    const p = project(camera, width, height, x, y, z);
    if (!p) return null;
    out.push(p);
  }
  return out;
}

/** Trace a projected polygon path on the context. */
export function tracePolygon(ctx, projected) {
  ctx.beginPath();
  projected.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
  ctx.closePath();
}

/** Screen position of the horizon line for sky and sea fills. */
export function horizonY(camera, height) {
  // A point infinitely far along the heading at camera height.
  const far = 20000;
  const x = camera.x + Math.sin(camera.heading) * far;
  const z = camera.z - Math.cos(camera.heading) * far;
  const p = project(camera, 100, height, x, camera.y, z);
  return p ? clamp(p.sy, -height, height * 2) : height / 2;
}

/** Angle of the sun in screen space for glow placement, or null off-frame. */
export function sunScreenPosition(camera, width, height, sunAzimuth, sunElevation) {
  const dist = 18000;
  const x = camera.x + Math.sin(sunAzimuth) * Math.cos(sunElevation) * dist;
  const y = camera.y + Math.sin(sunElevation) * dist;
  const z = camera.z - Math.cos(sunAzimuth) * Math.cos(sunElevation) * dist;
  const p = project(camera, width, height, x, y, z);
  if (!p) return null;
  return { ...p, offFrame: p.sx < -200 || p.sx > width + 200 || p.sy < -200 || p.sy > height + 200 };
}

/** Is a world point roughly in front of the camera within range? */
export function inViewCone(camera, x, z, maxDist) {
  const dx = x - camera.x, dz = z - camera.z;
  const dist = Math.hypot(dx, dz);
  if (dist > maxDist) return false;
  const bearing = Math.atan2(dx, -dz);
  return Math.abs(wrapAngle(bearing - camera.heading)) < 1.5 || dist < 400;
}
