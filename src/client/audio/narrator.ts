/** 말하는 이. 같은 음성이라도 높이와 빠르기를 달리해 구별한다. */
export type Speaker = 'story' | 'dodam' | 'crew';
const TONE: Record<Speaker, { readonly pitch: number; readonly rate: number }> = {
  story: { pitch: 0.78, rate: 0.9 }, dodam: { pitch: 1.18, rate: 1.08 }, crew: { pitch: 0.95, rate: 1.15 },
};
/** 또렷한 음성일수록 앞에 오게 하는 낱말. */
const BETTER = [/natural|neural|premium|enhanced|향상/i, /google|siri/i, /online/i];

interface Voice { readonly name: string; readonly lang: string }
/** 한국어 음성을 좋은 것부터 고른다. 없으면 빈 배열이고, 그때는 자막만 나온다. */
export function koreanVoices<T extends Voice>(voices: readonly T[]): T[] {
  const rank = (v: T): number => { const k = BETTER.findIndex((r) => r.test(v.name)); return k < 0 ? BETTER.length : k; };
  return voices.filter((v) => /^ko\b/i.test(v.lang.replace('_', '-'))).sort((a, b) => rank(a) - rank(b));
}

/** 읽을 글: 기호와 화면 조작을 시키는 문장을 뺀다. 조작 안내까지 읽으면 이야기가 깨진다. */
export function spoken(text: string): string {
  const parts = text.match(/[^.?!…]+[.?!…”]*|…+/g) ?? [], at = parts.findIndex((s) => /WASD|클릭|눌러|조이스틱|C를|누르면|가방의/.test(s));
  return (at < 0 ? parts : parts.slice(0, at)).join('').replace(/치직/g, '').replace(/[“”‘’"'—]/g, ' ').replace(/…+/g, ', ').replace(/^[\s,.]+/, '').replace(/\s+/g, ' ').trim();
}

/** 이야기를 소리 내어 읽는다. 브라우저에 든 음성을 쓰므로 파일을 받지 않는다. */
export class Narrator {
  public enabled = true;
  public volume = 1;
  private readonly synth: SpeechSynthesis | null = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined' ? window.speechSynthesis : null;
  private voices: SpeechSynthesisVoice[] = [];
  /** 읽는 동안 붙들어 둔다. 놓치면 크롬이 끝났다고 알려 주지 않는다. */
  private readonly queue = new Set<SpeechSynthesisUtterance>();
  private woken = false;

  constructor() {
    const load = (): void => { this.voices = koreanVoices(this.synth?.getVoices() ?? []); };
    load();
    this.synth?.addEventListener?.('voiceschanged', load);
  }

  public get speaking(): boolean { return this.queue.size > 0; }

  /** 아이폰은 손을 댄 순간에 한 번 말해야 그 뒤로도 말할 수 있다. */
  public unlock(): void {
    if (this.woken || !this.synth) return;
    this.woken = true;
    const hush = new SpeechSynthesisUtterance(' '); hush.volume = 0;
    try { this.synth.speak(hush); } catch { /* 음성이 없으면 자막만 보인다. */ }
  }

  /** 앞말이 있으면 이어서 읽는다. `fresh`면 앞말을 끊는다. `lift`는 사람마다 다른 목소리 높이다. */
  public say(text: string, who: Speaker = 'story', fresh = false, lift = 0): void {
    if (fresh) this.stop();
    const words = spoken(text);
    if (!this.synth || !this.enabled || this.volume <= 0 || !words || !this.voices.length || document.hidden) return;
    const line = new SpeechSynthesisUtterance(words), done = (): void => { this.queue.delete(line); clearTimeout(limit); };
    // 음성이 여럿이면 도담과 나레이션을 다른 목소리로 읽는다.
    line.voice = (who === 'story' ? this.voices[0] : this.voices[1] ?? this.voices[0])!;
    line.lang = line.voice.lang; line.volume = Math.min(1, this.volume); line.rate = TONE[who].rate; line.pitch = TONE[who].pitch + lift;
    line.onend = line.onerror = done;
    const limit = window.setTimeout(done, 4000 + words.length * 400);
    this.queue.add(line);
    try { this.synth.speak(line); } catch { done(); }
  }

  public stop(): void { this.queue.clear(); try { this.synth?.cancel(); } catch { /* 이미 멎었다. */ } }
}
