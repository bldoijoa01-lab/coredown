import { describe, expect, it } from 'vitest';
import { mapColor } from '../src/client/ui/worldMapView';
import { BiomeType, GroundType, TileObjectType } from '../src/core';

const tile = (object: TileObjectType, ground = GroundType.Grass, biome = BiomeType.LandingPlains) => ({ object, ground, biome });
const river = { flow: () => 2, grove: () => 'teal' as const };
const dry = { flow: () => -5, grove: () => 'teal' as const };
const N = TileObjectType.None;

describe('지도의 땅 색', () => {
  it('강, 나무, 바위, 건물, 광맥이 빈 풀밭과 다르게 보인다', () => {
    const grass = mapColor(tile(N), 3, 4, N, dry);
    const others = [
      mapColor(tile(N), 3, 4, N, river), mapColor(tile(TileObjectType.AlienTree), 3, 4, N, dry), mapColor(tile(TileObjectType.StoneWall), 3, 4, TileObjectType.StoneWall, dry),
      mapColor(tile(TileObjectType.Furnace), 3, 4, N, dry), mapColor(tile(TileObjectType.CopperOreWall), 3, 4, N, dry), mapColor(tile(TileObjectType.IronOreWall), 3, 4, N, dry),
    ];
    expect(new Set([grass, ...others]).size).toBe(7);
  });

  it('여러 칸 건물은 모든 칸이 건물 색이고, 강에 지은 건물도 물에 가리지 않는다', () => {
    const built = mapColor(tile(TileObjectType.Furnace), 3, 4, N, dry);
    expect(mapColor(tile(TileObjectType.BuildingPart), 4, 4, N, dry)).toBe(built);
    expect(mapColor(tile(TileObjectType.Furnace), 3, 4, N, river)).toBe(built);
  });

  it('풍경이 없는 예전 월드와 지하도 칠한다', () => {
    expect(mapColor(tile(N), 0, 0, N, null)).toBeGreaterThan(0);
    expect(mapColor(tile(TileObjectType.AlienTree), 0, 0, N, null)).toBeGreaterThan(0);
  });
});
