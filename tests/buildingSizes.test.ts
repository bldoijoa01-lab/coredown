import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import { giveKits } from './helpers/kits';

const T = core.TileObjectType;
const world = () => {
  const sim = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
  const [x, y] = sim.world.generator.scoutRoute.wreck;
  sim.player.x = x + .5; sim.player.y = y + 1.5;
  sim.tick(.05, { ...core.createEmptyInput(), aimWorldX: x + .5, aimWorldY: y + .5, interactPressed: true });
  sim.enemies.length = 0;
  sim.timeOfDay = .3;
  sim.nights!.tech = { done: core.RESEARCH.map((r) => r.id), current: null, paid: {} };
  sim['setCoreLevel'](3);
  for (const id of [core.ItemId.Wood, core.ItemId.Stone, core.ItemId.CopperOre, core.ItemId.IronIngot]) sim.stock.set(id, 400);
  giveKits(sim);
  const c = sim.coreCoord!;
  const at = { x: c.x + 4, y: c.y + 5, layer: 0 };
  for (let dy = -4; dy <= 3; dy++) for (let dx = -4; dx <= 4; dx++) {
    const t = { x: at.x + dx, y: at.y + dy, layer: 0 };
    if (t.y > c.y) sim.world.setTile(t, core.createTileWithObject(core.GroundType.Grass, core.BiomeType.LandingPlains, T.None));
  }
  sim.player.x = at.x - 2.5; sim.player.y = at.y + .5;
  return { sim, at };
};
const object = (sim: core.GameSimulation, at: core.TileCoord, dx: number, dy: number) => sim.world.getTile({ x: at.x + dx, y: at.y + dy, layer: at.layer }).object;
const save = (sim: core.GameSimulation) => core.serializeSimulation(sim, { worldId: 'w', worldName: 'n', reason: 'manual' });

describe('건물 크기', () => {
  it('takes every tile it covers and refuses overlaps, whoever stands there and lava', () => {
    const { sim, at } = world();
    expect(sim.tryBuild('cannon', at.x, at.y)).toBe(true);
    expect([object(sim, at, 0, 0), object(sim, at, 1, 0), object(sim, at, 0, -1), object(sim, at, 1, -1), object(sim, at, -1, 0)])
      .toEqual([T.Turret, T.BuildingPart, T.BuildingPart, T.BuildingPart, T.None]);
    expect(sim.world.isSolid({ x: at.x + 1, y: at.y - 1, layer: 0 })).toBe(true);
    expect(sim.turrets.size).toBe(1);
    expect(sim.tryBuild('wood_wall', at.x + 1, at.y - 1)).toBe(false);
    expect(sim.buildProblem('furnace', { x: at.x - 1, y: at.y, layer: 0 })).toContain('빈 땅');
    // 서 있는 사람을 덮지 않는다.
    expect(sim.buildProblem('workshop', { x: at.x - 2, y: at.y + 1, layer: 0 })).not.toBeNull();
    const lava = { x: at.x, y: at.y + 1, layer: 0 };
    sim.world.setTile(lava, { ...sim.world.getTile(lava), ground: core.GroundType.Lava });
    expect(sim.buildProblem('cannon', { x: at.x, y: at.y + 2, layer: 0 })).not.toBeNull();
  });

  it('is aimed at, upgraded and taken down from any of its tiles', () => {
    const { sim, at } = world();
    sim.tryBuild('cannon', at.x, at.y);
    expect(sim.getAimedTile(at.x + 1.5, at.y - .5)).toEqual(at);
    expect(sim.upgradeBuilding(at.x + 1, at.y - 1)).toBe(true);
    expect(sim.buildingMod(at)).toEqual({ kind: 'cannon', level: 2 });
    sim['destroyTileObject'](sim.world.anchorOf({ x: at.x + 1, y: at.y - 1, layer: 0 }), sim.player);
    for (const [dx, dy] of [[0, 0], [1, 0], [0, -1], [1, -1]] as const) expect(object(sim, at, dx, dy)).toBe(T.None);
    expect(sim.turrets.size).toBe(0);
    expect(sim.tryBuild('furnace', at.x, at.y)).toBe(true);
  });

  it('is damaged through any tile and comes back whole after the first core loss', () => {
    const { sim, at } = world();
    sim.tryBuild('workshop', at.x, at.y);
    const full = sim.world.getTile(at).objectHp;
    sim['enemyAttackStructure']({ x: at.x + 1, y: at.y - 1, layer: 0 }, 5);
    expect(sim.world.getTile(at).objectHp).toBe(full - 5);
    expect(object(sim, at, 1, -1)).toBe(T.BuildingPart);
    sim['enemyAttackStructure']({ x: at.x - 1, y: at.y, layer: 0 }, 1e6);
    expect([object(sim, at, 0, 0), object(sim, at, 1, -1)]).toEqual([T.None, T.None]);
    sim['restoreLosses']();
    expect([object(sim, at, 0, 0), object(sim, at, 1, -1)]).toEqual([T.Workbench, T.BuildingPart]);
  });

  it.each(['charger', 'tank', 'burrower', 'attracted', 'spore'] as const)('lets a %s reach and hurt a big building from above', (kind) => {
    const { sim, at } = world();
    sim.world.setTile({ x: at.x, y: at.y - 3, layer: 0 }, core.createTileWithObject(core.GroundType.Grass, core.BiomeType.LandingPlains, T.None));
    sim.tryBuild('assembler', at.x, at.y);
    const full = sim.world.getTile(at).objectHp;
    sim.player.x = at.x + 40; sim.player.y = at.y + 40;
    const e = sim.spawnEnemy(kind, at.x + .5, at.y - 1.6, 0, { modifiers: [], homeNestId: null, isNestGuard: false });
    e.raidTarget = { ...at };
    for (let i = 0; i < 300 && sim.world.getTile(at).objectHp === full; i++) { e.hp = e.maxHp; sim.tick(.05, core.createEmptyInput()); }
    expect(sim.world.getTile(at).objectHp).toBeLessThan(full);
  });

  it('keeps its size through a save, and grows the one-tile buildings of older saves where there is room', () => {
    const { sim, at } = world();
    sim.tryBuild('cannon', at.x, at.y);
    const back = core.deserializeSimulation(save(sim));
    expect(back.world.getTile(at).size).toEqual({ w: 2, h: 2 });
    expect(object(back, at, 1, -1)).toBe(T.BuildingPart);

    const old = world();
    const tight = { x: old.at.x - 3, y: old.at.y - 2, layer: 0 };
    for (const c of [old.at, tight]) old.sim.world.setTile(c, core.createTileWithObject(core.GroundType.Grass, core.BiomeType.LandingPlains, T.Furnace));
    old.sim.world.setTile({ x: tight.x + 1, y: tight.y, layer: 0 }, core.createTileWithObject(core.GroundType.Grass, core.BiomeType.LandingPlains, T.WoodWall));
    old.sim.guideFlags.delete(core.SIZED_FLAG);
    const grown = core.deserializeSimulation(save(old.sim));
    expect(grown.world.getTile(old.at).size).toEqual({ w: 2, h: 2 });
    expect(grown.world.getTile(tight).size).toBeUndefined();
    expect(object(grown, tight, 1, 0)).toBe(T.WoodWall);
    // 한 번 키운 뒤에는 다시 건드리지 않는다.
    expect(grown.guideFlags.has(core.SIZED_FLAG)).toBe(true);
  });

  it('reaches a teammate tile by tile and is cleared there too', () => {
    const { sim, at } = world();
    const copy = new core.GameSimulation(42, 256, { worldLayout: 'crash_site' });
    sim.world.onTileChanged((delta) => copy.world.applyModifiedTiles([JSON.parse(JSON.stringify(delta))], true));
    sim.tryBuild('furnace', at.x, at.y);
    const corner = { x: at.x + 1, y: at.y - 1, layer: 0 };
    expect(copy.world.getTile(at).size).toEqual({ w: 2, h: 2 });
    expect(copy.world.anchorOf(corner)).toEqual(at);
    expect(copy.world.isSolid(corner)).toBe(true);
    sim['destroyTileObject'](at, sim.player);
    expect([object(copy, at, 0, 0), object(copy, at, 1, -1)]).toEqual([T.None, T.None]);
  });

  it('stands the tall sniper tower on one tile and shrinks the two-tile ones of earlier saves', () => {
    const { sim, at } = world();
    sim.stock.set(core.ItemId.MechanicalPart, 50);
    expect(sim.tryBuild('sniper', at.x, at.y)).toBe(true);
    expect(object(sim, at, 0, -1)).toBe(T.None);
    expect(sim.tryBuild('wood_wall', at.x, at.y - 1)).toBe(true);
    sim['destroyTileObject']({ ...at, y: at.y - 1 }, sim.player);
    sim.world.setTile(at, { ...sim.world.getTile(at), size: { w: 1, h: 2 } });
    expect(object(sim, at, 0, -1)).toBe(T.BuildingPart);
    const back = core.deserializeSimulation(save(sim));
    expect(back.world.getTile(at).size).toEqual({ w: 1, h: 1 });
    expect(object(back, at, 0, -1)).toBe(T.None);
  });
});
