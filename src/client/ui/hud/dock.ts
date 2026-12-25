import { forgeText } from '../../../core/combat/forge';
import { isTouchDevice, keyLabel } from '../../input/touchControls';
import { itemEntryId } from '../handbookData';
import { HOTBAR_SLOT_COUNT, ItemId, getItemDefinition, getWeaponByItemId, type GameSimulation } from '../../../core';
import { getHudIconUrl, getItemIconUrl } from '../pixelUiSprites';
import { play } from '../play';
import { HudSlots } from './slots';

/** 아래쪽 단축바와 버튼. */
export abstract class HudDock extends HudSlots {
  protected renderBottomDock(sim: GameSimulation): void {
    const baseOffset = sim.player.activeHotbarSet * HOTBAR_SLOT_COUNT;
    const selection = String(baseOffset + sim.player.selectedHotbarIndex);
    if (this.lastSelection && this.lastSelection !== selection) {
      this.slotPeekUntil = performance.now() + 1350;
      this.root.classList.add('peek-slot');
    }
    this.lastSelection = selection;
    const heldSlot = sim.player.inventory.getSlot(baseOffset + sim.player.selectedHotbarIndex);
    const heldWeapon = heldSlot.id !== 0 ? getWeaponByItemId(heldSlot.id as ItemId) : undefined;
    const ammoSig =
      heldWeapon && heldWeapon.kind === 'ranged' && heldWeapon.ammoId !== ItemId.None
        ? sim.player.inventory.countOf(heldWeapon.ammoId)
        : -1;
    const coreSig = sim.coreState
      ? `${sim.coreState.level}:${Math.round(sim.coreState.hp)}/${sim.coreState.maxHp}:B${Math.round(sim.coreState.barrierHp)}/${sim.coreState.barrierMaxHp}:S${sim.coreState.emergencyShieldActiveTimer > 0 ? 1 : 0}/${sim.coreState.emergencyShieldCooldown <= 0 ? 1 : 0}`
      : 'nocore';
    let sig = `${sim.player.activeHotbarSet}|${sim.player.selectedHotbarIndex}|${coreSig}|A${ammoSig}|F${sim.player.inventory.getSlot(sim.player.selectedHotbarSlot).forge?.mats.join('.') ?? ''}:${sim.player.inventory.getSlot(sim.player.selectedHotbarSlot).forge?.part?.dur ?? ''}|`;
    for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) {
      const s = sim.player.inventory.getSlot(baseOffset + i);
      sig += `${s.id}:${s.count}L${s.lv ?? 1}${s.forge ? `${s.forge.mats.join('.')}/${s.forge.lvs?.join('.') ?? ''}/${s.forge.part?.dur ?? ''}` : ''},`;
    }
    if (!isTouchDevice()) this.skillBar.update(sim);
    if (sig === this.lastHotbarSig) return;
    this.lastHotbarSig = sig;
    // 단축바는 통째로 다시 그리므로, 무엇이 바뀌었는지 기억했다가 그 칸만 움직인다.
    const shown = this.shownHotbar;
    const sameSet = shown?.set === sim.player.activeHotbarSet;
    const counts: number[] = [];

    this.bottomMetaEl.innerHTML = '';
    const swapBtn = document.createElement('button');
    swapBtn.className = `btn ${sim.player.activeHotbarSet === 1 ? 'btn-danger' : 'btn-active'}`;
    swapBtn.innerHTML =
      sim.player.activeHotbarSet === 0
        ? `<img class="hud-px-icon-sm" src="${getHudIconUrl('work')}" alt="" />${keyLabel('작업 Q')}`
        : `<img class="hud-px-icon-sm" src="${getHudIconUrl('combat')}" alt="" />${keyLabel('전투 Q')}`;
    swapBtn.addEventListener('click', () => {
      this.transport.requestToggleHotbarSet();
      this.forceRefresh();
    });
    this.bottomMetaEl.append(swapBtn, this.skillBar.element);

    if (sim.coreState) {
      const core = sim.coreState;
      const pill = document.createElement('div');
      pill.className = 'core-pill';
      pill.style.cursor = 'pointer';
      pill.title = '코어를 우클릭해 코어 콘솔 열기';
      const pct = (core.hp / Math.max(1, core.maxHp)) * 100;
      const barrierTag =
        core.barrierMaxHp > 0
          ? `<span style="color:#68d0ff;font-size:10px;margin-left:3px">방벽 ${Math.round(core.barrierHp)}</span>`
          : '';
      const shieldReady =
        core.emergencyShieldActiveTimer > 0
          ? `<span style="color:#ffe066;font-size:10px;margin-left:3px">무적</span>`
          : core.emergencyShieldCooldown <= 0
            ? `<img class="hud-px-icon-sm" src="${getHudIconUrl('shield')}" alt="방어막 준비" title="비상 방어막 준비" />`
            : '';
      pill.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('core')}" alt="" /><span>Lv.${core.level}</span><div class="bar-track" style="height:10px"><div class="bar-fill-core" style="width:${pct}%"></div></div><span>${Math.round(core.hp)}/${core.maxHp}</span>${barrierTag}${shieldReady}`;
      this.bottomMetaEl.appendChild(pill);
    }

    if (heldSlot.id !== 0 && heldSlot.count > 0) {
      const heldDef = getItemDefinition(heldSlot.id);
      const detail = this.describeItemShort(heldSlot.id, sim, heldSlot) || `보유 ${heldSlot.count}개`;
      const itemPill = document.createElement('div');
      itemPill.className = 'held-item-pill';
      itemPill.title = `${heldDef.displayName} — ${detail}`;
      const forged = sim.player.inventory.getSlot(sim.player.selectedHotbarSlot).forge;
      if (forged) {
        const tag = document.createElement('em');
        tag.className = 'forge-tag';
        tag.textContent = `${forged.part ? `내구 ${forged.part.dur}/${forged.part.max} · ` : ''}${forged.name ? `‘${forged.name}’ ` : ''}${forgeText(forged)} · ${forged.by}`;
        itemPill.appendChild(tag);
      }
      itemPill.innerHTML = `<img class="hud-px-icon-sm" src="${getItemIconUrl(heldSlot.id as ItemId)}" alt="" /><strong>${heldDef.displayName}</strong><span class="muted">${detail}</span>`;
      const help = document.createElement('button');
      help.type = 'button';
      help.textContent = '안내서';
      help.title = `${heldDef.displayName} 안내서에서 보기`;
      help.onclick = () => this.openHandbook(itemEntryId(heldSlot.id as ItemId));
      itemPill.appendChild(help);
      this.bottomMetaEl.appendChild(itemPill);
    }

    this.hotbarEl.innerHTML = '';
    for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) {
      const keyLabel = i === 9 ? '0' : String(i + 1);
      const stack = sim.player.inventory.getSlot(baseOffset + i);
      const btn = this.makeSlotButton(
        stack.id,
        stack.count,
        sim.player.selectedHotbarIndex === i,
        keyLabel,
        () => this.pickHotbar(i),
        sim,
        stack,
      );
      this.hotbarEl.appendChild(btn);
      btn.setAttribute('aria-label', `${keyLabel}번 ${stack.count ? getItemDefinition(stack.id).displayName + ' ' + stack.count + '개' : '빈 슬롯'}`);
      btn.setAttribute('aria-pressed', String(sim.player.selectedHotbarIndex === i));
      counts.push(stack.count);
      if (shown && sim.player.selectedHotbarIndex === i && (!sameSet || shown.index !== i)) {
        play(btn, [{ translate: '0 0' }, { translate: '0 -6px', offset: 0.35 }, { translate: '0 1px', offset: 0.75 }, { translate: '0 0' }], 210);
      } else if (sameSet && stack.count > shown!.counts[i]!) {
        const icon = btn.querySelector('.slot-icon');
        if (icon) play(icon, [{ scale: '1' }, { scale: '1.35', offset: 0.35 }, { scale: '1' }], 200);
      }
    }
    if (shown && !sameSet) play(this.hotbarEl, [{ translate: '0 10px', opacity: 0.4 }, { translate: '0 0', opacity: 1 }], 160);
    this.shownHotbar = { set: sim.player.activeHotbarSet, index: sim.player.selectedHotbarIndex, counts };
  }
}
