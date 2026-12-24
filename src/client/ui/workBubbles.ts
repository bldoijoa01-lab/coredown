import { tileKey, type GameSimulation } from '../../core';
import { growingItem } from './craftPanel';
import { play } from './play';
import { orderDone, workStage, WORK_STAGES } from './workStages';

interface Bubble { el: HTMLElement; x: number; y: number; id: string; owner: string; left: number; gone: number }

/** 일하는 제작소 위에 만들어지는 물건이 차오르는 모습을 띄운다. */
export class WorkBubbles {
  private readonly shown = new Map<string, Bubble>();
  public constructor(private readonly root: HTMLElement, private readonly finished: () => void) {}

  public update(sim: GameSimulation, hidden: boolean): void {
    const now = performance.now(), live = new Set<string>();
    for (const job of hidden ? [] : sim.workJobs()) {
      const { x, y } = sim.buildingCenter(job.at);
      if (job.at.layer !== sim.player.layer || Math.hypot(x - sim.player.x, y - sim.player.y) > 14) continue;
      const item = sim.orderSpec(job.order.id)?.item;
      if (item === undefined) continue;
      const key = tileKey(job.at), { id, owner, left } = job.order;
      live.add(key);
      let b = this.shown.get(key);
      // 다음 예약으로 넘어갔으면 앞의 것은 완성된 것이다.
      if (b && (b.id !== id || b.owner !== owner || left > b.left + 0.5)) {
        if (b.left < 0.6) this.finish(key, b, now);
        else { b.el.remove(); this.shown.delete(key); }
        b = undefined;
      }
      if (!b) {
        const el = document.createElement('div');
        el.className = 'work-bubble';
        const bar = document.createElement('i'), label = document.createElement('span');
        el.append(growingItem(item), bar, label);
        this.root.append(el);
        b = { el, x, y, id, owner, left, gone: 0 };
        this.shown.set(key, b);
      }
      b.left = left; b.x = x; b.y = y - (sim.world.getTile(job.at).size?.h ?? 1) / 2 - 0.9;
      const done = orderDone(sim, job.order);
      b.el.style.setProperty('--done', done.toFixed(3));
      b.el.classList.toggle('helped', job.helpers.length > 0);
      const text = WORK_STAGES[workStage(done)], label = b.el.querySelector('span:last-child')!;
      if (label.textContent !== text) label.textContent = text;
    }
    for (const [key, b] of this.shown) {
      if (b.gone ? now > b.gone : !live.has(key)) {
        if (!b.gone && !hidden && b.left < 0.6) this.finish(key, b, now);
        else { b.el.remove(); this.shown.delete(key); }
      }
    }
  }

  private finish(key: string, b: Bubble, now: number): void {
    this.shown.delete(key);
    b.gone = now + 900;
    this.shown.set(`${key}#${now}`, b);
    b.el.style.setProperty('--done', '1');
    b.el.classList.add('finished');
    b.el.querySelector('span:last-child')!.textContent = '완성!';
    play(b.el.firstElementChild!, [{ scale: '1' }, { scale: '1.45', offset: 0.3 }, { scale: '1' }], 420);
    this.finished();
  }

  public place(project: ((x: number, y: number) => { x: number; y: number }) | null): void {
    for (const b of this.shown.values()) {
      b.el.hidden = !project;
      if (!project) continue;
      const at = project(b.x, b.y);
      b.el.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px) translate(-50%, -100%)`;
    }
  }
}
