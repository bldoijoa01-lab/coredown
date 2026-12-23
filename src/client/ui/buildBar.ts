import { BUILDINGS, DRAG_BUILDINGS, ItemId, getItemDefinition, type GameSimulation } from '../../core';
import { getItemIconUrl } from './pixelUiSprites';

/** 아래 건물 목록. 하나를 고른 채 땅을 누르면 바로 지어진다. */
export class BuildBar {
  public readonly element = document.createElement('div');
  public selected: string | null = null;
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
    const rows = BUILDINGS.map((b) => ({ b, locked: sim.lockedBy(b.id), ok: !sim.lockedBy(b.id) && b.cost.every((c) => sim.teamCount(c.id) >= c.count) }));
    const stock = [ItemId.Wood, ItemId.Stone].map((id) => sim.teamCount(id));
    const sig = JSON.stringify([this.isOpen, this.selected, rows.map((r) => [r.ok, r.locked]), stock]);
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
    for (const { b, ok, locked } of rows) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `build-item${this.selected === b.id ? ' selected' : ''}${ok ? '' : ' short'}`;
      button.title = `${b.name}: ${b.desc}${b.size ? ` (${b.size.w}×${b.size.h}칸)` : ''}`;
      const cost = locked ? (locked.startsWith('코어') ? `${locked} 필요` : `연구 필요: ${locked}`) : b.cost.map((c) => `${getItemDefinition(c.id).displayName} ${c.count}`).join(' · ');
      button.innerHTML = `<img src="${getItemIconUrl(b.icon)}" alt="" /><strong>${b.name}</strong><span>${cost}</span>`;
      if (b.tint !== undefined) button.querySelector('img')!.style.filter = `drop-shadow(0 0 3px #${b.tint.toString(16).padStart(6, '0')}) drop-shadow(0 0 2px #${b.tint.toString(16).padStart(6, '0')})`;
      button.onclick = () => { this.selected = this.selected === b.id ? null : b.id; this.sig = ''; };
      list.appendChild(button);
    }
    const hint = document.createElement('p');
    const picked = BUILDINGS.find((b) => b.id === this.selected);
    hint.textContent = picked ? `${picked.desc}.${picked.size ? ` ${picked.size.w}×${picked.size.h}칸.` : ''} 땅을 ${DRAG_BUILDINGS.has(picked.id) ? '누르거나 끌어서' : '눌러'} 지어요. 우클릭·Esc로 그만둬요.` : '지을 것을 골라요. 재료는 팀 창고에서 먼저 빠져요.';
    this.element.append(list, hint);
  }
}
