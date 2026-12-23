import { describe, expect, it } from 'vitest';
import * as core from '../src/core';

const { ItemId, CraftResult } = core;
const world = () => {
  const sim = new core.GameSimulation(42, 256, { worldLayout: core.NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  return sim;
};
const stock = (sim: core.GameSimulation) => {
  for (const id of [ItemId.Wood, ItemId.Stone, ItemId.CopperOre, ItemId.IronOre, ItemId.NestCrystal, ItemId.BossHeart]) sim.stock.set(id, 300);
};
const build = (sim: core.GameSimulation) => {
  for (const id of [ItemId.Wood, ItemId.Stone]) sim.stock.set(id, 300);
  const c = sim.coreCoord!;
  const at = { x: c.x + 3, y: c.y + 4, layer: 0 };
  // 큰 건물이 들어갈 3×3칸을 비운다.
  for (let i = 0; i < 9; i++) {
    const c = { x: at.x - 1 + (i % 3), y: at.y - Math.floor(i / 3), layer: 0 };
    sim.world.setTile(c, { ...sim.world.getTile(c), object: core.TileObjectType.None, objectHp: 0, objectMaxHp: 0 });
  }
  sim.player.x = at.x + 2.5; sim.player.y = at.y + .5;
  expect(sim.orderBuilding('workshop')).toBe(1);
  expect(sim.tryBuild('workshop', at.x, at.y)).toBe(true);
};

describe('공방과 개인 장비', () => {
  it('makes gear only beside the workshop, each tier from the one before', () => {
    const sim = world(), bag = sim.player.inventory;
    stock(sim);
    expect(sim.tryCraft('iron_armor')).toBe(CraftResult.RequiresStation);
    build(sim);
    // 소총과 지뢰는 코어 Lv.2부터.
    expect([sim.tryCraft('bolt_rifle'), sim.tryCraft('shock_mine')]).toEqual([CraftResult.TechLocked, CraftResult.TechLocked]);
    sim['setCoreLevel'](2);
    expect(sim.tryCraft('shock_mine')).toBe(CraftResult.Success);
    for (const id of ['bolt_rifle', 'shotgun', 'pierce_rifle', 'iron_armor', 'core_armor']) expect(sim.tryCraft(id), id).toBe(CraftResult.Success);
    bag.addItem(ItemId.WoodSpear, 1);
    for (const id of ['iron_sword', 'great_sword']) expect(sim.tryCraft(id), id).toBe(CraftResult.Success);
    expect([ItemId.PierceRifle, ItemId.GreatSword, ItemId.CoreArmor].map((id) => bag.countOf(id))).toEqual([1, 1, 1]);
    expect([ItemId.BoltRifle, ItemId.Shotgun, ItemId.WoodSpear, ItemId.IronSword, ItemId.IronArmor].map((id) => bag.countOf(id))).toEqual([0, 0, 0, 0, 0]);
    expect(sim.stock.get(ItemId.BossHeart)).toBe(297);
    expect(sim.crafting.getRecipe('copper_sword')).toBeUndefined();
  });

  it('armor softens hits and the core armor saves once a day', () => {
    const sim = world(), p = sim.player;
    p.inventory.addItem(ItemId.IronArmor, 1);
    p.hp = 100; p.invulnTimer = 0;
    sim.damagePlayer(40, p.id);
    expect(p.hp).toBe(70);
    p.inventory.addItem(ItemId.CoreArmor, 1);
    p.hp = 10; p.invulnTimer = 0;
    sim.damagePlayer(100, p.id);
    expect([p.lifeState, p.hp]).toEqual(['alive', 30]);
    p.invulnTimer = 0;
    sim.damagePlayer(100, p.id);
    expect(p.lifeState).toBe('downed');
  });
});
