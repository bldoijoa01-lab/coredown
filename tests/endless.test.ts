import { describe, expect, it } from 'vitest';
import { BiomeType, TileObjectType, WorldMap } from '../src/core';

describe('끝없는 세계', () => {
  it('예전에 끝나던 자리 너머로 땅이 이어지고 여러 지대가 나온다', () => {
    const world = new WorldMap(7, 256, 'crash_groves'), seen = new Set<BiomeType>();
    let open = 0, all = 0;
    for (let x = 300; x < 5300; x += 7) for (let y = -60; y <= 60; y += 20) {
      const at = { x, y, layer: 0 }, tile = world.getTile(at);
      expect(world.isInBounds(at)).toBe(true);
      seen.add(tile.biome); all++; if (!world.isSolid(at)) open++;
    }
    expect([...seen].sort()).toEqual([BiomeType.ShallowRocks, BiomeType.GlowingForest, BiomeType.VolcanicZone, BiomeType.DeepRocks]);
    expect(open / all).toBeGreaterThan(0.5);
    expect(world.isInBounds({ x: NaN, y: 0, layer: 0 })).toBe(false);
    expect(world.isInBounds({ x: 1e9, y: 0, layer: 0 })).toBe(false);
  });

  it('오래 걸어 잊은 땅도 바꾼 것은 남고, 손대지 않은 곳은 똑같이 다시 만들어진다', () => {
    const world = new WorldMap(11, 256, 'crash_groves'), mine = { x: 400, y: 3, layer: 0 }, wild = [...Array(64).keys()].map((k) => ({ x: 640 + k, y: 9, layer: 0 }));
    world.setTile(mine, { ...world.getTile(mine), object: TileObjectType.Torch });
    const before = wild.map((at) => world.getTile(at));
    for (let k = 0; k < 4000; k++) world.getTile({ x: 1000 + k * 16, y: 0, layer: 0 });
    expect([...world.getLoadedChunks()].length).toBeLessThanOrEqual(1601);
    expect(world.getTile(mine).object).toBe(TileObjectType.Torch);
    expect(wild.map((at) => world.getTile(at))).toEqual(before);
  });
});
