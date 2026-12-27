/** 직업 고르기: 스킬 12분류마다 직업이 하나씩 있다. 고르면 바꿀 수 없어 한 번 더 확인한다. */
import { CATS, CAT_IDS, JOB_LEVEL, LOCKER_CATS, TRAINING, nodesOf, type CatId, type GameSimulation } from '../../core';

/** 받침 없이 끝나는 말인지(‘으로’와 ‘로’를 가른다). */
const endsOpen = (word: string): boolean => [0, 8].includes((word.charCodeAt(word.length - 1) - 0xac00) % 28);
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] =>
  Object.assign(document.createElement(tag), { className, textContent: text });
/** 할 일이 없는 채로 이만큼 지나면 창을 띄운다. 착륙 연출이나 싸움과 겹치지 않게 한다. */
const WAIT_MS = 3000;

/** 구조선 장비함에 적힌 말(왼쪽 장비함부터). 첫 개척단의 자리를 잇는다. */
export const LOCKERS: readonly { readonly name: string; readonly words: string }[] = [
  { name: '전투 장비함', words: '긁힌 갑옷과 훈련용 창이 들어 있어요. 첫 개척단에서는 대장 한서가 늘 앞에 섰어요.' },
  { name: '공구 장비함', words: '손때 묻은 망치와 공구 가방이 들어 있어요. 첫 개척단에서는 정비공 미르가 뭐든 고쳤어요.' },
  { name: '기지 장비함', words: '안전모와 벽돌 견본, 작은 냄비가 들어 있어요. 첫 개척단에서는 통신사 윤이 송신탑을 세웠어요.' },
  { name: '탐사 장비함', words: '채집 가방과 말린 풀이 들어 있어요. 첫 개척단에서는 지질학자 타오가 길을 찾았어요.' },
];

export class JobPanel {
  private readonly root = document.createElement('section');
  private world: unknown = null;
  private asked = false;
  private readyAt = 0;
  private picked: CatId | null = null;
  /** 구조선에서 연 장비함. 그때는 그 안의 직업만 보여 준다. */
  private locker: number | null = null;

  constructor(parent: HTMLElement, private readonly on: { choose(job: CatId): void; beforeOpen(): void }) {
    this.root.className = 'job-panel';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '직업 고르기');
    parent.append(this.root);
  }

  /** 이 월드에서 이미 한 번 띄웠는지. ‘나중에’를 누르면 더 조르지 않는다. */
  public get wasAsked(): boolean { return this.asked; }
  public get isOpen(): boolean { return !this.root.hidden; }
  public close(): void { this.root.hidden = true; }
  public open(sim: GameSimulation, locker: number | null = null): void {
    // beforeOpen이 화면을 다시 그리므로 먼저 적어 둬야 되풀이해 열지 않는다.
    this.asked = true;
    this.readyAt = 0;
    this.on.beforeOpen();
    this.locker = locker;
    this.picked = null;
    this.root.hidden = false;
    this.draw(sim);
  }

  public update(sim: GameSimulation, busy: boolean): void {
    if (this.world !== sim.world) { this.world = sim.world; this.asked = false; this.readyAt = 0; this.close(); }
    if (!sim.player.isAlive || !sim.nights || sim.jobOf()) { this.close(); return; }
    // 처음 온 사람은 구조선의 장비함을 열어 고른다. 저절로 뜨는 것은 직업이 생기기 전부터 있던 사람뿐이다.
    if (sim.inCabin()) return;
    if ((this.asked && sim.player.layer <= 0) || this.isOpen) return;
    if (busy) { this.readyAt = 0; return; }
    this.readyAt ||= performance.now() + (sim.player.layer > 0 ? WAIT_MS / 3 : WAIT_MS);
    if (performance.now() >= this.readyAt) this.open(sim);
  }

  /** 창이 떠 있는 동안 화면이 다가가 비출 곳: 연 장비함, 배 밖에서는 나. */
  public view(sim: GameSimulation): { x: number; y: number } | null {
    if (!this.isOpen) return null;
    const { CABIN } = TRAINING;
    return this.locker === null ? { x: sim.player.x, y: sim.player.y + 1.2 } : { x: CABIN.LOCKERS[this.locker]! + 0.5, y: CABIN.y - CABIN.HALF_H + 3.6 };
  }

  private draw(sim: GameSimulation): void {
    const { locker, picked } = this, box = el('div', 'job-pick'), top = el('header');
    if (locker !== null) top.append(el('h2', '', LOCKERS[locker]!.name), el('p', '', LOCKERS[locker]!.words));
    else top.append(el('h2', '', '무슨 일을 맡을까요?'), el('p', '', '다른 일도 누구나 배울 수 있어요.'));
    const list = el('div', `job-list ${locker === null ? 'all' : 'three'}`);
    for (const id of locker === null ? CAT_IDS : LOCKER_CATS[locker]!) {
      const spec = CATS[id], card = el('button', `job-card${picked === id ? ' on' : ''}`);
      card.type = 'button';
      card.setAttribute('aria-pressed', String(picked === id));
      card.append(el('i', '', spec.icon), el('strong', '', spec.job), el('small', '', spec.does));
      card.onclick = () => { this.picked = id; this.draw(sim); this.root.querySelector<HTMLElement>('.job-card.on')?.focus(); };
      list.append(card);
    }
    const level = picked ? sim.catLevel(picked) : 0;
    const note = el('p', 'job-note', picked
      ? `${CATS[picked].name} 레벨 ${Math.max(level, JOB_LEVEL)}에서 시작 · 배울 수 있는 것: ${nodesOf(picked).filter((x) => x.kind === 'unlock').slice(0, 3).map((x) => x.name).join(', ')}`
      : '한 번 고르면 바꿀 수 없어요.');
    const foot = el('footer'), later = el('button', '', locker !== null ? '다른 장비함 보기' : '나중에'), go = el('button', 'go', picked ? `${CATS[picked].job}${endsOpen(CATS[picked].job) ? '로' : '으로'} 정하기` : '하나를 골라요');
    later.type = go.type = 'button';
    later.onclick = () => this.close();
    go.disabled = !picked;
    go.onclick = () => { if (!this.picked) return; this.on.choose(this.picked); this.close(); };
    foot.append(...(sim.player.layer > 0 && locker === null ? [] : [later]), go);
    box.append(top, list, note, foot);
    this.root.replaceChildren(box);
  }
}
