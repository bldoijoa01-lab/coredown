import './classicRules';
import { describe, expect, it } from 'vitest';
import * as core from '../src/core';

describe('resource tech tier 2', () => {
  it('generates coal, tin and quartz veins in the rock belt', () => {
    const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
    const found = new Set<core.TileObjectType>();
    for (let x = -95; x <= 95; x++) for (let y = -95; y <= 95; y++) found.add(sim.world.getTile({ x, y, layer: 0 }).object);
    for (const vein of [core.TileObjectType.CoalWall, core.TileObjectType.TinWall, core.TileObjectType.QuartzWall]) expect(found.has(vein)).toBe(true);
  });

  it('mines from a vein through pipes into a chest, saves, and leaves the vein behind', () => {
    const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
    const [x, y] = sim.world.generator.scoutRoute.wreck;
    const p = sim.player;
    p.x = x + .5; p.y = y + 1.5;
    sim.tick(1.1, { ...core.createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true });
    const put = (dx: number, object: core.TileObjectType) => sim.world.setTile({ x: x + dx, y: y + 4, layer: 0 }, { ...sim.world.getTile({ x: x + dx, y: y + 4, layer: 0 }), object, objectHp: 100, objectMaxHp: 100 });
    put(0, core.TileObjectType.CoalWall); put(1, core.TileObjectType.None);
    p.x = x + .5; p.y = y + 2.5;
    const slot = p.selectedHotbarSlot;
    p.inventory.replaceAllSlots(p.inventory.getSlotsSnapshot().map((_, i) => (i === slot ? { id: core.ItemId.MinerItem, count: 1 } : { id: core.ItemId.None, count: 0 })));
    sim.tick(.1, { ...core.createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + 4.5, primaryPressed: true });
    expect(sim.world.getTile({ x, y: y + 4, layer: 0 }).object).toBe(core.TileObjectType.AutoMiner);
    put(1, core.TileObjectType.Pipe); put(2, core.TileObjectType.Chest);
    for (let i = 0; i < 30; i++) sim.tick(1, core.createEmptyInput());
    const chest = sim.chests.get(core.tileKey({ x: x + 2, y: y + 4, layer: 0 }))!;
    expect(chest.countOf(core.ItemId.Coal)).toBeGreaterThanOrEqual(4);
    const loaded = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(loaded.miners.size).toBe(1);
    p.inventory.replaceAllSlots(p.inventory.getSlotsSnapshot().map((_, i) => (i === slot ? { id: core.ItemId.BronzePickaxe, count: 1 } : { id: core.ItemId.None, count: 0 })));
    for (let i = 0; i < 6 && sim.miners.size; i++) sim.tick(1, { ...core.createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + 4.5, primaryPressed: true });
    expect(sim.miners.size).toBe(0);
    expect(sim.world.getTile({ x, y: y + 4, layer: 0 }).object).toBe(core.TileObjectType.CoalWall);
  });

  it('needs the alloy furnace for bronze', () => {
    const sim = new core.GameSimulation(42);
    sim.player.inventory.addItem(core.ItemId.CopperIngot, 3);
    sim.player.inventory.addItem(core.ItemId.TinOre, 1);
    sim.player.inventory.addItem(core.ItemId.Coal, 1);
    expect(sim.tryCraft('bronze')).toBe(core.CraftResult.RequiresStation);
    const p = sim.player;
    const at = { x: Math.floor(p.x) + 1, y: Math.floor(p.y), layer: 0 };
    sim.world.setTile(at, { ...sim.world.getTile(at), object: core.TileObjectType.AlloyFurnace });
    expect(sim.tryCraft('bronze')).toBe(core.CraftResult.Success);
  });
});
