import { Ambience, type Surroundings } from './ambience';
import { createMixer, type Mixer } from './mixer';
import { MusicPlayer } from './music';
import type { Mood } from './songs';
import { CrashSounds } from './crashSounds';
import { syllable, vowelOf } from './voice';

export type BgmMode = 'silent' | Mood;

/** 효과음·음악·환경음을 코드로 합성한다(외부 파일 없음). 첫 입력 때 오디오를 연다. */
export class SoundFx {
  public masterVolume = 1;
  public effectVolume = 1;
  public ambientVolume = 1;
  public sfxEnabled = true;
  public bgmEnabled = true;
  private ctx: AudioContext | null = null;
  private mixer: Mixer | null = null;
  private music: MusicPlayer | null = null;
  private ambience: Ambience | null = null;
  private stepTimer = 0;
  private intro: GainNode | null = null;

  public get enabled(): boolean {
    return this.sfxEnabled;
  }

  public set enabled(value: boolean) {
    this.sfxEnabled = value;
  }

  public unlock(): void {
    if (this.ctx) {
      // iOS는 전화나 화면 잠금 뒤에 'interrupted' 상태가 된다.
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
      return;
    }
    if (typeof window === 'undefined') return;
    try {
      const AudioCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();
      this.mixer = createMixer(this.ctx);
      this.music = new MusicPlayer(this.mixer);
      this.ambience = new Ambience(this.mixer);
    } catch {
      this.ctx = null;
      this.mixer = null;
    }
  }

  /** 폰에서 다른 앱으로 넘어가 있는 동안 소리를 멈춘다. */
  public setBackground(hidden: boolean): void {
    if (this.ctx) void (hidden ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
  }

  /** `intensity`는 싸움이 얼마나 거센지(0~1)다. */
  public updateBgm(mode: BgmMode, around: Surroundings | null = null, intensity = 0.5): void {
    if (!this.ctx || !this.mixer || this.ctx.state !== 'running') return;
    const volume = this.masterVolume * this.ambientVolume * (this.bgmEnabled ? 1 : 0);
    const now = this.ctx.currentTime;
    this.mixer.music.gain.setTargetAtTime(volume, now, 0.2);
    this.mixer.ambient.gain.setTargetAtTime(volume, now, 0.2);
    this.music!.intensity = intensity;
    this.music!.play(mode === 'silent' || volume <= 0 ? null : mode);
    // 브라우저가 화면을 늦게 그려도 끊기지 않을 만큼 앞서 예약한다.
    this.music!.schedule(now + 0.4);
    this.ambience!.update(volume > 0 && mode !== 'silent' && mode !== 'title' ? around : null, now + 0.4);
  }

  /** 걷는 동안 발소리를 낸다. */
  public updateSteps(dt: number, walking: boolean): void {
    this.stepTimer = walking ? this.stepTimer - dt : 0.08;
    if (this.stepTimer > 0) return;
    this.stepTimer = 0.31;
    this.noiseBurst(0.07, 520 + Math.random() * 260, 0.035, 'lowpass');
  }

  private get effectLevel(): number {
    return this.sfxEnabled ? this.masterVolume * this.effectVolume : 0;
  }

  /** 짧은 시작 경사로 '딱' 소리를 없애고, 매번 음높이를 조금 달리한다. */
  private tone(freqStart: number, freqEnd: number, duration: number, type: OscillatorType, volume: number, delay = 0): void {
    if (!this.ctx || !this.mixer || this.effectLevel <= 0) return;
    try {
      const start = this.ctx.currentTime + delay;
      const vary = 0.96 + Math.random() * 0.08;
      const osc = this.ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freqStart * vary), start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd * vary), start + duration);
      const soften = this.ctx.createBiquadFilter();
      soften.type = 'lowpass';
      soften.frequency.value = type === 'sine' ? 8000 : 2200;
      osc.connect(soften);
      this.shape(soften, start, duration, volume * this.effectLevel);
      osc.start(start);
      osc.stop(start + duration + 0.05);
    } catch {
      // 소리 오류가 게임을 멈추지 않게 한다.
    }
  }

  private noiseBurst(duration: number, filterFreq: number, volume: number, filterType: BiquadFilterType = 'bandpass', delay = 0): void {
    if (!this.ctx || !this.mixer || this.effectLevel <= 0) return;
    try {
      const start = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.mixer.noise;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(filterFreq * (0.9 + Math.random() * 0.2), start);
      filter.Q.setValueAtTime(filterType === 'bandpass' ? 1.6 : 0.7, start);
      src.connect(filter);
      this.shape(filter, start, duration, volume * this.effectLevel);
      src.start(start, Math.random());
      src.stop(start + duration + 0.05);
    } catch {
      // 소리 오류가 게임을 멈추지 않게 한다.
    }
  }

  private shape(from: AudioNode, start: number, duration: number, peak: number): void {
    const gain = this.ctx!.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0002, start + duration);
    from.connect(gain);
    gain.connect(this.mixer!.sfx);
    const send = this.ctx!.createGain();
    send.gain.value = 0.18;
    gain.connect(send);
    send.connect(this.mixer!.reverb);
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
    if (!this.ctx || !this.mixer || this.effectLevel <= 0) return;
    if (beat === 'goal') {
      this.playRadio();
      return;
    }
    if (beat === 'wake') {
      this.noiseBurst(1.8, 1600, 0.035, 'highpass', 0.4);
      return;
    }
    if (!this.intro) {
      this.intro = this.ctx.createGain();
      this.intro.connect(this.mixer.sfx);
    }
    this.intro.gain.value = this.effectLevel;
    new CrashSounds(this.mixer, this.intro)[beat](this.ctx.currentTime + 0.02);
  }

  /** 컷신을 건너뛰면 남은 경보와 바람 소리를 바로 줄인다. */
  public stopIntro(): void {
    const bus = this.intro;
    if (!bus || !this.ctx) return;
    this.intro = null;
    bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    window.setTimeout(() => bus.disconnect(), 600);
  }

  /** 교신 글자가 찍힐 때마다 부른다. 띄어쓰기에서는 잠깐 쉰다. */
  public speak(char: string): void {
    const vowel = vowelOf(char);
    if (!vowel || !this.ctx || !this.mixer || this.effectLevel <= 0 || this.ctx.state !== 'running') return;
    syllable(this.mixer, this.mixer.sfx, this.ctx.currentTime + 0.01, vowel, 0.55 * this.effectLevel);
  }

  // ── Interface ──

  public playClick(): void {
    this.noiseBurst(0.025, 2800, 0.09, 'highpass');
    this.tone(720, 520, 0.08, 'triangle', 0.14);
    this.tone(1440, 1440, 0.05, 'sine', 0.05, 0.02);
  }

  /** 버튼 위에 마우스를 올렸을 때의 작은 틱. */
  public playHover(): void {
    this.tone(1760, 1760, 0.03, 'sine', 0.03);
  }

  public playPickup(): void {
    this.tone(620, 990, 0.07, 'sine', 0.06);
    this.tone(990, 1480, 0.06, 'sine', 0.035, 0.05);
  }

  public playContainer(open: boolean): void {
    this.noiseBurst(0.09, open ? 700 : 450, 0.07, 'bandpass');
    this.tone(open ? 210 : 320, open ? 340 : 170, 0.13, 'triangle', 0.07, 0.03);
  }

  public playHit(): void {
    this.tone(240, 95, 0.06, 'square', 0.045);
  }

  /** 센 타격과 앞판에 막힌 공격의 묵직한 소리. */
  public playThud(): void {
    this.tone(120, 45, 0.12, 'triangle', 0.1);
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

  /** 무전 수신: 지직 소리 뒤에 짧은 신호음 두 번. */
  /** 무전이 열리는 '치직' 소리와 호출음. */
  public playRadio(): void {
    this.noiseBurst(0.07, 1900, 0.09, 'bandpass');
    this.noiseBurst(0.16, 3400, 0.04, 'highpass', 0.05);
    this.tone(988, 988, 0.08, 'square', 0.035, 0.14);
    this.tone(1319, 1319, 0.11, 'square', 0.035, 0.23);
  }

  public playPing(): void {
    this.tone(880, 660, 0.14, 'sine', 0.07);
  }

  // ── Mining, Power & Escape Rocket SFX (Stage 6) ──

  /** progress(0~1)가 오를수록 높은 소리가 나서 곧 부서질 것을 알 수 있다. */
  public playMineHit(isWood: boolean, progress = 0): void {
    const pitch = 1 + progress * 0.6 + Math.random() * 0.06;
    if (isWood) {
      this.tone(230 * pitch, 110 * pitch, 0.08, 'triangle', 0.09);
      this.noiseBurst(0.06, 900 * pitch, 0.07, 'bandpass');
    } else {
      this.tone(150, 70, 0.08, 'sine', 0.11);
      this.tone(880 * pitch, 620 * pitch, 0.045, 'square', 0.035);
      this.noiseBurst(0.05, 2200 * pitch, 0.07, 'bandpass');
    }
  }

  public playTileBreak(isWood: boolean): void {
    this.tone(120, 45, 0.18, 'sine', 0.14);
    if (isWood) {
      this.tone(300, 80, 0.18, 'triangle', 0.09);
      this.noiseBurst(0.2, 700, 0.11, 'bandpass');
      this.noiseBurst(0.12, 1600, 0.05, 'bandpass', 0.07);
    } else {
      this.tone(430, 100, 0.14, 'sawtooth', 0.07);
      this.noiseBurst(0.22, 1300, 0.13, 'lowpass');
      this.noiseBurst(0.1, 3200, 0.05, 'highpass', 0.08);
    }
  }

  /** 반짝이는 바위가 터질 때의 짧은 상승음. */
  public playJackpot(): void {
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, f, 0.16, 'triangle', 0.09, i * 0.07));
  }

  /** 자원이 가방에 들어오는 '뽁'. 연달아 들어오면 음이 올라간다. */
  public playCollect(step: number): void {
    const base = 660 * Math.pow(2, Math.min(step, 10) / 12);
    this.tone(base, base * 1.5, 0.07, 'sine', 0.08);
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

  /** 제작소의 망치질. 팀원 것은 작게 들린다. */
  public playHammer(mine: boolean): void {
    const pitch = 0.94 + Math.random() * 0.12, loud = mine ? 1 : 0.45;
    this.tone(1250 * pitch, 900 * pitch, 0.07, 'triangle', 0.035 * loud);
    this.tone(190 * pitch, 95, 0.06, 'sine', 0.07 * loud);
    this.noiseBurst(0.035, 2600 * pitch, 0.04 * loud, 'bandpass');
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
}
