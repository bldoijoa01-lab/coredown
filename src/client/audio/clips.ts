/// <reference types="vite/client" />
import type { ClipName } from './clipScript';

const FILES = import.meta.glob<string>('./clips/*.mp3', { eager: true, query: '?url&no-inline', import: 'default' });
const URLS = new Map<string, string[]>();
for (const [path, url] of Object.entries(FILES)) {
  const name = path.slice(path.lastIndexOf('/') + 1).split('.')[0]!;
  URLS.set(name, [...(URLS.get(name) ?? []), url]);
}
/** 시작 장면의 것부터 받는다. */
const FIRST: readonly ClipName[] = ['rocket', 'cheer', 'walk', 'door', 'alarm', 'fall', 'tear', 'crash', 'step-stone', 'step-grass', 'mine-wood', 'mine-stone', 'mine-leaf', 'swing', 'hit'];
const AT_ONCE = 4;

/** 녹음한 효과음. 아직 받지 못했거나 받을 수 없으면 `pick`이 null이고, 부른 쪽이 코드로 만든 소리를 낸다. */
export class Clips {
  private readonly ready = new Map<string, AudioBuffer[]>();
  private readonly last = new Map<string, number>();

  constructor(private readonly ctx: BaseAudioContext) {}

  /** 몇 개씩 나누어 모두 받아 둔다. */
  public async warm(): Promise<void> {
    const names = [...new Set<string>([...FIRST, ...URLS.keys()])];
    const queue = names.flatMap((name) => (URLS.get(name) ?? []).map((url) => ({ name, url })));
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        try {
          const reply = await fetch(next.url);
          if (!reply.ok) continue;
          const raw = await this.ctx.decodeAudioData(await reply.arrayBuffer());
          this.ready.set(next.name, [...(this.ready.get(next.name) ?? []), next.name.endsWith('-loop') ? seamless(this.ctx, raw) : raw]);
        } catch { /* 이 소리만 코드로 만든 것을 쓴다. */ }
      }
    }));
  }

  /** 같은 소리의 여러 녹음 가운데 방금 튼 것이 아닌 하나. */
  public pick(name: ClipName): AudioBuffer | null {
    const all = this.ready.get(name);
    if (!all?.length) return null;
    const before = this.last.get(name) ?? -1;
    let at = Math.floor(Math.random() * all.length);
    if (at === before) at = (at + 1) % all.length;
    this.last.set(name, at);
    return all[at]!;
  }
}

/** 끝을 앞머리와 겹쳐 이음매 없이 되풀이되게 한다. 압축 파일의 앞뒤에 생기는 빈틈은 잘라 낸다. */
export function seamless(ctx: BaseAudioContext, raw: AudioBuffer): AudioBuffer {
  const rate = raw.sampleRate, trim = Math.floor(rate * 0.1), blend = Math.floor(rate * 0.6), length = raw.length - trim * 2 - blend;
  if (length <= blend) return raw;
  const from = raw.getChannelData(0), out = ctx.createBuffer(1, length, rate), to = out.getChannelData(0);
  for (let i = 0; i < length; i++) {
    const t = i / blend;
    to[i] = t >= 1 ? from[trim + i]! : from[trim + i]! * Math.sin(t * Math.PI / 2) + from[trim + length + i]! * Math.cos(t * Math.PI / 2);
  }
  return out;
}
