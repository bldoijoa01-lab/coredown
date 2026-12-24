import { NEW_WORLD_LAYOUT } from '../src/core';
import { FARM } from '../src/core/simulation/farming';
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

  it('plants a held seed, grows it and harvests once', () => {
    const sim = withPlanter();
    sim.player.inventory.addItem(ItemId.GrainSeed, 1);
    sim.tick(0.05, { ...idle(), interactPressed: true });
    expect(sim.planters.get('1,0,0')?.crop).toBe(ItemId.GrainSeed);
    expect(sim.player.inventory.countOf(ItemId.GrainSeed)).toBe(0);
    sim.planters.get('1,0,0')!.progress = 1;
    sim.tick(0.05, { ...idle(), interactPressed: true });
    // 씨앗은 숫자 키 칸으로 돌아오므로, 다시 심지 않게 빈 칸을 든다.
    sim.tick(0.05, { ...createEmptyInput(5), aimWorldX: 1.5, aimWorldY: 0.5, interactPressed: true });
    expect(sim.player.inventory.countOf(ItemId.Grain)).toBe(2);
    expect(sim.player.inventory.countOf(ItemId.GrainSeed)).toBe(1);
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

describe('밤 규칙의 텃밭', () => {
  it('grows on its own into the stock and feeds the team for the night', () => {
    const sim = new GameSimulation(42, 256, { worldLayout: NEW_WORLD_LAYOUT });
    sim['activateShipBase'](sim.player);
    const c = sim.coreCoord!, spot = { x: c.x, y: c.y + 4, layer: 0 };
    sim.world.setTile(spot, createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.Planter));
    sim['tickDefenseBuildings'](2);
    const planter = [...sim.planters.values()][0]!;
    expect(planter.crop).toBe(ItemId.GrainSeed);
    planter.progress = 0.999;
    sim['tickPlanters'](10, false);
    expect([sim.stock.get(ItemId.Grain), planter.progress]).toEqual([FARM.YIELD, 0]);
    const n = sim['nights']!;
    sim['serveNightMeal'](n);
    expect([n.meal, sim.stock.get(ItemId.Grain)]).toEqual([{ grain: true, mushroom: false }, FARM.YIELD - FARM.MEAL]);
  });
});
