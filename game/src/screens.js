// Menu screens drawn over the live world: title, the archipelago chart
// mission select, the debrief with its flight-recorder graph, and the
// pause/help overlays. Buttons are rectangles the game layer hit-tests.

import { HUD, clamp } from './config.js';
import { ISLANDS, RUNWAYS } from './terrain-data.js';
import { SORTIES, FREE_FLIGHT } from './missions.js';
import { CONTROL_LINES } from './input-controls.js';
import { hudPanel, hudText } from './hud-panels.js';

/** A menu button; returns its rect for hit-testing. */
export function drawButton(ctx, x, y, w, h, label, opts = {}) {
  const { primary = false, hover = false, sub = null } = opts;
  ctx.fillStyle = primary ? (hover ? '#e85a34' : '#d84a2a') : (hover ? 'rgba(24,52,78,0.94)' : 'rgba(8,20,32,0.86)');
  ctx.strokeStyle = primary ? '#ffb347' : HUD.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
  // Shrink the label until it fits inside the button.
  let labelSize = primary ? 25 : 21;
  ctx.font = `800 ${labelSize}px system-ui, sans-serif`;
  while (ctx.measureText(label).width > w - 36 && labelSize > 13) {
    labelSize -= 1;
    ctx.font = `800 ${labelSize}px system-ui, sans-serif`;
  }
  hudText(ctx, label, x + w / 2, y + (sub ? h / 2 - 11 : h / 2 + 1), labelSize,
    primary ? '#fff7dd' : HUD.ink, 'center', 800);
  if (sub) hudText(ctx, sub, x + w / 2, y + h / 2 + 17, 14, primary ? '#ffd9b0' : HUD.dim, 'center', 600);
  return { x, y, w, h };
}

/** Title screen: wordmark, tagline, menu, controls strip, logbook summary. */
export function drawTitleScreen(ctx, w, h, state, mouse) {
  // Legibility scrim on the left where the menu lives.
  const scrim = ctx.createLinearGradient(0, 0, w * 0.62, 0);
  scrim.addColorStop(0, 'rgba(5,14,24,0.78)');
  scrim.addColorStop(1, 'rgba(5,14,24,0)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, w * 0.62, h);

  const x = w * 0.055;
  hudText(ctx, 'CINDER ARCHIPELAGO AIR MAIL', x, h * 0.13, 17, HUD.cyan, 'left', 800);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 18;
  hudText(ctx, 'EMBERWING', x - 3, h * 0.205, 92, '#fff7dd', 'left', 900);
  ctx.restore();
  // Ember underline.
  const grad = ctx.createLinearGradient(x, 0, x + 470, 0);
  grad.addColorStop(0, '#ff6a26'); grad.addColorStop(1, 'rgba(255,106,38,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(x, h * 0.245, 470, 6);
  hudText(ctx, 'Mail, cargo and rescue flying over a volcanic archipelago.', x, h * 0.29, 21, HUD.ink, 'left', 600);
  hudText(ctx, 'Six sorties: rings · cargo drops · fire water · storm rescue · night mail · canyon landing.', x, h * 0.325, 16.5, HUD.dim, 'left', 600);

  const buttons = [];
  const bw = 400, bh = 62;
  const hover = (bx, by) => mouse.x * w > bx && mouse.x * w < bx + bw && mouse.y * h > by && mouse.y * h < by + bh;
  let by = h * 0.39;
  buttons.push({ id: 'sorties', rect: drawButton(ctx, x, by, bw, bh, '✈  FLY THE SORTIES', { primary: true, hover: hover(x, by), sub: 'Six missions · campaign grades · pilot logbook' }) });
  by += bh + 16;
  buttons.push({ id: 'free', rect: drawButton(ctx, x, by, bw, bh, 'FREE FLIGHT', { hover: hover(x, by), sub: 'Take off from Emberholm, no manifest' }) });
  by += bh + 16;
  buttons.push({ id: 'help', rect: drawButton(ctx, x, by, bw, bh, 'CONTROLS & HELP', { hover: hover(x, by), sub: 'Stick, throttle, flaps, gear, drops' }) });

  // Logbook summary bottom-left.
  const done = Object.keys(state.logbook).length;
  hudPanel(ctx, x, h - 118, 400, 92);
  hudText(ctx, 'PILOT LOGBOOK', x + 18, h - 94, 14, HUD.dim, 'left', 800);
  hudText(ctx, done ? `${done} of 6 sorties flown · best grades on the chart` : 'No sorties flown yet — the mail is waiting.',
    x + 18, h - 66, 16.5, HUD.ink, 'left', 600);
  hudText(ctx, 'Enter: sorties · F: free flight · H: help', x + 18, h - 40, 14.5, HUD.dim, 'left', 600);

  // Controls strip bottom-right over the world.
  hudPanel(ctx, w - 452, h - 118, 434, 92, 0.72);
  hudText(ctx, '↑↓ stick · ←→ bank · W/S throttle · C cockpit', w - 235, h - 88, 16.5, HUD.ink, 'center', 700);
  hudText(ctx, 'F flaps · G gear · B drop · mouse-hold steers', w - 235, h - 60, 16.5, HUD.ink, 'center', 700);
  hudText(ctx, 'Stall below 47 kt — keep the nose honest.', w - 235, h - 34, 14.5, HUD.warn, 'center', 600);
  return buttons;
}

/** Mission select: chart of the archipelago with six sortie pins + cards. */
export function drawMissionSelect(ctx, w, h, state, mouse) {
  ctx.fillStyle = 'rgba(5,14,24,0.55)';
  ctx.fillRect(0, 0, w, h);
  hudText(ctx, 'CHOOSE YOUR SORTIE', w / 2, 52, 40, '#fff7dd', 'center', 900);
  hudText(ctx, 'Finish a sortie to unlock the next · grades and best scores live in your logbook', w / 2, 88, 16.5, HUD.dim, 'center', 600);

  // Chart panel (left ~56%).
  const chartX = 36, chartY = 116, chartW = w * 0.545, chartH = h - 170;
  hudPanel(ctx, chartX, chartY, chartW, chartH, 0.88);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(chartX + 4, chartY + 4, chartW - 8, chartH - 8, 9); ctx.clip();
  // Parchment sea with lat/long grid.
  ctx.fillStyle = '#173d57';
  ctx.fillRect(chartX, chartY, chartW, chartH);
  ctx.strokeStyle = 'rgba(140,220,255,0.14)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 8; i++) {
    ctx.beginPath(); ctx.moveTo(chartX + chartW * i / 8, chartY); ctx.lineTo(chartX + chartW * i / 8, chartY + chartH); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(chartX, chartY + chartH * i / 8); ctx.lineTo(chartX + chartW, chartY + chartH * i / 8); ctx.stroke();
  }
  const scale = Math.min(chartW, chartH) / 11800;
  const toChart = (wx, wz) => [chartX + chartW / 2 + wx * scale, chartY + chartH / 2 + wz * scale];
  // Island blobs with the same coastline wobble the heightfield uses.
  const blobPath = (ix, iy, r, island) => {
    ctx.beginPath();
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const wobble = 1 + 0.16 * Math.sin(a * 3 + island.x * 0.001)
        + 0.1 * Math.sin(a * 5 - island.z * 0.001);
      const px = ix + Math.cos(a) * r * wobble;
      const py = iy + Math.sin(a) * r * 0.92 * wobble;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
  };
  for (const island of ISLANDS) {
    const [ix, iy] = toChart(island.x, island.z);
    const r = island.radius * scale * 0.86;
    blobPath(ix, iy, r, island);
    ctx.fillStyle = island.kind === 'volcano' ? '#7a5f4a' : island.kind === 'atoll' ? '#d9c48f' : '#478f52';
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,230,200,0.65)'; ctx.lineWidth = 2; ctx.stroke();
    blobPath(ix, iy, r * 0.55, island);
    ctx.fillStyle = island.kind === 'volcano' ? '#93502f' : '#35703f';
    ctx.fill();
    if (island.kind === 'volcano') {
      ctx.beginPath(); ctx.arc(ix, iy, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#ff6a26'; ctx.fill();
      ctx.beginPath(); ctx.arc(ix, iy, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd23f'; ctx.fill();
    }
    // Labels nudged clear of neighbouring islands and pins.
    const labelOffsets = {
      Emberholm: [86, -6], 'Mount Cindervale': [-64, 22], Gullrock: [-34, 8],
      Palmshade: [0, -14], 'Tern Atoll': [0, 16], Slatefang: [0, 16],
      'Brine Cay': [0, 16], 'Widow Peak': [0, 16],
    };
    const [ox, oy] = labelOffsets[island.name] ?? [0, 14];
    hudText(ctx, island.name, ix + ox, iy + r + oy, 13.5, '#eaf6ff', 'center', 700);
  }
  ctx.strokeStyle = '#f4f7fa'; ctx.lineWidth = 4;
  for (const runway of RUNWAYS) {
    const fx = Math.sin(runway.heading), fz = -Math.cos(runway.heading);
    const [ax, ay] = toChart(runway.cx - fx * runway.length / 2, runway.cz - fz * runway.length / 2);
    const [bx, by] = toChart(runway.cx + fx * runway.length / 2, runway.cz + fz * runway.length / 2);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  // Sortie pins at each mission's first objective.
  const pins = SORTIES.map((sortie) => {
    const first = sortie.objectives[0];
    const [px, py] = toChart(first.x ?? -900, first.z ?? 1500);
    return { sortie, px, py };
  });
  for (const { sortie, px, py } of pins) {
    const unlocked = sortie.number <= state.unlocked;
    const selected = state.selected === sortie.number - 1;
    if (selected) {
      ctx.beginPath(); ctx.arc(px, py, 30 + Math.sin(state.time * 4) * 4, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,210,63,0.8)'; ctx.lineWidth = 3; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(px, py, 21, 0, Math.PI * 2);
    ctx.fillStyle = !unlocked ? '#3c4652' : selected ? '#d84a2a' : '#1d6f8e';
    ctx.fill();
    ctx.strokeStyle = '#fff7dd'; ctx.lineWidth = 2.6; ctx.stroke();
    hudText(ctx, unlocked ? String(sortie.number) : '🔒', px, py + 1, unlocked ? 21 : 15, '#ffffff', 'center', 900);
  }
  ctx.restore();
  hudText(ctx, 'CINDER ARCHIPELAGO — SURVEY CHART 7', chartX + chartW / 2, chartY + chartH - 18, 13, HUD.dim, 'center', 700);
  // Compass rose.
  const roseX = chartX + chartW - 52, roseY = chartY + 52;
  ctx.strokeStyle = 'rgba(234,246,255,0.7)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(roseX, roseY, 30, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ff5a4e';
  ctx.beginPath(); ctx.moveTo(roseX, roseY - 30); ctx.lineTo(roseX + 6, roseY); ctx.lineTo(roseX - 6, roseY); ctx.closePath(); ctx.fill();
  hudText(ctx, 'N', roseX, roseY - 42, 16, HUD.ink, 'center', 900);

  // Sortie cards (right column).
  const cardsX = chartX + chartW + 26;
  const cardsW = w - cardsX - 36;
  const cardH = (chartH - 5 * 12) / 6;
  const buttons = [];
  SORTIES.forEach((sortie, i) => {
    const cy = chartY + i * (cardH + 12);
    const unlocked = sortie.number <= state.unlocked;
    const selected = state.selected === i;
    const hover = mouse.x * w > cardsX && mouse.x * w < cardsX + cardsW && mouse.y * h > cy && mouse.y * h < cy + cardH;
    ctx.fillStyle = selected ? 'rgba(30,62,92,0.96)' : hover && unlocked ? 'rgba(18,42,64,0.94)' : 'rgba(8,20,32,0.88)';
    ctx.strokeStyle = selected ? HUD.warn : HUD.panelEdge;
    ctx.lineWidth = selected ? 3 : 1.6;
    ctx.beginPath(); ctx.roundRect(cardsX, cy, cardsW, cardH, 12); ctx.fill(); ctx.stroke();
    // Number badge.
    ctx.beginPath(); ctx.arc(cardsX + 34, cy + cardH / 2, 23, 0, Math.PI * 2);
    ctx.fillStyle = unlocked ? (selected ? '#d84a2a' : '#1d6f8e') : '#3c4652';
    ctx.fill();
    hudText(ctx, unlocked ? String(sortie.number) : '🔒', cardsX + 34, cy + cardH / 2 + 1, 22, '#ffffff', 'center', 900);
    hudText(ctx, sortie.name, cardsX + 72, cy + 26, 23, unlocked ? HUD.ink : HUD.dim, 'left', 800);
    const light = { day: '☀ Day', dusk: '🌇 Dusk', storm: '⛈ Storm', night: '🌙 Night' }[sortie.palette];
    hudText(ctx, light, cardsX + cardsW - 16, cy + 26, 15, HUD.cyan, 'right', 700);
    hudText(ctx, unlocked ? sortie.goal : 'Finish the previous sortie to unlock', cardsX + 72, cy + 52, 15.5, HUD.dim, 'left', 600);
    const best = state.logbook[sortie.id];
    if (best) {
      hudText(ctx, `Best ${best.score.toLocaleString('en-US')} · Grade ${best.grade}`, cardsX + 72, cy + cardH - 18, 14.5, HUD.good, 'left', 700);
    } else if (unlocked) {
      hudText(ctx, 'Not flown yet', cardsX + 72, cy + cardH - 18, 14.5, HUD.dim, 'left', 600);
    }
    buttons.push({ id: `sortie-${i}`, rect: { x: cardsX, y: cy, w: cardsW, h: cardH } });
  });

  // Selected sortie brief + launch button along the bottom.
  const sortie = SORTIES[state.selected];
  const launchW = 330;
  const briefMax = w - launchW - 110;
  ctx.font = '600 15.5px system-ui, sans-serif';
  let brief = sortie.brief;
  while (ctx.measureText(brief).width > briefMax && brief.length > 20) {
    brief = brief.slice(0, brief.lastIndexOf(' ')) + '…';
  }
  hudText(ctx, brief, 36, h - 46, 15.5, HUD.ink, 'left', 600);
  const hoverLaunch = mouse.x * w > w - launchW - 36 && mouse.y * h > h - 76;
  buttons.push({
    id: 'launch',
    rect: drawButton(ctx, w - launchW - 36, h - 76, launchW, 56,
      `▶  FLY ${sortie.name.toUpperCase()}`, { primary: true, hover: hoverLaunch }),
  });
  hudText(ctx, 'Esc: title · ↑↓ or click: choose · Enter: fly', 36, 52, 14.5, HUD.dim, 'left', 600);
  return buttons;
}

/** Debrief: grade stamp, score breakdown, flight-recorder graph, logbook. */
export function drawDebrief(ctx, w, h, state, mouse) {
  ctx.fillStyle = 'rgba(5,14,24,0.62)';
  ctx.fillRect(0, 0, w, h);
  const panelW = Math.min(980, w - 80), panelH = Math.min(640, h - 70);
  const x = (w - panelW) / 2, y = (h - panelH) / 2;
  hudPanel(ctx, x, y, panelW, panelH, 0.94);
  const d = state.debrief;
  hudText(ctx, 'DEBRIEF', x + 36, y + 42, 17, HUD.cyan, 'left', 800);
  hudText(ctx, d.sortieName, x + 36, y + 80, 40, '#fff7dd', 'left', 900);
  hudText(ctx, d.headline, x + 36, y + 116, 18, HUD.dim, 'left', 600);

  // Grade stamp, rotated like ink on paper.
  ctx.save();
  ctx.translate(x + panelW - 128, y + 96);
  ctx.rotate(-0.14);
  ctx.strokeStyle = d.grade === 'S' || d.grade === 'A' ? HUD.good : d.grade === 'D' || d.grade === 'X' ? HUD.bad : HUD.warn;
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.roundRect(-72, -62, 144, 124, 14); ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(-62, -52, 124, 104, 10); ctx.stroke();
  hudText(ctx, d.grade, 0, -8, 84, ctx.strokeStyle, 'center', 900);
  hudText(ctx, 'GRADE', 0, 40, 15, ctx.strokeStyle, 'center', 800);
  ctx.restore();
  hudText(ctx, d.gradeTitle, x + panelW - 128, y + 186, 16, HUD.ink, 'center', 700);

  // Score breakdown rows.
  const rows = d.rows;
  let ry = y + 158;
  for (const [label, value, colour] of rows) {
    hudText(ctx, label, x + 36, ry, 18, HUD.dim, 'left', 600);
    hudText(ctx, value, x + 430, ry, 18, colour ?? HUD.ink, 'right', 800);
    ctx.strokeStyle = 'rgba(140,220,255,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 36, ry + 15); ctx.lineTo(x + 430, ry + 15); ctx.stroke();
    ry += 34;
  }
  hudText(ctx, 'TOTAL SCORE', x + 36, ry + 8, 20, HUD.ink, 'left', 800);
  hudText(ctx, d.score.toLocaleString('en-US'), x + 430, ry + 8, 30, HUD.warn, 'right', 900);

  // Flight recorder graph: altitude + speed over the sortie.
  const gx = x + 478, gy = y + 226, gw = panelW - 478 - 36, gh = 196;
  hudText(ctx, 'FLIGHT RECORDER', gx, gy - 16, 14, HUD.dim, 'left', 800);
  ctx.fillStyle = 'rgba(10,24,38,0.9)';
  ctx.strokeStyle = HUD.panelEdge; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(gx, gy, gw, gh, 10); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(140,220,255,0.15)';
  for (let i = 1; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(gx, gy + gh * i / 4); ctx.lineTo(gx + gw, gy + gh * i / 4); ctx.stroke();
  }
  const trace = d.trace;
  if (trace.length > 1) {
    const maxAlt = Math.max(300, ...trace.map((t) => t.alt));
    const maxSpd = Math.max(60, ...trace.map((t) => t.spd));
    const plot = (get, max, colour, fill) => {
      ctx.beginPath();
      trace.forEach((t, i) => {
        const px = gx + 10 + (i / (trace.length - 1)) * (gw - 20);
        const py = gy + gh - 12 - clamp(get(t) / max, 0, 1) * (gh - 30);
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      });
      ctx.strokeStyle = colour; ctx.lineWidth = 2.6; ctx.stroke();
      if (fill) {
        ctx.lineTo(gx + gw - 10, gy + gh - 12);
        ctx.lineTo(gx + 10, gy + gh - 12);
        ctx.closePath();
        ctx.fillStyle = fill; ctx.fill();
      }
    };
    plot((t) => t.alt, maxAlt, HUD.cyan, 'rgba(83,216,251,0.14)');
    plot((t) => t.spd, maxSpd, HUD.accent, null);
  }
  hudText(ctx, '— altitude', gx + 170, gy - 16, 13.5, HUD.cyan, 'left', 700);
  hudText(ctx, '— airspeed', gx + 262, gy - 16, 13.5, HUD.accent, 'left', 700);
  ctx.font = '600 15px system-ui, sans-serif';
  let landingLine = d.landingLine;
  while (ctx.measureText(landingLine).width > gw && landingLine.length > 20) {
    landingLine = landingLine.slice(0, landingLine.lastIndexOf(' ')) + '…';
  }
  hudText(ctx, landingLine, gx, gy + gh + 24, 15, HUD.ink, 'left', 600);

  // Buttons.
  const buttons = [];
  const bw = 264, bh = 58, by = y + panelH - bh - 28;
  const hover = (bx) => mouse.x * w > bx && mouse.x * w < bx + bw && mouse.y * h > by && mouse.y * h < by + bh;
  buttons.push({ id: 'again', rect: drawButton(ctx, x + 36, by, bw, bh, '↻  FLY IT AGAIN', { primary: true, hover: hover(x + 36) }) });
  if (d.hasNext) {
    buttons.push({ id: 'next', rect: drawButton(ctx, x + 36 + bw + 18, by, bw, bh, 'NEXT SORTIE ▶', { hover: hover(x + 36 + bw + 18) }) });
  }
  buttons.push({ id: 'chart', rect: drawButton(ctx, x + panelW - bw - 36, by, bw, bh, 'SORTIE CHART', { hover: hover(x + panelW - bw - 36) }) });
  return buttons;
}

/** Pause overlay with resume/restart/chart choices. */
export function drawPause(ctx, w, h, mouse) {
  ctx.fillStyle = 'rgba(5,14,24,0.6)';
  ctx.fillRect(0, 0, w, h);
  const pw = 460, ph = 380, x = (w - pw) / 2, y = (h - ph) / 2;
  hudPanel(ctx, x, y, pw, ph, 0.95);
  hudText(ctx, 'PAUSED', w / 2, y + 54, 40, '#fff7dd', 'center', 900);
  hudText(ctx, 'The archipelago waits. The mail does not mind.', w / 2, y + 92, 15.5, HUD.dim, 'center', 600);
  const buttons = [];
  const bw = 340, bh = 56;
  const items = [['resume', '▶  RESUME'], ['restart', '↻  RESTART SORTIE'], ['chart', 'SORTIE CHART'], ['title', 'TITLE SCREEN']];
  items.forEach(([id, label], i) => {
    const bx = w / 2 - bw / 2, by = y + 122 + i * (bh + 13);
    const hover = mouse.x * w > bx && mouse.x * w < bx + bw && mouse.y * h > by && mouse.y * h < by + bh;
    buttons.push({ id, rect: drawButton(ctx, bx, by, bw, bh, label, { primary: i === 0, hover }) });
  });
  return buttons;
}

/** Help overlay: full control list and flying notes. */
export function drawHelp(ctx, w, h, mouse) {
  ctx.fillStyle = 'rgba(5,14,24,0.66)';
  ctx.fillRect(0, 0, w, h);
  const pw = Math.min(880, w - 70), ph = Math.min(660, h - 60);
  const x = (w - pw) / 2, y = (h - ph) / 2;
  hudPanel(ctx, x, y, pw, ph, 0.96);
  hudText(ctx, 'FLYING EMBER', x + 40, y + 48, 36, '#fff7dd', 'left', 900);
  hudText(ctx, 'A high-wing mail plane on floats. Forgiving, but physics keeps the receipts.', x + 40, y + 82, 16, HUD.dim, 'left', 600);
  const colW = (pw - 110) / 2;
  CONTROL_LINES.forEach(([key, what], i) => {
    const col = i < 7 ? 0 : 1;
    const row = i % 7;
    const cx = x + 40 + col * (colW + 30);
    const cy = y + 128 + row * 44;
    ctx.fillStyle = 'rgba(83,216,251,0.14)';
    ctx.strokeStyle = HUD.panelEdge; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(cx, cy - 16, 128, 32, 7); ctx.fill(); ctx.stroke();
    hudText(ctx, key, cx + 64, cy + 1, 14.5, HUD.ink, 'center', 800);
    hudText(ctx, what, cx + 142, cy + 1, 15, HUD.dim, 'left', 600);
  });
  const notes = [
    '• Below stall speed the wing buffets and the nose drops — lower the nose, add throttle.',
    '• Banked turns need back-pressure; steep banks raise the stall speed.',
    '• Crates keep your speed: drop early, from lower than you think.',
    '• Scoop water by skimming the sea slow with the bucket down (it is automatic).',
    '• Landings are graded on sink rate, bank and speed. Gear down, flaps down, gentle.',
  ];
  notes.forEach((note, i) => hudText(ctx, note, x + 40, y + ph - 168 + i * 27, 15.5, HUD.ink, 'left', 600));
  const bw = 260, bh = 54, bx = w / 2 - bw / 2, by = y + ph - bh - 22;
  const hover = mouse.x * w > bx && mouse.x * w < bx + bw && mouse.y * h > by && mouse.y * h < by + bh;
  return [{ id: 'close-help', rect: drawButton(ctx, bx, by, bw, bh, 'BACK TO FLYING', { primary: true, hover }) }];
}

export { FREE_FLIGHT };
