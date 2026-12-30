import { describe, expect, it } from 'vitest';
import { GameSimulation, ItemId, NEW_WORLD_LAYOUT, TileObjectType, createTileWithObject, type BuildingMod } from '../src/core';
import { findCrafted } from '../src/core/combat/crafted';
import { toolLevel } from '../src/core/combat/forge';
import { benchCap, buildingLevel, upgradeCost } from '../src/core/simulation/build';
import { finishMaking } from './helpers/craft';
import { setLevel } from './statHelper';

const MATS = [ItemId.Stone, ItemId.Wood, ItemId.Fiber];
const world = (mod?: BuildingMod) => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  const at = { x: Math.floor(sim.player.x) + 1, y: Math.floor(sim.player.y), layer: 0 }, tile = sim.world.getTile(at);
  sim.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.Workbench));
  if (mod) sim.nights!.mods = { [`${at.x},${at.y},0`]: mod };
  sim.player.inventory.replaceAllSlots([]);
  sim.enemies.length = 0;
  for (const id of [...MATS, ItemId.Hide]) for (const lv of [1, 2, 3, 4, 5]) sim['addStock'](id, 60, lv);
  return { sim, at };
};
const hammer = (sim: GameSimulation, lv: number) => {
  expect(sim.tryAssemble('hammer', MATS, [lv, lv, lv])).toBe(true);
  finishMaking(sim);
  return sim.player.inventory.getSlotsSnapshot().find((s) => s.id === ItemId.StoneHammer)!;
};
const at = (sim: GameSimulation, lv: number, id = 'club', mats = MATS) => sim.tryAssemble(id, mats, mats.map(() => lv));

describe('제작대와 작업 망치의 레벨', () => {
  it('망치가 없으면 Lv1 재료만, 있으면 망치보다 한 단계 높은 재료까지 넣는다', () => {
    const { sim } = world({ level: 3 });
    expect([at(sim, 2), at(sim, 1)]).toEqual([false, true]);
    sim.cancelOrder('arm:club');
    const made = hammer(sim, 2);
    expect(toolLevel(made)).toBe(2);
    expect(sim.craftLimit(findCrafted('club')!, MATS)).toMatchObject({ lv: 3, by: 'hammer' });
    expect([at(sim, 4), at(sim, 3)]).toEqual([false, true]);
    finishMaking(sim);
    expect(sim.player.inventory.getSlotsSnapshot().find((s) => s.id === ItemId.StoneHammer)!.forge!.part!.dur).toBe(made.forge!.part!.dur - 1);
  });

  it('제작대 레벨 하나에 재료 레벨 둘이 열리고, 옷은 제작대만 본다', () => {
    const { sim } = world();
    setLevel(sim, 'craft', 30);
    hammer(sim, 5);
    const clothes = [ItemId.Hide, ItemId.Hide];
    expect(sim.craftLimit(findCrafted('club')!, MATS)).toMatchObject({ lv: 2, by: 'bench' });
    expect([at(sim, 3), at(sim, 3, 'hide_armor', clothes)]).toEqual([false, false]);
    expect(at(sim, 2, 'hide_armor', clothes)).toBe(true);
    const { sim: next } = world({ level: 2 });
    setLevel(next, 'craft', 30);
    expect(at(next, 4, 'hide_armor', clothes)).toBe(true);
  });

  it('손으로 만드는 창과 첫 도구에는 제한이 없다', () => {
    const { sim } = world();
    expect([at(sim, 5, 'spear'), at(sim, 5, 'pickaxe')]).toEqual([true, true]);
  });

  it('제작대를 우클릭 창에서 올리고, 코어 등급이 한도를 정한다', () => {
    const { sim, at: bench } = world(), object = TileObjectType.Workbench;
    for (const id of [ItemId.IronOre, ItemId.IronIngot, ItemId.MechanicalPart, ItemId.SteelPlate]) sim['addStock'](id, 200);
    expect(sim.benchReach()).toBe(2);
    expect(sim.upgradeBuilding(bench.x, bench.y)).toBe(true);
    expect(sim.benchReach()).toBe(4);
    expect(sim.upgradeBuilding(bench.x, bench.y)).toBe(false);
    sim.coreState!.level = 3;
    for (let i = 0; i < 3; i++) expect(sim.upgradeBuilding(bench.x, bench.y)).toBe(true);
    expect(sim.benchReach()).toBe(10);
    expect(upgradeCost(object, { level: 5 })).toBeNull();
    expect([buildingLevel(object, { kind: 'advanced' }), buildingLevel(object, { kind: 'elite' }), buildingLevel(object, { kind: 'elite', level: 5 })]).toEqual([3, 4, 5]);
    expect(benchCap(5)).toBe(10);
  });
});
