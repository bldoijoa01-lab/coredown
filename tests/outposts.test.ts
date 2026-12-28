import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import { giveKits } from './helpers/kits';

/** 개편 5단계 ①: 전초기지. */
const world = () => {
  const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
  const [x, y] = sim.world.generator.scoutRoute.wreck;
  sim.player.x = x + .5; sim.player.y = y + 1.5;
  sim.tick(.05, { ...core.createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true });
  sim.enemies.length = 0;
  sim.timeOfDay = .3;
  sim.nights!.tech = { done: core.RESEARCH.map((r) => r.id), current: null, paid: {} };
  for (const id of [core.ItemId.Wood, core.ItemId.Stone, core.ItemId.IronIngot, core.ItemId.MechanicalPart]) sim.stock.set(id, 500);
  // 코어에서 60칸 떨어진 곳을 결정 협곡의 빈 땅으로 만든다.
  const at = { x: sim.coreCoord!.x + 60, y: sim.coreCoord!.y, layer: 0 };
  for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
    const c = { x: at.x + dx, y: at.y + dy, layer: 0 };
    sim.world.setTile(c, { ...sim.world.getTile(c), ground: core.GroundType.RockFloor, biome: core.BiomeType.ShallowRocks, object: core.TileObjectType.None, objectHp: 0, objectMaxHp: 0 });
  }
  sim.player.x = at.x - 1.5; sim.player.y = at.y + .5;
  giveKits(sim);
  return { sim, at };
};
const run = (sim: core.GameSimulation, seconds: number) => { for (let i = 0; i < seconds * 10; i++) sim.tick(.1, core.createEmptyInput()); };

describe('overhaul stage 5: outposts', () => {
  it('stores local mining, speeds up mining posts, transfers overflow without loss and keeps teleportation', () => {
    const { sim, at } = world();
    expect(sim.tryBuild('outpost', at.x, at.y)).toBe(true);
    const vein = { x: at.x + 3, y: at.y, layer: 0 };
    expect(sim.world.getTile(vein).object).toBe(core.TileObjectType.QuartzWall);
    expect(sim.tryBuild('miner', vein.x, vein.y)).toBe(false);
    expect(sim.tryBuild('miner', vein.x - 1, vein.y)).toBe(true);
    const normal = sim.outpostYield(vein);
    expect(sim.manageOutpost(at.x, at.y, 'mine')).toBe(true);
    expect(sim.outpostYield(vein)).toBeCloseTo(normal * 1.5);
    run(sim, 20);
    const stored = sim.outposts[0]!.store[core.ItemId.Quartz]!;
    expect(stored).toBeGreaterThan(0);
    expect(sim.stock.get(core.ItemId.Quartz) ?? 0).toBe(0);
    expect(sim.manageOutpost(at.x, at.y, 'collect')).toBe(true);
    expect(sim.player.inventory.countOf(core.ItemId.Quartz)).toBe(stored);
    run(sim, 10);
    const pending = sim.outposts[0]!.store[core.ItemId.Quartz]!;
    sim.stock.set(core.ItemId.Quartz, core.STOCK_CAP);
    expect(sim.manageOutpost(at.x, at.y, 'link')).toBe(true);
    expect(sim.outposts[0]!.store[core.ItemId.Quartz]).toBe(pending);
    sim.stock.set(core.ItemId.Quartz, 0);
    run(sim, 1);
    expect(sim.outposts[0]!.store[core.ItemId.Quartz]).toBe(0);
    expect(sim.stock.countAt(core.ItemId.Quartz, 1)).toBeGreaterThanOrEqual(pending);
    expect(sim.travelOutpost(null)).toBe(true);
    expect(Math.hypot(sim.player.x - sim.coreCoord!.x, sim.player.y - sim.coreCoord!.y)).toBeLessThan(3);
    expect(sim.travelOutpost(0)).toBe(true);
    const back = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(back.outposts[0]!.kind).toBe('mine');
    expect(back.outposts[0]!.link).toBe(true);
  });

  it('refuses a spot near the core and turns a destroyed outpost into a nest', () => {
    const { sim, at } = world();
    expect(sim.tryBuild('outpost', sim.coreCoord!.x + 6, sim.coreCoord!.y + 6)).toBe(false);
    expect(sim.tryBuild('outpost', at.x, at.y)).toBe(true);
    const nests = sim.nests.length;
    sim['enemyAttackStructure'](at, 1e9);
    expect(sim.outposts).toHaveLength(0);
    expect(sim.nests).toHaveLength(nests + 1);
  });

  it('warns by day and attacks the targeted outpost at night', () => {
    const { sim, at } = world();
    sim.tryBuild('outpost', at.x, at.y);
    sim.day += 1;
    sim.nights!.raidOn = [];
    sim['planOutpostRaids'](sim.nights!);
    sim.nights!.raidOn = [core.tileKey(at)];
    sim['raidOutposts'](sim.nights!);
    expect(sim.enemies.filter((e) => e.raidTarget?.x === at.x).length).toBeGreaterThanOrEqual(3);
  });
});
