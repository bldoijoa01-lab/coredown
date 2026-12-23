import { describe, expect, it } from 'vitest';
import { Landscape } from '../src/client/render/landscape';
import { TileObjectType, WorldMap } from '../src/core';

const wet = (land: Landscape): [number, number][] => {
  const out: [number, number][] = [];
  for (let y = -20; y <= 20; y++) for (let x = -20; x <= 20; x++) if (land.isWater(x + 0.5, y + 0.5)) out.push([x, y]);
  return out;
};

describe('착륙지 풍경', () => {
  for (const seed of [1, 77, 2026]) {
    it(`시드 ${seed}: 강은 착륙 자리와 함선을 비켜 흐르고, 같은 시드면 같은 자리다`, () => {
      const land = new Landscape(new WorldMap(seed, 256, 'crash_site')), river = wet(land);
      expect(river.length).toBeGreaterThan(40);
      expect(river.filter(([x, y]) => Math.abs(x) <= 3 && y >= -6 && y <= 3)).toEqual([]);
      expect(wet(new Landscape(new WorldMap(seed, 256, 'crash_site')))).toEqual(river);
    });
  }

  it('강은 이동을 막지 않고, 물 위에 지은 건물 밑은 땅으로 남는다', () => {
    const world = new WorldMap(77, 256, 'crash_site'), land = new Landscape(world);
    const [x, y] = wet(land).find(([x, y]) => world.getTile({ x, y, layer: 0 }).object === TileObjectType.None)!, coord = { x, y, layer: 0 };
    expect(world.isSolid(coord)).toBe(false);
    world.setTile(coord, { ...world.getTile(coord), object: TileObjectType.WoodWall });
    expect(land.isWater(x + 0.5, y + 0.5)).toBe(false);
  });
});
