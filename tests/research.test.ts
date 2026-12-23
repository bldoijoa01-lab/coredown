import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import { giveKits } from './helpers/kits';

/** 개편 4단계 ④: 연구와 시대. */
const world = () => {
  const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
  const [x, y] = sim.world.generator.scoutRoute.wreck;
  sim.player.x = x + .5; sim.player.y = y + 1.5;
  sim.tick(.05, { ...core.createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true });
  sim.enemies.length = 0;
  sim.timeOfDay = .3;
  for (const id of [core.ItemId.Wood, core.ItemId.Stone]) sim.stock.set(id, 500);
  const at = { x: sim.coreCoord!.x + 3, y: sim.coreCoord!.y + 4, layer: 0 };
  // 큰 건물이 들어갈 3×3칸을 비운다.
  for (let i = 0; i < 9; i++) {
    const c = { x: at.x - 1 + (i % 3), y: at.y - Math.floor(i / 3), layer: 0 };
    sim.world.setTile(c, { ...sim.world.getTile(c), ground: core.GroundType.Grass, object: core.TileObjectType.None, objectHp: 0, objectMaxHp: 0 });
  }
  giveKits(sim);
  return { sim, at };
};

describe('overhaul stage 4: research', () => {
  it('unlocks a building by paying the lab from the team stock and keeps it through a core loss and a save', () => {
    const { sim, at } = world();
    sim.nights!.kits![sim.player.id]!.furnace = 0;
    expect(sim.tryBuild('furnace', at.x, at.y)).toBe(false);
    expect(sim.tryBuild('lab', at.x, at.y)).toBe(true);
    expect(sim.pickResearch('cannon')).toBe(false);
    expect(sim.pickResearch('furnace')).toBe(true);
    for (let i = 0; i < 700 && !sim.researched('furnace'); i++) sim.tick(.1, core.createEmptyInput());
    expect(sim.researched('furnace')).toBe(true);
    expect(sim.lockedBy('furnace')).toBeNull();
    sim.nights!.kits![sim.player.id]!.furnace = 1;
    sim['enemyAttackStructure'](sim.coreCoord!, 1e9);
    sim.tick(.05, core.createEmptyInput());
    const back = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(back.researched('furnace')).toBe(true);
  });

  it('needs both the era research and a great raid win to move on', () => {
    const first = core.RESEARCH.filter((r) => r.era === 1).map((r) => r.id);
    expect(core.currentEra(first, 0)).toBe(1);
    expect(core.currentEra([], 3)).toBe(1);
    expect(core.currentEra(first, 1)).toBe(2);
    expect(core.currentEra(core.RESEARCH.map((r) => r.id), 4, 10)).toBe(5);
    expect(core.currentEra(core.RESEARCH.map((r) => r.id), 4, 0)).toBe(2);
  });

  it('splits the old frost and flame research without taking an era away', () => {
    const old = { done: ['furnace', 'assembler', 'cannon', 'ammo', 'outpost'], current: 'frost_flame', paid: {} } as unknown as Parameters<typeof core.cloneTech>[0];
    const moved = core.cloneTech(old);
    expect(moved.done).toContain('frost');
    expect([moved.current, moved.v]).toEqual(['frost', 2]);
    expect(core.cloneTech({ done: ['frost_flame'], current: null, paid: {} } as unknown as typeof old).done).toEqual(['frost', 'flame']);
    expect(core.cloneTech(core.createTech()).done).toEqual([]);
  });
});
