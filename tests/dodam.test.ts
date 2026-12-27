import { describe, expect, it } from 'vitest';
import { DODAM, GameSimulation, NEW_WORLD_LAYOUT, TileObjectType, deserializeSimulation, dodamPhase, dodamRoom, serializeSimulation } from '../src/core';

const start = (seed = 7) => {
  const sim = new GameSimulation(seed, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  sim.day = DODAM.NIGHT; sim.nights!.night = DODAM.NIGHT; sim.timeOfDay = 0.4;
  sim['tickDodam'](sim.nights!);
  return sim;
};
const d = (sim: GameSimulation) => sim.nights!.dodam!;
const beat = (sim: GameSimulation) => { sim.enemies.length = 0; sim['tickDodam'](sim.nights!); };
const press = (sim: GameSimulation) => {
  const mark = sim.siteMarks.find((m) => ['trace', 'door', 'dodam'].includes(m.kind))!;
  Object.assign(sim.player, { x: mark.x, y: mark.y + 1 });
  sim['handleInteractFor'](sim.player, mark.x, mark.y);
};
const toRoom = (sim: GameSimulation) => {
  for (let step = 0; step < DODAM.TRACES; step++) {
    expect(d(sim).step).toBe(step);
    press(sim); expect(d(sim).step).toBe(step);
    sim['tickDodam'](sim.nights!);
    expect(sim.enemies.filter((e) => e.guardAt?.key === `dodam:${step}`).length).toBeGreaterThan(0);
    beat(sim); press(sim);
  }
};

describe('도담 찾기', () => {
  it('셋째 밤을 준비하는 낮에 신호가 잡히고, 그 전에는 없다', () => {
    const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
    sim['activateShipBase'](sim.player); sim.timeOfDay = 0.4; sim.nights!.night = 2;
    sim['tickDodam'](sim.nights!);
    expect(sim.nights!.dodam).toBeUndefined();
    expect(dodamPhase(d(start()))).toBe('trace');
  });

  it('흔적 셋 → 관제실 → 셋·하나·셋 → 기지까지 이어진다', () => {
    const sim = start();
    toRoom(sim);
    expect(dodamPhase(d(sim))).toBe('room');
    const door = { x: d(sim).x, y: d(sim).y + DODAM.HALF_H, layer: 0 };
    expect(sim.world.getTile(door).object).toBe(TileObjectType.CargoBulkhead);
    press(sim);
    expect(dodamPhase(d(sim))).toBe('siege');
    for (const count of DODAM.WAVES) { sim['tickDodam'](sim.nights!); expect(sim.enemies.filter((e) => e.guardAt?.key.startsWith('dodam:room')).length).toBe(count); beat(sim); }
    expect(dodamPhase(d(sim))).toBe('meet');
    expect(sim.world.isSolid(door)).toBe(false);
    press(sim);
    expect(dodamPhase(d(sim))).toBe('walk');
    const chips = sim.nights!.data ?? 0, core = sim.coreCoord!, body = d(sim).body!;
    // 문을 지나 걸어서 따라온다.
    Object.assign(sim.player, { x: door.x + 0.5, y: door.y + 2.5 });
    for (let i = 0; i < 60; i++) sim['moveDodam'](0.05);
    expect(Math.hypot(body.x - sim.player.x, body.y - sim.player.y)).toBeLessThan(2);
    Object.assign(sim.player, { x: core.x + 2.5, y: core.y + 2.5 });
    sim['moveDodam'](0.05);
    expect(dodamPhase(d(sim))).toBe('home');
    expect(sim.nights!.data! - chips).toBe(DODAM.CHIPS);
    // 낮에는 다친 건물을 고친다.
    const wall = { x: core.x + 5, y: core.y + 3, layer: 0 };
    sim.world.setTile(wall, { ...sim.world.getTile(wall), object: TileObjectType.WoodWall, objectHp: 10, objectMaxHp: 100 });
    for (let i = 0; i < 4; i++) sim['tickDodam'](sim.nights!);
    expect(sim.world.getTile(wall).objectHp).toBeGreaterThan(10);
    expect(Math.hypot(d(sim).body!.x - core.x - 0.5, d(sim).body!.y - core.y - 0.5)).toBeGreaterThan(1.8);
  });

  it('저장해도 이어지고, 여러 시드에서 관제실까지 자리가 난다', () => {
    const sim = start(); toRoom(sim); press(sim);
    const loaded = deserializeSimulation(serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(loaded.nights!.dodam).toEqual(sim.nights!.dodam);
    for (let seed = 1; seed <= 12; seed++) { const s = start(seed); for (let step = 1; step <= DODAM.TRACES; step++) expect(s['nextDodam'](s.nights!, step), `${seed}/${step}`).toBe(true);
      // 방 안과 문 앞은 비어 있고 벽은 모두 섰다.
      const at = d(s), object = (dx: number, dy: number) => s.world.getTile({ x: at.x + dx, y: at.y + dy, layer: 0 }).object;
      for (const { dx, dy, wall } of dodamRoom()) expect(object(dx, dy), `${seed}: ${dx},${dy}`).toBe(wall ? TileObjectType.CargoBulkhead : TileObjectType.None);
      expect(object(0, DODAM.HALF_H + 1)).toBe(TileObjectType.None); }
  });
});
