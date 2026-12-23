import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import { giveKits } from './helpers/kits';

/** 개편 4단계 ②: 새 포탑, 업그레이드, 특수탄. */
const world = () => {
  const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
  const [x, y] = sim.world.generator.scoutRoute.wreck;
  sim.player.x = x + .5; sim.player.y = y + 1.5;
  sim.tick(.05, { ...core.createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true });
  sim.enemies.length = 0;
  for (const id of [core.ItemId.Wood, core.ItemId.Stone, core.ItemId.IronIngot, core.ItemId.Glass, core.ItemId.MechanicalPart]) sim.stock.set(id, 300);
  sim.nights!.tech = { done: core.RESEARCH.map((r) => r.id), current: null, paid: {} };
  const at = { x: sim.coreCoord!.x + 3, y: sim.coreCoord!.y + 4, layer: 0 };
  // 큰 건물이 들어갈 3×3칸을 비운다.
  for (let i = 0; i < 9; i++) {
    const c = { x: at.x - 1 + (i % 3), y: at.y - Math.floor(i / 3), layer: 0 };
    sim.world.setTile(c, { ...sim.world.getTile(c), ground: core.GroundType.Grass, object: core.TileObjectType.None, objectHp: 0, objectMaxHp: 0 });
  }
  sim.player.x = at.x + .5; sim.player.y = at.y - 2.5;
  giveKits(sim);
  return { sim, at };
};

describe('overhaul stage 4: turrets', () => {
  it('upgrades up to the core limit and keeps kind and level through a save', () => {
    const { sim, at } = world();
    sim['setCoreLevel'](2);
    expect(sim.tryBuild('cannon', at.x, at.y)).toBe(true);
    sim['setCoreLevel'](1);
    expect(sim.upgradeBuilding(at.x, at.y)).toBe(true);
    expect(sim.upgradeBuilding(at.x, at.y)).toBe(false);
    const back = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(back.buildingMod(at)).toEqual({ kind: 'cannon', level: 2 });
  });

  it('turns a wooden wall into stone', () => {
    const { sim, at } = world();
    sim.tryBuild('wood_wall', at.x, at.y);
    expect(sim.upgradeBuilding(at.x, at.y)).toBe(true);
    expect(sim.world.getTile(at).object).toBe(core.TileObjectType.StoneWallBuilt);
  });

  it('makes special shots from iron and spends them', () => {
    const { sim, at } = world();
    expect(sim.tryBuild('ammo', at.x, at.y)).toBe(true);
    sim.setAmmo('frost');
    for (let i = 0; i < 100; i++) sim.tick(.1, core.createEmptyInput());
    expect(sim.nights!.ammo).toEqual({ type: 'frost', charges: core.AMMO.SHOTS });
  });
});
