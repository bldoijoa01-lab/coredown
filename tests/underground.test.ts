import { describe, expect, it } from 'vitest';
import * as core from '../src/core';

function atMine() {
  const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
  const [x, y] = sim.world.generator.scoutRoute.wreck;
  const p = sim.player;
  p.x = x + .5; p.y = y + 1.5;
  sim.tick(1.1, { ...core.createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true });
  // 첫 두 번의 습격은 이미 지난 상태로 본다.
  for (const wave of [0, 1]) sim.guideFlags.add(core.prologueWaveFlag(wave));
  sim.antenna = { coord: { x: x - 3, y, layer: 0 }, active: true, armed: false, signal: { kind: 'mine', x: x + 40, y }, cleared: 1 };
  for (const t of core.signalSiteTiles(sim.antenna.signal!)) sim.world.setTile({ x: t.x, y: t.y, layer: 0 }, { ...sim.world.getTile({ x: t.x, y: t.y, layer: 0 }), object: t.object, ground: t.ground, biome: t.biome });
  sim.tick(1.1, core.createEmptyInput());
  const lift = { x: x + 40, y };
  const slot = p.selectedHotbarSlot;
  const hold = (id: core.ItemId, count: number) => p.inventory.replaceAllSlots(p.inventory.getSlotsSnapshot().map((_, i) => (i === slot ? { id, count } : { id: core.ItemId.None, count: 0 })));
  const use = () => {
    sim.tick(1.1, core.createEmptyInput());
    sim.tick(1.1, { ...core.createEmptyInput(), aimWorldX: lift.x + .5, aimWorldY: lift.y + .5, interactPressed: true });
  };
  p.x = lift.x + .5; p.y = lift.y + 1.5;
  return { sim, lift, hold, use };
}

describe('underground level 1', () => {
  it('repairs the lift with team materials, rides down and back, and survives a save', () => {
    const { sim, lift, hold, use } = atMine();
    expect(sim.world.getTile({ ...lift, layer: 0 }).object).toBe(core.TileObjectType.ElevatorBroken);
    for (const { id, need } of core.ELEVATOR_COST) { hold(id, need); use(); }
    expect(sim.elevator!.open).toBe(true);
    expect(sim.power.isConnected(core.tileKey({ ...lift, layer: 0 }), core.tileKey({ ...lift, layer: -1 }))).toBe(true);
    use();
    expect(sim.player.layer).toBe(-1);
    expect(sim.world.getTile({ x: lift.x + 23, y: lift.y, layer: -1 }).object).toBe(core.TileObjectType.Bedrock);
    const loaded = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(loaded.player.layer).toBe(-1);
    expect(loaded.world.getTile({ ...lift, layer: -1 }).object).toBe(core.TileObjectType.Elevator);
    use();
    expect(sim.player.layer).toBe(0);
  });

  it('gives the old blueprint once and draws burrowers to noisy miners', () => {
    const { sim, lift, hold, use } = atMine();
    for (const { id, need } of core.ELEVATOR_COST) { hold(id, need); use(); }
    // 지상 원정지의 파수꾼은 이미 물리친 상태로 본다.
    sim.enemies.length = 0;
    sim.guideFlags.add(`guards:${lift.x},${lift.y}`);
    use();
    const p = sim.player;
    p.x = lift.x + core.OLD_CHEST_OFFSET.x + .5; p.y = lift.y + core.OLD_CHEST_OFFSET.y + 1.5;
    sim.tick(1.1, core.createEmptyInput());
    expect(sim.unlockedTechs.has('industrial_tools')).toBe(true);
    const at = { x: lift.x + 2, y: lift.y, layer: -1 };
    sim.miners.set(core.tileKey(at), { coord: at, vein: core.TileObjectType.RareOreWall, progress: 0, stored: 0 });
    sim.world.setTile(at, { ...sim.world.getTile(at), object: core.TileObjectType.AutoMiner });
    sim.power.addNode({ id: core.tileKey(at), kind: 'consumer', x: at.x + .5, y: at.y + .5, demandWatts: 20 });
    sim.power.addNode({ id: `${lift.x - 1},${lift.y},-1`, kind: 'relay', x: lift.x - .5, y: lift.y + .5, demandWatts: 0, supplyWatts: 100 });
    sim.power.addLink(core.tileKey(at), `${lift.x - 1},${lift.y},-1`);
    for (let i = 0; i < 400 && !sim.enemies.length; i++) sim.tick(1, core.createEmptyInput());
    expect(sim.enemies.map((e) => [e.kind, e.layer])).toEqual([['burrower', -1], ['burrower', -1]]);
    sim.player.layer = 0;
    for (let i = 0; i < 100; i++) sim.tick(1, core.createEmptyInput());
    expect(sim.enemies.every((e) => e.layer === 0)).toBe(true);
  });
});
