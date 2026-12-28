import type { ClipName } from './clipScript';
import type { Mixer } from './mixer';

/** 첫 개척단의 마지막 영상과 소리가 뚝 끊기는 때(초). */
export const TAPE_CUT = 6.3;
/** 낡은 무전기를 거친 것처럼 좁고 거칠게 만들고, `cut`에는 여운 없이 끊는다. */
export function oldRadio(ctx: BaseAudioContext, out: AudioNode, cut: number): AudioNode {
  const input = ctx.createGain(), low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter(), rough = ctx.createWaveShaper(), gate = ctx.createGain();
  low.type = 'highpass'; low.frequency.value = 320; high.type = 'lowpass'; high.frequency.value = 3000;
  rough.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 3.2));
  gate.gain.setValueAtTime(1, cut); gate.gain.linearRampToValueAtTime(0, cut + 0.012);
  input.gain.value = 0.8;
  input.connect(low).connect(high).connect(rough).connect(gate).connect(out);
  return input;
}

/** 불시착 장면의 소리. 모두 `out`으로 보내므로 건너뛰면 한 번에 끌 수 있다. */
export class CrashSounds {
  /** `clip`은 녹음한 소리를 틀고, 아직 받지 못했으면 false다. */
  constructor(private readonly mixer: Mixer, private readonly out: AudioNode, private readonly clip: (name: ClipName, level?: number, delay?: number) => boolean) {}

  private envelope(time: number, attack: number, length: number, peak: number, wet = 0): GainNode {
    const { ctx, reverb } = this.mixer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(peak * 0.48, time + attack);
    gain.gain.setValueAtTime(peak * 0.48, time + Math.max(attack, length * 0.6));
    gain.gain.exponentialRampToValueAtTime(0.0002, time + length);
    gain.connect(this.out);
    if (wet > 0) {
      const send = ctx.createGain();
      send.gain.value = wet;
      gain.connect(send);
      send.connect(reverb);
    }
    return gain;
  }

  private tone(time: number, type: OscillatorType, from: number, to: number, length: number, peak: number, attack = 0.01, wet = 0.1, cutoff = 6000): void {
    const osc = this.mixer.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, time);
    osc.frequency.exponentialRampToValueAtTime(to, time + length);
    const filter = this.mixer.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    osc.connect(filter);
    filter.connect(this.envelope(time, attack, length, peak, wet));
    osc.start(time);
    osc.stop(time + length + 0.05);
  }

  private noise(time: number, type: BiquadFilterType, from: number, to: number, length: number, peak: number, attack = 0.01, wet = 0.15): void {
    const source = this.mixer.ctx.createBufferSource();
    source.buffer = this.mixer.noise;
    source.loop = true;
    const filter = this.mixer.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(from, time);
    filter.frequency.exponentialRampToValueAtTime(to, time + length);
    source.connect(filter);
    filter.connect(this.envelope(time, attack, length, peak, wet));
    source.start(time, Math.random());
    source.stop(time + length + 0.05);
  }

  /** 우주를 순항하는 낮은 엔진 소리. */
  public cruise(at: number): void {
    this.tone(at, 'sine', 55, 55, 2.9, 0.16, 0.8, 0);
    this.tone(at, 'triangle', 82.4, 83, 2.9, 0.07, 1.2, 0.2);
    this.noise(at, 'lowpass', 220, 320, 2.9, 0.07, 1, 0);
  }

  /** 추진기 폭발 뒤 함내 경보. 낮게 울리는 두 음과 점점 빨라지는 경고 비프. */
  public alarm(at: number): void {
    if (this.clip('alarm')) { this.tone(at, 'sine', 110, 30, 0.9, 0.45, 0.005); return; }
    this.noise(at, 'lowpass', 2400, 90, 1.1, 0.5, 0.004, 0.5);
    this.tone(at, 'sine', 110, 30, 0.9, 0.45, 0.005);
    for (let i = 0; i < 5; i++) {
      const t = at + 0.35 + i * 0.86;
      for (const detune of [1, 1.008]) {
        this.tone(t, 'sawtooth', 392 * detune, 523 * detune, 0.42, 0.075, 0.09, 0.5, 1500);
        this.tone(t + 0.02, 'square', 196 * detune, 261 * detune, 0.42, 0.04, 0.09, 0.3, 900);
      }
    }
    let t = at + 0.9;
    for (let gap = 0.42; t < at + 4.7; gap = Math.max(0.11, gap * 0.86)) {
      this.tone(t, 'sine', 1318, 1318, 0.06, 0.07, 0.004, 0.25);
      t += gap;
    }
  }

  /** 대기권 돌입: 커지는 바람, 내려가는 휘파람, 삐걱이는 선체. */
  public fall(at: number): void {
    if (this.clip('fall')) return;
    this.noise(at, 'bandpass', 300, 2600, 4.4, 0.55, 3.6);
    this.noise(at, 'lowpass', 90, 260, 4.4, 0.5, 2.5, 0);
    this.tone(at + 1.2, 'sine', 1500, 320, 3.2, 0.06, 2.4, 0.4);
    for (let i = 0; i < 26; i++) {
      const t = at + i * 0.16 + Math.random() * 0.1;
      this.noise(t, 'bandpass', 500 + Math.random() * 1800, 300, 0.07, 0.05 + i * 0.006);
      if (i % 5 === 2) this.tone(t, 'sawtooth', 140 + Math.random() * 60, 90, 0.3, 0.07, 0.04, 0.4, 700);
    }
  }

  /** 뉴스의 짧은 시작 가락 뒤로, 로켓이 불을 뿜고 떠오르며 사람들이 환호한다. */
  public launch(at: number): void {
    for (const [k, f] of [392, 523.3, 659.3, 784].entries()) this.tone(at + k * 0.13, 'triangle', f, f, k === 3 ? 0.7 : 0.16, 0.12, 0.008, 0.3, 2600);
    if (this.clip('rocket', 1, 0.9)) { this.clip('cheer', 1, 2.6); return; }
    this.noise(at + 1, 'lowpass', 160, 520, 8.6, 0.42, 1.8, 0.2);
    this.noise(at + 1.2, 'bandpass', 900, 380, 8, 0.12, 1.4, 0.2);
    this.tone(at + 1, 'sine', 42, 58, 8.6, 0.32, 1.6, 0);
    for (let k = 0; k < 22; k++) this.tone(at + 2.6 + Math.random() * 4.4, 'triangle', 420 + Math.random() * 380, 520 + Math.random() * 420, 0.35 + Math.random() * 0.3, 0.012, 0.12, 0.7, 1800);
  }

  /** 첫 개척단의 마지막 교신: 잡음 속의 가쁜 숨과 달리는 발소리, 뒤따라오는 목 긁는 소리, 셋·하나·셋 두드림, 비명. 끊는 것은 `oldRadio`가 한다. */
  public tape(at: number): void {
    this.noise(at, 'bandpass', 1500, 2100, TAPE_CUT + 0.6, 0.05, 0.05, 0);
    for (let t = 0; t < TAPE_CUT; t += 0.05 + Math.random() * (0.5 - t * 0.06)) this.noise(at + t, 'bandpass', 900 + Math.random() * 1900, 1200, 0.03 + Math.random() * (0.05 + t * 0.025), 0.07 + t * 0.018, 0.002, 0);
    // 들이쉬고 내쉬는 숨. 점점 가빠진다.
    for (let t = 1.7, gap = 0.62; t < 5.2; gap = Math.max(0.3, gap * 0.9)) {
      this.noise(at + t, 'bandpass', 1300, 2300, gap * 0.4, 0.2, gap * 0.22, 0); this.noise(at + t + gap * 0.48, 'bandpass', 1100, 620, gap * 0.46, 0.27, gap * 0.08, 0);
      t += gap;
    }
    for (let t = 2.3, k = 0; t < 5.1; t += 0.24, k++) if (!this.clip(k % 3 ? 'step-grass' : 'step-dirt', 1.5, t)) this.noise(at + t, 'lowpass', 900, 300, 0.09, 0.3, 0.004, 0);
    // 쇠를 두드리는 소리. 셋, 하나, 셋.
    for (const t of [3.3, 3.48, 3.66, 4.1, 4.54, 4.72, 4.9]) for (const f of [410, 655]) this.tone(at + t, 'triangle', f, f * 0.9, 0.12, 0.16, 0.002, 0);
    // 사람의 것이 아닌, 목을 긁는 소리.
    for (const [start, length, peak] of [[3.0, 0.7, 0.11], [4.2, 0.95, 0.2]] as const) for (let t = 0; t < length; t += 0.034 + 0.03 * (t / length)) this.noise(at + start + t, 'bandpass', 760, 480, 0.022, peak * 3, 0.002, 0);
    this.clip('growl', 2.6, 4.3);
    // 덮친다. 비명은 끝까지 이어지지 못한다.
    this.clip('charge', 1.1, 5.05); this.clip('hurt', 1.2, 5.55); this.clip('hurt', 1.5, 5.95);
    for (const [f, peak] of [[1, 0.2], [2.02, 0.12], [3.05, 0.07]] as const) { this.tone(at + 5.35, 'sawtooth', 390 * f, 640 * f, 0.34, peak, 0.05, 0, 2600); this.tone(at + 5.66, 'sawtooth', 640 * f, 520 * f, 0.9, peak, 0.01, 0, 2600); }
    this.noise(at + 5.4, 'bandpass', 1400, 2400, 1.2, 0.3, 0.5, 0);
  }

  /** 배가 찢어진다: 큰 폭발 뒤 귀가 먹먹한 채, 늘어진 쇳소리와 심장 소리만 들리다가 바람이 덮친다. */
  public break(at: number): void {
    this.noise(at, 'lowpass', 5200, 70, 1.6, 0.85, 0.003, 0.7);
    this.tone(at, 'sine', 90, 22, 1.9, 0.8, 0.004, 0.3);
    this.tone(at + 0.35, 'sine', 3300, 3180, 3.4, 0.022, 0.2, 0.2);
    const torn = this.clip('tear');
    if (!torn) for (const [delay, from, to] of [[0.7, 92, 48], [1.9, 74, 58], [3.1, 110, 41]] as const) { this.tone(at + delay, 'sawtooth', from, to, 1.8, 0.09, 0.5, 0.9, 340); this.noise(at + delay, 'bandpass', 420, 150, 1.6, 0.12, 0.4, 0.8); }
    for (let k = 0; k < 4; k++) for (const [d, p] of [[0, 0.5], [0.24, 0.3]] as const) this.tone(at + 1.1 + k * 0.95 + d, 'sine', 62, 38, 0.24, p, 0.01, 0);
    if (torn) return;
    this.noise(at + 4.5, 'bandpass', 260, 3000, 2.1, 0.7, 1.9, 0.1);
    this.tone(at + 4.6, 'sine', 1300, 380, 2, 0.07, 1.5, 0.3);
  }

  /** 지면 충돌: 묵직한 울림, 찌그러지는 금속, 쏟아지는 흙. */
  public impact(at: number): void {
    this.tone(at, 'sine', 95, 24, 1.6, 0.8, 0.004, 0.25);
    if (this.clip('crash')) return;
    this.tone(at, 'triangle', 190, 40, 0.5, 0.4, 0.003, 0.2);
    this.noise(at, 'lowpass', 5200, 120, 1.4, 0.75, 0.003, 0.5);
    for (const [delay, freq] of [[0.03, 310], [0.11, 223], [0.24, 167]] as const) {
      this.tone(at + delay, 'square', freq, freq * 0.96, 0.6, 0.05, 0.003, 0.8, 2400);
    }
    for (let i = 0; i < 34; i++) {
      const t = at + 0.15 + Math.random() ** 1.6 * 1.6;
      this.noise(t, 'bandpass', 700 + Math.random() * 3200, 400, 0.04 + Math.random() * 0.05, 0.09 * (1 - (t - at) / 2.2), 0.002);
    }
    this.noise(at + 0.6, 'highpass', 2600, 3400, 2.2, 0.05, 0.3, 0.3);
  }

  /** 정신을 잃은 어둠. 귀가 울리고, 제 심장 소리가 가라앉다가 멀리서 불타는 소리가 돌아온다. */
  public daze(at: number): void {
    for (const [freq, peak] of [[3150, 0.035], [3162, 0.03], [6300, 0.008]] as const) this.tone(at, 'sine', freq, freq * 0.985, 6.5, peak, 0.12, 0, 9000);
    this.noise(at, 'lowpass', 180, 90, 5, 0.2, 0.3, 0);
    for (const beat of [0.7, 1.75, 2.9, 4.2, 5.6]) { this.tone(at + beat, 'sine', 64, 36, 0.2, 0.42, 0.01, 0); this.tone(at + beat + 0.24, 'sine', 56, 34, 0.24, 0.28, 0.01, 0); }
    this.clip('fire-loop', 0.8, 4.4); this.clip('fire-loop', 2.2, 8.6); this.clip('groan', 0.5, 6.4); this.clip('drip', 0.7, 3.4); this.clip('bird', 0.5, 12.5);
  }

  /** 바닥을 짚고 일어난다. */
  public rise(at: number): void {
    if (!this.clip('rustle', 1.2, 3.2)) this.noise(at + 3.2, 'bandpass', 900, 1600, 0.3, 0.1);
    this.clip('step-dirt', 1, 4.5); this.clip('step-dirt', 1.1, 5.4);
  }
}
