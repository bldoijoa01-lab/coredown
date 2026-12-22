import type { Mixer } from './mixer';

/** 불시착 장면의 소리. 모두 `out`으로 보내므로 건너뛰면 한 번에 끌 수 있다. */
export class CrashSounds {
  constructor(private readonly mixer: Mixer, private readonly out: AudioNode) {}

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
    this.noise(at, 'bandpass', 300, 2600, 4.4, 0.55, 3.6);
    this.noise(at, 'lowpass', 90, 260, 4.4, 0.5, 2.5, 0);
    this.tone(at + 1.2, 'sine', 1500, 320, 3.2, 0.06, 2.4, 0.4);
    for (let i = 0; i < 26; i++) {
      const t = at + i * 0.16 + Math.random() * 0.1;
      this.noise(t, 'bandpass', 500 + Math.random() * 1800, 300, 0.07, 0.05 + i * 0.006);
      if (i % 5 === 2) this.tone(t, 'sawtooth', 140 + Math.random() * 60, 90, 0.3, 0.07, 0.04, 0.4, 700);
    }
  }

  /** 지면 충돌: 묵직한 울림, 찌그러지는 금속, 쏟아지는 흙. */
  public impact(at: number): void {
    this.tone(at, 'sine', 95, 24, 1.6, 0.8, 0.004, 0.25);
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
}
