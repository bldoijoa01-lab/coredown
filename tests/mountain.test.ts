import { describe, expect, it } from 'vitest';
import * as core from '../src/core';

/** 바위산 파기: 숨은 광석, 반짝이는 바위, 숨은 방. */
const T = core.TileObjectType;
const world = (seed = 42) => new core.GameSimulation(seed, 256, { worldLayout: 'crash_site' });
const at = (x: number, y: number) => ({ x, y, layer: 0 });
const put = (sim: core.GameSimulation, x: number, y: number, object: core.TileObjectType, biome = core.BiomeType.ShallowRocks) =>
  sim.world.setTile(at(x, y), core.createTileWithObject(core.GroundType.RockFloor, biome, object));
const dig = (sim: core.GameSimulation, x: number, y: number) => sim['destroyTileObject'](at(x, y), sim.player);
const object = (sim: core.GameSimulation, x: number, y: number) => sim.world.getTile(at(x, y)).object;
const find = (test: (x: number, y: number) => boolean) => {
  for (let y = 60; y < 120; y++) for (let x = -60; x < 60; x++) if (test(x, y)) return { x, y };
  throw new Error('not found');
};
const fill = (sim: core.GameSimulation, cx: number, cy: number, r: number) => {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) put(sim, cx + x, cy + y, T.StoneWall);
};

describe('바위산 파기', () => {
  it('reveals the ore beside a dug stone, and the lump leaves an open way', () => {
    const sim = world();
    const hit = find((x, y) => core.hiddenIn(x, y, core.BiomeType.ShallowRocks, 42) === T.CrystalLump);
    put(sim, hit.x, hit.y, T.StoneWall);
    put(sim, hit.x - 1, hit.y, T.StoneWall);
    dig(sim, hit.x - 1, hit.y);
    expect(object(sim, hit.x, hit.y)).toBe(T.CrystalLump);
    const before = sim.player.inventory.countOf(core.ItemId.CopperOre);
    dig(sim, hit.x, hit.y);
    expect(sim.player.inventory.countOf(core.ItemId.CopperOre) - before).toBe(5);
    expect(object(sim, hit.x, hit.y)).toBe(T.None);
  });

  it('pours ore out of a glittering rock and sends what the bag cannot hold to the stock', () => {
    const sim = world();
    for (let i = 0; i < 200; i++) sim.player.inventory.addItem(core.ItemId.Wood, 99);
    put(sim, 0, 70, T.GlitterRock);
    const before = sim.stock.get(core.ItemId.CopperOre) ?? 0;
    dig(sim, 0, 70);
    expect((sim.stock.get(core.ItemId.CopperOre) ?? 0) - before).toBe(15);
    expect(sim.stock.get(core.ItemId.IronOre)).toBeGreaterThanOrEqual(8);
  });

  it('opens a closed room with a filled crate once, and keeps it in the save', () => {
    const sim = world();
    const room = core.roomCenters(5, 85, 42)[4]!;
    fill(sim, room.x, room.y, 6);
    const toasts: string[] = [];
    sim.onToast((message) => toasts.push(typeof message === 'string' ? message : JSON.stringify(message)));
    dig(sim, room.x - 4, room.y);
    expect(toasts.join()).toContain('텅');
    dig(sim, room.x - 3, room.y);
    expect(object(sim, room.x, room.y)).not.toBe(T.CargoCrate);
    dig(sim, room.x - 2, room.y);
    expect(object(sim, room.x, room.y)).toBe(T.CargoCrate);
    expect(object(sim, room.x + 1, room.y + 1)).toBe(T.None);
    const back = core.deserializeSimulation(core.serializeSimulation(sim, { worldId: 'w', worldName: 'w' } as never));
    expect(back.chests.get(core.tileKey(at(room.x, room.y)))?.isEmpty).toBe(false);
  });

  it('leaves a spot with a building in it alone', () => {
    const sim = world();
    const room = core.roomCenters(5, 85, 42)[4]!;
    fill(sim, room.x, room.y, 6);
    put(sim, room.x + 1, room.y, T.WoodWall);
    dig(sim, room.x - 2, room.y);
    expect(object(sim, room.x, room.y)).not.toBe(T.CargoCrate);
    expect(object(sim, room.x + 1, room.y)).toBe(T.WoodWall);
  });

  it('keeps veins endless, and coal only while a miner is on it', () => {
    const sim = world();
    put(sim, 0, 70, T.CopperOreWall); dig(sim, 0, 70);
    expect(object(sim, 0, 70)).toBe(T.CopperOreWall);
    put(sim, 0, 73, T.CoalWall); put(sim, 1, 73, T.AutoMiner); dig(sim, 0, 73);
    expect(object(sim, 0, 73)).toBe(T.CoalWall);
    put(sim, 0, 76, T.CoalWall); put(sim, 1, 76, T.StoneWall); dig(sim, 0, 76);
    expect(object(sim, 0, 76)).toBe(T.None);
  });
});
