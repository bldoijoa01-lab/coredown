import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import { craftEntries } from '../src/client/ui/craftPanel';

const { ItemId, CraftResult } = core;
const world = () => {
  const sim = new core.GameSimulation(42, 256, { worldLayout: core.NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  return sim;
};
const stock = (sim: core.GameSimulation) => {
  for (const id of [ItemId.Wood, ItemId.Stone, ItemId.CopperOre, ItemId.IronOre, ItemId.NestCrystal, ItemId.BossHeart, ItemId.IronIngot, ItemId.MechanicalPart, ItemId.AlloyPlate, ItemId.Glass]) sim.stock.set(id, 300);
};
const build = (sim: core.GameSimulation) => {
  for (const id of [ItemId.Wood, ItemId.Stone]) sim.stock.set(id, 300);
  const c = sim.coreCoord!;
  const at = { x: c.x + 3, y: c.y + 4, layer: 0 };
  // 큰 건물이 들어갈 3×3칸을 비운다.
  for (let i = 0; i < 9; i++) {
    const c = { x: at.x - 1 + (i % 3), y: at.y - Math.floor(i / 3), layer: 0 };
    sim.world.setTile(c, { ...sim.world.getTile(c), object: core.TileObjectType.None, objectHp: 0, objectMaxHp: 0 });
  }
  sim.player.x = at.x + 2.5; sim.player.y = at.y + .5;
  expect(sim.orderBuilding('workshop')).toBe(1);
  expect(sim.tryBuild('workshop', at.x, at.y)).toBe(true);
};

/** 예약한 것이 다 될 때까지 제작소를 돌린다. */
const finish = (sim: core.GameSimulation) => { for (let i = 0; i < 50 && sim['nights']!.orders?.length; i++) sim['tickWorkshops'](10); };

/** 모든 연구·대습격 4승·칩을 채워 첨단 시대로. */
const reachElite = (sim: core.GameSimulation) => {
  const n = sim['nights']!;
  n.tier = 4; n.data = 5;
  n.tech = { ...core.createTech(), done: core.RESEARCH.map((r) => r.id) };
  expect(sim.era).toBeGreaterThanOrEqual(4);
};
/** 곁의 제작소를 위 단계로 바꾼다. */
const bench = (sim: core.GameSimulation, kind: 'advanced' | 'elite') => {
  const n = sim['nights']!;
  const key = n.workshops![0]!;
  (n.mods ??= {})[key] = { kind };
};

describe('공방과 개인 장비', () => {
  it('makes gear only beside the workshop, each tier from the one before', () => {
    const sim = world(), bag = sim.player.inventory;
    stock(sim);
    expect([sim.tryCraft('iron_armor'), sim.tryCraft('iron_pickaxe')]).toEqual([CraftResult.TechLocked, CraftResult.RequiresStation]);
    build(sim);
    // 소총과 지뢰는 코어 Lv.2부터.
    expect([sim.tryCraft('bolt_rifle'), sim.tryCraft('shock_mine')]).toEqual([CraftResult.TechLocked, CraftResult.TechLocked]);
    sim['setCoreLevel'](2);
    expect(sim.tryCraft('shock_mine')).toBe(CraftResult.Success);
    expect(sim.tryCraft('bolt_rifle')).toBe(CraftResult.Success);
    expect(bag.countOf(ItemId.BoltRifle)).toBe(0);
    finish(sim);
    expect([bag.countOf(ItemId.BoltRifle), bag.countOf(ItemId.ShockMine)]).toEqual([1, 2]);
    // 2단계 장비는 제련 시대의 고급 제작대에서, 3단계는 첨단 제작대에서.
    expect(sim.tryCraft('shotgun')).toBe(CraftResult.TechLocked);
    reachElite(sim);
    expect(sim.tryCraft('shotgun')).toBe(CraftResult.RequiresStation);
    bench(sim, 'advanced');
    expect(sim.tryCraft('pierce_rifle')).toBe(CraftResult.RequiresStation);
    bench(sim, 'elite');
    for (const id of ['shotgun', 'pierce_rifle', 'iron_armor', 'core_armor']) { expect(sim.tryCraft(id), id).toBe(CraftResult.Success); finish(sim); }
    bag.addItem(ItemId.WoodSpear, 1);
    for (const id of ['iron_sword', 'great_sword']) { expect(sim.tryCraft(id), id).toBe(CraftResult.Success); finish(sim); }
    expect([ItemId.PierceRifle, ItemId.GreatSword, ItemId.CoreArmor].map((id) => bag.countOf(id))).toEqual([1, 1, 1]);
    expect([ItemId.BoltRifle, ItemId.Shotgun, ItemId.WoodSpear, ItemId.IronSword, ItemId.IronArmor].map((id) => bag.countOf(id))).toEqual([0, 0, 0, 0, 0]);
    expect(sim.stock.get(ItemId.BossHeart)).toBe(297);
    expect(sim.crafting.getRecipe('copper_sword')).toBeUndefined();
  });

  it('builds the higher benches from the one below, the last one with an ancient chip', () => {
    const sim = world();
    stock(sim);
    build(sim);
    expect(sim.orderProblem('workshop_adv')).toContain('제련');
    reachElite(sim);
    expect(sim.orderProblem('workshop_elite')).toContain('고급 제작대');
    expect(sim.orderProblem('frost')).toContain('고급 제작대');
    expect(sim.orderBuilding('workshop_adv')).toBe(1);
    bench(sim, 'advanced');
    expect(sim.orderProblem('frost')).toBeNull();
    expect(sim.orderProblem('sniper')).toContain('첨단 제작대');
    expect(sim.orderBuilding('workshop_elite')).toBe(1);
    expect(sim.chips).toBe(4);
    expect(sim.era).toBeGreaterThanOrEqual(4);
    expect(sim.cancelOrder('workshop_elite')).toBe(true);
    expect(sim.chips).toBe(5);
    sim['nights']!.data = sim['nights']!.chipsSpent ?? 0;
    expect(sim.orderProblem('workshop_elite')).not.toBeNull();
  });

  it('armor softens hits and the core armor saves once a day', () => {
    const sim = world(), p = sim.player;
    p.inventory.addItem(ItemId.IronArmor, 1);
    p.hp = 100; p.invulnTimer = 0;
    sim.damagePlayer(40, p.id);
    expect(p.hp).toBe(70);
    p.inventory.addItem(ItemId.CoreArmor, 1);
    p.hp = 10; p.invulnTimer = 0;
    sim.damagePlayer(100, p.id);
    expect([p.lifeState, p.hp]).toEqual(['alive', 30]);
    p.invulnTimer = 0;
    sim.damagePlayer(100, p.id);
    expect(p.lifeState).toBe('downed');
  });
});

describe('만드는 과정', () => {
  it('제작소마다 만드는 것과 거드는 사람을 알려 주고, 곁에 있으면 1.5배 빠르다', () => {
    const sim = world();
    build(sim); stock(sim);
    expect(sim.workJobs()).toEqual([]);
    expect(sim.orderBuilding('chest', 2)).toBe(2);
    const [job, ...rest] = sim.workJobs();
    expect(rest).toEqual([]);
    expect(job!.order.id).toBe('chest');
    expect(job!.helpers).toEqual([sim.player]);
    const total = job!.order.left;
    sim['tickWorkshops'](1);
    expect(sim.workJobs()[0]!.order.left).toBeCloseTo(total - sim.helpSpeed);
    sim.player.x += 20;
    expect(sim.workJobs()[0]!.helpers).toEqual([]);
    sim['tickWorkshops'](1);
    expect(sim.workJobs()[0]!.order.left).toBeCloseTo(total - sim.helpSpeed - 1);
  });

  it('제작 창은 잠긴 것을 빼고, 자리와 재료가 모자라면 구분한다', () => {
    const sim = world();
    const find = (id: string) => craftEntries(sim, false).find((e) => e.id === id);
    expect(find('cannon')).toBeUndefined();
    expect(find('wood_wall')).toMatchObject({ away: core.BENCH_NAMES[1] });
    build(sim); stock(sim); sim['setCoreLevel'](2);
    expect(find('cannon')).toMatchObject({ away: null, affordable: true, seconds: core.BUILD_SECONDS.cannon });
    sim.stock.set(ItemId.Stone, 0);
    expect(find('cannon')).toMatchObject({ affordable: false });
  });

  it('장비는 주문한 제작대에서 하던 건물보다 먼저 만들고, 건물은 멈춘 데서 이어 간다', () => {
    const sim = world(), n = sim['nights']!;
    build(sim); stock(sim); sim['setCoreLevel'](2);
    sim.orderBuilding('cannon');
    sim['tickWorkshops'](2);
    const left = n.orders![0]!.left;
    expect(sim.tryCraft('bolt_rifle')).toBe(CraftResult.Success);
    expect(n.orders![1]!.at).toBe(n.workshops![0]);
    expect(sim.workJobs().map((j) => j.order.id)).toEqual(['bolt_rifle']);
    sim['tickWorkshops'](core.GEAR_SECONDS.workshop!);
    expect(sim.player.inventory.countOf(ItemId.BoltRifle)).toBe(1);
    expect(sim.workJobs().map((j) => [j.order.id, j.order.left])).toEqual([['cannon', left]]);
  });

  it('창은 손으로 바로 만들고, 취소하면 특성이 든 앞 단계 무기가 돌아온다', () => {
    const sim = world(), bag = sim.player.inventory;
    build(sim); stock(sim); sim.stock.set(ItemId.Fiber, 10);
    expect(sim.tryCraft('wood_spear')).toBe(CraftResult.Success);
    expect(bag.countOf(ItemId.WoodSpear)).toBe(1);
    const slot = bag.getSlotsSnapshot().findIndex((s) => s.id === ItemId.WoodSpear);
    sim.stock.set(ItemId.Crystal, 50);
    expect(sim.tryForge(slot, [ItemId.Crystal, ItemId.Crystal, ItemId.Crystal])).toBe(true);
    const forge = bag.getSlot(slot).forge;
    reachElite(sim); bench(sim, 'advanced');
    const iron = sim.stock.get(ItemId.IronIngot);
    expect(sim.tryCraft('iron_sword')).toBe(CraftResult.Success);
    expect(bag.countOf(ItemId.WoodSpear)).toBe(0);
    // 저장했다가 이어도 특성을 기억한다.
    const copy = core.cloneNights(JSON.parse(JSON.stringify(sim['nights']!)));
    expect(copy.orders![0]!.forge).toEqual(forge);
    expect(sim.cancelOrder('iron_sword')).toBe(true);
    expect(bag.getSlotsSnapshot().find((s) => s.id === ItemId.WoodSpear)?.forge).toEqual(forge);
    expect(sim.stock.get(ItemId.IronIngot)).toBe(iron);
  });
});
