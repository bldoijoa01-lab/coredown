/** 음악·환경음·효과음이 함께 지나가는 출력단. 울림과 압축으로 소리를 한 공간에 묶는다. */
export interface Mixer {
  readonly ctx: BaseAudioContext;
  readonly music: GainNode;
  readonly ambient: GainNode;
  readonly sfx: GainNode;
  /** 여기로 보낸 소리에는 잔향이 붙는다. */
  readonly reverb: GainNode;
  readonly noise: AudioBuffer;
}

export function createMixer(ctx: BaseAudioContext): Mixer {
  const out = ctx.createDynamicsCompressor();
  out.threshold.value = -16;
  out.ratio.value = 3.5;
  out.attack.value = 0.005;
  out.release.value = 0.25;
  out.connect(ctx.destination);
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

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  return { ctx, music: bus(), ambient: bus(), sfx: bus(), reverb, noise };
}
