/** 코어 특화 고르기: 방어·생산·탐험 가운데 하나. 기지 자리 고르기와 같은 모양이고, 뒤로 코어가 보인다. */
import { BALANCE, FOCUSES, FOCUS_CHANGE_COST, FOCUS_KINDS, FOCUS_MAX, getItemDefinition, rankAt, type FocusKind, type GameSimulation } from '../../core';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] =>
  Object.assign(document.createElement(tag), { className, textContent: text });

export class FocusPanel {
  private readonly root = document.createElement('section');
  private slot = 0;
  /** 열 때의 고른 것들. 동료가 먼저 고르면 닫는다. */
  private was = '';

  constructor(parent: HTMLElement, private readonly on: { choose(kind: FocusKind, slot: number): void; beforeOpen(): void }) {
    this.root.className = 'job-panel focus-pick';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '코어 특화 고르기');
    parent.append(this.root);
  }

  public get isOpen(): boolean { return !this.root.hidden; }
  public close(): void { this.root.hidden = true; }
  public update(sim: GameSimulation): void {
    const p = sim.player, core = sim.coreCoord;
    if (this.isOpen && (!core || !p.isAlive || p.layer !== core.layer || sim.focusPicks.join() !== this.was
      || Math.hypot(core.x + 0.5 - p.x, core.y + 0.5 - p.y) > BALANCE.ROCKET_BOARD_RADIUS)) this.close();
  }
  public view(sim: GameSimulation): { x: number; y: number } | null {
    return this.isOpen && sim.coreCoord ? { x: sim.coreCoord.x + 0.5, y: sim.coreCoord.y + 1.5 } : null;
  }

  public open(sim: GameSimulation, slot: number): void {
    this.on.beforeOpen();
    this.slot = slot;
    this.was = sim.focusPicks.join();
    const picks = sim.focusPicks, now = picks[slot];
    const box = el('div', 'job-pick'), top = el('header'), list = el('div', 'job-list three'), foot = el('footer');
    top.append(el('h2', '', now ? '코어 특화 바꾸기' : '코어를 어떻게 키울까요?'), el('p', '', now
      ? `바꾸는 데 ${FOCUS_CHANGE_COST.map(({ id, count }) => `${getItemDefinition(id).displayName} ${Math.min(count, sim.teamCount(id))}/${count}`).join(' · ')}`
      : '팀 모두에게 듣고, 같은 갈래를 고를수록 깊어져요. 코어를 올리거나 대습격을 이기면 또 골라요.'));
    const go = el('button', 'go', now ? '바꾸기' : '이걸로 정하기'), later = el('button', '', now ? '그대로 두기' : '나중에');
    let pick: FocusKind | null = null;
    const ready = !now || FOCUS_CHANGE_COST.every(({ id, count }) => sim.teamCount(id) >= count);
    go.disabled = true;
    for (const kind of FOCUS_KINDS) {
      const { name, icon, ranks } = FOCUSES[kind], rank = rankAt(picks, slot, kind), full = rank >= FOCUS_MAX, b = el('button', `job-card${full || kind === now ? ' now' : ''}`);
      b.type = 'button';
      b.disabled = full || kind === now;
      b.append(el('i', '', icon), el('strong', '', full ? `${name} 완성` : `${name} ${rank + 1}단계`), el('small', '', full ? '끝까지 골랐어요' : kind === now ? '이 단계를 다른 것으로 바꿔요' : ranks[rank]));
      b.onclick = () => {
        pick = kind;
        for (const other of list.children) other.classList.toggle('on', other === b);
        go.disabled = !ready;
      };
      list.append(b);
    }
    later.type = go.type = 'button';
    later.onclick = () => this.close();
    go.onclick = () => { if (!pick) return; this.close(); this.on.choose(pick, this.slot); };
    foot.append(later, go);
    box.append(top, list, foot);
    this.root.replaceChildren(box);
    this.root.hidden = false;
  }
}
