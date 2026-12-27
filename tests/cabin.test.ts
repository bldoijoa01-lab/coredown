import { describe, expect, it } from 'vitest';
import { CABIN, CABIN_THINGS, CARS, GameSimulation, ItemId, NEW_WORLD_LAYOUT, TileObjectType, cabinPart, createEmptyInput } from '../src/core';
import { cabinWords } from '../src/client/ui/cabinTalk';

/** 통로에서 걸어서 닿는 칸. */
function walkable(): Set<string> {
  const seen = new Set<string>(), todo: [number, number][] = [[CABIN.START.x, 0]];
  while (todo.length) {
    const [x, dy] = todo.pop()!, key = `${x},${dy}`, what = cabinPart(x, dy)?.what;
    if (seen.has(key) || (what !== 'floor' && what !== 'door')) continue;
    seen.add(key);
    todo.push([x + 1, dy], [x - 1, dy], [x, dy + 1], [x, dy - 1]);
  }
  return seen;
}

describe('구조선', () => {
  it('다섯 칸을 모두 걸어서 오가고, 말을 걸 것과 장비함마다 곁에 설 자리가 있다', () => {
    const seen = walkable(), xs = [...seen].map((k) => Number(k.split(',')[0]));
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([CARS[0].from, CARS[CARS.length - 1]!.to]);
    const beside = (x: number, dy: number): boolean => [...seen].some((k) => { const [i, j] = k.split(',').map(Number); return Math.hypot(i! - x, j! - dy) <= 2; });
    for (const t of CABIN_THINGS) { expect(beside(t.x, t.dy), t.id).toBe(true); expect(cabinPart(t.x, t.dy), t.id).toEqual({ what: 'thing', kind: t.id }); }
    for (const x of CABIN.LOCKERS) expect(seen.has(`${x},${2 - CABIN.HALF_H}`)).toBe(true);
  });

  it('모든 것에 들을 말이 있다', () => {
    for (const t of CABIN_THINGS) { const words = cabinWords(t.id); expect(words?.again, t.id).toBeTruthy(); if (t.gift && !words!.lines.length) expect(words!.take, t.id).toBeTruthy(); }
  });

  it('실제로 걸어 문을 지나가고, 빵은 모자란 만큼만 받는다', () => {
    const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT }), p = sim.player;
    expect(sim.enterTraining()).toBe(true);
    const press = (x: number, y: number, extra: object = {}): void => sim.tickMultiplayer(0.05, new Map([[p.id, { ...createEmptyInput(0), aimWorldX: x, aimWorldY: y, ...extra }]]));
    for (let t = 0; t < 200 && p.x < 11.5; t++) press(p.x + 1, p.y, { moveX: 1 });
    expect(p.x).toBeGreaterThan(11);
    expect(sim.world.getTile({ x: 6, y: CABIN.y, layer: p.layer }).object).toBe(TileObjectType.CabinDoor);
    const cook = CABIN_THINGS.find((t) => t.id === 'bori')!;
    for (let k = 0; k < 3; k++) { press(cook.x + 0.5, CABIN.y + cook.dy + 0.5, { interactPressed: true }); press(p.x, p.y); }
    expect(p.inventory.countOf(ItemId.Bread)).toBe(2);
  });
});
