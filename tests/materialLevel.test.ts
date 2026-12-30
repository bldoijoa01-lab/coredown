import { finishMaking } from './helpers/craft';
import { describe, expect, it } from 'vitest';
import { setLevel } from './statHelper';
import {
  GameSimulation, ItemId, NEW_WORLD_LAYOUT, TileObjectType, createEmptyInput, createTileWithObject, deserializeSimulation, serializeSimulation, weaponFor,
} from '../src/core';
import { BLADES, CRAFTED, PLATES, PROCESSES, PROPS, craftedByItem, craftedItem, findCrafted } from '../src/core/combat/crafted';
import { foodFor, toolFor, wearFor, withArrow } from '../src/core/combat/forge';
import { Stock, packStock, ringLevel, unpackStock } from '../src/core/items/materialLevel';
import { isStockItem } from '../src/core/simulation/build';

/** 레벨이 가장 높은 제작대와 망치. */
const fullBench = (sim: GameSimulation) => {
  const { x, y } = sim.player;
  sim.nights!.mods = { ...sim.nights!.mods, [`${Math.floor(x) + 1},${Math.floor(y)},0`]: { level: 5 } };
  sim.player.inventory.addStack({ id: ItemId.StoneHammer, count: 1, forge: { mats: [ItemId.Stone, ItemId.Wood, ItemId.Fiber], lvs: [9, 9, 9], by: 'a', part: { prep: 0, dur: 9, max: 9, level: 1 } } });
};
const smithy = () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  const at = { x: Math.floor(sim.player.x) + 1, y: Math.floor(sim.player.y), layer: 0 };
  const tile = sim.world.getTile(at);
  sim.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.Workbench));
  sim.player.inventory.replaceAllSlots([]);
  sim.stock.clear();
  for (const id of [ItemId.Wood, ItemId.Stone, ItemId.Fiber, ItemId.IronOre]) sim['addStock'](id, 200);
  sim.enemies.length = 0;
  return sim;
};
const opened = (packed: ReturnType<typeof packStock>) => { const stock = new Stock(); unpackStock(stock, packed); return stock; };
const make = (sim: GameSimulation, ...args: Parameters<GameSimulation['tryAssemble']>) => { const ok = sim.tryAssemble(...args); sim['tickWorkshops'](30); return ok; };
const bagItem = (sim: GameSimulation, id: ItemId) => sim.player.inventory.getSlotsSnapshot().find((s) => s.id === id)!;
const reload = (sim: GameSimulation) => deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }))));

describe('재료 레벨', () => {
  it('기지에서 멀수록 높고, 창고에 레벨마다 쌓인다', () => {
    expect([10, 30, 50, 80, 120].map(ringLevel)).toEqual([1, 2, 3, 4, 5]);
    const stock = new Stock();
    stock.put(ItemId.Wood, 5, 1); stock.put(ItemId.Wood, 3, 4);
    expect(stock.get(ItemId.Wood)).toBe(8);
    expect(stock.take(ItemId.Wood, 6)).toEqual([[ItemId.Wood, 1, 5], [ItemId.Wood, 4, 1]]);
    expect(opened(JSON.parse(JSON.stringify(packStock(stock)))).countAt(ItemId.Wood, 4)).toBe(2);
    expect(opened([[ItemId.Stone, 7]]).countAt(ItemId.Stone, 1)).toBe(7);
  });

  it('창고가 가득 차면 높은 레벨이 낮은 레벨을 밀어낸다', () => {
    const sim = smithy();
    sim['addStock'](ItemId.Wood, 999);
    const full = sim.stock.get(ItemId.Wood)!;
    expect(sim['addStock'](ItemId.Wood, 10, 3)).toBe(10);
    expect(sim.stock.get(ItemId.Wood)).toBe(full);
    expect(sim.stock.countAt(ItemId.Wood, 3)).toBe(10);
    expect(sim['addStock'](ItemId.Wood, 10, 1)).toBe(0);
  });

  it('고른 레벨만 쓰고, 높은 레벨로 만들면 더 세고, 취소하면 레벨째 돌아온다', () => {
    const sim = smithy(), mats = [ItemId.Stone, ItemId.Wood, ItemId.Fiber];
    make(sim, 'spear', mats);
    const plain = bagItem(sim, ItemId.WoodSpear);
    sim.player.inventory.replaceAllSlots([]);
    expect(make(sim, 'spear', mats, [5, 5, 5])).toBe(false);
    for (const id of mats) sim['addStock'](id, 20, 5);
    fullBench(sim);
    expect(sim.tryAssemble('club', mats, [5, 5, 5])).toBe(true);
    expect(sim.stock.countAt(ItemId.Stone, 5)).toBe(12);
    sim.cancelOrder('arm:club');
    expect(sim.stock.countAt(ItemId.Stone, 5)).toBe(20);
    make(sim, 'spear', mats, [5, 5, 5]);
    const fine = bagItem(sim, ItemId.WoodSpear);
    expect(weaponFor(fine)!.damage).toBeGreaterThan(weaponFor(plain)!.damage);
    expect(fine.forge!.part!.max).toBeGreaterThan(plain.forge!.part!.max);
    expect(bagItem(reload(sim), ItemId.WoodSpear).forge).toEqual(fine.forge);
  });

  it('건물은 낮은 레벨부터 쓴다', () => {
    const sim = smithy();
    sim['addStock'](ItemId.Wood, 50, 3);
    sim['spend'](sim.player, [{ id: ItemId.Wood, count: 60 }]);
    expect([sim.stock.countAt(ItemId.Wood, 1), sim.stock.countAt(ItemId.Wood, 3)]).toEqual([140, 50]);
  });

  it('창고와 가방, 만드는 중인 것이 저장해도 레벨을 지킨다', () => {
    const sim = smithy();
    sim['addStock'](ItemId.Wood, 9, 4);
    sim.player.inventory.addItem(ItemId.Stone, 6, 3);
    setLevel(sim, 'craft', 5);
    sim.tryProcess('trim', ItemId.Wood, 4, 2);
    const loaded = reload(sim);
    expect(loaded.stock.countAt(ItemId.Wood, 4)).toBe(5);
    expect(loaded.player.inventory.countOf(ItemId.Stone, 3)).toBe(6);
    finishMaking(loaded);
    expect(loaded.stock.countAt(ItemId.Plank, 4)).toBe(2);
  });
});

describe('손질', () => {
  it('제작소에서 레벨을 지켜 창고로, 먹을 것은 가방으로 온다', () => {
    const sim = smithy();
    sim['addStock'](ItemId.Meat, 3, 2);
    expect(sim.tryProcess('roast', ItemId.Meat, 2, 3)).toBe(true);
    expect(sim.stock.get(ItemId.Meat) ?? 0).toBe(0);
    finishMaking(sim);
    expect(isStockItem(ItemId.RoastMeat) ? sim.stock.countAt(ItemId.RoastMeat, 2) : sim.player.inventory.countOf(ItemId.RoastMeat, 2)).toBe(3);
  });

  it('스탯·재료·이상한 값은 막고, 취소하면 그대로 돌아온다', () => {
    const sim = smithy();
    expect(sim.tryProcess('trim', ItemId.Wood, 1, 1)).toBe(false);
    setLevel(sim, 'craft', 5);
    expect(sim.tryProcess('grind', ItemId.Stone, 1, 1)).toBe(false);
    expect(sim.tryProcess('trim', ItemId.Stone, 1, 1)).toBe(false);
    expect(sim.tryProcess('trim', ItemId.Wood, 5, 1)).toBe(false);
    for (const n of [0.5, NaN, Infinity, '3']) expect(sim.tryProcess('trim', ItemId.Wood, 1, n)).toBe(false);
    expect(sim.tryProcess('trim', ItemId.Wood, 1, 9999)).toBe(true);
    expect(sim.stock.get(ItemId.Wood)).toBe(160);
    sim.cancelOrder('prep:trim');
    expect(sim.stock.get(ItemId.Wood)).toBe(200);
  });

  it('합금은 함께 드는 재료까지 쓰고, 취소하면 모두 돌려준다', () => {
    const sim = smithy(), have = () => [ItemId.CopperOre, ItemId.TinOre, ItemId.Coal].map((id) => sim.stock.get(id) ?? 0);
    setLevel(sim, 'craft', 15);
    for (const id of [ItemId.CopperOre, ItemId.TinOre, ItemId.Coal]) sim.stock.set(id, 0);
    sim.stock.put(ItemId.CopperOre, 30, 3);
    sim.stock.put(ItemId.TinOre, 2, 1);
    sim.stock.put(ItemId.Coal, 9, 1);
    expect(sim.tryProcess('bronze', ItemId.CopperOre, 3, 3)).toBe(false);
    expect(have()).toEqual([30, 2, 9]);
    expect(sim.tryProcess('bronze', ItemId.CopperOre, 3, 2)).toBe(true);
    expect(have()).toEqual([24, 0, 7]);
    sim.cancelOrder('prep:bronze');
    expect(have()).toEqual([30, 2, 9]);
    expect(sim.tryProcess('bronze', ItemId.CopperOre, 3, 2)).toBe(true);
    for (let t = 0; t < 30; t += 0.5) sim['tickWorkshops'](0.5);
    // 레벨은 크리스탈을 따른다.
    expect(sim.teamCount(ItemId.Bronze, undefined, 3)).toBe(2);
  });

  it('강철은 철보다 강하고 티타늄 합금판보다 약하다', () => {
    const cut = (id: ItemId) => [BLADES[id]!.damage, PLATES[id]!.guard];
    const [iron, steel, alloy] = [ItemId.IronIngot, ItemId.SteelPlate, ItemId.AlloyPlate].map(cut);
    for (const i of [0, 1]) { expect(steel![i]!).toBeGreaterThan(iron![i]!); expect(steel![i]!).toBeLessThan(alloy![i]!); }
    expect(craftedItem(findCrafted('pickaxe')!, [ItemId.SteelPlate, ItemId.Wood, ItemId.Fiber])).toBe(ItemId.IronPickaxe);
  });

  it('손질한 재료는 모두 쓰는 칸이 있다', () => {
    for (const p of PROCESSES) expect(Object.values(PROPS).some((t) => t[p.to]), p.name).toBe(true);
    for (const c of CRAFTED) expect(craftedByItem(c.item)).toBe(c);
  });
});

describe('골라 만든 도구·옷·화살·요리', () => {
  it('쇠붙이를 넣은 곡괭이는 티타늄까지 캐고, 캘 때 닳는다', () => {
    const sim = smithy();
    make(sim, 'pickaxe', [ItemId.IronOre, ItemId.Wood, ItemId.Fiber]);
    const pick = bagItem(sim, ItemId.IronPickaxe);
    expect(toolFor(pick).tier).toBe(toolFor({ id: ItemId.IronPickaxe, count: 1 }).tier);
    const at = { x: Math.floor(sim.player.x) - 1, y: Math.floor(sim.player.y), layer: 0 }, tile = sim.world.getTile(at);
    sim.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.StoneWall));
    const i = sim.player.inventory.getSlotsSnapshot().findIndex((s) => s.id === ItemId.IronPickaxe);
    for (let t = 0; t < 400 && sim.world.getTile(at).object === TileObjectType.StoneWall; t++) sim.tick(0.05, { ...createEmptyInput(i), interactPressed: t < 2, aimWorldX: at.x + .5, aimWorldY: at.y + .5 });
    expect(sim.world.getTile(at).object).toBe(TileObjectType.None);
    expect(sim.player.inventory.getSlot(i).forge!.part!.dur).toBe(pick.forge!.part!.dur - 1);
  });

  it('가죽옷은 가방에 있으면 덜 다치고, 맞을 때 닳는다', () => {
    const sim = smithy();
    sim['addStock'](ItemId.Hide, 10, 3);
    fullBench(sim);
    make(sim, 'hide_armor', [ItemId.Hide, ItemId.Hide], [3, 3]);
    const worn = bagItem(sim, ItemId.HideArmor), before = sim.player.hp;
    sim.damagePlayer(20);
    expect(before - sim.player.hp).toBeCloseTo(20 * (1 - wearFor(worn)!.cut), 0);
    expect(bagItem(sim, ItemId.HideArmor).forge!.part!.dur).toBe(worn.forge!.part!.dur - 1);
  });

  it('화살과 요리는 제작소 없이 만들고, 재료가 결과를 바꾼다', () => {
    const sim = smithy();
    sim['nearStations'] = () => new Set();
    for (const id of [ItemId.VenomSac, ItemId.Mushroom, ItemId.Grain, ItemId.DriedMeat]) sim.player.inventory.addItem(id, 6);
    expect(sim.tryAssemble('arrow', [ItemId.IronOre, ItemId.Wood, ItemId.Fiber])).toBe(true);
    expect(sim.tryAssemble('arrow', [ItemId.IronOre, ItemId.Wood, ItemId.Fiber])).toBe(true);
    finishMaking(sim);
    const arrows = bagItem(sim, ItemId.Arrow), bow = weaponFor({ id: ItemId.Bow, count: 1 })!;
    expect(arrows.count).toBe(20);
    expect(withArrow(bow, arrows).damage).toBeGreaterThan(bow.damage);
    expect(sim.tryAssemble('stew', [ItemId.Mushroom, ItemId.DriedMeat])).toBe(true);
    finishMaking(sim);
    expect(foodFor(bagItem(sim, ItemId.Stew))!.seconds).toBeGreaterThan(foodFor({ id: ItemId.Stew, count: 1 })!.seconds);
  });

  it('멀리서 채굴기로 캐도 광물은 Lv1으로만 창고에 쌓인다', () => {
    const sim = smithy(), c = sim.coreCoord!;
    sim['addStock'](ItemId.CopperOre, 5, 4);
    const had = sim.stock.countAt(ItemId.CopperOre, 1);
    const at = { x: c.x + 100, y: c.y, layer: 0 };
    sim.world.setTile({ ...at, x: at.x + 1 }, createTileWithObject(sim.world.getTile(at).ground, sim.world.getTile(at).biome, TileObjectType.CopperOreWall));
    sim.miners.set('far', { coord: at, vein: TileObjectType.CopperOreWall, progress: 0, stored: 0 });
    Object.assign(sim, { isLinked: () => true });
    sim.power.satisfactionOf = () => 1;
    expect(sim.levelAt(at.x, at.y)).toBe(5);
    for (let i = 0; i < 50; i++) sim.tick(.1, createEmptyInput());
    expect(sim.stock.countAt(ItemId.CopperOre, 1)).toBe(had + 1);
    expect([sim.stock.countAt(ItemId.CopperOre, 4), sim.stock.countAt(ItemId.CopperOre, 5)]).toEqual([5, 0]);
  });
});
