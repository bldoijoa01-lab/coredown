import { describe, expect, it } from 'vitest';
import {
  BOSS, GameSimulation, ItemId, NEW_WORLD_LAYOUT, TileObjectType, bossForNight, bossPatternFor, createEmptyInput, createTileWithObject,
  type BossKind, type EnemyEntity,
} from '../src/core';

/** 둘레를 비운 기지. 코어에서 동쪽으로 멀리 보스를 세운다. */
const arena = () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  const c = sim.coreCoord!;
  for (let y = c.y + 3; y <= c.y + 11; y++) for (let x = c.x - 12; x <= c.x + 14; x++) {
    const at = { x, y, layer: 0 }, tile = sim.world.getTile(at);
    sim.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.None));
  }
  Object.assign(sim.player, { x: c.x + 0.5, y: c.y + 7.5 });
  return sim;
};
const summon = (sim: GameSimulation, kind: BossKind, dx: number): EnemyEntity => {
  const e = sim.spawnEnemy(kind === 'queen' ? 'burrower' : 'charger', sim.player.x + dx, sim.player.y, 0, {});
  e.leader = true;
  sim['crownBoss'](e, kind);
  return e;
};
const run = (sim: GameSimulation, seconds: number, until?: () => boolean) => {
  for (let t = 0; t < seconds && !until?.(); t += 0.05) sim['tickEnemies'](0.05);
};

describe('보스', () => {
  it('comes every fifth night and starts over from night 30', () => {
    expect([5, 10, 15, 20, 25, 30, 7].map(bossForNight)).toEqual(['charge', 'queen', 'storm', 'colossus', 'mother', 'charge', null]);
  });

  it('leads the last wave of a boss night', () => {
    const sim = arena();
    sim['spawnWave'](5, 0, 2, null, sim.coreCoord, 'siege', 1, 'queen');
    expect(sim.enemies.filter((e) => e.boss === 'queen' && e.leader)).toHaveLength(1);
  });

  it('warns before charging, and a wall stuns the charge king', () => {
    const sim = arena();
    const king = summon(sim, 'charge', 8);
    const wall = { x: Math.floor(sim.player.x) - 2, y: Math.floor(sim.player.y), layer: 0 };
    sim.world.setTile(wall, createTileWithObject(sim.world.getTile(wall).ground, sim.world.getTile(wall).biome, TileObjectType.WoodWall));
    run(sim, BOSS.CHARGE_EVERY + 0.2, () => king.bossPhase === 'aim');
    expect(king.bossPhase).toBe('aim');
    sim.player.hp = sim.player.maxHp; // 걸어오며 문 것은 빼고 본다.
    sim.player.y += 3; // 옆으로 비킨다.
    run(sim, 3, () => king.bossPhase === 'stun');
    expect(king.bossPhase).toBe('stun');
    expect(sim.world.getTile(wall).object).not.toBe(TileObjectType.WoodWall);
    expect(sim.player.hp).toBe(sim.player.maxHp);
  });

  it('digs, shows where it surfaces, then brings a brood', () => {
    const sim = arena();
    const queen = summon(sim, 'queen', 8);
    run(sim, BOSS.QUEEN_WALK + 0.2, () => queen.bossPhase === 'dig');
    expect(queen.burrowed).toBe(true);
    const spot = { x: queen.bossX!, y: queen.bossY! };
    const before = sim.enemies.length;
    run(sim, BOSS.QUEEN_DIG + 0.2, () => !queen.burrowed);
    expect(queen).toMatchObject({ x: spot.x, y: spot.y, burrowed: false });
    expect(sim.enemies.length).toBe(before + BOSS.QUEEN_BROOD);
    expect(sim.player.hp).toBeLessThan(sim.player.maxHp);
  });

  it('leaves its own material even when a turret lands the last hit', () => {
    const sim = arena();
    sim.player.inventory.addItem(ItemId.StoneKnife, 1);
    sim['damageEnemy'](summon(sim, 'charge', 1), 99999, 0, 0, true);
    expect(sim.carcasses[0]).toMatchObject({ boss: 'charge' });
    const c = sim.carcasses[0]!;
    // 첫 우클릭은 칸을 펼치고, 두 번째는 첫 재료를 캔다.
    for (let i = 0; i < 80; i++) sim.tick(0.05, { ...createEmptyInput(), interactPressed: i < 2, aimWorldX: c.x, aimWorldY: c.y, selectedHotbarSlot: 9 });
    expect(sim.stock.get(ItemId.ChargeHorn)).toBe(1);
  });

  it('knocks people back with the storm, then lands where a spear can reach', () => {
    const sim = arena();
    const storm = summon(sim, 'storm', 3);
    run(sim, BOSS.STORM_EVERY + 2, () => storm.bossPhase === 'aim');
    expect(storm.bossPhase).toBe('aim');
    sim.player.hp = sim.player.maxHp;
    sim.player.invulnTimer = 0;
    const before = { x: sim.player.x, epoch: sim.player.moveEpoch };
    run(sim, BOSS.GUST_AIM + 0.2, () => storm.bossPhase === 'land');
    expect(storm.bossPhase).toBe('land');
    expect(sim.player.moveEpoch).toBe(before.epoch + 1);
    expect(Math.abs(sim.player.x - before.x)).toBeGreaterThan(2);
  });

  it('shrugs off hits from the front as the colossus', () => {
    const sim = arena();
    const giant = summon(sim, 'colossus', 3);
    giant.heading = Math.PI; // 사람 쪽(서쪽)을 본다.
    const hp = giant.hp;
    sim['damageEnemy'](giant, 100, 1, 0);
    expect(hp - giant.hp).toBe(100 * BOSS.COLOSSUS_FRONT);
    sim['damageEnemy'](giant, 100, -1, 0);
    expect(hp - giant.hp).toBe(100 * BOSS.COLOSSUS_FRONT + 100);
  });

  it('changes tricks as the mother weakens, and mixes them when a boss returns', () => {
    expect([1, 0.7, 0.4, 0.1].map((hp) => bossPatternFor('mother', hp, false, 0))).toEqual(['charge', 'queen', 'storm', 'colossus']);
    expect([0, 1, 2].map((turn) => bossPatternFor('charge', 1, true, turn))).toEqual(['charge', 'queen', 'charge']);
    expect([0, 1].map((turn) => bossPatternFor('charge', 1, false, turn))).toEqual(['charge', 'charge']);
  });
});
