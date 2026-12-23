import { describe, expect, it } from 'vitest';
import {
  GATHER, GameSimulation, ItemId, NEW_WORLD_LAYOUT, TileObjectType, applyStatePacket, buildStatePacket, createEmptyInput, createTileWithObject,
} from '../src/core';

const base = () => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  return sim;
};
const at = (sim: GameSimulation) => ({ x: Math.floor(sim.player.x) + 1, y: Math.floor(sim.player.y), layer: 0 });
const put = (sim: GameSimulation, object: TileObjectType) => {
  const t = at(sim), tile = sim.world.getTile(t);
  sim.world.setTile(t, createTileWithObject(tile.ground, tile.biome, object));
  return t;
};
const step = (sim: GameSimulation, seconds: number, first: Partial<ReturnType<typeof createEmptyInput>> = {}) => {
  const t = at(sim);
  for (let i = 0; i < Math.ceil(seconds * 20); i++) {
    sim.tick(0.05, { ...createEmptyInput(), aimWorldX: t.x + 0.5, aimWorldY: t.y + 0.5, selectedHotbarSlot: 9, ...(i === 0 ? first : {}) });
  }
};

describe('채집', () => {
  it('fills a gauge and takes the node', () => {
    const sim = base();
    const tree = put(sim, TileObjectType.AlienTree);
    const wood = sim.player.inventory.countOf(ItemId.Wood);
    step(sim, 0.5, { interactPressed: true });
    expect(sim.player.gather).toBeTruthy();
    expect(sim.gatherInfo(sim.player.gather!)!.items.map((i) => i.id)).toContain(ItemId.FineWood);
    step(sim, GATHER.MIN_SECONDS + 0.2);
    expect(sim.player.gather).toBeNull();
    expect(sim.world.getTile(tree).object).toBe(TileObjectType.None);
    expect(sim.player.inventory.countOf(ItemId.Wood)).toBeGreaterThan(wood);
  });

  it('stops when the player walks away', () => {
    const sim = base();
    const rock = put(sim, TileObjectType.StoneWall);
    step(sim, 0.2, { interactPressed: true });
    sim.player.x -= 1;
    step(sim, 3);
    expect(sim.player.gather).toBeNull();
    expect(sim.world.getTile(rock).object).toBe(TileObjectType.StoneWall);
  });

  it('leaves a carcass only for a kill by hand, and harvests it into the stock', () => {
    const sim = base();
    const foe = () => sim.spawnEnemy('tank', sim.player.x + 1, sim.player.y, 0, { modifiers: [], homeNestId: null, isNestGuard: true });
    sim['damageEnemy'](foe(), 9999, 0, 0, true);
    expect(sim.carcasses).toHaveLength(0);
    sim['damageEnemy'](foe(), 9999, 0, 0, true, undefined, true);
    expect(sim.carcasses).toHaveLength(1);
    const bone = sim.stock.get(ItemId.BigBone) ?? 0;
    step(sim, GATHER.CARCASS_SECONDS + 0.3, { interactPressed: true });
    expect(sim.carcasses).toHaveLength(0);
    expect(sim.stock.get(ItemId.BigBone)).toBe(bone + 1);
  });

  it('shares carcasses and the gauge with teammates', () => {
    const sim = base();
    sim['damageEnemy'](sim.spawnEnemy('charger', sim.player.x + 1, sim.player.y, 0, { modifiers: [], homeNestId: null, isNestGuard: true }), 9999, 0, 0, true, undefined, true);
    step(sim, 0.2, { interactPressed: true });
    const mirror = base();
    applyStatePacket(mirror, JSON.parse(JSON.stringify(buildStatePacket(sim, 1, sim.player.id))));
    expect(mirror.carcasses).toHaveLength(1);
    expect(mirror.getPlayer(sim.player.id)?.gather?.carcass).toBe(sim.carcasses[0]!.id);
  });
});
