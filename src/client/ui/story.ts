import { CABIN, LESSON, carAt, type GameSimulation } from '../../core';

/** 플레이하는 동안 한 번씩 흐르는 나레이션. 지난 일을 돌아보는 '나'의 목소리다. */
export const STORY: Record<string, string> = {
  cargo: '주인 잃은 짐이 가득했다. 아무도 그 이름을 입에 올리지 않았다.',
  galley: '식당칸에서는 빵 냄새가 났다. 한동안 마지막이 될, 따뜻한 밥이었다.',
  gear: '장비함은 넷이었다. 하나를 고르면, 그게 저 땅에서 내가 할 일이 된다.',
  bridge: '창 가득 그 별이 있었다. 아름다워서, 더 무서웠다.',
  fell: '눈을 떴을 때, 지붕 대신 나뭇잎이 보였다. 기계는 전부 죽었고, 남은 건 두 손뿐이었다.',
  foe: '풀숲이 조용해졌다. 무언가 이쪽을 보고 있었다.',
  hunted: '숨을 고르고서야 알았다. 이 땅에서는, 나도 사냥감이었다.',
  base: '빛이 켜졌다. 그날부터 이곳이 우리의 집이었다.',
  home: '그날 우리는 한 명이 늘었다. 몇 번을 세어도, 한 명이.',
  signal: '끊긴 줄 알았던 교신기가 깜빡였다. 셋, 하나, 셋.',
  room: '숲 한가운데에, 우리가 떠나온 관제실이 서 있었다.',
  lost: '그날부터 교신기에서는 잡음만 흘러나왔다. 남은 건, 도담이 미리 적어 둔 메모뿐이었다.',
};

/** 지금 어울리는 나레이션의 이름. 없으면 null. */
export function storyCue(sim: GameSimulation): string | null {
  const { player } = sim;
  if (!player.isAlive) return null;
  if (sim.inCabin()) {
    if (sim.cabinFalling()) return null;
    const car = carAt(player.x)?.id;
    return car && car !== 'seats' && Math.abs(player.y - CABIN.y) < CABIN.HALF_H ? car : null;
  }
  const step = sim.lessonOf();
  if (player.layer > 0) return null;
  if (step) return step === 'spear' ? 'fell' : step === 'foe' ? 'foe' : null;
  if (!sim.hasShipBase && sim.lessonProgress() >= LESSON.DONE) return 'hunted';
  return sim.hasShipBase && (sim.nights?.night ?? 1) <= 1 && !sim.isNight() ? 'base' : null;
}

/** 화면 위쪽에 잠깐 떠오르는 나레이션 자막. 조작을 막지 않는다. */
export class StoryLine {
  private readonly el = document.createElement('p');
  private readonly told = new Set<string>();
  /** 자막이 사라질 때와 다음 말을 꺼낼 때(ms). 느린 기기에서도 목소리와 맞게 실제 시간으로 잰다. */
  private until = 0;
  private from = 0;
  private cue: string | null = null;
  private first = true;

  constructor(root: HTMLElement, private readonly say: (text: string) => void) {
    this.el.className = 'story-line'; this.el.setAttribute('role', 'status');
    root.append(this.el);
  }

  /** 새 월드로 들어갈 때. 이미 켜진 기지에 돌아온 사람에게는 켜던 날의 말을 하지 않는다. */
  public reset(): void { this.told.clear(); this.until = 0; this.cue = null; this.first = true; this.el.classList.remove('on'); }

  /** 할 말이 남았거나 하는 중이다. 도담은 그동안 기다린다. */
  public get telling(): boolean { return performance.now() < this.until || (this.cue !== null && !this.told.has(this.cue)); }

  /** 장면이 시키는 말 하나. 때를 따지지 않고 바로 한다. */
  public tell(cue: string): void { if (this.told.has(cue)) return; this.told.add(cue); this.speak(STORY[cue]!); }

  /** 장면에서 이미 들려준 말은 다시 하지 않는다. */
  public skip(cue: string): void { this.told.add(cue); }

  /** 하던 말을 접는다. */
  public hush(): void { this.until = 0; if (this.cue) this.told.add(this.cue); }

  /** `quiet`이면 기다린다(장면이 나오거나 창이 열렸을 때). `talking`은 누군가 말하는 중인지다. */
  public update(sim: GameSimulation | null, quiet: boolean, talking = false): void {
    if (!sim) { if (!this.first) this.reset(); return; }
    const now = performance.now(), showing = now < this.until && !quiet;
    this.el.classList.toggle('on', showing);
    const cue = storyCue(sim);
    // 앞 장면을 겪지 않고 바로 이 자리에 온 사람에게는 하지 않는다.
    if (this.first) { this.first = false; if (cue && !sim.inCabin()) this.told.add(cue); }
    if (cue === 'hunted' && this.cue !== cue && this.cue !== 'foe') this.told.add(cue);
    if (cue !== this.cue) {
      // 말이 끝나기 전에 다음으로 넘어간 사람에게는 지난 일을 늘어놓지 않는다. 바로 도담이 받는다.
      if (cue && !sim.inCabin() && (showing || talking)) { this.told.add(cue); this.until = 0; }
      this.cue = cue; this.from = now + (sim.inCabin() ? 2700 : 700);
    }
    if (!cue || this.told.has(cue) || quiet || showing || now < this.from) return;
    this.told.add(cue);
    this.speak(STORY[cue]!);
  }

  private speak(text: string): void {
    this.el.textContent = text; this.el.classList.add('on'); this.until = performance.now() + 2400 + text.length * 130;
    this.say(text);
  }
}
