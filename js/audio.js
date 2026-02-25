export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.volume = 0.6;
  }

  ensureContext() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.master.gain.value = this.volume;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setVolume(v) {
    this.volume = Number(v);
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
  }

  beep({ type = 'sine', freq = 440, duration = 0.1, sweep = 0, gain = 0.25 }) {
    if (this.muted) return;
    this.ensureContext();
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (sweep) osc.frequency.linearRampToValueAtTime(freq + sweep, now + duration);
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + duration);
  }

  play(name) {
    const map = {
      food: () => this.beep({ type: 'triangle', freq: 520, duration: 0.12, sweep: 120 }),
      item: () => this.beep({ type: 'square', freq: 780, duration: 0.16, sweep: -180 }),
      crash: () => this.beep({ type: 'sawtooth', freq: 220, duration: 0.35, sweep: -160, gain: 0.35 }),
      levelup: () => {
        this.beep({ type: 'triangle', freq: 500, duration: 0.1, sweep: 120 });
        setTimeout(() => this.beep({ type: 'triangle', freq: 730, duration: 0.15, sweep: 220 }), 100);
      },
      ui: () => this.beep({ type: 'sine', freq: 620, duration: 0.07, sweep: 40, gain: 0.16 }),
      buff: () => this.beep({ type: 'square', freq: 320, duration: 0.18, sweep: 260, gain: 0.22 }),
    };
    map[name]?.();
  }
}
