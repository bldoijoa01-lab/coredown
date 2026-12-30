import { isStockItem } from '../build';
import { FOCUS_FX } from '../focus';
import type { MoveAmount } from '../../items/inventory';
import type { SlotRef } from '../playerState';
import { packFor } from '../../combat/forge';
import { clampLevel, type LevelCost, type UsedLot } from '../../items/materialLevel';
import { BALANCE } from '../../config/balance';
import { Inventory } from '../../items/inventory';
import { ItemId, getItemDefinition, type ItemStack } from '../../items/itemTypes';
import { tileEquals, tileKey, type TileCoord } from '../../world/coords';
import { TileObjectType } from '../../world/types';
import { CARGO_LOOT, FIELD_CARGO_LOOT, getCargoCrates, getFieldCargoCrates } from '../../world/worldGenerator';
import type { AssemblerState, FurnaceState } from '../entities';
import { PlayerState } from '../playerState';
import { type RelicSource } from '../relics';
import { TOOL_GEAR_FX } from '../tools';
import { CHEST_INVENTORY_SLOTS, isStorageObject, crateFlag, LEDGER_MAX } from './shared';
import { SimState } from './state';

/** 팀 창고와 가방·상자·용광로 창에서 물건 옮기기. */
export abstract class SimStorage extends SimState {
  // 뒤 묶음이 채우는 것
  protected abstract spillDrop(p: PlayerState, stack: ItemStack): void;
  public abstract levelAt(x: number, y: number, layer?: number): number;
  protected abstract takeRelic(source: RelicSource, x: number, y: number): ItemStack;
  protected abstract addChips(count: number): void;

  protected validateOpenModalsFor(p: PlayerState): void {
    if (p.openChestCoord) {
      const c = p.openChestCoord;
      const dx = c.x + 0.5 - p.x;
      const dy = c.y + 0.5 - p.y;
      if (dx * dx + dy * dy > 3.5 * 3.5 || !isStorageObject(this.world.getTile(c).object)) {
        p.openChestCoord = null;
      }
    }
    if (p.openFurnaceCoord) {
      const f = p.openFurnaceCoord;
      const dx = f.x + 0.5 - p.x;
      const dy = f.y + 0.5 - p.y;
      if (dx * dx + dy * dy > 3.5 * 3.5 || this.world.getTile(f).object !== TileObjectType.Furnace) {
        p.openFurnaceCoord = null;
      }
    }
    if (p.openCoreConsole) {
      if (!this.coreCoord) {
        p.openCoreConsole = false;
      } else {
        const dx = this.coreCoord.x + 0.5 - p.x;
        const dy = this.coreCoord.y + 0.5 - p.y;
        if (dx * dx + dy * dy > 4.5 * 4.5) {
          p.openCoreConsole = false;
        }
      }
    }
    if (p.openRocketConsole) {
      if (!this.rocketState) {
        p.openRocketConsole = false;
      } else {
        const dx = this.rocketState.coord.x + 0.5 - p.x;
        const dy = this.rocketState.coord.y + 0.5 - p.y;
        if (dx * dx + dy * dy > BALANCE.ROCKET_BOARD_RADIUS * BALANCE.ROCKET_BOARD_RADIUS) {
          p.openRocketConsole = false;
        }
      }
    }
    if (p.openAssemblerCoord) {
      const a = p.openAssemblerCoord;
      const dx = a.x + 0.5 - p.x;
      const dy = a.y + 0.5 - p.y;
      if (dx * dx + dy * dy > 3.5 * 3.5 || this.world.getTile(a).object !== TileObjectType.Assembler) {
        p.openAssemblerCoord = null;
      }
    }
    if (p.openResearchCoord) {
      const rc = p.openResearchCoord;
      const dx = rc.x + 0.5 - p.x;
      const dy = rc.y + 0.5 - p.y;
      if (dx * dx + dy * dy > 4.0 * 4.0 || this.world.getTile(rc).object !== TileObjectType.ResearchStation) {
        p.openResearchCoord = null;
      }
    }
  }

  /** 손에 든 탐험 도구를 착용한다. 자리가 차 있으면 가장 먼저 찬 것과 바꾼다. */
  protected wearTool(p: PlayerState): void {
    const id = p.inventory.getSlot(p.selectedHotbarSlot).id;
    if (p.tools.includes(id)) {
      this.emitToast('같은 도구를 이미 착용했어요.', p.id);
      return;
    }
    const { forge } = p.inventory.getSlot(p.selectedHotbarSlot);
    p.inventory.removeAt(p.selectedHotbarSlot, 1);
    const old = p.tools.length >= TOOL_GEAR_FX.SLOTS ? p.tools.shift() : undefined;
    if (old !== undefined) p.inventory.addStack(this.takenOff(p, old));
    if (id === ItemId.Backpack) p.packForge = forge;
    p.tools.push(id);
    this.emitToast(`${getItemDefinition(id).displayName} 착용!`, p.id);
  }

  /** 벗은 것. 배낭은 무엇으로 만들었는지를 되돌려 받는다. */
  protected takenOff(p: PlayerState, id: ItemId): ItemStack {
    const forge = id === ItemId.Backpack ? p.packForge : undefined;
    if (id === ItemId.Backpack) p.packForge = undefined;
    return { id, count: 1, ...(forge ? { forge } : {}) };
  }

  public takeOffTool(index: number, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId), id = p?.tools[index];
    if (!p?.isAlive || id === undefined) return false;
    if (!p.inventory.canFit(id, 1)) {
      this.emitToast('가방에 자리가 없어요.', playerId);
      return false;
    }
    p.tools.splice(index, 1);
    p.inventory.addStack(this.takenOff(p, id));
    return true;
  }

  /** 신호기를 찼거나 탐험 특화가 깊은 팀은 어디서든 기지로 돌아올 수 있다. */
  public canRecall(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    return !!p && p.layer <= 0 && (p.tools.includes(ItemId.SignalBeacon) || this.focusRank('explore') > 1);
  }

  /** 어디서든 기지로. */
  public recallBase(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId), core = this.coreCoord;
    if (!p?.isAlive || !core || !this.canRecall(playerId)) return false;
    if (p.recallCooldown > 0) {
      this.emitToast(`귀환 신호가 충전 중이에요. ${Math.ceil(p.recallCooldown)}초`, playerId);
      return false;
    }
    this.closeModals(playerId);
    p.layer = core.layer;
    p.x = core.x + 0.5;
    p.y = core.y + 1.5;
    p.moveEpoch++;
    p.recallCooldown = p.tools.includes(ItemId.SignalBeacon) ? TOOL_GEAR_FX.RECALL_COOLDOWN : FOCUS_FX.RECALL_SECONDS;
    this.emitToast('기지로 돌아왔어요.', playerId);
    return true;
  }

  protected withBackpack(p: PlayerState, count: number): number {
    return p.tools.includes(ItemId.Backpack) ? Math.round(count * packFor(p.packForge)) : count;
  }

  /** 가방과 팀 창고를 합친 수. lv를 주면 그 레벨만 센다. */
  public teamCount(id: ItemId, playerId = this.localPlayerId, lv?: number): number {
    const p = this.players.get(playerId), own = p?.inventory.countOf(id, lv) ?? 0;
    // 훈련장에서는 팀 창고를 쓰지 않는다.
    return p && p.layer > 0 ? own : own + (lv === undefined ? this.stock.get(id) ?? 0 : this.stock.countAt(id, lv));
  }

  /** 모자란 첫 재료. 레벨을 고른 것을 먼저 떼어 놓고 나머지를 센다. */
  public shortOf(cost: readonly LevelCost[], playerId = this.localPlayerId): LevelCost | undefined {
    return cost.find((c) => c.lv !== undefined ? this.teamCount(c.id, playerId, c.lv) < c.count
      : this.teamCount(c.id, playerId) - cost.reduce((sum, o) => sum + (o.id === c.id && o.lv !== undefined ? o.count : 0), 0) < c.count);
  }

  /** 창고에서 먼저 쓰고, 모자란 만큼 가방에서 꺼낸다. 레벨을 고르지 않은 것은 낮은 레벨부터 쓴다. 쓴 것을 돌려준다. */
  protected spend(p: PlayerState, cost: readonly LevelCost[]): UsedLot[] {
    const used: UsedLot[] = [];
    for (const { id, count, lv } of [...cost].sort((a, b) => Number(b.lv !== undefined) - Number(a.lv !== undefined))) {
      const lots = p.layer > 0 ? [] : this.stock.take(id, count, lv), fromStock = lots.reduce((sum, l) => sum + l[2], 0);
      if (fromStock) this.logStock(p.name, id, fromStock);
      used.push(...lots, ...(count > fromStock ? p.inventory.takeItem(id, count - fromStock, lv) : []));
    }
    return used;
  }

  /** 설비에 넣을 재료를 쓴다. 2단계 규칙에서는 창고 것도 쓴다. 모자라면 아무것도 쓰지 않는다. */
  protected takeMaterial(p: PlayerState, id: ItemId, count: number): boolean {
    if (this.teamCount(id, p.id) < count) return false;
    this.spend(p, [{ id, count }]);
    return true;
  }

  /** 누가 창고에서 무엇을 썼는지. 같은 날 같은 사람·재료는 합친다. */
  protected logStock(name: string, id: ItemId, count: number): void {
    const n = this.nights;
    if (!n) return;
    const ledger = (n.ledger ??= []);
    const at = ledger.findIndex((l) => l.day === this.day && l.name === name && l.id === id);
    const before = at < 0 ? 0 : ledger.splice(at, 1)[0]!.count;
    ledger.push({ day: this.day, name, id, count: before + count });
    if (ledger.length > LEDGER_MAX) ledger.splice(0, ledger.length - LEDGER_MAX);
  }

  /** 창고에 넣는다. 가득 찼으면 더 낮은 레벨을 밀어내고 들어간다. */
  protected addStock(id: ItemId, count: number, lv = 1): number {
    const added = Math.max(0, Math.min(count, this.stockCap - (this.stock.get(id) ?? 0)));
    this.stock.put(id, added, lv);
    let left = count - added;
    for (let low = 1; low < lv && left > 0; low++) {
      const out = this.stock.take(id, left, low).reduce((sum, l) => sum + l[2], 0);
      this.stock.put(id, out, lv);
      left -= out;
    }
    return count - left;
  }

  /** 코어 곁에서 가방의 재료를 모두 창고에 넣는다. */
  public depositStock(playerId = this.localPlayerId): number {
    const p = this.players.get(playerId);
    const core = this.coreCoord;
    if (!p || !core || !p.isAlive || p.layer !== core.layer) return 0;
    if (Math.hypot(core.x + 0.5 - p.x, core.y + 0.5 - p.y) > BALANCE.ROCKET_BOARD_RADIUS) {
      this.emitToast('코어 곁에서 넣을 수 있어요.', playerId);
      return 0;
    }
    let total = 0;
    for (const [slot, stack] of p.inventory.getSlotsSnapshot().entries()) {
      if (!isStockItem(stack.id) || stack.count <= 0) continue;
      const added = this.addStock(stack.id, stack.count, stack.lv);
      if (added) p.inventory.removeAt(slot, added);
      total += added;
    }
    this.emitToast(total ? `창고에 재료 ${total}개를 넣었어요.` : '넣을 재료가 없어요.', playerId);
    return total;
  }

  /** 코어 곁에서 창고의 재료를 가방으로 꺼낸다. 가방에 들어간 만큼만 빠진다. */
  public withdrawStock(id: ItemId, count: number, playerId = this.localPlayerId, level: unknown = undefined): number {
    const p = this.players.get(playerId);
    const core = this.coreCoord;
    const lv = level === undefined ? Math.max(1, this.stock.levels(id).findIndex((n) => n > 0) + 1) : clampLevel(level);
    const want = Math.min(Math.floor(count), this.stock.countAt(id, lv));
    if (!p || !core || !p.isAlive || p.layer !== core.layer || !(want > 0)) return 0;
    if (Math.hypot(core.x + 0.5 - p.x, core.y + 0.5 - p.y) > BALANCE.ROCKET_BOARD_RADIUS) {
      this.emitToast('코어 곁에서 꺼낼 수 있어요.', playerId);
      return 0;
    }
    const taken = want - p.inventory.addItem(id, want, lv);
    if (taken) { this.stock.take(id, taken, lv); this.logStock(p.name, id, taken); }
    this.emitToast(taken ? `${getItemDefinition(id).displayName}${lv > 1 ? ` Lv${lv}` : ''} ${taken}개를 꺼냈어요.` : '가방이 가득 찼어요.', playerId);
    return taken;
  }

  protected giveStack(p: PlayerState, stack: ItemStack): void {
    const left = p.inventory.addStack(stack);
    if (left) this.spillDrop(p, { ...stack, count: left });
  }

  /** 화물 상자는 처음 열 때 내용물이 채워진다. 꺼내는 건 일반 상자와 같다. */
  protected fillCargoCrate(coord: TileCoord): void {
    const at = (c: { x: number; y: number }) => c.x === coord.x && c.y === coord.y;
    const start = getCargoCrates(this.world.seed, this.world.generator.layout).findIndex(at);
    const fieldIndex = getFieldCargoCrates(this.world.seed, this.world.generator.layout).findIndex(at);
    const loot = start >= 0 ? CARGO_LOOT[start] : FIELD_CARGO_LOOT[fieldIndex];
    const chest = this.chests.get(tileKey(coord))!;
    // 건물 목록으로 짓는 규칙에서는 첫 대포를 직접 짓는다.
    for (const { id, count } of loot ?? []) if (start < 0 || id !== ItemId.TurretItem) chest.addItem(id, count, isStockItem(id) ? this.levelAt(coord.x, coord.y) : 1);
    if (start < 0 && fieldIndex === 1) {
      const relic = this.takeRelic('hold', coord.x, coord.y);
      chest.addItem(relic.id, relic.count);
    }
    // 화물칸은 두 상자에 하나씩.
    if (fieldIndex === 0 || fieldIndex === 2) this.addChips(1);
    this.guideFlags.add('gather');
    for (const listener of this.milestoneListeners) listener();
  }

  public isCrateEmptied(coord: TileCoord): boolean {
    return this.guideFlags.has(crateFlag(coord));
  }

  /** 한 번도 비워진 적 없는 화물 상자. */
  protected uncheckedCrates(): TileCoord[] {
    return getCargoCrates(this.world.seed, this.world.generator.layout)
      .map((c) => ({ ...c, layer: 0 }))
      .filter((c) => !this.isCrateEmptied(c) && this.world.getTile(c).object === TileObjectType.CargoCrate);
  }

  /** 아직 열지 않았거나 재료가 남은 화물 상자 수. */
  public get cargoCratesLeft(): number {
    return this.uncheckedCrates().filter((c) => !this.chests.get(tileKey(c))?.isEmpty).length;
  }

  protected toggleChestFor(p: PlayerState, coord: TileCoord): void {
    if (p.openChestCoord && tileEquals(p.openChestCoord, coord)) {
      p.openChestCoord = null;
      return;
    }
    const key = tileKey(coord);
    if (!this.chests.has(key)) {
      this.chests.set(key, new Inventory(CHEST_INVENTORY_SLOTS));
      if (this.world.getTile(coord).object === TileObjectType.CargoCrate) this.fillCargoCrate(coord);
    }
    p.openChestCoord = { ...coord };
  }

  public getOpenChestInventory(playerId = this.localPlayerId): Inventory | null {
    const p = this.players.get(playerId);
    if (!p?.openChestCoord) return null;
    return this.chests.get(tileKey(p.openChestCoord)) ?? null;
  }

  public getOpenFurnaceState(_playerId = this.localPlayerId): FurnaceState | null {
    return null;
  }

  public closeChest(playerId = this.localPlayerId): void {
    const p = this.players.get(playerId);
    if (p) p.openChestCoord = null;
  }

  public closeModals(playerId = this.localPlayerId): void {
    const p = this.players.get(playerId);
    if (p) {
      p.openChestCoord = null;
      p.openFurnaceCoord = null;
      p.openCoreConsole = false;
      p.openRocketConsole = false;
      p.openAssemblerCoord = null;
      p.openResearchCoord = null;
    }
  }

  public getOpenAssemblerState(_playerId = this.localPlayerId): AssemblerState | null {
    return null;
  }

  public getOpenResearchCoord(_playerId = this.localPlayerId): TileCoord | null {
    return null;
  }

  public isResearchStationPowered(coord: TileCoord): boolean {
    const key = tileKey(coord);
    if (!this.researchStations.has(key)) return false;
    return this.power.satisfactionOf(key) >= BALANCE.POWER_MIN_OPERATING_SATISFACTION;
  }

  public tryTransferPlayerToChest(playerSlotIndex: number, playerId = this.localPlayerId): number {
    if (!Number.isInteger(playerSlotIndex)) return 0;
    const p = this.players.get(playerId);
    const chest = this.getOpenChestInventory(playerId);
    if (!p || !chest) return 0;
    return p.inventory.transferKindTo(playerSlotIndex, chest);
  }

  public tryTransferChestToPlayer(chestSlotIndex: number, playerId = this.localPlayerId): number {
    if (!Number.isInteger(chestSlotIndex)) return 0;
    const p = this.players.get(playerId);
    const chest = this.getOpenChestInventory(playerId);
    if (!p || !chest) return 0;
    return chest.transferSlotTo(chestSlotIndex, p.inventory);
  }

  /** 가방·열린 상자 사이에서 원하는 칸으로 옮긴다. 네트워크에서 온 값이라 모양을 확인한다. */
  public tryMoveSlot(from: SlotRef, to: SlotRef, amount: MoveAmount, playerId = this.localPlayerId): number {
    const p = this.players.get(playerId);
    if (!p || (amount !== 'all' && !(Number.isInteger(amount) && amount > 0))) return 0;
    const pick = (ref: SlotRef | undefined): Inventory | null =>
      !ref || !Number.isInteger(ref.index) || ref.index < 0 ? null
        : ref.box === 'bag' ? p.inventory
        : ref.box === 'chest' ? this.getOpenChestInventory(playerId) : null;
    const source = pick(from);
    const target = pick(to);
    return source && target ? source.moveTo(from.index, target, to.index, amount) : 0;
  }
}
