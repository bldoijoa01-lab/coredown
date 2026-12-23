import { describe, expect, it } from 'vitest';
import {
  BALANCE, BiomeType, GameSimulation, GroundType, ItemId, TileObjectType,
  buildStatePacket, applyStatePacket, createEmptyInput, createTileWithObject,
  deserializeSimulation, serializeSimulation,
} from '../src/core';

const point = (x: number, y = 0) => ({ x, y, layer: 0 });
const save = (sim: GameSimulation) => serializeSimulation(sim, { worldId: 'flight-check', worldName: '탐사 검증', reason: 'manual' });
function place(sim: GameSimulation, id: ItemId, x: number, y = 0) {
  sim.world.setTile(point(x, y), createTileWithObject(GroundType.Grass, BiomeType.LandingPlains, TileObjectType.None));
  sim.player.inventory.setSlot(0, { id, count: 1 });
  sim.tick(0, { ...createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, primaryPressed: true });
}
function interact(sim: GameSimulation, x: number, y = 0) {
  sim.tick(0, { ...createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true });
}

describe('v0.7 flight and defense', () => {

  it('publishes an empty report when no structures need attention', () => {
    const sim = new GameSimulation(707);
    place(sim, ItemId.CoreKit, 1);
    sim.nests[0]!.signalWarning = 0;
    sim.tick(0, createEmptyInput());
    sim.enemies.length = 0;
    sim.tick(0, createEmptyInput());
    expect(sim.latestRaidReport).toEqual({ wave: 1, entries: [] });
  });

  it('reopens a legacy world without guide flags and replaces its old raid timer', () => {
    const sim = new GameSimulation(707);
    sim.timeOfDay = .5;
    place(sim, ItemId.CoreKit, 1);
    place(sim, ItemId.ChestItem, 2);
    sim.player.inventory.addItem(ItemId.IronIngot, 7);
    const snapshot = save(sim);
    const resumed = deserializeSimulation({
      ...snapshot, guideFlags: undefined,
      threat: { ...snapshot.threat, timeUntilNextWave: 120 },
    });
    resumed.tick(0, createEmptyInput());
    expect(resumed.world.getTile(point(2)).object).toBe(TileObjectType.Chest);
    expect(resumed.player.inventory.countOf(ItemId.IronIngot)).toBe(7);
    // 예전 고정 타이머 대신 밤마다 오는 습격으로 이어진다.
    expect(resumed.nights).toMatchObject({ night: 1, planned: true });
    expect(resumed.threat.signalCircles[0]?.radius).toBe(14);
  });

  it('persists a one-time wreck reward and shares the surveyed tile and guide with peers', () => {
    const sim = new GameSimulation(707);
    const bonus = sim.world.generator.scoutRoute.bonus;
    const site = sim.landmarkSites.find((s) => s.kind === 'wreck')!;
    sim.player.x = site.x + 1.5;
    sim.player.y = site.y + .5;
    let milestones = 0;
    sim.onWorldMilestone(() => milestones++);
    interact(sim, site.x, site.y);
    expect(milestones).toBe(1);
    expect(sim.player.inventory.countOf(bonus.id)).toBe(bonus.count);
    const snapshot = save(sim);
    const resumed = deserializeSimulation(snapshot);
    expect(resumed.world.getTile(point(site.x, site.y)).object).toBe(TileObjectType.SurveyedWreck);
    expect(resumed.guideFlags.has('found:wreck')).toBe(true);
    interact(resumed, site.x, site.y);
    expect(resumed.player.inventory.countOf(bonus.id)).toBe(bonus.count);
    const mirror = new GameSimulation(707);
    applyStatePacket(mirror, buildStatePacket(sim, 1, sim.localPlayerId));
    mirror.world.applyModifiedTiles(sim.world.getModifiedTiles());
    expect(mirror.guideFlags.has('found:wreck')).toBe(true);
    expect(mirror.world.getTile(point(site.x, site.y)).object).toBe(TileObjectType.SurveyedWreck);
  });

  it('spawns roaming enemies outside camp at night, then clears them at dawn', () => {
    const sim = new GameSimulation(707);
    place(sim, ItemId.CoreKit, 1);
    sim.timeOfDay = .81;
    sim.tick(BALANCE.NIGHT_ROAMER_INTERVAL, createEmptyInput());
    expect(sim.enemies.some((e) => e.nightRoamer)).toBe(false);
    sim.player.x = 70.5;
    sim.player.y = 30.5;
    for (let x = 61; x <= 80; x++) for (let y = 21; y <= 40; y++) {
      sim.world.setTile(point(x, y), createTileWithObject(GroundType.RockFloor, BiomeType.ShallowRocks, TileObjectType.None));
    }
    sim.timeOfDay = .81;
    for (let i = 0; i <= BALANCE.NIGHT_ROAMER_INTERVAL; i++) sim.tick(1, createEmptyInput());
    expect(sim.enemies.some((e) => e.nightRoamer)).toBe(true);
    expect(sim.isWaveInProgress).toBe(false);
    sim.timeOfDay = .5;
    sim.tick(0, createEmptyInput());
    expect(sim.enemies.some((e) => e.nightRoamer)).toBe(false);
  });
});
