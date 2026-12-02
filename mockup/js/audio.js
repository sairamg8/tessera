/** Procedural Web Audio Engine + Custom FlexPomo Completion Tones. */
import { state } from "./state.js";

function playToneSequence(ctx, type, freqs, duration, peakGain, stepSec) {
  freqs.forEach((f, idx) => {
    const now = ctx.currentTime + idx * stepSec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f, now);
    gain.gain.setValueAtTime(peakGain, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  });
}

export const AudioEngine = {
  ctx: null,
  sfxEnabled: true,
  ambientEnabled: false,
  ambientNodes: null,

  ensureCtx() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    return this.ctx;
  },

  playPop(freq = 520, duration = 0.06) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.35, now + duration);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  },

  playChime() {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (ctx) playToneSequence(ctx, "triangle", [523.25, 659.25, 783.99], 0.35, 0.055, 0.065);
  },

  playTonePreset(preset = "chime", customDataUrl = null) {
    if (!this.sfxEnabled) return;
    if (preset === "custom" && customDataUrl) {
      try {
        const audio = new Audio(customDataUrl);
        audio.volume = 0.75;
        audio.play().catch(() => this.playChime());
        return;
      } catch (_) {
        this.playChime();
        return;
      }
    }
    const ctx = this.ensureCtx();
    if (!ctx) return;
    if (preset === "bell") playToneSequence(ctx, "sine", [880, 1318.5, 1760], 0.55, 0.07, 0.05);
    else if (preset === "sine") playToneSequence(ctx, "sine", [528], 0.7, 0.08, 0);
    else if (preset === "gong") playToneSequence(ctx, "triangle", [220, 330, 440], 1.1, 0.08, 0.03);
    else this.playChime();
  },

  playCompletionTone() {
    const ts = state?.toneSettings || { preset: "chime", customDataUrl: null };
    this.playTonePreset(ts.preset || "chime", ts.customDataUrl || null);
  },

  toggleAmbient() {
    this.ambientEnabled = !this.ambientEnabled;
    if (this.ambientEnabled) {
      const ctx = this.ensureCtx();
      if (!ctx) return false;
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = ((lastOut + 0.02 * white) / 1.02) * 2.2;
        lastOut = data[i] / 2.2;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 320;
      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.09;
      const droneOsc = ctx.createOscillator();
      droneOsc.type = "sine";
      droneOsc.frequency.value = 110;
      const droneGain = ctx.createGain();
      droneGain.gain.value = 0.015;
      noise.connect(filter);
      filter.connect(masterGain);
      masterGain.connect(ctx.destination);
      droneOsc.connect(droneGain);
      droneGain.connect(ctx.destination);
      noise.start();
      droneOsc.start();
      this.ambientNodes = { noise, droneOsc };
    } else if (this.ambientNodes) {
      try {
        this.ambientNodes.noise.stop();
        this.ambientNodes.droneOsc.stop();
      } catch (_) {}
      this.ambientNodes = null;
    }
    return this.ambientEnabled;
  }
};
