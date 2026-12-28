import type { Clips } from './clips';
import type { ClipName } from './clipScript';
import { CLIP } from './levels';
import type { Habitat } from './material';
import type { Nearby } from './nearby';
import { NOISE_SECONDS, type Mixer } from './mixer';

/** 음악이 없는 저녁과 밤에 둘레의 소리를 얼마나 더 키울지. */
const EVENING_LIFT = 0.8;

export interface Surroundings extends Partial<Nearby> {
  readonly night: boolean;
  /** 해가 기울어 새와 벌레가 함께 우는 때. */
  readonly dusk: boolean;
  /** 저녁이 얼마나 깊었는지(0~1). 음악이 없는 때라 밤소리가 그만큼 앞으로 나온다. */
  readonly evening?: number;
  readonly weather: 'clear' | 'rain' | 'fog';
  readonly habitat: Habitat;
  /** 0~1. 첫 밤에 벌레와 바람이 얼마나 죽었는지. */
  readonly hush?: number;
  /** 강물이 얼마나 가까운지(0~1). */
  readonly water: number;
}

/** 바람·비·강물·땅울림을 계속 깔고, 그 땅에 사는 것들의 소리를 드문드문 낸다. */
export class Ambience {
  private readonly wind: GainNode;
  private readonly rain: GainNode;
  private readonly river: GainNode;
  private readonly rumble: GainNode;
  private readonly leaves: GainNode;
  private readonly hum: GainNode;
  /** 녹음한 비·강물·모닥불·밤 숲. 받은 뒤에 켜진다. */
  private readonly beds = new Map<ClipName, { readonly gain: GainNode; readonly places: readonly StereoPannerNode[] }>();
  /** 밤 숲이 천천히 가까워졌다 멀어진다. */
  private readonly breath: GainNode;
  private next = 0;
  private nextCrackle = 0;
  private nextThunder = 0;
  private nextDrop = 0;
  private nextHowl = 0;
  private nextGust = 0;
  private nextRustle = 0;

  constructor(private readonly mixer: Mixer, private readonly clips: Clips) {
    const { ctx, ambient } = mixer;
    // 바람이 일었다 잦아든다.
    const swell = this.sway([[0.09, 0.32], [0.037, 0.24]]);
    this.breath = this.sway([[0.053, 0.16], [0.021, 0.14]]);
    this.wind = this.loop('lowpass', 380, swell);
    this.rain = this.loop('bandpass', 3200, ambient);
    this.river = this.loop('bandpass', 760, ambient);
    this.rumble = this.loop('lowpass', 85, ambient);
    // 잎은 바람과 함께 일렁인다.
    this.leaves = this.loop('bandpass', 4200, swell);
    this.hum = ctx.createGain();
    this.hum.gain.value = 0;
    this.hum.connect(ambient);
    for (const [frequency, level] of [[73.4, 1], [73.9, 0.8], [146.8, 0.35], [220, 0.12]] as const) {
      const osc = ctx.createOscillator(), part = ctx.createGain();
      osc.frequency.value = frequency;
      part.gain.value = level;
      osc.connect(part);
      part.connect(this.hum);
      osc.start();
    }
  }

  /** 느린 물결(빠르기, 깊이)을 따라 커졌다 작아지는 통로. */
  private sway(waves: readonly (readonly [number, number])[]): GainNode {
    const { ctx, ambient } = this.mixer, out = ctx.createGain();
    out.connect(ambient);
    for (const [speed, depth] of waves) {
      const wave = ctx.createOscillator(), amount = ctx.createGain();
      wave.frequency.value = speed;
      amount.gain.value = depth;
      wave.connect(amount).connect(out.gain);
      wave.start();
    }
    return out;
  }

  /** 양쪽 귀에 다른 자리의 잡음을 들려줘 넓게 퍼지게 한다. */
  private loop(type: BiquadFilterType, frequency: number, to: AudioNode): GainNode {
    const { ctx, noise } = this.mixer;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(to);
    for (const side of [-0.7, 0.7]) {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency * (1 + side * 0.08);
      filter.Q.value = 0.4;
      const place = ctx.createStereoPanner();
      place.pan.value = side;
      source.connect(filter);
      filter.connect(place);
      place.connect(gain);
      source.start(0, Math.random() * NOISE_SECONDS);
    }
    return gain;
  }

  /**
   * 녹음한 소리를 `level`로 깐다. 아직 받지 못했으면 false다.
   * 넓게 퍼진 소리는 같은 녹음을 양쪽에서 조금 다른 빠르기로 틀어, 짧은 녹음이 도는 티가 나지 않게 한다.
   */
  private bed(name: ClipName, level: number, speed: number, pan: number | null = null): boolean {
    const { ctx, ambient } = this.mixer;
    let bed = this.beds.get(name);
    if (!bed) {
      const buffer = this.clips.pick(name);
      if (!buffer) return false;
      const gain = ctx.createGain(), from = Math.random() * buffer.duration;
      gain.gain.value = 0;
      gain.connect(name === 'night-loop' ? this.breath : ambient);
      const places = (pan === null ? [[-0.65, 1], [0.65, 0.93]] as const : [[pan, 1]] as const).map(([side, rate], i) => {
        const source = ctx.createBufferSource(), place = ctx.createStereoPanner();
        source.buffer = buffer;
        source.loop = true;
        source.playbackRate.value = rate;
        place.pan.value = side;
        source.connect(place).connect(gain);
        source.start(0, (from + i * buffer.duration / 2) % buffer.duration);
        return place;
      });
      this.beds.set(name, bed = { gain, places });
    }
    bed.gain.gain.setTargetAtTime(level * CLIP[name] * (pan === null ? 0.75 : 1), ctx.currentTime, speed);
    if (pan !== null) bed.places[0]!.pan.setTargetAtTime(pan, ctx.currentTime, 0.3);
    return true;
  }

  /** 둘레 어디선가 한 번 나는 소리. */
  private once(name: ClipName, time: number, level = 1): boolean {
    const buffer = this.clips.pick(name);
    if (!buffer) return false;
    const { ctx, ambient, reverb } = this.mixer, source = ctx.createBufferSource(), gain = ctx.createGain(), place = ctx.createStereoPanner(), send = ctx.createGain();
    source.buffer = buffer;
    source.playbackRate.value = 0.92 + Math.random() * 0.16;
    gain.gain.value = CLIP[name] * level * (0.6 + Math.random() * 0.4);
    place.pan.value = Math.random() * 1.6 - 0.8;
    send.gain.value = ambient.gain.value;
    source.connect(gain).connect(place).connect(ambient);
    place.connect(send).connect(reverb);
    source.start(time);
    return true;
  }

  public update(around: Surroundings | null, until: number): void {
    const now = this.mixer.ctx.currentTime;
    const cave = around?.habitat === 'cave', hot = around?.habitat === 'volcano';
    const raining = around?.weather === 'rain' && !cave;
    const set = (loop: GainNode, level: number, speed: number) => loop.gain.setTargetAtTime(level, now, speed);
    const evening = around?.evening ?? (around?.night ? 1 : 0), lift = 1 + EVENING_LIFT * evening;
    set(this.wind, !around || cave ? 0 : (0.035 + 0.015 * evening) * lift * (around.weather === 'fog' ? 0.5 : around.habitat === 'rocks' ? 1.35 : 1) * (1 - (around.hush ?? 0) * 0.75), 1);
    const hush = around?.hush ?? 0, water = around && !cave ? around.water : 0;
    set(this.rain, !this.bed('rain-loop', raining ? 1 : 0, 1.5) && raining ? 0.06 : 0, 1.5);
    set(this.river, this.bed('river-loop', water, 0.4) ? 0 : 0.05 * water, 0.4);
    const woods = around && !cave && !hot && !raining ? evening * lift * (around.habitat === 'rocks' ? 0.4 : 1) * (1 - Math.min(1, hush * 2)) : 0;
    const nightly = this.bed('night-loop', woods, 1.2), burning = this.bed('fire-loop', around?.fire ?? 0, 0.3, around?.firePan ?? 0);
    set(this.rumble, hot ? 0.2 : cave ? 0.12 : 0, 1.5);
    set(this.leaves, around && !cave ? 0.022 * lift * (around.trees ?? 0) * (around.weather === 'fog' ? 0.5 : 1) * (1 - (around.hush ?? 0) * 0.8) : 0, 0.8);
    set(this.hum, 0.008 * (around?.machines ?? 0), 0.6);
    if (!around) return;

    const fire = around.fire ?? 0;
    if (this.nextCrackle < now) this.nextCrackle = now;
    while (this.nextCrackle < until) {
      if (fire > 0.02 && !burning) this.crackle(this.nextCrackle, fire, around.firePan ?? 0);
      this.nextCrackle += 0.03 + Math.random() ** 2 * 0.45;
    }
    if (!raining) this.nextThunder = 0;
    else if (this.nextThunder < now) {
      if (this.nextThunder > 0) this.thunder(now + 0.1);
      this.nextThunder = now + 18 + Math.random() * 45;
    }
    if (this.nextHowl < now) {
      if (this.nextHowl > 0 && around.night && !cave && !around.hush) this.howl(now + 0.1, lift);
      this.nextHowl = now + 28 + Math.random() * 50;
    }
    // 해가 기울면 이따금 바람이 한 번 크게 훑고 지나가고, 숲 어딘가가 바스락거린다.
    if (this.nextGust < now) {
      if (this.nextGust > 0 && evening > 0.3 && !cave && hush < 0.3) this.gust(now + 0.1, evening);
      this.nextGust = now + 16 + Math.random() * 26;
    }
    if (this.nextRustle < now) {
      if (this.nextRustle > 0 && evening > 0.5 && (around.trees ?? 0) > 0.15 && !cave && !raining && hush < 0.3) this.once('rustle', now + 0.1, 0.5);
      this.nextRustle = now + 14 + Math.random() * 30;
    }
    // 가까이 떨어지는 빗방울, 동굴 천장의 물방울, 화산의 거품.
    if (this.nextDrop < now) this.nextDrop = now;
    while (this.nextDrop < until) {
      const time = this.nextDrop;
      if (raining) this.chirp(time, 900 + Math.random() * 1500, 500 + Math.random() * 500, 0.025, 0.006, Math.random() * 1.8 - 0.9);
      else if (cave) this.drip(time);
      else if (hot) this.bubble(time);
      this.nextDrop += raining ? 0.04 + Math.random() * 0.16 : cave ? 1.2 + Math.random() * 4.5 : 0.4 + Math.random() * 1.8;
    }
    // 벌레는 하나둘 그치다가 뚝 끊긴다.
    if (raining || cave || hot || hush > 0.5) return;
    if (this.next < now) this.next = now + 1 + Math.random() * 3;
    while (this.next < until) {
      const insects = around.night || (around.dusk && Math.random() < 0.25 + evening * 0.75);
      if (insects && nightly && evening > 0.6) { if (Math.random() < 0.1) this.once('owl', this.next, lift); }
      else if (insects) this.crickets(this.next); else if (around.habitat === 'glow') this.glowbug(this.next); else this.bird(this.next);
      const quiet = around.weather === 'fog' || around.habitat === 'rocks' ? 2 : 1;
      this.next += (insects ? 1.2 + Math.random() * 2.5 : 3 + Math.random() * 7) * quiet;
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
    // 잔향도 환경음 크기를 따르게 한다.
    const send = ctx.createGain();
    send.gain.value = ambient.gain.value;
    place.connect(send);
    send.connect(reverb);
    osc.start(time);
    osc.stop(time + length + 0.02);
  }

  /** 새마다 부르는 가락이 다르다. */
  private bird(time: number): void {
    if (this.once('bird', time)) return;
    const base = 1600 + Math.random() * 1400;
    const pan = Math.random() * 1.6 - 0.8;
    const peak = 0.008 + Math.random() * 0.012;
    const song = Math.random();
    if (song < 0.45) {
      const calls = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < calls; i++) this.chirp(time + i * 0.16, base * (1 + i * 0.06), base * 1.35, 0.11, peak, pan);
    } else if (song < 0.75) {
      this.chirp(time, base * 1.3, base * 1.25, 0.2, peak, pan);
      this.chirp(time + 0.27, base, base * 0.94, 0.34, peak, pan);
    } else for (let i = 0; i < 8; i++) this.chirp(time + i * 0.07, base * (i % 2 ? 1.22 : 1), base * (i % 2 ? 1 : 1.22), 0.06, peak * (1 - i * 0.08), pan);
  }

  /** 발광 숲에서 유리구슬처럼 맑게 우는 것. */
  private glowbug(time: number): void {
    const pan = Math.random() * 1.6 - 0.8;
    const base = [587, 740, 880, 1109][Math.floor(Math.random() * 4)]!;
    for (let i = 0; i < 3; i++) this.chirp(time + i * 0.24, base * [1, 1.5, 2][i]!, base * [1, 1.5, 2][i]! * 1.01, 0.5, 0.009, pan);
  }

  private burst(time: number, type: BiquadFilterType, from: number, to: number, attack: number, length: number, peak: number, pan: number, wet: number): void {
    const { ctx, ambient, reverb, noise } = this.mixer;
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), place = ctx.createStereoPanner(), send = ctx.createGain();
    source.buffer = noise;
    source.loop = true;
    filter.type = type;
    filter.frequency.setValueAtTime(from, time);
    filter.frequency.exponentialRampToValueAtTime(to, time + length);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(peak, time + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
    place.pan.value = pan;
    send.gain.value = ambient.gain.value * wet;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(place);
    place.connect(ambient);
    place.connect(send);
    send.connect(reverb);
    source.start(time, Math.random() * (NOISE_SECONDS - 1));
    source.stop(time + length + 0.05);
  }

  /** 나뭇가지를 흔들며 한쪽에서 다른 쪽으로 지나가는 바람. */
  private gust(time: number, level: number): void {
    const side = Math.random() < 0.5 ? -1 : 1, length = 4 + Math.random() * 3;
    this.burst(time, 'bandpass', 260, 520, length * 0.4, length, 0.07 * level, side * 0.6, 0.3);
    this.burst(time + length * 0.25, 'bandpass', 2600, 3600, length * 0.35, length, 0.028 * level, side * -0.4, 0.3);
  }

  /** 장작이 타닥 튄다. */
  private crackle(time: number, level: number, pan: number): void {
    const pop = 900 + Math.random() * 2600;
    this.burst(time, 'bandpass', pop, pop * 0.8, 0.002, 0.015 + Math.random() * 0.03, (0.08 + Math.random() * 0.22) * level, pan, 0.1);
  }

  /** 먼 하늘에서 구르는 천둥. 두세 번 겹쳐 구른다. */
  private thunder(time: number): void {
    if (this.once('thunder', time)) return;
    const pan = Math.random() * 1.2 - 0.6;
    for (let i = 0; i < 3; i++) this.burst(time + i * (0.5 + Math.random() * 0.5), 'lowpass', 320 - i * 60, 60, 0.12 + i * 0.1, 2.2 + Math.random() * 1.5, 0.34 - i * 0.07, pan + i * 0.15, 0.7);
  }

  private drip(time: number): void {
    if (this.once('drip', time)) return;
    const base = 700 + Math.random() * 900;
    this.chirp(time, base, base * 1.7, 0.06, 0.035, Math.random() * 1.8 - 0.9);
  }

  private bubble(time: number): void {
    const base = 70 + Math.random() * 90;
    this.chirp(time, base, base * 2.2, 0.12 + Math.random() * 0.1, 0.035, Math.random() * 1.4 - 0.7);
  }

  /** 안개 너머 어딘가에서 길게 우는 소리. */
  private howl(time: number, level: number): void {
    if (this.once('howl', time, level)) return;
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
    const send = ctx.createGain();
    send.gain.value = ambient.gain.value;
    place.connect(send);
    send.connect(reverb);
  }

  private crickets(time: number): void {
    const base = 4200 + Math.random() * 500;
    const pan = Math.random() * 1.6 - 0.8;
    for (let i = 0; i < 7; i++) this.chirp(time + i * 0.055, base, base * 0.98, 0.035, 0.008, pan);
  }
}
