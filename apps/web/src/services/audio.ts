import type { TonePreset, ToneSettings } from "@tessera/core";

class SoundEngine {
  private ctx: AudioContext | null = null;
  private ambientNodes: {
    noise: AudioBufferSourceNode;
    filter: BiquadFilterNode;
    gain: GainNode;
    drone: OscillatorNode;
    droneGain: GainNode;
  } | null = null;
  private unlockBound = false;
  sfxEnabled = true;
  ambientEnabled = false;

  constructor() {
    if (typeof window !== "undefined" && !this.unlockBound) {
      this.unlockBound = true;
      const unlock = () => {
        window.removeEventListener("pointerdown", unlock);
        window.removeEventListener("keydown", unlock);
        const ctx = this.ensureCtx();
        if (ctx && ctx.state === "suspended") {
          void ctx.resume().catch(() => {});
        }
      };
      window.addEventListener("pointerdown", unlock, { passive: true });
      window.addEventListener("keydown", unlock, { passive: true });
    }
  }

  private ensureCtx(): AudioContext | null {
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playToneSequence(
    type: OscillatorType,
    freqs: number[],
    duration: number,
    peakGain: number,
    stepSec: number
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const trigger = () => {
      freqs.forEach((freq, idx) => {
        const now = ctx.currentTime + idx * stepSec;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(peakGain, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
      });
    };
    if (ctx.state === "suspended") {
      void ctx.resume().then(trigger).catch(() => {});
    } else {
      trigger();
    }
  }

  playPop(freq = 540, duration = 0.06): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const trigger = () => {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.32, now + duration);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    };
    if (ctx.state === "suspended") {
      void ctx.resume().then(trigger).catch(() => {});
    } else {
      trigger();
    }
  }

  playChime(): void {
    if (!this.sfxEnabled) return;
    this.playToneSequence("triangle", [523.25, 659.25, 783.99], 0.35, 0.055, 0.065);
  }

  playTonePreset(preset: TonePreset = "chime", customDataUrl: string | null = null): void {
    if (!this.sfxEnabled) return;
    if (preset === "custom" && customDataUrl) {
      try {
        const audio = new Audio(customDataUrl);
        audio.volume = 0.75;
        audio.play().catch(() => this.playChime());
        return;
      } catch {
        this.playChime();
        return;
      }
    }
    if (preset === "bell") this.playToneSequence("sine", [880, 1318.5, 1760], 0.55, 0.07, 0.05);
    else if (preset === "sine") this.playToneSequence("sine", [528], 0.7, 0.08, 0);
    else if (preset === "gong") this.playToneSequence("triangle", [220, 330, 440], 1.1, 0.08, 0.03);
    else this.playChime();
  }

  playCompletionTone(settings?: ToneSettings): void {
    this.playTonePreset(settings?.preset ?? "chime", settings?.customDataUrl ?? null);
  }

  toggleAmbient(): boolean {
    const nextEnabled = !this.ambientEnabled;
    if (nextEnabled) {
      const ctx = this.ensureCtx();
      if (!ctx) return false;
      this.ambientEnabled = true;
      const startNodes = () => {
        if (!this.ambientEnabled || this.ambientNodes) return;
        const bufferSize = ctx.sampleRate * 2;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          data[i] = ((lastOut + 0.02 * white) / 1.02) * 2.1;
          lastOut = data[i] ?? 0;
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 320;

        const gain = ctx.createGain();
        gain.gain.value = 0.08;

        const drone = ctx.createOscillator();
        drone.type = "sine";
        drone.frequency.value = 110;
        const droneGain = ctx.createGain();
        droneGain.gain.value = 0.015;

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        drone.connect(droneGain);
        droneGain.connect(ctx.destination);
        noise.start();
        drone.start();
        this.ambientNodes = { noise, filter, gain, drone, droneGain };
      };
      if (ctx.state === "suspended") {
        void ctx.resume().then(startNodes).catch(() => {});
      } else {
        startNodes();
      }
    } else {
      this.ambientEnabled = false;
      if (this.ambientNodes) {
        const { noise, filter, gain, drone, droneGain } = this.ambientNodes;
        try {
          noise.stop();
          drone.stop();
        } catch {
          // Ignore stop errors
        }
        noise.disconnect();
        filter.disconnect();
        gain.disconnect();
        drone.disconnect();
        droneGain.disconnect();
        noise.buffer = null;
        this.ambientNodes = null;
      }
    }
    return this.ambientEnabled;
  }
}

export const AudioEngine = new SoundEngine();
