import { CABIN, CABIN_THINGS, CARS, carAt, getItemDefinition, type CabinThing, type GameSimulation } from '../../core';
import type { Cast } from '../audio/narrator';
import { getItemIconUrl } from './pixelUiSprites';

/** 구조선에서 듣고 보는 말. 처음에는 차례로, 다 들은 뒤에는 `again`만 보인다. `take`는 물건을 막 건네받았을 때다. */
const WORDS: Record<string, { readonly lines: readonly string[]; readonly again: string; readonly take?: string }> = {
  duri: { lines: ['이 짐의 절반은 그 다섯 사람 거야. 돌아오면 돌려주려고 실었지.', '……돌아오면 말이야.', '저 빨간 상자는 비상 꾸러미야. 끈이라도 챙겨 가.'], again: '문 옆 짐은 건드리지 마. 겨우 묶어 놨어.' },
  relic: { lines: ['낡은 수첩이 펼쳐져 있다. “다섯 명 모두 살았다. 세 번 세었다.”', '그 밑에 다른 글씨로 작게 적혀 있다. “왜 세 번이나?”'], again: '“다섯 명 모두 살았다. 세 번 세었다.”' },
  supply: { lines: [], take: '질긴 끈을 챙겼다. 내려가면 쓸 데가 있을 것 같다.', again: '쓸 만한 끈은 다 챙겼다.' },
  harin: { lines: ['깼어? 하루 내내 자더라.', '난 돌을 보러 가. 저 별에는 스스로 빛나는 돌이 있대.', '무서우면 창밖을 봐. 여기서 보면 그냥 예쁜 별이야.'], again: '내려가면 빛나는 돌부터 찾을 거야.' },
  view: { lines: ['푸른 행성이 창을 채우고 있다.', '밤인 쪽에서 작은 불빛이 깜빡인다. 셋, 하나, 셋. ……번개일까?'], again: '셋, 하나, 셋. 아직도 깜빡인다.' },
  maru: { lines: ['너도 들었어? 그 마지막 교신.', '끊기기 직전에 난 그 소리, 뭐였는지 아무도 말을 안 해 줘.'], again: '……아니야. 괜찮아. 그냥 좀 추워서 그래.' },
  bori: { lines: ['내려가면 한동안 따뜻한 밥은 없어. 이거 가져가.', '먹으면 다친 데가 나아. 아끼다 썩히지 말고.'], again: '빵은 챙겼지? 밥을 먹어야 일도 하는 거야.', take: '또 왔어? 자, 이거 가져가.' },
  kettle: { lines: [], again: '따뜻한 차를 마셨다. 손끝이 조금 풀린다.' },
  kang: { lines: ['얼굴부터 익혀 둬. 내려가면 서로밖에 없어.', '그다음엔 위쪽 장비함 넷을 하나씩 열어 봐. 챙길 건 하나야.', '앞에서 싸울 사람, 만들 사람, 지을 사람, 캐 올 사람. 넷 다 있어야 버텨.', '맡은 일은 못 바꿔. 그래도 다른 일은 나중에 배우면 돼.'], again: '고르면 곧 내려간다. 더 둘러볼 거면 지금 둘러봐.' },
  radio: { lines: ['“……치직…… 여기는 첫 개척단……”', '가쁜 숨소리. 그 뒤에서 뭔가가 쇠를 두드린다. 셋, 하나, 셋.', '교신은 거기서 끊겼다.'], again: '다시 틀어도 똑같다. 숨소리, 셋, 하나, 셋. 그리고 끊긴다.' },
  helm: { lines: ['살짝 당겼더니 배가 휘청했다!', '나래: “야! 그거 건드리지 마!”'], again: '배가 또 휘청했다. 나래가 째려본다.' },
  'dodam-meet': { lines: ['진짜 왔네. ……나, 관제실 문을 열었을 뿐이야. 그런데 여기였어.', '하룻밤인 줄 알았는데, 달력이 다 넘어가 있더라.', '나가자. 더 있으면 나도 세게 될 것 같아.'], again: '……뒤는 안 볼래. 네 등만 보고 갈게.' },
  'dodam-walk': { lines: [], again: '바로 뒤에 있어. 너무 빨리 가지만 마.' },
  'dodam-home': { lines: ['여기가 네가 지은 기지구나. 무전으로 듣던 것보다 훨씬 좋다.', '낮에는 내가 다친 벽을 손볼게. 가만히 있으면 자꾸 세게 되거든.'], again: '밤에 누가 문을 두드리면, 열지 말고 먼저 세어 봐.' },
  narae: { lines: ['조종실은 처음이지? 저 아래가 우리가 갈 곳이야.', '한 바퀴만 더 돌면 내려간다. 맡을 일은 정했어?'], again: '장비칸은 바로 왼쪽 칸이야. 맡을 일부터 정하고 와.' },
};
/** 인사를 마치기 전의 장비함. */
const LOCKED = { lines: [], again: '아직 잠겨 있다. 함께 탄 사람 두 명과 먼저 인사를 나누자.' };
/** 그 말을 누가 하는지와 읽을 글. 물건 앞에서는 나레이션이 읽고, 따온 말은 그 사람의 목소리로 들린다. */
function castLine(id: string, line: string): { readonly who: Cast; readonly text: string } {
  if (id.startsWith('dodam')) return { who: 'dodam', text: line };
  if (CABIN_THINGS.find((thing) => thing.id === id)?.person) return { who: id as Cast, text: line };
  if (line.startsWith('나래:')) return { who: 'narae', text: line.slice(3) };
  return { who: id === 'radio' && line.startsWith('“') ? 'lost' : 'story', text: line };
}
/** 구조선에서 들을 수 있는 모든 말. */
export const cabinLines = (): { readonly who: Cast; readonly text: string }[] =>
  Object.entries(WORDS).flatMap(([id, words]) => [...words.lines, words.again, ...(words.take ? [words.take] : [])].map((line) => castLine(id, line)));
export const cabinWords = (id: string): (typeof WORDS)[string] | undefined => id.startsWith('locker') ? LOCKED : WORDS[id];

/** 이만큼 멀어지면 말이 끊긴다(칸). */
const CHARS_PER_SEC = 30, CAR_SEC = 2.4, FAR = 5;

/** 구조선의 말풍선과 칸 이름표. 말풍선은 말한 사람 머리 위에 뜬다. */
export class CabinTalk {
  private readonly bubble = document.createElement('div');
  private readonly plate = document.createElement('div');
  private readonly heard = new Set<string>();
  private thing: CabinThing | null = null;
  private lines: readonly string[] = [];
  private at = 0;
  private shown = 0;
  private car = '';
  private carLeft = 0;

  constructor(parent: HTMLElement, private readonly on: { char(char: string): void; open(id: string): void; line(text: string, who: Cast): void }) {
    this.bubble.className = 'cabin-talk'; this.bubble.hidden = true; this.bubble.setAttribute('role', 'status');
    this.plate.className = 'cabin-car'; this.plate.hidden = true;
    parent.append(this.bubble, this.plate);
  }

  public get isOpen(): boolean { return !!this.thing; }
  public close(): void { if (this.thing) this.on.line('', 'story'); this.thing = null; this.bubble.hidden = true; }
  private speak(): void { const line = this.lines[this.at]; if (line && this.thing) { const { who, text } = castLine(this.thing.id, line); this.on.line(text, who); } }

  /** 누를 때마다: 글자가 찍히는 중이면 다 보이고, 아니면 다음 말로 넘어간다. */
  public next(): void {
    const line = this.lines[this.at] ?? '';
    if (this.shown < line.length) this.shown = line.length;
    else if (++this.at >= this.lines.length) { this.close(); return; } else { this.shown = 0; this.speak(); }
    this.draw();
  }

  public open(sim: GameSimulation, thing: CabinThing): void {
    if (this.thing?.id === thing.id) { this.next(); return; }
    const words = cabinWords(thing.id);
    if (!words) return;
    const lack = !!thing.gift && sim.player.inventory.countOf(thing.gift.id) < thing.gift.count, first = !this.heard.has(thing.id) && words.lines.length > 0;
    this.heard.add(thing.id);
    this.thing = thing; this.at = 0; this.shown = 0;
    this.lines = first ? words.lines : [lack && words.take ? words.take : words.again];
    this.bubble.dataset.gift = lack ? String(thing.gift!.id) : '';
    this.bubble.classList.toggle('lost', thing.id === 'radio');
    this.on.open(thing.id);
    this.speak();
    this.draw();
  }

  public update(dt: number, sim: GameSimulation, quiet: boolean): void {
    const inside = sim.inCabin() && !sim.cabinFalling();
    if (!inside) {
      this.plate.hidden = true; this.car = '';
      for (const id of this.heard) if (!id.startsWith('dodam')) this.heard.delete(id);
      // 기지 밖에서 말을 거는 사람은 도담뿐이고, 걸어 다닌다.
      const body = sim.nights?.dodam?.body;
      if (!this.thing?.id.startsWith('dodam') || !body || sim.player.layer !== 0) { this.close(); return; }
      this.thing = { ...this.thing, x: body.x - 0.5, dy: body.y - 0.5 - CABIN.y };
      this.type(dt, sim, quiet);
      return;
    }
    const car = carAt(sim.player.x);
    if (car && car.id !== this.car) {
      const first = !this.car;
      this.car = car.id; this.carLeft = CAR_SEC;
      this.plate.replaceChildren(Object.assign(document.createElement('small'), { textContent: `${CARS.indexOf(car) + 1}호차` }), car.name);
      this.plate.classList.toggle('first', first);
    }
    this.carLeft -= dt;
    this.plate.hidden = quiet || this.carLeft <= 0;
    this.type(dt, sim, quiet);
  }

  private type(dt: number, sim: GameSimulation, quiet: boolean): void {
    const { thing } = this;
    if (!thing) return;
    if (quiet || Math.hypot(thing.x + 0.5 - sim.player.x, CABIN.y + thing.dy + 0.5 - sim.player.y) > FAR) { this.close(); return; }
    const line = this.lines[this.at] ?? '', before = Math.floor(this.shown);
    if (before >= line.length) return;
    this.shown = Math.min(line.length, this.shown + dt * CHARS_PER_SEC);
    if (Math.floor(this.shown) > before) { if ((thing.person || thing.id.startsWith('dodam')) && Math.floor(this.shown) % 2) this.on.char(line[before] ?? ''); this.draw(); }
  }

  /** `project`는 땅의 자리를 화면의 자리로 바꾼다. */
  public place(project: ((x: number, y: number) => { x: number; y: number }) | null): void {
    this.bubble.hidden = !this.thing || !project;
    if (this.bubble.hidden || !this.thing) return;
    const at = project!(this.thing.x + 0.5, CABIN.y + this.thing.dy), half = this.bubble.offsetWidth / 2 + 12, view = this.bubble.parentElement!.clientWidth;
    // 위에 자리가 모자란 낮은 화면에서는 얼굴을 가리지 않게 옆으로 비킨다.
    const tall = this.bubble.offsetHeight, beside = at.y - 10 < tall + 12, side = at.x + half * 2 + 20 < view ? 1 : -1, x = beside ? at.x + side * (half + 14) : at.x;
    this.bubble.classList.toggle('beside', beside);
    this.bubble.style.left = `${Math.round(Math.max(half, Math.min(view - half, x)))}px`;
    this.bubble.style.top = `${Math.round(beside ? Math.max(tall + 12, at.y + 20) : at.y - 10)}px`;
  }

  private draw(): void {
    const { thing } = this;
    if (!thing) return;
    const line = this.lines[this.at] ?? '', done = this.shown >= line.length, el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), { className, textContent: text });
    const text = el('p', '', line.slice(0, Math.floor(this.shown))); text.append(el('span', 'rest', line.slice(Math.floor(this.shown))));
    const parts: HTMLElement[] = [el('b', '', thing.name), text];
    if (thing.gift && this.bubble.dataset.gift && this.at === 0) {
      const chip = el('span', 'got'), icon = el('img', ''); icon.src = getItemIconUrl(thing.gift.id); icon.alt = '';
      chip.append(icon, `${getItemDefinition(thing.gift.id).displayName} ${thing.gift.count}개`); parts.push(chip);
    }
    parts.push(el('i', done ? 'more on' : 'more', this.at < this.lines.length - 1 ? '▸' : '✕'));
    this.bubble.replaceChildren(...parts);
    this.bubble.hidden = false;
  }
}
