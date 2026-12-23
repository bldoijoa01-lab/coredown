import './classicRules';
import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  BiomeType,
  GamePhase,
  GameSimulation,
  GroundType,
  HOTBAR_SLOT_COUNT,
  Inventory,
  ItemId,
  LocalTransport,
  TileObjectType,
  createEmptyInput,
  createTileWithObject,
  isObjectSolid,
  tileKey,
  type CorePulseEvent,
  type ExplosionEvent,
  type WaveWarningEvent,
} from '../src/core';

function findSlot(inv: Inventory, id: ItemId): number {
  for (let i = 0; i < inv.slotCount; i++) {
    if (inv.getSlot(i).id === id) {
      return i;
    }
  }
  throw new Error(`Item not found in inventory: ${id}`);
}

function addCharger(
  sim: GameSimulation,
  x: number,
  y: number,
  hp: number = BALANCE.CHARGER_MAX_HP,
) {
  const enemy = {
    id: 9000 + sim.enemies.length,
    kind: 'charger' as const,
    x,
    y,
    layer: 0,
    vx: 0,
    vy: 0,
    hp,
    maxHp: BALANCE.CHARGER_MAX_HP,
    radius: BALANCE.CHARGER_RADIUS,
    speed: BALANCE.CHARGER_SPEED,
    attackDamage: BALANCE.CHARGER_DAMAGE,
    attackCooldown: BALANCE.CHARGER_ATTACK_COOLDOWN,
    attackTimer: 0,
    hurtFlashTimer: 0,
    facingX: -1,
  };
  sim.enemies.push(enemy);
  return enemy;
}

describe('Coredown Stage 2 (v0.5)', () => {
  it('supports 4 tool types: Axe bonus, Shovel grass/dirt toggle, and Wrench repair/reclaim', () => {
    const sim = new GameSimulation(42);
    sim.world.setTile(
      { x: 2, y: 0, layer: 0 },
      createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.AlienTree),
    );
    sim.world.setTile(
      { x: 2, y: 1, layer: 0 },
      createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.None),
    );
    sim.world.setTile(
      { x: 1, y: 1, layer: 0 },
      createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.WoodWall),
    );

    // StoneAxe chops AlienTree faster (1.5x multiplier vs pickaxe/hand)
    sim.player.inventory.addItem(ItemId.StoneAxe, 1);
    const axeSlot = findSlot(sim.player.inventory, ItemId.StoneAxe);
    const treeBefore = sim.world.getTile({ x: 2, y: 0, layer: 0 }).objectHp;
    sim.tick(0.02, {
      ...createEmptyInput(axeSlot),
      aimWorldX: 2.5,
      aimWorldY: 0.5,
      primaryPressed: true,
    });
    const treeAfterAxe = sim.world.getTile({ x: 2, y: 0, layer: 0 }).objectHp;
    expect(treeBefore - treeAfterAxe).toBeGreaterThan(20);

    // StoneShovel toggles Grass <-> Dirt
    sim.player.inventory.addItem(ItemId.StoneShovel, 1);
    const shovelSlot = findSlot(sim.player.inventory, ItemId.StoneShovel);
    sim.tick(0.4, {
      ...createEmptyInput(shovelSlot),
      aimWorldX: 2.5,
      aimWorldY: 1.5,
      primaryPressed: true,
    });
    expect(sim.world.getTile({ x: 2, y: 1, layer: 0 }).ground).toBe(GroundType.Dirt);
    sim.tick(0.4, {
      ...createEmptyInput(shovelSlot),
      aimWorldX: 2.5,
      aimWorldY: 1.5,
      primaryPressed: true,
    });
    expect(sim.world.getTile({ x: 2, y: 1, layer: 0 }).ground).toBe(GroundType.Grass);

    // StoneWrench repairs damaged wall and Core HP
    const wall = sim.world.getTile({ x: 1, y: 1, layer: 0 });
    wall.objectHp = 20;
    sim.world.setTile({ x: 1, y: 1, layer: 0 }, wall);
    sim.player.inventory.addItem(ItemId.StoneWrench, 1);
    const wrenchSlot = findSlot(sim.player.inventory, ItemId.StoneWrench);
    sim.tick(0.4, {
      ...createEmptyInput(wrenchSlot),
      aimWorldX: 1.5,
      aimWorldY: 1.5,
      primaryPressed: true,
    });
    expect(sim.world.getTile({ x: 1, y: 1, layer: 0 }).objectHp).toBeGreaterThan(20);

    // Place Core and damage it, then repair with Wrench
    const coreSlot = findSlot(sim.player.inventory, ItemId.CoreKit);
    sim.tick(0.02, {
      ...createEmptyInput(coreSlot),
      aimWorldX: -1.5,
      aimWorldY: 0.5,
      primaryPressed: true,
    });
    expect(sim.coreState).not.toBeNull();
    sim.coreState!.hp = 400;
    sim.tick(0.4, {
      ...createEmptyInput(wrenchSlot),
      aimWorldX: -1.5,
      aimWorldY: 0.5,
      primaryPressed: true,
    });
    expect(sim.coreState!.hp).toBeGreaterThan(400);

    // Wrench E-reclaim removes built wall and refunds item
    sim.tick(0.02, {
      ...createEmptyInput(wrenchSlot),
      aimWorldX: 1.5,
      aimWorldY: 1.5,
      interactPressed: true,
    });
    expect(sim.world.getTile({ x: 1, y: 1, layer: 0 }).object).toBe(TileObjectType.None);
    expect(sim.player.inventory.countOf(ItemId.WoodWallItem)).toBe(1);

    // Wrench E-reclaim refuses non-empty Chest
    sim.player.inventory.addItem(ItemId.ChestItem, 1);
    sim.player.inventory.addItem(ItemId.Stone, 5);
    const chestSlot = findSlot(sim.player.inventory, ItemId.ChestItem);
    sim.tick(0.02, {
      ...createEmptyInput(chestSlot),
      aimWorldX: 1.5,
      aimWorldY: 1.5,
      primaryPressed: true,
    });
    sim.chests.get(tileKey({ x: 1, y: 1, layer: 0 }))!.addItem(ItemId.Stone, 3);
    sim.tick(0.02, {
      ...createEmptyInput(wrenchSlot),
      aimWorldX: 1.5,
      aimWorldY: 1.5,
      interactPressed: true,
    });
    expect(sim.world.getTile({ x: 1, y: 1, layer: 0 }).object).toBe(TileObjectType.Chest);
  });

  it('places Furnace (solid), smelts CopperOre with Wood fuel, and collects CopperIngot', () => {
    const sim = new GameSimulation(42);
    expect(isObjectSolid(TileObjectType.Furnace)).toBe(true);
    expect(isObjectSolid(TileObjectType.Turret)).toBe(true);

    sim.player.inventory.addItem(ItemId.FurnaceItem, 1);
    sim.player.inventory.addItem(ItemId.Wood, 2);
    sim.player.inventory.addItem(ItemId.CopperOre, 3);
    const fSlot = findSlot(sim.player.inventory, ItemId.FurnaceItem);

    sim.tick(0.02, {
      ...createEmptyInput(fSlot),
      aimWorldX: 2.5,
      aimWorldY: 0.5,
      primaryPressed: true,
    });
    expect(sim.world.getTile({ x: 2, y: 0, layer: 0 }).object).toBe(TileObjectType.Furnace);

    sim.tick(0.02, { ...createEmptyInput(), aimWorldX: 2.5, aimWorldY: 0.5, interactPressed: true });
    expect(sim.openFurnaceCoord).toEqual({ x: 2, y: 0, layer: 0 });
    expect(sim.tryLoadFurnaceFuel(1)).toBe(true);
    expect(sim.tryLoadFurnaceOre(ItemId.CopperOre, 2)).toBe(true);

    // 2.5s per smelt -> 2 smelts complete in 5.1s with 1 Wood (FURNACE_WOOD_FUEL_SMELTS = 2)
    sim.tick(BALANCE.FURNACE_SMELT_SECONDS, createEmptyInput());
    expect(sim.getOpenFurnaceState()?.outputCount).toBe(1);
    sim.tick(BALANCE.FURNACE_SMELT_SECONDS + 0.1, createEmptyInput());
    expect(sim.getOpenFurnaceState()?.outputIngot).toBe(ItemId.CopperIngot);
    expect(sim.getOpenFurnaceState()?.outputCount).toBe(2);

    expect(sim.tryCollectFurnaceOutput()).toBe(2);
    expect(sim.player.inventory.countOf(ItemId.CopperIngot)).toBe(2);
  });

  it('executes weapon catalog combat: spear thrust, sword arc, rifle ammo, and grenade friendly fire', () => {
    const sim = new GameSimulation(42);
    sim.player.inventory.addItem(ItemId.WoodSpear, 1);
    sim.player.inventory.addItem(ItemId.CopperSword, 1);
    sim.player.inventory.addItem(ItemId.BoltRifle, 1);
    sim.player.inventory.addItem(ItemId.BasicAmmo, 3);
    sim.player.inventory.addItem(ItemId.FragGrenade, 1);

    // WoodSpear thrust + knockback
    const spearSlot = findSlot(sim.player.inventory, ItemId.WoodSpear);
    const e1 = addCharger(sim, 2.0, 0.5, 45);
    sim.tick(0.02, {
      ...createEmptyInput(spearSlot),
      aimWorldX: 3,
      aimWorldY: 0.5,
      primaryPressed: true,
    });
    expect(e1.hp).toBe(45 - 18);
    expect(e1.vx).toBeGreaterThan(0);

    // CopperSword multi-target arc
    sim.enemies.length = 0;
    const eA = addCharger(sim, 1.8, 0.1, 45);
    const eB = addCharger(sim, 1.8, 0.9, 45);
    const swordSlot = findSlot(sim.player.inventory, ItemId.CopperSword);
    sim.tick(0.6, {
      ...createEmptyInput(swordSlot),
      aimWorldX: 3,
      aimWorldY: 0.5,
      primaryPressed: true,
    });
    expect(eA.hp).toBe(45 - 24);
    expect(eB.hp).toBe(45 - 24);

    // BoltRifle consumes BasicAmmo and kills ranged target
    sim.enemies.length = 0;
    addCharger(sim, 4.5, 0.5, 25);
    const rifleSlot = findSlot(sim.player.inventory, ItemId.BoltRifle);
    sim.tick(0.6, createEmptyInput(rifleSlot));
    sim.tick(0.02, {
      ...createEmptyInput(rifleSlot),
      aimWorldX: 6,
      aimWorldY: 0.5,
      primaryPressed: true,
    });
    expect(sim.player.inventory.countOf(ItemId.BasicAmmo)).toBe(2);
    for (let i = 0; i < 16; i++) {
      sim.tick(0.02, createEmptyInput(rifleSlot));
    }
    expect(sim.enemies.length).toBe(0);
    expect(sim.stats.enemiesKilled).toBe(1);

    // FragGrenade delayed blast damages enemy and player (friendlyFire)
    sim.enemies.length = 0;
    const grenSlot = findSlot(sim.player.inventory, ItemId.FragGrenade);
    sim.tick(0.6, createEmptyInput(grenSlot));
    const targetEnemy = addCharger(sim, 2.0, 0.5, 60);
    targetEnemy.attackTimer = 2.0;
    sim.player.invulnTimer = 0;
    const startHp = sim.player.hp;
    const explosions: ExplosionEvent[] = [];
    sim.onExplosion((ev) => explosions.push(ev));
    sim.tick(0.02, {
      ...createEmptyInput(grenSlot),
      aimWorldX: 1.5,
      aimWorldY: 0.5,
      primaryPressed: true,
    });
    expect(sim.grenades.length).toBe(1);
    sim.tick(1.05, createEmptyInput(grenSlot));
    expect(explosions.length).toBe(1);
    expect(sim.enemies.length).toBe(0);
    expect(sim.player.hp).toBe(startHp - Math.round(65 * 0.45));
  });

  it('runs Core Lv1 500 HP, 10s defense pulse, GameOver, and safe recovery', () => {
    const sim = new GameSimulation(42);
    const coreSlot = findSlot(sim.player.inventory, ItemId.CoreKit);
    sim.tick(0.02, {
      ...createEmptyInput(coreSlot),
      aimWorldX: 2.5,
      aimWorldY: 0.5,
      primaryPressed: true,
    });
    expect(sim.coreState?.maxHp).toBe(BALANCE.CORE_LV1_MAX_HP);
    expect(sim.coreState?.hp).toBe(500);

    const pulses: CorePulseEvent[] = [];
    sim.onCorePulse((ev) => pulses.push(ev));
    const nearEnemy = addCharger(sim, 4.5, 0.5, 45);
    sim.player.x = -8; // keep player away so enemy targets core
    sim.tick(BALANCE.CORE_PULSE_INTERVAL + 0.05, createEmptyInput());
    expect(pulses.length).toBe(1);
    expect(nearEnemy.hp).toBe(45 - BALANCE.CORE_PULSE_DAMAGE);

    // Core destroyed -> GameOver
    sim.coreState!.hp = 10;
    sim.enemies.length = 0;
    const hitter = addCharger(sim, 2.5, 1.55, 45);
    hitter.attackTimer = 0;
    for (let i = 0; i < 4 && sim.phase !== GamePhase.GameOver; i++) {
      sim.tick(0.35, createEmptyInput());
    }
    expect(sim.phase).toBe(GamePhase.GameOver);

    sim.recoverFromGameOver();
    expect(sim.phase).toBe(GamePhase.ActiveDefense);
    expect(sim.coreState?.hp).toBe(BALANCE.CORE_LV1_MAX_HP);
    expect(sim.enemies.length).toBe(0);
  });

  it('auto-supplies Turret from adjacent Chest and supports manual E reload & firing', () => {
    const sim = new GameSimulation(42);
    // 4단계부터 포탑은 전력이 필요하다: 테스트용 전력원(코어 보조 발전)을 둔다.
    sim.power.addNode({ id: 'test-core', kind: 'core', x: 0.5, y: 0.5, supplyWatts: 40 });
    sim.player.inventory.addItem(ItemId.TurretItem, 1);
    sim.player.inventory.addItem(ItemId.ChestItem, 1);
    sim.player.inventory.addItem(ItemId.BasicAmmo, 5);

    const tSlot = findSlot(sim.player.inventory, ItemId.TurretItem);
    sim.tick(0.02, { ...createEmptyInput(tSlot), aimWorldX: 2.5, aimWorldY: 0.5, primaryPressed: true });
    const cSlot = findSlot(sim.player.inventory, ItemId.ChestItem);
    sim.tick(0.02, { ...createEmptyInput(cSlot), aimWorldX: 2.5, aimWorldY: 2.5, primaryPressed: true }); // Chebyshev dist 2

    const chestInv = sim.chests.get(tileKey({ x: 2, y: 2, layer: 0 }));
    if (chestInv) {
      chestInv.addItem(ItemId.BasicAmmo, 10);
    } else {
      const inv = new Inventory(16);
      inv.addItem(ItemId.BasicAmmo, 10);
      sim.chests.set(tileKey({ x: 2, y: 2, layer: 0 }), inv);
    }

    // Place a weak enemy in turret range
    addCharger(sim, 5.5, 0.5, 15);
    for (let i = 0; i < 12; i++) {
      sim.tick(0.05, createEmptyInput());
    }
    const turret = sim.turrets.get(tileKey({ x: 2, y: 0, layer: 0 }))!;
    expect(turret.ammo).toBe(9);
    expect(sim.enemies.length).toBe(0);

    // Manual reload with E
    sim.tick(0.02, { ...createEmptyInput(), aimWorldX: 2.5, aimWorldY: 0.5, interactPressed: true });
    expect(turret.ammo).toBe(14);
    expect(sim.player.inventory.countOf(ItemId.BasicAmmo)).toBe(0);
  });

  it('keeps an idle settlement safe and dispatches a warned raid only from a nest in signal range', () => {
    const sim = new GameSimulation(777);
    const coreSlot = findSlot(sim.player.inventory, ItemId.CoreKit);
    const idle = createEmptyInput(coreSlot);
    const warnings: WaveWarningEvent[] = [];
    sim.onWaveWarningStarted((event) => warnings.push(event));

    for (let i = 0; i < 360; i++) sim.tick(1, idle);
    expect(sim.phase).toBe(GamePhase.BaseSelection);
    expect(sim.threat.timeUntilNextWave).toBe(300);
    expect(sim.enemies).toHaveLength(0);
    expect(warnings).toHaveLength(0);

    sim.tick(0, { ...idle, aimWorldX: 2.5, aimWorldY: 0.5, primaryPressed: true });
    expect(sim.phase).toBe(GamePhase.ActiveDefense);
    expect(sim.threat.timeUntilNextWave).toBe(0);

    for (let i = 0; i < 254; i++) sim.tick(1, idle);
    expect(warnings).toHaveLength(0);
    expect(sim.enemies).toHaveLength(0);
    sim.nests.length = 0;
    const nearby = sim.spawnNest('plains_nest', 'small', { x: 34, y: 0, layer: 0 }, []);
    const far = sim.spawnNest('plains_nest', 'small', { x: 80, y: 0, layer: 0 }, []);
    const core = sim.power.nodes.get(tileKey(sim.coreCoord!))!;
    sim.power.addNode({ id: 'fixture_load', kind: 'consumer', x: 4, y: 0, supplyWatts: 220, demandWatts: 220 });
    expect(sim.power.addLink(core.id, 'fixture_load', 'iron').ok).toBe(true);
    for (let i = 0; i < 100 && !warnings.length; i++) sim.tick(1, idle);
    expect(warnings).toHaveLength(1);
    expect(nearby.agitation).toBe(100);
    expect(far.agitation).toBe(0);
    expect(warnings[0].enemyCount).toBe(3);
    expect(sim.threat.timeUntilNextWave).toBe(45);

    for (let i = 0; i < 44; i++) sim.tick(1, idle);
    expect(sim.enemies).toHaveLength(0);
    sim.tick(1, idle);
    expect(sim.enemies.map((enemy) => enemy.kind)).toEqual(['charger', 'charger', 'charger']);
    expect(sim.threat.waveNumber).toBe(2);
    expect(nearby.signalCooldown).toBe(90);
  });

  it('triggers 45s wave warning, night 1.5x threat multiplier, tapering intervals, and triggerWaveSoon', () => {
    const transport = new LocalTransport(777);
    const sim = transport.getSimulation();

    expect(sim.threat.getIntervalForWave(1)).toBe(300);
    expect(sim.threat.getIntervalForWave(2)).toBe(255);
    expect(sim.threat.getIntervalForWave(3)).toBe(210);
    expect(sim.threat.getIntervalForWave(4)).toBe(170);
    expect(sim.threat.getIntervalForWave(5)).toBe(140);
    expect(sim.threat.getIntervalForWave(6)).toBe(120);
    expect(sim.threat.getIntervalForWave(12)).toBe(120);

    const coreSlot = findSlot(sim.player.inventory, ItemId.CoreKit);
    transport.sendInput({
      ...createEmptyInput(coreSlot),
      aimWorldX: 2.5,
      aimWorldY: 0.5,
      primaryPressed: true,
    });
    transport.tick(0.02);

    const daySim = new GameSimulation(777);
    daySim.threat.activate();
    const nightSim = new GameSimulation(777);
    nightSim.threat.activate();
    daySim.threat.tick(60, false);
    nightSim.threat.tick(60, true);
    expect(nightSim.threat.threatLevel).toBeCloseTo(daySim.threat.threatLevel * BALANCE.NIGHT_THREAT_MULTIPLIER, 3);

    const warnings: WaveWarningEvent[] = [];
    sim.onWaveWarningStarted((ev) => warnings.push(ev));
    transport.requestTriggerWaveSoon();
    expect(sim.threat.timeUntilNextWave).toBe(3);

    transport.tick(1, false);
    expect(warnings.length).toBe(1);
    expect(warnings[0].enemyCount).toBe(BALANCE.FIRST_WAVE_CHARGER_COUNT);
    expect(sim.threat.isWarningActive).toBe(true);

    transport.tick(2.5, false);
    expect(sim.enemies.length).toBe(BALANCE.FIRST_WAVE_CHARGER_COUNT);
  });

  it('handles Downed -> 50% DeathDropBag (tools/weapons preserved) -> Respawn -> bag pickup', () => {
    const sim = new GameSimulation(42);
    const coreSlot = findSlot(sim.player.inventory, ItemId.CoreKit);
    sim.tick(0.02, {
      ...createEmptyInput(coreSlot),
      aimWorldX: 4.5,
      aimWorldY: 0.5,
      primaryPressed: true,
    });
    sim.player.inventory.addItem(ItemId.StonePickaxe, 1);
    sim.player.inventory.addItem(ItemId.CopperSword, 1);
    sim.player.inventory.addItem(ItemId.Wood, 10);
    sim.player.x = -3.5;
    sim.player.y = 0.5;

    sim.damagePlayer(150);
    expect(sim.player.lifeState).toBe('downed');
    expect(sim.player.downedTimer).toBe(BALANCE.DOWNED_BLEEDOUT_SECONDS);

    sim.tick(BALANCE.DOWNED_BLEEDOUT_SECONDS + 0.1, createEmptyInput());
    expect(sim.player.lifeState).toBe('respawning');
    expect(sim.dropBags.length).toBe(1);
    expect(sim.player.inventory.countOf(ItemId.Wood)).toBe(5);
    expect(sim.player.inventory.countOf(ItemId.StonePickaxe)).toBe(1);
    expect(sim.player.inventory.countOf(ItemId.CopperSword)).toBe(1);

    sim.tick(BALANCE.RESPAWN_WAIT_SECONDS + 0.1, createEmptyInput());
    expect(sim.player.lifeState).toBe('alive');
    expect(sim.player.hp).toBe(BALANCE.PLAYER_MAX_HP);

    // Walk onto the death drop bag to recover dropped resources
    const bag = sim.dropBags[0];
    sim.player.x = bag.x;
    sim.player.y = bag.y;
    sim.tick(0.05, createEmptyInput());
    expect(sim.dropBags.length).toBe(0);
    expect(sim.player.inventory.countOf(ItemId.Wood)).toBe(10);
  });

  it('quick-swaps 10-slot x 2-set hotbar and reveals Fog of War as player explores', () => {
    const sim = new GameSimulation(42);
    expect(HOTBAR_SLOT_COUNT).toBe(10);
    expect(sim.player.activeHotbarSet).toBe(0);
    expect(sim.player.selectedHotbarSlot).toBe(0);

    sim.tick(0.02, { ...createEmptyInput(3), toggleHotbarSetPressed: true });
    expect(sim.player.activeHotbarSet).toBe(1);
    expect(sim.player.selectedHotbarSlot).toBe(10);

    sim.tick(0.02, { ...createEmptyInput(2), toggleHotbarSetPressed: false });
    expect(sim.player.selectedHotbarSlot).toBe(12);

    expect(sim.isWorldExplored(0, 0, 0)).toBe(true);
    expect(sim.isWorldExplored(80, 80, 0)).toBe(false);

    sim.player.x = 40;
    sim.player.y = 0;
    sim.tick(0.05, createEmptyInput());
    expect(sim.isWorldExplored(40, 0, 0)).toBe(true);
  });
});
