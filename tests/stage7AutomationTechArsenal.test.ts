import './classicRules';
import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  BiomeType,
  CraftResult,
  GameSimulation,
  GroundType,
  ItemId,
  TileObjectType,
  applyClientAction,
  applyStatePacket,
  buildStatePacket,
  createEmptyInput,
  createTileWithObject,
  deserializeSimulation,
  getObjectDefinition,
  getWeaponByItemId,
  serializeSimulation,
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
  it('takes the first iron seam through machine parts, research, and a nest-funded Core Lv2', () => {
    const sim = setupBase();
    const inventory = sim.player.inventory;
    const slot = (id: ItemId) => inventory.getSlotsSnapshot().findIndex((stack) => stack.id === id);
    const aim = (x: number, y: number, id = ItemId.None) => ({
      ...createEmptyInput(slot(id)), aimWorldX: x + 0.5, aimWorldY: y + 0.5,
    });
    const use = (x: number, y: number, id: ItemId) => {
      expect(slot(id)).toBeGreaterThanOrEqual(0);
      sim.tick(0.05, { ...aim(x, y, id), primaryPressed: true });
    };
    const open = (x: number, y: number) => sim.tick(0.05, { ...aim(x, y), interactPressed: true });
    const craft = (id: string) => expect(sim.tryCraft(id), id).toBe(CraftResult.Success);

    // Starting materials represent stock saved from the prior copper/base phase.
    inventory.addItem(ItemId.CopperIngot, 40);
    inventory.addItem(ItemId.Stone, 32);
    inventory.addItem(ItemId.Wood, 40);
    craft('workbench');
    use(-1, 0, ItemId.WorkbenchItem);
    craft('furnace');
    use(-1, 1, ItemId.FurnaceItem);
    craft('copper_pickaxe');

    // Position the player at the exposed face; movement/pathfinding is not under test.
    const [ironX, ironY] = sim.world.generator.scoutRoute.iron;
    for (const y of [ironY + 1, ironY]) {
      for (let x = ironX; x < ironX + 3; x++) {
        const tile = { x, y, layer: 0 };
        expect(sim.world.getTile(tile).object).toBe(TileObjectType.IronOreWall);
        sim.player.x = x + 0.5;
        sim.player.y = y + 1.5;
        if (x === ironX && y === ironY + 1) {
          use(x, y, ItemId.None);
          expect(sim.world.getTile(tile).objectHp).toBe(sim.world.getTile(tile).objectMaxHp);
        }
        for (let hit = 0; hit < 8 && sim.world.getTile(tile).object === TileObjectType.IronOreWall; hit++) {
          sim.tick(0.4, { ...aim(x, y, ItemId.CopperPickaxe), primaryPressed: true });
        }
        expect(sim.world.getTile(tile).object).toBe(TileObjectType.None);
      }
    }
    expect(inventory.countOf(ItemId.IronOre)).toBe(12);

    sim.player.x = sim.player.y = 0.5;
    open(-1, 1);
    expect(sim.tryLoadFurnaceOre(ItemId.IronOre, 12)).toBe(true);
    expect(sim.tryLoadFurnaceFuel(6)).toBe(true);
    for (let i = 0; i < 12; i++) sim.tick(BALANCE.FURNACE_SMELT_SECONDS, createEmptyInput());
    expect(sim.tryCollectFurnaceOutput()).toBe(12);
    sim.closeModals();

    craft('generator');
    craft('assembler');
    craft('research_station');
    craft('chest');
    use(-2, 0, ItemId.GeneratorItem);
    use(1, 0, ItemId.AssemblerItem);
    use(1, 1, ItemId.ChestItem);
    use(2, -1, ItemId.ResearchStationItem);
    open(-2, 0);
    const stock = sim.chests.get(tileKey({ x: 1, y: 1, layer: 0 }))!;
    for (const id of [ItemId.CopperIngot, ItemId.IronIngot]) {
      expect(inventory.removeItem(id, 2)).toBe(true);
      stock.addItem(id, 2);
    }
    open(1, 0);
    expect(sim.trySetAssemblerRecipe('mechanical_part')).toBe(true);
    for (let i = 0; i < 80; i++) sim.tick(0.1, createEmptyInput());
    expect(stock.countOf(ItemId.MechanicalPart)).toBe(4);
    open(1, 1);
    const partsSlot = stock.getSlotsSnapshot().findIndex((stack) => stack.id === ItemId.MechanicalPart);
    expect(sim.tryTransferChestToPlayer(partsSlot)).toBe(4);
    open(2, -1);
    expect(sim.tryUnlockTech('heavy_ballistics').ok).toBe(true);
    expect(sim.unlockedTechs.has('heavy_ballistics')).toBe(true);

    // Enough refined metal from further trips, but only nest rewards can finish the upgrade.
    inventory.addItem(ItemId.CopperIngot, 20);
    inventory.addItem(ItemId.IronIngot, 15);
    open(0, -1);
    expect(sim.tryUpgradeCore()).toMatchObject({ ok: false, reason: 'missing_ingredients' });
    for (const nest of [...sim.nests]) {
      sim.damageNest(nest, nest.hp * 2, sim.player);
      if (inventory.countOf(ItemId.NestCrystal) >= 3) break;
    }
    expect(sim.tryUpgradeCore().ok).toBe(true);
    expect(sim.coreState?.level).toBe(2);
    expect(sim.coreBuildRadius).toBe(26);
    expect(sim.power.nodes.get(tileKey({ x: 0, y: -1, layer: 0 }))?.supplyWatts).toBe(80);
  });

  it('gates Stage 7 recipes behind powered Research Station unlocks while keeping Stage 1-6 unlocked', () => {
    const sim = setupBase();
    // Place Workbench at (2, 0) & Research Station at (-2, 0)
    placeItem(sim, ItemId.WorkbenchItem, 2, 0);
    placeItem(sim, ItemId.ResearchStationItem, -2, 0);

    // Move near both
    sim.player.x = 0.5;
    sim.player.y = 1.5;

    // Stage 6 mechanical_part remains unlocked without any tech
    sim.player.inventory.addItem(ItemId.CopperIngot, 60);
    sim.player.inventory.addItem(ItemId.IronIngot, 120);
    sim.player.inventory.addItem(ItemId.MechanicalPart, 40);
    sim.player.inventory.addItem(ItemId.GlowWood, 20);
    sim.player.inventory.addItem(ItemId.Wood, 40);
    sim.player.inventory.addItem(ItemId.Stone, 40);
    expect(sim.tryCraft('mechanical_part')).toBe(CraftResult.Success);

    // New Stage 7 recipes are TechLocked before researching
    expect(sim.tryCraft('shotgun')).toBe(CraftResult.TechLocked);
    expect(sim.tryCraft('reinforced_wall')).toBe(CraftResult.TechLocked);
    expect(sim.tryCraft('electric_lamp')).toBe(CraftResult.TechLocked);

    // Cut power to Research Station -> cannot unlock
    for (const l of Array.from(sim.power.links.values())) {
      if (l.a === tileKey({ x: -2, y: 0, layer: 0 }) || l.b === tileKey({ x: -2, y: 0, layer: 0 })) {
        sim.power.removeLink(l.id);
      }
    }
    sim.tick(0.05, createEmptyInput(0));
    expect(sim.tryUnlockTech('heavy_ballistics').ok).toBe(false);

    // Reconnect Research Station (Core Lv1 provides 40W aux, ResearchStation uses 25W)
    sim.power.autoLink(tileKey({ x: -2, y: 0, layer: 0 }));
    sim.tick(0.1, createEmptyInput(0));
    expect(sim.isResearchStationPowered({ x: -2, y: 0, layer: 0 })).toBe(true);

    // Unlock all 3 techs
    expect(sim.tryUnlockTech('heavy_ballistics').ok).toBe(true);
    expect(sim.tryUnlockTech('fortified_defense').ok).toBe(true);
    expect(sim.tryUnlockTech('industrial_tools').ok).toBe(true);

    // Now Stage 7 recipes craft successfully
    expect(sim.tryCraft('shotgun')).toBe(CraftResult.Success);
    expect(sim.tryCraft('shotgun_ammo')).toBe(CraftResult.Success);
    expect(sim.tryCraft('shock_mine')).toBe(CraftResult.Success);
    expect(sim.tryCraft('iron_sword')).toBe(CraftResult.Success);
    expect(sim.tryCraft('reinforced_wall')).toBe(CraftResult.Success);
    expect(sim.tryCraft('vibration_sensor')).toBe(CraftResult.Success);
    expect(sim.tryCraft('decoy_beacon')).toBe(CraftResult.Success);
    expect(sim.tryCraft('electric_lamp')).toBe(CraftResult.Success);
    expect(sim.tryCraft('iron_axe')).toBe(CraftResult.Success);
    expect(sim.tryCraft('iron_shovel')).toBe(CraftResult.Success);
    expect(sim.tryCraft('iron_wrench')).toBe(CraftResult.Success);
  });

  it('runs full Assembler -> Adjacent Chest -> Turret automation loop and pauses on power outage', () => {
    const sim = setupBase();
    // Place Generator (60W) so Core (40W) + Gen (60W) = 100W supports Assembler (30W) + Turret (20W)
    placeItem(sim, ItemId.GeneratorItem, -1, 0);
    const gen = sim.generators.get(tileKey({ x: -1, y: 0, layer: 0 }))!;
    gen.fuelSeconds = 120;

    // Place Assembler at (2, 0), Chest at (3, 0), Turret at (4, 0)
    placeItem(sim, ItemId.AssemblerItem, 2, 0);
    placeItem(sim, ItemId.ChestItem, 3, 0);
    placeItem(sim, ItemId.TurretItem, 4, 0);

    const supplyChest = sim.chests.get(tileKey({ x: 3, y: 0, layer: 0 }))!;
    expect(supplyChest).toBeDefined();
    supplyChest.addItem(ItemId.CopperIngot, 3);
    supplyChest.addItem(ItemId.Stone, 3);

    // Open Assembler and pick basic_ammo recipe
    sim.player.x = 2.5;
    sim.player.y = 1.5;
    sim.tick(0.05, {
      ...createEmptyInput(0),
      aimWorldX: 2.5,
      aimWorldY: 0.5,
      interactPressed: true,
    });
    expect(sim.trySetAssemblerRecipe('basic_ammo')).toBe(true);

    // Advance 1.5s (halfway through 3.0s craft)
    for (let i = 0; i < 15; i++) sim.tick(0.1, createEmptyInput(0));
    const asm = sim.assemblers.get(tileKey({ x: 2, y: 0, layer: 0 }))!;
    expect(asm.status).toBe('working');
    expect(asm.progress).toBeGreaterThan(1.2);

    // Cut power -> pauses without resetting progress
    const savedProgress = asm.progress;
    for (const l of Array.from(sim.power.links.values())) {
      if (l.a === tileKey({ x: 2, y: 0, layer: 0 }) || l.b === tileKey({ x: 2, y: 0, layer: 0 })) {
        sim.power.removeLink(l.id);
      }
    }
    sim.tick(0.5, createEmptyInput(0));
    expect(asm.status).toBe('no_power');
    expect(asm.progress).toBeCloseTo(savedProgress, 2);

    // Reconnect and finish cycle -> produces BasicAmmo x10 into chest -> Turret pulls it automatically!
    sim.power.autoLink(tileKey({ x: 2, y: 0, layer: 0 }));
    for (let i = 0; i < 20; i++) sim.tick(0.1, createEmptyInput(0));

    const turret = sim.turrets.get(tileKey({ x: 4, y: 0, layer: 0 }))!;
    expect(turret.ammo).toBe(10);
    expect(supplyChest.countOf(ItemId.CopperIngot)).toBe(2);
    expect(supplyChest.countOf(ItemId.Stone)).toBe(2);
  });

  it('fires 5-pellet shotgun spread, swings iron sword, and arms/detonates shock mines with friendly fire', () => {
    const sim = setupBase();
    // Shotgun test
    const sg = getWeaponByItemId(ItemId.Shotgun);
    expect(sg?.pelletCount).toBe(5);
    sim.player.x = 5.5;
    sim.player.y = 5.5;
    sim.player.inventory.setSlot(0, { id: ItemId.Shotgun, count: 1 });
    sim.player.inventory.addItem(ItemId.ShotgunAmmo, 3);
    sim.tick(0.05, {
      ...createEmptyInput(0),
      aimWorldX: 9.5,
      aimWorldY: 5.5,
      primaryPressed: true,
      selectedHotbarSlot: 0,
    });
    expect(sim.projectiles.length).toBe(5);
    expect(sim.player.inventory.countOf(ItemId.ShotgunAmmo)).toBe(2);

    // Clear projectiles and test Iron Sword arc
    sim.projectiles.length = 0;
    const enemy = sim.spawnEnemy('charger', 6.8, 5.5, 0);
    const startHp = enemy.hp;
    sim.player.attackCooldownTimer = 0;
    sim.player.inventory.setSlot(0, { id: ItemId.IronSword, count: 1 });
    sim.tick(0.05, {
      ...createEmptyInput(0),
      aimWorldX: 7.5,
      aimWorldY: 5.5,
      primaryPressed: true,
      selectedHotbarSlot: 0,
    });
    expect(enemy.hp).toBeLessThan(startHp);

    // Shock mine test (arms after 0.8s, explodes on enemy proximity, inflicts friendly fire on player inside blast)
    sim.player.attackCooldownTimer = 0;
    sim.player.hp = 100;
    sim.player.inventory.setSlot(0, { id: ItemId.ShockMine, count: 2 });
    sim.tick(0.05, {
      ...createEmptyInput(0),
      aimWorldX: 6.0,
      aimWorldY: 5.5,
      primaryPressed: true,
      selectedHotbarSlot: 0,
    });
    expect(sim.mines.length).toBe(1);
    expect(sim.mines[0].armed).toBe(false);
    expect(sim.player.inventory.getSlot(0).count).toBe(1);

    // Move enemy right next to mine before arming finishes -> should not explode yet
    enemy.x = 6.0;
    enemy.y = 5.5;
    enemy.hp = 200;
    sim.tick(0.3, createEmptyInput(0));
    expect(sim.mines.length).toBe(1);

    // Finish arming (total >= 0.8s) -> detonates!
    for (let i = 0; i < 8; i++) sim.tick(0.1, createEmptyInput(0));
    expect(sim.mines.length).toBe(0);
    expect(enemy.hp).toBeLessThan(200);
    expect(sim.player.hp).toBeLessThan(100);
  });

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

  it('supports ReinforcedWall (300 HP), non-solid ElectricLamp (5W), save roundtrip, legacy loads, and multiplayer sync', () => {
    const sim = setupBase();
    placeItem(sim, ItemId.ReinforcedWallItem, 3, 0);
    placeItem(sim, ItemId.ElectricLampItem, 4, 0);
    placeItem(sim, ItemId.ResearchStationItem, -2, 0);
    placeItem(sim, ItemId.AssemblerItem, 2, 0);
    placeItem(sim, ItemId.VibrationSensorItem, 5, 0);
    placeItem(sim, ItemId.DecoyBeaconItem, -4, 0);

    expect(getObjectDefinition(TileObjectType.ReinforcedWall).maxHp).toBe(BALANCE.REINFORCED_WALL_MAX_HP);
    expect(sim.world.getTile({ x: 3, y: 0, layer: 0 }).objectMaxHp).toBe(300);
    expect(sim.world.isSolid({ x: 4, y: 0, layer: 0 })).toBe(false);

    // Place a mine and unlock a tech
    sim.mines.push({
      id: 99,
      x: 7.5,
      y: 7.5,
      layer: 0,
      armTimer: 0.4,
      armed: false,
      triggerRadius: BALANCE.SHOCK_MINE_TRIGGER_RADIUS,
      blastRadius: BALANCE.SHOCK_MINE_BLAST_RADIUS,
      damage: BALANCE.SHOCK_MINE_DAMAGE,
      knockback: BALANCE.SHOCK_MINE_KNOCKBACK,
      ownerPlayerId: sim.localPlayerId,
    });
    sim.unlockedTechs.add('industrial_tools');

    // Save/Load roundtrip
    const snap = serializeSimulation(sim, { worldId: 'w7', worldName: 'Stage 7', reason: 'manual' });
    const loaded = deserializeSimulation(snap, sim.localPlayerId);
    expect(loaded.unlockedTechs.has('industrial_tools')).toBe(true);
    expect(loaded.assemblers.size).toBe(1);
    expect(loaded.researchStations.size).toBe(1);
    expect(loaded.electricLamps.size).toBe(1);
    expect(loaded.vibrationSensors.size).toBe(1);
    expect(loaded.decoyBeacons.size).toBe(1);
    expect(loaded.mines.length).toBe(1);

    // Legacy save compatibility (delete Stage 7 optional fields)
    const legacy = { ...snap } as Record<string, unknown>;
    delete legacy.assemblers;
    delete legacy.researchStations;
    delete legacy.electricLamps;
    delete legacy.vibrationSensors;
    delete legacy.decoyBeacons;
    delete legacy.unlockedTechs;
    delete legacy.mines;
    const fromLegacy = deserializeSimulation(legacy as unknown as typeof snap, sim.localPlayerId);
    expect(fromLegacy.unlockedTechs.size).toBe(0);
    expect(fromLegacy.mines.length).toBe(0);
    expect(fromLegacy.assemblers.size).toBe(0);

    // Multiplayer packet sync + applyClientAction
    const packet = buildStatePacket(sim, 42, sim.localPlayerId);
    const mirror = new GameSimulation(sim.world.seed, 64);
    applyStatePacket(mirror, packet);
    expect(mirror.unlockedTechs.has('industrial_tools')).toBe(true);
    expect(mirror.assemblers.size).toBe(1);
    expect(mirror.mines.length).toBe(1);
    expect(mirror.electricLamps.size).toBe(1);

    // applyClientAction unlock_tech + set_assembler_recipe
    sim.player.x = -1.5;
    sim.player.y = 0.5;
    sim.player.inventory.addItem(ItemId.IronIngot, 10);
    sim.player.inventory.addItem(ItemId.CopperIngot, 10);
    sim.player.inventory.addItem(ItemId.MechanicalPart, 10);
    applyClientAction(sim, sim.localPlayerId, { type: 'unlock_tech', techId: 'heavy_ballistics' });
    expect(sim.unlockedTechs.has('heavy_ballistics')).toBe(true);

    sim.player.openAssemblerCoord = { x: 2, y: 0, layer: 0 };
    applyClientAction(sim, sim.localPlayerId, { type: 'set_assembler_recipe', recipeId: 'shock_mine' });
    expect(sim.assemblers.get(tileKey({ x: 2, y: 0, layer: 0 }))?.recipeId).toBe('shock_mine');
  });
});
