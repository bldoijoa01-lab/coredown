import { Instruments, hz } from './instruments';
import type { Mixer } from './mixer';
import { PAUSES, PLAYLISTS, type Drums, type Mood, type Note, type Section, type Song } from './songs';

interface Playing {
  readonly mood: Mood;
  readonly band: Instruments;
  song: Song;
  /** form 안의 위치와 구간 안의 16분음표 위치. */
  part: number;
  step: number;
  time: number;
  take: Take;
}

/** 구간마다 새로 고르는 변주. 같은 구간이 다시 와도 똑같이 들리지 않는다. */
interface Take {
  readonly arp: readonly number[];
  readonly bass: readonly Note[];
  readonly drums: Drums | undefined;
  /** 네 마디짜리 악절: 묻고, 답하고, 다시 묻고, 맺는다. */
  readonly phrase: readonly (readonly Note[])[];
  readonly up: boolean;
}

/** 가락의 음계 칸을 화음 음에서 세어 실제 음높이로 바꾼다. */
export function melodyNote(scale: Song['scale'], chord: readonly number[], register: number, step: number): number {
  let anchor = chord[1]!;
  for (const tone of chord.slice(1)) for (let midi = tone; midi < register + 12; midi += 12) {
    if (Math.abs(midi - register) < Math.abs(anchor - register)) anchor = midi;
  }
  let midi = anchor;
  const [root, steps] = scale;
  for (let left = Math.abs(step); left > 0;) {
    midi += Math.sign(step);
    if (steps.includes((((midi - root) % 12) + 12) % 12)) left--;
  }
  return midi;
}

/** 분위기마다 여러 곡을 돌려 가며 연주한다. 곡은 구간으로 이어지고 구간마다 변주를 새로 고른다. */
export class MusicPlayer {
  /** 전투가 얼마나 거센지(0~1). 북의 두께를 정한다. */
  public intensity = 0.5;
  private current: Playing | null = null;
  private readonly last = new Map<Mood, Song>();
  /** 잠깐 다른 곡으로 넘어갔다 돌아오면 듣던 데서 잇는다. */
  private readonly paused = new Map<Mood, { song: Song; part: number }>();

  constructor(private readonly mixer: Mixer, private readonly random: () => number = Math.random) {}

  public get mood(): Mood | null { return this.current?.mood ?? null; }

  public play(mood: Mood | null): void {
    if (this.mood === mood) return;
    const now = this.mixer.ctx.currentTime;
    const old = this.current;
    const urgent = mood === 'combat' || mood === 'boss' || mood === 'rocket';
    if (old) {
      if (old.mood === 'day' || old.mood === 'night') this.paused.set(old.mood, { song: old.song, part: old.part });
      old.band.fadeOut(urgent ? 0.4 : 1.1);
    }
    this.current = null;
    if (!mood) return;
    const back = this.paused.get(mood);
    this.paused.delete(mood);
    const song = back?.song ?? this.nextSong(mood);
    this.last.set(mood, song);
    const part = back?.part ?? 0;
    const band = new Instruments(this.mixer);
    band.fadeIn(song.level, urgent ? 0.3 : 2.5);
    this.current = { mood, band, song, part, step: 0, time: now + 0.05, take: this.newTake(song) };
  }

  /** `until` 시각까지의 음을 예약한다. */
  public schedule(until: number): void {
    const p = this.current;
    if (!p) return;
    const now = this.mixer.ctx.currentTime;
    // 탭이 쉬었다 돌아오면 밀린 음을 몰아 치지 않는다.
    if (p.time < now - 0.3) p.time = now + 0.05;
    while (p.time < until) {
      this.step(p);
      p.step++;
      p.time += 15 / p.song.bpm;
      if (p.step >= this.section(p).bars * 16) this.nextPart(p);
    }
  }

  private section(p: Playing): Section { return p.song.sections[p.song.form[p.part]!]!; }

  private pick<T>(list: readonly T[]): T { return list[Math.floor(this.random() * list.length)]!; }

  private nextSong(mood: Mood): Song {
    const list = PLAYLISTS[mood];
    const fresh = list.filter((song) => song !== this.last.get(mood));
    return this.pick(fresh.length ? fresh : list);
  }

  private newTake(song: Song): Take {
    const ask = this.pick(song.motifs), end = this.pick(song.motifs);
    const answer = this.random() < 0.5 ? ask : this.pick(song.motifs);
    return {
      arp: this.pick(song.arps), bass: this.pick(song.basses), drums: song.drums.length ? this.pick(song.drums) : undefined,
      phrase: [ask, answer, this.random() < 0.35 ? [] : ask, end], up: this.random() < 0.5,
    };
  }

  private nextPart(p: Playing): void {
    p.step = 0;
    p.part++;
    if (p.part >= p.song.form.length) {
      p.part = 0;
      p.song = this.nextSong(p.mood);
      this.last.set(p.mood, p.song);
      const pause = PAUSES[p.mood];
      if (pause) p.time += pause[0] + this.random() * (pause[1] - pause[0]);
      p.band.setLevel(p.song.level, p.time);
    }
    p.take = this.newTake(p.song);
  }

  private step(p: Playing): void {
    const { band, song, take, time } = p;
    const section = this.section(p);
    const has = (layer: Section['layers'][number]) => section.layers.includes(layer);
    const s = 15 / song.bpm;
    const at = p.step % 16;
    const bar = Math.floor(p.step / 16);
    const chord = section.chords[bar % section.chords.length]!;
    const tones = chord.slice(1);
    const fight = song.drums.length > 0 && p.mood !== 'day';
    const hard = fight ? this.intensity : 0.5;

    if (at === 0) {
      if (has('pad')) tones.forEach((midi, i) => band.pad(hz(midi), time, s * 16, 0.036, i - 1, song.tone));
      if (has('choir')) band.choir(tones.map(hz), time, s * 16, fight ? 0.12 : 0.1);
      if (has('drone') && bar % 4 === 0) band.drone(hz(chord[0]! - (chord[0]! > 38 ? 12 : 0)), time, s * 16 * Math.min(4, section.bars - bar), 0.09);
      if (song.scares && this.random() < song.scares.chance) this.scare(p, chord, s);
      // 구간이 바뀌기 직전에는 끌어당기는 소리로 다음을 예고한다.
      if (fight && bar === section.bars - 1) band.swell(time, s * 16, 0.05);
    }
    if (has('tremolo') && at % 2 === 0) {
      // 한 구간 동안 서서히 커진다.
      const grow = 0.35 + 0.65 * (p.step / (section.bars * 16));
      tones.slice(-2).forEach((midi, i) => band.bow(hz(midi + 12), time, s * 1.7, 0.016 * grow * (at % 4 ? 0.75 : 1), i ? 0.4 : -0.4));
    }
    const plucked = take.arp.indexOf(at);
    if (plucked >= 0) {
      const order = take.up ? plucked + bar : take.arp.length * 2 - plucked + bar;
      const midi = tones[order % tones.length]! + 12;
      // 양쪽을 오가며, 사람이 뜯듯 세기와 때가 조금씩 다르다.
      const side = plucked % 2 ? 0.38 : -0.38;
      if (has('arp')) band.pluck(hz(midi), time + this.random() * 0.012, s * 4, 0.045 * (0.78 + this.random() * 0.34), side);
      // 태엽이 늘어진 오르골처럼 음이 조금씩 처지고 가끔 빠진다.
      if (has('box') && this.random() > 0.12) band.musicBox(hz(midi + 12), time + this.random() * 0.03, 0.085, this.random() < 0.15 ? -45 : -8 - this.random() * 14, side);
    }
    if (has('bell') && at === (bar % 2 ? 8 : 0) && this.random() < 0.6) band.bell(hz(this.pick(tones) + 12), time, 0.028, this.random() - 0.5);
    if (has('bass') || has('grind')) for (const [on, interval, length] of take.bass) if (on === at) {
      if (has('grind')) band.grind(hz(chord[0]! + interval), time, s * length, 0.085 + hard * 0.02);
      else band.bass(hz(chord[0]! + interval), time, s * length);
    }
    if (has('lead') || has('box')) {
      const written = has('lead') ? section.melody?.[bar % section.melody.length] : undefined;
      const phrase = take.phrase[bar % 4]!;
      for (const [on, pitch, length] of written ?? phrase) if (on === at) {
        const midi = written ? pitch : melodyNote(song.scale, chord, song.register, pitch);
        if (has('box')) band.musicBox(hz(midi), time, 0.11, this.random() < 0.12 ? -60 : -10);
        else band.lead(hz(midi), time, s * length, fight ? 0.055 : 0.065, fight);
      }
    }
    if (has('heart') && (at === 0 || at === 3)) band.heart(time, at ? 0.2 : 0.3);
    if (has('tick') && at % 4 === 0) band.tick(time, at % 8 ? 1500 : 1900);
    if (has('drums') && take.drums) {
      const fill = bar === section.bars - 1 && at >= 12;
      if (take.drums.kick.includes(at)) band.kick(time, p.mood === 'day' ? 0.14 : 0.32);
      if (fill || take.drums.snare.includes(at)) band.hit(time, fill ? 900 + at * 90 : 1800, 0.16, fill ? 0.07 : 0.09, 'bandpass');
      if (take.drums.hat.includes(at) && hard > 0.2) band.hit(time, 7000, 0.04, (at % 4 ? 0.022 : 0.036) * (p.mood === 'day' ? 0.6 : 1) * (0.8 + this.random() * 0.3), 'highpass', 0.28);
    }
    if ((has('toms') && [0, 3, 6, 8, 11, 14].includes(at)) || (has('drums') && hard > 0.65 && [10, 13].includes(at))) {
      band.tom(time, at % 8 ? 82 + (at % 3) * 14 : 62, 0.16 + hard * 0.08, at % 8 ? (at % 3 - 1) * 0.4 : 0);
    }
  }

  private scare(p: Playing, chord: readonly number[], s: number): void {
    const time = p.time + this.random() * s * 12;
    const { band } = p;
    switch (this.pick(p.song.scares!.kinds)) {
      case 'bell': band.bell(hz(chord[0]! + (this.random() < 0.5 ? 13 : 18)), time, 0.06, this.random() * 1.4 - 0.7); break;
      case 'screech': band.screech(time, 1.6 + this.random() * 2, 0.02, this.random); break;
      case 'whisper': band.whisper(time, 1.4 + this.random() * 1.6, 0.05, this.random); break;
      case 'swell': band.swell(time, 2.5, 0.05); break;
      case 'drop': band.drop(time, 0.22); break;
      case 'knock': for (let i = 0; i < 3; i++) band.knock(time + i * 0.34, 0.1); break;
    }
  }
}
