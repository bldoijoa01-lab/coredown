/** 직업 고르기: 네 스탯의 해금 표를 보고 하나를 고른다. 고르면 바꿀 수 없어 한 번 더 확인한다. */
import { JOB_LEVEL, STATS, STAT_IDS, type GameSimulation, type StatId, type Unlock } from '../../core';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] =>
  Object.assign(document.createElement(tag), { className, textContent: text });
/** 할 일이 없는 채로 이만큼 지나면 창을 띄운다. 착륙 연출이나 싸움과 겹치지 않게 한다. */
const WAIT_MS = 3000;

/** 해금 한 줄. */
function unlockLine(unlock: Unlock, level: number): HTMLElement {
  const line = el('li', level >= unlock.level ? 'open' : '');
  line.append(el('b', '', String(unlock.level)), el('span', '', unlock.name));
  return line;
}

/** 구조선 장비함에 적힌 말. 첫 개척단의 자리를 잇는다. */
const LOCKERS: Record<StatId, string> = {
  combat: '긁힌 갑옷과 훈련용 창이 들어 있어요. 첫 개척단에서는 대장 한서가 늘 앞에 섰어요.',
  craft: '손때 묻은 망치와 공구 가방이 들어 있어요. 첫 개척단에서는 정비공 미르가 뭐든 고쳤어요.',
  build: '안전모와 벽돌 견본이 들어 있어요. 첫 개척단에서는 통신사 윤이 송신탑을 세웠어요.',
  gather: '채집 가방과 말린 풀이 들어 있어요. 첫 개척단에서는 지질학자 타오가 길을 찾았어요.',
};

export class JobPanel {
  private readonly root = document.createElement('section');
  private world: unknown = null;
  private asked = false;
  private readyAt = 0;
  private picked: StatId | null = null;
  /** 구조선에서 연 장비함. 그때는 그 직업 하나만 보여 준다. */
  private locker: StatId | null = null;

  constructor(parent: HTMLElement, private readonly on: { choose(job: StatId): void; beforeOpen(): void }) {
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
  public open(sim: GameSimulation, locker: StatId | null = null): void {
    // beforeOpen이 화면을 다시 그리므로 먼저 적어 둬야 되풀이해 열지 않는다.
    this.asked = true;
    this.readyAt = 0;
    this.on.beforeOpen();
    this.picked = this.locker = locker;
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

  private draw(sim: GameSimulation): void {
    const box = el('div', 'job-box'), top = el('header');
    const { locker } = this;
    if (locker) top.append(el('h2', '', `${STATS[locker].icon} ${STATS[locker].name} 장비함`), el('p', '', `${LOCKERS[locker]} 이걸 챙기면 ${STATS[locker].name}이 내 일이 돼요. 직업은 바꿀 수 없지만, 다른 일도 나중에 포인트로 배울 수 있어요.`));
    else top.append(el('h2', '', '직업을 골라요'), el('p', '', `고른 스탯이 ${JOB_LEVEL}에서 시작하고 그때까지의 칸이 열려요. 나머지는 포인트로 누구나 열 수 있어요. 직업은 바꿀 수 없어요.`));
    const list = el('div', `job-list${locker ? ' one' : ''}`);
    for (const id of locker ? [locker] : STAT_IDS) {
      const spec = STATS[id], level = sim.statLevel(id), card = el('button', `job-card${this.picked === id ? ' on' : ''}`);
      card.type = 'button';
      card.setAttribute('aria-pressed', String(this.picked === id));
      const unlocks = el('ul', 'unlocks');
      unlocks.append(...spec.unlocks.map((x) => unlockLine(x, JOB_LEVEL)));
      card.append(el('strong', '', `${spec.icon} ${spec.name}`), el('small', '', spec.job), unlocks, el('em', '', level >= JOB_LEVEL ? `지금 ${level} · 그대로` : `지금 ${level} → ${JOB_LEVEL}`));
      card.onclick = () => { this.picked = id; this.draw(sim); this.root.querySelector<HTMLElement>('.job-card.on')?.focus(); };
      list.append(card);
    }
    const foot = el('footer'), later = el('button', '', locker ? '다른 장비함 보기' : '나중에'), go = el('button', 'go', locker ? '이 장비를 챙길래요' : this.picked ? `${STATS[this.picked].name} 직업 고르기` : '하나를 골라요');
    later.type = go.type = 'button';
    later.onclick = () => this.close();
    go.disabled = !this.picked;
    go.onclick = () => { if (!this.picked) return; this.on.choose(this.picked); this.close(); };
    foot.append(...(sim.player.layer > 0 && !locker ? [] : [later]), go);
    box.append(top, list, foot);
    this.root.replaceChildren(box);
  }
}
