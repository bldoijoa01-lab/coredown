import type { Mixer } from './mixer';

export interface Surroundings {
  readonly night: boolean;
  readonly rain: boolean;
}

/** 바람·빗소리를 계속 깔고, 낮에는 낯선 새소리, 밤에는 벌레 소리와 드물게 먼 울음을 낸다. */
export class Ambience {
  private readonly wind: GainNode;
  private readonly rain: GainNode;
  private next = 0;
  private nextHowl = 0;

  constructor(private readonly mixer: Mixer) {
    const { ctx } = mixer;
    this.wind = this.loop('lowpass', 380);
    this.rain = this.loop('bandpass', 3200);
    // 바람이 일었다 잦아든다.
    const gust = ctx.createOscillator();
    gust.frequency.value = 0.09;
    const depth = ctx.createGain();
    depth.gain.value = 0.012;
    gust.connect(depth);
    const swell = ctx.createGain();
    swell.gain.value = 1;
    this.wind.disconnect();
    this.wind.connect(swell);
    swell.connect(mixer.ambient);
    depth.connect(swell.gain);
    gust.start();
  }

  private loop(type: BiquadFilterType, frequency: number): GainNode {
    const { ctx, noise, ambient } = this.mixer;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = 0.4;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ambient);
    source.start(0, Math.random());
    return gain;
  }

  public update(around: Surroundings | null, until: number): void {
    const now = this.mixer.ctx.currentTime;
    this.wind.gain.setTargetAtTime(around ? (around.night ? 0.05 : 0.035) : 0, now, 1);
    this.rain.gain.setTargetAtTime(around?.rain ? 0.09 : 0, now, 1.5);
    if (!around) return;
    if (this.nextHowl < now) {
      if (this.nextHowl > 0 && around.night) this.howl(now + 0.1);
      this.nextHowl = now + 28 + Math.random() * 50;
    }
    if (around.rain) return;
    if (this.next < now) this.next = now + 1 + Math.random() * 3;
    while (this.next < until) {
      if (around.night) this.crickets(this.next);
      else this.bird(this.next);
      this.next += around.night ? 1.2 + Math.random() * 2.5 : 3 + Math.random() * 7;
    }
  }

  private chirp(time: number, from: number, to: number, length: number, peak: number, pan: number): void {
    const { ctx, ambient, reverb } = this.mixer;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(from, time);
    osc.frequency.exponentialRampToValueAtTime(to, time + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(peak, time + length * 0.3);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
    const place = ctx.createStereoPanner();
    place.pan.value = pan;
    osc.connect(gain);
    gain.connect(place);
    place.connect(ambient);
    place.connect(reverb);
    osc.start(time);
    osc.stop(time + length + 0.02);
  }

  private bird(time: number): void {
    const base = 1600 + Math.random() * 1400;
    const pan = Math.random() * 1.6 - 0.8;
    const calls = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < calls; i++) this.chirp(time + i * 0.16, base * (1 + i * 0.06), base * 1.35, 0.11, 0.018, pan);
  }

  /** 안개 너머 어딘가에서 길게 우는 소리. */
  private howl(time: number): void {
    const { ctx, ambient, reverb } = this.mixer;
    const length = 2.2 + Math.random() * 1.6;
    const base = 150 + Math.random() * 110;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.03, time + length * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
    const throat = ctx.createBiquadFilter();
    throat.type = 'bandpass';
    throat.frequency.value = 620;
    throat.Q.value = 2.5;
    const place = ctx.createStereoPanner();
    place.pan.value = Math.random() * 1.8 - 0.9;
    for (const detune of [-14, 17]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.detune.value = detune;
      osc.frequency.setValueAtTime(base, time);
      osc.frequency.exponentialRampToValueAtTime(base * 1.7, time + length * 0.35);
      osc.frequency.exponentialRampToValueAtTime(base * 0.8, time + length);
      osc.connect(throat);
      osc.start(time);
      osc.stop(time + length + 0.1);
    }
    throat.connect(gain);
    gain.connect(place);
    place.connect(ambient);
    place.connect(reverb);
  }

  private crickets(time: number): void {
    const base = 4200 + Math.random() * 500;
    const pan = Math.random() * 1.6 - 0.8;
    for (let i = 0; i < 7; i++) this.chirp(time + i * 0.055, base, base * 0.98, 0.035, 0.008, pan);
  }
}
