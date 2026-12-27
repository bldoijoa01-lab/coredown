/// <reference types="vite/client" />
/** 말하는 이. 사람마다 목소리가 다르다. `lost`는 실종된 첫 개척단의 교신이다. */
export type Cast = 'story' | 'dodam' | 'lost' | 'ai' | 'narae' | 'harin' | 'maru' | 'bori' | 'kang' | 'duri' | 'anchor';

/** 장면의 대사에 적힌 이름으로 말하는 이를 찾는다. 이름이 없으면 나레이션이다. */
export function castOf(who: string): Cast {
  const names: readonly (readonly [string, Cast])[] = [['도담', 'dodam'], ['나래', 'narae'], ['하린', 'harin'], ['교신', 'lost'], ['뉴스', 'anchor'], ['AI', 'ai']];
  return names.find(([name]) => who.includes(name))?.[1] ?? 'story';
}

/** 읽을 글: 기호와 화면 조작을 시키는 문장을 뺀다. 조작 안내까지 읽으면 이야기가 깨진다. */
export function spoken(text: string): string {
  const parts = text.match(/[^.?!…]+[.?!…”]*|…+/g) ?? [], at = parts.findIndex((s) => /WASD|클릭|눌러|조이스틱|C를|누르면|가방의/.test(s));
  return (at < 0 ? parts : parts.slice(0, at)).join('').replace(/치직/g, '').replace(/[“”‘’"']/g, '').replace(/—/g, ' ').replace(/…+/g, ', ')
    .replace(/,\s*(?=[,.?!])/g, '').replace(/([.?!])\s*,/g, '$1 ').replace(/^[\s,.]+|[\s,]+$/g, '').replace(/\s+/g, ' ').trim();
}

/** 녹음 파일의 이름. 말하는 이와 글로 정하므로, 글을 바꾸면 다시 녹음하기 전까지 자막만 나온다. */
export function voiceId(who: Cast, text: string): string {
  let hash = 0xcbf29ce484222325n;
  for (const char of spoken(text)) hash = BigInt.asUintN(64, (hash ^ BigInt(char.codePointAt(0)!)) * 0x100000001b3n);
  return `${who}-${hash.toString(36)}`;
}

const FILES = import.meta.glob<string>('./voices/*.mp3', { eager: true, query: '?url', import: 'default' });
const CLIPS = new Map(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -4), url]));

/** 녹음한 대사를 차례로 들려준다. 녹음이 없는 말은 자막만 나온다. */
export class Narrator {
  public enabled = true;
  private level = 1;
  private readonly loaded = new Map<string, Promise<AudioBuffer | null>>();
  private queue: Promise<void> = Promise.resolve();
  /** 끊을 때마다 오른다. 앞서 줄 세운 말은 이 수가 다르면 버린다. */
  private turn = 0;
  private waiting = 0;
  private last: Cast = 'story';
  private playing: { readonly source: AudioBufferSourceNode; readonly gain: GainNode } | null = null;

  constructor(private readonly audio: () => AudioContext | null) {}

  public get speaking(): boolean { return this.waiting > 0; }
  /** 지금 말하는 이. 조용하면 null. */
  public get voice(): Cast | null { return this.waiting > 0 ? this.last : null; }
  public set volume(value: number) {
    this.level = Math.min(1, Math.max(0, value));
    if (this.playing) this.playing.gain.gain.value = this.level;
  }

  /** 곧 할 말을 미리 받아 둔다. 장면의 말이 늦게 나오지 않는다. */
  public prepare(lines: readonly { readonly text: string; readonly who: Cast }[]): void {
    if (this.enabled) for (const { text, who } of lines) void this.load(voiceId(who, text));
  }

  /** 앞말이 있으면 이어서 말한다. `fresh`면 앞말을 끊는다. */
  public say(text: string, who: Cast = 'story', fresh = false): void {
    if (fresh) this.stop();
    const id = voiceId(who, text);
    if (!this.enabled || this.level <= 0 || !CLIPS.has(id) || document.hidden) return;
    const turn = this.turn;
    this.waiting++; this.last = who;
    this.queue = this.queue.then(async () => {
      const clip = turn === this.turn ? await this.load(id) : null;
      if (clip && turn === this.turn) await this.play(clip);
    }).catch(() => {}).finally(() => { if (turn === this.turn) this.waiting--; });
  }

  /** 하던 말을 멈춘다. 뚝 끊기지 않게 `fade`초 동안 줄인다. */
  public stop(fade = 0.15): void {
    this.turn++; this.waiting = 0; this.queue = Promise.resolve();
    const now = this.playing, at = this.audio()?.currentTime ?? 0;
    this.playing = null;
    if (!now) return;
    now.gain.gain.setTargetAtTime(0, at, fade / 3);
    try { now.source.stop(at + fade); } catch { /* 이미 멎었다. */ }
  }

  private load(id: string): Promise<AudioBuffer | null> {
    const url = CLIPS.get(id), ctx = this.audio();
    if (!url || !ctx) return Promise.resolve(null);
    let clip = this.loaded.get(id);
    if (!clip) {
      clip = fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((data) => ctx.decodeAudioData(data))
        .catch(() => { this.loaded.delete(id); return null; });
      this.loaded.set(id, clip);
    }
    return clip;
  }

  private play(clip: AudioBuffer): Promise<void> {
    const ctx = this.audio();
    if (!ctx || ctx.state !== 'running') return Promise.resolve();
    return new Promise((done) => {
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = clip; gain.gain.value = this.level;
      source.connect(gain).connect(ctx.destination);
      const now = { source, gain };
      this.playing = now;
      source.onended = () => { gain.disconnect(); if (this.playing === now) this.playing = null; done(); };
      source.start();
    });
  }
}
