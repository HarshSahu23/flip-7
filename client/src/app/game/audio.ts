/**
 * Procedural Sound Effects via Web Audio API.
 * 100% offline, zero external audio assets.
 */
class SoundManager {
  private ctx: AudioContext | null = null;
  private isMuted = false;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch((err: unknown) => {
        void err;
      });
    }
    return this.ctx;
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    return this.isMuted;
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
  }

  /** Warm cardstock: a soft fibrous drag, a low flex, and a gentle settling tap. */
  private playPaper(kind: 'flip' | 'slide' | 'discard'): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const variation = .94 + Math.random() * .12;
      const duration = (kind === 'slide' ? .28 : kind === 'discard' ? .36 : .21) * variation;
      const bufferSize = Math.ceil(ctx.sampleRate * duration);
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let fiber = 0;
      const grainRate = 28 + Math.random() * 18;
      for (let i = 0; i < bufferSize; i++) {
        const grain = Math.random() * 2 - 1;
        fiber = .7 * fiber + .3 * grain;
        output[i] = fiber * (1.1 + .25 * Math.sin(i / ctx.sampleRate * grainRate));
      }

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;

      // A descending, rounded rustle avoids the old bright upward hiss.
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      const texture = .9 + Math.random() * .2;
      filter.frequency.setValueAtTime((kind === 'slide' ? 720 : kind === 'discard' ? 950 : 1150) * texture, now);
      filter.frequency.exponentialRampToValueAtTime(kind === 'slide' ? 380 : 520, now + duration);
      filter.Q.setValueAtTime(.5, now);

      const softness = ctx.createBiquadFilter();
      softness.type = 'lowpass';
      softness.frequency.setValueAtTime(1900 * texture, now);
      softness.Q.setValueAtTime(.4, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(.001, now);
      gain.gain.linearRampToValueAtTime(kind === 'slide' ? .16 : .23, now + (kind === 'slide' ? .035 : .02));
      gain.gain.exponentialRampToValueAtTime(kind === 'slide' ? .055 : .075, now + duration * .52);
      gain.gain.exponentialRampToValueAtTime(.001, now + duration);

      whiteNoise.connect(filter);
      filter.connect(softness);
      softness.connect(gain);
      gain.connect(ctx.destination);

      whiteNoise.start(now);
      whiteNoise.stop(now + duration);

      // A slower low flex adds the body of cardboard, rather than a sharp click.
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(112 * texture, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + .075);

      oscGain.gain.setValueAtTime(.001, now);
      oscGain.gain.linearRampToValueAtTime(kind === 'slide' ? .035 : .07, now + .008);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + .095);

      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + .11);

      // Slides and discards land with a quiet second contact; each draw varies.
      if (kind !== 'flip') {
        const settleAt = now + duration * .68;
        const settle = ctx.createOscillator();
        const settleGain = ctx.createGain();
        settle.type = 'sine';
        settle.frequency.setValueAtTime(82 * texture, settleAt);
        settle.frequency.exponentialRampToValueAtTime(45, settleAt + .065);
        settleGain.gain.setValueAtTime(.001, settleAt);
        settleGain.gain.linearRampToValueAtTime(.025, settleAt + .008);
        settleGain.gain.exponentialRampToValueAtTime(.001, settleAt + .08);
        settle.connect(settleGain);
        settleGain.connect(ctx.destination);
        settle.start(settleAt);
        settle.stop(settleAt + .09);
      }
    } catch {
      // AudioContext policy fallback
    }
  }

  public playCardFlip(): void { this.playPaper('flip'); }
  public playCardSlide(): void { this.playPaper('slide'); }

  /**
   * Triumphant golden bank chime (coins/crystal chime)
   */
  public playBankChime(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6 arpeggio

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.05);

        gain.gain.setValueAtTime(0, now + idx * 0.05);
        gain.gain.linearRampToValueAtTime(0.22, now + idx * 0.05 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.45);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + idx * 0.05);
        osc.stop(now + idx * 0.05 + 0.5);
      });
    } catch {
      // Ignore
    }
  }

  /**
   * Dramatic buzzer for busts (descending dissonant buzz)
   */
  public playBustBuzzer(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      // Dissonant interval (minor second)
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';

      osc1.frequency.setValueAtTime(145, now);
      osc1.frequency.linearRampToValueAtTime(80, now + 0.4);

      osc2.frequency.setValueAtTime(155, now);
      osc2.frequency.linearRampToValueAtTime(85, now + 0.4);

      gain.gain.setValueAtTime(0.3, now);
      gain.gain.linearRampToValueAtTime(0.25, now + 0.2);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.5);
      osc2.stop(now + 0.5);
    } catch {
      // Ignore
    }
  }

  /**
   * Second chance shield activation chime (soothing harmonic save)
   */
  public playShieldSaved(): void {
    this.playPaper('discard');
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.25);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.35);
    } catch {
      // Ignore
    }
  }

  /**
   * Fanfare for Flip 7 Jackpot / Match Victory
   */
  public playFlip7Fanfare(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      // Brassy victory fanfare: G4 -> C5 -> E5 -> G5 -> C6 (high triumphant chord)
      const melody = [
        { f: 392.0, t: 0.0, d: 0.12 },
        { f: 523.25, t: 0.12, d: 0.12 },
        { f: 659.25, t: 0.24, d: 0.14 },
        { f: 783.99, t: 0.38, d: 0.22 },
        { f: 1046.5, t: 0.6, d: 0.65 },
      ];

      melody.forEach((note) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(note.f, now + note.t);

        gain.gain.setValueAtTime(0, now + note.t);
        gain.gain.linearRampToValueAtTime(0.25, now + note.t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + note.t + note.d);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + note.t);
        osc.stop(now + note.t + note.d + 0.05);
      });
    } catch {
      // Ignore
    }
  }

  /**
   * Freeze whoosh sound
   */
  public playFreezeEffect(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, now);
      osc.frequency.exponentialRampToValueAtTime(200, now + 0.3);

      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.35);
    } catch {
      // Ignore
    }
  }

  /**
   * Simple UI tactile click
   */
  public playClick(): void {
    if (this.isMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + .05);

      gain.gain.setValueAtTime(.001, now);
      gain.gain.linearRampToValueAtTime(.09, now + .004);
      gain.gain.exponentialRampToValueAtTime(.001, now + .055);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + .06);
    } catch {
      // Ignore
    }
  }
}

export const sounds = new SoundManager();
