import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  BiomeType,
  GameSimulation,
  GroundType,
  ItemId,
  TileObjectType,
  applyStatePacket,
  buildStatePacket,
  createEmptyInput,
  createTileWithObject,
  deserializeSimulation,
  getSolarEfficiency,
  serializeSimulation,
  tileKey,
  type Inventory,
} from '../src/core';

function slotOf(inv: Inventory, id: ItemId): number {
  for (let i = 0; i < inv.slotCount; i++) {
    if (inv.getSlot(i).id === id) return i;
  }
  throw new Error(`item not in inventory: ${id}`);
}

function place(sim: GameSimulation, id: ItemId, x: number, y: number): void {
  sim.tick(0.02, {
    ...createEmptyInput(slotOf(sim.player.inventory, id)),
    aimWorldX: x + 0.5,
    aimWorldY: y + 0.5,
    primaryPressed: true,
  });
}

describe('Stage 4c: Solar Panel & Fuse', () => {
  it('follows the day/dawn/dusk/night solar efficiency curve', () => {
    expect(getSolarEfficiency(0.0)).toBe(0);
    expect(getSolarEfficiency(0.21)).toBe(0);
    expect(getSolarEfficiency(0.245)).toBeCloseTo(0.5, 2);
    expect(getSolarEfficiency(0.35)).toBe(1);
    expect(getSolarEfficiency(0.75)).toBe(1);
    expect(getSolarEfficiency(0.775)).toBeCloseTo(0.5, 2);
    expect(getSolarEfficiency(0.80)).toBe(0);
    expect(getSolarEfficiency(0.95)).toBe(0);
  });
});

describe('Stage 4c: Zone-based Oxygen', () => {
  function setZoneTile(sim: GameSimulation, x: number, y: number, biome: BiomeType): void {
    sim.world.setTile(
      { x, y, layer: 0 },
      createTileWithObject(
        biome === BiomeType.VolcanicZone ? GroundType.VolcanicFloor : GroundType.Grass,
        biome,
        TileObjectType.None,
      ),
    );
  }

  it('applies movement penalty at O2=0 and restores O2 on respawn', () => {
    const sim = new GameSimulation(203);
    setZoneTile(sim, 0, 0, BiomeType.VolcanicZone);
    setZoneTile(sim, 1, 0, BiomeType.VolcanicZone);
    sim.player.oxygen = 0;
    const x0 = sim.player.x;
    sim.tick(0.2, { ...createEmptyInput(), moveX: 1 });
    const distZero = sim.player.x - x0;

    const simHealthy = new GameSimulation(203);
    setZoneTile(simHealthy, 0, 0, BiomeType.VolcanicZone);
    setZoneTile(simHealthy, 1, 0, BiomeType.VolcanicZone);
    simHealthy.player.oxygen = 100;
    const x1 = simHealthy.player.x;
    simHealthy.tick(0.2, { ...createEmptyInput(), moveX: 1 });
    const distHealthy = simHealthy.player.x - x1;

    expect(distZero / distHealthy).toBeCloseTo(BALANCE.OXYGEN_ZERO_SPEED_MULT, 1);

    sim.damagePlayer(200, sim.localPlayerId, true);
    sim.skipBleedout();
    sim.skipBleedout();
    expect(sim.player.isAlive).toBe(true);
    expect(sim.player.oxygen).toBe(sim.player.maxOxygen);
  });
});

describe('Stage 4c: Burrower & Attracted Enemies', () => {
  it('burrower bypasses outer stone wall underground and emerges near inner infra', () => {
    const sim = new GameSimulation(301);
    sim.power.addNode({ id: 'src', kind: 'core', x: 0.5, y: 0.5, supplyWatts: 40 });
    sim.player.inventory.addItem(ItemId.GeneratorItem, 1);
    place(sim, ItemId.GeneratorItem, 2, 0);

    // Build a solid stone wall between burrower (x=6.5) and generator (x=2.5)
    for (let y = -2; y <= 2; y++) {
      sim.world.setTile(
        { x: 4, y, layer: 0 },
        createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.StoneWallBuilt),
      );
    }

    const b = sim.spawnEnemy('burrower', 6.5, 0.5, 0);
    expect(b.burrowed).toBe(true);

    // Direct turret fire ignores burrowed enemy
    sim.player.inventory.addItem(ItemId.TurretItem, 1);
    place(sim, ItemId.TurretItem, 1, 1);
    const turret = sim.turrets.get(tileKey({ x: 1, y: 1, layer: 0 }))!;
    turret.ammo = 5;
    sim.tick(0.1, createEmptyInput());
    expect(turret.ammo).toBe(5);

    for (let i = 0; i < 40; i++) {
      sim.tick(0.05, createEmptyInput());
    }
    expect(b.x).toBeLessThan(4.5);
    expect(b.burrowed).toBe(false);
  });

  it('attracted enemy drains +25W from attached power node and releases drain on death', () => {
    const sim = new GameSimulation(302);
    sim.power.addNode({ id: 'src', kind: 'core', x: 0.5, y: 0.5, supplyWatts: 100 });
    sim.player.inventory.addItem(ItemId.RelayItem, 1);
    place(sim, ItemId.RelayItem, 2, 0);
    const relayId = tileKey({ x: 2, y: 0, layer: 0 });
    const baseDemand = sim.power.nodes.get(relayId)!.demandWatts;

    const a = sim.spawnEnemy('attracted', 2.8, 0.5, 0);
    sim.tick(0.05, createEmptyInput());
    expect(a.drainingNodeId).toBe(relayId);
    expect(sim.power.nodes.get(relayId)!.demandWatts).toBe(baseDemand + BALANCE.ATTRACTED_DRAIN_WATTS);

    // Removing/killing the attracted enemy restores base demand cleanly
    sim.enemies.splice(sim.enemies.indexOf(a), 1);
    sim.tick(0.05, createEmptyInput());
    expect(sim.power.nodes.get(relayId)!.demandWatts).toBe(baseDemand);
  });
});

describe('Stage 4c: Save & Multiplayer Mirror Roundtrip', () => {
  it('preserves oxygen, solar panels, and oxygen generators across save/load and state packets', () => {
    const sim = new GameSimulation(401);
    sim.power.addNode({ id: 'src', kind: 'core', x: 0.5, y: 0.5, supplyWatts: 40 });
    sim.player.inventory.addItem(ItemId.SolarPanelItem, 1);
    sim.player.inventory.addItem(ItemId.OxygenGeneratorItem, 1);
    place(sim, ItemId.SolarPanelItem, 2, 0);
    place(sim, ItemId.OxygenGeneratorItem, 3, 0);
    sim.player.oxygen = 42;
    sim.player.inLowOxygenZone = true;

    const snap = JSON.parse(
      JSON.stringify(serializeSimulation(sim, { worldId: 'S4C', worldName: 'S4C', reason: 'manual' })),
    );
    const loaded = deserializeSimulation(snap);
    expect(loaded.solarPanels.size).toBe(1);
    expect(loaded.oxygenGenerators.size).toBe(1);
    expect(loaded.player.oxygen).toBe(42);
    expect(loaded.player.inLowOxygenZone).toBe(true);

    const mirror = new GameSimulation(401);
    const pkt = buildStatePacket(sim, 10, sim.localPlayerId);
    applyStatePacket(mirror, pkt);
    expect(mirror.solarPanels.size).toBe(1);
    expect(mirror.oxygenGenerators.size).toBe(1);
    expect(mirror.player.oxygen).toBe(42);
    expect(mirror.player.inLowOxygenZone).toBe(true);
  });
});
