import { describe, expect, it } from 'vitest';
import { GameSimulation, NEW_WORLD_LAYOUT, TileObjectType, TRUNK, createEmptyInput, createTileWithObject } from '../src/core';

/** 가운데 둘레를 비우고 그림대로 채운다. T는 나무, #는 바위. */
const scene = (rows: readonly string[]) => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT }), p = sim.player, ox = 200, oy = 200;
  for (let j = -8; j < 16; j++) for (let i = -8; i < 24; i++) sim.world.setTile({ x: ox + i, y: oy + j, layer: 0 }, createTileWithObject(0, 0, { T: TileObjectType.AlienTree, '#': TileObjectType.StoneWall }[rows[j]?.[i] ?? ' '] ?? TileObjectType.None));
  const walk = (x: number, y: number, moveX: number, moveY: number, seconds: number) => {
    Object.assign(p, { x: ox + x, y: oy + y });
    for (let t = 0; t < seconds; t += 0.05) { p.hp = p.maxHp; sim.tick(0.05, { ...createEmptyInput(), moveX, moveY, aimWorldX: p.x + 1, aimWorldY: p.y }); }
    return [p.x - ox, p.y - oy] as const;
  };
  return { sim, walk };
};

describe('나무 사이로 지나가기', () => {
  it('빽빽한 숲도 어느 쪽으로든 헤치고 지나간다', () => {
    const wood = Array.from({ length: 7 }, () => 'TTTTTTTT');
    expect(TRUNK.RADIUS + TRUNK.BODY).toBeLessThan(0.5);
    for (const start of [2.5, 3, 3.2, 3.5]) {
      expect(scene(wood).walk(-1, start, 1, 0, 6)[0], `가로 ${start}`).toBeGreaterThan(8.5);
      expect(scene(wood).walk(start, -1, 0, 1, 6)[1], `세로 ${start}`).toBeGreaterThan(7.5);
    }
  });

  it('밑동은 막고, 바위는 칸 전체를 막으며 모서리만 비켜 준다', () => {
    const { sim } = scene(['T#']), hits = (x: number, y: number) => sim['overlapsSolid'](200 + x, 200 + y, 0.32, 0);
    expect([hits(0.5, 0.5), hits(0.5, 0), hits(1.5, -0.2), hits(2.2, 0.5)]).toEqual([true, false, true, true]);
    const wall = ['  #', '  #', '  #', '  #', '  #'];
    expect(scene(wall).walk(1, 2.5, 1, 0, 2)[0]).toBeLessThan(1.7);
    // 끝에 조금 걸렸을 때만 돌아 나간다.
    expect(scene(wall).walk(1, -0.1, 1, 0, 2)[0]).toBeGreaterThan(3);
  });
});
