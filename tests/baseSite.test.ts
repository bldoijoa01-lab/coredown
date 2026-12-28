import { describe, expect, it } from 'vitest';
import { BiomeType, CORE_OUT, GameSimulation, GroundType, ItemId, TileObjectType, applyClientAction, createEmptyInput, deserializeSimulation, serializeSimulation } from '../src/core';

const world = (seed = 5): GameSimulation => {
  const sim = new GameSimulation(seed, 256, { worldLayout: 'crash_groves' });
  const [x, y] = sim.world.generator.scoutRoute.wreck;
  sim.player.x = x + 0.5; sim.player.y = y + 1.5;
  return sim;
};
/** 그 둘레의 빈 땅을 찾아 그 아래에 서서 코어를 놓는다. */
const settle = (sim: GameSimulation, cx: number, cy: number): { x: number; y: number; layer: number } => {
  for (let r = 0; r < 12; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
    const at = { x: cx + dx, y: cy + dy, layer: 0 }, free = (t: typeof at) => sim.world.getTile(t).object === TileObjectType.None && sim.world.getTile(t).ground !== GroundType.Lava;
    if (!free(at) || !free({ ...at, y: at.y + 1 })) continue;
    sim.player.x = at.x + 0.5; sim.player.y = at.y + 1.6;
    sim.tick(0.05, { ...createEmptyInput(sim.player.selectedHotbarSlot), aimWorldX: at.x + 0.5, aimWorldY: at.y + 0.5, primaryPressed: true });
    return at;
  }
  throw new Error('빈 땅이 없다');
};

describe('기지 자리 고르기', () => {
  it('코어를 꺼내 멀리 들고 가 세우면 그곳이 기지다', () => {
    for (const [seed, cx, cy] of [[5, 90, 10], [6, -70, 60], [7, 0, 45], [8, 400, -300]] as const) {
      const sim = world(seed);
      expect(sim.tryShipBase('carry')).toBe(true);
      expect(sim.coreCoord).toBeNull();
      expect(sim.player.inventory.getSlot(sim.player.selectedHotbarSlot).id).toBe(ItemId.CoreKit);
      expect(sim.player.inventory.countOf(ItemId.MechanicalPart)).toBe(2);
      const at = settle(sim, cx, cy);
      expect(sim.coreCoord).toEqual(at);
      expect(sim.player.inventory.countOf(ItemId.CoreKit)).toBe(0);
      // 첫날이 이어지고, 크리스탈 광맥과 둥지가 가까이에 있다.
      expect(sim.guideFlags.has('first-day:start')).toBe(true);
      expect(sim.baseSite(at).crystal).not.toBeNull();
      const near = sim.nests.filter((n) => Math.hypot(n.coord.x - at.x, n.coord.y - at.y) < 75);
      expect(near.length).toBeGreaterThanOrEqual(2);
      for (const n of sim.nests) expect(Math.hypot(n.coord.x - at.x, n.coord.y - at.y)).toBeGreaterThanOrEqual(30);
      const back = deserializeSimulation(serializeSimulation(sim, { worldId: 'w', worldName: 'w', reason: 'manual' }));
      expect(back.coreCoord).toEqual(at);
    }
  });

  it('들고 다니는 동안 해가 멈추고, 저장해도 코어와 진행이 남는다', () => {
    const sim = world();
    sim.tryShipBase('carry');
    for (let i = 0; i < 9000; i++) sim.tick(0.1, createEmptyInput(sim.player.selectedHotbarSlot));
    expect(sim.isNight()).toBe(false);
    const back = deserializeSimulation(serializeSimulation(sim, { worldId: 'w', worldName: 'w', reason: 'manual' }));
    expect(back.guideFlags.has(CORE_OUT)).toBe(true);
    expect(back.player.inventory.countOf(ItemId.CoreKit)).toBe(1);
  });

  it('부품은 한 번만 주고, 마음이 바뀌면 함선 자리에 켤 수 있다', () => {
    const sim = world(), [x, y] = sim.world.generator.scoutRoute.wreck;
    sim.tryShipBase('carry');
    expect(sim.tryShipBase('carry')).toBe(false);
    expect(sim.tryShipBase('here')).toBe(true);
    expect(sim.coreCoord).toEqual({ x, y, layer: 0 });
    expect(sim.player.inventory.countOf(ItemId.CoreKit)).toBe(0);
    expect(sim.player.inventory.countOf(ItemId.MechanicalPart)).toBe(2);
    expect(sim.tryShipBase('carry')).toBe(false);
  });

  it('협동에서는 한 사람만 들고, 그 사람이 나가면 함선에서 다시 꺼낸다', () => {
    const sim = world(), peer = sim.addOrReconnectPlayer('b')!;
    peer.x = sim.player.x + 1; peer.y = sim.player.y;
    applyClientAction(sim, 'b', { type: 'ship_base', choice: 'carry' });
    expect(peer.inventory.countOf(ItemId.CoreKit)).toBe(1);
    expect(sim.tryShipBase('carry')).toBe(false);
    sim.disconnectPlayer('b');
    expect(sim.tryShipBase('carry')).toBe(true);
    expect(peer.inventory.countOf(ItemId.CoreKit)).toBe(0);
    // 둘이 있어도 든 사람이 놓으면 바로 선다.
    sim.addOrReconnectPlayer('b');
    const at = settle(sim, 40, 20);
    expect(sim.coreCoord).toEqual(at);
  });

  it('멀거나 배 안이면 고를 수 없고, 비운 함선은 아무것도 다시 주지 않는다', () => {
    const sim = world(), [x, y] = sim.world.generator.scoutRoute.wreck;
    sim.player.x = x + 30;
    expect(sim.tryShipBase('here')).toBe(false);
    sim.player.x = x + 0.5;
    sim.tryShipBase('carry');
    settle(sim, 60, 0);
    sim.player.x = x + 0.5; sim.player.y = y + 1.5;
    const parts = sim.player.inventory.countOf(ItemId.MechanicalPart), core = sim.coreCoord;
    sim.tick(0.05, { ...createEmptyInput(9), aimWorldX: x + 0.5, aimWorldY: y + 0.5, interactPressed: true });
    expect(sim.world.getTile({ x, y, layer: 0 }).object).toBe(TileObjectType.ShipWreck);
    expect(sim.player.inventory.countOf(ItemId.MechanicalPart)).toBe(parts);
    expect(sim.coreCoord).toEqual(core);
    expect(sim.baseSite({ x, y }).biome).toBe(BiomeType.LandingPlains);
  });
});
