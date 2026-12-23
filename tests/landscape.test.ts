import { describe, expect, it } from 'vitest';
import { Landscape } from '../src/client/render/landscape';
import { BiomeType, TileObjectType, WorldMap } from '../src/core';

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

  it('큰 강은 착륙지 밖으로 끊기지 않고 이어지고, 화산에는 물 대신 굳은 용암 줄기만 있다', () => {
    for (const seed of [5, 77, 2026]) {
      const world = new WorldMap(seed, 256, 'crash_groves'), land = new Landscape(world);
      const biome = (x: number, y: number) => world.generator.generateTile(Math.floor(x), Math.floor(y), 0).biome;
      for (let y = -45; y <= 45; y++) expect(land.flow(land.riverAt(y), y)).toBeGreaterThan(0);
      let hot = 0;
      for (let y = -160; y <= 160; y += 5) for (let x = -160; x <= 160; x += 5) {
        if ([[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].some(([i, j]) => biome(x + i!, y + j!) !== BiomeType.VolcanicZone)) continue;
        hot++;
        expect(land.burnt(x, y)).toBe(true);
        expect(land.rock(x, y)).toBe('basalt');
      }
      expect(hot).toBeGreaterThan(20);
      // 물과 용암이 맞닿지 않도록 화산의 문턱에서는 끊긴다.
      for (let y = -150; y <= 150; y += 3) for (let x = -150; x < 150; x++) if (land.burnt(x, y) !== land.burnt(x + 1, y)) expect(Math.min(land.flow(x, y), land.flow(x + 1, y))).toBeLessThan(0);
    }
  });

  it('어느 쪽에서 걸어와도 같은 풍경이다', () => {
    const spots = Array.from({ length: 300 }, (_, i) => [(i * 37) % 300 - 150.3, (i * 53) % 280 - 140.7] as const);
    const look = (list: typeof spots) => { const land = new Landscape(new WorldMap(77, 256, 'crash_groves')); return new Map(list.map(([x, y]) => [`${x},${y}`, `${land.flow(x, y)} ${land.isFace(x, y)}`])); };
    const there = look(spots), back = look([...spots].reverse());
    for (const [at, seen] of there) expect(back.get(at)).toBe(seen);
  });

  it('강은 이동을 막지 않고, 물 위에 지은 건물 밑은 땅으로 남는다', () => {
    const world = new WorldMap(77, 256, 'crash_site'), land = new Landscape(world);
    const [x, y] = wet(land).find(([x, y]) => world.getTile({ x, y, layer: 0 }).object === TileObjectType.None)!, coord = { x, y, layer: 0 };
    expect(world.isSolid(coord)).toBe(false);
    world.setTile(coord, { ...world.getTile(coord), object: TileObjectType.WoodWall });
    expect(land.isWater(x + 0.5, y + 0.5)).toBe(false);
  });
});
