import { describe, expect, it } from 'vitest';
import * as core from '../src/core';

function builtAntenna() {
  const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
  const [x, y] = sim.world.generator.scoutRoute.wreck;
  const p = sim.player;
  const tick = (aimX: number, aimY: number) => sim.tick(1.1, { ...core.createEmptyInput(), aimWorldX: aimX, aimWorldY: aimY, interactPressed: true });
  p.x = x + .5; p.y = y + 1.5; tick(x + .5, y + .5);
  // 첫 두 번의 습격은 이미 지난 상태로 본다.
  for (const wave of [0, 1]) sim.guideFlags.add(core.prologueWaveFlag(wave));
  const slot = p.selectedHotbarSlot;
  const hold = (id: core.ItemId, count: number) => p.inventory.replaceAllSlots(p.inventory.getSlotsSnapshot().map((s, i) => (i === slot ? { id, count } : s)));
  const useAt = (dx: number) => {
    const at = { x: x + dx, y, layer: 0 };
    p.x = at.x + .5; p.y = at.y + 2; sim.tick(1.1, core.createEmptyInput());
    tick(at.x + .5, at.y + .5);
    return sim.world.getTile(at).object;
  };
  for (const { id, need } of core.DRONE_COST) { hold(id, need); useAt(3); }
  sim.tick(1.1, core.createEmptyInput());
  for (const { id, need } of core.ANTENNA_COST) { hold(id, need); useAt(-3); }
  hold(core.ItemId.None, 0);
  return { sim, use: () => useAt(-3) };
}

describe('signal antenna', () => {
  it('builds after the hangar, needs two presses to start, and brings a small rush', () => {
    const { sim, use } = builtAntenna();
    expect(use()).toBe(core.TileObjectType.Antenna);
    expect(sim.antenna!.active).toBe(false);
    use();
    expect(sim.antenna!.active).toBe(true);
    expect(sim.enemies.filter((e) => e.raid === 'rush').length).toBeGreaterThan(0);
  });

  it('places a chosen site, clears it when the crates are empty, and rotates the next one', () => {
    const { sim, use } = builtAntenna();
    use(); use();
    sim.enemies.length = 0;
    for (const direction of ['east', 'north', 'west'] as const) {
      use();
      expect(sim.player.openAntenna).toBe(true);
      expect(sim.chooseSignal(direction)).toBe(true);
      const site = sim.antenna!.signal!;
      const crates = core.signalCrates(site);
      expect(sim.world.getTile({ ...crates[0]!, layer: 0 }).object).toBe(core.TileObjectType.CargoCrate);
      const loaded = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
      expect(loaded.antenna?.signal).toEqual(site);
      for (const c of crates) {
        const chest = loaded.chests.get(core.tileKey({ ...c, layer: 0 }))!;
        expect(chest.isEmpty).toBe(false);
        const real = sim.chests.get(core.tileKey({ ...c, layer: 0 }))!;
        real.replaceAllSlots(real.getSlotsSnapshot().map(() => ({ id: core.ItemId.None, count: 0 })));
      }
      sim.tick(1.1, core.createEmptyInput());
      expect(sim.antenna!.signal).toBeNull();
    }
    expect(sim.antenna!.cleared).toBe(3);
  });
});

describe('signal site placement', () => {
  it('prefers breathable spots in every direction', () => {
    for (const direction of ['east', 'west', 'south', 'north'] as const) {
      const { sim, use } = builtAntenna();
      use(); use(); sim.enemies.length = 0; use();
      expect(sim.chooseSignal(direction)).toBe(true);
      const { x, y } = sim.antenna!.signal!;
      expect(sim.isLowOxygenBiome(sim.world.getTile({ x: x + 8, y, layer: 0 }).biome)).toBe(false);
    }
  });
});
