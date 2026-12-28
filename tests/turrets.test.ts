import { finishMaking } from './helpers/craft';
import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import { giveKits } from './helpers/kits';
import { applyClientAction } from '../src/core/net/mirrorState';

/** 개편 4단계 ②: 새 포탑, 업그레이드, 특수탄. */
const world = () => {
  const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
  const [x, y] = sim.world.generator.scoutRoute.wreck;
  sim.player.x = x + .5; sim.player.y = y + 1.5;
  sim.tick(.05, { ...core.createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true });
  sim.enemies.length = 0;
  for (const id of [core.ItemId.Wood, core.ItemId.Stone, core.ItemId.IronIngot, core.ItemId.Glass, core.ItemId.MechanicalPart]) sim.stock.set(id, 300);
  sim.nights!.tech = { done: core.RESEARCH.map((r) => r.id), current: null, paid: {} };
  const at = { x: sim.coreCoord!.x + 3, y: sim.coreCoord!.y + 4, layer: 0 };
  // 큰 건물이 들어갈 3×3칸을 비운다.
  for (let i = 0; i < 9; i++) {
    const c = { x: at.x - 1 + (i % 3), y: at.y - Math.floor(i / 3), layer: 0 };
    sim.world.setTile(c, { ...sim.world.getTile(c), ground: core.GroundType.Grass, object: core.TileObjectType.None, objectHp: 0, objectMaxHp: 0 });
  }
  sim.player.x = at.x + .5; sim.player.y = at.y - 2.5;
  giveKits(sim);
  return { sim, at };
};

describe('overhaul stage 4: turrets', () => {
  it('upgrades up to the core limit and keeps kind and level through a save', () => {
    const { sim, at } = world();
    sim['setCoreLevel'](2);
    expect(sim.tryBuild('cannon', at.x, at.y)).toBe(true);
    sim['setCoreLevel'](1);
    expect(sim.upgradeBuilding(at.x, at.y)).toBe(true);
    expect(sim.upgradeBuilding(at.x, at.y)).toBe(false);
    const back = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(back.buildingMod(at)).toEqual({ kind: 'cannon', level: 2 });
  });

  it('turns a wooden wall into stone', () => {
    const { sim, at } = world();
    sim.tryBuild('wood_wall', at.x, at.y);
    expect(sim.upgradeBuilding(at.x, at.y)).toBe(true);
    expect(sim.world.getTile(at).object).toBe(core.TileObjectType.StoneWallBuilt);
  });

  it('deposits special shots from a nearby player and keeps them across saves', () => {
    const { sim, at } = world();
    expect(sim.tryBuild('ammo', at.x, at.y)).toBe(true);
    sim.player.inventory.addItem(core.ItemId.FrostRounds, 20);
    expect(sim.depositAmmo(at.x, at.y)).toBe(true);
    expect(sim.player.inventory.countOf(core.ItemId.FrostRounds)).toBe(0);
    const back = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' }));
    expect(back.buildingMod(at)?.rounds).toEqual({ frost: 20 });
  });

  it('slowly fills only the connected depot of its own base, without overwriting special ammo', () => {
    const { sim, at } = world();
    const factory = { ...at, y: at.y - 1 };
    sim['setCoreLevel'](2);
    sim.player.x = at.x - 1.5;
    expect(sim.tryBuild('ammo_factory', factory.x, factory.y)).toBe(true);
    const distant = { ...at, x: at.x + 60 };
    sim.nights!.outposts = [{ ...distant, born: 1, store: {} }];
    const remoteFactory = { ...distant, x: distant.x + 13 };
    for (const anchor of [distant, remoteFactory, { ...distant, x: distant.x + 6 }]) for (let dx = 0; dx <= 1; dx++) {
      const c = { ...anchor, x: anchor.x + dx };
      sim.world.setTile(c, core.createTileWithObject(core.GroundType.Grass, sim.world.getTile(c).biome, core.TileObjectType.None));
    }
    sim.player.x = distant.x - 1; sim.player.y = distant.y + .5;
    expect(sim.tryBuild('ammo', distant.x, distant.y)).toBe(true);
    sim.buildingMod(distant)!.rounds = { basic: 10 };
    sim.player.x = at.x - 1.5; sim.player.y = at.y - 2.5;
    const stock = () => sim.stock.get(core.ItemId.CopperOre) ?? 0;
    const wait = core.AMMO_FACTORY.SECONDS;
    sim.stock.set(core.ItemId.CopperOre, 5);
    sim['tickAutoAssemblers'](wait);
    expect([stock(), sim.ammoRemaining]).toEqual([5, 10]);

    expect(sim.tryBuild('ammo', at.x, at.y)).toBe(true);
    sim.player.inventory.addItem(core.ItemId.FrostRounds, 2);
    expect(sim.depositAmmo(at.x, at.y)).toBe(true);
    const magazine = sim.buildingMod(at)!;
    sim['tickAutoAssemblers'](wait - 1);
    expect(magazine.rounds).toEqual({ frost: 2 });
    sim['tickAutoAssemblers'](1);
    expect(magazine.rounds).toEqual({ frost: 2, basic: core.AMMO_FACTORY.SHOTS });
    expect(stock()).toBe(4);

    const turret = { ...at, x: at.x - 1 };
    sim.turrets.set(core.tileKey(turret), { coord: turret, ammo: 0, maxAmmo: 0, fireTimer: 0, aimAngleRad: 0, targetEnemyId: null });
    sim.power.satisfactionOf = () => 1;
    magazine.rounds!.frost = 0;
    sim.spawnEnemy('charger', at.x + .5, at.y + 1.5, 0, {});
    sim['tickTurrets'](.1);
    expect(sim.projectiles).toHaveLength(1);
    expect(magazine.rounds!.basic).toBe(core.AMMO_FACTORY.SHOTS - 1);

    magazine.rounds = { basic: core.AMMO.CAP - 1 };
    sim['tickAutoAssemblers'](wait);
    expect(magazine.rounds.basic).toBe(core.AMMO.CAP);
    sim['tickAutoAssemblers'](wait);
    expect([stock(), sim.buildingMod(distant)?.rounds?.basic]).toEqual([3, 10]);

    const relay = { ...distant, x: distant.x + 6 };
    sim.player.x = distant.x + 5; sim.player.y = distant.y + .5;
    expect(sim.tryBuild('connector', relay.x, relay.y)).toBe(true);
    sim.player.x = remoteFactory.x - 1;
    expect(sim.tryBuild('ammo_factory', remoteFactory.x, remoteFactory.y)).toBe(true);
    sim['tickAutoAssemblers'](wait);
    expect([stock(), sim.buildingMod(distant)?.rounds?.basic]).toEqual([2, 10 + core.AMMO_FACTORY.SHOTS]);
    expect(magazine.rounds.basic).toBe(core.AMMO.CAP);
    sim.power.removeNode(core.tileKey(relay));
    sim['tickAutoAssemblers'](wait);
    expect([stock(), sim.buildingMod(distant)?.rounds?.basic]).toEqual([2, 10 + core.AMMO_FACTORY.SHOTS]);
  });

  it('keeps a #261 world’s paid progress, depot kit and rounds on repeated loads', () => {
    const { sim, at } = world();
    expect(sim.tryBuild('ammo', at.x, at.y)).toBe(true);
    sim.nights!.ammoReserve = 37;
    sim.nights!.orders = [{ id: 'ammo', owner: sim.localPlayerId, left: 3 }];
    sim.nights!.tier = 1;
    sim.nights!.tech = { done: ['repair_tower', 'furnace', 'planter'], current: 'ammo', paid: { ammo: { [core.ItemId.CopperOre]: 10 } } };
    sim.buildingMod(at)!.rounds = { basic: 21, pierce: 9 };
    sim.rocketState = { coord: { ...at, x: at.x - 2 }, hp: 100, maxHp: 100, stage: 2, paid: { [core.ItemId.IronIngot]: 12 }, filling: true, status: 'assembling', chargeSeconds: 0, chargeTargetSeconds: 300, chargeWaveTimer: 0, launchCountdown: 15, boardedPlayerIds: [], powerPaused: false };
    const save = (world: core.GameSimulation) => core.serializeSimulation(world, { worldId: 'w', worldName: 'n', reason: 'manual' });
    const after = core.deserializeSimulation(save(core.deserializeSimulation(save(sim))));
    expect(after.era).toBe(2);
    expect(after.nights!.tech).toMatchObject({ current: 'ammo', paid: { ammo: { [core.ItemId.CopperOre]: 10 } } });
    expect(after.rocketState).toMatchObject({ stage: 2, filling: true, paid: { [core.ItemId.IronIngot]: 12 } });
    expect(after.nights!.orders?.[0]).toMatchObject({ id: 'ammo', left: 3 });
    expect(after.buildingMod(at)?.rounds).toEqual({ basic: 21, pierce: 9 });
    expect(after.nights!.ammoReserve).toBe(37);
    expect(after.stock.get(core.ItemId.Wood)).toBe(sim.stock.get(core.ItemId.Wood));
    expect(core.findResearch('ammo')?.cost[0]?.count).toBe(100);
    expect(core.findBuilding('rocket')?.cost[0]?.count).toBe(100);
    expect(core.ROCKET_STAGE_SPECS[0]?.ingredients[0]?.count).toBe(600);
  });

  it('shares rounds between two turrets, then keeps shooting for 40% damage', () => {
    const { sim, at } = world();
    expect(sim.tryBuild('ammo', at.x, at.y)).toBe(true);
    const peer = sim.addOrReconnectPlayer('peer', '팀원')!;
    peer.x = at.x + 30; peer.y = at.y;
    peer.inventory.addItem(core.ItemId.TurretRounds, 2);
    applyClientAction(sim, peer.id, { type: 'deposit_ammo', x: at.x, y: at.y });
    expect(sim.ammoRemaining).toBe(0);
    peer.x = at.x + 1; peer.y = at.y - 1;
    applyClientAction(sim, peer.id, { type: 'deposit_ammo', x: at.x, y: at.y });
    expect(sim.ammoRemaining).toBe(2);
    expect(peer.inventory.countOf(core.ItemId.TurretRounds)).toBe(0);

    for (const dx of [-1, 1]) {
      const coord = { ...at, x: at.x + dx, y: at.y - 2 };
      sim.turrets.set(core.tileKey(coord), { coord, ammo: 0, maxAmmo: 0, fireTimer: 0, aimAngleRad: 0, targetEnemyId: null });
    }
    sim.nests.length = 0;
    sim.power.satisfactionOf = () => 1;
    sim.spawnEnemy('charger', at.x + .5, at.y + 1.5, 0, {});
    sim['tickTurrets'](.1);
    expect(sim.projectiles).toHaveLength(2);
    expect(sim.ammoRemaining).toBe(0);
    const full = sim.projectiles.map((shot) => shot.damage);
    sim['tickTurrets'](5);
    expect(sim.projectiles.slice(2).map((shot) => shot.damage)).toEqual(full.map((d) => Math.round(d * core.AMMO.DRY_DAMAGE)));
  });

  it('turns one third of an early solo day of hand-gathering into enough ammo for four 20-shot bursts', () => {
    const { sim, at } = world();
    sim['setCoreLevel'](2);
    sim.stock.set(core.ItemId.Stone, 0);
    sim.stock.set(core.ItemId.CopperOre, 0);
    sim.player.inventory.addItem(core.ItemId.StonePickaxe, 1);
    const gather = (dx: number, type: core.TileObjectType, item: core.ItemId, count: number): number => {
      const coord = { ...at, x: at.x + dx };
      const old = sim.world.getTile(coord);
      sim.world.setTile(coord, core.createTileWithObject(old.ground, old.biome, type));
      sim.player.x = coord.x + .5; sim.player.y = coord.y + 1.5;
      let seconds = 0;
      while (sim.player.inventory.countOf(item) < count && seconds < 120) {
        if (!sim.player.gather?.pick) {
          if (sim.world.getTile(coord).object !== type) {
            coord.x += 1;
            sim.player.x += 1;
            sim.world.setTile(coord, core.createTileWithObject(old.ground, old.biome, type));
          }
          sim.player.gather = null;
          sim.tick(.05, { ...core.createEmptyInput(), interactPressed: true, aimWorldX: coord.x + .5, aimWorldY: coord.y + .5 });
          expect(sim.pickGather(item)).toBe(true);
        }
        sim['tickGather'](sim.player, 0.05);
        seconds += .05;
      }
      expect(sim.player.inventory.countOf(item)).toBeGreaterThanOrEqual(count);
      return seconds;
    };
    const seconds = gather(-2, core.TileObjectType.CopperOreWall, core.ItemId.CopperOre, 8)
      + gather(2, core.TileObjectType.StoneWall, core.ItemId.Stone, 4);
    expect(seconds).toBeLessThanOrEqual((core.BALANCE.DAY_CYCLE_SECONDS - core.NIGHT.SECONDS) / 3);
    sim['nearStations'] = () => new Set(['workshop']);
    for (let i = 0; i < 4; i++) expect(sim.tryCraft('turret_rounds')).toBe(core.CraftResult.Success);
    finishMaking(sim);
    expect(sim.player.inventory.countOf(core.ItemId.TurretRounds)).toBe(80);
  });
});
