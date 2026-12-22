import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import { settleIdleProduction } from '../src/server/idleProduction';

function baseSim() {
  const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
  const [x, y] = sim.world.generator.scoutRoute.wreck;
  const p = sim.player;
  const tick = (aimX: number, aimY: number) => sim.tick(1.1, { ...core.createEmptyInput(), aimWorldX: aimX, aimWorldY: aimY, interactPressed: true });
  p.x = x + .5; p.y = y + 1.5;
  tick(x + .5, y + .5); // 함선 가동
  const at = { x: x + 3, y, layer: 0 };
  p.x = at.x + .5; p.y = at.y + 2;
  sim.tick(1.1, core.createEmptyInput());
  return { sim, at, use: () => tick(at.x + .5, at.y + .5) };
}

describe('drone hangar', () => {
  it('gathers 2 per minute, stops at 200 and balances goods', () => {
    const hangar: core.DroneHangarState = { coord: { x: 0, y: 0, layer: 0 }, stock: [0, 0, 0], focus: core.ItemId.None, carry: 0 };
    expect(core.advanceDrones(hangar, 180)).toBe(6);
    expect(hangar.stock).toEqual([2, 2, 2]);
    hangar.focus = core.ItemId.Stone;
    core.advanceDrones(hangar, 1e6);
    expect(core.droneTotal(hangar)).toBe(core.DRONE_CAP);
    expect(hangar.stock[1]).toBe(196);
  });

  it('builds from team materials beside the ship base, collects and survives a save', () => {
    const { sim, at, use } = baseSim();
    expect(sim.coreCoord).not.toBeNull();
    expect(sim.world.getTile(at).object).toBe(core.TileObjectType.HangarFrame);
    const slot = sim.player.selectedHotbarSlot;
    for (const { id, need } of core.DRONE_COST) {
      sim.player.inventory.replaceAllSlots(sim.player.inventory.getSlotsSnapshot().map((s, i) => (i === slot ? { id, count: need } : s)));
      use();
    }
    expect(sim.world.getTile(at).object).toBe(core.TileObjectType.DroneHangar);
    sim.player.inventory.replaceAllSlots(sim.player.inventory.getSlotsSnapshot().map(() => ({ id: core.ItemId.None, count: 0 })));
    core.advanceDrones(sim.hangar!, 300);
    const loaded = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(core.droneTotal(loaded.hangar!)).toBeGreaterThanOrEqual(10);
    use();
    expect(sim.player.inventory.countOf(core.ItemId.Wood)).toBeGreaterThan(0);
    expect(core.droneTotal(sim.hangar!)).toBe(0);
    expect(settleIdleProduction(sim, 60 * 60 * 1000)?.drones).toBe(120);
  });
});
