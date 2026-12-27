import { describe, expect, it } from 'vitest';
import { FARM, GameSimulation, ItemId, NEW_WORLD_LAYOUT, TileObjectType, createTileWithObject, tileKey } from '../src/core';
import { foodFor, weaponFor } from '../src/core/combat/forge';
import { trapSpots, type ExpeditionSite } from '../src/core/simulation/expeditions';
import { MEAL_FX, PLOT } from '../src/core/simulation/farming';
import { ARROW_FX } from '../src/core/simulation/skills';
import { createEmptyInput } from '../src/core/simulation/playerState';
import { setLevel } from './statHelper';

const world = () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  return { sim, p: sim.player };
};
const shoot = (learned: number) => {
  const { sim, p } = world();
  if (learned) setLevel(sim, 'ranged', learned);
  p.inventory.replaceAllSlots(p.inventory.getSlotsSnapshot().map((s, i) => (i === 0 ? { id: ItemId.Bow, count: 1 } : s)));
  p.selectedHotbarSlot = 0;
  p.inventory.addItem(ItemId.Arrow, 5);
  p.aimAngleRad = 0;
  sim['useWeaponFor'](p, weaponFor(p.inventory.getSlot(0))!);
  return { shots: sim.projectiles, left: p.inventory.countOf(ItemId.Arrow) };
};

describe('원거리의 새 해금', () => {
  it('느려지게 하고, 하나 더 꿰뚫고, 곁으로 두 발이 더 나간다. 화살은 하나만 든다', () => {
    const before = shoot(0), after = shoot(40);
    expect([before.shots.length, before.shots[0]!.chill, before.shots[0]!.pierce]).toEqual([1, undefined, undefined]);
    expect([after.shots.length, after.shots[0]!.chill, after.shots[0]!.pierce]).toEqual([3, ARROW_FX.SLOW_SECONDS, 1]);
    expect(after.shots[1]!.damage).toBeCloseTo(after.shots[0]!.damage * ARROW_FX.VOLLEY);
    expect([before.left, after.left]).toEqual([4, 4]);
  });
});

describe('방어·생존의 새 해금', () => {
  it('감싸기를 배운 동료가 곁에 있으면 대신 맞는다', () => {
    const { sim, p } = world(), other = sim.addOrReconnectPlayer('b', '지기');
    Object.assign(other, { x: p.x + 1, y: p.y, layer: p.layer, invulnTimer: 0 });
    p.invulnTimer = 0;
    setLevel(sim, 'defense', 55, other.name);
    sim.damagePlayer(20, p.id);
    expect([p.hp === p.maxHp, other.hp < other.maxHp]).toEqual([true, true]);
    // 감싼 사람이 맞을 것은 다시 넘기지 않는다.
    const hp = other.hp;
    setLevel(sim, 'defense', 55);
    other.invulnTimer = 0;
    sim.damagePlayer(20, other.id);
    expect(p.hp).toBeLessThan(p.maxHp);
    expect(other.hp).toBe(hp);
  });

  it('함정 보기를 배우면 밟아도 피해 지나간다', () => {
    const hits = [false, true].map((learned) => {
      const { sim, p } = world();
      if (learned) setLevel(sim, 'survival', 15);
      const site: ExpeditionSite = { kind: 'den', x: Math.floor(p.x) + 100, y: Math.floor(p.y), born: 1, visit: 1 };
      sim.nights!.sites = [site];
      const spot = trapSpots(site, sim['siteRoll'](site))[0]!;
      Object.assign(p, { x: site.x + spot.dx + 0.5, y: site.y + spot.dy + 0.5, invulnTimer: 0 });
      sim['tickSiteExtras'](sim.nights!);
      return p.maxHp - p.hp > 0;
    });
    expect(hits).toEqual([true, false]);
  });
});

describe('농사의 새 해금', () => {
  const plot = (object: TileObjectType) => {
    const { sim, p } = world(), c = sim.coreCoord!, coord = { x: c.x + 2, y: c.y + 3, layer: 0 };
    sim.world.setTile(coord, createTileWithObject(1, 0, object));
    return { sim, p, coord, key: tileKey(coord) };
  };

  it('약초는 배운 사람만 고를 수 있고, 풀로 거름을 주면 더 거둔다', () => {
    const { sim, p, coord, key } = plot(TileObjectType.Planter);
    p.selectedHotbarSlot = 1;
    const cycle = () => { sim['usePlanter'](p, coord); return sim.planters.get(key)!.crop; };
    expect([cycle(), cycle(), cycle()]).toEqual([ItemId.GrainSeed, ItemId.Spore, ItemId.GrainSeed]);
    setLevel(sim, 'farm', 30);
    expect([cycle(), cycle()]).toEqual([ItemId.Spore, ItemId.Herb]);
    p.inventory.replaceAllSlots(p.inventory.getSlotsSnapshot().map((s, i) => (i === 1 ? { id: ItemId.Fiber, count: 9 } : s)));
    cycle();
    expect([sim.planters.get(key)!.rich, p.inventory.countOf(ItemId.Fiber)]).toEqual([PLOT.RICH_HARVESTS, 9 - PLOT.RICH_FIBER]);
    const planter = sim.planters.get(key)!;
    planter.progress = 1;
    sim['tickPlanters'](0.01, false);
    expect([sim.stock.get(ItemId.Herb), planter.rich]).toEqual([Math.floor(FARM.YIELD * PLOT.RICH_YIELD * PLOT.HERB_SHARE), PLOT.RICH_HARVESTS - 1]);
  });

  it('버섯밭과 큰 텃밭은 배워야 만들고, 더 많이 거둔다', () => {
    const { sim } = world();
    expect([sim.lockedBy('mushroom_bed'), sim.lockedBy('big_garden')]).toEqual(['농사 ‘버섯밭’ 칸', '농사 ‘큰 텃밭’ 칸']);
    setLevel(sim, 'farm', 45);
    expect([sim.lockedBy('mushroom_bed'), sim.lockedBy('big_garden')]).toEqual([null, null]);
    for (const [object, crop, times] of [[TileObjectType.MushroomBed, ItemId.Spore, PLOT.BED_YIELD], [TileObjectType.BigGarden, ItemId.GrainSeed, PLOT.BIG_YIELD]] as const) {
      const made = plot(object);
      made.sim.planters.set(made.key, { coord: made.coord, crop, progress: 1 });
      made.sim['tickPlanters'](0.01, false);
      expect(made.sim.stock.get(crop === ItemId.Spore ? ItemId.Mushroom : ItemId.Grain)).toBe(FARM.YIELD * times);
    }
  });
});

describe('요리의 새 해금', () => {
  it('팀 냄비는 곁의 동료도 함께 먹는다', () => {
    const { sim, p } = world(), near = sim.addOrReconnectPlayer('b', '곁'), far = sim.addOrReconnectPlayer('c', '멀리');
    Object.assign(near, { x: p.x + 2, y: p.y, layer: p.layer, hp: 10 });
    Object.assign(far, { x: p.x + MEAL_FX.SHARE_RADIUS + 3, y: p.y, layer: p.layer, hp: 10 });
    p.inventory.replaceAllSlots(p.inventory.getSlotsSnapshot().map((s, i) => (i === 0 ? { id: ItemId.TeamPot, count: 1 } : s)));
    p.selectedHotbarSlot = 0;
    p.hp = 10;
    p.eatItem = ItemId.TeamPot; p.eatTimer = 0.01;
    sim['tickFood'](p, 0.1, createEmptyInput());
    const gain = foodFor({ id: ItemId.TeamPot, count: 1 })!.fullness;
    expect([near.hp, near.foodBuff, far.hp, far.foodBuff]).toEqual([Math.min(near.maxHp, 10 + gain), 'pot', 10, null]);
  });
});
