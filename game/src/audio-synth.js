// WebAudio synthesis: no audio files, everything is oscillators and noise.
// Engine hum tracks RPM, wind tracks airspeed, and one-shot stings mark
// rings, drops, warnings and landings. Starts on first user gesture.

export class AudioSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.wind = null;
  }

  /** Create the context on a user gesture (browser autoplay rules). */
  unlock() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startEngine();
    this.startWind();
  }

  startEngine() {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 55;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 28;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(filter); sub.connect(filter);
    filter.connect(gain); gain.connect(this.master);
    osc.start(); sub.start();
    this.engine = { osc, sub, filter, gain };
  }

  startWind() {
    const ctx = this.ctx;
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;      // pink-ish
      data[i] = last * 1.6;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 600;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter); filter.connect(gain); gain.connect(this.master);
    source.start();
    this.wind = { filter, gain };
  }

  /** Per-frame: engine pitch from RPM, wind from airspeed. */
  update(rpm, speed, flying) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const base = 42 + rpm * 95;
    this.engine.osc.frequency.setTargetAtTime(base, t, 0.08);
    this.engine.sub.frequency.setTargetAtTime(base / 2, t, 0.08);
    this.engine.filter.frequency.setTargetAtTime(300 + rpm * 900, t, 0.1);
    this.engine.gain.gain.setTargetAtTime(flying ? 0.05 + rpm * 0.09 : 0, t, 0.12);
    this.wind.gain.gain.setTargetAtTime(flying ? Math.min(0.16, speed / 700) : 0, t, 0.2);
    this.wind.filter.frequency.setTargetAtTime(350 + speed * 11, t, 0.2);
  }

  tone(freq, dur, type = 'sine', vol = 0.18, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noiseBurst(dur, vol, freq) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const length = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    source.connect(filter); filter.connect(gain); gain.connect(this.master);
    source.start();
  }

  ringChime(combo) { this.tone(880 + combo * 110, 0.35, 'sine', 0.2); this.tone(1320 + combo * 110, 0.4, 'sine', 0.12, null, 0.07); }
  dropWhistle() { this.tone(1400, 0.7, 'sine', 0.07, 500); }
  splash() { this.noiseBurst(0.7, 0.3, 900); }
  thump(hard) { this.noiseBurst(0.25, hard ? 0.5 : 0.25, 220); this.tone(70, 0.3, 'sine', 0.3, 40); }
  warningBeep() { this.tone(1180, 0.12, 'square', 0.06); }
  scoop() { this.noiseBurst(0.9, 0.22, 1400); }
  successSting() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.45, 'triangle', 0.16, null, i * 0.13)); }
  failSting() { [392, 330, 262].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.14, null, i * 0.18)); }
  click() { this.tone(660, 0.06, 'triangle', 0.1); }
  flarePop() { this.noiseBurst(0.15, 0.2, 2400); this.tone(1500, 0.3, 'sine', 0.05, 900); }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
