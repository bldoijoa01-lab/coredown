import { describe, expect, it } from 'vitest';
import { trapSpots, type ExpeditionSite } from '../src/core/simulation/expeditions';
import { caveRoomTiles, CAVE_ROOMS } from '../src/core/simulation/underground';
import { TileObjectType } from '../src/core';

describe('탐험 거리', () => {
  it('함정은 다시 생긴 원정지에만 있고 올 때마다 늘어난다', () => {
    const site: ExpeditionSite = { kind: 'den', x: 0, y: 0, born: 1, visit: 0 };
    const roll = (i: number) => (i % 7) / 7;
    expect(trapSpots(site, roll)).toEqual([]);
    expect(trapSpots({ ...site, visit: 2 }, roll)).toHaveLength(3);
    expect(trapSpots({ ...site, visit: 9 }, roll)).toHaveLength(5);
  });

  it('지하 방은 입구가 있고 가운데에 상자가 있다', () => {
    for (const room of CAVE_ROOMS) {
      const tiles = caveRoomTiles({ x: 100, y: 100 }, room);
      expect(tiles.filter((t) => t.object === TileObjectType.CargoCrate)).toHaveLength(1);
      expect(tiles.filter((t) => t.object === TileObjectType.StoneWall).length).toBe(24 - 3);
    }
  });
});
