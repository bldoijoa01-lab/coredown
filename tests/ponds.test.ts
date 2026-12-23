import { describe, expect, it } from 'vitest';
import { findPond } from '../src/client/render/ponds';
import { GroundType, TileObjectType, WorldMap, createTileWithObject, type WorldChunk } from '../src/core';

const RANGE = 5;
function search(world: WorldMap) {
  const chunks = new Map<string, WorldChunk>();
  const original = (chunkX: number, chunkY: number) => {
    const key = `${chunkX},${chunkY}`;
    if (!chunks.has(key)) chunks.set(key, world.generator.generateChunk({ chunkX, chunkY, layer: 0 }));
    return chunks.get(key)!;
  };
  const found = [];
  for (let y = -RANGE; y <= RANGE; y++) for (let x = -RANGE; x <= RANGE; x++) { const pond = findPond(world, x, y, original); if (pond) found.push(pond); }
  return found;
}

describe('연못', () => {
  it('빈 풀밭에만 있고 착륙지에서 떨어져 있다', () => {
    const world = new WorldMap(1234), ponds = search(world);
    expect(ponds.length).toBeGreaterThan(0);
    for (const { x, y } of ponds) {
      const tile = world.getTile({ x: Math.floor(x), y: Math.floor(y), layer: 0 });
      expect(tile.ground).toBe(GroundType.Grass);
      expect(tile.object).toBe(TileObjectType.None);
      expect(Math.hypot(x, y)).toBeGreaterThanOrEqual(13);
    }
  });

  it('땅이 바뀌어도 자리가 그대로다', () => {
    const world = new WorldMap(1234), before = search(world);
    const { x, y } = before[0]!, at = { x: Math.floor(x), y: Math.floor(y), layer: 0 }, tile = world.getTile(at);
    world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.StoneWallBuilt));
    expect(search(world)).toEqual(before);
  });
});
