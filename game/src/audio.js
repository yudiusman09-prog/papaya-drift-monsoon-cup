// All sound is synthesized with WebAudio: a little two-stroke engine, a
// pentatonic marimba loop, and one-shot effects. No audio files, no network.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.musicTimer = 0;
    this.step = 0;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(this.ctx.destination);

    // Engine: sawtooth + sub square through a low-pass filter.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.subOsc = this.ctx.createOscillator();
    this.subOsc.type = "square";
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 900;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter); this.subOsc.connect(filter);
    filter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.subOsc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.8;
    return this.muted;
  }

  engine(speedPercent, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freq = 55 + speedPercent * 165;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.05);
    this.subOsc.frequency.setTargetAtTime(freq / 2, t, 0.05);
    this.engineGain.gain.setTargetAtTime(racing ? 0.045 + speedPercent * 0.05 : 0, t, 0.09);
  }

  tone(freq, dur = 0.16, type = "sine", vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noise(dur = 0.25, vol = 0.14, freq = 1200, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, (dur * this.ctx.sampleRate) | 0);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass"; filter.frequency.value = freq;
    const gain = this.ctx.createGain(); gain.gain.value = vol;
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start(t0);
  }

  beep(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.22, "square", 0.12); }
  pickup() { this.tone(660, 0.1, "triangle", 0.18); this.tone(990, 0.16, "triangle", 0.18, null, 0.07); }
  papaya() { this.tone(1175, 0.09, "sine", 0.14); }
  boost() { this.noise(0.5, 0.16, 700); this.tone(220, 0.5, "sawtooth", 0.07, 660); }
  slip() { this.tone(700, 0.45, "sine", 0.18, 140); }
  bump() { this.noise(0.12, 0.2, 300); this.tone(90, 0.16, "sine", 0.22, 55); }
  gust() { this.noise(0.8, 0.18, 500); }
  lap() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.18, "triangle", 0.16, null, i * 0.1)); }
  fanfare() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
      this.tone(f, 0.34, "triangle", 0.18, null, i * 0.16));
  }

  // Cheerful marimba-ish loop in C major pentatonic, scheduled from the
  // game loop so it pauses with the race.
  music(dt, racing) {
    if (!this.ctx || !racing) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 0.21;
    const scale = [523, 587, 659, 784, 880, 1047];
    const melody = [0, 2, 4, 2, 5, 4, 2, 1, 0, 2, 4, 4, 3, 2, 1, -1,
                    0, 2, 4, 2, 5, 5, 4, 2, 4, 3, 2, 1, 2, -1, -1, -1];
    const note = melody[this.step % melody.length];
    if (note >= 0) this.tone(scale[note], 0.2, "triangle", 0.055);
    if (this.step % 8 === 0) this.tone(131, 0.5, "sine", 0.09);
    if (this.step % 8 === 4) this.tone(196, 0.4, "sine", 0.07);
    if (this.step % 2 === 0) this.noise(0.03, 0.012, 6000);
    this.step++;
  }
}
