import type { GameSimulation } from '../../core';
import { growingItem } from './craftPanel';
import { orderDone, workStage, WORK_STAGES } from './workStages';

/** 손으로 만드는 동안 단축바 위에 뜨는 작은 판. 움직일 수 없는 까닭과 그만두기를 보여 준다. */
export class MakingPanel {
  public readonly el = document.createElement('div');
  private readonly art = document.createElement('div');
  private readonly name = document.createElement('b');
  private readonly note = document.createElement('span');
  private sig = '';
  private now: { id: string; left: number; count: number } | null = null;

  public constructor(cancel: (id: string) => void, private readonly finished: () => void) {
    this.el.className = 'making';
    this.el.hidden = true;
    this.art.className = 'making-art';
    const text = document.createElement('div'), bar = document.createElement('i'), stop = document.createElement('button');
    text.className = 'making-text';
    text.append(this.name, bar, this.note);
    stop.type = 'button';
    stop.textContent = '그만두기';
    stop.onclick = () => { if (this.now) cancel(this.now.id); };
    this.el.append(this.art, text, stop);
  }

  /** 막 만들기 시작했으면 참을 돌려준다. */
  public update(sim: GameSimulation, hidden: boolean): boolean {
    const order = sim.nights ? sim.making() : null, spec = order && sim.orderSpec(order.id, order), before = this.now;
    if (!order || !spec) {
      if (before && before.left < 0.6) this.finished();
      this.now = null;
      this.el.hidden = true;
      return false;
    }
    const count = sim.handOrders().length;
    if (before && before.left < 0.6 && order.left > before.left + 0.3) this.finished();
    this.now = { id: order.id, left: order.left, count };
    this.el.hidden = hidden;
    const sig = `${order.id}:${spec.item}`;
    if (sig !== this.sig) { this.sig = sig; this.art.replaceChildren(growingItem(spec.item)); }
    const done = orderDone(sim, order);
    this.el.style.setProperty('--done', done.toFixed(3));
    const name = `${spec.name}${count > 1 ? ` · ${count}개 남음` : ''}`, note = `${WORK_STAGES[workStage(done)]} · ${Math.ceil(order.left)}초`;
    if (this.name.textContent !== name) this.name.textContent = name;
    if (this.note.textContent !== note) this.note.textContent = note;
    return !before;
  }
}
