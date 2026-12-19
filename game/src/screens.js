// Title / sortie-select, briefing card, debrief with medal + recorder
// graph, pause and crash overlays. All drawn over the live dusk scene.
import { SORTIES, FREE_FLIGHT } from './missions.js';
import { KEYS_HELP } from './config.js';
import { fmtTime } from './random.js';
import { roundRect } from './plane.js';
import { finalReport } from './sim.js';

function dim(ctx, W, H, alpha = 0.42) {
  ctx.fillStyle = `rgba(5,8,26,${alpha})`;
  ctx.fillRect(0, 0, W, H);
}
function card(ctx, x, y, w, h, fill = 'rgba(10,14,38,0.86)', edge = 'rgba(140,220,255,0.55)') {
  ctx.save();
  ctx.fillStyle = fill; roundRect(ctx, x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = edge; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.restore();
}
function wrap(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, x, cy); line = word; cy += lineH; }
    else line = test;
  }
  if (line) ctx.fillText(line, x, cy);
  return cy + lineH;
}

export function drawTitle(ctx, W, H, selected, best) {
  dim(ctx, W, H, 0.30);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(8,12,32,0.55)';
  roundRect(ctx, W / 2 - 470, 26, 940, 168, 22); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.65)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.font = '900 76px system-ui, sans-serif';
  const titleGrad = ctx.createLinearGradient(W / 2 - 420, 0, W / 2 + 420, 0);
  titleGrad.addColorStop(0, '#ffd166'); titleGrad.addColorStop(0.5, '#fff6e5');
  titleGrad.addColorStop(1, '#7fe7ff');
  ctx.fillStyle = titleGrad;
  ctx.fillText('EMBERWING', W / 2, 104);
  ctx.font = '800 31px system-ui, sans-serif'; ctx.fillStyle = '#7dffc4';
  ctx.fillText('✦ AURORA MAIL ✦', W / 2, 146);
  ctx.font = '700 21px system-ui, sans-serif'; ctx.fillStyle = '#dbe7ff';
  ctx.fillText('18 islands · 72 rings · 6 sorties · 3 airfields · 1 carrier deck', W / 2, 178);

  // Sortie cards, two columns of three + free flight strip.
  const cards = [...SORTIES];
  const cw = 448, ch = 104, gap = 18;
  const x0 = W / 2 - cw - gap / 2, y0 = 214;
  cards.forEach((s, i) => {
    const x = x0 + (i % 2) * (cw + gap);
    const y = y0 + Math.floor(i / 2) * (ch + 14);
    const active = selected === s.id;
    card(ctx, x, y, cw, ch, active ? 'rgba(38,34,84,0.94)' : 'rgba(10,14,38,0.82)',
      active ? '#ffd166' : 'rgba(140,220,255,0.4)');
    ctx.textAlign = 'left';
    ctx.fillStyle = active ? '#ffd166' : '#7fe7ff';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText(`${s.id}`, x + 20, y + 44);
    ctx.fillStyle = '#fff6e5'; ctx.font = '800 27px system-ui, sans-serif';
    ctx.fillText(s.name, x + 58, y + 42);
    ctx.fillStyle = '#c9d6ff'; ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillText(s.tag, x + 58, y + 72);
    ctx.fillStyle = '#9fd8ff'; ctx.font = '700 17px system-ui, sans-serif';
    const medal = best[s.id] ? ` · BEST ${best[s.id].medal} ${best[s.id].score}` : '';
    ctx.fillText(`PAR ${fmtTime(s.par)} · WIND ${s.wind} m/s${medal}`, x + 58, y + 94);
  });
  const fy = y0 + 3 * (ch + 14) + 2;
  const freeActive = selected === 0;
  card(ctx, x0, fy, cw * 2 + gap, 62, freeActive ? 'rgba(38,34,84,0.94)' : 'rgba(10,14,38,0.82)',
    freeActive ? '#ffd166' : 'rgba(140,220,255,0.4)');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff6e5'; ctx.font = '800 25px system-ui, sans-serif';
  ctx.fillText(`0 · ${FREE_FLIGHT.name} — ${FREE_FLIGHT.tag}`, W / 2, fy + 40);
  ctx.fillStyle = '#ffd166'; ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('Press 1–6 or 0 to choose · ENTER to fly', W / 2, fy + 102);
  ctx.restore();
}

export function drawBriefing(ctx, W, H, sim) {
  dim(ctx, W, H, 0.34);
  const s = sim.sortie;
  const w = 780, h = 430, x = W / 2 - w / 2, y = H / 2 - h / 2 - 10;
  card(ctx, x, y, w, h);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7fe7ff'; ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText(s.id ? `SORTIE ${s.id} OF 6 · BRIEFING` : 'FREE FLIGHT · BRIEFING', x + 40, y + 52);
  ctx.fillStyle = '#fff6e5'; ctx.font = '900 48px system-ui, sans-serif';
  ctx.fillText(s.name, x + 40, y + 104);
  ctx.fillStyle = '#ffd166'; ctx.font = '700 23px system-ui, sans-serif';
  ctx.fillText(s.tag, x + 40, y + 140);
  ctx.fillStyle = '#e6eeff'; ctx.font = '500 22px system-ui, sans-serif';
  const after = wrap(ctx, s.brief, x + 40, y + 184, w - 80, 31);
  ctx.font = '700 20px system-ui, sans-serif'; ctx.fillStyle = '#7dffc4';
  const stats = s.par
    ? `PAR ${fmtTime(s.par)}   ·   WIND ${s.wind} m/s   ·   OBJECTIVES ${sim.objectives.length}   ·   MEDALS S / A / B / C`
    : 'NO CLOCK · NO OBJECTIVES · THE WHOLE CHART IS YOURS';
  ctx.fillText(stats, x + 40, after + 16);
  // Controls grid.
  ctx.font = '600 18px system-ui, sans-serif';
  KEYS_HELP.slice(0, 6).forEach(([key, what], i) => {
    const cx = x + 40 + (i % 3) * 248, cy = after + 58 + Math.floor(i / 3) * 32;
    ctx.fillStyle = '#ffd166'; ctx.fillText(key, cx, cy);
    ctx.fillStyle = '#c9d6ff';
    ctx.fillText(what, cx + ctx.measureText(`${key}  `).width, cy);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166'; ctx.font = '800 27px system-ui, sans-serif';
  ctx.fillText('ENTER / SPACE — TAKE OFF', W / 2, y + h - 30);
  ctx.restore();
}

export function drawDebrief(ctx, W, H, sim) {
  dim(ctx, W, H, 0.40);
  const rep = finalReport(sim);
  const w = 860, h = 560, x = W / 2 - w / 2, y = H / 2 - h / 2;
  card(ctx, x, y, w, h);
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#7fe7ff'; ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText(sim.state === 'crashed' ? 'SORTIE DEBRIEF · AIRCRAFT DOWN' : 'SORTIE DEBRIEF · MAIL DELIVERED', x + 42, y + 50);
  ctx.fillStyle = '#fff6e5'; ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText(sim.sortie.name, x + 42, y + 100);
  // Medal disc.
  const mx = x + w - 118, my = y + 104;
  const medalCol = { S: '#ffd166', A: '#e8f1ff', B: '#ffb37a', C: '#c9a37a' }[rep.medal] || '#8a93b8';
  const mg = ctx.createRadialGradient(mx - 18, my - 18, 8, mx, my, 66);
  mg.addColorStop(0, '#fff6e5'); mg.addColorStop(0.45, medalCol); mg.addColorStop(1, '#7a5a2e');
  ctx.fillStyle = mg;
  ctx.beginPath(); ctx.arc(mx, my, 62, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(20,16,40,0.6)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#241a08'; ctx.textAlign = 'center';
  ctx.font = '900 62px system-ui, sans-serif';
  ctx.fillText(rep.medal, mx, my + 22);
  ctx.fillStyle = '#9fd8ff'; ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText('MEDAL', mx, my + 92);
  // Score + stat rows.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166'; ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillText(rep.score.toLocaleString('en-US'), x + 42, y + 172);
  ctx.fillStyle = '#9fd8ff'; ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillText('POINTS', x + 46, y + 198);
  const rows = [
    ['Time', `${fmtTime(rep.time)}${rep.par ? `  (par ${fmtTime(rep.par)})` : ''}`],
    ['Rings', `${rep.ringsHit} clean · ${rep.ringsMissed} missed · best combo ×${rep.bestCombo}`],
    ['Landing grade', rep.landingGrade || '—'],
    ['Fuel / hull', `${rep.fuelLeft}% / ${rep.hull}%`],
  ];
  ctx.font = '600 22px system-ui, sans-serif';
  rows.forEach(([k, v], i) => {
    const ry = y + 244 + i * 38;
    ctx.fillStyle = '#9fd8ff'; ctx.fillText(k, x + 42, ry);
    ctx.fillStyle = '#fff6e5'; ctx.fillText(v, x + 250, ry);
  });
  drawRecorder(ctx, x + 42, y + 404, w - 84, 92, sim);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166'; ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('R — FLY IT AGAIN    ·    1–6 / 0 — NEXT SORTIE    ·    ESC — TITLE', W / 2, y + h - 24);
  ctx.restore();
}

function drawRecorder(ctx, x, y, w, h, sim) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,12,32,0.7)';
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,255,0.4)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#9fd8ff'; ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('FLIGHT RECORDER — ALTITUDE (GOLD) · SPEED (CYAN)', x + 14, y + 22);
  const hist = sim.history;
  if (hist.length > 1) {
    const tMax = Math.max(1, hist[hist.length - 1].t);
    const line = (get, max, colour) => {
      ctx.strokeStyle = colour; ctx.lineWidth = 2.6; ctx.beginPath();
      hist.forEach((pt, i) => {
        const px = x + 14 + (pt.t / tMax) * (w - 28);
        const py = y + h - 10 - (get(pt) / max) * (h - 42);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
    };
    line((pt) => pt.alt, 1200, '#ffd166');
    line((pt) => pt.speed, 140, '#7fe7ff');
  }
  ctx.restore();
}

export function drawPause(ctx, W, H) {
  dim(ctx, W, H, 0.45);
  ctx.save(); ctx.textAlign = 'center';
  ctx.fillStyle = '#fff6e5'; ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillText('PAUSED', W / 2, H / 2 - 10);
  ctx.fillStyle = '#c9d6ff'; ctx.font = '700 23px system-ui, sans-serif';
  ctx.fillText('P — resume · R — restart sortie · ESC — title', W / 2, H / 2 + 38);
  ctx.restore();
}

export function drawControlsStrip(ctx, W, H) {
  ctx.save();
  ctx.font = '600 16px system-ui, sans-serif'; ctx.textAlign = 'center';
  const text = KEYS_HELP.slice(0, 7).map(([k, v]) => `${k} ${v}`).join('   ·   ');
  const tw = Math.min(W - 40, ctx.measureText(text).width);
  ctx.fillStyle = 'rgba(8,12,32,0.66)';
  roundRect(ctx, W / 2 - tw / 2 - 18, H - 46, tw + 36, 34, 10); ctx.fill();
  ctx.fillStyle = '#dbe7ff';
  ctx.fillText(text, W / 2, H - 23);
  ctx.restore();
}
