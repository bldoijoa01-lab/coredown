import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  BiomeType,
  CraftResult,
  GamePhase,
  GameSimulation,
  GroundType,
  ItemId,
  ROCKET_STAGE_SPECS,
  TileObjectType,
  applyClientAction,
  applyStatePacket,
  buildStatePacket,
  createEmptyInput,
  createTileWithObject,
  deserializeSimulation,
  serializeSimulation,
  tileKey,
  type Inventory,
  type PowerAlertEvent,
  type RocketEvent,
} from '../src/core';

function slotOf(inv: Inventory, id: ItemId): number {
  for (let i = 0; i < inv.slotCount; i++) {
    if (inv.getSlot(i).id === id) return i;
  }
  throw new Error(`Item not found in inventory: ${id}`);
}

function placeItem(sim: GameSimulation, id: ItemId, x: number, y: number): void {
  sim.tick(0.02, {
    ...createEmptyInput(slotOf(sim.player.inventory, id)),
    aimWorldX: x + 0.5,
    aimWorldY: y + 0.5,
    primaryPressed: true,
  });
}

function clearTile(sim: GameSimulation, x: number, y: number, ground: GroundType = GroundType.Grass): void {
  sim.world.setTile(
    { x, y, layer: 0 },
    createTileWithObject(ground, BiomeType.LandingPlains, TileObjectType.None),
  );
}

function setupCoreLv3(seed = 606): GameSimulation {
  const sim = new GameSimulation(seed);
  clearTile(sim, 2, 0);
  placeItem(sim, ItemId.CoreKit, 2, 0);
  sim.tick(0.05, createEmptyInput());

  // Upgrade Core Lv.1 -> Lv.2 -> Lv.3
  sim.player.inventory.addItem(ItemId.CopperIngot, 20);
  sim.player.inventory.addItem(ItemId.IronIngot, 55);
  sim.player.inventory.addItem(ItemId.RareIngot, 20);
  sim.player.inventory.addItem(ItemId.NestCrystal, 11);
  expect(sim.tryUpgradeCore()).toEqual({ ok: true });
  expect(sim.tryUpgradeCore()).toEqual({ ok: true });
  expect(sim.coreState?.level).toBe(3);
  return sim;
}

function placeRocketNextToCore(sim: GameSimulation, x = 2, y = 2): void {
  clearTile(sim, x, y);
  sim.player.inventory.addItem(ItemId.RocketPadItem, 1);
  placeItem(sim, ItemId.RocketPadItem, x, y);
  expect(sim.rocketState).not.toBeNull();
  expect(sim.rocketState?.coord).toEqual({ x, y, layer: 0 });
}

function grantStageMaterials(sim: GameSimulation, stageIndex: number): void {
  const spec = ROCKET_STAGE_SPECS[stageIndex];
  for (const ing of spec.ingredients) {
    sim.player.inventory.addItem(ing.id, ing.count);
  }
}

describe('Stage 6: Escape Rocket Ending & Power/Audio Events', () => {
  it('crafts MechanicalPart & RocketPadItem at Workbench and gates RocketPad to Core Lv.3 + max 1 per world', () => {
    const sim = new GameSimulation(601);
    clearTile(sim, 2, 0);
    clearTile(sim, 1, 1);
    clearTile(sim, 2, 2);
    placeItem(sim, ItemId.CoreKit, 2, 0);
    sim.tick(0.05, createEmptyInput());

    // Place Workbench next to player
    sim.player.inventory.addItem(ItemId.WorkbenchItem, 1);
    placeItem(sim, ItemId.WorkbenchItem, 1, 1);

    // Craft MechanicalPart (CopperIngot x1 + IronIngot x1 -> x2)
    sim.player.inventory.addItem(ItemId.CopperIngot, 5);
    sim.player.inventory.addItem(ItemId.IronIngot, 35);
    sim.player.inventory.addItem(ItemId.Stone, 40);
    expect(sim.tryCraft('mechanical_part')).toBe(CraftResult.Success);
    expect(sim.player.inventory.countOf(ItemId.MechanicalPart)).toBe(2);
    for (let i = 0; i < 4; i++) {
      expect(sim.tryCraft('mechanical_part')).toBe(CraftResult.Success);
    }
    expect(sim.player.inventory.countOf(ItemId.MechanicalPart)).toBe(10);

    // Craft RocketPadItem
    expect(sim.tryCraft('rocket_pad')).toBe(CraftResult.Success);
    expect(sim.player.inventory.countOf(ItemId.RocketPadItem)).toBe(1);

    // Core Lv.1 -> rejected
    placeItem(sim, ItemId.RocketPadItem, 2, 2);
    expect(sim.rocketState).toBeNull();
    expect(sim.world.getTile({ x: 2, y: 2, layer: 0 }).object).toBe(TileObjectType.None);

    // Core Lv.2 -> rejected
    sim.player.inventory.addItem(ItemId.CopperIngot, 20);
    sim.player.inventory.addItem(ItemId.IronIngot, 15);
    sim.player.inventory.addItem(ItemId.NestCrystal, 3);
    expect(sim.tryUpgradeCore()).toEqual({ ok: true });
    placeItem(sim, ItemId.RocketPadItem, 2, 2);
    expect(sim.rocketState).toBeNull();

    // Core Lv.3 -> succeeds
    sim.player.inventory.addItem(ItemId.IronIngot, 40);
    sim.player.inventory.addItem(ItemId.RareIngot, 20);
    sim.player.inventory.addItem(ItemId.NestCrystal, 8);
    expect(sim.tryUpgradeCore()).toEqual({ ok: true });
    placeItem(sim, ItemId.RocketPadItem, 2, 2);
    expect(sim.rocketState).not.toBeNull();
    expect(sim.world.getTile({ x: 2, y: 2, layer: 0 }).object).toBe(TileObjectType.RocketPad);

    // Max 1 rocket per world
    clearTile(sim, 3, 2);
    sim.player.inventory.addItem(ItemId.RocketPadItem, 1);
    placeItem(sim, ItemId.RocketPadItem, 3, 2);
    expect(sim.world.getTile({ x: 3, y: 2, layer: 0 }).object).toBe(TileObjectType.None);
    expect(sim.player.inventory.countOf(ItemId.RocketPadItem)).toBe(1);
  });

  it('assembles Stages 1-5 deducting exact materials and triggering Stage 1-4 raids', () => {
    const sim = setupCoreLv3(602);
    placeRocketNextToCore(sim, 2, 2);

    const rocketEvents: RocketEvent[] = [];
    sim.onRocketEvent((ev) => rocketEvents.push(ev));

    // Stage 1: mini_charger (4 chargers)
    grantStageMaterials(sim, 0);
    sim.enemies.length = 0;
    expect(sim.tryAdvanceRocketStage()).toBe(true);
    expect(sim.rocketState?.stage).toBe(1);
    expect(sim.enemies.length).toBe(4);
    expect(sim.enemies.every((e) => e.kind === 'charger')).toBe(true);

    // Stage 2: mini_attracted (3 chargers + 2 attracted)
    grantStageMaterials(sim, 1);
    sim.enemies.length = 0;
    expect(sim.tryAdvanceRocketStage()).toBe(true);
    expect(sim.rocketState?.stage).toBe(2);
    expect(sim.enemies.filter((e) => e.kind === 'attracted').length).toBe(2);
    expect(sim.enemies.filter((e) => e.kind === 'charger').length).toBe(3);

    // Stage 3: medium_burrower (5 chargers + 2 burrowers)
    grantStageMaterials(sim, 2);
    sim.enemies.length = 0;
    expect(sim.tryAdvanceRocketStage()).toBe(true);
    expect(sim.rocketState?.stage).toBe(3);
    expect(sim.enemies.filter((e) => e.kind === 'burrower').length).toBe(2);

    // Stage 4: medium_mixed (5 chargers + 2 burrowers + 2 attracted)
    grantStageMaterials(sim, 3);
    sim.enemies.length = 0;
    expect(sim.tryAdvanceRocketStage()).toBe(true);
    expect(sim.rocketState?.stage).toBe(4);
    expect(sim.enemies.length).toBe(9);

    // Stage 5: unlocks charging (no raid)
    grantStageMaterials(sim, 4);
    sim.enemies.length = 0;
    expect(sim.tryAdvanceRocketStage()).toBe(true);
    expect(sim.rocketState?.stage).toBe(5);
    expect(sim.enemies.length).toBe(0);
    expect(rocketEvents.filter((e) => e.kind === 'stage_complete').length).toBe(5);
    expect(sim.player.inventory.countOf(ItemId.RareIngot)).toBe(0);
    expect(sim.player.inventory.countOf(ItemId.NestCrystal)).toBe(0);
  });

  it('overloads Copper wire during 300W charging without resetting progress, then completes on Iron wire with 45s nest waves', () => {
    const sim = setupCoreLv3(603);
    // Add Geothermal Vent next to Core and place Geothermal Generator (250W) -> total 120 + 250 = 370W
    clearTile(sim, 1, 0, GroundType.GeothermalVent);
    sim.player.inventory.addItem(ItemId.GeothermalGeneratorItem, 1);
    placeItem(sim, ItemId.GeothermalGeneratorItem, 1, 0);
    // Upgrade generator -> core link to iron so full 250W can flow into Core
    for (const l of sim.power.links.values()) {
      if (l.a === tileKey({ x: 1, y: 0, layer: 0 }) || l.b === tileKey({ x: 1, y: 0, layer: 0 })) {
        sim.power.upgradeLink(l.id, 'iron');
      }
    }

    placeRocketNextToCore(sim, 2, 2);
    expect(sim.getRocketWireStatus()).toBe('copper');
    for (let i = 0; i < 5; i++) {
      grantStageMaterials(sim, i);
      expect(sim.tryAdvanceRocketStage()).toBe(true);
    }
    sim.enemies.length = 0;

    const powerEvents: PowerAlertEvent[] = [];
    sim.onPowerEvent((ev) => powerEvents.push(ev));

    expect(sim.tryStartRocketCharging()).toBe(true);
    expect(sim.rocketState?.status).toBe('charging');

    // Run 1s with 370W supply & Copper link (100W cap): charges briefly before overload trips wire
    for (let i = 0; i < 6; i++) {
      sim.tick(0.5, createEmptyInput());
      if (powerEvents.length > 0) break;
    }
    expect(powerEvents.some((e) => e.kind === 'overload')).toBe(true);
    expect(sim.getRocketWireStatus()).toBe('unlinked');

    // One more tick detects power outage -> pauses WITHOUT resetting accumulated chargeSeconds
    sim.tick(0.5, createEmptyInput());
    expect(sim.rocketState?.powerPaused).toBe(true);
    const pausedProgress = sim.rocketState!.chargeSeconds;
    expect(pausedProgress).toBeGreaterThan(0);

    sim.tick(5, createEmptyInput());
    expect(sim.rocketState?.chargeSeconds).toBe(pausedProgress);

    // Re-link and upgrade RocketPad wire to Iron (300W)
    sim.player.inventory.addItem(ItemId.IronIngot, 2);
    expect(sim.tryUpgradeRocketWire()).toBe(true);
    expect(sim.getRocketWireStatus()).toBe('iron');

    // Keep player/core healthy while simulating charging wave & full 300s completion
    sim.player.hp = 9999;
    sim.coreState!.hp = 9999;
    sim.coreState!.maxHp = 9999;
    sim.enemies.length = 0;

    // Advance past 45s wave interval (tick in 0.5s steps so nest waves fire naturally)
    for (let i = 0; i < 100; i++) {
      sim.tick(0.5, createEmptyInput());
      if (sim.enemies.length > 0) break;
    }
    expect(sim.enemies.length).toBeGreaterThan(0);
    expect(sim.rocketState?.powerPaused).toBe(false);

    // Finish remaining charging time directly in small safe ticks while keeping HP up
    sim.enemies.length = 0;
    sim.rocketState!.chargeSeconds = BALANCE.ROCKET_CHARGE_SECONDS - 1.0;
    sim.tick(1.5, createEmptyInput());
    expect(sim.rocketState?.status).toBe('ready_to_launch');
  });

  it('repairs RocketPad via Wrench & Repair Drones and regresses 1-2 stages (NOT GameOver) at HP 0', () => {
    const sim = setupCoreLv3(604);
    placeRocketNextToCore(sim, 2, 2);
    for (let i = 0; i < 4; i++) {
      grantStageMaterials(sim, i);
      expect(sim.tryAdvanceRocketStage()).toBe(true);
    }
    sim.enemies.length = 0;
    expect(sim.rocketState?.stage).toBe(4);

    // Damage rocket to 1000 HP
    const rCoord = sim.rocketState!.coord;
    (sim as unknown as { enemyAttackStructure: (c: typeof rCoord, d: number) => void }).enemyAttackStructure(
      rCoord,
      1000,
    );
    expect(sim.rocketState?.hp).toBe(1000);
    expect(sim.world.getTile(rCoord).objectHp).toBe(1000);

    // Wrench repair syncs both rocketState.hp and tile.objectHp
    sim.player.inventory.addItem(ItemId.CopperWrench, 1);
    sim.tick(0.05, {
      ...createEmptyInput(slotOf(sim.player.inventory, ItemId.CopperWrench)),
      aimWorldX: rCoord.x + 0.5,
      aimWorldY: rCoord.y + 0.5,
      primaryPressed: true,
    });
    expect(sim.rocketState!.hp).toBeGreaterThan(1000);
    expect(sim.world.getTile(rCoord).objectHp).toBe(sim.rocketState!.hp);

    // Repair Drone heals RocketPad too
    sim.player.inventory.addItem(ItemId.RepairDroneModuleItem, 1);
    expect(sim.tryInstallCoreModule('repair_drone')).toEqual({ ok: true });
    const beforeDroneHp = sim.rocketState!.hp;
    sim.tick(0.5, createEmptyInput());
    expect(sim.rocketState!.hp).toBeGreaterThan(beforeDroneHp);
    expect(sim.world.getTile(rCoord).objectHp).toBeCloseTo(sim.rocketState!.hp, 3);

    // Lethal damage to RocketPad regresses stage 4 -> 2, NOT GameOver
    const rocketEvents: RocketEvent[] = [];
    sim.onRocketEvent((ev) => rocketEvents.push(ev));
    (sim as unknown as { enemyAttackStructure: (c: typeof rCoord, d: number) => void }).enemyAttackStructure(
      rCoord,
      5000,
    );
    expect(sim.phase).toBe(GamePhase.ActiveDefense);
    expect(sim.rocketState?.stage).toBe(2);
    expect(sim.rocketState?.status).toBe('assembling');
    expect(sim.rocketState?.chargeSeconds).toBe(0);
    expect(sim.rocketState?.hp).toBe(BALANCE.ROCKET_MAX_HP);
    expect(sim.world.getTile(rCoord).objectHp).toBe(BALANCE.ROCKET_MAX_HP);
    expect(rocketEvents.some((e) => e.kind === 'regressed' && e.stage === 2)).toBe(true);
  });

  it('aborts launch if 0 boarded, and triggers GamePhase.Victory with escaped/left-behind VictorySummary in 2-player co-op', () => {
    const sim = setupCoreLv3(605);
    placeRocketNextToCore(sim, 2, 2);
    sim.rocketState!.stage = 5;
    sim.rocketState!.status = 'ready_to_launch';
    sim.rocketState!.chargeSeconds = BALANCE.ROCKET_CHARGE_SECONDS;

    // Add second player far away (left behind)
    const p2 = sim.addOrReconnectPlayer('p2', '개척자 2')!;
    p2.x = 18;
    p2.y = 18;

    // Initiate launch -> auto-boards initiator (player-1)
    expect(sim.tryStartRocketLaunch(sim.localPlayerId)).toBe(true);
    expect(sim.rocketState?.status).toBe('launching');
    expect(sim.rocketState?.boardedPlayerIds).toContain(sim.localPlayerId);

    // Unboard everyone -> countdown hits 0 -> aborts back to ready_to_launch
    expect(sim.tryToggleBoardRocket(sim.localPlayerId)).toBe(true);
    expect(sim.rocketState?.boardedPlayerIds.length).toBe(0);
    sim.tick(16, createEmptyInput());
    expect(sim.phase).toBe(GamePhase.ActiveDefense);
    expect(sim.rocketState?.status).toBe('ready_to_launch');

    // Re-launch with player-1 boarded and p2 far away -> Victory with accurate crew split
    const events: RocketEvent[] = [];
    sim.onRocketEvent((ev) => events.push(ev));
    expect(sim.tryStartRocketLaunch(sim.localPlayerId)).toBe(true);
    for (let i = 0; i < 16; i++) {
      sim.tick(1, createEmptyInput());
      if (sim.phase === GamePhase.Victory) break;
    }
    expect(sim.phase).toBe(GamePhase.Victory);
    expect(sim.rocketState?.status).toBe('launched');
    expect(sim.victorySummary?.escapedPlayerIds).toEqual([sim.localPlayerId]);
    expect(sim.victorySummary?.leftBehindPlayerIds).toEqual(['p2']);
    expect(sim.victorySummary?.leftBehindPlayerNames).toEqual(['개척자 2']);
    expect(events.some((e) => e.kind === 'countdown_tick')).toBe(true);
    expect(events.some((e) => e.kind === 'launched')).toBe(true);
  });

  it('roundtrips rocketState & victorySummary through WorldSaveSnapshot, mirrorState, and legacy saves', () => {
    const sim = setupCoreLv3(606);
    placeRocketNextToCore(sim, 2, 2);
    sim.rocketState!.stage = 3;
    sim.rocketState!.hp = 1450;
    sim.rocketState!.chargeSeconds = 123;
    sim.player.openRocketConsole = true;

    // Mirror state packet roundtrip
    const packet = buildStatePacket(sim, 42, sim.localPlayerId);
    const mirror = new GameSimulation(606);
    applyStatePacket(mirror, packet);
    expect(mirror.rocketState?.stage).toBe(3);
    expect(mirror.rocketState?.hp).toBe(1450);
    expect(mirror.rocketState?.chargeSeconds).toBe(123);
    expect(mirror.player.openRocketConsole).toBe(true);

    // Client action dispatch through mirrorState helper
    sim.rocketState!.status = 'ready_to_launch';
    sim.rocketState!.stage = 5;
    applyClientAction(sim, sim.localPlayerId, { type: 'toggle_board_rocket' });
    expect(sim.rocketState?.boardedPlayerIds).toContain(sim.localPlayerId);

    // WorldSaveSnapshot roundtrip
    const snap = serializeSimulation(sim, {
      worldId: 'w-test-6',
      worldName: 'Stage 6 테스트',
      reason: 'manual',
    });
    const loaded = deserializeSimulation(snap);
    expect(loaded.rocketState?.stage).toBe(5);
    expect(loaded.rocketState?.hp).toBe(1450);
    expect(loaded.world.getTile({ x: 2, y: 2, layer: 0 }).objectHp).toBe(1450);

    // Backward compatibility with legacy pre-Stage-6 saves lacking rocketState/victorySummary
    const legacy = { ...snap };
    delete (legacy as { rocketState?: unknown }).rocketState;
    delete (legacy as { victorySummary?: unknown }).victorySummary;
    const loadedLegacy = deserializeSimulation(legacy);
    expect(loadedLegacy.rocketState).toBeNull();
    expect(loadedLegacy.victorySummary).toBeNull();
  });
});
