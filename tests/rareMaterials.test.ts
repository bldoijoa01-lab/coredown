import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import { giveKits } from './helpers/kits';

/** 자원 세 종류: 채집기는 자동, 희귀 재료는 직접. */
const world = () => {
  const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
  const [x, y] = sim.world.generator.scoutRoute.wreck;
  sim.player.x = x + .5; sim.player.y = y + 1.5;
  sim.tick(.05, { ...core.createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true });
  sim.enemies.length = 0;
  sim.timeOfDay = .3;
  const c = sim.coreCoord!;
  const at = { x: c.x + 4, y: c.y + 3, layer: 0 };
  sim.world.setTile(at, { ...sim.world.getTile(at), object: core.TileObjectType.None, objectHp: 0, objectMaxHp: 0 });
  sim.player.x = at.x - 1; sim.player.y = at.y + .5;
  giveKits(sim);
  return { sim, at };
};
const put = (sim: core.GameSimulation, x: number, y: number, object: core.TileObjectType) =>
  sim.world.setTile({ x, y, layer: 0 }, { ...sim.world.getTile({ x, y, layer: 0 }), object, objectHp: 100, objectMaxHp: 100 });
const run = (sim: core.GameSimulation, seconds: number) => { for (let i = 0; i < seconds * 10; i++) sim.tick(.1, core.createEmptyInput()); };
const stock = (sim: core.GameSimulation, id: core.ItemId) => sim.stock.get(id) ?? 0;

describe('three kinds of resources', () => {
  it('collects Lv1 wood and stone without depleting nearby sources', () => {
    const { sim, at } = world();
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) put(sim, at.x + dx, at.y + dy, core.TileObjectType.None);
    sim.player.x = at.x - 3;
    expect(sim.tryBuild('gatherer', at.x, at.y)).toBe(false);
    put(sim, at.x + 1, at.y, core.TileObjectType.AlienTree);
    put(sim, at.x, at.y + 2, core.TileObjectType.StoneWall);
    expect(sim.tryBuild('gatherer', at.x, at.y)).toBe(true);
    const before = [stock(sim, core.ItemId.Wood), stock(sim, core.ItemId.Stone)];
    run(sim, 11);
    expect([stock(sim, core.ItemId.Wood), stock(sim, core.ItemId.Stone)]).toEqual(before.map((n) => n + 2));
    expect(sim.world.getTile({ x: at.x + 1, y: at.y, layer: 0 }).object).toBe(core.TileObjectType.AlienTree);
    expect(sim.minerLinked).toBe(false);
  });

  it('does not let a miner use a titanium vein', () => {
    const { sim, at } = world();
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) put(sim, at.x + dx!, at.y + dy!, core.TileObjectType.None);
    put(sim, at.x + 1, at.y, core.TileObjectType.RareOreWall);
    expect(sim.tryBuild('miner', at.x, at.y)).toBe(false);
    expect(sim.miners.size).toBe(0);
  });

  it('eras need ancient chips found on expeditions', () => {
    const done = core.RESEARCH.map((r) => r.id);
    expect(core.currentEra(done, 4, 0)).toBe(2);
    expect(core.currentEra(done, 4, 5)).toBe(5);
  });

  it('a great raid gives boss materials, and they survive losing the core', () => {
    const { sim } = world();
    sim['winGreatRaid'](sim.nights!);
    expect(stock(sim, core.ItemId.BossHeart)).toBe(1);
    expect(stock(sim, core.ItemId.NestCrystal)).toBe(3);
    sim.stock.set(core.ItemId.Stone, 100);
    sim.nights!.losses = 1;
    sim['loseCore']();
    expect(stock(sim, core.ItemId.Stone)).toBeLessThan(100);
    expect(stock(sim, core.ItemId.BossHeart)).toBe(1);
  });

  it('a crystal comes only from an outpost someone stayed to guard', () => {
    const { sim } = world();
    const post = { x: sim.player.x + 60, y: sim.player.y };
    sim.nights!.outposts = [{ x: Math.floor(post.x), y: Math.floor(post.y), born: 0, store: {} } as never];
    const n = sim.nights!;
    n.raidOn = [`${Math.floor(post.x)},${Math.floor(post.y)},0`];
    sim['markHeldOutposts'](n);
    expect(n.held ?? []).toHaveLength(0);
    sim.player.x = post.x; sim.player.y = post.y;
    sim['markHeldOutposts'](n);
    sim['endNight'](n);
    expect(stock(sim, core.ItemId.Crystal)).toBe(1);
  });
});
