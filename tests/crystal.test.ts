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
const run = (sim: core.GameSimulation, seconds: number) => { for (let i = 0; i < seconds * 10; i++) sim.tick(.1, core.createEmptyInput()); };

describe('red crystal and side mining', () => {
  it('puts a crystal vein next to the ship with four free faces', () => {
    for (const seed of [1, 7, 42, 99, 1234, 2026, 31337]) {
      const sim = world(seed);
      const at = getStarterCrystal(seed, 'crash_site')!;
      expect(sim.world.getTile({ ...at, layer: 0 }).object).toBe(core.TileObjectType.CopperOreWall);
      sim.player.x = at.x + .5; sim.player.y = at.y + 2.5;
      sim.stock.set(core.ItemId.Wood, 500); sim.stock.set(core.ItemId.Stone, 500);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) expect(sim.tryBuild('miner', at.x + dx!, at.y + dy!)).toBe(true);
    }
  });

  it('miners stop when the warehouse is full and resume when there is room', () => {
    const sim = world();
    const at = getStarterCrystal(42, 'crash_site')!;
    expect(sim.tryBuild('miner', at.x, at.y)).toBe(false);
    expect(sim.tryBuild('miner', at.x - 1, at.y)).toBe(true);
    const miner = [...sim.miners.values()][0]!;
    sim.stock.set(core.ItemId.CopperOre, 500);
    run(sim, 12);
    expect(sim.minerFull(miner)).toBe(true);
    expect(miner.stored).toBe(0);
    sim.stock.set(core.ItemId.CopperOre, 0);
    run(sim, 11);
    expect(sim.stock.get(core.ItemId.CopperOre)).toBe(2);
  });

  it('an old save gets its miner refunded, the vein back and ingots turned into crystal', () => {
    const sim = world();
    const at = getStarterCrystal(42, 'crash_site')!;
    sim.tryBuild('miner', at.x - 1, at.y);
    const miner = [...sim.miners.values()][0]!;
    delete miner.face;
    Object.assign(miner, { vein: core.TileObjectType.CopperOreWall });
    sim.stock.set(core.ItemId.CopperIngot, 7);
    sim.stock.set(core.ItemId.CopperOre, 1);
    sim.player.inventory.addItem(core.ItemId.CopperIngot, 3);
    const wood = sim.stock.get(core.ItemId.Wood) ?? 0, carried = sim.player.inventory.countOf(core.ItemId.CopperOre);
    const back = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(back.miners.size).toBe(0);
    expect(back.stock.get(core.ItemId.Wood)).toBe(wood + 30);
    expect(back.stock.get(core.ItemId.CopperOre)).toBe(8);
    expect(back.player.inventory.countOf(core.ItemId.CopperOre)).toBe(carried + 3);
    expect(back.world.getTile(miner.coord).object).toBe(core.TileObjectType.CopperOreWall);
  });
});

describe('bullets from the factory', () => {
  it('fills a gun carrier near the core up to the carry limit', () => {
    const sim = world();
    const c = sim.coreCoord!;
    const at = { x: c.x + 3, y: c.y - 3, layer: 0 };
    sim.world.setTile(at, { ...sim.world.getTile(at), object: core.TileObjectType.None, objectHp: 0, objectMaxHp: 0 });
    sim.player.x = at.x - 1.5; sim.player.y = at.y + .5;
    sim.stock.set(core.ItemId.Wood, 100); sim.stock.set(core.ItemId.Stone, 100); sim.stock.set(core.ItemId.CopperOre, 50);
    expect(sim.tryBuild('ammo', at.x, at.y)).toBe(true);
    sim.player.inventory.addItem(core.ItemId.BoltRifle, 1);
    run(sim, 9);
    expect(sim.player.inventory.countOf(core.ItemId.BasicAmmo)).toBe(core.AMMO.BULLETS);
    run(sim, 80);
    expect(sim.player.inventory.countOf(core.ItemId.BasicAmmo)).toBe(core.BULLET_CARRY[core.ItemId.BasicAmmo]);
    sim.player.x = c.x + 40;
    sim.player.inventory.removeItem(core.ItemId.BasicAmmo, 20);
    run(sim, 2);
    expect(sim.player.inventory.countOf(core.ItemId.BasicAmmo)).toBe(40);
  });
});
