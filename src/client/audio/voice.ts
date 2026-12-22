import type { Mixer } from './mixer';

/** 모음별 입 모양(공명 주파수 두 개). */
const VOWELS = {
  a: [900, 1500], eo: [650, 1150], o: [520, 950], u: [380, 850], eu: [420, 1500], i: [330, 2500], e: [520, 2100],
} as const;
type Vowel = keyof typeof VOWELS;
/** 한글 중성 21개 순서에 맞춘 대표 모음. */
const JUNG: readonly Vowel[] = ['a', 'e', 'a', 'e', 'eo', 'e', 'eo', 'e', 'o', 'a', 'e', 'e', 'o', 'u', 'eo', 'e', 'i', 'u', 'eu', 'i', 'i'];

/** 읽는 글자의 모음. 띄어쓰기와 문장 부호는 말하지 않는다(null). */
export function vowelOf(char: string): Vowel | null {
  const code = char.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return JUNG[Math.floor((code - 0xac00) / 28) % 21]!;
  if (!/[a-z0-9]/i.test(char)) return null;
  return (['a', 'e', 'i', 'o', 'u'] as const)[code % 5]!;
}

/** 무전기 너머에서 옹알거리는 한 음절. 알아들을 수 없는 관제사의 말소리다. */
export function syllable(mixer: Mixer, out: AudioNode, time: number, vowel: Vowel, level: number): void {
  const { ctx } = mixer;
  const length = 0.075 + Math.random() * 0.035;
  const pitch = 330 * 2 ** ((Math.floor(Math.random() * 7) - 2) / 12);
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(pitch * (0.9 + Math.random() * 0.2), time);
  // 음절 끝이 올라가거나 내려가며 말투가 생긴다.
  osc.frequency.exponentialRampToValueAtTime(pitch * (Math.random() > 0.5 ? 1.18 : 0.88), time + length);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), time + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0002, time + length);
  const from = VOWELS[(['o', 'u', 'eu', 'e'] as const)[Math.floor(Math.random() * 4)]!];
  for (const [i, target] of VOWELS[vowel].entries()) {
    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.Q.value = 7;
    formant.frequency.setValueAtTime(from[i]! * 1.15, time);
    formant.frequency.linearRampToValueAtTime(target * 1.15, time + length * 0.5);
    osc.connect(formant);
    formant.connect(gain);
  }
  gain.connect(out);
  osc.start(time);
  osc.stop(time + length + 0.03);
}
