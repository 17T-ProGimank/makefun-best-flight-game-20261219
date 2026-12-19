// WebAudio synth: engine hum tied to throttle, ring chime, warning beep,
// splash noise, winch whirr. Starts on first input (autoplay policy),
// M mutes. No audio files, no network.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.engine = null; }
  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    try {
      this.ctx = new AudioContext();
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      osc.type = 'sawtooth'; osc2.type = 'triangle';
      filter.type = 'lowpass'; filter.frequency.value = 420;
      gain.gain.value = 0.0;
      osc.connect(filter); osc2.connect(filter); filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(); osc2.start();
      this.engine = { osc, osc2, gain, filter };
    } catch { this.ctx = null; }
  }
  setEngine(throttle, speed, flying) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const f = 55 + throttle * 95 + speed * 0.35;
    this.engine.osc.frequency.setTargetAtTime(f, t, 0.08);
    this.engine.osc2.frequency.setTargetAtTime(f * 0.5 + 2, t, 0.08);
    this.engine.filter.frequency.setTargetAtTime(300 + throttle * 700, t, 0.1);
    this.engine.gain.gain.setTargetAtTime(this.muted || !flying ? 0 : 0.035 + throttle * 0.05, t, 0.12);
  }
  tone(freq, dur = 0.18, type = 'sine', vol = 0.16, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  noise(dur = 0.5, vol = 0.2, freq = 900) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = freq;
    const gain = this.ctx.createGain(); gain.gain.value = vol;
    src.connect(filter); filter.connect(gain); gain.connect(this.ctx.destination);
    src.start(t);
  }
  play(kind) {
    if (!this.ctx || this.muted) return;
    if (kind === 'ring') { this.tone(880, 0.22, 'sine', 0.18); this.tone(1318, 0.3, 'sine', 0.12); }
    else if (kind === 'ringmiss') this.tone(220, 0.25, 'square', 0.07, 160);
    else if (kind === 'drop') this.tone(520, 0.35, 'sine', 0.1, 180);
    else if (kind === 'splash') this.noise(0.55, 0.22, 700);
    else if (kind === 'scoop') this.noise(0.4, 0.14, 1100);
    else if (kind === 'stall') this.tone(1180, 0.12, 'square', 0.06);
    else if (kind === 'bump') { this.noise(0.3, 0.25, 240); this.tone(90, 0.3, 'sine', 0.2, 55); }
    else if (kind === 'crash') { this.noise(0.9, 0.3, 180); this.tone(70, 0.9, 'sawtooth', 0.16, 38); }
    else if (kind === 'land') { this.tone(660, 0.2, 'triangle', 0.16); this.tone(990, 0.35, 'triangle', 0.14); }
    else if (kind === 'rescue') { this.tone(740, 0.2, 'triangle', 0.16); this.tone(1108, 0.4, 'triangle', 0.14); }
    else if (kind === 'complete') [523, 659, 784, 1046].forEach((f, i) =>
      setTimeout(() => this.tone(f, 0.4, 'triangle', 0.16), i * 130));
  }
  toggleMute() { this.muted = !this.muted; return this.muted; }
}
