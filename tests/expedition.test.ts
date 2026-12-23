import { describe, expect, it } from 'vitest';
import {
  DEN, GameSimulation, ItemId, NEW_WORLD_LAYOUT, TileObjectType, deserializeSimulation, serializeSimulation,
} from '../src/core';

const found = () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  sim.day = DEN.DAY;
  sim['tickExpeditions']();
  return { sim, site: sim.expeditions[0]! };
};
const visit = (sim: GameSimulation, x: number, y: number) => {
  Object.assign(sim.player, { x: x + 0.5, y: y + 4.5 });
  sim['tickExpeditions']();
  return sim.enemies.find((e) => e.den)!;
};

describe('괴수 굴', () => {
  it('appears far from the core with a rock ring, and is saved', () => {
    const { sim, site } = found();
    const far = Math.hypot(site.x - sim.coreCoord!.x, site.y - sim.coreCoord!.y);
    expect(far).toBeGreaterThanOrEqual(DEN.NEAR - 2);
    let walls = 0;
    for (let dy = -DEN.RADIUS; dy <= DEN.RADIUS; dy++) for (let dx = -DEN.RADIUS; dx <= DEN.RADIUS; dx++) {
      if (sim.world.getTile({ x: site.x + dx, y: site.y + dy, layer: 0 }).object === TileObjectType.StoneWall) walls++;
    }
    expect(walls).toBeGreaterThan(14);
    const loaded = deserializeSimulation(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(loaded.expeditions).toEqual(sim.expeditions);
  });

  it('wakes its owner, pays cores when it falls, and comes back later', () => {
    const { sim, site } = found();
    const boss = visit(sim, site.x, site.y);
    expect(sim.enemies.filter((e) => e.isNestGuard)).toHaveLength(DEN.GUARDS + 1);
    const before = sim.stock.get(ItemId.NestCrystal) ?? 0;
    sim['damageEnemy'](boss, 1e9, 0, 0, true);
    expect((sim.stock.get(ItemId.NestCrystal) ?? 0) - before).toBeGreaterThanOrEqual(DEN.CORES);
    expect(site.cleared).toBe(sim.day);
    sim.enemies.length = 0;
    expect(visit(sim, site.x, site.y)).toBeUndefined();
    sim.day += DEN.RESPAWN_DAYS;
    sim['tickExpeditions']();
    expect(sim.expeditions[0]).toMatchObject({ visit: 1, born: sim.day });
    expect(visit(sim, site.x, site.y)).toBeDefined();
  });

  it('grows while left alone', () => {
    const { sim, site } = found();
    const young = visit(sim, site.x, site.y).maxHp;
    sim.enemies.length = 0;
    sim.day += DEN.GROW_DAYS * 2;
    expect(visit(sim, site.x, site.y).maxHp).toBeGreaterThan(young);
  });
});
