import { tileKey, type GameSimulation, type WorkOrder } from '../../core';
import { growingItem } from './craftPanel';
import { play } from './play';
import { orderDone, workStage, WORK_STAGES } from './workStages';

interface Bubble { el: HTMLElement; x: number; y: number; id: string; owner: string; left: number; gone: number }

interface Work { key: string; x: number; y: number; top: number; order: WorkOrder; helped: boolean }

/** 제작소가 만드는 건물과, 동료가 손으로 만드는 물건. 내가 만드는 것은 MakingPanel이 보여 준다. */
function* jobsOf(sim: GameSimulation): Iterable<Work> {
  // 생산 특화를 두 번 고르면 제작소 하나가 두 개를 만든다. 둘째 것은 옆에 띄운다.
  const busy = new Set<string>();
  for (const { at, order, helpers } of sim.workJobs()) {
    if (at.layer !== sim.player.layer) continue;
    const { x, y } = sim.buildingCenter(at);
    const key = tileKey(at), second = busy.has(key);
    busy.add(key);
    yield { key: second ? `${key}+` : key, x: second ? x + 1.1 : x, y, top: y - (sim.world.getTile(at).size?.h ?? 1) / 2 - 0.9, order, helped: helpers.length > 0 };
  }
  for (const p of sim.getConnectedPlayers()) {
    const order = p.id !== sim.localPlayerId && p.layer === sim.player.layer ? sim.making(p.id) : null;
    if (order) yield { key: `hand:${p.id}`, x: p.x, y: p.y, top: p.y - 1.9, order, helped: true };
  }
}

/** 일하는 제작소 위에 만들어지는 물건이 차오르는 모습을 띄운다. */
export class WorkBubbles {
  private readonly shown = new Map<string, Bubble>();
  public constructor(private readonly root: HTMLElement, private readonly finished: () => void) {}

  public update(sim: GameSimulation, hidden: boolean): void {
    const now = performance.now(), live = new Set<string>();
    for (const work of hidden ? [] : jobsOf(sim)) {
      const { x, y, order } = work;
      if (Math.hypot(x - sim.player.x, y - sim.player.y) > 14) continue;
      const item = sim.orderSpec(order.id, order)?.item;
      if (item === undefined) continue;
      const { id, owner, left } = order, key = work.key;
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
      b.left = left; b.x = x; b.y = work.top;
      const done = orderDone(sim, order);
      b.el.style.setProperty('--done', done.toFixed(3));
      b.el.classList.toggle('helped', work.helped);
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
