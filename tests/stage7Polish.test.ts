import './classicRules';
import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  BiomeType,
  GameSimulation,
  GroundType,
  ItemId,
  TileObjectType,
  createEmptyInput,
  createTileWithObject,
  tileKey,
  type Inventory,
  type ShotEvent,
} from '../src/core';
import {
  PowerGrid,
  wireCapacityWatts,
  wireMaxHp,
} from '../src/core/simulation/powerSystem';

function slotOf(inv: Inventory, id: ItemId): number {
  for (let i = 0; i < inv.slotCount; i++) {
    if (inv.getSlot(i).id === id) return i;
  }
  throw new Error(`Item not found in inventory: ${id}`);
}

function clearTile(sim: GameSimulation, x: number, y: number): void {
  sim.world.setTile(
    { x, y, layer: 0 },
    createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.None),
  );
}

function placeItem(sim: GameSimulation, id: ItemId, x: number, y: number): void {
  sim.tick(0.02, {
    ...createEmptyInput(slotOf(sim.player.inventory, id)),
    aimWorldX: x + 0.5,
    aimWorldY: y + 0.5,
    primaryPressed: true,
  });
}

describe('v0.7 polish — advanced 800W wire & weapon ShotEvent metadata', () => {
  it('supports advanced 800W wire capacity, 250 HP, overload limit, rocket upgrade, and held RareIngot node upgrade', () => {
    expect(wireCapacityWatts('advanced')).toBe(BALANCE.POWER_ADVANCED_WIRE_WATTS);
    expect(wireCapacityWatts('advanced')).toBe(800);
    expect(wireMaxHp('advanced')).toBe(BALANCE.POWER_ADVANCED_WIRE_HP);
    expect(wireMaxHp('advanced')).toBe(250);

    // Carries 600W for 5s without breaking
    const okGrid = new PowerGrid();
    okGrid.addNode({ id: 'gen', kind: 'generator', x: 0, y: 0, supplyWatts: 900 });
    okGrid.addNode({ id: 'load', kind: 'consumer', x: 4, y: 0, demandWatts: 600 });
    okGrid.addLink('gen', 'load', 'advanced');
    for (let i = 0; i < 5; i++) {
      expect(okGrid.tick(1)).toHaveLength(0);
    }
    expect(okGrid.links.size).toBe(1);

    // Overloads and breaks on 900W (> 800W) after 3.1s
    const overGrid = new PowerGrid();
    overGrid.addNode({ id: 'gen', kind: 'generator', x: 0, y: 0, supplyWatts: 1000 });
    overGrid.addNode({ id: 'load', kind: 'consumer', x: 4, y: 0, demandWatts: 900 });
    overGrid.addLink('gen', 'load', 'advanced');
    expect(overGrid.tick(1)).toHaveLength(0);
    expect(overGrid.tick(1)).toHaveLength(0);
    const ev = overGrid.tick(1.1);
    expect(ev).toHaveLength(1);
    expect(ev[0].reason).toBe('overload');
    expect(overGrid.links.size).toBe(0);

    // In-world RocketPad upgrade path: copper -> iron (2 IronIngot) -> advanced (2 RareIngot)
    const sim = new GameSimulation(750);
    clearTile(sim, 2, 0);
    clearTile(sim, 2, 2);
    clearTile(sim, 0, 2);
    placeItem(sim, ItemId.CoreKit, 2, 0);
    sim.tick(0.05, createEmptyInput());

    // Upgrade Core Lv.1 -> Lv.2 -> Lv.3 (RocketPad requires Core Lv.3)
    sim.player.inventory.addItem(ItemId.CopperIngot, 20);
    sim.player.inventory.addItem(ItemId.IronIngot, 55);
    sim.player.inventory.addItem(ItemId.RareIngot, 20);
    sim.player.inventory.addItem(ItemId.NestCrystal, 11);
    expect(sim.tryUpgradeCore()).toEqual({ ok: true });
    expect(sim.tryUpgradeCore()).toEqual({ ok: true });
    expect(sim.coreState?.level).toBe(3);

    sim.player.inventory.addItem(ItemId.RocketPadItem, 1);
    placeItem(sim, ItemId.RocketPadItem, 2, 2);
    sim.tick(0.05, createEmptyInput());
    expect(sim.getRocketWireStatus()).toBe('copper');

    // Copper -> Iron
    const ironBefore = sim.player.inventory.countOf(ItemId.IronIngot);
    sim.player.inventory.addItem(ItemId.IronIngot, 2);
    expect(sim.tryUpgradeRocketWire()).toBe(true);
    expect(sim.getRocketWireStatus()).toBe('iron');
    expect(sim.player.inventory.countOf(ItemId.IronIngot)).toBe(ironBefore);

    // Iron without RareIngot fails gracefully
    const rareLeft = sim.player.inventory.countOf(ItemId.RareIngot);
    if (rareLeft > 0) {
      sim.player.inventory.removeItem(ItemId.RareIngot, rareLeft);
    }
    expect(sim.tryUpgradeRocketWire()).toBe(false);
    expect(sim.getRocketWireStatus()).toBe('iron');

    // Iron -> Advanced
    sim.player.inventory.addItem(ItemId.RareIngot, 2);
    expect(sim.tryUpgradeRocketWire()).toBe(true);
    expect(sim.getRocketWireStatus()).toBe('advanced');
    expect(sim.player.inventory.countOf(ItemId.RareIngot)).toBe(0);

    // Power node direct interaction: copper -> iron (holding IronIngot) -> advanced (holding RareIngot)
    sim.player.inventory.addItem(ItemId.RelayItem, 1);
    placeItem(sim, ItemId.RelayItem, 0, 2);
    sim.tick(0.05, createEmptyInput());
    const relayId = tileKey({ x: 0, y: 2, layer: 0 });
    const getRelayLink = () =>
      Array.from(sim.power.links.values()).find((l) => l.a === relayId || l.b === relayId)!;
    expect(getRelayLink().tier).toBe('copper');

    sim.player.inventory.addItem(ItemId.IronIngot, 2);
    sim.tick(0.02, {
      ...createEmptyInput(slotOf(sim.player.inventory, ItemId.IronIngot)),
      aimWorldX: 0.5,
      aimWorldY: 2.5,
      interactPressed: true,
    });
    expect(getRelayLink().tier).toBe('iron');

    sim.player.inventory.addItem(ItemId.RareIngot, 2);
    sim.tick(0.02, {
      ...createEmptyInput(slotOf(sim.player.inventory, ItemId.RareIngot)),
      aimWorldX: 0.5,
      aimWorldY: 2.5,
      interactPressed: true,
    });
    expect(getRelayLink().tier).toBe('advanced');
  });

  it('emits weaponId on ShotEvent for Shotgun and BoltRifle player shots', () => {
    const sim = new GameSimulation(751);
    const shots: ShotEvent[] = [];
    sim.onShot((ev) => shots.push(ev));

    sim.player.inventory.addItem(ItemId.Shotgun, 1);
    sim.player.inventory.addItem(ItemId.ShotgunAmmo, 4);
    sim.player.inventory.addItem(ItemId.BoltRifle, 1);
    sim.player.inventory.addItem(ItemId.BasicAmmo, 4);

    // Fire Shotgun (only 1 ShotEvent emitted across pellets)
    const shotgunSlot = slotOf(sim.player.inventory, ItemId.Shotgun);
    sim.tick(0.02, {
      ...createEmptyInput(shotgunSlot),
      aimWorldX: sim.player.x + 5,
      aimWorldY: sim.player.y,
      primaryPressed: true,
    });
    expect(shots.length).toBe(1);
    expect(shots[0].source).toBe('player');
    expect(shots[0].weaponId).toBe('shotgun');

    // Wait out cooldown and fire BoltRifle
    sim.tick(1.5, createEmptyInput());
    const rifleSlot = slotOf(sim.player.inventory, ItemId.BoltRifle);
    sim.tick(0.02, {
      ...createEmptyInput(rifleSlot),
      aimWorldX: sim.player.x + 5,
      aimWorldY: sim.player.y,
      primaryPressed: true,
    });
    expect(shots.length).toBe(2);
    expect(shots[1].source).toBe('player');
    expect(shots[1].weaponId).toBe('bolt_rifle');
  });
});
