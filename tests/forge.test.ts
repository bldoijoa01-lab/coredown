import { describe, expect, it } from 'vitest';
import {
  GameSimulation, ItemId, NEW_WORLD_LAYOUT, TileObjectType, createEmptyInput, createTileWithObject, deserializeSimulation, serializeSimulation, weaponFor,
} from '../src/core';

const smithy = () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  const at = { x: Math.floor(sim.player.x) + 1, y: Math.floor(sim.player.y), layer: 0 };
  const tile = sim.world.getTile(at);
  sim.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.Workbench));
  sim.player.inventory.setSlot(0, { id: ItemId.WoodSpear, count: 1 });
  for (const id of [ItemId.Crystal, ItemId.NestCrystal, ItemId.Claw]) sim['addStock'](id, 5);
  return sim;
};

describe('무기 특성', () => {
  it('takes three materials and changes the weapon', () => {
    const sim = smithy();
    expect(sim.tryForge(0, [ItemId.Crystal, ItemId.Crystal, ItemId.NestCrystal])).toBe(true);
    const spear = sim.player.inventory.getSlot(0);
    expect(spear.forge?.by).toBe(sim.player.name);
    expect(sim.stock.get(ItemId.Crystal)).toBe(3);
    const weapon = weaponFor(spear)!;
    expect(weapon.chain?.targets).toBe(3);
    expect(weapon.onHit?.leech).toBeGreaterThan(0);
  });

  it('keeps the forging through chests, saves and upgrades', () => {
    const sim = smithy();
    sim.tryForge(0, [ItemId.Claw, ItemId.Claw, ItemId.Claw]);
    const forge = sim.player.inventory.getSlot(0).forge;
    sim.player.inventory.transferSlotTo(0, sim.player.inventory);
    expect(sim.player.inventory.getSlotsSnapshot().filter((s) => s.id === ItemId.WoodSpear)).toEqual([{ id: ItemId.WoodSpear, count: 1, forge }]);
    sim['addStock'](ItemId.IronIngot, 10);
    Object.assign(sim, { nearStations: () => new Set(['workshop', 'advanced']), coreLockedRecipe: () => false });
    expect(sim.tryCraft('iron_sword')).toBe(0);
    sim['tickWorkshops'](10);
    expect(sim.player.inventory.countOf(ItemId.WoodSpear)).toBe(0);
    const sword = sim.player.inventory.getSlotsSnapshot().find((s) => s.id === ItemId.IronSword)!;
    expect(sword.forge).toEqual(forge);
    const loaded = deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }))));
    expect(loaded.player.inventory.getSlotsSnapshot().find((s) => s.id === ItemId.IronSword)?.forge).toEqual(forge);
  });

  it('burns what it hits', () => {
    const sim = smithy();
    sim['addStock'](ItemId.FineCrystal, 3);
    sim.tryForge(0, [ItemId.FineCrystal, ItemId.FineCrystal, ItemId.FineCrystal]);
    const e = sim.spawnEnemy('tank', sim.player.x - 1.4, sim.player.y, 0, {});
    sim.tick(0.05, { ...createEmptyInput(), primaryHeld: true, primaryPressed: true, aimWorldX: e.x, aimWorldY: e.y, selectedHotbarSlot: 0 });
    expect(e.burnSeconds).toBeGreaterThan(0);
  });
});
