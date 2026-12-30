import { Ambience, type Surroundings } from './ambience';
import { NOISE_SECONDS, createMixer, type Mixer } from './mixer';
import { MusicPlayer } from './music';
import type { Mood } from './songs';
import { CrashSounds, TAPE_CUT, oldRadio } from './crashSounds';
import { syllable, vowelOf } from './voice';
import { Clips } from './clips';
import type { ClipName } from './clipScript';
import { CLIP, MIX } from './levels';
import { SoundGate, placeSound, type Spot } from './space';
import type { Footing, Material } from './material';
import type { TurretKind } from '../../core/simulation/build';

/** hush는 음악만 멎고 둘레의 소리는 남는다. 해가 기운 뒤 아침까지가 그렇다. */
export type BgmMode = 'silent' | 'hush' | Mood;

/** 잔향은 효과음의 증폭을 거치지 않으므로 여기서 맞춘다. */
const REVERB_TRIM = 2.2;

/** 음악은 코드로 합성하고, 효과음과 환경음은 녹음한 것(`clips.ts`)을 튼다. 녹음이 없으면 코드로 만든 소리가 대신한다. 첫 입력 때 오디오를 연다. */
export class SoundFx {
  public masterVolume = 1;
  public effectVolume = 1;
  public ambientVolume = 1;
  /** 누가 말하는 동안 음악과 환경음을 줄이는 정도(1이면 그대로). */
  public duck = 1;
  public sfxEnabled = true;
  public bgmEnabled = true;
  private ctx: AudioContext | null = null;
  private mixer: Mixer | null = null;
  private music: MusicPlayer | null = null;
  private ambience: Ambience | null = null;
  private clips: Clips | null = null;
  private stepTimer = 0;
  private leftFoot = false;
  private heartTimer = 0;
  /** 듣는 사람의 자리. 이 자리에서 소리의 크기와 방향을 정한다. */
  private ear: Spot | null = null;
  private readonly gate = new SoundGate();
  /** 지금 만드는 소리가 나갈 곳과 울림, 음높이의 흔들림. `sound` 안에서만 바뀐다. */
  private out: AudioNode | null = null;
  private wet = 0.16;
  private vary = 1;
  private intro: GainNode | null = null;

  /** 목소리도 같은 소리 장치로 낸다. 소리를 켜기 전에는 null이다. */
  public get audio(): AudioContext | null { return this.ctx; }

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
      this.clips = new Clips(this.ctx);
      void this.clips.warm();
      this.ambience = new Ambience(this.mixer, this.clips);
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
    const volume = this.masterVolume * this.ambientVolume * this.duck * (this.bgmEnabled ? 1 : 0);
    const now = this.ctx.currentTime;
    this.mixer.music.gain.setTargetAtTime(volume, now, 0.2);
    this.mixer.ambient.gain.setTargetAtTime(volume, now, 0.2);
    this.music!.intensity = intensity;
    this.music!.play(mode === 'silent' || mode === 'hush' || volume <= 0 ? null : mode);
    // 브라우저가 화면을 늦게 그려도 끊기지 않을 만큼 앞서 예약한다.
    this.music!.schedule(now + 0.4);
    this.ambience!.update(volume > 0 && mode !== 'silent' && mode !== 'title' ? around : null, now + 0.4);
  }

  /** 듣는 사람의 자리와 몸 상태. 게임 밖에서는 null. */
  public updateListener(ear: Spot | null, dt = 0, health = 1, alive = true): void {
    this.ear = ear;
    this.mixer?.muffle(!!ear && !alive);
    this.heartTimer = ear && alive && health < 0.3 ? this.heartTimer - dt : 0.4;
    if (this.heartTimer > 0) return;
    // 위험할수록 빨리 뛴다.
    this.heartTimer = 0.62 + health * 1.4;
    this.sound('heart', null, 0, () => {
      this.tone(68, 40, 0.16, 'sine', 0.13);
      this.tone(60, 36, 0.18, 'sine', 0.09, 0.17);
    });
  }

  /** 걷는 동안 발소리를 낸다. 밟는 땅마다 다르다. */
  public updateSteps(dt: number, walking: boolean, footing: Footing = 'grass'): void {
    this.stepTimer = walking ? this.stepTimer - dt : 0.08;
    if (this.stepTimer > 0) return;
    this.stepTimer = 0.31;
    this.leftFoot = !this.leftFoot;
    const foot = this.leftFoot ? 1 : 0.9, soft = 0.8 + Math.random() * 0.35;
    this.sound('step', null, 0, () => {
      if (this.clip(`step-${footing}`, soft, this.leftFoot ? 1.03 : 0.96)) return;
      if (footing === 'water') {
        this.noiseBurst(0.13, 700 * foot, 0.009 * soft, 'bandpass', 0, 1500);
        this.tone(420 * foot, 780, 0.07, 'sine', 0.002 * soft, 0.03);
      } else if (footing === 'stone') {
        this.noiseBurst(0.035, 1900 * foot, 0.015 * soft, 'bandpass');
        this.tone(150 * foot, 90, 0.05, 'sine', 0.007 * soft);
      } else if (footing === 'dirt') {
        this.noiseBurst(0.07, 520 * foot, 0.036 * soft, 'lowpass');
        this.noiseBurst(0.05, 1500, 0.006 * soft, 'bandpass', 0.02);
      } else {
        this.noiseBurst(0.07, 430 * foot, 0.024 * soft, 'lowpass');
        this.noiseBurst(0.09, 3000 * foot, 0.007 * soft, 'bandpass', 0.01);
      }
    });
  }

  private get effectLevel(): number {
    return this.sfxEnabled ? this.masterVolume * this.effectVolume : 0;
  }

  /**
   * 소리 하나를 만든다. `at`이 있으면 듣는 자리에서의 방향과 거리대로 들리고,
   * `gap`초 안에 되풀이된 같은 소리는 버린다. `make` 안의 음들은 음높이가 함께 흔들린다.
   */
  private sound(key: keyof typeof MIX, at: Spot | null, gap: number, make: () => void, steady = false): void {
    const { ctx, mixer } = this;
    if (!ctx || !mixer || this.effectLevel <= 0) return;
    const placed = at && this.ear ? placeSound(this.ear, at) : null;
    if (at && this.ear && !placed) return;
    // 먼 소리가 가까운 소리의 차례를 빼앗지 않게 따로 센다.
    const crowd = this.gate.pass(placed && placed.level < 0.4 ? `${key}~` : key, ctx.currentTime, gap);
    if (!crowd) return;
    try {
      const gain = ctx.createGain();
      gain.gain.value = MIX[key] * crowd * (placed?.level ?? 1);
      this.out = gain;
      if (placed && (placed.level < 0.99 || Math.abs(placed.pan) > 0.05)) {
        const air = ctx.createBiquadFilter();
        air.type = 'lowpass';
        air.Q.value = 0.4;
        air.frequency.value = placed.cutoff;
        const place = ctx.createStereoPanner();
        place.pan.value = placed.pan;
        gain.connect(air);
        air.connect(place);
        place.connect(mixer.sfx);
      } else gain.connect(mixer.sfx);
      const send = ctx.createGain();
      send.gain.value = (placed?.wet ?? this.wet) * REVERB_TRIM;
      gain.connect(send);
      send.connect(mixer.reverb);
      this.vary = steady ? 1 : 0.95 + Math.random() * 0.1;
      make();
    } catch {
      // 소리 오류가 게임을 멈추지 않게 한다.
    } finally {
      this.out = null;
      this.vary = 1;
    }
  }

  /** 녹음한 소리를 튼다. 아직 없으면 false이고, 부른 쪽이 코드로 만든 소리를 낸다. `sound` 안에서만 부른다. */
  private clip(name: ClipName, level = 1, rate = 1, delay = 0): boolean {
    const buffer = this.clips?.pick(name);
    return !!buffer && this.playBuffer(buffer, this.out!, CLIP[name] * level * this.effectLevel, rate * this.vary, delay);
  }

  private playBuffer(buffer: AudioBuffer, out: AudioNode, level: number, rate = 1, delay = 0): true {
    const ctx = this.ctx!, source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = level;
    source.connect(gain).connect(out);
    source.start(ctx.currentTime + delay);
    return true;
  }

  /** 짧은 시작 경사로 '딱' 소리를 없앤다. `attack`을 늘리면 서서히 커진다. */
  private tone(from: number, to: number, duration: number, type: OscillatorType, volume: number, delay = 0, attack = 0.005): void {
    const ctx = this.ctx!, start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, from * this.vary), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to * this.vary), start + duration);
    const soften = ctx.createBiquadFilter();
    soften.type = 'lowpass';
    soften.frequency.value = type === 'sine' ? 9000 : 2200;
    osc.connect(soften);
    this.shape(soften, start, duration, volume, attack);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  /** 음정이 정확한 가락의 한 음. 배음을 얹어 종처럼 맑게 사라진다. */
  private note(frequency: number, duration: number, volume: number, delay = 0): void {
    this.tone(frequency, frequency, duration, 'triangle', volume, delay);
    this.tone(frequency * 2, frequency * 2, duration * 0.6, 'sine', volume * 0.3, delay);
    this.tone(frequency * 3, frequency * 3, duration * 0.3, 'sine', volume * 0.12, delay);
  }

  /** 쇠나 유리가 울리는 소리. 배음이 서로 어긋난다. */
  private ring(frequency: number, duration: number, volume: number, delay = 0): void {
    for (const [ratio, level] of [[1, 1], [2.76, 0.55], [5.4, 0.28]] as const) {
      this.tone(frequency * ratio, frequency * ratio * 0.995, duration / ratio ** 0.45, 'sine', volume * level, delay, 0.002);
    }
  }

  /** `to`를 주면 소리의 결이 그 높이로 옮겨 간다. */
  private noiseBurst(duration: number, filterFreq: number, volume: number, filterType: BiquadFilterType = 'bandpass', delay = 0, to = filterFreq, attack = 0.004): void {
    const ctx = this.ctx!, start = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.mixer!.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq * this.vary, start);
    if (to !== filterFreq) filter.frequency.exponentialRampToValueAtTime(to * this.vary, start + duration);
    filter.Q.setValueAtTime(filterType === 'bandpass' ? 1.2 : 0.7, start);
    src.connect(filter);
    this.shape(filter, start, duration, volume, attack);
    src.start(start, Math.random() * (NOISE_SECONDS - 1));
    src.stop(start + duration + 0.05);
  }

  private shape(from: AudioNode, start: number, duration: number, peak: number, attack: number): void {
    const gain = this.ctx!.createGain();
    const top = Math.max(0.0002, peak * this.effectLevel);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(top, start + Math.min(attack, duration * 0.8));
    // 끝을 -40dB로 잡아야 짧은 소리도 몸통이 남는다. 마지막은 살짝 닫아 '딱' 소리를 막는다.
    gain.gain.exponentialRampToValueAtTime(top * 0.01, start + duration);
    gain.gain.linearRampToValueAtTime(0, start + duration + 0.02);
    from.connect(gain);
    gain.connect(this.out!);
  }

  // ── 전투 ──

  public playMelee(heavy = false, at: Spot | null = null): void {
    this.sound('melee', at, 0.04, () => {
      if (this.clip(heavy ? 'swing-heavy' : 'swing')) return;
      // 바람을 가르는 소리. 크게 휘두르면 낮고 길다.
      this.noiseBurst(heavy ? 0.19 : 0.12, heavy ? 500 : 900, 0.1, 'bandpass', 0, heavy ? 1900 : 3200, heavy ? 0.07 : 0.035);
      this.tone(heavy ? 210 : 320, heavy ? 90 : 150, 0.09, 'triangle', 0.035);
    });
  }

  /** 활시위가 튕기고 화살이 바람을 가른다. */
  public playBow(at: Spot | null = null): void {
    this.sound('bow', at, 0.04, () => {
      if (this.clip('bow')) return;
      this.tone(300, 135, 0.13, 'triangle', 0.1);
      this.tone(610, 420, 0.06, 'sine', 0.03);
      this.noiseBurst(0.17, 2600, 0.06, 'bandpass', 0.02, 1100, 0.03);
    });
  }

  /** 포탑마다 다른 소리. 눈을 떼고 있어도 무엇이 쏘는지 안다. */
  public playTurret(kind: 'arrow' | TurretKind, at: Spot | null = null): void {
    this.sound(`turret-${kind}`, at, kind === 'laser' || kind === 'flame' ? 0.09 : 0.045, () => {
      if (kind !== 'laser' && kind !== 'frost' && this.clip(`turret-${kind}`)) return;
      switch (kind) {
        case 'arrow':
          this.tone(330, 140, 0.09, 'triangle', 0.09);
          this.noiseBurst(0.08, 2200, 0.045, 'bandpass', 0.01, 900);
          break;
        case 'cannon':
          this.tone(130, 38, 0.24, 'sine', 0.2);
          this.noiseBurst(0.18, 1100, 0.13, 'lowpass', 0, 240);
          break;
        case 'mortar':
          this.tone(190, 60, 0.16, 'sine', 0.17);
          this.noiseBurst(0.12, 480, 0.09, 'bandpass');
          this.tone(900, 420, 0.5, 'sine', 0.012, 0.1, 0.2);
          break;
        case 'sniper':
          this.noiseBurst(0.05, 3000, 0.13, 'highpass');
          this.noiseBurst(0.32, 1900, 0.08, 'bandpass', 0.01, 350);
          this.tone(260, 48, 0.14, 'square', 0.09);
          break;
        case 'frost':
          this.noiseBurst(0.16, 5200, 0.045, 'bandpass', 0, 2600);
          this.ring(1480, 0.18, 0.018);
          break;
        case 'flame':
          this.noiseBurst(0.26, 420, 0.1, 'bandpass', 0, 980, 0.07);
          break;
        case 'steam':
          this.noiseBurst(0.34, 2600, 0.09, 'bandpass', 0, 900, 0.03);
          this.tone(120, 60, 0.12, 'sine', 0.05);
          break;
        case 'laser':
          this.tone(940, 760, 0.12, 'sawtooth', 0.035, 0, 0.02);
          this.tone(1880, 1500, 0.1, 'sine', 0.012, 0, 0.02);
          break;
      }
    });
  }

  /** `size`는 터진 반지름(타일). 클수록 낮고 오래 울린다. */
  public playExplosion(size = 2, at: Spot | null = null): void {
    const big = Math.max(0.45, Math.min(1.5, size / 2));
    this.sound('explosion', at, 0.06, () => {
      if (!at || !this.ear || Math.hypot(at.x - this.ear.x, at.y - this.ear.y) < 12) this.mixer!.duck(0.55, 0.12 + big * 0.12);
      if (this.clip('explosion', big, 1 / big ** 0.4)) { this.tone(110 / big ** 0.4, 28, 0.3 + big * 0.2, 'sine', 0.14 * big); return; }
      this.noiseBurst(0.05, 2400, 0.13 * big, 'highpass');
      this.noiseBurst(0.38 + big * 0.35, 2200, 0.26 * big, 'lowpass', 0, 110);
      this.tone(150 / big ** 0.4, 28, 0.32 + big * 0.2, 'sine', 0.3 * big);
      // 흩어져 떨어지는 부스러기.
      for (let i = 0; i < 5; i++) this.noiseBurst(0.04, 1000 + Math.random() * 1800, 0.022, 'bandpass', 0.18 + Math.random() * 0.4);
    });
  }

  public playHit(at: Spot | null = null): void {
    this.sound('hit', at, 0.035, () => {
      if (this.clip('hit')) return;
      this.noiseBurst(0.055, 900, 0.1, 'bandpass', 0, 380);
      this.tone(210, 85, 0.06, 'triangle', 0.08);
    });
  }

  /** 센 타격의 묵직한 소리. */
  public playThud(at: Spot | null = null): void {
    this.sound('thud', at, 0.05, () => {
      if (this.clip('thud')) return;
      this.tone(125, 40, 0.16, 'sine', 0.19);
      this.noiseBurst(0.07, 420, 0.1, 'lowpass');
    });
  }

  /** 중장갑의 앞판에 튕기는 소리. 뒤를 노리라는 신호다. */
  public playClang(at: Spot | null = null): void {
    this.sound('clang', at, 0.05, () => {
      if (this.clip('clang')) return;
      this.ring(520, 0.3, 0.06);
      this.noiseBurst(0.03, 3600, 0.05, 'highpass');
    });
  }

  public playKill(at: Spot | null = null): void {
    this.sound('kill', at, 0.05, () => {
      // 털썩 쓰러지며 앓는 소리가 빠진다.
      if (this.clip('kill', 0.9, 0.72)) { this.clip('growl', 0.45, 0.5, 0.05); return; }
      this.noiseBurst(0.09, 1500, 0.1, 'bandpass', 0, 500);
      this.noiseBurst(0.2, 700, 0.08, 'lowpass', 0.03, 180);
      this.tone(230, 62, 0.22, 'sawtooth', 0.07, 0.01);
      this.tone(784, 1047, 0.07, 'sine', 0.018, 0.04);
    });
  }

  /** 내가 다쳤을 때. */
  public playHurt(damage = 10): void {
    const hard = Math.max(0.6, Math.min(1.3, 0.5 + damage / 30));
    this.sound('hurt', null, 0.12, () => {
      this.mixer!.duck(0.6, 0.12);
      if (this.clip('hurt', hard, 1.1 - hard * 0.1)) return;
      this.tone(170, 58, 0.17, 'triangle', 0.2 * hard);
      this.noiseBurst(0.09, 700, 0.13 * hard, 'lowpass');
      this.tone(330, 210, 0.13, 'sawtooth', 0.035 * hard, 0.01);
    });
  }

  /** 쓰러지는 순간. 이어서 음악이 먹먹해진다. */
  public playDowned(): void {
    this.sound('downed', null, 1, () => {
      this.tone(220, 41, 1.3, 'triangle', 0.2);
      this.tone(233, 43, 1.3, 'triangle', 0.1);
      this.noiseBurst(0.3, 320, 0.15, 'lowpass');
    });
  }

  public playDash(): void {
    this.sound('dash', null, 0.1, () => {
      if (this.clip('dash')) return;
      this.noiseBurst(0.2, 500, 0.09, 'bandpass', 0, 2100, 0.06);
      this.noiseBurst(0.06, 380, 0.06, 'lowpass', 0.17);
    });
  }

  // ── 코어와 알림 ──

  public playCorePulse(at: Spot | null = null): void {
    this.sound('pulse', at, 0.1, () => {
      this.tone(147, 294, 0.4, 'sine', 0.12, 0, 0.06);
      this.tone(440, 880, 0.3, 'sine', 0.03, 0.04, 0.05);
    }, true);
  }

  public playEmergencyShield(at: Spot | null = null): void {
    this.sound('shield', at, 0.2, () => {
      this.tone(110, 440, 0.5, 'sawtooth', 0.09, 0, 0.1);
      this.tone(220, 880, 0.5, 'triangle', 0.08, 0.04, 0.1);
      this.noiseBurst(0.6, 600, 0.06, 'bandpass', 0, 4200, 0.3);
      this.ring(880, 0.7, 0.03, 0.42);
    }, true);
  }

  /** 코어가 맞는 것은 어디에 있든 알아야 하므로 방향 없이 들린다. */
  public playCoreHit(shielded: boolean): void {
    this.sound('core', null, 0.12, () => {
      if (shielded) {
        this.ring(660, 0.28, 0.035);
        this.tone(540, 860, 0.12, 'sine', 0.04);
      } else {
        this.tone(150, 44, 0.3, 'triangle', 0.17);
        this.ring(196, 0.45, 0.05);
        this.noiseBurst(0.16, 650, 0.09, 'lowpass');
      }
    });
  }

  /** 습격을 알리는 뿔나팔. 반음 처지는 두 음이 골짜기에 울린다. */
  public playWarningSiren(): void {
    this.wet = 0.6;
    this.sound('siren', null, 1, () => {
      this.mixer!.duck(0.45, 2.2);
      if (this.clip('siren')) return;
      for (const [frequency, delay, length] of [[146.8, 0, 0.75], [138.6, 0.7, 1.25]] as const) for (const [ratio, level] of [[1, 1], [1.006, 0.8], [1.5, 0.45], [2, 0.35]] as const) {
        this.tone(frequency * ratio * 0.97, frequency * ratio, length, 'sawtooth', 0.1 * level, delay, 0.11);
      }
    }, true);
    this.wet = 0.16;
  }

  /** 보스가 나타날 때의 포효. */
  public playRoar(): void {
    this.wet = 0.5;
    this.sound('roar', null, 1, () => {
      this.mixer!.duck(0.3, 2.4);
      if (this.clip('roar')) return;
      for (const [ratio, level] of [[1, 1], [1.03, 0.8], [1.48, 0.5], [2.09, 0.3]] as const) this.tone(118 * ratio, 38 * ratio, 1.7, 'sawtooth', 0.15 * level, 0, 0.16);
      this.noiseBurst(1.5, 900, 0.14, 'bandpass', 0, 190, 0.2);
      this.tone(70, 26, 1.9, 'sine', 0.24, 0.05, 0.1);
    });
    this.wet = 0.16;
  }

  /** 어둠 속에서 부르고 답하는 목 긁는 소리. 끝이 말려 올라간다. */
  public playCall(at: Spot | null = null): void {
    this.sound('call', at, 0.4, () => {
      if (this.clip('call')) return;
      for (const [ratio, level] of [[1, 1], [1.035, 0.7], [1.52, 0.35]] as const) { this.tone(96 * ratio, 150 * ratio, 0.5, 'sawtooth', 0.05 * level, 0, 0.14); this.tone(150 * ratio, 330 * ratio, 0.32, 'sawtooth', 0.045 * level, 0.42, 0.05); }
      for (let i = 0; i < 6; i++) this.noiseBurst(0.03, 1100 + i * 90, 0.05, 'bandpass', 0.06 + i * 0.075);
      this.noiseBurst(0.35, 1500, 0.03, 'bandpass', 0.42, 2600, 0.08);
    });
  }

  /** 곁에 온 놈의 목소리. 좀비는 낮게 앓고, 짐승은 으르렁대고, 좀비 새는 쉭쉭거린다. */
  public playSnarl(voice: 'zombie' | 'beast' | 'bird', at: Spot | null = null): void {
    this.sound('snarl', at, 0.5, () => { this.clip(voice === 'bird' ? 'snarl' : 'growl', 1, voice === 'zombie' ? 0.54 + Math.random() * 0.16 : 1); });
  }

  /** 곁의 풀숲이 바스락 갈라진다. */
  public playRustle(at: Spot | null = null): void {
    this.sound('rustle', at, 0.3, () => { if (this.clip('rustle')) return; for (let i = 0; i < 4; i++) this.noiseBurst(0.09 + Math.random() * 0.08, 2300 + Math.random() * 1800, 0.06, 'bandpass', i * 0.1 + Math.random() * 0.05, 3400, 0.02); });
  }

  /** 구조선의 소리: 칸 문, 차 마시기, 휘청하는 선체, 짐 뒤지기. */
  public playCabin(kind: 'door' | 'shut' | 'sip' | 'groan' | 'rummage'): void {
    this.sound('cabin', null, 0.12, () => {
      if (this.clip(kind === 'shut' ? 'door' : kind, 1, kind === 'shut' ? 0.86 : 1)) return;
      if (kind === 'door' || kind === 'shut') { const up = kind === 'door'; this.noiseBurst(0.28, up ? 900 : 2600, 0.05, 'bandpass', 0, up ? 3000 : 800, 0.03); this.tone(up ? 180 : 120, up ? 120 : 70, 0.09, 'triangle', 0.06, 0.24); }
      else if (kind === 'sip') { this.noiseBurst(0.3, 2200, 0.03, 'bandpass', 0, 3600, 0.08); this.tone(420, 260, 0.1, 'sine', 0.05, 0.36); }
      else if (kind === 'groan') { this.tone(74, 52, 0.9, 'sawtooth', 0.05, 0, 0.12); this.tone(111, 70, 0.7, 'triangle', 0.06, 0.1, 0.1); this.noiseBurst(0.5, 300, 0.07, 'lowpass', 0.05, 160, 0.06); }
      else for (let i = 0; i < 3; i++) this.noiseBurst(0.1, 900 + i * 500, 0.05, 'bandpass', i * 0.13, 1500, 0.02);
    });
  }

  /** 숨죽일 때 귀에 들리는 내 심장. */
  public playHeart(): void {
    this.sound('heart', null, 0.2, () => { this.tone(66, 38, 0.17, 'sine', 0.15); this.tone(58, 35, 0.2, 'sine', 0.1, 0.2); });
  }

  /** 정적을 깨고 달려드는 외마디. */
  public playCharge(at: Spot | null = null): void {
    this.wet = 0.4;
    this.sound('charge', at, 1, () => {
      this.mixer!.duck(0.4, 0.8);
      if (this.clip('charge')) return;
      for (const [ratio, level] of [[1, 1], [1.04, 0.8], [1.5, 0.45], [2.12, 0.3]] as const) this.tone(420 * ratio, 130 * ratio, 0.75, 'sawtooth', 0.09 * level, 0, 0.03);
      this.noiseBurst(0.6, 2400, 0.12, 'bandpass', 0, 700, 0.02);
      this.tone(84, 30, 0.7, 'sine', 0.22);
    });
    this.wet = 0.16;
  }

  /** 해가 지면 낮은 두 음이 가라앉고, 해가 뜨면 밝은 음이 차례로 열린다. 낮 음악의 라장조에 맞춘다. */
  public playNightfall(): void {
    this.wet = 0.7;
    this.sound('sky', null, 1, () => {
      this.note(220, 1.5, 0.05);
      this.note(174.6, 1.8, 0.05, 0.45);
      this.note(146.8, 2.6, 0.06, 0.95);
      this.tone(73.4, 72, 3, 'sine', 0.13, 0.2, 0.9);
    }, true);
    this.wet = 0.16;
  }

  public playDaybreak(): void {
    this.wet = 0.7;
    this.sound('dawn', null, 1, () => {
      [293.7, 370, 440, 587.3, 740].forEach((f, i) => this.note(f, 1.5 + i * 0.15, 0.045, i * 0.19));
    }, true);
    this.wet = 0.16;
  }

  public playIntroBeat(beat: 'cruise' | 'alarm' | 'fall' | 'launch' | 'tape' | 'break' | 'impact' | 'daze' | 'rise' | 'wake' | 'goal'): void {
    if (!this.ctx || !this.mixer || this.effectLevel <= 0) return;
    if (beat === 'goal') {
      this.playRadio();
      return;
    }
    if (beat === 'wake') {
      this.sound('wake', null, 0, () => this.noiseBurst(1.8, 1600, 0.012, 'highpass', 0.4));
      return;
    }
    if (!this.intro) {
      this.intro = this.ctx.createGain();
      this.intro.connect(this.mixer.story);
    }
    this.intro.gain.value = this.effectLevel;
    const bus = beat === 'tape' ? oldRadio(this.ctx, this.intro, this.ctx.currentTime + 0.02 + TAPE_CUT) : this.intro;
    new CrashSounds(this.mixer, bus, (name, level = 1, delay = 0) => {
      const buffer = this.clips?.pick(name);
      return !!buffer && this.playBuffer(buffer, bus, CLIP[name] * level, 1, delay);
    })[beat](this.ctx.currentTime + 0.02);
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
    syllable(this.mixer, this.mixer.story, this.ctx.currentTime + 0.01, vowel, 0.55 * this.effectLevel);
  }

  // ── 화면과 물건 ──

  public playClick(): void {
    this.sound('click', null, 0.03, () => {
      this.noiseBurst(0.018, 2800, 0.03, 'highpass');
      this.tone(620, 470, 0.05, 'triangle', 0.05);
    });
  }

  /** 버튼 위에 마우스를 올렸을 때의 작은 틱. */
  public playHover(): void {
    this.sound('hover', null, 0.04, () => this.tone(1500, 1500, 0.022, 'sine', 0.009));
  }

  public playPickup(): void {
    this.sound('pickup', null, 0.06, () => {
      this.tone(520, 830, 0.06, 'sine', 0.05);
      this.tone(830, 1240, 0.06, 'sine', 0.03, 0.045);
    });
  }

  /** 뚜껑이 삐걱 열리고, 닫힐 때는 툭 떨어진다. */
  public playContainer(open: boolean): void {
    this.sound('container', null, 0, () => {
      if (this.clip(open ? 'open' : 'shut')) return;
      if (open) {
        this.noiseBurst(0.05, 1300, 0.05, 'bandpass');
        this.tone(170, 290, 0.17, 'sawtooth', 0.026, 0.03, 0.05);
        this.noiseBurst(0.12, 520, 0.05, 'bandpass', 0.07);
      } else {
        this.tone(150, 72, 0.1, 'triangle', 0.1);
        this.noiseBurst(0.07, 480, 0.08, 'lowpass');
        this.noiseBurst(0.025, 2100, 0.03, 'bandpass', 0.06);
      }
    });
  }

  /** 망치질 두 번. */
  public playRepair(at: Spot | null = null): void {
    this.sound('repair', at, 0.12, () => {
      if (this.clip('hammer', 1, 1.18)) return;
      for (const delay of [0, 0.11]) {
        this.ring(delay ? 940 : 830, 0.1, 0.03, delay);
        this.noiseBurst(0.03, 1500, 0.05, 'bandpass', delay);
      }
    });
  }

  public playRevive(at: Spot | null = null): void {
    this.sound('revive', at, 0.1, () => [293.7, 440, 587.3, 880].forEach((f, i) => this.note(f, 0.4 + i * 0.08, 0.06, i * 0.09)), true);
  }

  /** 교신이 끊긴다: 잡음이 확 일었다가 사그라들고, 빈 주파수의 낮은 울림만 남는다. */
  public playRadioLost(): void {
    this.sound('radio-lost', null, 1, () => {
      this.noiseBurst(0.5, 2100, 0.075, 'bandpass');
      for (const [at, long] of [[0.55, 0.12], [0.78, 0.3], [1.3, 0.08], [1.5, 0.9]] as const) this.noiseBurst(long, 3000, 0.035, 'highpass', at);
      this.noiseBurst(2.4, 1500, 0.02, 'bandpass', 1.6);
      this.tone(410, 96, 1.1, 'sine', 0.04, 0.1);
      this.tone(62, 60, 3, 'sine', 0.09, 0.9, 0.5);
    }, true);
  }

  /** 무전이 열리는 '치직' 소리와 호출음. */
  public playRadio(): void {
    this.sound('radio', null, 0.1, () => {
      this.noiseBurst(0.07, 1900, 0.05, 'bandpass');
      this.noiseBurst(0.16, 3400, 0.014, 'highpass', 0.05);
      this.tone(988, 988, 0.08, 'square', 0.018, 0.14);
      this.tone(1319, 1319, 0.11, 'square', 0.018, 0.23);
    }, true);
  }

  /** 핑은 가리킨 쪽에서 들린다. 도와달라는 핑은 급하게 두 번 울린다. */
  public playPing(help = false, at: Spot | null = null): void {
    // 멀어도 들려야 하므로 방향만 남기고 가까이 끌어온다.
    const { ear } = this;
    const near = at && ear ? { x: ear.x + Math.max(-9, Math.min(9, at.x - ear.x)), y: ear.y } : null;
    this.sound('ping', near, 0.08, () => {
      if (help) for (const delay of [0, 0.2]) { this.note(880, 0.13, 0.06, delay); this.note(1174.7, 0.16, 0.06, delay + 0.08); }
      else { this.note(880, 0.22, 0.05); this.note(1318.5, 0.3, 0.035, 0.07); }
    }, true);
  }

  // ── 채굴과 짓기 ──

  /** progress(0~1)가 오를수록 높은 소리가 나서 곧 부서질 것을 알 수 있다. */
  public playMineHit(material: Material, progress = 0, at: Spot | null = null): void {
    const pitch = 1 + progress * 0.5;
    this.sound(`mine-${material}`, at, 0.04, () => {
      if (this.clip(`mine-${material}`, 1, 0.94 + progress * 0.22)) return;
      switch (material) {
        case 'wood':
          this.tone(210 * pitch, 105 * pitch, 0.09, 'triangle', 0.12);
          this.noiseBurst(0.05, 1000 * pitch, 0.1, 'bandpass');
          break;
        case 'leaf':
          this.noiseBurst(0.11, 2600 * pitch, 0.055, 'bandpass', 0, 4200);
          this.noiseBurst(0.05, 700, 0.03, 'lowpass');
          break;
        case 'stone':
          this.tone(150 * pitch, 66, 0.08, 'sine', 0.13);
          this.noiseBurst(0.05, 2000 * pitch, 0.1, 'bandpass');
          this.noiseBurst(0.09, 900, 0.03, 'bandpass', 0.04);
          break;
        case 'ore':
          this.ring(700 * pitch, 0.16, 0.04);
          this.tone(150, 66, 0.07, 'sine', 0.1);
          this.noiseBurst(0.04, 2600 * pitch, 0.08, 'bandpass');
          break;
        case 'glass':
          this.ring(1175 * pitch, 0.32, 0.035);
          this.noiseBurst(0.035, 4200, 0.05, 'highpass');
          this.tone(170, 80, 0.06, 'sine', 0.07);
          break;
        case 'metal':
          this.ring(310 * pitch, 0.24, 0.05);
          this.noiseBurst(0.05, 1300, 0.08, 'bandpass');
          break;
      }
    });
  }

  public playTileBreak(material: Material, at: Spot | null = null): void {
    this.sound(`break-${material}`, at, 0.05, () => {
      if (this.clip(material === 'leaf' ? 'mine-leaf' : material === 'ore' ? 'break-stone' : `break-${material}`, 1, material === 'leaf' ? 0.8 : 1)) {
        if (material === 'ore') this.ring(620, 0.3, 0.04);
        return;
      }
      if (material === 'leaf') {
        this.noiseBurst(0.2, 1800, 0.08, 'bandpass', 0, 4200);
        this.tone(300, 150, 0.07, 'triangle', 0.05);
        return;
      }
      this.tone(130, 40, 0.2, 'sine', 0.18);
      if (material === 'wood') {
        // 섬유가 뜯기며 갈라진다.
        for (let i = 0; i < 4; i++) this.noiseBurst(0.035, 1300 + Math.random() * 900, 0.08, 'bandpass', i * 0.035 + Math.random() * 0.02);
        this.noiseBurst(0.24, 800, 0.13, 'bandpass', 0.06, 320);
        this.tone(290, 80, 0.18, 'triangle', 0.1);
      } else {
        this.noiseBurst(0.26, 1900, 0.17, 'lowpass', 0, 320);
        for (let i = 0; i < 5; i++) this.noiseBurst(0.035, 1100 + Math.random() * 1600, 0.045, 'bandpass', 0.07 + Math.random() * 0.25);
        if (material === 'glass') for (let i = 0; i < 5; i++) this.ring(1300 + Math.random() * 1600, 0.22, 0.016, Math.random() * 0.16);
        if (material === 'ore') this.ring(620, 0.3, 0.04);
        if (material === 'metal') this.ring(240, 0.5, 0.07);
      }
    });
  }

  /** 반짝이는 바위가 터질 때의 짧은 상승음. */
  public playJackpot(): void {
    this.sound('jackpot', null, 0.2, () => [587.3, 740, 880, 1174.7, 1480].forEach((f, i) => this.note(f, 0.3, 0.05, i * 0.07)), true);
  }

  /** 자원이 가방에 들어오는 '뽁'. 연달아 들어오면 오음음계를 타고 올라간다. */
  public playCollect(step: number): void {
    const at = Math.min(step, 10), scale = [0, 2, 4, 7, 9];
    const base = 587.3 * 2 ** ((scale[at % 5]! + 12 * Math.floor(at / 5)) / 12);
    this.sound('collect', null, 0.02, () => {
      this.tone(base * 0.8, base, 0.03, 'sine', 0.035);
      this.tone(base, base, 0.11, 'sine', 0.04, 0.015);
    }, true);
  }

  public playPlace(): void {
    this.sound('place', null, 0.05, () => {
      if (this.clip('place')) return;
      this.tone(165, 70, 0.11, 'sine', 0.16);
      this.noiseBurst(0.06, 800, 0.09, 'lowpass');
      this.noiseBurst(0.025, 2300, 0.035, 'bandpass', 0.07);
    });
  }

  public playMinePlace(): void {
    this.sound('mine-place', null, 0.05, () => {
      this.noiseBurst(0.05, 700, 0.07, 'lowpass');
      this.tone(880, 880, 0.05, 'square', 0.02, 0.12);
      this.tone(1174.7, 1174.7, 0.07, 'square', 0.02, 0.21);
    }, true);
  }

  public playCraft(): void {
    this.sound('craft', null, 0.05, () => {
      if (!this.clip('hammer', 0.8, 1.1)) {
        this.ring(780, 0.13, 0.028);
        this.noiseBurst(0.035, 1700, 0.06, 'bandpass');
      }
      this.note(587.3, 0.14, 0.035, 0.1);
      this.note(880, 0.2, 0.035, 0.17);
    }, true);
  }

  public playResearchUnlock(): void {
    this.sound('research', null, 0.1, () => [440, 587.3, 740, 1108.7].forEach((f, i) => this.note(f, 0.35 + i * 0.12, 0.05, i * 0.1)), true);
  }

  public playPowerSpark(isFuse: boolean): void {
    this.sound('spark', null, 0.08, () => {
      for (let i = 0; i < (isFuse ? 3 : 6); i++) this.noiseBurst(0.03, 3000 + Math.random() * 2200, 0.07, 'highpass', i * 0.04 + Math.random() * 0.03);
      this.tone(isFuse ? 980 : 720, 95, 0.2, 'sawtooth', 0.06);
    });
  }

  /** 함선이 접히는 철컥 소리. 마지막 단계에는 가동음이 붙는다. */
  public playShipTransform(stage: number): void {
    this.sound('ship', null, 0, () => {
      this.noiseBurst(0.12, 1800, 0.07, 'highpass');
      this.tone(150 + stage * 25, 52, 0.18, 'square', 0.1);
      this.ring(230 + stage * 40, 0.4, 0.05, 0.02);
      this.noiseBurst(0.35, 2600, 0.025, 'highpass', 0.12);
      if (stage >= 3) {
        this.tone(73.4, 146.8, 1.5, 'sawtooth', 0.07, 0.2, 0.6);
        [293.7, 440, 587.3].forEach((f, i) => this.note(f, 0.9, 0.05, 0.75 + i * 0.12));
      }
    }, true);
  }

  /** 제작소의 망치질. 팀원 것은 작게, 제작소가 있는 쪽에서 들린다. */
  public playHammer(mine: boolean, at: Spot | null = null): void {
    const loud = mine ? 1 : 0.45;
    this.sound('hammer', at, 0.05, () => {
      if (this.clip('hammer', loud)) return;
      this.ring(1050, 0.16, 0.03 * loud);
      this.tone(190, 85, 0.07, 'sine', 0.09 * loud);
      this.noiseBurst(0.035, 2600, 0.05 * loud, 'bandpass');
    });
  }

  // ── 로켓과 축하 ──

  public playRocketStage(stage: number): void {
    const base = 220 * 2 ** (Math.min(stage, 6) / 6);
    this.sound('stage', null, 0.1, () => {
      this.ring(base * 0.5, 0.6, 0.05);
      this.noiseBurst(0.09, 1200, 0.07, 'bandpass');
      [1, 1.25, 1.5, 2].forEach((ratio, i) => this.note(base * ratio * 1.335, 0.4, 0.05, 0.1 + i * 0.1));
    }, true);
  }

  public playRocketCountdown(sec: number): void {
    const urgent = sec <= 5;
    this.sound('count', null, 0.1, () => {
      this.note(urgent ? 880 : 587.3, urgent ? 0.22 : 0.14, urgent ? 0.09 : 0.06);
      if (urgent) this.tone(73, 45, 0.25, 'sine', 0.13);
    }, true);
  }

  /** 점화한 뒤 하늘로 멀어질 때까지. */
  public playRocketLaunch(): void {
    this.sound('launch', null, 0.5, () => {
      this.mixer!.duck(0.35, 5);
      if (this.clip('rocket')) return;
      this.noiseBurst(0.7, 2400, 0.2, 'lowpass', 0, 300);
      this.noiseBurst(4.2, 260, 0.34, 'lowpass', 0.05, 900, 0.7);
      this.noiseBurst(3.6, 700, 0.12, 'bandpass', 0.5, 2300, 1.1);
      this.tone(42, 78, 3.8, 'sawtooth', 0.17, 0, 0.6);
    });
  }

  public playVictoryFanfare(): void {
    this.wet = 0.5;
    this.sound('fanfare', null, 0.3, () => {
      this.mixer!.duck(0.4, 1.6);
      [293.7, 370, 440, 587.3].forEach((f, i) => this.note(f, 0.22, 0.06, i * 0.12));
      // 마지막은 으뜸화음으로 활짝 맺는다.
      for (const f of [146.8, 293.7, 440, 587.3, 740]) this.note(f, 1.7, 0.042, 0.52);
    }, true);
    this.wet = 0.16;
  }
}
