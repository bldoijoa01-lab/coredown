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
  const spot = spots.find((c) => !sim.buildProblem(id, { ...c, layer: 0 }));
  expect(spot, id).toBeDefined();
  sim.player.x = spot!.x + 1.5; sim.player.y = spot!.y + .5;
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
  firstNightDone: (sim.nights?.night ?? 1) > 1, minerBuilt: sim.miners.size > 0, minerLinked: sim.minerLinked, ammoReady: (sim.nights?.ammo?.charges ?? 0) > 0,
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

  it('leads cannon → ammo → miner → connector from the starting stock alone, then survives the first night', () => {
    for (const seed of [7919, 7919 * 4, 7919 * 11, 42]) {
      const sim = world(seed);
      const base = sim.coreCoord!;
      expect(step(sim, false)?.step).toBe(3);
      expect(step(sim)).toMatchObject({ step: 5, title: '대포 깔기' });
      expect(touchWording(step(sim)!.how)).toContain('‘짓기’ 버튼을 눌러 ‘대포’');
      build(sim, 'cannon', around({ x: base.x, y: base.y + 3 }, 3));
      expect(step(sim)?.title).toBe('탄약 공장 짓기');
      build(sim, 'ammo', around({ x: base.x + 3, y: base.y + 3 }, 3));
      expect(step(sim)?.title).toBe('탄약 만들기');
      run(sim, 9);
      expect(sim.nights!.ammo!.charges).toBe(core.AMMO.SHOTS);
      expect(step(sim)?.title).toBe('채굴기 놓기');
      const veins = around(base, 18).filter((c) => sim.world.getTile({ ...c, layer: 0 }).object === TileObjectType.CopperOreWall);
      build(sim, 'miner', veins);
      expect(sim.practicing).toBe(true);
      expect(step(sim)?.title).toBe('연결기로 잇기');
      build(sim, 'connector', around({ x: base.x + 6, y: base.y }, 2));
      if (!sim.minerLinked) expect(step(sim)?.how).toContain('아직 끊겨');
      if (!sim.minerLinked) build(sim, 'connector', around({ x: base.x + 11, y: base.y - 1 }, 3));
      run(sim, .2);
      expect(sim.practicing).toBe(false);
      run(sim, .2);
      expect(sim.nights!.planned).toBe(true);
      expect(step(sim)?.title).toBe('첫 밤 막기');
      run(sim, 60);
      expect(sim.nights!.ammo!.charges).toBeGreaterThan(100);
      sim.player.x = base.x + .5; sim.player.y = base.y + 2;
      let met = 0;
      for (let i = 0; i < 9000 && sim.nights!.night === 1; i++) { sim.tick(.1, core.createEmptyInput()); met = Math.max(met, sim.enemies.filter((e) => !e.isNestGuard && !e.nightRoamer).length); }
      expect(met).toBeGreaterThan(0);
      expect(sim.nights!.night).toBe(2);
      expect(sim.nights!.losses ?? 0).toBe(0);
      expect(step(sim)).toBeNull();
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
    expect([sim.lockedBy('cannon'), sim.lockedBy('ammo')]).toEqual([null, null]);
  });
});
