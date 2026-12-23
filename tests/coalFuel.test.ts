import './classicRules';
import { describe, expect, it } from 'vitest';
import { BALANCE, COAL_FUEL_MULT, GameSimulation, ItemId } from '../src/core';

describe('용광로 석탄 연료', () => {
  it('석탄 1개로 목재의 세 배를 제련한다', () => {
    const sim = new GameSimulation(1, 256);
    const coord = { x: 1, y: 1, layer: 0 };
    const furnace = { coord, fuel: 0, inputOre: ItemId.None, inputCount: 0, outputIngot: ItemId.None, outputCount: 0, progress: 0 };
    sim.furnaces.set('1,1,0', furnace);
    sim.player.openFurnaceCoord = coord;
    expect(sim.tryLoadFurnaceFuel(1, undefined, true)).toBe(false);
    sim.player.inventory.addItem(ItemId.Coal, 2);
    expect(sim.tryLoadFurnaceFuel(1, undefined, true)).toBe(true);
    expect(furnace.fuel).toBe(BALANCE.FURNACE_WOOD_FUEL_SMELTS * COAL_FUEL_MULT);
    expect(sim.player.inventory.countOf(ItemId.Coal)).toBe(1);
  });
});
