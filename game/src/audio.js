// audio.js — every sound in the game is synthesized with WebAudio, no audio files.
// A kick is a filtered thump, a whistle is two detuned square tones, a goal is a
// crowd-noise swell built from filtered noise, and the menu click is a short blip.

export class SoundEngine {
  constructor() {
    this.context = null;
    this.master = null;
    this.muted = false;
    this.cheerLevel = 0;
  }

  /** Created lazily on the first user gesture so browsers allow audio. */
  ensure() {
    if (this.context) {
      if (this.context.state === 'suspended') void this.context.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.context.destination);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  /** A short burst of filtered noise, the body of kicks and whistles. */
  burst({ duration, frequency, type = 'lowpass', gain = 0.6, when = 0 }) {
    if (!this.context || this.muted) return;
    const t0 = this.context.currentTime + when;
    const source = this.context.createBufferSource();
    const length = Math.max(1, Math.floor(this.context.sampleRate * duration));
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    const amp = this.context.createGain();
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    source.connect(filter).connect(amp).connect(this.master);
    source.start(t0);
    source.stop(t0 + duration);
  }

  /** A pitched tone with a fast attack and an exponential tail. */
  tone({ frequency, duration, type = 'sine', gain = 0.3, slideTo = null, when = 0 }) {
    if (!this.context || this.muted) return;
    const t0 = this.context.currentTime + when;
    const osc = this.context.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
    const amp = this.context.createGain();
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(amp).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  kick(power = 1) {
    this.burst({ duration: 0.09, frequency: 320, gain: 0.5 * power });
    this.tone({ frequency: 160, duration: 0.08, type: 'triangle', gain: 0.35 * power, slideTo: 70 });
  }

  pass() {
    this.burst({ duration: 0.06, frequency: 700, gain: 0.3 });
  }

  tackle() {
    this.burst({ duration: 0.07, frequency: 500, type: 'bandpass', gain: 0.35 });
  }

  click() {
    this.tone({ frequency: 880, duration: 0.06, type: 'square', gain: 0.12 });
  }

  bounce() {
    this.tone({ frequency: 220, duration: 0.05, type: 'triangle', gain: 0.18, slideTo: 140 });
  }

  whistle(times = 1) {
    for (let i = 0; i < times; i++) {
      const when = i * 0.32;
      this.tone({ frequency: 2350, duration: 0.26, type: 'square', gain: 0.12, when });
      this.tone({ frequency: 2510, duration: 0.26, type: 'square', gain: 0.08, when });
    }
  }

  /** The crowd roars: a long noise swell plus a rising celebratory tone. */
  goalCheer() {
    this.burst({ duration: 2.4, frequency: 900, type: 'bandpass', gain: 0.5 });
    this.burst({ duration: 2.4, frequency: 2400, type: 'highpass', gain: 0.16, when: 0.1 });
    this.tone({ frequency: 523, duration: 0.5, type: 'triangle', gain: 0.16, slideTo: 784, when: 0.05 });
    this.cheerLevel = 1;
  }

  /** Called every frame; the crowd murmur follows the excitement level. */
  update(dt) {
    if (!this.context) return;
    this.cheerLevel = Math.max(0, this.cheerLevel - dt * 0.35);
  }
}
