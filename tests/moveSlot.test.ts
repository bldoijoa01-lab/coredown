import { describe, expect, it } from 'vitest';
import { Inventory, ItemId } from '../src/core';

const setup = () => {
  const bag = new Inventory(4);
  const chest = new Inventory(4);
  bag.setSlot(0, { id: ItemId.Wood, count: 9 });
  return { bag, chest };
};

describe('moving stacks between slots', () => {
  it('places all, half or one into the chosen slot and merges', () => {
    const { bag, chest } = setup();
    expect(bag.moveTo(0, chest, 2, 'half')).toBe(5);
    expect(bag.moveTo(0, chest, 2, 'one')).toBe(1);
    expect(chest.getSlot(2).count).toBe(6);
    expect(bag.moveTo(0, chest, 2, 'all')).toBe(3);
    expect(chest.countOf(ItemId.Wood)).toBe(9);
    expect(bag.countOf(ItemId.Wood)).toBe(0);
  });
  it('swaps different items only when the whole stack moves', () => {
    const { bag, chest } = setup();
    chest.setSlot(0, { id: ItemId.Stone, count: 2 });
    expect(bag.moveTo(0, chest, 0, 'one')).toBe(0);
    expect(bag.countOf(ItemId.Wood)).toBe(9);
    bag.moveTo(0, chest, 0, 'all');
    expect(bag.getSlot(0)).toEqual({ id: ItemId.Stone, count: 2 });
    expect(chest.getSlot(0)).toEqual({ id: ItemId.Wood, count: 9 });
  });
  it('ignores slots outside the inventory', () => {
    const { bag, chest } = setup();
    expect(bag.moveTo(0, chest, 99, 'all')).toBe(0);
    expect(bag.countOf(ItemId.Wood)).toBe(9);
  });
});
