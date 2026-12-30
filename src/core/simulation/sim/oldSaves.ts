import { VEIN_ORES } from '../industry';
import { findBuilding, isStockItem, ROUND_ITEMS } from '../build';
import { HAND_SLOTS } from '../../items/bag';
import { craftedByItem } from '../../combat/crafted';
import { ItemId, type ItemStack, type Forge } from '../../items/itemTypes';
import { TileObjectType } from '../../world/types';
import { adoptStats } from '../skills';
import { createTileWithObject } from '../../world/worldGenerator';
import { RETIRED_MODULES, type RemovedModules } from './shared';
import { SimCrafting } from './crafting';

/** 예전 저장을 지금 규칙으로 옮기기. */
export abstract class SimOldSaves extends SimCrafting {
  /** 옛 저장: 숙련을 스탯으로 옮기고, 이미 만든 무기는 레벨이 낮아도 쓸 수 있게 표시한다. */
  protected adoptPersonalStats(): void {
    if (!this.nights || !adoptStats(this.nights)) return;
    this.keepOldArms();
  }

  /** 이미 만든 무기는 칸이 없어도 누구나 쓰게 한다. */
  protected keepOldArms(): void {
    const made = (item: ItemStack): boolean => !!item.forge && craftedByItem(item.id)?.kind === 'weapon';
    const keep = (forge: Forge): Forge => ({ ...forge, old: true });
    for (const inventory of [...[...this.players.values()].map((p) => p.inventory), ...this.chests.values()]) inventory.getSlotsSnapshot().forEach((slot, i) => {
      if (made(slot)) inventory.setSlot(i, { ...slot, forge: keep(slot.forge!) });
    });
    for (const bag of this.dropBags) for (const item of bag.items) if (made(item)) item.forge = keep(item.forge!);
    for (const order of this.nights?.orders ?? []) if (order.forge?.part) order.forge = keep(order.forge);
  }

  /** 옛 저장: 없앤 드론 격납고·통신 안테나·온실에 넣은 재료와 드론이 모은 것을 창고에 돌려주고 자리를 비운다. */
  /** 총을 없앤 뒤의 옛 저장: 총은 활로, 총알은 화살로, 던지는 무기·지뢰는 재료로 바꾼다. */
  protected adoptDurangoArms(): void {
    const guns: ReadonlySet<ItemId> = new Set([ItemId.BoltRifle, ItemId.Shotgun, ItemId.PierceRifle]);
    const rounds: ReadonlySet<ItemId> = new Set([ItemId.BasicAmmo, ItemId.ShotgunAmmo]);
    const boom: ReadonlySet<ItemId> = new Set([ItemId.FragGrenade, ItemId.Molotov, ItemId.ShockMine]);
    const inventories = [...[...this.players.values()].map((p) => p.inventory), ...this.chests.values()];
    for (const inventory of inventories) inventory.getSlotsSnapshot().forEach((slot, i) => {
      if (guns.has(slot.id)) inventory.setSlot(i, { ...slot, id: ItemId.Bow });
      else if (rounds.has(slot.id)) inventory.setSlot(i, { ...slot, id: ItemId.Arrow });
      else if (boom.has(slot.id)) {
        inventory.setSlot(i, { id: ItemId.None, count: 0 });
        this.addStock(ItemId.Stone, slot.count * 5);
        this.addStock(ItemId.Wood, slot.count * 3);
      }
    });
    for (const bag of this.dropBags) for (const item of bag.items) {
      if (guns.has(item.id)) item.id = ItemId.Bow;
      else if (rounds.has(item.id) || boom.has(item.id)) item.id = boom.has(item.id) ? ItemId.Stone : ItemId.Arrow;
    }
  }

  public adoptRemovedModules(old: RemovedModules): void {
    const refund = (id: ItemId, count: number): void => { if (count > 0) this.stock.set(id, (this.stock.get(id) ?? 0) + count); };
    for (const given of [old.hangarContributions, old.antennaContributions, old.greenhouseContributions]) for (const [id, count] of given ?? []) refund(id, count);
    old.hangar?.stock.forEach((count, i) => refund([ItemId.Wood, ItemId.Stone, ItemId.Fiber][i]!, count));
    for (const slot of old.greenhouse?.slots ?? []) if (slot.crop !== ItemId.None) refund(slot.crop, 1);
    const core = this.coreCoord;
    if (!core) return;
    for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3]] as const) {
      const at = { x: core.x + dx, y: core.y + dy, layer: core.layer };
      const tile = this.world.getTile(at);
      if (RETIRED_MODULES.has(tile.object)) this.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.None));
    }
  }

  /** 옛 저장: 구리 주괴는 붉은 크리스탈로. */
  public adoptCrystalRules(): void {
    this.adoptDurangoArms();
    this.adoptPersonalStats();
    this.adoptLevels();
    this.adoptSkillBooks();
    // 예전의 열 개 묶음을 한 칸에 하나씩 펼친다.
    for (const { inventory } of this.players.values()) if (inventory.getSlotsSnapshot().some((s, i) => i >= HAND_SLOTS && isStockItem(s.id) && s.count > inventory.stackSize(s.id))) inventory.sortBag();
    const ingots = this.stock.get(ItemId.CopperIngot) ?? 0;
    if (ingots) {
      this.stock.delete(ItemId.CopperIngot);
      this.stock.set(ItemId.CopperOre, (this.stock.get(ItemId.CopperOre) ?? 0) + ingots);
    }
    for (const inventory of [...[...this.players.values()].map((p) => p.inventory), ...this.chests.values()]) {
      const slots = inventory.getSlotsSnapshot();
      if (slots.some((slot) => slot.id === ItemId.CopperIngot)) inventory.replaceAllSlots(slots.map((slot) => (slot.id === ItemId.CopperIngot ? { ...slot, id: ItemId.CopperOre } : { ...slot })));
    }
  }

  public adoptHandmadeAmmo(legacyWithoutNights = false): void {
    const n = this.nights;
    if (!n || (n.handmadeAmmo && !legacyWithoutNights)) return;
    // 아주 옛 광맥 위 채굴기만 환급한다. 옆에 놓인 설비와 전초기지 전송은 그대로 둔다.
    for (const [key, miner] of this.miners) {
      if (miner.vein === TileObjectType.None || miner.face) continue;
      const tile = this.world.getTile(miner.coord);
      if (tile.object !== TileObjectType.AutoMiner) continue;
      const level = this.buildingMod(miner.coord)?.level ?? 1;
      for (const c of findBuilding('miner')!.cost) this.stock.put(c.id, c.count * (1 + level * (level - 1) / 2), 1);
      const ore = VEIN_ORES[miner.vein];
      if (ore !== undefined && miner.stored) this.stock.put(ore, miner.stored, 1);
      this.world.setTile(miner.coord, createTileWithObject(tile.ground, tile.biome, miner.vein));
      this.miners.delete(key);
      this.power.removeNode(key);
      if (n.mods) delete n.mods[key];
    }
    // #261 전의 'ammo' 예약과 키트는 탄약고가 아닌 공장이었다.
    n.orders = n.orders?.map((order) => order.id === 'ammo' ? { ...order, id: 'ammo_factory' } : order);
    for (const kits of Object.values(n.kits ?? {})) if (kits.ammo) {
      kits.ammo_factory = (kits.ammo_factory ?? 0) + kits.ammo;
      delete kits.ammo;
    }
    n.ammoReserve = 200;
    if (n.ammo?.charges) this.giveStack(this.player, { id: ROUND_ITEMS[n.ammo.type], count: n.ammo.charges });
    delete n.ammo;
    n.handmadeAmmo = true;
  }
}
