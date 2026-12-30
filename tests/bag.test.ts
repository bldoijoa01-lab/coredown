import { describe, expect, it } from 'vitest';
import { GameSimulation, ItemId, NEW_WORLD_LAYOUT, deserializeSimulation, serializeSimulation } from '../src/core';
import { BAG, HAND_SLOTS } from '../src/core/items/bag';
import { Inventory } from '../src/core/items/inventory';

const world = () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  sim.player.inventory.replaceAllSlots([]);
  return sim;
};
const filled = (bag: Inventory) => bag.getSlotsSnapshot().flatMap((s, i) => (s.count ? [[i, s.id, s.count]] : []));

describe('가방', () => {
  it('물건은 한 칸에 하나, 캐는 재료도 한 칸에 하나이며 숫자 키 칸을 비켜 담는다', () => {
    const bag = world().player.inventory;
    bag.addItem(ItemId.Hide, 2); bag.addItem(ItemId.Wood, 2); bag.addItem(ItemId.GrainSeed, 12); bag.addItem(ItemId.RoastMeat, 2);
    expect(filled(bag)).toEqual([[0, ItemId.GrainSeed, 10], [1, ItemId.GrainSeed, 2], [2, ItemId.RoastMeat, 1], [3, ItemId.RoastMeat, 1], [20, ItemId.Hide, 1], [21, ItemId.Hide, 1], [22, ItemId.Wood, 1], [23, ItemId.Wood, 1]]);
  });

  it('배낭을 메면 스무 칸 늘고, 벗어도 넘친 물건은 남지만 더 담지는 못한다', () => {
    const sim = world(), bag = sim.player.inventory;
    expect(bag.addItem(ItemId.Hide, 999)).toBe(999 - BAG.SLOTS);
    sim.player.tools.push(ItemId.Backpack);
    expect(bag.addItem(ItemId.Hide, 5)).toBe(0);
    sim.player.tools.length = 0;
    expect(bag.countOf(ItemId.Hide)).toBe(BAG.SLOTS + 5);
    expect(bag.canFit(ItemId.Fang, 1)).toBe(false);
    const again = deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }))));
    expect(again.player.inventory.countOf(ItemId.Hide)).toBe(BAG.SLOTS + 5);
  });

  it('예전 저장의 큰 묶음은 빈칸만큼 한 칸에 하나씩 펼치고, 하나도 잃지 않는다', () => {
    const bag = world().player.inventory;
    bag.setSlot(3, { id: ItemId.Wood, count: 99 });
    bag.setSlot(25, { id: ItemId.Stone, count: 90 });
    bag.setSlot(30, { id: ItemId.Wood, count: 4, lv: 2 }); bag.setSlot(40, { id: ItemId.Wood, count: 5 }); bag.setSlot(50, { id: ItemId.Wood, count: 3 });
    bag.sortBag();
    expect([bag.countOf(ItemId.Wood), bag.countOf(ItemId.Stone), bag.countOf(ItemId.Wood, 2)]).toEqual([111, 90, 4]);
    expect(bag.getSlot(3).count).toBe(99);
    expect(bag.getSlot(HAND_SLOTS)).toMatchObject({ id: ItemId.Wood, count: 1, lv: 2 });
    expect(bag.getSlot(HAND_SLOTS + 4)).toMatchObject({ id: ItemId.Wood, count: 1 });
    expect(bag.getSlotsSnapshot().filter((s) => s.count > 1)).toHaveLength(2);
    const again = world();
    again.player.inventory.setSlot(30, { id: ItemId.Wood, count: 10 });
    const loaded = deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(again, { worldId: 'w', worldName: 'n', reason: 'manual' }))));
    expect(filled(loaded.player.inventory)).toHaveLength(10);
  });

  it('상자에는 예전처럼 겹치고, 상자로 옮기면 같은 재료가 모두 함께 간다', () => {
    const bag = world().player.inventory, chest = new Inventory(16);
    chest.addItem(ItemId.Wood, 50);
    expect(chest.moveTo(0, bag, 25, 'all')).toBe(1);
    bag.addItem(ItemId.Hide, 1);
    const at = bag.getSlotsSnapshot().findIndex((s) => s.id === ItemId.Hide);
    expect(chest.moveTo(0, bag, at, 'all')).toBe(0);
    expect(chest.countOf(ItemId.Wood) + bag.countOf(ItemId.Wood)).toBe(50);
    expect(chest.transferSlotTo(0, bag)).toBe(49);
    bag.addItem(ItemId.Wood, 3, 2);
    expect(bag.transferKindTo(25, chest)).toBe(50);
    expect([chest.countOf(ItemId.Wood), bag.countOf(ItemId.Wood, 2), bag.countOf(ItemId.Hide)]).toEqual([50, 3, 1]);
  });

  it('가방이 가득 차면 캔 것을 바닥에 두고, 곁에 두면 합친다', () => {
    const sim = world(), p = sim.player;
    p.inventory.addItem(ItemId.Hide, 999);
    sim.dropBags.length = 0;
    const at = { x: Math.floor(p.x), y: Math.floor(p.y), layer: 0 };
    sim['giveDrop'](p, at, ItemId.Stone, 0, 5, 5, true);
    sim['giveDrop'](p, at, ItemId.Stone, 0, 5, 5, true);
    expect(sim.dropBags.map((b) => b.items)).toEqual([[expect.objectContaining({ id: ItemId.Stone, count: 10 })]]);
  });
});
