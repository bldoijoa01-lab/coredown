import { describe, expect, it } from 'vitest';
import { BiomeType, GameSimulation, GroundType, ItemId, NEW_WORLD_LAYOUT, TileObjectType, ToolKind, WILD, createTileWithObject, type EnemyKind } from '../src/core';
import { bodyTools, carcassYields } from '../src/core/simulation/gathering';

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
    expect(sim.gatherInfo({ carcass: sim.carcasses[0]!.id, tile: null, object: TileObjectType.None, pick: null, queue: [], got: {}, base: 1, left: 1, total: 1, x: 0, y: 0, hp: 1 })!.items.map((i) => i.id)).toContain(ItemId.Claw);
  });

  it('grows with distance from the base and leaves materials of that level', () => {
    const sim = meadow(), c = sim.coreCoord!;
    const near = sim.spawnAnimal('beast', c.x + 5, c.y), far = sim.spawnAnimal('beast', c.x + 100, c.y);
    expect([near.lv, near.maxHp, near.attackDamage]).toEqual([1, 75, 9]);
    expect([far.lv, far.maxHp, far.attackDamage]).toEqual([5, 300, 24]);
    // 기지 가까이로 끌고 와도 제 레벨의 재료를 준다.
    Object.assign(far, { x: sim.player.x + 1, y: sim.player.y });
    sim['damageEnemy'](far, 9999, 0, 0, true, undefined, true);
    expect(sim.carcasses.at(-1)!.lv).toBe(5);
  });

  it('gives each region its own beast', () => {
    for (const [biome, kind] of [[BiomeType.ShallowRocks, 'rockback'], [BiomeType.GlowingForest, 'spitter'], [BiomeType.VolcanicZone, 'firemane']] as const) {
      const sim = meadow(), p = sim.player;
      for (let y = -22; y <= 22; y++) for (let x = -22; x <= 22; x++) {
        const at = { x: Math.floor(p.x) + x, y: Math.floor(p.y) + y, layer: 0 };
        sim.world.setTile(at, createTileWithObject(GroundType.Grass, biome, TileObjectType.None));
      }
      const seen = new Set<string>();
      for (let i = 0; i < 60; i++) { sim['tickWildlife'](WILD.SPAWN_SECONDS); for (const e of sim.enemies) if (e.wild) { seen.add(e.kind); if (e.kind !== 'grazer') sim.enemies.splice(sim.enemies.indexOf(e), 1); } }
      expect([...seen].sort()).toEqual(['beast', 'grazer', kind].sort());
    }
  });

  it('blocks the rockback from the front only', () => {
    const sim = meadow(), r = animal(sim, 'rockback', 3);
    r.heading = Math.PI;
    sim['damageEnemy'](r, 40, 5, 0);
    const front = r.maxHp - r.hp;
    sim['damageEnemy'](r, 40, -5, 0);
    expect([front < 20, r.maxHp - r.hp - front]).toEqual([true, 40]);
  });

  it('lets the spitter poison from afar and the firemane charge along a fixed line', () => {
    const sim = meadow(), p = sim.player;
    const s = animal(sim, 'spitter', 5);
    run(sim, 0.2);
    expect(sim.sporeClouds).toHaveLength(1);
    expect(Math.hypot(s.x - p.x, s.y - p.y)).toBeGreaterThan(3);
    sim.enemies.length = 0;
    sim.sporeClouds.length = 0;
    const f = animal(sim, 'firemane', 4.5);
    run(sim, 0.1);
    expect(f.prowl).toBe('aim');
    // 붉은 길에서 옆으로 비키면 맞지 않는다.
    const hp = p.hp;
    p.y += 3;
    run(sim, WILD.AIM_SECONDS + WILD.DASH_SECONDS + 0.1);
    expect([f.prowl, p.hp]).toEqual(['rest', hp]);
    expect(f.x).toBeLessThan(p.x + 0.5);
    p.y -= 3;
    Object.assign(f, { x: p.x + 4.5, y: p.y, prowl: undefined });
    run(sim, WILD.AIM_SECONDS + WILD.DASH_SECONDS + 0.1);
    expect(p.hp).toBeLessThan(hp);
  });

  it('gives fire hide only to a knife', () => {
    const items = bodyTools(carcassYields('firemane'));
    expect(items[0]).toMatchObject({ id: ItemId.FireHide, count: 2, tool: ToolKind.Knife });
  });
});
