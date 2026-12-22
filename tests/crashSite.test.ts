import { describe, expect, it } from 'vitest';
import { CARGO_LOOT, GameSimulation, ItemId, TileObjectType, createEmptyInput, deserializeSimulation, getCargoCrates, serializeSimulation } from '../src/core';

describe('추락 지점', () => {
  it('어느 시드에서든 큰 선체가 착륙 지점 곁에 있고 가운데 해치가 열려 있다', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const sim = new GameSimulation(seed, 256, { worldLayout: 'crash_site' });
      const [x, y] = sim.world.generator.scoutRoute.wreck;
      const object = (tx: number, ty: number) => sim.world.getTile({ x: tx, y: ty, layer: 0 }).object;
      expect(object(x, y)).toBe(TileObjectType.ShipWreck);
      expect(object(x - 3, y)).toBe(TileObjectType.WreckHull);
      expect(object(x + 3, y - 1)).toBe(TileObjectType.WreckHull);
      expect(sim.world.isSolid({ x, y: y + 1, layer: 0 })).toBe(false);
      expect(object(0, 0)).toBe(TileObjectType.None);
      for (const c of getCargoCrates(seed, 'crash_site')) expect(object(c.x, c.y)).toBe(TileObjectType.CargoCrate);
    }
  });

  it('함선을 우클릭하면 그 자리가 기지가 되고, 코어 키트는 주지 않는다', () => {
    const sim = new GameSimulation(5, 256, { worldLayout: 'crash_site' });
    const peer = sim.addOrReconnectPlayer('peer')!;
    for (const p of [sim.player, peer]) expect(p.inventory.countOf(ItemId.CoreKit)).toBe(0);
    const [x, y] = sim.world.generator.scoutRoute.wreck;
    // 선체 어느 곳을 눌러도 된다.
    sim.player.x = x + 2.5; sim.player.y = y + 1.5;
    sim.tick(0.05, { ...createEmptyInput(), aimWorldX: x + 2.5, aimWorldY: y + 0.5, interactPressed: true });
    expect(sim.coreCoord).toEqual({ x, y, layer: 0 });
    expect(sim.world.getTile({ x, y, layer: 0 }).object).toBe(TileObjectType.Core);
    expect(sim.world.isSolid({ x: x + 2, y, layer: 0 })).toBe(false);
    expect(sim.world.isSolid({ x, y: y - 2, layer: 0 })).toBe(false);
    expect(sim.player.inventory.countOf(ItemId.MechanicalPart)).toBe(2);
    const resumed = deserializeSimulation(serializeSimulation(sim, { worldId: 'w', worldName: 'w', reason: 'manual' }));
    expect(resumed.coreCoord).toEqual(sim.coreCoord);
  });

  it('화물 상자를 우클릭하면 첫 장비 재료가 나오고, 저장 뒤에도 다시 나오지 않는다', () => {
    const sim = new GameSimulation(5, 256, { worldLayout: 'crash_site' });
    const crates = getCargoCrates(5, 'crash_site');
    for (const c of crates) {
      sim.player.x = c.x + 0.5; sim.player.y = c.y + 1.5;
      sim.tick(0.05, { ...createEmptyInput(), aimWorldX: c.x + 0.5, aimWorldY: c.y + 0.5, interactPressed: true });
    }
    for (const id of [ItemId.Wood, ItemId.Stone, ItemId.Fiber]) {
      const total = CARGO_LOOT.flat().filter((l) => l.id === id).reduce((n, l) => n + l.count, 0);
      expect(sim.player.inventory.countOf(id)).toBe(total);
    }
    const resumed = deserializeSimulation(serializeSimulation(sim, { worldId: 'w', worldName: 'w', reason: 'manual' }));
    for (const c of crates) expect(resumed.world.getTile({ ...c, layer: 0 }).object).toBe(TileObjectType.None);
  });
});
