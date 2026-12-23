import { describe, expect, it } from 'vitest';
import * as core from '../src/core';

const { TileObjectType: T } = core;

const world = () => {
  const sim = new core.GameSimulation(42, 256, { worldLayout: core.NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  sim['setCoreLevel'](3);
  const n = sim['nights']!;
  n.tier = 1;
  n.tech = { ...core.createTech(), done: core.RESEARCH.map((r) => r.id) };
  const c = sim.coreCoord!;
  const at = { x: c.x + 2, y: c.y + 4, layer: 0 };
  for (let dx = -2; dx <= 4; dx++) for (let dy = -3; dy <= 2; dy++) {
    const tile = { x: at.x + dx, y: at.y + dy, layer: 0 };
    sim.world.setTile(tile, { ...sim.world.getTile(tile), object: T.None, objectHp: 0, objectMaxHp: 0 });
  }
  return { sim, at };
};
const put = (sim: core.GameSimulation, id: string, at: core.TileCoord) => {
  sim.player.x = at.x - 1.5; sim.player.y = at.y + .5;
  sim.player.inventory.addItem(core.findBuilding(id)!.item, 1);
  expect(sim.tryBuild(id, at.x, at.y), id).toBe(true);
};
const enemy = (sim: core.GameSimulation, at: core.TileCoord) => {
  sim['spawnEnemy']('charger', at.x + .5, at.y + .5, 0, {});
  return sim['enemies'].at(-1)!;
};

describe('방어 건물', () => {
  it('lets the team walk through a gate that stops the enemy', () => {
    const { sim, at } = world();
    put(sim, 'gate', at);
    expect(sim['overlapsSolid'](at.x + .5, at.y + .5, .3, 0)).toBe(true);
    expect(sim['overlapsSolid'](at.x + .5, at.y + .5, .3, 0, false, true)).toBe(false);
  });

  it('hurts and slows enemies standing on the traps', () => {
    const { sim, at } = world();
    put(sim, 'spikes', at);
    put(sim, 'bog', { ...at, x: at.x + 2 });
    const e = enemy(sim, at), hp = e.hp;
    sim['tickDefenseBuildings'](0.1);
    sim['tickDefenseBuildings'](0.1);
    expect(hp - e.hp).toBe(core.DEFENSE.SPIKE_DAMAGE);
    expect(sim['underfoot'](enemy(sim, { ...at, x: at.x + 2 }))).toBe(T.StickyBog);
  });

  it('repairs slowly and reaches farther only while linked', () => {
    const { sim, at } = world();
    put(sim, 'wood_wall', { ...at, y: at.y - 2 });
    const wall = { ...at, y: at.y - 2 };
    sim.world.setTile(wall, { ...sim.world.getTile(wall), objectHp: 5 });
    put(sim, 'repair_tower', at);
    sim['tickDefenseBuildings'](core.DEFENSE.REPAIR_SECONDS);
    expect(sim.world.getTile(wall).objectHp).toBe(5 + core.DEFENSE.REPAIR_HP);
    const turret = { ...at, x: at.x + 4 };
    const before = sim.turretRangeAt(turret);
    put(sim, 'watchtower', { ...at, x: at.x + 2 });
    expect(sim.turretRangeAt(turret)).toBe(before + core.DEFENSE.WATCH_RANGE);
  });

  it('opens the new defences in the order of the design chart', () => {
    const sim = new core.GameSimulation(42, 256, { worldLayout: core.NEW_WORLD_LAYOUT });
    sim['activateShipBase'](sim.player);
    expect(['gate', 'spikes', 'bog', 'repair_tower', 'watchtower', 'electric_fence'].map((id) => !sim.lockedBy(id)))
      .toEqual([true, true, false, false, false, false]);
  });

  it('keeps the era of an older team that already finished the first research', () => {
    const old = { v: 2 as const, done: ['furnace', 'planter', 'better_miner'] as core.ResearchId[], current: null, paid: {} };
    expect(core.cloneTech(old).done).toContain('repair_tower');
  });
});
