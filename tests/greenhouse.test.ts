import './classicRules';
import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import { settleIdleProduction } from '../src/server/idleProduction';

function base() {
  const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
  const [x, y] = sim.world.generator.scoutRoute.wreck;
  const p = sim.player;
  const tick = (aimX: number, aimY: number) => sim.tick(1.1, { ...core.createEmptyInput(), aimWorldX: aimX, aimWorldY: aimY, interactPressed: true });
  p.x = x + .5; p.y = y + 1.5; tick(x + .5, y + .5);
  const slot = p.selectedHotbarSlot;
  const hold = (id: core.ItemId, count: number) => p.inventory.replaceAllSlots(p.inventory.getSlotsSnapshot().map((_, i) => (i === slot ? { id, count } : { id: core.ItemId.None, count: 0 })));
  const useAt = (dx: number, dy: number) => {
    const at = { x: x + dx, y: y + dy, layer: 0 };
    p.x = at.x + .5; p.y = at.y + 2; sim.tick(1.1, core.createEmptyInput());
    tick(at.x + .5, at.y + .5);
    return sim.world.getTile(at).object;
  };
  for (const { id, need } of core.DRONE_COST) { hold(id, need); useAt(3, 0); }
  sim.tick(1.1, core.createEmptyInput());
  for (const { id, need } of core.GREENHOUSE_COST) { hold(id, need); useAt(0, 3); }
  return { sim, hold, use: () => useAt(0, 3) };
}

describe('greenhouse', () => {
  it('builds below the core, grows while away up to one harvest and harvests', () => {
    const { sim, hold, use } = base();
    expect(sim.world.getTile(sim.greenhouse!.coord).object).toBe(core.TileObjectType.Greenhouse);
    expect(sim.unlockedTechs.has('greenhouse_farming')).toBe(true);
    hold(core.ItemId.GrainSeed, 4);
    use();
    expect(sim.greenhouse!.slots.every((s) => s.crop === core.ItemId.GrainSeed)).toBe(true);
    expect(settleIdleProduction(sim, 3_600_000)?.crops).toBe(4);
    const loaded = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(loaded.greenhouse!.slots[0]!.progress).toBe(1);
    use();
    expect(sim.player.inventory.countOf(core.ItemId.Grain)).toBe(8);
    expect(sim.player.inventory.countOf(core.ItemId.GrainSeed)).toBe(4);
  });

  it('needs the module for trays and a cook table for meals', () => {
    const fresh = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
    expect(fresh.tryUnlockTech('greenhouse_farming').ok).toBe(false);
    expect(fresh.crafting.canCraft('grow_tray', fresh.player.inventory, true, fresh.unlockedTechs)).toBe(core.CraftResult.TechLocked);
    const { sim, hold } = base();
    hold(core.ItemId.Grain, 3);
    sim.player.inventory.addItem(core.ItemId.Mushroom, 1);
    expect(sim.tryCraft('miner_pie')).toBe(core.CraftResult.RequiresStation);
    const p = sim.player;
    sim.world.setTile({ x: Math.floor(p.x) + 1, y: Math.floor(p.y), layer: 0 }, { ...sim.world.getTile({ x: Math.floor(p.x) + 1, y: Math.floor(p.y), layer: 0 }), object: core.TileObjectType.CookTable });
    expect(sim.tryCraft('miner_pie')).toBe(core.CraftResult.Success);
  });
});
