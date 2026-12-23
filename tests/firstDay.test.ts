import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import { touchWording } from '../src/client/input/touchControls';
import { starterTask, type StarterState } from '../src/client/ui/starterTask';

const { ItemId, TileObjectType } = core;
const run = (sim: core.GameSimulation, seconds: number) => { for (let t = 0; t < seconds; t += .1) sim.tick(.1, core.createEmptyInput()); };
const world = (seed: number) => {
  const sim = new core.GameSimulation(seed, 256, { worldLayout: core.NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  return sim;
};
/** 기지 곁 dx,dy부터 지을 수 있는 자리를 찾아 짓는다. */
const build = (sim: core.GameSimulation, id: string, spots: readonly { x: number; y: number }[]) => {
  // 가방 화면에서 만든 뒤(제작소 말고는 제작소 곁에서) 꺼내 놓는다.
  if (id !== 'workshop') {
    const shop = sim.nights!.workshops![0]!.split(',').map(Number);
    sim.player.x = shop[0]! + 2.5; sim.player.y = shop[1]! + .5;
  }
  expect(sim.orderBuilding(id), id).toBe(1);
  for (let t = 0; t < 1200 && !sim.kitCount(id); t++) sim.tick(.1, core.createEmptyInput());
  const spot = spots.find((c) => !sim.buildProblem(id, { ...c, layer: 0 }));
  expect(spot, id).toBeDefined();
  sim.player.x = spot!.x + (id === 'workshop' ? 2.5 : 1.5); sim.player.y = spot!.y + .5;
  expect(sim.tryBuild(id, spot!.x, spot!.y), id).toBe(true);
};
const around = (c: { x: number; y: number }, r: number) => {
  const out: { x: number; y: number }[] = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) out.push({ x: c.x + dx, y: c.y + dy });
  return out.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
};
const step = (sim: core.GameSimulation, spear = true) => starterTask({
  hasCore: !!sim.coreCoord, turrets: sim.turrets.size, coreLevel: 1, flags: sim.guideFlags, players: 1, furnaces: 0, shared: false, geared: false,
  count: (id) => (id === ItemId.WoodSpear && spear ? 1 : sim.teamCount(id)), shipBase: true, moved: true, crates: 0, teamBuild: true,
  firstNightDone: (sim.nights?.night ?? 1) > 1, minerBuilt: sim.miners.size > 0, minerLinked: sim.minerLinked,
} satisfies StarterState);

describe('천천히 배우는 첫날', () => {
  it('waits in daylight with no raid until the circuit is done', () => {
    const sim = world(7);
    run(sim, 900);
    expect(sim.timeOfDay).toBeLessThan(core.NIGHT.DUSK);
    expect(sim.day).toBe(1);
    expect(sim.nights!.planned).toBe(false);
    expect(sim.enemies.filter((e) => !e.isNestGuard)).toHaveLength(0);
    expect(sim.coreState!.hp).toBe(sim.coreState!.maxHp);
    expect(sim.callGreatRaid()).toBe(false);
    const back = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(back.practicing).toBe(true);
  });

  it('leads wall → connector → miner from the starting stock alone, then survives the first night', () => {
    for (const seed of [7919, 7919 * 4, 7919 * 11, 42]) {
      const sim = world(seed);
      const base = sim.coreCoord!;
      expect(step(sim, false)?.step).toBe(3);
      expect(step(sim)).toMatchObject({ title: '먼저 제작소부터!' });
      build(sim, 'workshop', around({ x: base.x - 3, y: base.y + 3 }, 3));
      expect(step(sim)).toMatchObject({ title: '벽부터 둘러!' });
      expect(touchWording(step(sim)!.how)).toContain('가방을 열어 ‘나무 벽’');
      expect(sim.buildProblem('cannon', { x: base.x, y: base.y + 3, layer: 0 })).toContain('Lv.2');
      build(sim, 'wood_wall', around({ x: base.x, y: base.y + 5 }, 3));
      expect(step(sim)?.title).toBe('연결기 놓기');
      build(sim, 'connector', around({ x: base.x + 6, y: base.y }, 2));
      expect(step(sim)?.title).toBe('채굴기 놓기');
      expect(sim.practicing).toBe(true);
      // 함선 옆 광맥의 네 면에 붙인다.
      const faces = around(base, 8).filter((c) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) =>
        sim.world.getTile({ x: c.x + dx!, y: c.y + dy!, layer: 0 }).object === TileObjectType.CopperOreWall));
      expect(faces.length).toBeGreaterThan(0);
      build(sim, 'miner', faces);
      run(sim, .2);
      expect(sim.practicing).toBe(false);
      run(sim, .2);
      expect(sim.nights!.planned).toBe(true);
      expect(step(sim)?.title).toBe('첫 밤 막기');
      sim.player.x = base.x + .5; sim.player.y = base.y + 2;
      let met = 0;
      for (let i = 0; i < 9000 && sim.nights!.night === 1; i++) { sim.tick(.1, core.createEmptyInput()); met = Math.max(met, sim.enemies.filter((e) => !e.isNestGuard && !e.nightRoamer).length); }
      expect(met).toBeGreaterThan(0);
      expect(sim.nights!.night).toBe(2);
      expect(sim.nights!.losses ?? 0).toBe(0);
      expect(sim.coreState!.level).toBe(1);
    }
  });

  it('wakes a downed beginner without waiting for a morning that never comes', () => {
    const sim = world(7);
    sim.damagePlayer(9999, sim.player.id, true);
    expect([sim.player.lifeState, sim.fastForward]).toEqual(['downed', false]);
    run(sim, core.FIRST_DAY.WAKE_SECONDS + 1);
    expect(sim.player.lifeState).toBe('alive');
  });

  it('keeps flame and frost shots behind research', () => {
    const sim = world(7);
    expect(sim.setAmmo('flame')).toBe(false);
    expect(sim.setAmmo('pierce')).toBe(true);
    expect([sim.lockedBy('cannon'), sim.lockedBy('turret'), sim.lockedBy('miner')]).toEqual(['코어 Lv.2', '코어 Lv.3', null]);
    expect([sim.lockedBy('stone_wall'), sim.lockedBy('ammo'), sim.lockedBy('lab'), sim.lockedBy('reinforced_wall')]).toEqual(['코어 Lv.2', '코어 Lv.2', '코어 Lv.2', '제련 시대']);
  });

  it('raises the core with resources beside it, opening cannon then arrow turret', () => {
    const sim = world(7);
    const base = sim.coreCoord!;
    sim.player.x = base.x + 1.5; sim.player.y = base.y + .5;
    expect(sim.tryUpgradeCore().reason).toBe('materials');
    for (const id of [ItemId.CopperOre, ItemId.Wood, ItemId.Stone, ItemId.IronOre]) sim.stock.set(id, 200);
    expect(sim.tryUpgradeCore().ok).toBe(true);
    expect([sim.coreState!.level, sim.stock.get(ItemId.CopperOre), sim.stock.get(ItemId.Wood)]).toEqual([2, 170, 150]);
    expect([sim.lockedBy('cannon'), sim.lockedBy('turret')]).toEqual([null, '코어 Lv.3']);
    expect(sim.tryUpgradeCore().ok).toBe(true);
    expect([sim.coreState!.level, sim.stock.get(ItemId.IronOre), sim.lockedBy('turret')]).toEqual([3, 160, null]);
    expect(sim.tryUpgradeCore().reason).toBe('max_level');
  });
});
