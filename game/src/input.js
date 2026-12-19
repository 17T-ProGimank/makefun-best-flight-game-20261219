// Keyboard + touch input. One documented scheme:
// arrows bank/climb, W/S throttle, SPACE action, C camera, P pause,
// R restart, 1-6 sortie, M mute. Touch: left/right halves bank,
// upper/lower steer pitch, double-tap drops.
export class Input {
  constructor(canvas, onKey) {
    this.keys = new Set();
    this.touch = { roll: 0, pitch: 0, action: false };
    this.onKey = onKey;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) this.onKey(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    let lastTap = 0;
    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const now = performance.now();
      if (now - lastTap < 320) this.onKey(' ');
      lastTap = now;
      this.updateTouch(e, canvas);
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => { e.preventDefault(); this.updateTouch(e, canvas); }, { passive: false });
    canvas.addEventListener('touchend', () => { this.touch = { roll: 0, pitch: 0, action: false }; });
    canvas.addEventListener('mousedown', () => this.onKey('__click'));
  }
  updateTouch(e, canvas) {
    const rect = canvas.getBoundingClientRect();
    let roll = 0, pitch = 0;
    for (const t of e.touches) {
      const nx = (t.clientX - rect.left) / rect.width;
      const ny = (t.clientY - rect.top) / rect.height;
      roll += nx < 0.5 ? -1 : 1;
      pitch += ny < 0.42 ? 1 : ny > 0.62 ? -1 : 0;
    }
    this.touch = { roll: Math.sign(roll), pitch: Math.sign(pitch), action: e.touches.length >= 2 };
  }
  read() {
    const k = this.keys;
    const roll = (k.has('arrowright') || k.has('d') ? 1 : 0) - (k.has('arrowleft') || k.has('a') ? 1 : 0);
    const pitch = (k.has('arrowup') ? 1 : 0) - (k.has('arrowdown') ? 1 : 0);
    const throttle = (k.has('w') || k.has('shift') ? 1 : 0) - (k.has('s') || k.has('control') ? 1 : 0);
    return {
      roll: roll || this.touch.roll,
      pitch: pitch || this.touch.pitch,
      throttle,
      action: k.has(' ') || this.touch.action,
    };
  }
}
