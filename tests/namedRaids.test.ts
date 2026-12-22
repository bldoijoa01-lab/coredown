import { describe, expect, it } from 'vitest';
import { raidSize, raidTypeFor } from '../src/core';

const nest = (archetypeId: 'plains_nest' | 'burrow_nest' | 'thermal_nest', sizeTier: 'small' | 'large' = 'small') => ({ archetypeId, sizeTier });

describe('named raids', () => {
  it('keeps the first raid unnamed and unlocks types by core level', () => {
    expect(raidTypeFor(nest('plains_nest'), 1, 1)).toBeNull();
    expect(raidTypeFor(nest('plains_nest'), 1, 2)).toBe('rush');
    expect(raidTypeFor(nest('burrow_nest'), 1, 3)).toBeNull();
    expect(raidTypeFor(nest('burrow_nest'), 2, 3)).toBe('tunnel');
    expect(raidTypeFor(nest('thermal_nest'), 2, 3)).toBe('blackout');
    expect(raidTypeFor(nest('plains_nest', 'large'), 3, 4)).toBe('siege');
  });
  it('shrinks a first encounter', () => {
    expect(raidSize('rush', 10, false)).toBe(16);
    expect(raidSize('rush', 10, true)).toBeLessThan(16);
    expect(raidSize('siege', 2, true)).toBe(3);
  });
});

describe('named raid waves', () => {
  it('sends a siege with one tough leader and spills a smashed chest', async () => {
    const core = await import('../src/core');
    const sim = new core.GameSimulation(42, 64);
    sim.coreCoord = { x: 0, y: 0, layer: 0 };
    const hidden = sim as unknown as {
      spawnWave(c: number, d: number, w: number, n: null, t: { x: number; y: number; layer: number }, r: string): void;
      destroyTileObject(t: { x: number; y: number; layer: number }, by: null): void;
    };
    hidden.spawnWave(5, 0, 3, null, sim.coreCoord, 'siege');
    const leaders = sim.enemies.filter((e) => e.leader);
    expect(leaders).toHaveLength(1);
    expect(leaders[0]!.maxHp).toBeGreaterThan(sim.enemies.find((e) => !e.leader)!.maxHp * 6);

    const at = { x: 3, y: 3, layer: 0 };
    sim.world.setTile(at, core.createTileWithObject(core.GroundType.Grass, core.BiomeType.LandingPlains, core.TileObjectType.Chest));
    const chest = new core.Inventory(27);
    chest.addItem(core.ItemId.Wood, 5);
    sim.chests.set('3,3,0', chest);
    hidden.destroyTileObject(at, null);
    expect(sim.dropBags.at(-1)?.items[0]).toEqual({ id: core.ItemId.Wood, count: 5 });
  });
});
