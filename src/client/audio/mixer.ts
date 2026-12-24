/** 음악·환경음·효과음이 함께 지나가는 출력단. 울림과 압축으로 소리를 한 공간에 묶는다. */
export interface Mixer {
  readonly ctx: BaseAudioContext;
  readonly music: GainNode;
  readonly ambient: GainNode;
  readonly sfx: GainNode;
  /** 교신 목소리와 불시착 장면. 이미 크기가 맞춰져 있어 효과음의 증폭을 거치지 않는다. */
  readonly story: GainNode;
  /** 여기로 보낸 소리에는 잔향이 붙는다. */
  readonly reverb: GainNode;
  readonly noise: AudioBuffer;
  /** 큰 소리가 날 때 음악을 잠깐 `level`까지 낮췄다 되돌린다. */
  duck(level: number, hold: number): void;
  /** 쓰러지면 음악과 환경음이 물속처럼 먹먹해진다. */
  muffle(on: boolean): void;
}

/** 잡음 버퍼의 길이(초). */
export const NOISE_SECONDS = 6;
/** 효과음이 음악에 묻히지 않게 맞춘 두 갈래의 크기. */
const SFX_TRIM = 3, MUSIC_TRIM = 0.75;
const CLEAR = 18000, MUFFLED = 520;

export function createMixer(ctx: BaseAudioContext): Mixer {
  const out = ctx.createDynamicsCompressor();
  out.threshold.value = -16;
  out.ratio.value = 3.5;
  out.attack.value = 0.005;
  out.release.value = 0.25;
  // 여러 소리가 한꺼번에 터져도 찢어지지 않게 마지막에 한 번 더 막는다.
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -4;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.12;
  out.connect(limiter);
  // 제한기가 스스로 키운 만큼 덜어 낸다.
  const master = ctx.createGain();
  master.gain.value = 0.82;
  limiter.connect(master);
  master.connect(ctx.destination);
  const bus = (): GainNode => { const gain = ctx.createGain(); gain.connect(out); return gain; };

  // 잔향: 점점 어두워지며 사라지는 잡음을 공간의 울림으로 쓴다.
  const seconds = 2.4;
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    let low = 0;
    for (let i = 0; i < data.length; i++) {
      const fade = (1 - i / data.length) ** 2.6;
      low += (Math.random() * 2 - 1 - low) * (0.55 - 0.4 * (i / data.length));
      data[i] = low * fade;
    }
  }
  const convolver = ctx.createConvolver();
  convolver.buffer = impulse;
  const wet = bus();
  wet.gain.value = 0.55;
  const reverb = ctx.createGain();
  reverb.connect(convolver);
  convolver.connect(wet);

  // 짧게 되풀이하면 빗소리에서 도는 티가 나므로 넉넉히 만든다.
  const noise = ctx.createBuffer(1, ctx.sampleRate * NOISE_SECONDS, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  const veil = ctx.createBiquadFilter();
  veil.type = 'lowpass';
  veil.Q.value = 0.5;
  veil.frequency.value = CLEAR;
  veil.connect(out);
  const music = ctx.createGain(), ducked = ctx.createGain(), ambient = ctx.createGain();
  music.connect(ducked);
  ambient.connect(veil);
  const trim = ctx.createGain();
  trim.gain.value = MUSIC_TRIM;
  ducked.connect(trim);
  trim.connect(veil);
  const sfx = ctx.createGain(), louder = bus();
  louder.gain.value = SFX_TRIM;
  sfx.connect(louder);
  let muffled = false;

  return {
    ctx, music, ambient, sfx, story: bus(), reverb, noise,
    duck(level, hold) {
      const now = ctx.currentTime, { gain } = ducked, from = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(from, now);
      gain.setTargetAtTime(Math.min(from, level), now, 0.03);
      gain.setTargetAtTime(1, now + hold, 0.45);
    },
    muffle(on) {
      if (on === muffled) return;
      muffled = on;
      veil.frequency.setTargetAtTime(on ? MUFFLED : CLEAR, ctx.currentTime, on ? 0.15 : 0.5);
    },
  };
}
