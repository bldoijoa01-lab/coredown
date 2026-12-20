/**
 * Lightweight Web Audio synthesizer for Stage 2 combat & warning SFX (zero external assets).
 * Lazily initializes AudioContext on first user gesture and safely ignores headless/blocked contexts.
 */
export class SoundFx {
  private ctx: AudioContext | null = null;
  public enabled = true;

  public unlock(): void {
    if (!this.enabled || this.ctx) return;
    try {
      const AudioCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        this.ctx = new AudioCtor();
      }
    } catch {
      this.ctx = null;
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    if (!this.enabled || !this.ctx) return;
    try {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + duration);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore audio failures gracefully.
    }
  }

  public playMelee(): void {
    this.tone(380, 120, 0.11, 'triangle', 0.08);
  }

  public playShot(isTurret: boolean): void {
    this.tone(isTurret ? 520 : 660, 140, 0.09, 'square', isTurret ? 0.04 : 0.06);
  }

  public playExplosion(): void {
    this.tone(140, 32, 0.36, 'sawtooth', 0.16);
  }

  public playCorePulse(): void {
    this.tone(240, 620, 0.25, 'sine', 0.12);
  }

  public playWarningSiren(): void {
    this.tone(440, 660, 0.28, 'sawtooth', 0.08);
    setTimeout(() => this.tone(660, 440, 0.28, 'sawtooth', 0.08), 320);
  }

  public playHit(): void {
    this.tone(240, 95, 0.06, 'square', 0.045);
  }

  public playKill(): void {
    this.tone(360, 580, 0.08, 'triangle', 0.08);
    setTimeout(() => this.tone(580, 820, 0.11, 'sine', 0.07), 55);
  }

  public playRepair(): void {
    this.tone(480, 740, 0.09, 'triangle', 0.06);
  }

  public playRevive(): void {
    this.tone(392, 523, 0.12, 'sine', 0.09);
    setTimeout(() => this.tone(523, 784, 0.22, 'sine', 0.1), 110);
  }

  public playPing(): void {
    this.tone(880, 660, 0.14, 'sine', 0.07);
  }
}
