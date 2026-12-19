// Keyboard and mouse input. Held keys feed the flight model each frame;
// tapped keys fire one-shot actions (flaps, gear, drop, camera...) through
// a callback. Mouse position steers gently when the pilot holds the button,
// and clicks drive the menus.

export class InputControls {
  constructor(canvas, onAction) {
    this.canvas = canvas;
    this.onAction = onAction;
    this.held = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: null };
    this.enabled = true;

    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
      if (!e.repeat) this.onAction(key);
      this.held.add(key);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.held.clear());

    canvas.addEventListener('pointermove', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - rect.left) / rect.width;
      this.mouse.y = (e.clientY - rect.top) / rect.height;
    });
    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.down = true;
      this.mouse.clicked = {
        x: (e.clientX - rect.left) / rect.width,
        y: (e.clientY - rect.top) / rect.height,
      };
    });
    window.addEventListener('pointerup', () => { this.mouse.down = false; });
  }

  /** Consume a pending menu click, if any. Coordinates are 0..1 of canvas. */
  takeClick() {
    const click = this.mouse.clicked;
    this.mouse.clicked = null;
    return click;
  }

  /**
   * The flight-model input for this frame: pitch/roll -1..1 (mouse blends
   * in while held), throttleDelta per second, rudder -1..1.
   */
  flightInput() {
    const h = this.held;
    let pitch = 0, roll = 0, rudder = 0, throttleDelta = 0;
    if (h.has('arrowup')) pitch -= 1;        // push: nose down, like a stick
    if (h.has('arrowdown')) pitch += 1;      // pull: nose up
    if (h.has('arrowleft') || h.has('a')) roll -= 1;
    if (h.has('arrowright') || h.has('d')) roll += 1;
    if (h.has('q')) rudder -= 1;
    if (h.has('e')) rudder += 1;
    if (h.has('w') || h.has('shift')) throttleDelta += 0.55;
    if (h.has('s') || h.has('control')) throttleDelta -= 0.55;
    if (h.has('0')) throttleDelta = -4;      // chop throttle
    if (h.has('9')) throttleDelta = 4;       // full throttle
    if (this.mouse.down) {
      // Hold the mouse to steer: offset from centre is the stick.
      roll += (this.mouse.x - 0.5) * 2.4;
      pitch += (this.mouse.y - 0.5) * 2.2;
    }
    const clamp1 = (v) => Math.max(-1, Math.min(1, v));
    return { pitch: clamp1(pitch), roll: clamp1(roll), rudder, throttleDelta };
  }
}

export const CONTROL_LINES = [
  ['↑ / ↓', 'Push / pull the stick (nose down / up)'],
  ['← →  or A / D', 'Bank left / right — banked turns'],
  ['W / S  (Shift / Ctrl)', 'Throttle up / down'],
  ['9 / 0', 'Full throttle / chop throttle'],
  ['Q / E', 'Rudder — line up drops and landings'],
  ['F', 'Flaps (slower stall, more drag)'],
  ['G', 'Landing gear up / down'],
  ['B', 'Drop crate / release water bucket'],
  ['C', 'Chase view ⇄ cockpit view'],
  ['Mouse hold', 'Steer with the mouse'],
  ['P or Esc', 'Pause'], ['R', 'Restart sortie'],
  ['M', 'Mute'], ['H', 'Help overlay'],
];
