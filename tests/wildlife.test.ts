import { describe, expect, it } from 'vitest';
import { GameSimulation, ItemId, NEW_WORLD_LAYOUT, TileObjectType, WILD, createTileWithObject, type EnemyKind } from '../src/core';

const meadow = () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  const c = sim.coreCoord!;
  for (let y = c.y + 20; y <= c.y + 36; y++) for (let x = c.x - 12; x <= c.x + 12; x++) {
    const at = { x, y, layer: 0 }, tile = sim.world.getTile(at);
    sim.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.None));
  }
  Object.assign(sim.player, { x: c.x + 0.5, y: c.y + 28.5 });
  return sim;
};
const animal = (sim: GameSimulation, kind: EnemyKind, dx: number) => {
  const e = sim.spawnEnemy(kind, sim.player.x + dx, sim.player.y, 0, { isNestGuard: true });
  e.wild = true;
  return e;
};
const run = (sim: GameSimulation, seconds: number) => { for (let t = 0; t < seconds; t += 0.05) sim['tickEnemies'](0.05); };

describe('야생 동물', () => {
  it('fills the fields away from the base and never counts as a raid', () => {
    const sim = meadow();
    for (let i = 0; i < 40; i++) sim['tickWildlife'](WILD.SPAWN_SECONDS);
    const wild = sim.enemies.filter((e) => e.wild);
    expect(wild.some((e) => e.kind === 'grazer')).toBe(true);
    expect(wild.some((e) => e.kind === 'beast')).toBe(true);
    const c = sim.coreCoord!;
    expect(wild.every((e) => e.isNestGuard && Math.hypot(e.x - c.x, e.y - c.y) >= WILD.GRAZER_FROM_CORE - 1)).toBe(true);
  });

  it('keeps grazers peaceful until hit, then they run', () => {
    const sim = meadow();
    const g = animal(sim, 'grazer', 3);
    run(sim, 2);
    expect(sim.player.hp).toBe(sim.player.maxHp);
    sim['damageEnemy'](g, 1, 0, 0, true, undefined, true);
    const from = Math.hypot(g.x - sim.player.x, g.y - sim.player.y);
    run(sim, 1.5);
    expect(Math.hypot(g.x - sim.player.x, g.y - sim.player.y)).toBeGreaterThan(from + 2);
  });

  it('lets beasts attack and gives claws to the hunter', () => {
    const sim = meadow();
    const beast = animal(sim, 'beast', 3);
    run(sim, 2);
    expect(sim.player.hp).toBeLessThan(sim.player.maxHp);
    const kills = sim.stats.enemiesKilled;
    sim['damageEnemy'](beast, 9999, 0, 0, true, undefined, true);
    expect(sim.stats.enemiesKilled).toBe(kills);
    expect(sim.gatherInfo({ carcass: sim.carcasses[0]!.id, tile: null, object: TileObjectType.None, pick: null, taken: [], base: 1, left: 1, total: 1, x: 0, y: 0, hp: 1 })!.items.map((i) => i.id)).toContain(ItemId.Claw);
  });
});
