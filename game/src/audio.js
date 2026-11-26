// SKYFERRY sound: everything is synthesised with WebAudio — an engine hum
// that follows the throttle, wind noise that follows speed, and a chime
// when a ring is flown. No audio files, no network, and silence until the
// player first interacts (browsers require a gesture for audio).
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
    this.enabled = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      // Engine: a low sawtooth plus a soft sub sine.
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 58;
      const sub = this.ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.value = 29;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 320;
      this.engineOsc.connect(filt);
      sub.connect(filt);
      filt.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
      sub.start();
      // Wind: looped noise through a band-pass, gain follows airspeed.
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 500;
      bp.Q.value = 0.6;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      noise.connect(bp);
      bp.connect(this.windGain);
      this.windGain.connect(this.ctx.destination);
      noise.start();
      this.enabled = true;
    } catch {
      this.ctx = null;
    }
  }

  update(throttle, speedKt, flying) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(flying ? 0.015 + throttle * 0.05 : 0, t, 0.15);
    this.engineOsc.frequency.setTargetAtTime(52 + throttle * 55 + speedKt * 0.12, t, 0.1);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.06, speedKt * 0.00045) : 0, t, 0.2);
  }

  blip(freq = 880, dur = 0.18, vol = 0.12) {
    if (!this.enabled || !this.ctx) return;
    try {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
      o.connect(g); g.connect(this.ctx.destination);
      o.start();
      o.stop(this.ctx.currentTime + dur);
    } catch { /* sound is optional */ }
  }

  ring() { this.blip(880, 0.22, 0.14); setTimeout(() => this.blip(1318, 0.25, 0.12), 90); }
  success() { [523, 659, 784].forEach((f, i) => setTimeout(() => this.blip(f, 0.3, 0.13), i * 120)); }
  crash() { this.blip(110, 0.6, 0.16); }
}
