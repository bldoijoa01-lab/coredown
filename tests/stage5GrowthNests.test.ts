import './classicRules';
import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  BiomeType,
  CORE_LEVELS,
  GameSimulation,
  GroundType,
  ItemId,
  NEST_SIZE_CONFIGS,
  TileObjectType,
  applyStatePacket,
  buildStatePacket,
  createEmptyInput,
  createTileWithObject,
  deserializeSimulation,
  serializeSimulation,
  tileKey,
  type Inventory,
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

function setupWithCore(seed = 505): GameSimulation {
  const sim = new GameSimulation(seed);
  placeItem(sim, ItemId.CoreKit, 2, 0);
  sim.tick(0.05, createEmptyInput());
  return sim;
}

describe('Stage 5: Core Upgrades, Emergency Shield & 3 Modules', () => {
  it('upgrades Core Lv1 -> Lv2 -> Lv3 with HP, radius, slots, aux watts, and threat bonus', () => {
    const sim = setupWithCore(501);
    expect(sim.coreState?.level).toBe(1);
    expect(sim.coreState?.maxHp).toBe(CORE_LEVELS[1].maxHp);
    expect(sim.coreBuildRadius).toBe(CORE_LEVELS[1].buildRadius);

    // Measure Lv1 threat gain over 60s (day)
    const lv1Before = sim.threat.threatLevel;
    sim.timeOfDay = 0.5;
    sim.threat.tick(60, false);
    const lv1Gain = sim.threat.threatLevel - lv1Before;

    // Upgrade to Lv2
    sim.player.inventory.addItem(ItemId.CopperIngot, 20);
    sim.player.inventory.addItem(ItemId.IronIngot, 15);
    sim.player.inventory.addItem(ItemId.NestCrystal, 3);
    expect(sim.tryUpgradeCore()).toEqual({ ok: true });
    expect(sim.coreState?.level).toBe(2);
    expect(sim.coreState?.maxHp).toBe(1200);
    expect(sim.coreState?.hp).toBe(1200);
    expect(sim.coreBuildRadius).toBe(26);
    expect(sim.power.nodes.get(tileKey(sim.coreCoord!))?.supplyWatts).toBe(80);
    expect(sim.threat.coreLevel).toBe(2);

    // Upgrade to Lv3
    sim.player.inventory.addItem(ItemId.IronIngot, 40);
    sim.player.inventory.addItem(ItemId.RareIngot, 20);
    sim.player.inventory.addItem(ItemId.NestCrystal, 8);
    expect(sim.tryUpgradeCore()).toEqual({ ok: true });
    expect(sim.coreState?.level).toBe(3);
    expect(sim.coreState?.maxHp).toBe(2500);
    expect(sim.coreBuildRadius).toBe(36);
    expect(sim.power.nodes.get(tileKey(sim.coreCoord!))?.supplyWatts).toBe(120);
    expect(sim.threat.coreLevel).toBe(3);

    // Lv3 threat gain per 60s must exceed Lv1 gain
    const lv3Before = sim.threat.threatLevel;
    sim.threat.tick(60, false);
    const lv3Gain = sim.threat.threatLevel - lv3Before;
    expect(lv3Gain).toBeGreaterThan(lv1Gain);

    // Further upgrade rejected at max level
    expect(sim.tryUpgradeCore()).toEqual({ ok: false, reason: 'max_level' });
  });

  it('activates Emergency Shield: 8-tile 150 dmg + knockback (unburrows burrower), 10s invuln, 480s cooldown', () => {
    const sim = setupWithCore(502);
    const core = sim.coreState!;
    sim.player.x = sim.coreCoord!.x + 1.5;
    sim.player.y = sim.coreCoord!.y + 0.5;

    const burrower = sim.spawnEnemy('burrower', sim.coreCoord!.x + 4.5, sim.coreCoord!.y + 0.5, 0);
    expect(burrower.burrowed).toBe(true);
    const farCharger = sim.spawnEnemy('charger', sim.coreCoord!.x + 14.5, sim.coreCoord!.y + 0.5, 0);

    expect(sim.tryActivateEmergencyShield()).toEqual({ ok: true });
    expect(core.emergencyShieldActiveTimer).toBe(BALANCE.CORE_EMERGENCY_SHIELD_DURATION);
    expect(core.emergencyShieldCooldown).toBe(BALANCE.CORE_EMERGENCY_SHIELD_COOLDOWN);
    // Burrower (75 HP) inside 8 tiles is unburrowed and killed by 150 dmg
    expect(sim.enemies.includes(burrower)).toBe(false);
    // Far enemy untouched
    expect(farCharger.hp).toBe(BALANCE.CHARGER_MAX_HP);

    // Cooldown prevents immediate reuse
    expect(sim.tryActivateEmergencyShield()).toEqual({ ok: false, reason: 'cooldown' });

    // Core is invulnerable while shield active
    const hpBefore = core.hp;
    const hitter = sim.spawnEnemy('charger', sim.coreCoord!.x + 0.5, sim.coreCoord!.y + 1.5, 0);
    hitter.attackTimer = 0;
    sim.tick(0.5, createEmptyInput());
    expect(core.hp).toBe(hpBefore);
  });

  it('runs Scanner (60s warning + cloaked nest reveal), Barrier Field (400 HP + regen), and Repair Drones', () => {
    const sim = setupWithCore(503);
    // Upgrade Core to Lv3 (3 module slots + 120W aux power) and add GeothermalGenerator (250W)
    sim.coreState!.level = 3;
    sim.coreState!.maxHp = 2500;
    sim.coreState!.hp = 2500;
    sim.threat.coreLevel = 3;
    sim.world.setTile(
      { x: 2, y: 1, layer: 0 },
      createTileWithObject(GroundType.GeothermalVent, BiomeType.VolcanicZone, TileObjectType.None),
    );
    sim.player.inventory.addItem(ItemId.GeothermalGeneratorItem, 1);
    placeItem(sim, ItemId.GeothermalGeneratorItem, 2, 1);
    expect(sim.geothermalGenerators.size).toBe(1);

    sim.player.inventory.addItem(ItemId.ScannerModuleItem, 1);
    sim.player.inventory.addItem(ItemId.BarrierModuleItem, 1);
    sim.player.inventory.addItem(ItemId.RepairDroneModuleItem, 1);
    expect(sim.tryInstallCoreModule('scanner')).toEqual({ ok: true });
    expect(sim.tryInstallCoreModule('barrier')).toEqual({ ok: true });
    expect(sim.tryInstallCoreModule('repair_drone')).toEqual({ ok: true });

    sim.tick(0.1, createEmptyInput());
    expect(sim.hasPoweredModule('scanner')).toBe(true);
    expect(sim.hasPoweredModule('barrier')).toBe(true);
    expect(sim.hasPoweredModule('repair_drone')).toBe(true);
    expect(sim.threat.warningSeconds).toBe(BALANCE.SCANNER_WAVE_WARNING_SECONDS);

    // Cloaked nest within 120 tiles is revealed by Scanner
    const cloakedNest = sim.spawnNest('plains_nest', 'small', { x: 60, y: 0, layer: 0 }, ['cloaked']);
    expect(sim.isNestVisibleOnMap(cloakedNest)).toBe(true);

    // Without Scanner, cloaked nest far away is hidden
    expect(sim.tryUninstallCoreModule('scanner')).toEqual({ ok: true });
    sim.tick(0.05, createEmptyInput());
    expect(sim.isNestVisibleOnMap(cloakedNest)).toBe(false);
    expect(sim.threat.warningSeconds).toBe(BALANCE.WAVE_WARNING_SECONDS);

    // Barrier Field absorbs damage on Core and nearby structure within 12 tiles
    sim.world.setTile(
      { x: 4, y: 0, layer: 0 },
      createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.WoodWall),
    );
    const wallBefore = sim.world.getTile({ x: 4, y: 0, layer: 0 }).objectHp;
    const barrierBefore = sim.coreState!.barrierHp;
    expect(barrierBefore).toBe(BALANCE.BARRIER_MAX_SHIELD);
    const wallAttacker = sim.spawnEnemy('charger', 5.3, 0.5, 0);
    wallAttacker.attackTimer = 0;
    sim.player.x = -12; // keep player away so charger walks straight left into wall at (4, 0)
    sim.tick(0.25, createEmptyInput());
    expect(sim.world.getTile({ x: 4, y: 0, layer: 0 }).objectHp).toBe(wallBefore);
    expect(sim.coreState!.barrierHp).toBeLessThan(barrierBefore);

    // Wait 15s regen delay then confirm Barrier regenerates
    sim.enemies.length = 0;
    sim.coreState!.barrierHp = 200;
    sim.coreState!.barrierRegenDelayTimer = BALANCE.BARRIER_REGEN_DELAY;
    sim.tick(BALANCE.BARRIER_REGEN_DELAY + 2, createEmptyInput());
    expect(sim.coreState!.barrierHp).toBeGreaterThan(220);

    // Repair Drones heal damaged structure within 22 tiles at 15 HP/s
    const damagedWall = sim.world.getTile({ x: 4, y: 0, layer: 0 });
    damagedWall.objectHp = 5;
    sim.world.setTile({ x: 4, y: 0, layer: 0 }, damagedWall);
    for (let i = 0; i < 10; i++) {
      sim.tick(0.2, createEmptyInput());
    }
    expect(sim.world.getTile({ x: 4, y: 0, layer: 0 }).objectHp).toBeGreaterThan(15);
  });
});

describe('Stage 5: Geothermal Generator & Rare Ore Smelting', () => {
  it('allows GeothermalGenerator only on GeothermalVent and produces 250W day and night', () => {
    const sim = setupWithCore(504);
    sim.player.inventory.addItem(ItemId.GeothermalGeneratorItem, 1);

    // Rejected on grass tile
    placeItem(sim, ItemId.GeothermalGeneratorItem, 1, 0);
    expect(sim.world.getTile({ x: 1, y: 0, layer: 0 }).object).toBe(TileObjectType.None);
    expect(sim.player.inventory.countOf(ItemId.GeothermalGeneratorItem)).toBe(1);

    // Accepted on GeothermalVent tile
    sim.world.setTile(
      { x: 1, y: 0, layer: 0 },
      createTileWithObject(GroundType.GeothermalVent, BiomeType.VolcanicZone, TileObjectType.None),
    );
    placeItem(sim, ItemId.GeothermalGeneratorItem, 1, 0);
    const geoId = tileKey({ x: 1, y: 0, layer: 0 });
    expect(sim.world.getTile({ x: 1, y: 0, layer: 0 }).object).toBe(TileObjectType.GeothermalGenerator);

    sim.timeOfDay = 0.5;
    sim.tick(0.2, createEmptyInput());
    expect(sim.power.nodes.get(geoId)?.supplyWatts).toBe(BALANCE.POWER_GEOTHERMAL_WATTS);

    sim.timeOfDay = 0.95; // deep night
    sim.tick(0.2, createEmptyInput());
    expect(sim.power.nodes.get(geoId)?.supplyWatts).toBe(BALANCE.POWER_GEOTHERMAL_WATTS);
  });

  it('reaches a generated volcanic vent from Core Lv2 and restores an isolated branch without replacing its wires', () => {
    const sim = setupWithCore(504);
    const inventory = sim.player.inventory;
    inventory.addItem(ItemId.CopperIngot, 20);
    inventory.addItem(ItemId.IronIngot, 15);
    inventory.addItem(ItemId.NestCrystal, 3);
    expect(sim.tryUpgradeCore().ok).toBe(true);
    const coreId = tileKey(sim.coreCoord!);
    const tile = (x: number, y: number) => ({ x, y, layer: 0 });
    const near = (x: number, y: number) => {
      sim.player.x = x + 0.5;
      sim.player.y = y + 1.5;
    };
    const clear = (x: number, y: number) => sim.world.setTile(
      tile(x, y), createTileWithObject(GroundType.RockFloor, BiomeType.LandingPlains, TileObjectType.None),
    );
    const candidates = [];
    for (let x = 96; x <= 150; x++) {
      for (let y = -35; y <= 35; y++) candidates.push(tile(x, y));
    }
    const vent = candidates.find((coord) => sim.world.getTile(coord).ground === GroundType.GeothermalVent);
    expect(vent).toBeDefined();
    const { x, y } = vent!;
    const geoId = tileKey(vent!);
    inventory.addItem(ItemId.GeothermalGeneratorItem, 1);
    near(x, y);
    placeItem(sim, ItemId.GeothermalGeneratorItem, x, y);
    expect(inventory.countOf(ItemId.GeothermalGeneratorItem)).toBe(1);

    // A closer but unconnected relay must not capture the first hop.
    inventory.addItem(ItemId.RelayItem, 20);
    clear(22, 0);
    near(22, 0);
    placeItem(sim, ItemId.RelayItem, 22, 0);
    expect(sim.power.isConnected(coreId, tileKey(tile(22, 0)))).toBe(false);
    const placeRelay = (rx: number, ry: number) => {
      clear(rx, ry);
      near(rx, ry);
      placeItem(sim, ItemId.RelayItem, rx, ry);
      const id = tileKey(tile(rx, ry));
      expect(sim.power.isConnected(coreId, id)).toBe(true);
      return id;
    };
    const first = placeRelay(16, 0);
    const steps = Math.ceil(Math.hypot(x - 16, y) / 12);
    const second = tile(16 + Math.round((x - 16) / steps), Math.round(y / steps));
    for (let i = 1; i < steps; i++) {
      placeRelay(16 + Math.round((x - 16) * i / steps), Math.round(y * i / steps));
    }
    near(x, y);
    placeItem(sim, ItemId.GeothermalGeneratorItem, x, y);
    expect(sim.power.isConnected(coreId, geoId)).toBe(true);
    inventory.addItem(ItemId.OxygenGeneratorItem, 1);
    clear(x, y - 1);
    near(x, y - 1);
    placeItem(sim, ItemId.OxygenGeneratorItem, x, y - 1);
    const oxygenId = tileKey(tile(x, y - 1));
    for (const time of [0.5, 0.95]) {
      sim.timeOfDay = time;
      sim.tick(0.1, createEmptyInput());
      expect(sim.getCorePowerStats()?.supplyWatts).toBe(CORE_LEVELS[2].auxWatts + BALANCE.POWER_GEOTHERMAL_WATTS);
      expect(sim.power.satisfactionOf(oxygenId)).toBe(1);
    }

    const secondId = tileKey(second);
    const link = [...sim.power.links.values()].find(({ a, b }) => a === secondId && b === first)!;
    expect(link).toBeDefined();
    sim.power.damageLink(link.id, link.hp);
    sim.tick(0.1, createEmptyInput());
    const surviving = [...sim.power.links.keys()];
    expect(sim.power.isConnected(secondId, geoId)).toBe(true);
    expect(sim.power.satisfactionOf(oxygenId)).toBe(1); // The branch runs on local geothermal power.
    expect(sim.isInBuildArea(vent!)).toBe(false);
    expect(sim.getCorePowerStats()?.supplyWatts).toBe(CORE_LEVELS[2].auxWatts);

    inventory.addItem(ItemId.IronIngot, 2);
    const repairAt = (rx: number, ry: number) => {
      near(rx, ry);
      sim.tick(0.02, {
        ...createEmptyInput(slotOf(inventory, ItemId.IronIngot)),
        aimWorldX: rx + 0.5, aimWorldY: ry + 0.5, interactPressed: true,
      });
    };
    repairAt(x, y);
    expect(inventory.countOf(ItemId.IronIngot)).toBe(2); // No rooted hub in range here.
    repairAt(second.x, second.y);
    expect(inventory.countOf(ItemId.IronIngot)).toBe(0);
    expect([...sim.power.links.values()].find(({ id }) => !surviving.includes(id))?.tier).toBe('iron');
    expect(surviving.every((id) => sim.power.links.has(id))).toBe(true);
    expect(sim.isInBuildArea(vent!)).toBe(true);
    expect(sim.getCorePowerStats()?.nodeIds).toContain(geoId);
  });

  it('mines RareOreWall with IronPickaxe and smelts RareOre into RareIngot', () => {
    const sim = setupWithCore(505);
    sim.world.setTile(
      { x: 1, y: 1, layer: 0 },
      createTileWithObject(GroundType.RockFloor, BiomeType.DeepRocks, TileObjectType.RareOreWall),
    );
    sim.player.inventory.addItem(ItemId.IronPickaxe, 1);
    const pickSlot = slotOf(sim.player.inventory, ItemId.IronPickaxe);
    for (let i = 0; i < 6; i++) {
      sim.tick(0.4, {
        ...createEmptyInput(pickSlot),
        aimWorldX: 1.5,
        aimWorldY: 1.5,
        primaryPressed: true,
      });
    }
    expect(sim.player.inventory.countOf(ItemId.RareOre)).toBeGreaterThanOrEqual(2);

    // Smelt RareOre in Furnace -> RareIngot
    sim.player.inventory.addItem(ItemId.FurnaceItem, 1);
    sim.player.inventory.addItem(ItemId.Wood, 1);
    placeItem(sim, ItemId.FurnaceItem, 0, 1);
    sim.tick(0.02, { ...createEmptyInput(), aimWorldX: 0.5, aimWorldY: 1.5, interactPressed: true });
    expect(sim.tryLoadFurnaceFuel(1)).toBe(true);
    expect(sim.tryLoadFurnaceOre(ItemId.RareOre, 1)).toBe(true);
    sim.tick(BALANCE.FURNACE_SMELT_SECONDS + 0.1, createEmptyInput());
    expect(sim.getOpenFurnaceState()?.outputIngot).toBe(ItemId.RareIngot);
    expect(sim.tryCollectFurnaceOutput()).toBe(1);
    expect(sim.player.inventory.countOf(ItemId.RareIngot)).toBe(1);
  });
});

describe('Stage 5: Data-Driven Nests & 5 MVP Modifiers', () => {
  it('spawns 6 initial nests >= 30 tiles away with Nest #0 modifier-free', () => {
    const sim = setupWithCore(506);
    expect(sim.nests.length).toBe(BALANCE.NEST_INITIAL_COUNT);
    expect(sim.nests[0].modifiers).toEqual([]);
    for (const n of sim.nests) {
      const d = Math.hypot(n.coord.x - sim.coreCoord!.x, n.coord.y - sim.coreCoord!.y);
      expect(d).toBeGreaterThanOrEqual(BALANCE.NEST_SAFE_RADIUS_FROM_CORE);
      expect(sim.isInBuildArea(n.coord)).toBe(false);
    }
  });

  it('activates proximity patrols, triggers alarm reinforcements, and applies all 5 modifiers', () => {
    const sim = setupWithCore(507);
    sim.nests.length = 0;

    // Armored + Regenerating + Cloaked nest
    const nest = sim.spawnNest('plains_nest', 'small', { x: 40, y: 0, layer: 0 }, [
      'armored',
      'regenerating',
      'cloaked',
    ]);
    // Cloaked hidden when player far away
    expect(sim.isNestVisibleOnMap(nest)).toBe(false);

    // Armored reduces 100 damage to 75; first hit triggers alarm reinforcement
    sim.damageNest(nest, 100, sim.player);
    expect(nest.hp).toBe(NEST_SIZE_CONFIGS.small.maxHp - 75);
    expect(nest.alarmWavesTriggered).toBe(1);
    expect(sim.enemies.some((e) => e.homeNestId === nest.id && e.isNestGuard)).toBe(true);

    // Regenerating heals 2% maxHp/s after 6s delay
    const hpAfterHit = nest.hp;
    sim.tick(BALANCE.NEST_REGEN_DELAY_SECONDS + 2, createEmptyInput());
    expect(nest.hp).toBeGreaterThan(hpAfterHit);

    // Nocturnal enemy moves faster at night than day
    const nocDay = sim.spawnEnemy('charger', 20, 20, 0, { modifiers: ['nocturnal'] });
    const startXDay = nocDay.x;
    sim.timeOfDay = 0.5;
    sim.tick(0.5, createEmptyInput());
    const distDay = Math.abs(nocDay.x - startXDay);

    sim.enemies.length = 0;
    const nocNight = sim.spawnEnemy('charger', 20, 20, 0, { modifiers: ['nocturnal'] });
    const startXNight = nocNight.x;
    sim.timeOfDay = 0.9;
    sim.tick(0.5, createEmptyInput());
    const distNight = Math.abs(nocNight.x - startXNight);
    expect(distNight).toBeGreaterThan(distDay * 1.15);

    // Swarm spawns extra guards with -20% HP
    sim.enemies.length = 0;
    const swarmNest = sim.spawnNest('plains_nest', 'small', { x: -40, y: 0, layer: 0 }, ['swarm']);
    sim.damageNest(swarmNest, 10, sim.player);
    const swarmGuards = sim.enemies.filter((e) => e.homeNestId === swarmNest.id);
    expect(swarmGuards.length).toBeGreaterThan(NEST_SIZE_CONFIGS.small.alarmPerWave);
    expect(swarmGuards[0].maxHp).toBe(Math.round(BALANCE.CHARGER_MAX_HP * BALANCE.NEST_MOD_SWARM_HP_MULT));
  });

  it('keeps nest tiers fixed and permanently removes defeated nests while retaining rewards', () => {
    const sim = setupWithCore(508);
    sim.nests.length = 0;
    const smallNest = sim.spawnNest('plains_nest', 'small', { x: 50, y: 0, layer: 0 }, []);
    sim.threat.setUpcomingFromNest(smallNest, sim.coreCoord!, 1);

    for (let i = 0; i < 3; i++) {
      sim.threat.setUpcomingFromNest(smallNest, sim.coreCoord!, sim.threat.waveNumber);
      sim.threat.triggerWaveSoon(0.05);
      sim.tick(0.1, createEmptyInput());
    }
    expect(smallNest.wavesDispatched).toBe(3);
    expect(smallNest.sizeTier).toBe('small');
    expect(smallNest.maxHp).toBe(NEST_SIZE_CONFIGS.small.maxHp);
    sim.enemies.length = 0;
    smallNest.signalCooldown = 0;
    smallNest.signalWarning = 30;
    sim.tick(1, createEmptyInput());
    expect(sim.threat.isWarningActive).toBe(true);
    sim.damageNest(smallNest, 5000, sim.player);
    expect(sim.player.inventory.countOf(ItemId.NestCrystal)).toBe(NEST_SIZE_CONFIGS.small.crystalDrops);
    expect(sim.threat.isWarningActive).toBe(false);
    expect(sim.stats.nestsDestroyed).toBe(1);
    const recovered = deserializeSimulation(serializeSimulation(sim, { worldId: 'nest-clear', worldName: '둥지 검증', reason: 'manual' }));
    recovered.tick(BALANCE.NEST_OUTER_RESPAWN_INTERVAL_SECONDS * 10, createEmptyInput());
    expect(recovered.nests).toHaveLength(0);
  });
});

describe('Stage 5: Save/Mirror Roundtrip & Legacy Snapshot Compatibility', () => {
  it('roundtrips Stage 5 state through worldSave and StatePacket, and loads legacy snapshots cleanly', () => {
    const sim = setupWithCore(509);
    sim.coreState!.level = 2;
    sim.coreState!.maxHp = 1200;
    sim.coreState!.hp = 1100;
    sim.coreBuildRadius = 26;
    sim.coreState!.modules = ['scanner'];
    sim.world.setTile(
      { x: 1, y: 0, layer: 0 },
      createTileWithObject(GroundType.GeothermalVent, BiomeType.VolcanicZone, TileObjectType.None),
    );
    sim.player.inventory.addItem(ItemId.GeothermalGeneratorItem, 1);
    placeItem(sim, ItemId.GeothermalGeneratorItem, 1, 0);
    sim.spawnNest('thermal_nest', 'medium', { x: -55, y: 20, layer: 0 }, ['armored']);

    const snap = serializeSimulation(sim, { worldId: 'w5', worldName: 'S5', reason: 'manual' });
    const loaded = deserializeSimulation(JSON.parse(JSON.stringify(snap)));
    expect(loaded.coreState?.level).toBe(2);
    expect(loaded.coreState?.modules).toEqual(['scanner']);
    expect(loaded.coreBuildRadius).toBe(26);
    expect(loaded.geothermalGenerators.size).toBe(1);
    expect(loaded.nests.length).toBe(sim.nests.length);

    const mirror = new GameSimulation(509);
    const pkt = buildStatePacket(sim, 10, sim.localPlayerId);
    applyStatePacket(mirror, pkt);
    expect(mirror.coreState?.level).toBe(2);
    expect(mirror.coreState?.modules).toEqual(['scanner']);
    expect(mirror.coreBuildRadius).toBe(26);
    expect(mirror.geothermalGenerators.size).toBe(1);
    expect(mirror.nests.length).toBe(sim.nests.length);

    // Legacy snapshot missing Stage 5 fields defaults safely
    const legacy = JSON.parse(JSON.stringify(snap));
    delete legacy.nests;
    delete legacy.geothermalGenerators;
    delete legacy.coreBuildRadius;
    delete legacy.coreState.level;
    delete legacy.coreState.modules;
    delete legacy.coreState.barrierHp;
    delete legacy.coreState.barrierMaxHp;
    delete legacy.coreState.emergencyShieldCooldown;
    delete legacy.coreState.emergencyShieldActiveTimer;
    const fromLegacy = deserializeSimulation(legacy);
    expect(fromLegacy.coreState?.level).toBe(1);
    expect(fromLegacy.coreState?.modules).toEqual([]);
    expect(fromLegacy.coreBuildRadius).toBe(18);
    expect(fromLegacy.nests.length).toBe(0);
    expect(fromLegacy.geothermalGenerators.size).toBe(0);
  });
});
