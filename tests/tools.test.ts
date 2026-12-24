import { describe, expect, it } from 'vitest';
import { GameSimulation, ItemId, NEW_WORLD_LAYOUT, TRAINING, TileObjectType, createEmptyInput, createTileWithObject, trainingTile, type Forge } from '../src/core';
import { sureOf } from '../src/core/simulation/gathering';
import { toolLevel } from '../src/core/combat/forge';

const setup = (object: TileObjectType, dx = 1) => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT }), p = sim.player;
  sim['activateShipBase'](p);
  const at = { x: Math.floor(p.x) + dx, y: Math.floor(p.y), layer: 0 }, old = sim.world.getTile(at);
  sim.world.setTile(at, createTileWithObject(old.ground, old.biome, object));
  const step = (seconds: number, press = false) => { for (let i = 0; i < seconds * 20; i++) sim.tick(0.05, { ...createEmptyInput(9), aimWorldX: at.x + .5, aimWorldY: at.y + .5, interactPressed: press && i === 0 }); };
  const locks = () => Object.fromEntries(sureOf(sim.gatherInfo(p.gather!)!.items).map((y) => [ItemId[y.id], sim.gatherLock(y)]));
  return { sim, p, at, step, locks };
};
const forge = (lv: number, dur = 100): Forge => ({ mats: [ItemId.Stone, ItemId.Wood, ItemId.Fiber], lvs: [lv, lv, lv], by: '', part: { prep: [], level: 1, dur, max: 100 } as unknown as NonNullable<Forge['part']> });

describe('도구마다 캐는 것이 다르다', () => {
  it('맨손은 부스러기만 줍고, 맞는 도구가 가방에 있으면 열린다', () => {
    for (const [object, tool, scrap, main, need] of [
      [TileObjectType.AlienTree, ItemId.StoneAxe, ItemId.Twig, ItemId.Wood, '벌목 도끼'],
      [TileObjectType.StoneWall, ItemId.StonePickaxe, ItemId.Pebble, ItemId.Stone, '곡괭이'],
    ] as const) {
      const { sim, p, at, step, locks } = setup(object);
      step(0.1, true);
      expect(locks()).toMatchObject({ [ItemId[main]]: need, [ItemId[scrap]]: null });
      expect(sim.pickGather(main)).toBe(false);
      step(8, true);
      expect([p.inventory.countOf(main), p.inventory.countOf(scrap), sim.world.getTile(at).object]).toEqual([0, 3, object]);
      // 다른 도구로는 열리지 않는다.
      p.inventory.addItem(ItemId.StoneKnife, 1);
      expect(sim.pickGather(main)).toBe(false);
      p.inventory.addItem(tool, 1);
      expect(sim.pickGather(main)).toBe(true);
      step(12);
      expect(p.inventory.countOf(main)).toBeGreaterThan(0);
      expect(sim.world.getTile(at).object).toBe(TileObjectType.None);
    }
  });

  it('도구로 다 캐면 남은 나뭇가지와 함께 쓰러진다', () => {
    const { sim, p, at, step } = setup(TileObjectType.AlienTree);
    p.inventory.addItem(ItemId.StoneAxe, 1);
    step(0.1, true);
    sim.pickGather(ItemId.Wood);
    step(12);
    expect(sim.world.getTile(at).object).toBe(TileObjectType.None);
    expect(p.inventory.countOf(ItemId.Twig)).toBe(0);
  });

  it('광맥은 곡괭이, 티타늄은 쇠날 곡괭이라야 하고 풀과 열매는 맨손으로 된다', () => {
    const lock = (object: TileObjectType, ...tools: ItemId[]) => {
      const { p, step, locks } = setup(object);
      for (const id of tools) p.inventory.addItem(id, 1);
      step(0.1, true);
      return Object.values(locks())[0];
    };
    expect(lock(TileObjectType.CopperOreWall)).toBe('곡괭이');
    expect(lock(TileObjectType.RareOreWall, ItemId.StonePickaxe)).toBe('쇠날 곡괭이');
    expect(lock(TileObjectType.RareOreWall, ItemId.IronPickaxe)).toBeNull();
    expect(lock(TileObjectType.AlienGrass)).toBeNull();
    expect(lock(TileObjectType.WildBerry)).toBeNull();
  });

  it('사체의 고기는 맨손으로, 가죽은 칼로만 챙기고 다 발라내면 칼이 닳는다', () => {
    const { sim, p } = setup(TileObjectType.None);
    sim['damageEnemy'](sim.spawnEnemy('grazer', p.x + 1, p.y, 0, { isNestGuard: true }), 9999, 0, 0, true, undefined, true);
    const c = sim.carcasses[0]!, step = (n: number, press = false) => { for (let i = 0; i < n * 20; i++) sim.tick(0.05, { ...createEmptyInput(9), aimWorldX: c.x, aimWorldY: c.y, interactPressed: press && i === 0 }); };
    step(0.1, true);
    expect([sim.pickGather(ItemId.Hide), sim.pickGather(ItemId.Meat)]).toEqual([false, true]);
    step(6);
    expect([sim.stock.get(ItemId.Hide) ?? 0, sim.stock.get(ItemId.Meat), sim.carcasses.length]).toEqual([0, 2, 1]);
    p.inventory.setSlot(20, { id: ItemId.StoneKnife, count: 1, forge: forge(1) });
    step(6, true);
    expect(sim.stock.get(ItemId.Hide)).toBeGreaterThan(0);
    expect(sim.carcasses).toHaveLength(0);
    expect(p.inventory.getSlot(20).forge!.part!.dur).toBe(99);
  });
});

describe('도구 레벨', () => {
  it('도구보다 한 단계 높은 재료까지만 제 레벨로 나온다', () => {
    const { sim, p } = setup(TileObjectType.AlienTree), wood = { id: ItemId.Wood, count: 1, tool: 2 } as const, twig = { ...wood, id: ItemId.Twig, bare: true };
    expect(sim.gatheredLevel(p, twig, 5)).toBe(1);
    const got = [1, 2, 4].map((lv) => { p.inventory.setSlot(20, { id: ItemId.StoneAxe, count: 1, forge: forge(lv) }); return sim.gatheredLevel(p, wood, 5); });
    expect(got).toEqual([2, 3, 5]);
    expect(sim.gatheredLevel(p, wood, 1)).toBe(1);
    expect(toolLevel({ id: ItemId.StoneAxe, count: 1, forge: forge(4, 0) })).toBe(0);
    // 가진 것 가운데 레벨이 높은 것을 쓴다.
    p.inventory.setSlot(21, { id: ItemId.IronAxe, count: 1, forge: forge(1) });
    expect(sim.toolSlotFor(p, wood)).toBe(20);
  });

  it('실제로 캔 재료에도 그 레벨이 적힌다', () => {
    const { sim, p, step } = setup(TileObjectType.AlienTree);
    sim['levelAt'] = () => 4;
    p.inventory.setSlot(20, { id: ItemId.StoneAxe, count: 1, forge: forge(1) });
    step(2, true);
    sim.pickGather(ItemId.Wood);
    step(2);
    expect(p.inventory.getSlotsSnapshot().filter((s) => s.id === ItemId.Wood).map((s) => s.lv)).toEqual([2]);
  });
});

it('훈련장에서 맨손으로 창과 도끼 재료를 다 모을 수 있다', () => {
  const count: Partial<Record<TileObjectType, number>> = {};
  for (let y = -TRAINING.HALF_H; y <= TRAINING.HALF_H; y++) for (let x = -TRAINING.HALF_W; x <= TRAINING.HALF_W; x++) { const o = trainingTile(x, y).object; count[o] = (count[o] ?? 0) + 1; }
  expect(count[TileObjectType.AlienTree]! * 3).toBeGreaterThanOrEqual(8);
  expect(count[TileObjectType.StoneWall]! * 3).toBeGreaterThanOrEqual(8);
  expect(count[TileObjectType.AlienGrass]! * 2).toBeGreaterThanOrEqual(8);
});
