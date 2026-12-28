import { describe, expect, it } from 'vitest';
import {
  GameSimulation, ItemId, NEW_WORLD_LAYOUT, RICH, TileObjectType, createEmptyInput, createTileWithObject, deserializeSimulation, isRich, serializeSimulation, tileKey,
} from '../src/core';

const world = (seed = 7) => {
  const sim = new GameSimulation(seed, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  sim.enemies.length = 0;
  return sim;
};
/** 걸어 나가며 둘레를 살핀다. */
const roam = (sim: GameSimulation, far = 170) => {
  for (let y = -far; y <= far; y += 20) for (let x = -far; x <= far; x += 10) { sim.player.x = x + 0.5; sim.player.y = y + 0.5; sim['tickRiches'](sim.nights!); }
  sim.enemies.length = 0;
  return sim.nights!.riches ?? [];
};

describe('풍부한 광맥', () => {
  it('먼 곳에 드물게, 화면 밖에서 생기고 저장된다', () => {
    const found = new Set<TileObjectType>();
    for (const seed of [7, 21]) {
      const sim = world(seed), core = sim.coreCoord!;
      sim.player.x = core.x + 0.5; sim.player.y = core.y + 0.5; sim['tickRiches'](sim.nights!);
      expect(sim.nights!.riches ?? []).toEqual([]);
      const riches = roam(sim);
      expect(riches.length).toBeGreaterThan(5);
      expect(riches.length).toBeLessThan(40);
      expect(new Set(riches.map((r) => r.cell)).size).toBe(riches.length);
      for (const r of riches) {
        found.add(r.object);
        expect(Math.hypot(r.x - core.x, r.y - core.y)).toBeGreaterThanOrEqual(RICH.FAR);
        for (const [dx, dy] of RICH.VEINS) expect(sim.world.getTile({ x: r.x + dx, y: r.y + dy, layer: 0 }).object).toBe(r.object);
        expect(sim.world.isSolid({ x: r.x, y: r.y + 1, layer: 0 })).toBe(false);
      }
      const back = deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }))));
      expect(back.nights!.riches).toEqual(riches);
      expect(isRich(back.world.getTile({ x: riches[0]!.x, y: riches[0]!.y, layer: 0 }).object)).toBe(true);
    }
    expect(found.size).toBe(3);
  });

  it('다가가면 지키는 적이 한 번만 깨어난다', () => {
    const sim = world(), rich = roam(sim)[0]!;
    delete rich.quiet; sim['wokenSites'].clear();
    sim.player.x = rich.x + 0.5; sim.player.y = rich.y + 4; sim.player.layer = 0;
    sim['tickRiches'](sim.nights!);
    expect(sim.enemies.filter((e) => e.guardAt?.key === `rich:${rich.cell}`)).toHaveLength(RICH.GUARDS);
    sim.enemies.length = 0;
    sim['tickRiches'](sim.nights!);
    expect(rich.quiet).toBe(true);
    sim['tickRiches'](sim.nights!);
    expect(sim.enemies).toHaveLength(0);
  });

  it('채굴기도 손도 두 배로 캐고 마르지 않는다. 티타늄은 손으로만 캔다', () => {
    const mined = (vein: TileObjectType) => {
      const sim = world(), c = sim.coreCoord!, at = { x: c.x + 5, y: c.y + 4, layer: 0 }, by = { ...at, x: at.x + 1 };
      sim.world.setTile(by, createTileWithObject(sim.world.getTile(by).ground, sim.world.getTile(by).biome, vein));
      sim.miners.set(tileKey(at), { coord: at, vein, progress: 0, stored: 0, face: true });
      Object.assign(sim, { isLinked: () => true });
      const had = sim.stock.get(ItemId.IronOre) ?? 0;
      for (let i = 0; i < 205; i++) sim.tick(0.1, createEmptyInput());
      const p = sim.player, hand = sim['giveDrop'](p, by, ItemId.IronOre, 0, 1, 2, true);
      return { auto: (sim.stock.get(ItemId.IronOre) ?? 0) - had, hand, level: sim.levelAt(by.x, by.y), beside: sim['veinBeside'](at) };
    };
    const plain = mined(TileObjectType.IronOreWall), rich = mined(TileObjectType.RichIronWall);
    expect([plain.auto, rich.auto]).toEqual([4, 8]);
    expect([plain.hand, rich.hand]).toEqual([1, 2]);
    expect(rich.level).toBe(plain.level + 1);
    expect(mined(TileObjectType.RichTitaniumWall).beside).toBeUndefined();
    expect(world()['isEndless'](TileObjectType.RichIronWall)).toBe(true);
  });
});
