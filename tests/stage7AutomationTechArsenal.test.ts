import { describe, expect, it } from 'vitest';
import {
  BiomeType,
  GameSimulation,
  GroundType,
  ItemId,
  TileObjectType,
  createEmptyInput,
  createTileWithObject,
  tileKey,
} from '../src/core';

function setupBase(seed = 777): GameSimulation {
  const sim = new GameSimulation(seed, 64);
  // Clear area around origin for clean deterministic placement
  for (let y = -18; y <= 18; y++) {
    for (let x = -18; x <= 18; x++) {
      sim.world.setTile({ x, y, layer: 0 }, createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.None));
    }
  }
  sim.player.x = 0.5;
  sim.player.y = 0.5;
  // Place Core at (0, 0)
  sim.player.inventory.replaceAllSlots([]);
  sim.player.inventory.addItem(ItemId.CoreKit, 1);
  sim.player.selectedHotbarIndex = 0;
  sim.tick(0.05, {
    ...createEmptyInput(0),
    aimWorldX: 0.5,
    aimWorldY: -0.5,
    primaryPressed: true,
    selectedHotbarSlot: 0,
  });
  return sim;
}

function placeItem(sim: GameSimulation, itemId: ItemId, tx: number, ty: number): void {
  const slot = 0;
  sim.player.inventory.setSlot(slot, { id: itemId, count: 1 });
  sim.player.selectedHotbarIndex = slot;
  sim.player.x = tx + 0.5;
  sim.player.y = ty + 1.5;
  sim.tick(0.05, {
    ...createEmptyInput(slot),
    aimWorldX: tx + 0.5,
    aimWorldY: ty + 0.5,
    primaryPressed: true,
    selectedHotbarSlot: slot,
  });
}

describe('Stage 7: Automation, Research Tech Tree, Arsenal & Defense Facilities', () => {


  it('detects/slows/surfaces burrowed enemies with Vibration Sensor and lures attracted enemies with Decoy Beacon', () => {
    const sim = setupBase();
    // Place Generator so grid has plenty of watts (Core 40 + Gen 60 = 100W)
    placeItem(sim, ItemId.GeneratorItem, -1, 0);
    sim.generators.get(tileKey({ x: -1, y: 0, layer: 0 }))!.fuelSeconds = 120;

    // Place Vibration Sensor at (5, 0) (10W) and Decoy Beacon at (-6, 0) (15W)
    placeItem(sim, ItemId.VibrationSensorItem, 5, 0);
    placeItem(sim, ItemId.DecoyBeaconItem, -6, 0);
    sim.tick(0.1, createEmptyInput(0));

    // Spawn burrowed enemy at distance 9 from sensor (inside 12, outside 6 force-surface)
    const farBurrower = sim.spawnEnemy('burrower', 14.5, 0.5, 0);
    farBurrower.burrowed = true;
    sim.tick(0.05, createEmptyInput(0));
    expect(farBurrower.detectedBySensor).toBe(true);
    expect(farBurrower.burrowed).toBe(true);

    // Spawn burrowed enemy at distance 4 from sensor (inside 6 force-surface)
    const nearBurrower = sim.spawnEnemy('burrower', 9.0, 0.5, 0);
    nearBurrower.burrowed = true;
    sim.tick(0.05, createEmptyInput(0));
    expect(nearBurrower.burrowed).toBe(false);

    // Spawn attracted enemy much closer to Generator (-1, 0) than Decoy (-6, 0),
    // still within 16 tiles of Decoy -> must steer left toward Decoy (-6, 0)!
    const attracted = sim.spawnEnemy('attracted', -2.5, 4.0, 0);
    const startX = attracted.x;
    for (let i = 0; i < 6; i++) sim.tick(0.05, createEmptyInput(0));
    expect(attracted.x).toBeLessThan(startX - 0.1);
  });
});
