import { describe, expect, it, vi } from 'vitest';
import * as core from '../src/core';
import { giveKits } from './helpers/kits';

/** 개편 6단계: 탈출 로켓. */
const world = () => {
  const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
  const [x, y] = sim.world.generator.scoutRoute.wreck;
  sim.player.x = x + .5; sim.player.y = y + 1.5;
  sim.tick(.05, { ...core.createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true });
  sim.enemies.length = 0;
  sim.timeOfDay = .3;
  const c = sim.coreCoord!;
  const at = { x: c.x + 4, y: c.y + 3, layer: 0 };
  // 큰 건물이 들어갈 3×3칸을 비운다.
  for (let i = 0; i < 9; i++) {
    const c = { x: at.x - 1 + (i % 3), y: at.y - Math.floor(i / 3), layer: 0 };
    sim.world.setTile(c, { ...sim.world.getTile(c), object: core.TileObjectType.None, objectHp: 0, objectMaxHp: 0 });
  }
  sim.player.x = at.x - 1.5; sim.player.y = at.y + .5;
  for (const id of [core.ItemId.Stone, core.ItemId.IronIngot]) sim.stock.set(id, 500);
  giveKits(sim);
  return { sim, at };
};
const space = (sim: core.GameSimulation) => {
  sim.nights!.tech = { done: core.RESEARCH.map((r) => r.id), current: null, paid: {} };
  sim.nights!.tier = 4; sim.nights!.data = 10;
  sim['setCoreLevel'](3);
};
const run = (sim: core.GameSimulation, seconds: number) => { for (let i = 0; i < seconds * 10; i++) sim.tick(.1, core.createEmptyInput()); };
const build = () => {
  const { sim, at } = world();
  space(sim);
  expect(sim.tryBuild('rocket', at.x, at.y)).toBe(true);
  vi.spyOn(sim, 'rocketMissingRegions').mockReturnValue([]);
  return { sim, at };
};

describe('overhaul stage 6: escape rocket', () => {
  it('can only be built in the fifth era', () => {
    const { sim, at } = world();
    expect(sim.tryBuild('rocket', at.x, at.y)).toBe(false);
    space(sim);
    expect(sim.tryBuild('rocket', at.x, at.y)).toBe(true);
    expect(sim.rocketState?.stage).toBe(0);
  });

  it('needs the matching outposts, then fills each part from the team stock and keeps progress', () => {
    const { sim, at } = world();
    space(sim);
    sim.tryBuild('rocket', at.x, at.y);
    expect(sim.rocketMissingRegions().map((r) => r.id)).toEqual(['volcano']);
    expect(sim.tryAdvanceRocketStage()).toBe(false);
    vi.spyOn(sim, 'rocketMissingRegions').mockReturnValue([]);
    sim.stock.set(core.ItemId.IronIngot, 10);
    expect(sim.tryAdvanceRocketStage()).toBe(true);
    run(sim, 6);
    expect(sim.rocketState!.paid![core.ItemId.IronIngot]).toBe(10);
    const back = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(back.rocketState!.paid![core.ItemId.IronIngot]).toBe(10);
    for (const need of core.ROCKET_STAGE_SPECS[0]!.ingredients) sim.stock.set(need.id, need.count);
    run(sim, 300);
    expect(sim.rocketState!.stage).toBe(1);
  });

  it('holds a five minute final defence, then launches', () => {
    const { sim } = build();
    sim.rocketState!.stage = 5;
    sim.coreState!.hp = sim.coreState!.maxHp = 1e9;
    sim.rocketState!.hp = sim.rocketState!.maxHp = 1e9;
    expect(sim.tryStartRocketCharging()).toBe(true);
    run(sim, 15);
    expect(sim.enemies.length).toBeGreaterThan(10);
    for (let i = 0; i < 300 && sim.rocketState!.status === 'charging'; i++) { sim.enemies.length = 0; sim.player.hp = sim.player.maxHp; run(sim, 1); }
    expect(sim.rocketState!.status).toBe('ready_to_launch');
    sim.enemies.length = 0;
    expect(sim.tryStartRocketLaunch()).toBe(true);
    run(sim, 16);
    expect(sim.phase).toBe(core.GamePhase.Victory);
  });

  it('keeps the parts when the core falls during the defence', () => {
    const { sim } = build();
    sim.rocketState!.stage = 5;
    sim.tryStartRocketCharging();
    sim.nights!.losses = 1;
    sim['loseCore']();
    expect(sim.rocketState).toMatchObject({ stage: 5, status: 'assembling', chargeSeconds: 0 });
  });

  it('has all three outpost regions far enough from the landing site', () => {
    for (const seed of [1, 7, 42, 99, 1234, 2026, 31337]) {
      const sim = new core.GameSimulation(seed, 256, { worldLayout: 'crash_site' });
      const [x, y] = sim.world.generator.scoutRoute.wreck;
      const found = new Set<string>();
      for (let dx = -200; dx <= 200; dx += 4) for (let dy = -200; dy <= 200; dy += 4) {
        if (Math.hypot(dx, dy) <= core.OUTPOST.FROM_CORE) continue;
        const region = core.regionOf(sim.world.getTile({ x: x + dx, y: y + dy, layer: 0 }).biome);
        if (region) found.add(region.id);
      }
      expect([...found].sort(), `seed ${seed}`).toEqual(['canyon', 'swamp', 'volcano']);
    }
  });
});
