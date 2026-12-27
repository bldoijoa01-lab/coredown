import { trimSlots, wornSlot } from '../../../core/combat/forge';
import { characterSignature, renderCharacterPanel } from '../characterPanel';
import { renderModBench } from '../modBench';
import { benchSignature, renderAssembleBench, renderProcessBench } from '../assembleBench';
import { packStock } from '../../../core/items/materialLevel';
import { renderCraftPanel, updateCraftProgress } from '../craftPanel';
import { itemEntryId } from '../handbookData';
import { TOOL_GEAR, TOOL_GEAR_FX } from '../../../core/simulation/tools';
import { hasStarterGear } from '../starterTask';
import { ItemId, type GameSimulation } from '../../../core';
import { deviceWording, shownSlots, bagRoom } from './shared';
import { HudDock } from './dock';

/** 가방과 만들기 화면. */
export abstract class HudBagPanel extends HudDock {
  protected renderIntegratedModal(sim: GameSimulation): void {
    if (!this.showMenu) {
      this.integratedModalEl.style.display = 'none';
      return;
    }
    this.integratedModalEl.style.display = 'flex';

    const nearWb = sim.isNearWorkbench();
    const techSig = Array.from(sim.unlockedTechs).sort().join(',');
    let sig = `${(sim.nights?.orders ?? []).map((o) => `${o.id}${o.owner}`).join()}|${sim.coreState?.level ?? 0}|${sim.era}|${sim.chips}|${sim.player.tools.join()}|${Math.ceil(sim.player.recallCooldown)}|${packStock(sim.stock).join()}|${nearWb ? 1 : 0}|${[...sim.nearStations()].join()}|${sim.player.selectedHotbarSlot}|${techSig}|${this.craftTab}|${this.craftPick}|${this.showAllRecipes}|${[...sim.guideFlags].filter((f) => f.startsWith('seen:') || f.startsWith('placed:')).length}|`;
    for (let i = 0; i < sim.player.inventory.slotCount; i++) {
      const s = sim.player.inventory.getSlot(i);
      sig += `${s.id}:${s.count}L${s.lv ?? 1}${s.forge ? `${s.forge.mats.join('.')}/${s.forge.lvs?.join('.') ?? ''}/${s.forge.part?.dur ?? ''}` : ''},`;
    }
    sig += `|forge:${benchSignature(this.bench)}:${characterSignature(sim)}`;
    if (sig === this.lastMenuSig) { updateCraftProgress(this.integratedModalEl, sim); return; }
    this.lastMenuSig = sig;
    // 다시 그려도 보던 자리에 머문다.
    const scrolls = ['.craft-list', '.craft-detail', '.storage-bag'].map((q) => [q, this.integratedModalEl.querySelector(q)?.scrollTop ?? 0] as const);
    this.integratedModalEl.innerHTML = '';

    const invPanel = document.createElement('div');
    invPanel.className = 'panel storage-bag';
    const invHeader = document.createElement('div');
    invHeader.className = 'panel-header';
    const bagTitle = document.createElement('span'), bagHint = document.createElement('small');
    bagTitle.textContent = '내 가방';
    // 칸에는 이름을 적지 않으므로 가리킨 것의 이름을 제목 옆에 보인다.
    const nameItem = (target: EventTarget | null): void => {
      const icon = target instanceof Element ? target.closest('.slot-btn')?.querySelector<HTMLImageElement>('.slot-icon') : null;
      bagHint.textContent = icon?.alt ?? bagRoom(sim.player.inventory);
    };
    nameItem(null);
    invPanel.addEventListener('pointerover', (event) => nameItem(event.target));
    invPanel.addEventListener('focusin', (event) => nameItem(event.target));
    invPanel.addEventListener('pointerleave', () => nameItem(null));
    const sort = document.createElement('button');
    sort.className = 'bag-sort';
    sort.type = 'button';
    sort.textContent = '정리';
    sort.title = '숫자 키 칸은 그대로 두고 나머지를 종류별로 모아요';
    sort.onclick = () => { this.transport.requestSortBag(); this.forceRefresh(); };
    invHeader.append(bagTitle, bagHint, sort);
    invPanel.appendChild(invHeader);
    if (sim.nights) {
      const points = sim.skillPoints(), stat = document.createElement('button');
      stat.type = 'button';
      stat.className = `bag-stat${points ? ' some' : ''}`;
      stat.textContent = points ? `스킬 · 포인트 ${points}` : '스킬';
      stat.onclick = () => this.skillPanel.open(sim);
      invPanel.append(stat);
    }

    // 착용 칸은 착용 중이거나 가방에 탐험 도구가 있을 때만 맨 위에 보인다.
    if (sim.player.tools.length || TOOL_GEAR.some((t) => sim.player.inventory.countOf(t.id) > 0)) {
      const worn = sim.player.tools;
      const gearLabel = document.createElement('div');
      gearLabel.className = 'inv-section-label';
      gearLabel.textContent = `착용한 탐험 도구 ${worn.length}/${TOOL_GEAR_FX.SLOTS} (누르면 벗기)`;
      const gearGrid = document.createElement('div');
      gearGrid.className = 'grid-5';
      for (let i = 0; i < TOOL_GEAR_FX.SLOTS; i++) {
        gearGrid.appendChild(this.makeSlotButton(worn[i] ?? ItemId.None, worn[i] === undefined ? 0 : 1, false, '', () => {
          this.transport.requestTakeOff(i);
          this.forceRefresh();
        }, sim, worn[i] === ItemId.Backpack ? { id: ItemId.Backpack, count: 1, forge: sim.player.packForge } : undefined));
      }
      invPanel.append(gearLabel, gearGrid);
      if (worn.includes(ItemId.SignalBeacon)) {
        const recall = document.createElement('button');
        recall.className = 'btn btn-primary';
        const wait = Math.ceil(sim.player.recallCooldown);
        recall.textContent = wait > 0 ? `신호기 충전 중 ${wait}초` : deviceWording('기지로 귀환 (H)');
        recall.addEventListener('click', () => { this.transport.requestRecall(); this.forceRefresh(); });
        invPanel.appendChild(recall);
      }
    }

    const wornSlots = sim.player.inventory.getSlotsSnapshot(), wornAt = new Set([wornSlot(wornSlots, sim.player.climate), ...trimSlots(wornSlots)]);
    const sections: Array<[string, number, number]> = [
      ['작업 칸', 0, 10],
      ['전투 칸', 10, 20],
      ['가방', 20, shownSlots(sim.player.inventory)],
    ];
    for (const [label, start, end] of sections) {
      const lbl = document.createElement('div');
      lbl.className = 'inv-section-label';
      lbl.textContent = label;
      const grid = document.createElement('div');
      grid.className = 'grid-5';
      for (let i = start; i < end; i++) {
        const stack = sim.player.inventory.getSlot(i);
        const cell = this.makeSlotButton(
          stack.id,
          stack.count,
          i === sim.player.selectedHotbarSlot,
          i < 20 ? String(((i % 10) + 1) % 10) : '',
          () => {
            this.transport.requestSwapSlots(i, sim.player.selectedHotbarSlot);
            this.forceRefresh();
          },
          sim,
          stack,
        );
        if (wornAt.has(i)) { const tag = document.createElement('em'); tag.className = 'slot-worn'; tag.textContent = '입음'; cell.append(tag); }
        grid.appendChild(cell);
      }
      invPanel.append(lbl, grid);
    }

    const repaint = (): void => { this.lastMenuSig = ''; this.forceRefresh(); };
    const benchActions = {
      repaint,
      assemble: (type: string, mats: ItemId[], lvs: number[], name: string, extra?: { id: ItemId; lv: number }) => { this.transport.requestAssemble(type, mats, lvs, name, extra); repaint(); },
      process: (id: string, from: ItemId, lv: number, times: number) => { this.transport.requestProcess(id, from, lv, times); repaint(); },
      repair: (slot: number) => { this.transport.requestRepairWeapon(slot); repaint(); },
      modify: (slot: number, mod: string, lv: number) => { this.transport.requestModify(slot, mod, lv); repaint(); },
      cancel: (id: string) => { this.transport.requestCancelOrder(id); repaint(); },
    };
    const bench = sim.nights ? {
      forge: () => renderAssembleBench(sim, this.bench, benchActions), mod: () => renderModBench(sim, this.bench, benchActions), prep: () => renderProcessBench(sim, this.bench, benchActions), me: () => renderCharacterPanel(sim, () => this.jobPanel.open(sim), () => this.skillPanel.open(sim)),
    } : null;
    const craftPanel = renderCraftPanel(sim, { tab: this.craftTab ?? (sim.coreCoord && hasStarterGear((id) => sim.player.inventory.countOf(id)) ? 'all' : 'forge'), selected: this.craftPick, showAll: this.showAllRecipes }, bench, {
      craft: (entry, count, from) => {
        this.craftPick = entry.key;
        const can = entry.affordable && !entry.away;
        if (can) this.flyMaterials(from);
        if (entry.group === 'building') this.transport.requestOrderBuilding(entry.id, count);
        else this.transport.requestCraft(entry.id);
        if (can) this.actions.onCraftFeedback?.();
        repaint();
      },
      cancel: (id) => { this.transport.requestCancelOrder(id); repaint(); },
      help: (item) => this.openHandbook(itemEntryId(item)),
      tab: (tab) => { this.craftTab = tab; repaint(); },
      select: (key) => { this.craftPick = key; repaint(); },
      showAll: () => { this.showAllRecipes = !this.showAllRecipes; repaint(); },
      close: () => { this.showMenu = false; this.integratedModalEl.style.display = 'none'; },
    });
    this.integratedModalEl.append(invPanel, craftPanel);
    for (const [q, top] of scrolls) { const el = this.integratedModalEl.querySelector(q); if (el) el.scrollTop = top; }
    updateCraftProgress(this.integratedModalEl, sim);
  }
}
