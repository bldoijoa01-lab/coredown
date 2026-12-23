import { BUILDINGS, BUILD_SECONDS, DIRECT_BUILDINGS, DRAG_BUILDINGS, getItemDefinition, type GameSimulation } from '../../core';
import { getItemIconUrl } from './pixelUiSprites';

const duration = (seconds: number): string => seconds >= 60 ? `${Math.ceil(seconds / 60)}분` : `${Math.ceil(seconds)}초`;

/** 아래 건물 목록. 제작소에서 만들어 두고, 하나를 고른 채 땅을 누르면 놓는다. */
export class BuildBar {
  public readonly element = document.createElement('div');
  public selected: string | null = null;
  public onOrder: (buildingId: string, count: number) => void = () => {};
  public onCancel: (buildingId: string) => void = () => {};
  private isOpen = false;
  private sig = '';

  constructor() {
    this.element.className = 'build-bar';
  }

  public toggle(): void {
    this.isOpen = !this.isOpen;
    if (!this.isOpen) this.selected = null;
    this.sig = '';
  }

  /** 열려 있었으면 닫고 true. */
  public close(): boolean {
    if (!this.isOpen) return false;
    this.toggle();
    return true;
  }

  public update(sim: GameSimulation, visible: boolean): void {
    if (!visible) this.close();
    this.element.hidden = !visible;
    if (!visible) return;
    const near = sim.nearStations().has('workshop');
    const orders = sim.nights?.orders ?? [];
    const rows = BUILDINGS.map((b) => {
      const direct = !sim.nights || DIRECT_BUILDINGS.has(b.id);
      const have = direct ? 0 : sim.kitCount(b.id);
      const locked = sim.lockedBy(b.id);
      const affordable = b.cost.every((c) => sim.teamCount(c.id) >= c.count);
      return { b, direct, have, locked, affordable, queued: orders.filter((o) => o.id === b.id && o.owner === sim.player.id).length };
    });
    // 지금 만들고 있는 것의 남은 시간(제작소 수만큼).
    const making = orders.slice(0, sim.nights?.workshops?.length ?? 0).map((o) => `${BUILDINGS.find((b) => b.id === o.id)!.name} ${duration(o.left)}`);
    const sig = JSON.stringify([this.isOpen, this.selected, near, rows.map((r) => [r.have, r.queued, r.locked, r.affordable]), making, orders.length]);
    if (sig === this.sig) return;
    this.sig = sig;

    const open = document.createElement('button');
    open.type = 'button';
    open.className = `btn build-open${this.isOpen ? ' btn-active' : ''}`;
    open.textContent = this.isOpen ? '짓기 닫기 T' : '짓기 T';
    open.onclick = () => this.toggle();
    this.element.replaceChildren(open);
    if (!this.isOpen) return;

    const list = document.createElement('div');
    list.className = 'panel build-list';
    for (const { b, direct, have, locked, affordable, queued } of rows) {
      const cell = document.createElement('div');
      cell.className = 'build-cell';
      const button = document.createElement('button');
      button.type = 'button';
      const ready = direct ? !locked && affordable : have > 0;
      button.className = `build-item${this.selected === b.id ? ' selected' : ''}${ready ? '' : ' short'}`;
      button.title = `${b.name}: ${b.desc}${b.size && b.size.w * b.size.h > 1 ? ` (${b.size.w}×${b.size.h}칸)` : ''}${direct ? '' : ` (만들기 ${duration(BUILD_SECONDS[b.id] ?? 10)})`}`;
      const cost = b.cost.map((c) => `${getItemDefinition(c.id).displayName} ${c.count}`).join(' · ');
      const note = locked && !have ? (locked.startsWith('코어') || locked.endsWith(' 시대') ? `${locked} 필요` : `연구 필요: ${locked}`)
        : direct ? cost : `가진 것 ${have}${queued ? ` · 만드는 중 ${queued}` : ''}<br />${cost}`;
      button.innerHTML = `<img src="${getItemIconUrl(b.icon)}" alt="" /><strong>${b.name}</strong><span>${note}</span>`;
      if (b.tint !== undefined) button.querySelector('img')!.style.filter = `drop-shadow(0 0 3px #${b.tint.toString(16).padStart(6, '0')}) drop-shadow(0 0 2px #${b.tint.toString(16).padStart(6, '0')})`;
      button.onclick = () => { this.selected = this.selected === b.id ? null : b.id; this.sig = ''; };
      cell.appendChild(button);
      if (!direct && near && !locked) {
        const actions = document.createElement('div');
        actions.className = 'build-make';
        const add = (text: string, run: () => void, enabled: boolean): void => {
          const act = document.createElement('button');
          act.type = 'button';
          act.textContent = text;
          act.disabled = !enabled;
          act.onclick = () => { run(); this.sig = ''; };
          actions.appendChild(act);
        };
        add('만들기', () => this.onOrder(b.id, 1), affordable);
        if (DRAG_BUILDINGS.has(b.id)) add('×10', () => this.onOrder(b.id, 10), affordable);
        if (queued) add('취소', () => this.onCancel(b.id), true);
        cell.appendChild(actions);
      }
      list.appendChild(cell);
    }
    const hint = document.createElement('p');
    const picked = BUILDINGS.find((b) => b.id === this.selected);
    const status = making.length ? ` 만드는 중: ${making.join(', ')}${orders.length > making.length ? ` 외 ${orders.length - making.length}개` : ''}` : '';
    hint.textContent = picked ? `${picked.desc}.${picked.size && picked.size.w * picked.size.h > 1 ? ` ${picked.size.w}×${picked.size.h}칸.` : ''} 땅을 ${DRAG_BUILDINGS.has(picked.id) ? '누르거나 끌어서' : '눌러'} 놓아요. 우클릭·Esc로 그만둬요.`
      : `${near ? '‘만들기’로 예약하고, 다 되면 골라서 땅에 놓아요.' : '건물은 제작소 곁에서 만들어요. 만든 것은 어디서든 놓을 수 있어요.'}${status}`;
    this.element.append(list, hint);
  }
}
