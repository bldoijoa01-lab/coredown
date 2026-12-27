import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import { giveKits } from './helpers/kits';
import { getStarterCrystal } from '../src/core/world/worldGenerator';

/** 붉은 크리스탈, 광맥 옆 채굴, 창고 가득. */
const world = (seed = 42) => {
  const sim = new core.GameSimulation(seed, 256, { worldLayout: 'crash_site' });
  const [x, y] = sim.world.generator.scoutRoute.wreck;
  sim.player.x = x + .5; sim.player.y = y + 1.5;
  sim.tick(.05, { ...core.createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true });
  sim.enemies.length = 0;
  sim.timeOfDay = .3;
  giveKits(sim);
  return sim;
};
describe('red crystal and legacy mining', () => {
  it('puts a crystal vein next to the ship and permits a miner beside it, not on it', () => {
    for (const seed of [1, 7, 42, 99, 1234, 2026, 31337]) {
      const sim = world(seed);
      const at = getStarterCrystal(seed, 'crash_site')!;
      expect(sim.world.getTile({ ...at, layer: 0 }).object).toBe(core.TileObjectType.CopperOreWall);
      sim.player.x = at.x + .5; sim.player.y = at.y + 2.5;
      sim.stock.set(core.ItemId.Wood, 500); sim.stock.set(core.ItemId.Stone, 500);
      expect(sim.tryBuild('miner', at.x, at.y)).toBe(false);
      expect(sim.tryBuild('miner', at.x, at.y + 1)).toBe(true);
    }
  });

  it('an old save gets its miner refunded, the vein back and ingots turned into crystal', () => {
    const sim = world();
    const coord = { ...getStarterCrystal(42, 'crash_site')!, layer: 0 };
    sim.world.setTile(coord, { ...sim.world.getTile(coord), object: core.TileObjectType.AutoMiner, objectHp: 100, objectMaxHp: 100 });
    sim.miners.set(core.tileKey(coord), { coord, vein: core.TileObjectType.CopperOreWall, progress: 0, stored: 0 });
    delete sim.nights!.handmadeAmmo;
    sim.stock.set(core.ItemId.CopperIngot, 7);
    sim.stock.set(core.ItemId.CopperOre, 1);
    sim.player.inventory.addItem(core.ItemId.CopperIngot, 3);
    const wood = sim.stock.get(core.ItemId.Wood) ?? 0, carried = sim.player.inventory.countOf(core.ItemId.CopperOre);
    const back = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(back.miners.size).toBe(0);
    expect(back.stock.get(core.ItemId.Wood)).toBe(wood + 30);
    expect(back.stock.get(core.ItemId.CopperOre)).toBe(8);
    expect(back.player.inventory.countOf(core.ItemId.CopperOre)).toBe(carried + 3);
    expect(back.world.getTile(coord).object).toBe(core.TileObjectType.CopperOreWall);
    expect(back.nights!.ammoReserve).toBe(200);
    const again = core.deserializeSimulation(core.serializeSimulation(back, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(again.stock.get(core.ItemId.Wood)).toBe(wood + 30);
    expect(again.nights!.ammoReserve).toBe(200);
  });

  it('keeps legacy automation and freight, migrates old factory orders and loads the reserve only once', () => {
    const sim = world(), base = sim.coreCoord!;
    const factory = { x: base.x + 3, y: base.y + 4, layer: 0 };
    const gatherer = { ...factory, x: factory.x - 1 };
    sim.world.setTile(factory, { ...sim.world.getTile(factory), ground: core.GroundType.Grass, object: core.TileObjectType.Assembler, size: { w: 2, h: 1 }, objectHp: 100, objectMaxHp: 100 });
    sim.world.setTile(gatherer, { ...sim.world.getTile(gatherer), object: core.TileObjectType.Gatherer, objectHp: 100, objectMaxHp: 100 });
    delete sim.nights!.handmadeAmmo;
    sim.nights!.mods = { [core.tileKey(factory)]: { kind: 'ammo', level: 2 } };
    sim.nights!.outposts = [{ x: 80, y: 80, born: 1, link: true, store: { [core.ItemId.Quartz]: 3 } }];
    sim.nights!.orders = [{ id: 'ammo', owner: sim.localPlayerId, left: 6 }];
    sim.nights!.ammo = { type: 'flame', charges: 9 };
    const wood = sim.stock.get(core.ItemId.Wood) ?? 0;
    const save = (w: core.GameSimulation) => core.serializeSimulation(w, { worldId: 'w', worldName: 'n', reason: 'manual' });
    const back = core.deserializeSimulation(save(sim));
    expect(back.world.getTile(factory).object).toBe(core.TileObjectType.Assembler);
    expect(back.world.getTile({ ...factory, x: factory.x + 1 }).object).toBe(core.TileObjectType.BuildingPart);
    expect(back.world.getTile(gatherer).object).toBe(core.TileObjectType.Gatherer);
    expect(back.stock.get(core.ItemId.Wood)).toBe(wood);
    expect(back.outposts[0]).toMatchObject({ link: true, store: { [core.ItemId.Quartz]: 3 } });
    expect(back.nights!.orders?.[0]).toMatchObject({ id: 'ammo_factory', left: 6 });
    expect(back.player.inventory.countOf(core.ItemId.FlameRounds)).toBe(9);
    const depot = { ...factory, y: factory.y - 1 };
    for (let dx = 0; dx <= 1; dx++) {
      const at = { ...depot, x: depot.x + dx };
      back.world.setTile(at, { ...back.world.getTile(at), ground: core.GroundType.Grass, object: core.TileObjectType.None });
    }
    back.player.x = depot.x + .5; back.player.y = depot.y - 1.5;
    back.player.inventory.addItem(core.ItemId.AmmoDepot, 1);
    expect(back.tryBuild('ammo', depot.x, depot.y)).toBe(true);
    expect(back.ammoRemaining).toBe(200);
    const again = core.deserializeSimulation(save(back));
    expect([again.nights!.ammoReserve, again.ammoRemaining]).toEqual([0, 200]);
    expect(again.player.inventory.countOf(core.ItemId.FlameRounds)).toBe(9);
  });
});
