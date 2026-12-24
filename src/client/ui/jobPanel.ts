/** 직업 고르기: 네 스탯의 해금 표를 보고 하나를 고른다. 고르면 바꿀 수 없어 한 번 더 확인한다. */
import { isTouchDevice, touchWording } from '../input/touchControls';
import { JOB_LEVEL, STATS, STAT_IDS, type GameSimulation, type StatId, type Unlock } from '../../core';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] =>
  Object.assign(document.createElement(tag), { className, textContent: text });
/** 할 일이 없는 채로 이만큼 지나면 창을 띄운다. 착륙 연출이나 싸움과 겹치지 않게 한다. */
const WAIT_MS = 3000;

/** 해금 한 줄. */
export function unlockLine(unlock: Unlock, level: number, full = false): HTMLElement {
  const line = el('li', level >= unlock.level ? 'open' : '');
  line.append(el('b', '', String(unlock.level)), el('span', '', unlock.name), ...(full && unlock.desc ? [el('small', '', isTouchDevice() ? touchWording(unlock.desc) : unlock.desc)] : []));
  return line;
}

export class JobPanel {
  private readonly root = document.createElement('section');
  private world: unknown = null;
  private asked = false;
  private readyAt = 0;
  private picked: StatId | null = null;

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
  public open(sim: GameSimulation): void {
    // beforeOpen이 화면을 다시 그리므로 먼저 적어 둬야 되풀이해 열지 않는다.
    this.asked = true;
    this.on.beforeOpen();
    this.picked = null;
    this.root.hidden = false;
    this.draw(sim);
  }

  public update(sim: GameSimulation, busy: boolean): void {
    if (this.world !== sim.world) { this.world = sim.world; this.asked = false; this.readyAt = 0; this.close(); }
    if (!sim.player.isAlive || !sim.nights || sim.jobOf()) { this.close(); return; }
    // 배우기를 마치거나 건너뛰면 저절로 뜬다. 캐릭터 탭에서는 언제든 연다.
    if (sim.lessonOf() !== 'job') return;
    if (this.asked || this.isOpen) return;
    if (busy) { this.readyAt = 0; return; }
    this.readyAt ||= performance.now() + WAIT_MS;
    if (performance.now() >= this.readyAt) this.open(sim);
  }

  private draw(sim: GameSimulation): void {
    const box = el('div', 'job-box'), top = el('header');
    top.append(el('h2', '', '직업을 골라요'), el('p', '', `고른 스탯이 ${JOB_LEVEL}에서 시작해요. 나머지도 누구나 30까지 올릴 수 있어요. 직업은 바꿀 수 없어요.`));
    const list = el('div', 'job-list');
    for (const id of STAT_IDS) {
      const spec = STATS[id], level = sim.statLevel(id), card = el('button', `job-card${this.picked === id ? ' on' : ''}`);
      card.type = 'button';
      card.setAttribute('aria-pressed', String(this.picked === id));
      const unlocks = el('ul', 'unlocks');
      unlocks.append(...spec.unlocks.map((x) => unlockLine(x, Math.max(JOB_LEVEL, level))));
      card.append(el('strong', '', `${spec.icon} ${spec.name}`), el('small', '', spec.job), unlocks, el('em', '', level >= JOB_LEVEL ? `지금 ${level} · 그대로` : `지금 ${level} → ${JOB_LEVEL}`));
      card.onclick = () => { this.picked = id; this.draw(sim); this.root.querySelector<HTMLElement>('.job-card.on')?.focus(); };
      list.append(card);
    }
    const foot = el('footer'), later = el('button', '', '나중에'), go = el('button', 'go', this.picked ? `${STATS[this.picked].name} 직업 고르기` : '하나를 골라요');
    later.type = go.type = 'button';
    later.onclick = () => this.close();
    go.disabled = !this.picked;
    go.onclick = () => { if (!this.picked) return; this.on.choose(this.picked); this.close(); };
    foot.append(later, go);
    box.append(top, list, foot);
    this.root.replaceChildren(box);
  }
}
