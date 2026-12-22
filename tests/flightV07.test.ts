import './classicRules';
import { describe, expect, it } from 'vitest';
import {
  BALANCE, BiomeType, GameSimulation, GroundType, ItemId, TileObjectType,
  buildStatePacket, applyStatePacket, createEmptyInput, createTileWithObject,
  deserializeSimulation, serializeSimulation, tileKey,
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
  it('reports raid damage on clear, mirrors it for a late join, and leaves it out of saves', () => {
    const sim = new GameSimulation(707);
    place(sim, ItemId.CoreKit, 1);
    place(sim, ItemId.PowerSwitchItem, 2);
    place(sim, ItemId.TurretItem, 2, 1);
    expect(sim.power.links.size).toBeGreaterThan(0);
    sim.nests[0]!.signalWarning = 0;
    sim.tick(0, createEmptyInput());
    expect(sim.isWaveInProgress).toBe(true);
    expect(sim.latestRaidReport).toBeNull();
    sim['enemyAttackStructure'](point(2), 10_000);
    expect(sim.latestRaidReport).toBeNull();
    sim.enemies.length = 0;
    sim.tick(0, createEmptyInput());
    const report = sim.latestRaidReport;
    expect(report?.wave).toBe(1);
    expect(report?.entries).toEqual(expect.arrayContaining([
      { kind: 'structure', coord: point(2), object: TileObjectType.PowerSwitch },
      expect.objectContaining({ kind: 'wire', reason: 'destroyed' }),
      { kind: 'ammo', coord: point(2, 1) },
    ]));
    sim.addOrReconnectPlayer('late-teammate');
    const mirror = new GameSimulation(707, 256, { localPlayerId: 'late-teammate' });
    applyStatePacket(mirror, JSON.parse(JSON.stringify(buildStatePacket(sim, 7, 'late-teammate'))));
    expect(mirror.latestRaidReport).toEqual(report);
    expect(deserializeSimulation(save(sim)).latestRaidReport).toBeNull();
  });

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

  it('uses a switch to cut both defenses and shrink the signal; restored defenses shock enemies', () => {
    const sim = new GameSimulation(707);
    sim.timeOfDay = .5;
    place(sim, ItemId.CoreKit, 1);
    place(sim, ItemId.PowerSwitchItem, 2);
    place(sim, ItemId.ElectricFenceItem, 3);
    place(sim, ItemId.DischargeCoilItem, 2, 1);
    expect(sim.world.getTile(point(2, 1)).object).toBe(TileObjectType.DischargeCoil);
    const fence = tileKey(point(3));
    const coil = tileKey(point(2, 1));
    const awakeRadius = sim.threat.signalCircles[0]!.radius;
    const sources = sim.threat.signalSources;
    expect(sources.find(s => tileKey(s.coord) === fence)?.power).toBeCloseTo(BALANCE.POWER_FENCE_WATTS * BALANCE.SIGNAL_RADIUS_PER_WATT);
    expect(sources.find(s => tileKey(s.coord) === coil)?.power).toBeGreaterThan(0);
    expect(sim.power.satisfactionOf(fence)).toBe(1);
    expect(sim.power.satisfactionOf(coil)).toBe(1);
    interact(sim, 2);
    expect(sim.power.satisfactionOf(fence)).toBe(0);
    expect(sim.power.satisfactionOf(coil)).toBe(0);
    expect(sim.threat.signalCircles[0]!.radius).toBeLessThan(awakeRadius);
    expect(sim.threat.signalSources.some(s => [fence, coil].includes(tileKey(s.coord)))).toBe(false);
    expect(deserializeSimulation(save(sim)).power.nodes.get(tileKey(point(2)))?.switchOff).toBe(true);
    const enemy = sim.spawnEnemy('charger', 3.5, .5);
    const hp = enemy.hp;
    const playerHp = sim.player.hp;
    sim.tick(0, createEmptyInput());
    expect(enemy.hp).toBe(hp);
    interact(sim, 2);
    expect(enemy.hp).toBe(hp - BALANCE.FENCE_SHOCK_DAMAGE - BALANCE.COIL_SHOCK_DAMAGE);
    expect(enemy.shockStun).toBe(true);
    expect(sim.player.hp).toBe(playerHp - BALANCE.COIL_FRIENDLY_DAMAGE);
  });

  it('accounts for machinery and capped noise in the actual night radius and shares the breakdown with peers', () => {
    const sim = new GameSimulation(707);
    sim.timeOfDay = .81;
    place(sim, ItemId.CoreKit, 1);
    place(sim, ItemId.FurnaceItem, 2);
    const furnace = sim.furnaces.get(tileKey(point(2)))!;
    Object.assign(furnace, { fuel: 1, inputCount: 1, inputOre: ItemId.CopperOre });
    sim['addSignalNoise'](point(2), 100);
    sim['addSignalNoise'](point(3), 100);
    sim.tick(.1, createEmptyInput());
    const night = BALANCE.SIGNAL_NIGHT_MULTIPLIER;
    const sources = sim.threat.signalSources;
    const furnaceSource = sources.find(s => s.coord.x === 2)!;
    expect(furnaceSource.anchor).toEqual(point(1));
    expect(furnaceSource.machinery).toBeCloseTo(BALANCE.SIGNAL_MACHINE_RADIUS * night);
    expect(furnaceSource.noise).toBeCloseTo(BALANCE.SIGNAL_NOISE_LIMIT * night / 2);
    expect(furnaceSource.power).toBe(0);
    const sum = sources.reduce((total, s) => total + s.power + s.machinery + s.noise, 0);
    expect(sim.threat.signalCircles[0]!.radius).toBeCloseTo(BALANCE.SIGNAL_CORE_RADIUS[0] * night + sum);

    const mirror = deserializeSimulation(save(sim));
    expect(mirror.threat.signalSources).toEqual([]);
    const packet = JSON.parse(JSON.stringify(buildStatePacket(sim, 13, sim.localPlayerId)));
    applyStatePacket(mirror, packet);
    expect(mirror.threat.signalSources).toEqual(sources);
    delete packet.threat.signalSources;
    applyStatePacket(mirror, packet);
    expect(mirror.threat.signalSources).toEqual([]);

    sim.tick(BALANCE.SIGNAL_NOISE_LIMIT / BALANCE.SIGNAL_NOISE_DECAY, createEmptyInput());
    expect(sim.threat.signalSources.some(s => s.noise > 0 || s.machinery > 0)).toBe(false);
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
