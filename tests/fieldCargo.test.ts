import { describe, expect, it } from 'vitest';
import { ConcentricWorldGenerator, getFieldCargoCrates, getFieldCargoSite } from '../src/core/world/worldGenerator';
import { TileObjectType } from '../src/core/world/types';

describe('fallen cargo expedition site', () => {
  it('stands far from the landing with walls, an open front and three crates', () => {
    for (const seed of [1, 2, 777, 9999]) {
      const site = getFieldCargoSite(seed, 'crash_site')!;
      expect(Math.hypot(site.x, site.y)).toBeGreaterThan(100);
      const world = new ConcentricWorldGenerator(seed, 256, 'crash_site');
      const at = (dx: number, dy: number) => world.generateTile(site.x + dx, site.y + dy, 0).object;
      expect(at(0, -2)).toBe(TileObjectType.CargoBulkhead);
      expect(at(3, 0)).toBe(TileObjectType.CargoBulkhead);
      expect(at(0, 0)).toBe(TileObjectType.None);
      expect(at(0, 1)).toBe(TileObjectType.None);
      for (const c of getFieldCargoCrates(seed, 'crash_site')) expect(world.generateTile(c.x, c.y, 0).object).toBe(TileObjectType.CargoCrate);
    }
  });
  it('is not added to older layouts', () => {
    expect(getFieldCargoSite(1, 'seeded_scout')).toBeNull();
    expect(getFieldCargoCrates(1, 'legacy')).toEqual([]);
  });
});
