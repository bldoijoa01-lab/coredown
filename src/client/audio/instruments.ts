import type { Mixer } from './mixer';

export const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

let clip: Float32Array<ArrayBuffer> | null = null;
/** 부드럽게 찌그러뜨리는 곡선. */
const drive = (): Float32Array<ArrayBuffer> => {
  if (!clip) { clip = new Float32Array(257); for (let i = 0; i < 257; i++) clip[i] = Math.tanh((i / 128 - 1) * 3.2); }
  return clip;
};

/** 한 곡이 쓰는 악기 묶음. 모두 그 자리에서 합성하고, 소리는 이 곡의 출력으로만 나간다. */
export class Instruments {
  private readonly out: GainNode;
  private readonly send: GainNode;

  constructor(private readonly mixer: Mixer) {
    this.out = mixer.ctx.createGain();
    this.send = mixer.ctx.createGain();
    this.out.connect(mixer.music);
    this.send.connect(mixer.reverb);
  }

  public fadeIn(level: number, seconds: number): void {
    const now = this.mixer.ctx.currentTime;
    for (const { gain } of [this.out, this.send]) {
      gain.setValueAtTime(0.0001, now);
      gain.exponentialRampToValueAtTime(level, now + seconds);
    }
  }

  public setLevel(level: number, time: number): void {
    for (const { gain } of [this.out, this.send]) gain.setTargetAtTime(level, time, 0.05);
  }

  public fadeOut(speed: number): void {
    const now = this.mixer.ctx.currentTime;
    for (const { gain } of [this.out, this.send]) {
      // 커지던 중에 바뀌어도 지금 크기에서 줄어들게 남은 예약을 지운다.
      const level = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(Math.max(0.0001, level), now);
      gain.setTargetAtTime(0.0001, now, speed);
    }
    if (typeof setTimeout === 'function') setTimeout(() => { this.out.disconnect(); this.send.disconnect(); }, speed * 7000);
  }

  private osc(type: OscillatorType, frequency: number, from: number, to: number, detune = 0): OscillatorNode {
    const osc = this.mixer.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, from);
    osc.detune.setValueAtTime(detune, from);
    osc.start(from);
    osc.stop(to);
    return osc;
  }

  private gain(value: number, to: AudioNode | AudioParam): GainNode {
    const node = this.mixer.ctx.createGain();
    node.gain.value = value;
    if (to instanceof AudioParam) node.connect(to); else node.connect(to);
    return node;
  }

  private filter(type: BiquadFilterType, frequency: number, q: number, to: AudioNode): BiquadFilterNode {
    const node = this.mixer.ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    node.connect(to);
    return node;
  }

  private noise(from: number, to: number, into: AudioNode): void {
    const source = this.mixer.ctx.createBufferSource();
    source.buffer = this.mixer.noise;
    source.loop = true;
    source.connect(into);
    source.start(from, Math.random());
    source.stop(to);
  }

  private envelope(time: number, attack: number, length: number, peak: number, release: number, wet: number, pan = 0): GainNode {
    const node = this.mixer.ctx.createGain();
    let placed: AudioNode = node;
    if (pan) {
      const place = this.mixer.ctx.createStereoPanner();
      place.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      node.connect(place);
      placed = place;
    }
    placed.connect(this.out);
    node.gain.value = 0;
    node.gain.setValueAtTime(0.0001, time);
    node.gain.exponentialRampToValueAtTime(peak, time + attack);
    node.gain.setTargetAtTime(peak * 0.55, time + attack, Math.max(0.05, length / 3));
    node.gain.setTargetAtTime(0.0001, Math.max(time + length, time + attack + 0.001), release / 4);
    if (wet > 0) placed.connect(this.gain(wet, this.send));
    return node;
  }

  /** 살짝 어긋난 두 음을 겹쳐 두텁게 깔리는 화음. */
  public pad(frequency: number, time: number, length: number, peak: number, spread: number, tone: number): void {
    const target = this.filter('lowpass', tone, 0.7, this.envelope(time, length * 0.3, length, peak, 1.6, 0.8, spread * 0.45));
    for (const detune of [-7, 7]) this.osc('sawtooth', frequency, time, time + length + 2, detune + spread * 2).connect(target);
  }

  /** '아' 하고 부르는 먼 합창. 모음의 울림 자리만 통과시킨다. */
  public choir(frequencies: readonly number[], time: number, length: number, peak: number): void {
    const out = this.envelope(time, length * 0.25, length, peak, 1.8, 1);
    const throat = this.gain(1, this.filter('bandpass', 650, 5, out));
    throat.connect(this.filter('bandpass', 1080, 7, this.gain(0.5, out)));
    throat.connect(this.filter('bandpass', 2600, 9, this.gain(0.16, out)));
    const end = time + length + 2;
    const wobble = this.osc('sine', 4.6, time, end);
    for (const f of frequencies) for (const detune of [-11, 9]) {
      const osc = this.osc('sawtooth', f, time, end, detune);
      wobble.connect(this.gain(9, osc.detune));
      osc.connect(this.gain(0.3, throat));
    }
  }

  /** 가까운 두 저음이 부딪혀 웅웅거리는 바닥 소리. */
  public drone(frequency: number, time: number, length: number, peak: number): void {
    const end = time + length + 3;
    const out = this.envelope(time, Math.min(3, length * 0.3), length, peak, 4, 0.35);
    const dark = this.filter('lowpass', 190, 3, out);
    const drift = this.osc('sine', 0.07 + Math.random() * 0.08, time, end);
    drift.connect(this.gain(90, dark.frequency));
    this.osc('sawtooth', frequency, time, end, -9).connect(dark);
    this.osc('sawtooth', frequency, time, end, 12).connect(dark);
    this.osc('sawtooth', frequency * 2.12, time, end).connect(this.gain(0.35, dark));
    this.osc('sine', frequency, time, end).connect(this.gain(0.8, out));
  }

  /** 잘게 떠는 활. */
  public bow(frequency: number, time: number, length: number, peak: number, pan = 0): void {
    const out = this.envelope(time, 0.02, length * 0.6, peak, 0.12, 0.7, pan);
    const wood = this.filter('bandpass', Math.min(3200, frequency * 2.2), 0.8, out);
    for (const detune of [-8, 10]) this.osc('sawtooth', frequency, time, time + length + 0.3, detune).connect(wood);
  }

  public pluck(frequency: number, time: number, length: number, peak: number, pan = 0): void {
    const out = this.envelope(time, 0.008, 0.08, peak, length * 2, 0.9, pan);
    this.osc('triangle', frequency, time, time + length * 2 + 0.5).connect(this.filter('lowpass', 2600, 0.7, out));
  }

  public musicBox(frequency: number, time: number, peak: number, detune: number, pan = 0): void {
    const out = this.envelope(time, 0.004, 0.05, peak, 1.8, 0.9, pan);
    this.osc('sine', frequency, time, time + 2.4, detune).connect(out);
    this.osc('sine', frequency * 3.01, time, time + 0.8, detune).connect(this.gain(0.25, out));
    this.osc('sine', frequency * 5.8, time, time + 0.2, detune).connect(this.gain(0.12, out));
  }

  /** 배음이 어긋난 쇠종. */
  public bell(frequency: number, time: number, peak: number, pan = 0): void {
    const out = this.envelope(time, 0.005, 0.2, peak, 4.5, 1, pan);
    for (const [ratio, level] of [[1, 1], [2.02, 0.6], [2.41, 0.5], [3.76, 0.25], [5.2, 0.12]] as const) {
      this.osc('sine', frequency * ratio, time, time + 5 / ratio ** 0.5).connect(this.gain(level, out));
    }
  }

  public lead(frequency: number, time: number, length: number, peak: number, rough: boolean): void {
    const out = this.envelope(time, 0.05, length, peak, 0.8, 0.9);
    const end = time + length + 1.2;
    const main = this.osc(rough ? 'sawtooth' : 'sine', frequency, time, end);
    const body = rough ? this.filter('lowpass', 1500, 1, out) : out;
    this.osc('sine', 5, time, end).connect(this.gain(frequency * 0.004, main.frequency));
    main.connect(this.gain(rough ? 0.7 : 1, body));
    this.osc('triangle', frequency * 2, time, end).connect(this.gain(0.12, out));
  }

  public bass(frequency: number, time: number, length: number): void {
    const out = this.envelope(time, 0.02, length, 0.11, 0.3, 0);
    this.osc('triangle', frequency, time, time + length + 0.5).connect(this.filter('lowpass', 500, 0.7, out));
  }

  /** 이를 가는 듯한 전투 저음. */
  public grind(frequency: number, time: number, length: number, peak: number): void {
    const out = this.envelope(time, 0.008, length, peak, 0.14, 0.05);
    const mouth = this.filter('lowpass', 1100, 4, out);
    mouth.frequency.setValueAtTime(1100, time);
    mouth.frequency.exponentialRampToValueAtTime(260, time + Math.max(0.08, length));
    const shaper = this.mixer.ctx.createWaveShaper();
    shaper.curve = drive();
    shaper.connect(mouth);
    const end = time + length + 0.3;
    this.osc('sawtooth', frequency, time, end, -6).connect(shaper);
    this.osc('square', frequency, time, end, 7).connect(this.gain(0.6, shaper));
  }

  public kick(time: number, peak: number): void {
    const osc = this.osc('sine', 130, time, time + 0.4);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
    osc.connect(this.envelope(time, 0.004, 0.06, peak, 0.15, 0));
  }

  public tom(time: number, frequency: number, peak: number, pan = 0): void {
    const osc = this.osc('sine', frequency * 1.7, time, time + 0.7);
    osc.frequency.exponentialRampToValueAtTime(frequency, time + 0.09);
    osc.connect(this.envelope(time, 0.004, 0.08, peak, 0.4, 0.4, pan));
    this.hit(time, 420, 0.06, peak * 0.3, 'lowpass');
  }

  public heart(time: number, peak: number): void {
    const osc = this.osc('sine', 72, time, time + 0.5);
    osc.frequency.exponentialRampToValueAtTime(38, time + 0.16);
    osc.connect(this.envelope(time, 0.012, 0.07, peak, 0.22, 0.12));
  }

  public tick(time: number, frequency: number): void {
    this.hit(time, frequency * 2, 0.02, 0.05, 'bandpass');
    this.osc('sine', frequency, time, time + 0.06).connect(this.envelope(time, 0.002, 0.008, 0.012, 0.04, 0.6));
  }

  public hit(time: number, frequency: number, length: number, peak: number, type: BiquadFilterType, pan = 0): void {
    this.noise(time, time + length + 0.2, this.filter(type, frequency, 0.7, this.envelope(time, 0.002, length * 0.4, peak, length, 0.15, pan)));
  }

  /** 녹슨 쇠를 긋는 높은 비명. */
  public screech(time: number, length: number, peak: number, random: () => number): void {
    const out = this.envelope(time, length * 0.6, length, peak, 0.8, 1);
    const base = 900 + random() * 700, end = time + length + 1;
    const osc = this.osc('sawtooth', base, time, end);
    osc.frequency.linearRampToValueAtTime(base * (random() < 0.5 ? 1.12 : 0.86), end);
    this.osc('sine', base * 1.414, time, end).connect(this.gain(base * 0.5, osc.frequency));
    osc.connect(this.filter('bandpass', base * 2, 6, out));
  }

  /** 알아들을 수 없는 속삭임. */
  public whisper(time: number, length: number, peak: number, random: () => number): void {
    const place = this.mixer.ctx.createStereoPanner();
    place.pan.value = random() * 1.6 - 0.8;
    place.connect(this.out);
    place.connect(this.gain(0.8, this.send));
    const mouth = this.gain(0, place);
    mouth.gain.setValueAtTime(0.0001, time);
    const shape = this.filter('bandpass', 1600, 5, mouth);
    for (let t = 0; t < length; t += 0.09 + random() * 0.13) {
      mouth.gain.setTargetAtTime(random() < 0.25 ? 0.0001 : peak * (0.4 + random() * 0.6), time + t, 0.025);
      shape.frequency.setTargetAtTime(900 + random() * 2600, time + t, 0.03);
    }
    mouth.gain.setTargetAtTime(0.0001, time + length, 0.08);
    this.noise(time, time + length + 0.6, shape);
  }

  /** 거꾸로 감기듯 부풀다 뚝 끊긴다. */
  public swell(time: number, length: number, peak: number): void {
    const out = this.gain(0, this.out);
    out.connect(this.gain(0.7, this.send));
    out.gain.setValueAtTime(0.0001, time);
    out.gain.exponentialRampToValueAtTime(peak, time + length);
    out.gain.setTargetAtTime(0.0001, time + length, 0.02);
    const shape = this.filter('bandpass', 300, 1.2, out);
    shape.frequency.setValueAtTime(300, time);
    shape.frequency.exponentialRampToValueAtTime(3400, time + length);
    this.noise(time, time + length + 0.2, shape);
  }

  /** 바닥이 꺼지는 깊은 저음. */
  public drop(time: number, peak: number): void {
    const osc = this.osc('sine', 95, time, time + 3.2);
    osc.frequency.exponentialRampToValueAtTime(27, time + 2.2);
    osc.connect(this.envelope(time, 0.02, 0.9, peak, 2, 0.5));
  }

  public knock(time: number, peak: number): void {
    this.osc('sine', 168, time, time + 0.3).connect(this.envelope(time, 0.002, 0.03, peak, 0.12, 0.9));
    this.hit(time, 700, 0.03, peak * 0.5, 'bandpass');
  }
}
