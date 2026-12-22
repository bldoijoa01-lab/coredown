export type BgmMode = 'silent' | 'day' | 'night' | 'combat' | 'rocket';

/**
 * Lightweight Web Audio procedural synthesizer & dynamic BGM engine (zero external assets).
 * Lazily initializes AudioContext on first user gesture and safely ignores headless/blocked contexts.
 */
export class SoundFx {
  public masterVolume = 1;
  public effectVolume = 1;
  public ambientVolume = 1;
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private bgmGain: GainNode | null = null;
  private bgmStepTimer = 0;
  private bgmStepIndex = 0;
  private currentBgmMode: BgmMode = 'silent';

  public sfxEnabled = true;
  public bgmEnabled = true;

  public get enabled(): boolean {
    return this.sfxEnabled;
  }

  public set enabled(value: boolean) {
    this.sfxEnabled = value;
  }

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    if (typeof window === 'undefined') return;
    try {
      const AudioCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        this.ctx = new AudioCtor();
        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
        this.bgmGain.connect(this.ctx.destination);
      }
    } catch {
      this.ctx = null;
      this.bgmGain = null;
    }
  }

  private getNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (this.noiseBuffer) return this.noiseBuffer;
    try {
      const sampleRate = this.ctx.sampleRate || 44100;
      const length = Math.floor(sampleRate * 0.6);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
      return buffer;
    } catch {
      return null;
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    destination?: AudioNode,
  ): void {
    if (!this.ctx) return;
    if (!destination && (!this.sfxEnabled || this.masterVolume <= 0 || this.effectVolume <= 0)) return;
    try {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      const start = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freqStart), start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
      gain.gain.setValueAtTime(Math.max(0.0001, volume * (destination ? 1 : this.masterVolume * this.effectVolume)), start);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);
      osc.connect(gain);
      gain.connect(destination ?? this.ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.03);
    } catch {
      // Ignore audio failures gracefully.
    }
  }

  private noiseBurst(
    duration: number,
    filterFreq: number,
    volume: number,
    filterType: BiquadFilterType = 'bandpass',
    delay = 0,
  ): void {
    if (!this.sfxEnabled || !this.ctx || this.masterVolume <= 0 || this.effectVolume <= 0) return;
    const buffer = this.getNoiseBuffer();
    if (!buffer) return;
    try {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      const start = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(filterFreq, start);
      filter.Q.setValueAtTime(filterType === 'bandpass' ? 2.2 : 0.8, start);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(Math.max(0.0001, volume * this.masterVolume * this.effectVolume), start);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(start);
      src.stop(start + duration + 0.03);
    } catch {
      // Ignore audio failures gracefully.
    }
  }

  // ── Core & Combat SFX ──

  public playMelee(): void {
    this.tone(380, 120, 0.11, 'triangle', 0.08);
    this.noiseBurst(0.08, 1200, 0.035, 'highpass');
  }

  public playShot(isTurret: boolean): void {
    this.tone(isTurret ? 520 : 660, 140, 0.09, 'square', isTurret ? 0.04 : 0.06);
    this.noiseBurst(0.05, 1900, isTurret ? 0.025 : 0.04, 'bandpass');
  }

  public playExplosion(): void {
    this.tone(140, 32, 0.36, 'sawtooth', 0.15);
    this.noiseBurst(0.42, 420, 0.13, 'lowpass');
  }

  public playCorePulse(): void {
    this.tone(240, 620, 0.25, 'sine', 0.11);
  }

  public playEmergencyShield(): void {
    this.tone(140, 780, 0.45, 'sawtooth', 0.11);
    this.tone(280, 960, 0.42, 'triangle', 0.09, 0.05);
    this.noiseBurst(0.35, 900, 0.09, 'bandpass', 0.02);
  }

  public playCoreHit(shielded: boolean): void {
    if (shielded) {
      this.tone(540, 860, 0.12, 'sine', 0.07);
    } else {
      this.tone(180, 65, 0.22, 'sawtooth', 0.11);
      this.noiseBurst(0.14, 650, 0.06, 'lowpass');
    }
  }

  public playWarningSiren(): void {
    this.tone(440, 660, 0.28, 'sawtooth', 0.075);
    this.tone(660, 440, 0.28, 'sawtooth', 0.075, 0.32);
  }

  public playIntroBeat(beat: 'cruise' | 'alarm' | 'fall' | 'impact' | 'wake' | 'goal'): void {
    if (beat === 'cruise') {
      this.noiseBurst(2.6, 300, 0.05, 'lowpass');
    } else if (beat === 'alarm') {
      this.tone(440, 660, 0.28, 'sawtooth', 0.075);
      this.tone(660, 440, 0.28, 'sawtooth', 0.075, 0.4);
      this.tone(440, 660, 0.28, 'sawtooth', 0.075, 0.8);
    } else if (beat === 'fall') {
      this.tone(90, 400, 2.6, 'sawtooth', 0.07);
      this.noiseBurst(2.6, 900, 0.09, 'lowpass');
    } else if (beat === 'impact') {
      this.noiseBurst(0.5, 220, 0.25, 'lowpass');
      this.tone(120, 35, 0.6, 'square', 0.12);
    } else if (beat === 'wake') {
      this.noiseBurst(1.8, 1600, 0.035, 'highpass', 0.4);
    } else {
      this.tone(520, 780, 0.12, 'sine', 0.08);
      this.tone(780, 1040, 0.16, 'sine', 0.08, 0.14);
    }
  }

  public playHit(): void {
    this.tone(240, 95, 0.06, 'square', 0.045);
  }

  public playKill(): void {
    this.tone(360, 580, 0.08, 'triangle', 0.08);
    this.tone(580, 820, 0.11, 'sine', 0.07, 0.055);
  }

  public playRepair(): void {
    this.tone(480, 740, 0.09, 'triangle', 0.06);
  }

  public playRevive(): void {
    this.tone(392, 523, 0.12, 'sine', 0.09);
    this.tone(523, 784, 0.22, 'sine', 0.1, 0.11);
  }

  public playPing(): void {
    this.tone(880, 660, 0.14, 'sine', 0.07);
  }

  // ── Mining, Power & Escape Rocket SFX (Stage 6) ──

  public playMineHit(isWood: boolean): void {
    if (isWood) {
      this.tone(210, 120, 0.06, 'triangle', 0.05);
      this.noiseBurst(0.05, 780, 0.04, 'bandpass');
    } else {
      this.tone(520, 290, 0.05, 'square', 0.032);
      this.noiseBurst(0.04, 2400, 0.035, 'highpass');
    }
  }

  public playTileBreak(isWood: boolean): void {
    if (isWood) {
      this.tone(260, 90, 0.14, 'triangle', 0.07);
      this.noiseBurst(0.14, 620, 0.06, 'bandpass');
    } else {
      this.tone(410, 110, 0.12, 'sawtooth', 0.06);
      this.noiseBurst(0.16, 1500, 0.07, 'lowpass');
    }
  }

  public playPowerSpark(isFuse: boolean): void {
    if (isFuse) {
      this.tone(980, 180, 0.18, 'square', 0.08);
      this.noiseBurst(0.12, 3200, 0.07, 'highpass');
    } else {
      this.tone(720, 95, 0.24, 'sawtooth', 0.09);
      this.noiseBurst(0.22, 2600, 0.09, 'bandpass');
      this.noiseBurst(0.1, 3800, 0.06, 'highpass', 0.08);
    }
  }

  public playRocketStage(stage: number): void {
    const base = 260 + stage * 55;
    this.tone(base, base * 1.25, 0.14, 'triangle', 0.08);
    this.tone(base * 1.25, base * 1.5, 0.2, 'sine', 0.09, 0.12);
    this.noiseBurst(0.1, 1400, 0.04, 'bandpass');
  }

  public playRocketCountdown(sec: number): void {
    const urgent = sec <= 5;
    this.tone(urgent ? 880 : 620, urgent ? 940 : 600, urgent ? 0.14 : 0.09, urgent ? 'square' : 'triangle', urgent ? 0.085 : 0.06);
  }

  public playRocketLaunch(): void {
    this.tone(110, 48, 0.9, 'sawtooth', 0.14);
    this.noiseBurst(0.6, 520, 0.16, 'lowpass');
    this.noiseBurst(0.55, 860, 0.12, 'bandpass', 0.35);
    this.tone(220, 440, 0.65, 'triangle', 0.09, 0.2);
  }

  public playVictoryFanfare(): void {
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, n, idx === notes.length - 1 ? 0.55 : 0.18, 'triangle', 0.09, idx * 0.11);
    });
  }

  // ── Polish & Tactical Feedback SFX (v0.7 Polish) ──

  public playShotgun(): void {
    this.tone(170, 52, 0.16, 'sawtooth', 0.11);
    this.noiseBurst(0.14, 1100, 0.1, 'bandpass');
    this.noiseBurst(0.05, 2800, 0.05, 'highpass');
  }

  public playDash(): void {
    this.noiseBurst(0.14, 950, 0.055, 'bandpass');
    this.tone(260, 520, 0.1, 'sine', 0.035);
  }

  public playPlace(): void {
    this.tone(190, 105, 0.075, 'triangle', 0.065);
    this.noiseBurst(0.045, 720, 0.035, 'lowpass');
  }

  /** 함선이 접히는 철컥 소리. 마지막 단계에는 가동음이 붙는다. */
  public playShipTransform(stage: number): void {
    this.noiseBurst(0.14, 1800, 0.12, 'highpass');
    this.tone(160 + stage * 30, 60, 0.16, 'square', 0.11);
    this.tone(1200, 500, 0.05, 'square', 0.05, 0.1);
    if (stage >= 3) this.tone(220, 880, 0.7, 'triangle', 0.09, 0.2);
  }

  public playCraft(): void {
    this.tone(520, 740, 0.065, 'triangle', 0.055);
    this.tone(740, 980, 0.08, 'sine', 0.045, 0.04);
  }

  public playResearchUnlock(): void {
    this.tone(523.25, 523.25, 0.12, 'triangle', 0.07, 0);
    this.tone(659.25, 659.25, 0.14, 'triangle', 0.07, 0.09);
    this.tone(880, 880, 0.24, 'sine', 0.075, 0.18);
  }

  public playMinePlace(): void {
    this.tone(760, 920, 0.08, 'square', 0.045);
    this.tone(920, 1080, 0.07, 'sine', 0.04, 0.07);
  }

  // ── Procedural Dynamic BGM ──

  public updateBgm(dt: number, mode: BgmMode): void {
    if (!this.ctx || !this.bgmGain) return;
    const targetMode: BgmMode = this.bgmEnabled ? mode : 'silent';
    const targetGain =
      targetMode === 'silent'
        ? 0.0001
        : targetMode === 'rocket'
          ? 0.048
          : targetMode === 'combat'
            ? 0.042
            : targetMode === 'night'
              ? 0.032
              : 0.03;

    try {
      this.bgmGain.gain.setTargetAtTime(targetGain * this.masterVolume * this.ambientVolume, this.ctx.currentTime, 0.35);
    } catch {
      return;
    }

    if (targetMode !== this.currentBgmMode) {
      this.currentBgmMode = targetMode;
      this.bgmStepTimer = 0;
    }
    if (targetMode === 'silent' || this.ctx.state !== 'running') return;

    this.bgmStepTimer -= dt;
    if (this.bgmStepTimer > 0) return;

    const i = this.bgmStepIndex++;
    if (targetMode === 'day') {
      const melody = [261.63, 293.66, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66];
      const f = melody[i % melody.length];
      this.tone(f, f, 0.65, 'sine', 0.45, 0, this.bgmGain);
      if (i % 4 === 0) this.tone(f * 0.5, f * 0.5, 0.9, 'triangle', 0.3, 0, this.bgmGain);
      this.bgmStepTimer = 0.9;
    } else if (targetMode === 'night') {
      const bass = [130.81, 123.47, 110.0, 116.54];
      const top = [261.63, 311.13, 246.94, 220.0];
      const bf = bass[i % bass.length];
      this.tone(bf, bf * 0.99, 1.05, 'triangle', 0.42, 0, this.bgmGain);
      if (i % 2 === 1) {
        const tf = top[(i >> 1) % top.length];
        this.tone(tf, tf * 0.98, 0.7, 'sine', 0.28, 0, this.bgmGain);
      }
      this.bgmStepTimer = 1.2;
    } else if (targetMode === 'combat') {
      const riff = [110, 110, 130.81, 110, 146.83, 130.81, 110, 98];
      const f = riff[i % riff.length];
      this.tone(f, f * 0.98, 0.19, 'sawtooth', 0.42, 0, this.bgmGain);
      if (i % 4 === 0) this.tone(f * 2, f * 2, 0.12, 'square', 0.22, 0, this.bgmGain);
      this.bgmStepTimer = 0.24;
    } else if (targetMode === 'rocket') {
      const bass = [110, 110, 130.81, 146.83, 164.81, 146.83, 130.81, 123.47];
      const arp = [220, 261.63, 329.63, 440, 392, 329.63, 261.63, 246.94];
      const bf = bass[i % bass.length];
      const af = arp[i % arp.length];
      this.tone(bf, bf, 0.18, 'sawtooth', 0.36, 0, this.bgmGain);
      this.tone(af, af * 1.01, 0.15, 'triangle', 0.34, 0, this.bgmGain);
      this.bgmStepTimer = 0.2;
    }
  }
}
