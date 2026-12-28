import { describe, expect, it } from 'vitest';
import {
  BUILDINGS, FOCUS_CHANGE_COST, FOCUS_FX, GameSimulation, ItemId, createEmptyInput, NEW_WORLD_LAYOUT, STOCK_CAP, TileObjectType, createTileWithObject, deserializeSimulation, serializeSimulation,
} from '../src/core';
import { applyClientAction } from '../src/core/net/mirrorState';

const world = (level: 1 | 2 | 3 = 1) => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  sim.enemies.length = 0;
  sim['setCoreLevel'](level);
  sim.player.x = sim.coreCoord!.x + 0.5; sim.player.y = sim.coreCoord!.y + 2;
  return sim;
};
const wallAt = (sim: GameSimulation, dx: number) => {
  const at = { x: sim.coreCoord!.x + dx, y: sim.coreCoord!.y + 5, layer: 0 }, tile = sim.world.getTile(at);
  sim.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.StoneWallBuilt));
  return at;
};

describe('기지 특화', () => {
  it('코어를 올린 만큼 고르고, 바꿀 때는 값이 든다', () => {
    const sim = world();
    expect([sim.focusLeft, sim.tryFocus('defense', 0)]).toEqual([0, false]);
    sim['setCoreLevel'](2);
    expect(sim.focusLeft).toBe(1);
    applyClientAction(sim, sim.player.id, { type: 'focus', kind: 'toString' as never, slot: 0 });
    applyClientAction(sim, sim.player.id, { type: 'focus', kind: 'defense', slot: 1 });
    expect(sim.focusPicks).toEqual([]);
    applyClientAction(sim, sim.player.id, { type: 'focus', kind: 'defense', slot: 0 });
    expect([sim.focusRank('defense'), sim.focusLeft]).toEqual([1, 0]);
    sim.stock.clear(); sim.player.inventory.replaceAllSlots([]);
    expect(sim.tryFocus('industry', 0)).toBe(false);
    for (const { id, count } of FOCUS_CHANGE_COST) sim['addStock'](id, count);
    expect(sim.tryFocus('industry', 0)).toBe(true);
    expect([sim.focusPicks, sim.stock.get(ItemId.CopperOre) ?? 0]).toEqual([['industry'], 0]);
    sim.player.x += 30;
    sim['setCoreLevel'](3);
    expect(sim.tryFocus('industry', 1)).toBe(false);
  });

  it('저장해도 남고, 등급을 잃으면 그 칸을 새로 고른다', () => {
    const sim = world(3);
    sim.tryFocus('defense', 0); sim.tryFocus('explore', 1);
    const loaded = deserializeSimulation(JSON.parse(JSON.stringify(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }))));
    expect(loaded.focusPicks).toEqual(['defense', 'explore']);
    sim.nights!.losses = 1;
    sim['loseCore']();
    expect([sim.coreState!.level, sim.nights!.focus, sim.focusLeft]).toEqual([2, ['defense'], 0]);
    sim['setCoreLevel'](3);
    expect(sim.focusLeft).toBe(1);
  });

  it('방어: 코어가 탄약 없이 쏘고, 부서진 건물이 새벽에 절반의 체력으로 선다', () => {
    const sim = world(3), core = sim.coreCoord!;
    const shots = () => { sim.projectiles.length = 0; sim['coreGunTimer'] = 0; sim['tickCoreGun'](0.05); return sim.projectiles.length; };
    sim['spawnEnemy']('charger', core.x + 5, core.y + 0.5, 0);
    expect(shots()).toBe(0);
    sim.tryFocus('defense', 0);
    expect(shots()).toBe(1);
    sim.enemies[0]!.x = core.x + FOCUS_FX.GUN_RANGE + 3;
    expect(shots()).toBe(0);
    const at = wallAt(sim, 4), full = sim.world.getTile(at).objectMaxHp;
    const night = () => { sim['nightLosses'] = []; sim['destroyTileObject'](at, null); expect(sim.world.getTile(at).object).toBe(TileObjectType.None); sim['endNight'](sim.nights!); };
    night();
    expect(sim.world.getTile(at).object).toBe(TileObjectType.None);
    wallAt(sim, 4); sim.tryFocus('defense', 1); night();
    expect([sim.world.getTile(at).object, sim.world.getTile(at).objectHp]).toEqual([TileObjectType.StoneWallBuilt, Math.ceil(full * FOCUS_FX.REBUILD_HP)]);
  });

  it('생산: 창고가 늘고 제작소가 둘씩 만든다', () => {
    const sim = world(3);
    expect(sim.stockCap).toBe(STOCK_CAP);
    sim.tryFocus('industry', 0);
    sim['addStock'](ItemId.Wood, 5000);
    expect(sim.stock.get(ItemId.Wood)).toBe(FOCUS_FX.STOCK);
    const id = BUILDINGS.find((b) => b.id === 'relay' || b.id === 'connector')?.id ?? 'wood_wall';
    sim.nights!.workshops = ['0,0,0'];
    sim.nights!.orders = [1, 2, 3].map(() => ({ id, owner: sim.player.id, left: 5 }));
    expect(sim.workJobs().length).toBe(1);
    sim.tryFocus('industry', 1);
    expect(sim.workJobs().length).toBe(2);
  });

  it('탐험: 낮 사건이 꼭 하나 생기고, 두 번 고르면 신호기 없이 돌아온다', () => {
    const sim = world(3), core = sim.coreCoord!;
    sim.tryFocus('explore', 0);
    for (let day = 2; day < 12; day++) {
      sim.day = day; sim.timeOfDay = 0.3;
      sim['tickDayEvents'](0.05);
      expect(sim.dayEvents.length, `${day}`).toBeGreaterThan(0);
    }
    const away = () => { sim.player.x = core.x + 40; sim.player.y = core.y; };
    away();
    expect(sim.recallBase()).toBe(false);
    sim.player.x = core.x + 0.5; sim.player.y = core.y + 2;
    sim.tryFocus('explore', 1); away();
    expect(sim.recallBase()).toBe(true);
    expect([sim.player.x, sim.player.recallCooldown]).toEqual([core.x + 0.5, FOCUS_FX.RECALL_SECONDS]);
    away();
    expect(sim.recallBase()).toBe(false);
    sim.tick(0.05, createEmptyInput());
  });

  it('대습격을 이길 때마다 하나 더 고르고, 한 갈래는 네 번까지다', () => {
    const sim = world(3), n = sim.nights!;
    sim.tryFocus('explore', 0); sim.tryFocus('explore', 1);
    expect(sim.focusLeft).toBe(0);
    for (let i = 0; i < 5; i++) sim['winGreatRaid'](n);
    expect(sim.focusLeft).toBe(5);
    expect([sim['siteDays'](3), sim['siteMore']]).toEqual([3, 0]);
    sim.tryFocus('explore', 2); sim.tryFocus('explore', 3);
    expect([sim['siteDays'](3), sim['siteDays'](1), sim['siteMore']]).toEqual([2, 1, 1]);
    expect(sim.tryFocus('explore', 4)).toBe(false);
    for (let i = 4; i < 7; i++) expect(sim.tryFocus('industry', i)).toBe(true);
    expect([sim.focusLeft, sim['factoryPace'], sim.tryFocus('defense', 7)]).toEqual([0, 2, false]);
    // 등급을 잃으면 마지막에 고른 것부터 사라진다.
    sim['setCoreLevel'](2);
    expect(sim.focusRank('industry')).toBe(2);
  });

  it('방어 4단계: 밤마다 한 번, 적이 몰리면 충격파가 터진다', () => {
    const sim = world(3), core = sim.coreCoord!, n = sim.nights!;
    n.tier = 2; n.focus = ['defense', 'defense', 'defense', 'defense'];
    const crowd = (count: number) => { sim.enemies.length = 0; for (let i = 0; i < count; i++) sim['spawnEnemy']('tank', core.x + 3, core.y + i * 0.5, 0); return sim.enemies.map((e) => e.hp); };
    n.started = true; n.waved = false;
    const few = crowd(2); sim['coreWave']();
    expect(sim.enemies.map((e) => e.hp)).toEqual(few);
    const many = crowd(6); sim['coreWave']();
    expect(n.waved).toBe(true);
    expect(sim.enemies.every((e, i) => e.hp < many[i]!)).toBe(true);
    const again = crowd(6); sim['coreWave']();
    expect(sim.enemies.map((e) => e.hp)).toEqual(again);
  });
});
