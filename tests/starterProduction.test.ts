import './classicRules';
import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  CraftResult,
  GameSimulation,
  ItemId,
  TileObjectType,
  createEmptyInput,
  tileKey,
} from '../src/core';

describe('Early production from the landing plains', () => {
  it('gathers and smelts enough local copper for a powered turret, ammo and a rifle', () => {
    const sim = new GameSimulation(777);
    const player = sim.player;
    const inventory = player.inventory;
    const slot = (id: ItemId) => {
      const index = inventory.getSlotsSnapshot().findIndex((stack) => stack.id === id);
      expect(index, `inventory slot for ${id}`).toBeGreaterThanOrEqual(0);
      return index;
    };
    const aim = (x: number, y: number, id: ItemId = ItemId.None) => ({
      ...createEmptyInput(slot(id)),
      aimWorldX: x + 0.5,
      aimWorldY: y + 0.5,
    });
    const use = (x: number, y: number, id: ItemId) => {
      sim.tick(0.05, { ...aim(x, y, id), primaryPressed: true });
    };
    const harvest = (x: number, y: number, type: TileObjectType, tool = ItemId.None) => {
      const coord = { x, y, layer: 0 };
      const adjacent = [[-1, 0], [0, -1], [1, 0], [0, 1]].find(([dx, dy]) =>
        !sim.world.isSolid({ x: x + dx, y: y + dy, layer: 0 }),
      );
      if (!adjacent || sim.world.getTile(coord).object !== type) return;
      // Place the player next to the generated resource; navigation is not under test.
      player.x = x + adjacent[0] + 0.5;
      player.y = y + adjacent[1] + 0.5;
      for (let hit = 0; hit < 8 && sim.world.getTile(coord).object === type; hit++) {
        sim.tick(0.4, { ...aim(x, y, tool), primaryPressed: true });
      }
      expect(sim.world.getTile(coord).object).not.toBe(type);
    };
    const nearby = (type: TileObjectType, item: ItemId, amount: number) => {
      for (let y = -15; y <= 15 && inventory.countOf(item) < amount; y++) {
        for (let x = -15; x <= 15 && inventory.countOf(item) < amount; x++) {
          if (x * x + y * y <= 18 * 18) harvest(x, y, type);
        }
      }
      expect(inventory.countOf(item)).toBeGreaterThanOrEqual(amount);
    };
    const craft = (recipe: string) => expect(sim.tryCraft(recipe), recipe).toBe(CraftResult.Success);

    use(0, -2, ItemId.CoreKit);
    nearby(TileObjectType.AlienTree, ItemId.Wood, 28);
    nearby(TileObjectType.StoneWall, ItemId.Stone, 12);
    craft('stone_pickaxe');
    for (let y = -7; y <= -6; y++) {
      for (let x = 12; x <= 14; x++) harvest(x, y, TileObjectType.CopperOreWall, ItemId.StonePickaxe);
    }
    expect(inventory.countOf(ItemId.CopperOre)).toBe(12);

    player.x = player.y = 0.5;
    craft('workbench');
    use(-1, 0, ItemId.WorkbenchItem);
    craft('furnace');
    use(-1, 1, ItemId.FurnaceItem);
    sim.tick(0.05, { ...aim(-1, 1), interactPressed: true });
    expect(sim.tryLoadFurnaceOre(ItemId.CopperOre, 12)).toBe(true);
    expect(sim.tryLoadFurnaceFuel(6)).toBe(true);
    for (let i = 0; i < 12; i++) sim.tick(BALANCE.FURNACE_SMELT_SECONDS, createEmptyInput());
    expect(sim.tryCollectFurnaceOutput()).toBe(12);
    sim.closeModals();
    craft('turret');
    craft('bolt_rifle');
    craft('basic_ammo');
    craft('chest');
    use(1, -1, ItemId.TurretItem);
    use(2, 0, ItemId.ChestItem);
    sim.tick(0.05, { ...aim(2, 0), interactPressed: true });
    expect(sim.tryTransferPlayerToChest(slot(ItemId.BasicAmmo))).toBe(10);
    sim.tick(0.05, createEmptyInput());

    const turretKey = tileKey({ x: 1, y: -1, layer: 0 });
    expect(sim.power.satisfactionOf(turretKey)).toBeCloseTo(1);
    expect(sim.turrets.get(turretKey)?.ammo).toBe(10);
    expect(sim.threat.waveNumber).toBe(1);

    sim.closeModals();
    sim.threat.triggerWaveSoon(1);
    for (let i = 0; i < 100 && sim.turrets.get(turretKey)!.ammo === 10; i++) {
      sim.tick(0.2, createEmptyInput());
    }
    expect(sim.threat.waveNumber).toBe(2);
    expect(sim.turrets.get(turretKey)!.ammo).toBeLessThan(10);
  });
});
