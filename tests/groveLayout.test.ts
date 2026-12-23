import { describe, expect, it } from 'vitest';
import {
  GameSimulation, ItemId, NEW_WORLD_LAYOUT, TileObjectType, createEmptyInput, deserializeSimulation, isCrashLayout, serializeSimulation, type WorldLayout,
} from '../src/core';
import { GatherWalk, pathToReach } from '../src/client/input/gatherWalk';

const world = (seed: number, worldLayout: WorldLayout = NEW_WORLD_LAYOUT) => new GameSimulation(seed, 256, { worldLayout });
const SCATTER = new Set([TileObjectType.AlienTree, TileObjectType.AlienGrass, TileObjectType.StoneWall]);
const survey = (sim: GameSimulation) => {
  let count = 0, wood = 0;
  for (let y = -40; y < 40; y++) for (let x = -40; x < 40; x++) {
    const { object } = sim.world.getTile({ x, y, layer: 0 });
    if (SCATTER.has(object)) count++;
    if (object === TileObjectType.AlienTree) wood += sim.world.generator.dropsOf(object).primary;
  }
  return { count, wood };
};
/** 둘레가 빈 곳에 나무 하나만 둔다. */
const lone = (dx: number, dy: number) => {
  const sim = world(42);
  const at = { x: dx, y: dy, layer: 0 };
  for (let y = -12; y <= 12; y++) for (let x = -12; x <= 14; x++) {
    const c = { x, y, layer: 0 };
    sim.world.setTile(c, { ...sim.world.getTile(c), object: TileObjectType.None, objectHp: 0, objectMaxHp: 0 });
  }
  sim.world.setTile(at, { ...sim.world.getTile(at), object: TileObjectType.AlienTree, objectHp: 30, objectMaxHp: 30 });
  sim.player.x = 0.5; sim.player.y = 0.5;
  return { sim, at };
};
const walk = (sim: GameSimulation, w: GatherWalk, seconds: number) => {
  for (let t = 0; t < seconds; t += 0.05) sim.tick(0.05, w.apply(sim, createEmptyInput(), 0.05));
};

describe('드문 자원 배치', () => {
  it('새 월드는 자원이 훨씬 드물고 하나에서 더 많이 나온다', () => {
    let before = { count: 0, wood: 0 }, after = { count: 0, wood: 0 };
    for (const seed of [1, 42, 707, 99]) {
      const a = survey(world(seed, 'crash_site')), b = survey(world(seed));
      before = { count: before.count + a.count, wood: before.wood + a.wood };
      after = { count: after.count + b.count, wood: after.wood + b.wood };
    }
    expect(after.count).toBeLessThan(before.count * 0.65);
    expect(after.wood).toBeGreaterThan(before.wood * 0.8);
    expect(after.wood).toBeLessThan(before.wood * 2);
  });

  it('하던 월드는 지형과 양이 그대로이고, 새 월드는 다시 열어도 같은 지형이다', () => {
    expect(isCrashLayout('crash_site')).toBe(true);
    expect(world(7, 'crash_site').world.generator.dropsOf(TileObjectType.AlienTree)).toEqual({ primary: 3, secondary: 1 });
    for (const layout of ['crash_site', NEW_WORLD_LAYOUT] as const) {
      const sim = world(7, layout);
      const back = deserializeSimulation(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
      expect(back.world.generator.layout).toBe(layout);
      expect(back.nights).not.toBeNull();
      expect(survey(back)).toEqual(survey(sim));
    }
  });

  it('창에 보이는 양과 실제로 받는 양이 같고, 때려 캐도 같다', () => {
    const { sim, at } = lone(2, 0);
    sim.tick(0.05, { ...createEmptyInput(), aimWorldX: at.x + 0.5, aimWorldY: at.y + 0.5, interactPressed: true });
    const shown = sim.gatherInfo(sim.player.gather!)!.items[0]!;
    expect(shown).toMatchObject({ id: ItemId.Wood, count: sim.world.generator.dropsOf(TileObjectType.AlienTree).primary });
    const had = sim.player.inventory.countOf(ItemId.Wood);
    sim['destroyTileObject'](at, sim.player, []);
    expect(sim.player.inventory.countOf(ItemId.Wood) - had).toBe(shown.count);
  });
});

describe('걸어가서 채집', () => {
  it('막힌 벽을 돌아 손이 닿는 곳까지 가서 채집 창을 연다', () => {
    const { sim, at } = lone(9, 0), w = new GatherWalk();
    for (let y = -3; y <= 3; y++) {
      const c = { x: 4, y, layer: 0 };
      sim.world.setTile(c, { ...sim.world.getTile(c), object: TileObjectType.StoneWall, objectHp: 40, objectMaxHp: 40 });
    }
    expect(w.start(sim, at)).toBe(true);
    walk(sim, w, 6);
    expect(sim.player.gather?.tile).toMatchObject({ x: at.x, y: at.y });
    expect(w.goal).toBeNull();
  });

  it('직접 움직이면 그만두고, 손이 닿거나 너무 멀거나 길이 없으면 걷지 않는다', () => {
    const { sim, at } = lone(9, 0), w = new GatherWalk();
    w.start(sim, at);
    expect(w.apply(sim, { ...createEmptyInput(), moveY: 1 }, 0.05)).toMatchObject({ moveX: 0, moveY: 1 });
    expect(w.goal).toBeNull();
    const close = lone(2, 0);
    expect(w.start(close.sim, close.at)).toBe(false);
    expect(w.start(sim, { x: 60, y: 0, layer: 0 })).toBe(false);
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.max(Math.abs(x), Math.abs(y)) === 2) {
      const c = { x, y, layer: 0 };
      sim.world.setTile(c, { ...sim.world.getTile(c), object: TileObjectType.StoneWall, objectHp: 40, objectMaxHp: 40 });
    }
    expect(pathToReach(sim, at)).toBeNull();
  });
});
