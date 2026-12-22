import './classicRules';
import { describe, expect, it } from 'vitest';
import { GameSimulation, createEmptyInput, ItemId, TileObjectType, WorldMap, SATIETY, serializeSimulation, deserializeSimulation, buildStatePacket, applyStatePacket, createTileWithObject, GroundType, BiomeType } from '../src/core';

describe('farming stage 1', () => {
  it('has wild crops near the landing for any seed', () => {
    for (const seed of [1, 42, 777, 9999]) {
      const world = new WorldMap(seed);
      expect(world.getTile({ x: 6, y: -5, layer: 0 }).object).toBe(TileObjectType.WildGrain);
      expect(world.getTile({ x: -8, y: 0, layer: 0 }).object).toBe(TileObjectType.WildMushroom);
      expect(world.getTile({ x: 6, y: 4, layer: 0 }).object).toBe(TileObjectType.WildBerry);
      expect(world.isSolid({ x: 6, y: -5, layer: 0 })).toBe(false);
    }
  });

  const at = { x: 1, y: 0, layer: 0 };
  function withPlanter() {
    const sim = new GameSimulation(42, 64);
    sim.world.setTile(at, createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.Planter));
    sim.player.inventory.replaceAllSlots(sim.player.inventory.getSlotsSnapshot().map(() => ({ id: ItemId.None, count: 0 })));
    return sim;
  }
  const idle = () => ({ ...createEmptyInput(), aimWorldX: 1.5, aimWorldY: 0.5 });
  const run = (sim: GameSimulation, seconds: number) => { for (let i = 0; i < seconds * 10; i++) sim.tick(0.1, idle()); };

  it('plants a held seed, grows it and harvests once', () => {
    const sim = withPlanter();
    sim.player.inventory.addItem(ItemId.GrainSeed, 1);
    sim.tick(0.05, { ...idle(), interactPressed: true });
    expect(sim.planters.get('1,0,0')?.crop).toBe(ItemId.GrainSeed);
    expect(sim.player.inventory.countOf(ItemId.GrainSeed)).toBe(0);
    sim.planters.get('1,0,0')!.progress = 1;
    sim.tick(0.05, { ...idle(), interactPressed: true });
    sim.tick(0.05, { ...idle(), interactPressed: true });
    expect(sim.player.inventory.countOf(ItemId.Grain)).toBe(2);
    expect(sim.player.inventory.countOf(ItemId.GrainSeed)).toBe(1);
  });

  it('eats after 1.5 seconds, is cancelled by damage and grants night vision', () => {
    const sim = withPlanter();
    sim.player.inventory.addItem(ItemId.Stew, 2);
    sim.tick(0.05, { ...idle(), primaryPressed: true, primaryHeld: true });
    run(sim, 0.5);
    sim.damagePlayer(1);
    run(sim, 2);
    expect(sim.player.inventory.countOf(ItemId.Stew)).toBe(2);
    sim.tick(0.05, { ...idle(), primaryPressed: true, primaryHeld: true });
    run(sim, 1.6);
    expect(sim.player.inventory.countOf(ItemId.Stew)).toBe(1);
    expect(sim.player.satiety).toBeGreaterThan(95);
    expect(sim.player.foodBuff).toBe('stew');
  });

  it('keeps planters and hunger through save and co-op sync', () => {
    const sim = withPlanter();
    sim.planters.set('1,0,0', { coord: at, crop: ItemId.Spore, progress: 0.5 });
    sim.player.satiety = 33;
    const loaded = deserializeSimulation(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(loaded.planters.get('1,0,0')?.progress).toBe(0.5);
    expect(loaded.player.satiety).toBe(33);
    const mirror = new GameSimulation(42, 64);
    applyStatePacket(mirror, buildStatePacket(sim, 1, sim.localPlayerId));
    expect(mirror.planters.get('1,0,0')?.crop).toBe(ItemId.Spore);
    expect(mirror.player.satiety).toBe(33);
    expect(SATIETY.START).toBe(60);
  });
});
