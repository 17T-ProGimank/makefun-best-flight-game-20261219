// EMBERWING: Aurora Mail — entry point. Wires world + sim + renderer +
// HUD + screens + input + sound into one requestAnimationFrame loop.
// URL params: ?seed=N (world), ?shot=flight|cockpit|missions|debrief.
import { buildWorld } from './world.js';
import { sortieById } from './missions.js';
import { createSim, step, dropCargo, finalReport } from './sim.js';
import { renderWorld } from './render.js';
import { drawPlaneChase, drawCockpit } from './plane.js';
import { drawHud } from './hud.js';
import { drawTitle, drawBriefing, drawDebrief, drawPause, drawControlsStrip } from './screens.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shot = params.get('shot');
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const app = {
  world: buildWorld(seed),
  seed,
  screen: 'title', // title | briefing | flying | debrief
  selected: 1,
  view: 'chase',
  paused: false,
  best: loadBest(),
  sim: null,
  sound: new Sound(),
  startSortie(id, instant = false) {
    this.selected = id;
    this.sim = createSim(this.world, sortieById(id), this.seed);
    this.paused = false;
    if (instant) { this.sim.state = 'flying'; this.screen = 'flying'; }
    else { this.sim.state = 'briefing'; this.screen = 'briefing'; }
    announce(`${this.sim.sortie.name}. ${this.sim.sortie.brief}`);
  },
};
app.sim = createSim(app.world, sortieById(1), seed);
app.sim.state = 'briefing';
// Title backdrop: parked on the aurora road facing the volcano.
Object.assign(app.sim.plane, { x: -1050, y: 430, z: 1150, heading: 0.72, pitch: 0.02, roll: 0.12 });
app.sim.time = 42;

function loadBest() {
  try { return JSON.parse(localStorage.getItem('emberwing-best') || '{}'); } catch { return {}; }
}
function saveBest() {
  try { localStorage.setItem('emberwing-best', JSON.stringify(app.best)); } catch { /* private mode */ }
}
function announce(text) { status.textContent = text; }

const input = new Input(canvas, (key) => {
  app.sound.ensure();
  if (app.sound.ctx && app.sound.ctx.state === 'suspended') app.sound.ctx.resume();
  handleKey(key);
});

function handleKey(key) {
  const sim = app.sim;
  if (key === 'm') { announce(app.sound.toggleMute() ? 'Sound muted' : 'Sound on'); return; }
  if (app.screen === 'title') {
    if (key >= '0' && key <= '6') { app.selected = Number(key); return; }
    if (key === 'enter' || key === ' ' || key === '__click') app.startSortie(app.selected);
    return;
  }
  if (app.screen === 'briefing') {
    if (key === 'enter' || key === ' ' || key === '__click') {
      sim.state = 'flying'; app.screen = 'flying';
      announce('Airborne. Follow the gold marker.');
    } else if (key === 'escape') app.screen = 'title';
    else if (key >= '0' && key <= '6') app.startSortie(Number(key));
    return;
  }
  if (app.screen === 'debrief') {
    if (key === 'r') app.startSortie(app.selected, true);
    else if (key >= '0' && key <= '6') app.startSortie(Number(key));
    else if (key === 'escape' || key === 'enter') app.screen = 'title';
    return;
  }
  // Flying.
  if (key === 'c') { app.view = app.view === 'chase' ? 'cockpit' : 'chase'; return; }
  if (key === 'p') { app.paused = !app.paused; return; }
  if (key === 'r') { app.startSortie(app.selected, true); return; }
  if (key === 'escape') { app.screen = 'title'; return; }
  if (key >= '0' && key <= '6') { app.startSortie(Number(key)); return; }
  if (key === ' ' && !app.paused) dropCargo(sim);
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

if (shot) stageShot(app, shot);

let last = performance.now();
let stallBeepAt = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const W = canvas.width, H = canvas.height;
  const sim = app.sim;

  if (app.screen === 'flying' && !app.paused && !shot) {
    step(sim, input.read(), dt);
    for (const ev of sim.events.splice(0)) {
      if (ev.kind === 'stall') {
        if (now - stallBeepAt > 700) { app.sound.play('stall'); stallBeepAt = now; }
      } else app.sound.play(ev.kind);
      if (ev.kind === 'complete' || ev.kind === 'crash') finishSortie();
    }
    if ((sim.state === 'done' || sim.state === 'crashed') && app.screen === 'flying') finishSortie();
  } else if (app.screen === 'title' || app.screen === 'briefing') {
    sim.time += dt; // keep aurora, smoke and lighthouse alive behind menus
    sim.plane.roll = Math.sin(sim.time * 0.4) * 0.14;
  }
  app.sound.setEngine(sim.plane.throttle, sim.plane.speed, app.screen === 'flying' && !app.paused);

  renderWorld(ctx, W, H, sim, app.view);
  if (app.view === 'cockpit' && app.screen !== 'title') drawCockpit(ctx, W, H, sim);
  else drawPlaneChase(ctx, W, H, sim);

  if (app.screen === 'title') { drawTitle(ctx, W, H, app.selected, app.best); drawControlsStrip(ctx, W, H); }
  else if (app.screen === 'briefing') drawBriefing(ctx, W, H, sim);
  else if (app.screen === 'debrief') drawDebrief(ctx, W, H, sim);
  else {
    drawHud(ctx, W, H, sim, app.view);
    if (app.paused) drawPause(ctx, W, H);
  }
}

function finishSortie() {
  if (app.screen === 'debrief') return;
  app.screen = 'debrief';
  const rep = finalReport(app.sim);
  const id = app.sim.sortie.id;
  if (id && (!app.best[id] || rep.score > app.best[id].score)) {
    app.best[id] = { score: rep.score, medal: rep.medal };
    saveBest();
  }
  announce(`Sortie complete. Score ${rep.score}, medal ${rep.medal}.`);
}

requestAnimationFrame(frame);
// Exposed for headless verification (console-error + state checks).
window.__emberwing = app;
