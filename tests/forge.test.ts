import { describe, expect, it } from 'vitest';
import { STAT_XP } from '../src/core/simulation/skills';
import {
  GameSimulation, ItemId, NEW_WORLD_LAYOUT, TileObjectType, createEmptyInput, createTileWithObject, deserializeSimulation, serializeSimulation, weaponFor,
} from '../src/core';

const smithy = () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  const at = { x: Math.floor(sim.player.x) + 1, y: Math.floor(sim.player.y), layer: 0 };
  const tile = sim.world.getTile(at);
  sim.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.Workbench));
  sim.player.inventory.replaceAllSlots([]);
  for (const id of [ItemId.Wood, ItemId.Stone, ItemId.Fiber, ItemId.IronOre]) sim['addStock'](id, 200);
  for (const id of [ItemId.Crystal, ItemId.NestCrystal, ItemId.Claw, ItemId.Hide]) sim['addStock'](id, 10);
  return sim;
};
/** 주문하고 제작소가 다 만들 때까지 돌린다. */
const make = (sim: GameSimulation, ...args: Parameters<GameSimulation['tryAssemble']>) => {
  const ok = sim.tryAssemble(...args);
  sim['tickWorkshops'](20);
  return ok;
};
const slot = (sim: GameSimulation, id: ItemId) => sim.player.inventory.getSlotsSnapshot().findIndex((s) => s.id === id);

describe('부품 조합 무기', () => {
  it('날·자루·끈 재료가 성능과 특성을 정한다', () => {
    const sim = smithy();
    expect(make(sim, 'spear', [ItemId.Claw, ItemId.Wood, ItemId.Hide], [])).toBe(true);
    const spear = sim.player.inventory.getSlot(slot(sim, ItemId.WoodSpear));
    expect(spear.forge).toMatchObject({ by: sim.player.name, part: { prep: 0, level: 1, dur: 170, max: 170 } });
    expect(sim.stock.get(ItemId.Claw)).toBe(9);
    expect(sim.stock.get(ItemId.Wood)).toBe(272);
    const weapon = weaponFor(spear)!;
    expect(weapon.damage).toBeGreaterThan(18);
    expect(weapon.onHit?.crit).toBeGreaterThan(0);
  });

  it('조건에 안 맞는 재료는 넣을 수 없고, 만들수록 제작이 오른다', () => {
    const sim = smithy(), mats = [ItemId.Stone, ItemId.Wood, ItemId.Fiber];
    expect(make(sim, 'spear', [ItemId.Fiber, ItemId.Wood, ItemId.Fiber])).toBe(false);
    expect(make(sim, 'spear', [ItemId.Stone, ItemId.Wood])).toBe(false);
    for (let i = 0; i < 3; i++) expect(make(sim, 'club', mats)).toBe(true);
    expect([sim.statXp('craft'), sim.statLevel('craft')]).toEqual([3 * STAT_XP.GEAR, 4]);
    // 검은 전투 스탯이 있어야 한다.
    expect(make(sim, 'sword', mats)).toBe(false);
  });

  it('때릴 때마다 닳고, 다 닳으면 약해지며, 고치면 돌아온다', () => {
    const sim = smithy();
    make(sim, 'spear', [ItemId.Crystal, ItemId.Wood, ItemId.Fiber], []);
    const i = slot(sim, ItemId.WoodSpear), full = sim.player.inventory.getSlot(i);
    const e = sim.spawnEnemy('tank', sim.player.x - 1.4, sim.player.y, 0, {});
    e.hp = e.maxHp = 9999;
    sim.tick(0.05, { ...createEmptyInput(i), primaryHeld: true, primaryPressed: true, aimWorldX: e.x, aimWorldY: e.y });
    expect(sim.player.inventory.getSlot(i).forge!.part!.dur).toBe(full.forge!.part!.dur - 1);
    const worn = { ...full, forge: { ...full.forge!, part: { ...full.forge!.part!, dur: 0 } } };
    expect(weaponFor(worn)!.damage).toBeLessThan(weaponFor(full)!.damage);
    expect(weaponFor(worn)!.chain).toBeUndefined();
    sim.player.inventory.setSlot(i, worn);
    expect(sim.tryRepairWeapon(i)).toBe(true);
    expect(sim.player.inventory.getSlot(i).forge!.part!.dur).toBe(full.forge!.part!.max);
  });

  it('저장해도 남고, 옛 총은 활로 바뀐다', () => {
    const sim = smithy();
    make(sim, 'bow', [ItemId.Stone, ItemId.Wood, ItemId.Fiber], [], undefined, '첫 활');
    sim.player.inventory.addItem(ItemId.BoltRifle, 1);
    sim.player.inventory.addItem(ItemId.BasicAmmo, 12);
    const loaded = deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }))));
    const bag = loaded.player.inventory;
    expect(bag.countOf(ItemId.Bow)).toBe(2);
    expect(bag.countOf(ItemId.Arrow)).toBe(12);
    expect(bag.countOf(ItemId.BoltRifle) + bag.countOf(ItemId.BasicAmmo)).toBe(0);
    expect(bag.getSlotsSnapshot().find((s) => s.forge?.name === '첫 활')?.forge?.part).toBeDefined();
    expect(loaded.statXp('craft')).toBe(STAT_XP.GEAR);
  });

  it('제작소에서 시간이 걸리고, 취소하면 재료가 돌아오며 제작은 오르지 않는다', () => {
    const sim = smithy();
    expect(sim.tryAssemble('spear', [ItemId.Stone, ItemId.Wood, ItemId.Fiber], [])).toBe(true);
    expect(slot(sim, ItemId.WoodSpear)).toBe(-1);
    const stone = sim.stock.get(ItemId.Stone)!;
    expect(sim.cancelOrder('arm:spear')).toBe(true);
    expect(sim.stock.get(ItemId.Stone)).toBe(stone + 8);
    expect(sim.stock.get(ItemId.Fiber)).toBe(200);
    sim['tickWorkshops'](20);
    expect(slot(sim, ItemId.WoodSpear)).toBe(-1);
    expect(sim.statXp('craft')).toBe(0);
  });
});
