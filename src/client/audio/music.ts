import type { Mixer } from './mixer';
import { SONGS, type Song, type SongId } from './songs';

const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

interface Playing {
  readonly id: SongId;
  readonly song: Song;
  readonly out: GainNode;
  readonly send: GainNode;
  step: number;
  time: number;
}

/** 곡을 조금씩 앞서 예약해 연주한다. 곡이 바뀌면 겹쳐서 넘어간다. */
export class MusicPlayer {
  private current: Playing | null = null;

  constructor(private readonly mixer: Mixer) {}

  public play(id: SongId | null): void {
    if ((this.current?.id ?? null) === id) return;
    const { ctx, music, reverb } = this.mixer;
    const now = ctx.currentTime;
    const old = this.current;
    if (old) {
      for (const node of [old.out, old.send]) node.gain.setTargetAtTime(0.0001, now, 0.4);
      if (typeof setTimeout === 'function') setTimeout(() => { old.out.disconnect(); old.send.disconnect(); }, 3000);
    }
    this.current = null;
    if (!id) return;
    const out = ctx.createGain();
    const send = ctx.createGain();
    for (const node of [out, send]) {
      node.gain.setValueAtTime(0.0001, now);
      node.gain.exponentialRampToValueAtTime(SONGS[id].level, now + (id === 'combat' ? 0.3 : 2));
    }
    out.connect(music);
    send.connect(reverb);
    this.current = { id, song: SONGS[id], out, send, step: 0, time: now + 0.05 };
  }

  /** `until` 시각까지의 음을 예약한다. */
  public schedule(until: number): void {
    const playing = this.current;
    if (!playing) return;
    const { song } = playing;
    const sixteenth = 15 / song.bpm;
    // 탭이 쉬었다 돌아오면 밀린 음을 몰아 치지 않는다.
    if (playing.time < this.mixer.ctx.currentTime - 0.3) playing.time = this.mixer.ctx.currentTime + 0.05;
    while (playing.time < until) {
      this.step(playing, playing.step, playing.time, sixteenth);
      playing.step++;
      playing.time += sixteenth;
    }
  }

  private step(playing: Playing, index: number, time: number, sixteenth: number): void {
    const { song } = playing;
    const step = index % 16;
    const bar = Math.floor(index / 16);
    const chord = song.chords[bar % song.chords.length]!;
    if (step === 0) {
      for (const [i, midi] of chord.slice(1).entries()) {
        this.pad(playing, hz(midi), time, sixteenth * 16, 0.035 * song.padLevel, i - 1);
      }
    }
    const arp = song.arp.indexOf(step);
    if (arp >= 0) this.pluck(playing, hz(chord[1 + ((arp + bar) % (chord.length - 1))]! + 12), time, sixteenth * 4, 0.045);
    for (const [at, interval, length] of song.bass) {
      if (at === step) this.bass(playing, hz(chord[0]! + interval), time, sixteenth * length);
    }
    for (const [at, midi, length] of song.melody[bar % song.melody.length]!) {
      if (at === step) this.lead(playing, hz(midi), time, sixteenth * length);
    }
    if (song.drums) {
      if (song.drums.kick.includes(step)) this.kick(playing, time);
      if (song.drums.snare.includes(step)) this.hit(playing, time, 1800, 0.16, 0.09, 'bandpass');
      if (song.drums.hat.includes(step)) this.hit(playing, time, 7000, 0.04, step % 4 ? 0.025 : 0.04, 'highpass');
    }
  }

  private voice(type: OscillatorType, frequency: number, time: number, detune = 0): OscillatorNode {
    const osc = this.mixer.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, time);
    osc.detune.setValueAtTime(detune, time);
    return osc;
  }

  private envelope(playing: Playing, time: number, attack: number, length: number, peak: number, release: number, wet: number): GainNode {
    const { ctx } = this.mixer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(peak, time + attack);
    gain.gain.setTargetAtTime(peak * 0.55, time + attack, Math.max(0.05, length / 3));
    gain.gain.setTargetAtTime(0.0001, time + length, release / 4);
    gain.connect(playing.out);
    if (wet > 0) {
      const send = ctx.createGain();
      send.gain.value = wet;
      gain.connect(send);
      send.connect(playing.send);
    }
    return gain;
  }

  private filter(frequency: number, to: AudioNode): BiquadFilterNode {
    const node = this.mixer.ctx.createBiquadFilter();
    node.type = 'lowpass';
    node.frequency.value = frequency;
    node.connect(to);
    return node;
  }

  /** 살짝 어긋난 두 음을 겹쳐 두텁게 깔리는 화음. */
  private pad(playing: Playing, frequency: number, time: number, length: number, peak: number, spread: number): void {
    const target = this.filter(900, this.envelope(playing, time, length * 0.3, length, peak, 1.6, 0.8));
    for (const detune of [-7, 7]) {
      const osc = this.voice('sawtooth', frequency, time, detune + spread * 2);
      osc.connect(target);
      osc.start(time);
      osc.stop(time + length + 2);
    }
  }

  private pluck(playing: Playing, frequency: number, time: number, length: number, peak: number): void {
    const out = this.envelope(playing, time, 0.008, 0.08, peak, length * 2, 0.9);
    const osc = this.voice('triangle', frequency, time);
    osc.connect(this.filter(2600, out));
    osc.start(time);
    osc.stop(time + length * 2 + 0.5);
  }

  private lead(playing: Playing, frequency: number, time: number, length: number): void {
    const out = this.envelope(playing, time, 0.05, length, 0.07, 0.8, 0.9);
    const main = this.voice('sine', frequency, time);
    const air = this.voice('triangle', frequency * 2, time);
    const airGain = this.mixer.ctx.createGain();
    airGain.gain.value = 0.12;
    const vibrato = this.voice('sine', 5, time);
    const depth = this.mixer.ctx.createGain();
    depth.gain.value = frequency * 0.004;
    vibrato.connect(depth);
    depth.connect(main.frequency);
    main.connect(out);
    air.connect(airGain);
    airGain.connect(out);
    for (const osc of [main, air, vibrato]) { osc.start(time); osc.stop(time + length + 1.2); }
  }

  private bass(playing: Playing, frequency: number, time: number, length: number): void {
    const out = this.envelope(playing, time, 0.02, length, 0.11, 0.3, 0);
    const osc = this.voice('triangle', frequency, time);
    osc.connect(this.filter(500, out));
    osc.start(time);
    osc.stop(time + length + 0.5);
  }

  private kick(playing: Playing, time: number): void {
    const out = this.envelope(playing, time, 0.004, 0.06, 0.32, 0.15, 0);
    const osc = this.voice('sine', 130, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
    osc.connect(out);
    osc.start(time);
    osc.stop(time + 0.4);
  }

  private hit(playing: Playing, time: number, frequency: number, length: number, peak: number, type: BiquadFilterType): void {
    const { ctx, noise } = this.mixer;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    source.connect(filter);
    filter.connect(this.envelope(playing, time, 0.002, length * 0.4, peak, length, 0.15));
    source.start(time, Math.random());
    source.stop(time + length + 0.2);
  }
}
