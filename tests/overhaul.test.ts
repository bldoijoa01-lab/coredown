import { describe, expect, it } from 'vitest';
import * as core from '../src/core';

/** 개편 1단계: 새 월드에서 포탑이 전력·탄약 없이 바로 쏜다. */
describe('overhaul stage 1', () => {
  const world = () => {
    const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
    const [x, y] = sim.world.generator.scoutRoute.wreck;
    sim.player.x = x + .5; sim.player.y = y + 1.5;
    sim.tick(1.1, { ...core.createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true });
    return { sim, core: sim.coreState!.coord };
  };

  it('a freshly placed turret shoots with no wire and no ammo', () => {
    const { sim, core: base } = world();
    const p = sim.player;
    p.inventory.replaceAllSlots(p.inventory.getSlotsSnapshot().map((_, i) =>
      i === p.selectedHotbarSlot ? { id: core.ItemId.TurretItem, count: 1 } : { id: core.ItemId.None, count: 0 }));
    const at = { x: base.x + 2, y: base.y + 2 };
    p.x = at.x + 1.5; p.y = at.y + .5;
    sim.world.setTile({ ...at, layer: 0 }, { ...sim.world.getTile({ ...at, layer: 0 }), object: core.TileObjectType.None });
    sim.tick(.1, { ...core.createEmptyInput(), aimWorldX: at.x + .5, aimWorldY: at.y + .5, primaryPressed: true });
    const turret = [...sim.turrets.values()][0]!;
    expect(turret.ammo).toBe(0);
    sim.spawnEnemy('charger', at.x + 4.5, at.y + .5, 0);
    for (let i = 0; i < 10; i++) sim.tick(.2, core.createEmptyInput());
    expect(turret.ammo).toBe(0);
    expect(turret.targetEnemyId === null && sim.enemies.length > 0).toBe(false);
  });

  it('never runs out of air or food', () => {
    const { sim } = world();
    for (let i = 0; i < 300; i++) sim.tick(1, core.createEmptyInput());
    expect([sim.player.oxygen, sim.player.satiety]).toEqual([sim.player.maxOxygen, core.SATIETY.START]);
  });

  it('keeps parked items out of crafting and parked cards out of the draw', () => {
    const outputs = new core.CraftingSystem().recipes.map((r) => r.outputId);
    for (const id of [core.ItemId.GeneratorItem, core.ItemId.SolarPanelItem, core.ItemId.OxygenTank, core.ItemId.Bread]) expect(outputs).not.toContain(id);
    expect(outputs).toContain(core.ItemId.TurretItem);
    for (let night = 1; night < 30; night++) {
      for (const id of core.drawCards([], 4, (salt) => ((salt * 37 + night * 11) % 97) / 97, [], night)) expect(core.isParkedCard(id)).toBe(false);
    }
  });
});
