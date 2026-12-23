import { describe, expect, it } from 'vitest';
import {
  CAVE, DEN, GameSimulation, HIVE, ItemId, NEW_WORLD_LAYOUT, TileObjectType, WRECK, deserializeSimulation, serializeSimulation,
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

describe('추락선', () => {
  const crash = () => {
    const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
    sim['activateShipBase'](sim.player);
    sim.day = WRECK.DAY;
    sim['tickExpeditions']();
    const site = sim.expeditions.find((s) => s.kind === 'wreck')!;
    Object.assign(sim.player, { x: site.x + 0.5, y: site.y + 0.5 });
    return { sim, site };
  };
  const use = (sim: GameSimulation, kind: 'hatch' | 'crate', index: number) => {
    const m = sim.siteMarks.find((o) => o.kind === kind && o.index === index)!;
    Object.assign(sim.player, { x: m.x, y: m.y + 1 });
    sim['handleInteractFor'](sim.player, m.x, m.y);
  };
  const sweep = (sim: GameSimulation) => {
    sim['tickExpeditions']();
    for (const e of [...sim.enemies]) if (e.guardAt?.key.startsWith('wreck:')) sim['damageEnemy'](e, 1e9, 0, 0, true);
    sim['tickExpeditions']();
  };

  it('opens room by room and pays ancient chips, then falls again', () => {
    const { sim, site } = crash();
    const chips = sim.nights!.data ?? 0;
    sim['tickExpeditions']();
    use(sim, 'crate', 0);
    expect(site.taken ?? 0).toBe(0); // 파수꾼이 살아 있다.
    for (let room = 0; room < WRECK.ROOMS; room++) {
      sweep(sim);
      use(sim, 'crate', room);
      if (room < WRECK.ROOMS - 1) use(sim, 'hatch', room);
    }
    expect((sim.nights!.data ?? 0) - chips).toBeGreaterThanOrEqual(2);
    expect(sim.stock.get(ItemId.MechanicalPart)).toBe(4);
    expect(site.cleared).toBe(sim.day);
    expect(sim.siteMarks.filter((m) => m.kind === 'hatch' || m.kind === 'crate')).toEqual([]);
    sim.day += WRECK.RESPAWN_DAYS;
    sim['tickExpeditions']();
    expect(site).toMatchObject({ visit: 1, opened: 0, taken: 0 });
    expect(sim.siteMarks.filter((m) => m.kind === 'hatch' || m.kind === 'crate')).toHaveLength(5);
  });

  it('finds room on every seed, apart from the den', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const sim = new GameSimulation(seed, 256, { worldLayout: NEW_WORLD_LAYOUT });
      sim['activateShipBase'](sim.player);
      sim.day = WRECK.DAY;
      sim['tickExpeditions']();
      expect(sim.expeditions.map((s) => s.kind)).toEqual(['den', 'wreck']);
    }
  });
});

describe('원정지 부하', () => {
  it('stay at their post instead of marching on the base', () => {
    const { sim, site } = found();
    visit(sim, site.x, site.y);
    Object.assign(sim.player, { x: sim.coreCoord!.x + 0.5, y: sim.coreCoord!.y + 2 });
    for (let t = 0; t < 30; t += 0.05) sim['tickEnemies'](0.05);
    for (const e of sim.enemies.filter((o) => o.guardAt)) expect(Math.hypot(e.x - e.guardAt!.x, e.y - e.guardAt!.y)).toBeLessThan(3);
  });
});

describe('결정 동굴', () => {
  const dig = () => {
    const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
    sim['activateShipBase'](sim.player);
    Object.defineProperty(sim, 'era', { get: () => CAVE.ERA });
    sim['tickExpeditions']();
    return { sim, site: sim.expeditions.find((s) => s.kind === 'cave')! };
  };
  const hit = (sim: GameSimulation, index: number) => {
    const m = sim.siteMarks.find((o) => o.kind === 'vein' && o.index === index)!;
    Object.assign(sim.player, { x: m.x, y: m.y, attackCooldownTimer: 0 });
    sim['handleInteractFor'](sim.player, m.x, m.y);
  };

  it('is dark inside, brings a swarm with every swing, and pays crystals', () => {
    const { sim, site } = dig();
    Object.assign(sim.player, { x: site.x + 0.5, y: site.y + 0.5 });
    expect(sim.inDarkCave()).toBe(true);
    const before = sim.stock.get(ItemId.Crystal) ?? 0;
    hit(sim, 0);
    expect(sim.enemies.filter((e) => e.guardAt)).toHaveLength(CAVE.SWARM);
    for (let vein = 0; vein < CAVE.VEINS; vein++) while (sim.siteMarks.some((m) => m.kind === 'vein' && m.index === vein)) hit(sim, vein);
    expect((sim.stock.get(ItemId.Crystal) ?? 0) - before).toBeGreaterThanOrEqual(CAVE.VEINS);
    expect(sim.enemies.filter((e) => e.guardAt).length).toBeLessThanOrEqual(CAVE.SWARM_MAX);
    expect(site.cleared).toBe(sim.day);
    sim.day += CAVE.RESPAWN_DAYS;
    sim['tickExpeditions']();
    expect(site.cleared).toBeUndefined();
    expect(sim.siteMarks.filter((m) => m.kind === 'vein')).toHaveLength(CAVE.VEINS);
  });

  it('waits for the second era and finds room on every seed', () => {
    const early = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
    early['activateShipBase'](early.player);
    early.day = 20;
    early['tickExpeditions']();
    expect(early.expeditions.some((s) => s.kind === 'cave')).toBe(false);
    for (let seed = 1; seed <= 20; seed++) {
      const sim = new GameSimulation(seed, 256, { worldLayout: NEW_WORLD_LAYOUT });
      sim['activateShipBase'](sim.player);
      Object.defineProperty(sim, 'era', { get: () => CAVE.ERA });
      sim.day = 5;
      sim['tickExpeditions']();
      expect(sim.expeditions.map((s) => s.kind)).toEqual(['den', 'wreck', 'cave']);
    }
  });
});

describe('거대 둥지', () => {
  const nest = () => {
    const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
    sim['activateShipBase'](sim.player);
    Object.defineProperty(sim, 'era', { get: () => HIVE.ERA });
    sim['tickExpeditions']();
    const site = sim.expeditions.find((s) => s.kind === 'hive')!;
    Object.assign(sim.player, { x: site.x + 0.5, y: site.y + 5, hp: 1e9, maxHp: 1e9 });
    sim['tickExpeditions']();
    return { sim, site, queen: sim.enemies.find((e) => e.hive)! };
  };

  it('keeps the queen at home, then pays hearts and brings a new one', () => {
    const { sim, site, queen } = nest();
    expect(queen.boss).toBe('mother');
    for (const hp of [1, 0.7, 0.45, 0.2]) {
      queen.hp = queen.maxHp * hp;
      for (let t = 0; t < 15; t += 0.05) sim['tickEnemies'](0.05);
    }
    Object.assign(sim.player, { x: sim.coreCoord!.x + 0.5, y: sim.coreCoord!.y + 2 });
    for (let t = 0; t < 30; t += 0.05) sim['tickEnemies'](0.05);
    for (const e of sim.enemies.filter((o) => o.guardAt)) expect(Math.hypot(e.x - e.guardAt!.x, e.y - e.guardAt!.y)).toBeLessThan(HIVE.LEASH);
    const hearts = sim.stock.get(ItemId.BossHeart) ?? 0;
    sim['damageEnemy'](queen, 1e9, 0, 0, true);
    expect((sim.stock.get(ItemId.BossHeart) ?? 0) - hearts).toBeGreaterThanOrEqual(1);
    expect(sim.carcasses.some((c) => c.boss)).toBe(false);
    expect(site.cleared).toBe(sim.day);
    sim.day += HIVE.RESPAWN_DAYS;
    sim['tickExpeditions']();
    expect(site).toMatchObject({ visit: 1 });
    expect(site.cleared).toBeUndefined();
  });

  it('finds room for all four sites on every seed', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const sim = new GameSimulation(seed, 256, { worldLayout: NEW_WORLD_LAYOUT });
      sim['activateShipBase'](sim.player);
      Object.defineProperty(sim, 'era', { get: () => HIVE.ERA });
      sim.day = 5;
      sim['tickExpeditions']();
      expect(sim.expeditions.map((s) => s.kind)).toEqual(['den', 'wreck', 'cave', 'hive']);
    }
  });
});
