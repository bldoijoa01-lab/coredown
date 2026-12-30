import { TOP_LEVEL } from '../../../core/items/materialLevel';
import { forgeText, toolLevel, weaponFor } from '../../../core/combat/forge';
import { levelTag } from '../assembleBench';
import { isStockItem } from '../../../core/simulation/build';
import { forgeLevel } from '../../../core/combat/crafted';
import type { ItemStack } from '../../../core/items/itemTypes';
import { materialUse } from '../materialHints';
import { findRelic } from '../../../core/simulation/relics';
import type { SlotRef } from '../../../core/simulation/playerState';
import { BALANCE, ItemId, ToolKind, getItemDefinition, getWeaponByItemId, isStackEmpty, type GameSimulation, tileKey } from '../../../core';
import { getItemIconUrl } from '../pixelUiSprites';
import { type HeldSlot } from './shared';
import { HudCorePanel } from './corePanel';

/** 물건 칸 하나와 짧은 설명. */
export abstract class HudSlots extends HudCorePanel {
  /** 전력을 끈 규칙의 설비 설명. 해당 없으면 null. */
  protected facilityNote(itemId: ItemId): string | null {
    const sim = this.transport.getSimulation();
    switch (itemId) {
      case ItemId.AssemblerItem: return '이어 두면 부품을 만들어요';
      case ItemId.ResearchStationItem: return '이어 두고 연구를 골라요';
      case ItemId.TurretItem: return `사거리 ${sim.turretRange}`;
      case ItemId.RelayItem: return '설비를 코어와 이어요';
      case ItemId.ElectricFenceItem: return '접촉 감전';
      case ItemId.DischargeCoilItem: return `반경 ${BALANCE.COIL_SHOCK_RADIUS} 방전 (아군 주의)`;
      case ItemId.ElectricLampItem: return `조명 ${BALANCE.ELECTRIC_LAMP_LIGHT_RADIUS}타일`;
      case ItemId.VibrationSensorItem: return `감지 ${BALANCE.VIBRATION_SENSOR_RADIUS}/노출 ${BALANCE.VIBRATION_SENSOR_FORCE_SURFACE_RADIUS}`;
      case ItemId.DecoyBeaconItem: return `유인 ${BALANCE.DECOY_BEACON_LURE_RADIUS}타일`;
      default: return null;
    }
  }

  protected describeItemShort(id: number, sim?: GameSimulation, stack?: ItemStack): string {
    if (id === 0) return '';
    const itemId = id as ItemId;
    const def = getItemDefinition(itemId);
    const weapon = stack ? weaponFor(stack) : getWeaponByItemId(itemId);
    if (weapon) {
      if (weapon.kind === 'ranged') {
        const ammoCount =
          weapon.ammoId !== ItemId.None && sim ? sim.player.inventory.countOf(weapon.ammoId) : 0;
        const dmgTxt =
          (weapon.pelletCount ?? 1) > 1
            ? `피해 ${Math.round(weapon.damage)}×${weapon.pelletCount}`
            : `피해 ${Math.round(weapon.damage)}`;
        return weapon.ammoId !== ItemId.None ? `${dmgTxt} · 탄약 ${ammoCount}` : dmgTxt;
      }
      if (weapon.kind === 'melee_arc' || weapon.kind === 'melee_thrust') {
        return `근접 피해 ${Math.round(weapon.damage)} · 사거리 ${Math.round(weapon.range * 10) / 10}`;
      }
      if (weapon.kind === 'thrown_explosive') {
        return `폭발 ${weapon.damage} · 반경 ${weapon.blastRadius}`;
      }
      if (weapon.kind === 'place_mine') {
        return `지뢰 ${weapon.damage} · 반경 ${weapon.blastRadius}`;
      }
    }
    if (def.toolKind === ToolKind.Pickaxe) return `채굴력 ${def.miningPower}`;
    if (def.toolKind === ToolKind.Axe) return `벌목력 ${def.miningPower}`;
    if (def.toolKind === ToolKind.Shovel) return `굴착력 ${def.miningPower}`;
    if (def.toolKind === ToolKind.Knife) return `발라내는 힘 ${def.miningPower}`;
    if (def.toolKind === ToolKind.Hammer) return stack ? `제작대에서 Lv${Math.min(TOP_LEVEL, toolLevel(stack) + 1)} 재료까지` : '제작대에서 쓰는 망치';
    if (def.toolKind === ToolKind.Wrench) return `수리 ${def.miningPower} · 철거`;

    const plain = this.facilityNote(itemId);
    if (plain !== null) return plain;
    switch (itemId) {
      case ItemId.AssemblerItem:
        return `전기 ${BALANCE.POWER_ASSEMBLER_WATTS}W 사용 · 반경 ${BALANCE.ASSEMBLER_IO_RADIUS} 자동생산`;
      case ItemId.ResearchStationItem:
        return `전기 ${BALANCE.POWER_RESEARCH_STATION_WATTS}W 사용 · 연구 해금`;
      case ItemId.TurretItem:
        return `전기 ${this.transport.getSimulation().turretWatts}W 사용 · 사거리 ${this.transport.getSimulation().turretRange}`;
      case ItemId.GeneratorItem:
        return `전기 ${BALANCE.POWER_GENERATOR_WATTS}W 생산 (연료 필요)`;
      case ItemId.SolarPanelItem:
        return `낮에 전기 ${BALANCE.POWER_SOLAR_DAY_WATTS}W 생산`;
      case ItemId.GeothermalGeneratorItem:
        return `항상 전기 ${BALANCE.POWER_GEOTHERMAL_WATTS}W 생산 (분출구 위)`;
      case ItemId.BatteryItem:
        return '남는 전기를 모아 뒀다 써요';
      case ItemId.RelayItem:
        return `전기 ${BALANCE.POWER_RELAY_WATTS}W 사용 · 반경 ${BALANCE.RELAY_BUILD_RADIUS}`;
      case ItemId.PowerSwitchItem:
        return '우클릭으로 하위 차단';
      case ItemId.ElectricFenceItem:
        return `전기 ${BALANCE.POWER_FENCE_WATTS}W 사용 · 접촉 감전`;
      case ItemId.DischargeCoilItem:
        return `전기 ${BALANCE.POWER_COIL_WATTS}W 사용 · 반경 ${BALANCE.COIL_SHOCK_RADIUS} 방전 (아군 주의)`;
      case ItemId.OxygenGeneratorItem:
        return `전기 ${BALANCE.POWER_OXYGEN_GENERATOR_WATTS}W 사용 · 산소 ${BALANCE.OXYGEN_GENERATOR_RADIUS}타일`;
      case ItemId.ElectricLampItem:
        return `전기 ${BALANCE.POWER_ELECTRIC_LAMP_WATTS}W 사용 · 조명 ${BALANCE.ELECTRIC_LAMP_LIGHT_RADIUS}타일`;
      case ItemId.VibrationSensorItem:
        return `전기 ${BALANCE.POWER_VIBRATION_SENSOR_WATTS}W 사용 · 감지 ${BALANCE.VIBRATION_SENSOR_RADIUS}/노출 ${BALANCE.VIBRATION_SENSOR_FORCE_SURFACE_RADIUS}`;
      case ItemId.DecoyBeaconItem:
        return `전기 ${BALANCE.POWER_DECOY_BEACON_WATTS}W 사용 · 유인 ${BALANCE.DECOY_BEACON_LURE_RADIUS}타일`;
      case ItemId.GreatWallItem:
        return `방벽 HP ${BALANCE.GREAT_WALL_MAX_HP}`;
      case ItemId.SteelWallItem:
        return `방벽 HP ${BALANCE.STEEL_WALL_MAX_HP}`;
      case ItemId.ReinforcedWallItem:
        return `방벽 HP ${BALANCE.REINFORCED_WALL_MAX_HP}`;
      case ItemId.RocketPadItem:
        return `${BALANCE.ROCKET_MAX_STAGE}단계 탈출 로켓`;
      case ItemId.CoreKit:
        return '빈 땅을 눌러 기지 세우기';
      case ItemId.FuseItem:
        return '전선에 우클릭으로 장착 (0.5초 차단)';
      case ItemId.OxygenTank:
        return '저산소 소모 감소';
      default: {
        const use = materialUse(itemId);
        return use && `쓰는 곳: ${use}`;
      }
    }
  }

  /** 재료 그림이 칸에서 나와 만들 물건으로 모인다. */
  protected flyMaterials(from: HTMLElement): void {
    const goal = from.querySelector('.craft-stand')?.getBoundingClientRect();
    if (!goal || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    from.querySelectorAll<HTMLImageElement>('.craft-mat img').forEach((img, i) => {
      const at = img.getBoundingClientRect(), copy = img.cloneNode() as HTMLImageElement;
      copy.className = 'craft-fly';
      copy.style.left = `${at.left}px`; copy.style.top = `${at.top}px`;
      document.body.append(copy);
      const dx = goal.left + goal.width / 2 - at.left - at.width / 2, dy = goal.top + goal.height / 2 - at.top - at.height / 2;
      copy.animate([{ translate: '0 0' }, { translate: `${dx * 0.5}px ${dy * 0.5 - 26}px`, offset: 0.55 }, { translate: `${dx}px ${dy}px`, scale: '0.4', opacity: 0.4 }],
        { duration: 380, delay: i * 70, easing: 'ease-in', fill: 'both' }).finished.finally(() => copy.remove());
    });
  }

  /** 마인크래프트식: 클릭으로 집어 원하는 칸에 놓고, 우클릭은 반/한 개, Shift 클릭은 바로 옮긴다. */
  protected makeStorageSlot(sim: GameSimulation, ref: SlotRef, s: ItemStack): HTMLButtonElement {
    const held = this.heldSlot;
    const picked = held?.box === ref.box && held.index === ref.index;
    const button = this.makeSlotButton(s.id, s.count, picked, '', () => {}, undefined, s);
    const empty = isStackEmpty(s);
    button.setAttribute('aria-label', empty ? '빈 슬롯' : `${getItemDefinition(s.id).displayName}${isStockItem(s.id) ? ` Lv${s.lv ?? 1}` : ''} ${s.count}개`);
    button.setAttribute('aria-pressed', String(picked));
    const act = (event: MouseEvent, secondary: boolean): void => {
      if (event.detail || secondary) this.pointer = { x: event.clientX, y: event.clientY };
      else {
        // 키보드로 누르면 좌표가 없으므로 칸 위치를 쓴다.
        const box = button.getBoundingClientRect();
        this.pointer = { x: box.left, y: box.top };
      }
      const from = this.heldSlot;
      if (!secondary && event.shiftKey) {
        if (empty) return;
        if (ref.box === 'bag') this.transport.requestTransferToChest(ref.index);
        else this.transport.requestTransferToPlayer(ref.index);
        this.holdSlot(sim, null);
      } else if (!from) {
        if (empty) return;
        this.holdSlot(sim, { ...ref, id: s.id, chest: tileKey(sim.player.openChestCoord!), take: secondary ? Math.ceil(s.count / 2) : null });
      } else if (from.box === ref.box && from.index === ref.index) {
        this.holdSlot(sim, null);
      } else {
        const { box, index, take } = from;
        const source = box === 'chest' ? sim.getOpenChestInventory() : sim.player.inventory;
        const available = source?.getSlot(index).count ?? 0;
        const amount = secondary ? 1 : Math.min(take ?? available, available);
        const into = ref.box === 'chest' ? sim.getOpenChestInventory() : sim.player.inventory;
        const clash = !empty && s.id !== from.id;
        // 한 칸에 하나씩 드는 재료를 빈칸에 놓으면 같은 것을 모두 옮긴다.
        if (!secondary && take === null && empty && from.box !== ref.box && sim.player.inventory.stackSize(from.id) === 1 && getItemDefinition(from.id).maxStack > 1) {
          if (box === 'bag') this.transport.requestTransferToChest(index); else this.transport.requestTransferToPlayer(index);
          this.holdSlot(sim, null);
          this.forceRefresh();
          return;
        }
        const space = (into?.stackSize(from.id) ?? 0) - (empty ? 0 : s.count);
        // 일부만 들고는 다른 아이템과 바꿀 수 없고, 가득 찬 칸에는 놓을 수 없다. 이때는 계속 들고 있는다.
        if (clash ? amount < available : space <= 0) return;
        this.transport.requestMoveSlot({ box, index }, ref, !secondary && take === null ? 'all' : amount);
        // 우클릭으로 한 개씩 놓을 때는 남은 만큼 계속 들고 있는다.
        const left = secondary && !clash && take !== null ? take - 1 : take;
        this.holdSlot(sim, secondary && !clash && left !== 0 ? { ...from, take: left } : null);
      }
      this.forceRefresh();
    };
    button.addEventListener('click', (event) => act(event, false));
    button.addEventListener('contextmenu', (event) => { event.preventDefault(); act(event, true); });
    return button;
  }

  protected holdSlot(sim: GameSimulation, next: HeldSlot | null): void {
    this.heldSlot = next;
    const inventory = next?.box === 'chest' ? sim.getOpenChestInventory() : sim.player.inventory;
    const stack = next && inventory ? inventory.getSlot(next.index) : null;
    const chest = sim.player.openChestCoord;
    // 팀원이 먼저 가져갔거나 다른 상자를 열었으면 내려놓는다.
    if (!next || !stack || isStackEmpty(stack) || stack.id !== next.id || !chest || tileKey(chest) !== next.chest) {
      this.heldSlot = null;
      this.heldGhost?.remove();
      this.heldGhost = null;
      return;
    }
    if (!this.heldGhost) {
      this.heldGhost = document.createElement('div');
      this.heldGhost.className = 'held-item';
      this.heldGhost.setAttribute('aria-hidden', 'true');
      document.body.appendChild(this.heldGhost);
      window.addEventListener('pointermove', this.moveGhost);
    }
    const icon = document.createElement('img');
    icon.src = getItemIconUrl(stack.id);
    icon.alt = '';
    const count = document.createElement('span');
    count.textContent = String(Math.min(next.take ?? stack.count, stack.count));
    this.heldGhost.replaceChildren(icon, count);
    this.moveGhost();
  }

  protected makeSlotButton(
    id: number,
    count: number,
    selected: boolean,
    keyLabel: string,
    onClick: () => void,
    sim?: GameSimulation,
    stack?: ItemStack,
  ): HTMLButtonElement {
    const forge = stack?.forge, lv = forge ? Math.round(forgeLevel(forge)) : stack?.lv ?? 1;
    const def = getItemDefinition(id);
    const btn = document.createElement('button');
    btn.className = `slot-btn${selected ? ' selected' : ''}${findRelic(id) ? ' relic' : ''}`;
    if (keyLabel) {
      btn.innerHTML = `<span class="slot-key">${keyLabel}</span>`;
    }
    if (id !== 0 && count > 0) {
      const shortDesc = this.describeItemShort(id, sim, stack);
      btn.title = shortDesc
        ? `${def.displayName} ×${count} — ${shortDesc}`
        : `${def.displayName} ×${count}`;
      if (forge) {
        btn.title = `${forge.master ? '★ 걸작 ' : ''}${forge.name ? `‘${forge.name}’ ` : ''}${def.displayName} — ${forgeText(forge)} (만든 사람 ${forge.by})`;
        btn.classList.add('forged');
        btn.classList.toggle('master', !!forge.master);
      }
      const icon = document.createElement('img');
      icon.className = 'slot-icon';
      icon.src = getItemIconUrl(id as ItemId);
      icon.alt = def.displayName;
      icon.draggable = false;
      const name = document.createElement('div');
      name.className = 'slot-name';
      name.textContent = def.displayName;
      const c = document.createElement('span');
      c.className = 'slot-count';
      c.textContent = count > 1 ? `${count}` : '';
      btn.append(icon, name, c);
      // 레벨이 있는 것은 Lv1도 보인다. 감추면 레벨이 있는 줄 모른다.
      if (lv > 1 || forge || isStockItem(id)) { btn.append(levelTag(lv)); icon.alt = `${def.displayName} Lv${lv}`; btn.title = btn.title.replace(def.displayName, `${def.displayName} Lv${lv}`); }
    } else {
      const empty = document.createElement('span');
      empty.className = 'muted';
      empty.style.margin = 'auto';
      empty.textContent = '·';
      btn.append(empty);
    }
    btn.addEventListener('click', onClick);
    return btn;
  }
}
