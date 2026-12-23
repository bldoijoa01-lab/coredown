import './classicRules';
import { describe, expect, it } from 'vitest';
import {
  BiomeType,
  CHUNK_SIZE,
  CraftResult,
  GamePhase,
  GameSimulation,
  GroundType,
  HOTBAR_SLOT_COUNT,
  Inventory,
  ItemId,
  LocalTransport,
  TileObjectType,
  WorldMap,
  createEmptyInput,
  createTileWithObject,
  floorMod,
  tileDistance,
  tileEquals,
  tileToChunk,
  type TileDelta,
} from '../src/core';

function findSlot(inv: Inventory, id: ItemId): number {
  for (let i = 0; i < inv.slotCount; i++) {
    if (inv.getSlot(i).id === id) {
      return i;
    }
  }
  throw new Error(`Item not found in inventory: ${id}`);
}

describe('Coredown Core', () => {
  it('computes TileCoord and ChunkCoord floor math across negative coordinates and layers', () => {
    const cc = tileToChunk({ x: -1, y: -17, layer: 0 }, CHUNK_SIZE);
    expect(cc).toEqual({ chunkX: -1, chunkY: -2, layer: 0 });
    expect(floorMod(-1, 16)).toBe(15);
    expect(floorMod(-17, 16)).toBe(15);
    expect(tileDistance({ x: 3, y: 4, layer: 0 }, { x: 0, y: 0, layer: 0 })).toBeCloseTo(5, 3);
    expect(tileEquals({ x: 3, y: 4, layer: 0 }, { x: 3, y: 4, layer: -1 })).toBe(false);
  });

  it('generates deterministic seeded worlds with clear spawn and starter landmarks', () => {
    const w1 = new WorldMap(42);
    const w2 = new WorldMap(42);
    const w3 = new WorldMap(99);

    for (let y = -16; y <= 16; y++) {
      for (let x = -16; x <= 16; x++) {
        const t1 = w1.getTile({ x, y, layer: 0 });
        const t2 = w2.getTile({ x, y, layer: 0 });
        expect(t1.ground).toBe(t2.ground);
        expect(t1.biome).toBe(t2.biome);
        expect(t1.object).toBe(t2.object);
      }
    }

    for (let y = -6; y <= 6; y++) {
      for (let x = -6; x <= 6; x++) {
        if (x * x + y * y <= 49) {
          const spawnTile = w1.getTile({ x, y, layer: 0 });
          if ((x === 4 && y === 2) || (x === -4 && y === -2)) {
            expect(spawnTile.object).toBe(TileObjectType.Torch);
            expect(w1.isSolid({ x, y, layer: 0 })).toBe(false);
          } else if (x * x + y * y <= 4) {
            expect(spawnTile.object).toBe(TileObjectType.None);
          } else {
            // 착륙 지점 곁에는 추락한 함선과 화물 상자만 있다.
            expect([TileObjectType.None, TileObjectType.ShipWreck, TileObjectType.WreckHull, TileObjectType.CargoCrate]).toContain(spawnTile.object);
          }
          if (spawnTile.object === TileObjectType.None && x * x + y * y <= 4) expect(spawnTile.ground).toBe(GroundType.Grass);
        }
      }
    }

    let anyDiff = false;
    for (let y = -35; y <= 35 && !anyDiff; y++) {
      for (let x = -35; x <= 35 && !anyDiff; x++) {
        const a = w1.getTile({ x, y, layer: 0 });
        const b = w3.getTile({ x, y, layer: 0 });
        if (a.object !== b.object || a.ground !== b.ground) {
          anyDiff = true;
        }
      }
    }
    expect(anyDiff).toBe(true);

    expect(w1.getTile({ x: 8, y: 1, layer: 0 }).object).toBe(TileObjectType.AlienTree);
    expect(w1.getTile({ x: 7, y: -2, layer: 0 }).object).toBe(TileObjectType.AlienGrass);
    expect(w1.getTile({ x: 10, y: 4, layer: 0 }).object).toBe(TileObjectType.StoneWall);
    expect(w1.getTile({ x: 12, y: -6, layer: 0 }).object).toBe(TileObjectType.CopperOreWall);
  });

  it('lays out concentric biomes from LandingPlains to outer Volcanic/DeepRocks rings', () => {
    const world = new WorldMap(12345, 256);
    let sawShallow = false;
    let sawVolcanic = false;
    let sawDeep = false;

    for (let y = -180; y <= 180; y += 6) {
      for (let x = -180; x <= 180; x += 6) {
        const b = world.getTile({ x, y, layer: 0 }).biome;
        if (b === BiomeType.ShallowRocks) sawShallow = true;
        if (b === BiomeType.VolcanicZone) sawVolcanic = true;
        if (b === BiomeType.DeepRocks) sawDeep = true;
      }
    }

    expect(world.getTile({ x: 0, y: 0, layer: 0 }).biome).toBe(BiomeType.LandingPlains);
    expect(sawShallow).toBe(true);
    expect(sawVolcanic).toBe(true);
    expect(sawDeep).toBe(true);
  });

  it('isolates tiles across (x, y, layer) for future multi-layer expansion', () => {
    const world = new WorldMap(77);
    const surface = { x: 0, y: 0, layer: 0 };
    const underground = { x: 0, y: 0, layer: -1 };

    expect(world.getTile(surface).biome).toBe(BiomeType.LandingPlains);
    expect(world.getTile(underground).biome).toBe(BiomeType.DeepRocks);
    expect(world.getTile(underground).ground).toBe(GroundType.RockFloor);

    const mod = world.getTile(surface);
    mod.object = TileObjectType.WoodWall;
    world.setTile(surface, mod);

    expect(world.getTile(surface).object).toBe(TileObjectType.WoodWall);
    expect(world.getTile(underground).object).not.toBe(TileObjectType.WoodWall);
  });

  it('emits TileDelta events without spamming during tree regrowth countdown', () => {
    const world = new WorldMap(42);
    const deltas: TileDelta[] = [];
    world.onTileChanged((d) => deltas.push(d));

    const tc = { x: 8, y: 1, layer: 0 };
    const tree = world.getTile(tc);
    expect(tree.object).toBe(TileObjectType.AlienTree);

    tree.object = TileObjectType.None;
    tree.objectHp = 0;
    tree.objectMaxHp = 0;
    tree.regrowObject = TileObjectType.AlienTree;
    tree.regrowTimer = 5;
    world.setTile(tc, tree);

    expect(deltas.length).toBe(1);
    expect(world.regrowingCount).toBe(1);

    world.tickRegrowth(2);
    expect(deltas.length).toBe(1);
    expect(world.getTile(tc).object).toBe(TileObjectType.None);

    world.tickRegrowth(3.5);
    expect(deltas.length).toBe(2);
    expect(world.getTile(tc).object).toBe(TileObjectType.AlienTree);
    expect(world.regrowingCount).toBe(0);
  });

  it('normalizes 8-dir movement, slides along walls, and blocks lava', () => {
    const sim = new GameSimulation(42);
    const startX = sim.player.x;
    const startY = sim.player.y;
    sim.tick(0.1, { ...createEmptyInput(), moveX: 1, moveY: 1, aimWorldX: 5, aimWorldY: 5 });
    const dist = Math.hypot(sim.player.x - startX, sim.player.y - startY);
    expect(dist).toBeCloseTo(sim.player.moveSpeed * 0.1, 2);

    for (let wy = 0; wy <= 4; wy++) {
      sim.world.setTile(
        { x: 3, y: wy, layer: 0 },
        createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.StoneWall),
      );
    }
    sim.player.x = 2.4;
    sim.player.y = 0.5;
    for (let i = 0; i < 20; i++) {
      sim.tick(0.05, { ...createEmptyInput(), moveX: 1, moveY: 0.5 });
    }
    expect(sim.player.x).toBeLessThanOrEqual(3 - sim.player.radius + 0.01);
    expect(sim.player.y).toBeGreaterThan(1.0);

    sim.world.setTile(
      { x: -3, y: 0, layer: 0 },
      createTileWithObject(GroundType.Lava, BiomeType.VolcanicZone, TileObjectType.None),
    );
    sim.player.x = -1.5;
    sim.player.y = 0.5;
    for (let i = 0; i < 20; i++) {
      sim.tick(0.05, { ...createEmptyInput(), moveX: -1 });
    }
    expect(sim.player.x).toBeGreaterThanOrEqual(-2 + sim.player.radius - 0.01);
  });

  it('handles dash burst, cooldown gating, and 360-degree aim angle', () => {
    const sim = new GameSimulation(42);
    const startX = sim.player.x;
    sim.tick(0.05, { ...createEmptyInput(), moveX: 1, dashPressed: true });
    expect(sim.player.isDashing).toBe(true);
    expect(sim.player.x - startX).toBeGreaterThan(sim.player.moveSpeed * 0.05 * 2);

    sim.tick(0.2, { ...createEmptyInput(), moveX: 1, dashPressed: true });
    expect(sim.player.isDashing).toBe(false);

    sim.tick(1.0, createEmptyInput());
    sim.tick(0.02, { ...createEmptyInput(), moveX: -1, dashPressed: true });
    expect(sim.player.isDashing).toBe(true);

    sim.tick(0.01, { ...createEmptyInput(), aimWorldX: sim.player.x, aimWorldY: sim.player.y + 5 });
    expect(sim.player.aimAngleRad).toBeCloseTo(Math.PI / 2, 2);
  });

  it('enforces gathering drops, tree regrowth scheduling, and tool tier gating', () => {
    const sim = new GameSimulation(42);
    sim.world.setTile(
      { x: 2, y: 0, layer: 0 },
      createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.AlienGrass),
    );
    sim.world.setTile(
      { x: 2, y: 1, layer: 0 },
      createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.AlienTree),
    );
    sim.world.setTile(
      { x: 2, y: -1, layer: 0 },
      createTileWithObject(GroundType.Dirt, BiomeType.ShallowRocks, TileObjectType.CopperOreWall),
    );
    sim.world.setTile(
      { x: 1, y: -2, layer: 0 },
      createTileWithObject(GroundType.RockFloor, BiomeType.DeepRocks, TileObjectType.IronOreWall),
    );

    sim.tick(0.02, {
      ...createEmptyInput(1),
      aimWorldX: 2.5,
      aimWorldY: 0.5,
      primaryPressed: true,
    });
    expect(sim.player.inventory.countOf(ItemId.Fiber)).toBe(2);

    for (let i = 0; i < 3; i++) {
      sim.tick(0.35, {
        ...createEmptyInput(1),
        aimWorldX: 2.5,
        aimWorldY: 1.5,
        primaryHeld: true,
      });
    }
    expect(sim.player.inventory.countOf(ItemId.Wood)).toBe(3);
    expect(sim.world.getTile({ x: 2, y: 1, layer: 0 }).regrowTimer).toBeGreaterThan(0);

    const toasts: string[] = [];
    sim.onToast((m) => toasts.push(m));
    sim.tick(0.35, {
      ...createEmptyInput(1),
      aimWorldX: 2.5,
      aimWorldY: -0.5,
      primaryHeld: true,
    });
    expect(sim.player.inventory.countOf(ItemId.CopperOre)).toBe(0);
    expect(toasts.length).toBeGreaterThan(0);

    sim.player.inventory.addItem(ItemId.StonePickaxe, 1);
    const stoneSlot = findSlot(sim.player.inventory, ItemId.StonePickaxe);
    for (let i = 0; i < 3; i++) {
      sim.tick(0.35, {
        ...createEmptyInput(stoneSlot),
        aimWorldX: 2.5,
        aimWorldY: -0.5,
        primaryHeld: true,
      });
    }
    expect(sim.player.inventory.countOf(ItemId.CopperOre)).toBe(2);

    sim.tick(0.35, {
      ...createEmptyInput(stoneSlot),
      aimWorldX: 1.5,
      aimWorldY: -1.5,
      primaryHeld: true,
    });
    expect(sim.player.inventory.countOf(ItemId.IronOre)).toBe(0);

    sim.player.inventory.addItem(ItemId.CopperPickaxe, 1);
    const copperSlot = findSlot(sim.player.inventory, ItemId.CopperPickaxe);
    for (let i = 0; i < 3; i++) {
      sim.tick(0.35, {
        ...createEmptyInput(copperSlot),
        aimWorldX: 1.5,
        aimWorldY: -1.5,
        primaryHeld: true,
      });
    }
    expect(sim.player.inventory.countOf(ItemId.IronOre)).toBe(2);
  });

  it('supports inventory stacking, capacity overflow, and swapSlots', () => {
    const inv = new Inventory(2);
    expect(inv.addItem(ItemId.Wood, 150)).toBe(0);
    expect(inv.addItem(ItemId.Wood, 60)).toBe(12);
    expect(inv.canFit(ItemId.Stone, 1)).toBe(false);
    expect(inv.removeItem(ItemId.Wood, 99)).toBe(true);
    expect(inv.countOf(ItemId.Wood)).toBe(99);

    inv.addItem(ItemId.Stone, 5);
    inv.swapSlots(0, 1);
    expect(inv.getSlot(0).id).toBe(ItemId.Stone);
    expect(inv.getSlot(1).id).toBe(ItemId.Wood);
  });

  it('separates hand-craftable basics from workbench-required recipes', () => {
    const sim = new GameSimulation(42);
    sim.player.inventory.addItem(ItemId.Wood, 20);
    sim.player.inventory.addItem(ItemId.Fiber, 5);
    sim.player.inventory.addItem(ItemId.Stone, 6);
    sim.player.inventory.addItem(ItemId.CopperIngot, 4);

    expect(sim.tryCraft('stone_pickaxe')).toBe(CraftResult.Success);
    expect(sim.tryCraft('wood_wall')).toBe(CraftResult.Success);
    expect(sim.tryCraft('stone_wall')).toBe(CraftResult.Success);
    expect(sim.tryCraft('workbench')).toBe(CraftResult.Success);
    expect(sim.tryCraft('chest')).toBe(CraftResult.Success);
    expect(sim.tryCraft('copper_pickaxe')).toBe(CraftResult.RequiresWorkbench);

    let wbSlot = findSlot(sim.player.inventory, ItemId.WorkbenchItem);
    if (wbSlot >= HOTBAR_SLOT_COUNT) {
      sim.player.inventory.swapSlots(wbSlot, 7);
      wbSlot = 7;
    }
    sim.tick(0.02, {
      ...createEmptyInput(wbSlot),
      aimWorldX: 2.5,
      aimWorldY: 0.5,
      primaryPressed: true,
    });
    expect(sim.world.getTile({ x: 2, y: 0, layer: 0 }).object).toBe(TileObjectType.Workbench);
    expect(sim.isNearWorkbench()).toBe(true);
    expect(sim.tryCraft('copper_pickaxe')).toBe(CraftResult.Success);
  });

  it('handles chest open, transfer, auto-close, non-empty guard, and refund on dismantle', () => {
    const sim = new GameSimulation(42);
    sim.player.inventory.addItem(ItemId.ChestItem, 1);
    sim.player.inventory.addItem(ItemId.Wood, 10);
    const chestSlot = findSlot(sim.player.inventory, ItemId.ChestItem);

    sim.tick(0.02, {
      ...createEmptyInput(chestSlot),
      aimWorldX: 2.5,
      aimWorldY: 0.5,
      primaryPressed: true,
    });
    expect(sim.world.getTile({ x: 2, y: 0, layer: 0 }).object).toBe(TileObjectType.Chest);

    sim.tick(0.02, { ...createEmptyInput(), aimWorldX: 2.5, aimWorldY: 0.5, interactPressed: true });
    expect(sim.openChestCoord).toEqual({ x: 2, y: 0, layer: 0 });

    const woodSlot = findSlot(sim.player.inventory, ItemId.Wood);
    expect(sim.tryTransferPlayerToChest(woodSlot)).toBe(10);
    expect(sim.getOpenChestInventory()?.countOf(ItemId.Wood)).toBe(10);

    for (let i = 0; i < 6; i++) {
      sim.tick(0.35, { ...createEmptyInput(7), aimWorldX: 2.5, aimWorldY: 0.5, primaryHeld: true });
    }
    expect(sim.world.getTile({ x: 2, y: 0, layer: 0 }).object).toBe(TileObjectType.Chest);

    sim.player.x = -5;
    sim.tick(0.05, createEmptyInput());
    expect(sim.openChestCoord).toBeNull();

    sim.player.x = 0.5;
    sim.tick(0.02, { ...createEmptyInput(), aimWorldX: 2.5, aimWorldY: 0.5, interactPressed: true });
    expect(sim.tryTransferChestToPlayer(0)).toBe(10);
    for (let i = 0; i < 4; i++) {
      sim.tick(0.35, { ...createEmptyInput(7), aimWorldX: 2.5, aimWorldY: 0.5, primaryHeld: true });
    }
    expect(sim.world.getTile({ x: 2, y: 0, layer: 0 }).object).toBe(TileObjectType.None);
    expect(sim.player.inventory.countOf(ItemId.ChestItem)).toBe(1);
  });

  it('completes the full Stage 1 loop and keeps an idle core below raid range', () => {
    const transport = new LocalTransport(2026);
    const sim = transport.getSimulation();
    expect(sim.phase).toBe(GamePhase.BaseSelection);
    expect(sim.threat.isActive).toBe(false);

    sim.player.inventory.addItem(ItemId.Wood, 20);
    sim.player.inventory.addItem(ItemId.Fiber, 6);
    sim.player.inventory.addItem(ItemId.Stone, 8);

    expect(transport.requestCraft('stone_pickaxe')).toBe(CraftResult.Success);
    expect(transport.requestCraft('workbench')).toBe(CraftResult.Success);
    expect(transport.requestCraft('chest')).toBe(CraftResult.Success);
    expect(transport.requestCraft('wood_wall')).toBe(CraftResult.Success);

    const wallSlot = findSlot(sim.player.inventory, ItemId.WoodWallItem);
    transport.sendInput({ ...createEmptyInput(wallSlot), aimWorldX: 2.5, aimWorldY: 1.5, primaryPressed: true });
    transport.tick(0.02);
    expect(sim.world.getTile({ x: 2, y: 1, layer: 0 }).object).toBe(TileObjectType.WoodWall);

    let corePlacedCount = 0;
    let waveReached = 0;
    sim.onCorePlaced(() => {
      corePlacedCount += 1;
    });
    sim.onWaveTimerReached((w) => {
      waveReached = w;
    });

    const coreSlot = findSlot(sim.player.inventory, ItemId.CoreKit);
    transport.sendInput({ ...createEmptyInput(coreSlot), aimWorldX: -2.5, aimWorldY: 0.5, primaryPressed: true });
    transport.tick(0.02);

    expect(corePlacedCount).toBe(1);
    expect(sim.phase).toBe(GamePhase.ActiveDefense);
    expect(sim.threat.isActive).toBe(true);
    expect(sim.threat.timeUntilNextWave).toBe(0);

    transport.tick(301);
    expect(waveReached).toBe(0);
    expect(sim.threat.waveNumber).toBe(1);
    expect(sim.threat.signalCircles[0]?.radius).toBeGreaterThanOrEqual(14);
    expect(sim.threat.timeUntilNextWave).toBe(0);

    const fresh = transport.resetSeed(999);
    expect(fresh.world.seed).toBe(999);
    expect(fresh.phase).toBe(GamePhase.BaseSelection);
  });

  it('allows hand-crafting, placing (non-solid), and dismantling Torch for refund', () => {
    const sim = new GameSimulation(42);
    sim.player.inventory.addItem(ItemId.Wood, 1);
    sim.player.inventory.addItem(ItemId.Fiber, 1);

    expect(sim.tryCraft('torch')).toBe(CraftResult.Success);
    expect(sim.player.inventory.countOf(ItemId.TorchItem)).toBe(3);

    const torchSlot = findSlot(sim.player.inventory, ItemId.TorchItem);
    sim.tick(0.02, {
      ...createEmptyInput(torchSlot),
      aimWorldX: 2.5,
      aimWorldY: 0.5,
      primaryPressed: true,
    });
    const tc = { x: 2, y: 0, layer: 0 };
    expect(sim.world.getTile(tc).object).toBe(TileObjectType.Torch);
    expect(sim.world.isSolid(tc)).toBe(false);

    // Player walks freely right across the Torch tile
    sim.player.x = 1.5;
    sim.player.y = 0.5;
    for (let i = 0; i < 12; i++) {
      sim.tick(0.05, { ...createEmptyInput(7), moveX: 1 });
    }
    expect(sim.player.x).toBeGreaterThan(2.5);

    // Dismantle torch barehanded refunds 1 TorchItem
    sim.player.x = 0.5;
    for (let i = 0; i < 3; i++) {
      sim.tick(0.35, { ...createEmptyInput(7), aimWorldX: 2.5, aimWorldY: 0.5, primaryHeld: true });
    }
    expect(sim.world.getTile(tc).object).toBe(TileObjectType.None);
    expect(sim.player.inventory.countOf(ItemId.TorchItem)).toBe(3);
  });
});
