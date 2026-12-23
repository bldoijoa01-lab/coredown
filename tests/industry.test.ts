import { describe, expect, it } from 'vitest';
import * as core from '../src/core';

describe('resource tech tier 2', () => {
  it('generates coal, tin and quartz veins in the rock belt', () => {
    const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
    const found = new Set<core.TileObjectType>();
    for (let x = -95; x <= 95; x++) for (let y = -95; y <= 95; y++) found.add(sim.world.getTile({ x, y, layer: 0 }).object);
    for (const vein of [core.TileObjectType.CoalWall, core.TileObjectType.TinWall, core.TileObjectType.QuartzWall]) expect(found.has(vein)).toBe(true);
  });
});
