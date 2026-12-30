import { describe, expect, it } from 'vitest';
import {
  GATHER, GameSimulation, ItemId, NEW_WORLD_LAYOUT, TileObjectType, applyClientAction, applyStatePacket, buildStatePacket, createEmptyInput, createTileWithObject,
} from '../src/core';

const base = () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  for (const id of [ItemId.StoneAxe, ItemId.StonePickaxe, ItemId.StoneKnife]) sim.player.inventory.addItem(id, 1);
  return sim;
};
const at = (sim: GameSimulation) => ({ x: Math.floor(sim.player.x) + 1, y: Math.floor(sim.player.y), layer: 0 });
const put = (sim: GameSimulation, object: TileObjectType) => {
  const t = at(sim), tile = sim.world.getTile(t);
  sim.world.setTile(t, createTileWithObject(tile.ground, tile.biome, object));
  return t;
};
const step = (sim: GameSimulation, seconds: number, first: Partial<ReturnType<typeof createEmptyInput>> = {}) => {
  const t = at(sim);
  for (let i = 0; i < Math.ceil(seconds * 20); i++) {
    sim.tick(0.05, { ...createEmptyInput(), aimWorldX: t.x + 0.5, aimWorldY: t.y + 0.5, selectedHotbarSlot: 9, ...(i === 0 ? first : {}) });
  }
};

/** 고른 재료를 다 챙겨 다음 재료로 넘어갈 때까지. */
const untilPicked = (sim: GameSimulation) => { const { pick } = sim.player.gather!; for (let i = 0; i < 600 && sim.player.gather?.pick === pick; i++) step(sim, 0.05); };

describe('채집', () => {
  it('하나를 캐는 데 기본 2초가 걸리고, 좋은 도구일수록 빠르다', () => {
    const seconds = (item: ItemId | null) => {
      const sim = base();
      put(sim, TileObjectType.AlienTree);
      for (const id of [ItemId.StoneAxe, ItemId.IronAxe]) while (sim.player.inventory.countOf(id)) sim.player.inventory.removeItem(id, 1);
      if (item !== null) sim.player.inventory.setSlot(9, { id: item, count: 1 });
      step(sim, 0.1, { interactPressed: true });
      expect(sim.pickGather(item === null ? ItemId.Twig : ItemId.Wood)).toBe(true);
      return sim.player.gather!.total;
    };
    expect([seconds(null), seconds(ItemId.StoneAxe)]).toEqual([2, 2]);
    expect(seconds(ItemId.IronAxe)).toBeLessThan(2);
    expect(seconds(ItemId.IronAxe)).toBeGreaterThanOrEqual(GATHER.UNIT_MIN);
  });

  it('fills a gauge and takes the node', () => {
    const sim = base();
    const tree = put(sim, TileObjectType.AlienTree);
    const wood = sim.player.inventory.countOf(ItemId.Wood);
    step(sim, 0.5, { interactPressed: true });
    expect(sim.player.gather).toBeTruthy();
    expect(sim.gatherInfo(sim.player.gather!)!.items.map((i) => i.id)).toContain(ItemId.FineWood);
    // 누르기 전에는 아무것도 캐지 않는다.
    step(sim, 30);
    expect(sim.player.inventory.countOf(ItemId.Wood)).toBe(wood);
    expect(sim.pickGather(ItemId.Wood, undefined, 'all')).toBe(true);
    untilPicked(sim);
    // 목재만 챙겼으므로 나무는 남고, 같은 칸은 다시 못 누른다.
    expect(sim.player.inventory.countOf(ItemId.Wood)).toBeGreaterThan(wood);
    expect(sim.world.getTile(tree).object).toBe(TileObjectType.AlienTree);
    expect(sim.pickGather(ItemId.Wood)).toBe(false);
    const got = sim.player.inventory.countOf(ItemId.Wood);
    // 다시 우클릭하면 남은 것을 캐고, 다 챙기면 나무가 사라진다.
    step(sim, 40, { interactPressed: true });
    expect(sim.player.gather).toBeNull();
    expect(sim.world.getTile(tree).object).toBe(TileObjectType.None);
    expect(sim.player.inventory.countOf(ItemId.Wood)).toBe(got);
  });

  it('누른 만큼 예약되어 차례로 캐고, 다 캐면 쉰다', () => {
    const sim = base(), p = sim.player;
    put(sim, TileObjectType.AlienTree);
    step(sim, 0.1, { interactPressed: true });
    const count = (id: ItemId) => p.inventory.countOf(id), had = [count(ItemId.Wood), count(ItemId.Twig)];
    for (const id of [ItemId.Wood, ItemId.Wood, ItemId.Twig, ItemId.Wood]) expect(sim.pickGather(id)).toBe(true);
    expect([p.gather!.pick, p.gather!.queue]).toEqual([ItemId.Wood, [ItemId.Wood, ItemId.Twig, ItemId.Wood]]);
    // 하나 빼면 뒤의 것부터 빠진다.
    expect(sim.pickGather(ItemId.Wood, undefined, 'drop')).toBe(true);
    expect(p.gather!.queue).toEqual([ItemId.Wood, ItemId.Twig]);
    step(sim, 20);
    expect([count(ItemId.Wood), count(ItemId.Twig)]).toEqual([had[0]! + 2, had[1]! + 1]);
    expect([p.gather!.pick, p.gather!.queue]).toEqual([null, []]);
  });

  it('남은 것보다 많이 예약되지 않고, 예약한 나뭇가지까지 줍고 나무가 사라진다', () => {
    const sim = base(), p = sim.player, tree = put(sim, TileObjectType.AlienTree);
    step(sim, 0.1, { interactPressed: true });
    const twigs = p.inventory.countOf(ItemId.Twig);
    step(sim, 0.1, { interactPressed: true });
    const all = p.gather!.queue.length;
    step(sim, 0.1, { interactPressed: true });
    expect(p.gather!.queue).toHaveLength(all);
    expect(p.gather!.queue).not.toContain(ItemId.Twig);
    expect(sim.pickGather(ItemId.Wood)).toBe(false);
    expect(sim.pickGather(ItemId.Twig)).toBe(true);
    step(sim, (all + 2) * 2.1);
    expect(p.inventory.countOf(ItemId.Twig)).toBe(twigs + 1);
    expect([p.gather, sim.world.getTile(tree).object]).toEqual([null, TileObjectType.None]);
  });

  it('마르지 않는 광맥은 있는 만큼보다 더 예약되고, 정해진 수에서 멈춘다', () => {
    const sim = base(), p = sim.player;
    put(sim, TileObjectType.CopperOreWall);
    p.inventory.setSlot(9, { id: ItemId.IronPickaxe, count: 1 });
    step(sim, 0.1, { interactPressed: true });
    const ore = p.inventory.countOf(ItemId.CopperOre);
    let n = 0; while (sim.pickGather(ItemId.CopperOre)) n++;
    expect(n).toBe(GATHER.QUEUE_MAX);
    step(sim, 20);
    expect(p.inventory.countOf(ItemId.CopperOre)).toBeGreaterThanOrEqual(ore + 9);
  });

  it('does not pay twice when a half-picked tree is chopped', () => {
    const sim = base();
    const tree = put(sim, TileObjectType.AlienTree);
    step(sim, 0.1, { interactPressed: true });
    sim.pickGather(ItemId.Wood, undefined, 'all');
    untilPicked(sim);
    const wood = sim.player.inventory.countOf(ItemId.Wood), fiber = sim.player.inventory.countOf(ItemId.Fiber);
    sim['destroyTileObject'](tree, sim.player);
    expect(sim.player.inventory.countOf(ItemId.Wood)).toBe(wood);
    expect(sim.player.inventory.countOf(ItemId.Fiber)).toBeGreaterThan(fiber);
  });

  it('keeps an endless vein open and gives only the pressed material', () => {
    const sim = base();
    const vein = put(sim, TileObjectType.CopperOreWall);
    sim.player.inventory.setSlot(9, { id: ItemId.IronPickaxe, count: 1 });
    const ore = sim.player.inventory.countOf(ItemId.CopperOre), stone = sim.player.inventory.countOf(ItemId.Stone);
    step(sim, 0.1, { interactPressed: true });
    expect(sim.player.gather).toBeTruthy();
    for (let i = 1; i <= 2; i++) {
      expect(sim.pickGather(ItemId.CopperOre)).toBe(true);
      step(sim, 7);
    }
    expect(sim.world.getTile(vein).object).toBe(TileObjectType.CopperOreWall);
    expect(sim.player.inventory.countOf(ItemId.CopperOre)).toBeGreaterThanOrEqual(ore + 2);
    expect(sim.player.inventory.countOf(ItemId.Stone)).toBe(stone);
  });

  it('stops when the player walks away', () => {
    const sim = base();
    const rock = put(sim, TileObjectType.StoneWall);
    step(sim, 0.2, { interactPressed: true });
    sim.pickGather(ItemId.Stone);
    sim.player.x -= 1;
    step(sim, 3);
    expect(sim.player.gather).toBeNull();
    expect(sim.world.getTile(rock).object).toBe(TileObjectType.StoneWall);
  });

  it('leaves a carcass only for a kill by hand, and harvests it into the stock', () => {
    const sim = base();
    const foe = () => sim.spawnEnemy('tank', sim.player.x + 1, sim.player.y, 0, { modifiers: [], homeNestId: null, isNestGuard: true });
    sim['damageEnemy'](foe(), 9999, 0, 0, true);
    expect(sim.carcasses).toHaveLength(0);
    sim['damageEnemy'](foe(), 9999, 0, 0, true, undefined, true);
    expect(sim.carcasses).toHaveLength(1);
    const bone = sim.stock.get(ItemId.BigBone) ?? 0;
    step(sim, 0.1, { interactPressed: true });
    sim.pickGather(ItemId.BigBone);
    step(sim, GATHER.UNIT_SECONDS * 1.1);
    expect(sim.stock.get(ItemId.BigBone)).toBe(bone + 1);
    expect(sim.carcasses).toHaveLength(1);
    step(sim, GATHER.UNIT_SECONDS * 8, { interactPressed: true });
    expect(sim.carcasses).toHaveLength(0);
    expect(sim.stock.get(ItemId.BigBone)).toBe(bone + 1);
  });

  it('shares carcasses and the gauge with teammates', () => {
    const sim = base();
    sim['damageEnemy'](sim.spawnEnemy('charger', sim.player.x + 1, sim.player.y, 0, { modifiers: [], homeNestId: null, isNestGuard: true }), 9999, 0, 0, true, undefined, true);
    step(sim, 0.2, { interactPressed: true });
    applyClientAction(sim, sim.player.id, { type: 'pick_gather', itemId: ItemId.Carapace });
    const mirror = base();
    applyStatePacket(mirror, JSON.parse(JSON.stringify(buildStatePacket(sim, 1, sim.player.id))));
    expect(mirror.carcasses).toHaveLength(1);
    expect(mirror.getPlayer(sim.player.id)?.gather).toMatchObject({ carcass: sim.carcasses[0]!.id, pick: ItemId.Carapace });
  });
});
