import { describe, expect, it } from 'vitest';
import { BALANCE, BiomeType, GameSimulation, GroundType, ItemId, TileObjectType, createEmptyInput,
  createTileWithObject, deserializeSimulation, serializeSimulation, tileKey } from '../src/core';

const wreck = { x: 1, y: 0, layer: 0 };
function fixture() {
  const sim = new GameSimulation(707, 256, { localPlayerId: 'host' });
  sim.world.setTile({ x: 0, y: 0, layer: 0 }, createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.None));
  sim.world.setTile(wreck, createTileWithObject(GroundType.Dirt, BiomeType.LandingPlains, TileObjectType.SurveyedWreck));
  sim.player.x = .5;
  sim.player.y = .5;
  return sim;
}
function interact(sim: GameSimulation, id?: ItemId, count = 0) {
  sim.player.inventory.setSlot(sim.player.selectedHotbarSlot, id === undefined ? { id: ItemId.None, count: 0 } : { id, count });
  sim.tick(1 / 60, { ...createEmptyInput(sim.player.selectedHotbarSlot), interactPressed: true, aimWorldX: 1.5, aimWorldY: .5 });
}
const object = (sim: GameSimulation) => sim.world.getTile(wreck).object;
const snapshot = (sim: GameSimulation) => serializeSimulation(sim, { worldId: 'f', worldName: '함선', reason: 'manual' });

describe('ship restoration stage 1', () => {
  it('takes only what is needed, keeps partial progress across saves, then opens ship storage', () => {
    let sim = fixture();
    interact(sim, ItemId.Wood, 10);
    expect(sim.shipContributions.get(ItemId.Wood)).toBe(10);
    expect(sim.player.inventory.countOf(ItemId.Wood)).toBe(0);
    expect(object(sim)).toBe(TileObjectType.SurveyedWreck);

    sim = deserializeSimulation(snapshot(sim), 'host');
    expect(sim.shipContributions.get(ItemId.Wood)).toBe(10);

    interact(sim, ItemId.Wood, 50);
    expect(sim.player.inventory.countOf(ItemId.Wood)).toBe(50 - (BALANCE.SHIP_POWER_WOOD - 10));
    sim.player.inventory.removeItem(ItemId.Wood, sim.player.inventory.countOf(ItemId.Wood));
    interact(sim, ItemId.Stone, BALANCE.SHIP_POWER_STONE);
    interact(sim, ItemId.CopperOre, BALANCE.SHIP_POWER_COPPER_ORE);
    expect(object(sim)).toBe(TileObjectType.RestoredWreck);
    expect(sim.player.openChestCoord).toBeNull();

    interact(sim);
    expect(sim.player.openChestCoord).toEqual(wreck);
    sim.player.inventory.setSlot(1, { id: ItemId.IronOre, count: 5 });
    expect(sim.tryTransferPlayerToChest(1)).toBe(5);

    sim = deserializeSimulation(snapshot(sim), 'host');
    expect(object(sim)).toBe(TileObjectType.RestoredWreck);
    expect(sim.chests.get(tileKey(wreck))?.countOf(ItemId.IronOre)).toBe(5);
  });

  it('consumes nothing when the held item is not needed', () => {
    const sim = fixture();
    interact(sim, ItemId.IronOre, 7);
    expect(sim.player.inventory.countOf(ItemId.IronOre)).toBe(7);
    expect(sim.shipContributions.size).toBe(0);
  });
});
