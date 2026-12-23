import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import { giveKits } from './helpers/kits';

/** 개편 3단계: 두 가지 밤. */
const world = () => {
  const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
  const [x, y] = sim.world.generator.scoutRoute.wreck;
  sim.player.x = x + .5; sim.player.y = y + 1.5;
  sim.tick(.05, { ...core.createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true });
  sim.timeOfDay = .3;
  sim.enemies.length = 0;
  // 연습 습격은 끝난 것으로 둔다.
  sim.guideFlags.add(core.prologueWaveFlag(0));
  sim.guideFlags.add(core.prologueWaveFlag(1));
  sim.guideFlags.add(core.FIRST_DAY_DONE);
  sim['setCoreLevel'](3);
  sim.nights!.tech = { done: ['furnace', 'assembler'], current: null, paid: {} };
  giveKits(sim);
  return { sim, base: sim.coreCoord! };
};
const idle = () => core.createEmptyInput();
const clear = (sim: core.GameSimulation, at: core.TileCoord) =>
  sim.world.setTile(at, { ...sim.world.getTile(at), ground: core.GroundType.Grass, object: core.TileObjectType.None, objectHp: 0, objectMaxHp: 0 });
const turretAt = (sim: core.GameSimulation, at: core.TileCoord) => {
  clear(sim, at);
  sim.stock.set(core.ItemId.Wood, 100); sim.stock.set(core.ItemId.Stone, 100);
  expect(sim.tryBuild('turret', at.x, at.y)).toBe(true);
};
const breakCore = (sim: core.GameSimulation) => {
  sim['enemyAttackStructure'](sim.coreCoord!, 1e9);
  sim.tick(.05, idle());
};

describe('overhaul stage 3', () => {
  it('gives everything back the first time the core falls, then takes a toll', () => {
    const { sim, base } = world();
    const at = { x: base.x + 3, y: base.y + 3, layer: 0 };
    turretAt(sim, at);
    sim['destroyTileObject'](at, null);
    expect(sim.turrets.size).toBe(0);
    const day = sim.day;
    breakCore(sim);
    expect(sim.phase).not.toBe(core.GamePhase.GameOver);
    expect(sim.turrets.size).toBe(1);
    expect([sim.day, sim.timeOfDay, sim.coreState!.hp]).toEqual([day + 1, .2, sim.coreState!.maxHp]);

    sim.stock.set(core.ItemId.Wood, 100);
    breakCore(sim);
    expect(sim.stock.get(core.ItemId.Wood)).toBeLessThanOrEqual(20);
    expect(sim.turrets.size).toBe(0);
  });

  it('keeps a downed player down until morning and speeds the night up', () => {
    const { sim } = world();
    sim.damagePlayer(9999, sim.player.id, true);
    expect(sim.player.lifeState).toBe('downed');
    expect(sim.fastForward).toBe(true);
    sim.skipBleedout();
    expect(sim.player.lifeState).toBe('downed');
    let ticks = 0;
    while (sim.player.lifeState !== 'alive' && ticks < 20000) { sim.coreState!.hp = sim.coreState!.maxHp; sim.tick(.05, idle()); ticks++; }
    expect(sim.player.lifeState).toBe('alive');
    expect(sim.isNight()).toBe(false);
    expect(ticks).toBeLessThan(1000);
  });

  it('repairs by hand while the interact button is held', () => {
    const { sim, base } = world();
    const at = { x: base.x + 2, y: base.y + 3, layer: 0 };
    turretAt(sim, at);
    const tile = sim.world.getTile(at);
    sim.world.setTile(at, { ...tile, objectHp: 10 });
    sim.player.x = at.x + 1.5; sim.player.y = at.y + .5;
    for (let i = 0; i < 40; i++) sim.tick(.05, { ...idle(), aimWorldX: at.x + .5, aimWorldY: at.y + .5, interactHeld: true });
    expect(sim.world.getTile(at).objectHp).toBeGreaterThan(50);
  });

  it('calls a great raid by day and counts the win without raising the core', () => {
    const { sim } = world();
        expect(sim.callGreatRaid()).toBe(true);
    expect(sim.nights!.great).toBe(true);
    let ticks = 0;
    const hold = () => { sim.player.hp = sim.player.maxHp; sim.coreState!.hp = sim.coreState!.maxHp; sim.tick(.1, idle()); ticks++; };
    while (!sim.nights!.started && ticks < 6000) hold();
    expect(sim.nights!.attacks).toHaveLength(3);
    expect(sim.nightEnemyTotal).toBeGreaterThanOrEqual(30);
    while (sim.nights!.started && ticks < 12000) hold();
    expect(sim.coreState!.level).toBe(3);
    expect(sim.nights).toMatchObject({ tier: 1, great: false });
  });

  it('smelts and assembles from the team stock once linked', () => {
    const { sim, base } = world();
    const put = (id: string, dx: number) => {
      const at = { x: base.x + dx, y: base.y + 4, layer: 0 };
      for (let i = 0; i < 6; i++) clear(sim, { x: at.x - 1 + (i % 3), y: at.y - Math.floor(i / 3), layer: 0 });
      expect(sim.tryBuild(id, at.x, at.y)).toBe(true);
    };
    sim.stock.set(core.ItemId.Stone, 100); sim.stock.set(core.ItemId.IronIngot, 20);
    put('furnace', 3); put('assembler', 6);
    sim.stock.set(core.ItemId.IronOre, 5); sim.stock.set(core.ItemId.CopperOre, 5);
    for (let i = 0; i < 300; i++) sim.tick(.1, idle());
    expect(sim.stock.get(core.ItemId.IronOre)).toBe(0);
    expect(sim.stock.get(core.ItemId.MechanicalPart)).toBeGreaterThanOrEqual(1);
  });

  it('draws a drag line without diagonal gaps', () => {
    expect(core.tileLine({ x: 0, y: 0 }, { x: 2, y: 1 })).toEqual([{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 1 }]);
  });

  it('keeps the great raid count through a save', () => {
    const { sim } = world();
    sim.callGreatRaid();
    const back = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(back.nights!.great).toBe(true);
  });
});
