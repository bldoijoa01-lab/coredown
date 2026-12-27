import { VEIN_ORES } from '../industry';
import { ROUND_ITEMS } from '../build';
import { OUTPOST } from '../outposts';
import { findResearch } from '../research';
import { tileKey } from '../../world/coords';
import { ROCKET_STAGE_SPECS } from '../../items/craftingSystem';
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
    const retired = new Map([
      ['miner', { item: ItemId.MinerItem, wood: 30, stone: 20 }],
      ['gatherer', { item: ItemId.GathererItem, wood: 20, stone: 0 }],
      ['ammo', { item: ItemId.AmmoFactoryItem, wood: 10, stone: 20 }],
    ]);
    const refund = (id: string, count: number, level = 1): void => {
      const cost = retired.get(id);
      if (!cost) return;
      const times = count * (1 + level * (level - 1) / 2);
      // 이전에 지불한 값은 창고 한도를 넘겨도 보존한다.
      this.stock.put(ItemId.Wood, cost.wood * times, 1);
      this.stock.put(ItemId.Stone, cost.stone * times, 1);
    };
    for (const { coord, newTile } of this.world.getModifiedTiles()) {
      const mod = this.buildingMod(coord), key = tileKey(coord);
      const id = newTile.object === TileObjectType.AutoMiner ? 'miner' : newTile.object === TileObjectType.Gatherer ? 'gatherer'
        : newTile.object === TileObjectType.Assembler && mod?.kind === 'ammo' ? 'ammo' : undefined;
      if (!id) continue;
      refund(id, 1, mod?.level);
      const miner = this.miners.get(key);
      const ore = miner ? VEIN_ORES[miner.vein] : undefined;
      if (ore !== undefined && miner?.stored) this.stock.put(ore, miner.stored, 1);
      const remains = miner && !miner.face ? miner.vein : TileObjectType.None;
      this.world.setTile(coord, createTileWithObject(newTile.ground, newTile.biome, remains));
      this.miners.delete(key);
      this.assemblers.delete(key);
      this.power.removeNode(key);
      if (n.mods) delete n.mods[key];
    }
    for (const inv of [...[...this.players.values()].map((p) => p.inventory), ...this.chests.values()]) {
      for (const [id, { item }] of retired) {
        const count = inv.countOf(item);
        if (count > 0) { refund(id, count); inv.removeItem(item, count); }
      }
    }
    for (const bag of this.dropBags) bag.items = bag.items.filter((stack) => {
      const id = [...retired].find(([, cost]) => cost.item === stack.id)?.[0];
      if (!id) return true;
      refund(id, stack.count);
      return false;
    });
    for (const kits of Object.values(n.kits ?? {})) for (const id of retired.keys()) {
      if (kits[id]) { refund(id, kits[id]!); delete kits[id]; }
    }
    n.orders = n.orders?.filter((order) => {
      if (!retired.has(order.id)) return true;
      if (order.used) for (const [id, lv, count] of order.used) this.stock.put(id, count, lv);
      else refund(order.id, 1);
      return false;
    });
    for (const post of this.outposts) {
      if (post.link) for (const { id, count } of OUTPOST.LINK_COST) this.stock.put(id, count, 1);
      for (const [id, count] of Object.entries(post.store)) if (count) this.stock.put(Number(id) as ItemId, count, 1);
      post.store = {};
      delete post.link;
    }
    const tech = n.tech;
    if (tech) {
      if (tech.current === 'better_miner') tech.current = null;
      for (const [key, paid] of Object.entries(tech.paid)) {
        const costs = findResearch(key)?.cost ?? [];
        for (const [item, amount] of Object.entries(paid)) {
          const id = Number(item) as ItemId, keep = costs.find((c) => c.id === id)?.count ?? 0;
          if (amount > keep) { this.stock.put(id, amount - keep, 1); paid[id] = keep; }
        }
      }
      delete tech.paid.better_miner;
    }
    const rocket = this.rocketState;
    if (rocket?.paid) for (const [item, amount] of Object.entries(rocket.paid)) {
      const id = Number(item) as ItemId, keep = ROCKET_STAGE_SPECS[rocket.stage]?.ingredients.find((c) => c.id === id)?.count ?? 0;
      if (amount > keep) { this.stock.put(id, amount - keep, 1); rocket.paid[id] = keep; }
    }
    n.ammoReserve = 200;
    if (n.ammo?.charges) this.giveStack(this.player, { id: ROUND_ITEMS[n.ammo.type], count: n.ammo.charges });
    delete n.ammo;
    n.handmadeAmmo = true;
  }
}
