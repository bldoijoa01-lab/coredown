import { describe, expect, it } from 'vitest';
import { BiomeType, GameSimulation, GroundType, ItemId, NEW_WORLD_LAYOUT, TileObjectType, createTileWithObject, type ItemStack } from '../src/core';
import { wearShelter, wornSlot } from '../src/core/combat/forge';
import { applyStatePacket, buildStatePacket } from '../src/core/net/mirrorState';
import { CLIMATE } from '../src/core/simulation/climate';

const suit = (id: ItemId, ...mats: ItemId[]): ItemStack => ({ id, count: 1, forge: { mats, part: { max: 100, dur: 100, level: 1 } } as unknown as ItemStack['forge'] });
/** 코어에서 40칸 떨어진 화산 한가운데. */
const volcano = (biome: BiomeType = BiomeType.VolcanicZone) => {
  const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  sim['activateShipBase'](sim.player);
  const c = sim.coreCoord!, x = c.x, y = c.y + 40;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) sim.world.setTile({ x: x + dx, y: y + dy, layer: 0 }, createTileWithObject(GroundType.Grass, biome, TileObjectType.None));
  Object.assign(sim.player, { x: x + 0.5, y: y + 0.5 });
  return sim;
};
const wait = (sim: GameSimulation, seconds: number) => { for (let t = 0; t < seconds; t += 0.25) sim['tickClimate'](sim.player, 0.25); };

describe('climate', () => {
  it('drains slowly after a while, never downs a player, and stops outside', () => {
    const sim = volcano(), p = sim.player;
    wait(sim, CLIMATE.HOLD_SECONDS - 1);
    expect([p.climate, p.hp]).toEqual(['heat', p.maxHp]);
    wait(sim, 11);
    expect(p.hp).toBeGreaterThan(p.maxHp - 8);
    expect(p.hp).toBeLessThan(p.maxHp - 4);
    wait(sim, 600);
    expect([p.isAlive, Math.round(p.hp)]).toEqual([true, Math.round(p.maxHp * CLIMATE.FLOOR)]);
    const low = p.hp, c = sim.coreCoord!;
    Object.assign(p, { x: c.x + 3, y: c.y + 3 });
    wait(sim, 12);
    expect([p.climate, p.exposure, p.hp]).toEqual([null, 0, low]);
  });

  it('is kept out by the material of the clothes', () => {
    const sim = volcano(), p = sim.player;
    p.inventory.setSlot(30, suit(ItemId.HideArmor, ItemId.FireHide, ItemId.Fiber));
    wait(sim, 120);
    expect([p.exposure, p.hp]).toEqual([0, p.maxHp]);
    expect(wearShelter(suit(ItemId.IronArmor, ItemId.IronIngot, ItemId.FireHide, ItemId.Fiber), 'heat')).toBe(0.5);
    expect(wearShelter({ id: ItemId.HideArmor, count: 1 }, 'cold')).toBeCloseTo(0.7);
    expect(wearShelter(suit(ItemId.Backpack, ItemId.FireHide, ItemId.FireHide), 'heat')).toBe(0);
  });

  it('puts on the clothes that fit the place', () => {
    const slots = [suit(ItemId.CoreArmor, ItemId.AlloyPlate, ItemId.Leather, ItemId.Fiber), suit(ItemId.HideArmor, ItemId.FireHide, ItemId.Fiber)];
    expect([wornSlot(slots), wornSlot(slots, 'heat'), wornSlot(slots, 'cold'), wornSlot(slots, 'toxin')]).toEqual([0, 1, 0, 0]);
  });

  it('has a cold and a toxic place, and none near the core', () => {
    for (const [biome, kind] of [[BiomeType.DeepRocks, 'cold'], [BiomeType.GlowingForest, 'toxin'], [BiomeType.ShallowRocks, null]] as const) {
      const sim = volcano(biome), p = sim.player;
      expect(sim.climateAt(p.x, p.y)).toBe(kind);
      expect([sim.climateAt(p.x, p.y, -1), sim.climateAt(p.x, p.y, 1)]).toEqual([null, null]);
    }
  });

  it('spares the ground around the core and an outpost', () => {
    const sim = volcano(), p = sim.player, c = sim.coreCoord!;
    sim.world.setTile({ x: c.x + 10, y: c.y, layer: 0 }, createTileWithObject(GroundType.Grass, BiomeType.VolcanicZone, TileObjectType.None));
    expect(sim.climateAt(c.x + 10, c.y)).toBeNull();
    sim.nights!.outposts = [{ x: Math.floor(p.x) + 5, y: Math.floor(p.y), born: 1 } as never];
    expect(sim.climateAt(p.x, p.y)).toBeNull();
  });

  it('does not break off gathering', () => {
    const sim = volcano(), p = sim.player;
    wait(sim, CLIMATE.HOLD_SECONDS);
    p.gather = { hp: p.hp } as NonNullable<typeof p.gather>;
    wait(sim, 5);
    expect(p.hp).toBeCloseTo(p.gather.hp);
  });
});

describe('mirror', () => {
  it('sends the weather and animal levels to a guest', () => {
    const sim = volcano(), guest = sim.addOrReconnectPlayer('guest', '손님');
    Object.assign(guest, { x: sim.player.x, y: sim.player.y });
    sim.spawnAnimal('firemane', sim.player.x + 2, sim.player.y, 4);
    for (let t = 0; t < 4; t += 0.25) sim['tickClimate'](guest, 0.25);
    const mirror = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT, localPlayerId: 'guest' });
    applyStatePacket(mirror, JSON.parse(JSON.stringify(buildStatePacket(sim, 1, 'guest'))));
    expect([mirror.players.get('guest')!.climate, mirror.players.get('guest')!.exposure]).toEqual(['heat', 4]);
    expect(mirror.enemies.find((e) => e.kind === 'firemane')).toMatchObject({ lv: 4, wild: true });
  });
});
